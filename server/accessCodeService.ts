import crypto from 'crypto';
import {
  getFirebaseConfigForServer,
  HttpAuthError,
  type VerifiedUserContext,
} from './firebaseAuth.ts';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const DEFAULT_EXPIRY_DAYS = 14;
const PARENT_STUDENT_CODE_DEFAULT_DAYS = 7;
const MAX_EXPIRY_DAYS = 365;
const MAX_BULK_STUDENTS = 40;

const ACCESS_CODE_HMAC_SECRET =
  process.env.ACCESS_CODE_HMAC_SECRET?.trim() ||
  process.env.SESSION_SECRET?.trim() ||
  'zetahub-acad-learner-access-hmac-pepper-v1';

export type AccessCodeAllowedRole = 'student' | 'parent' | 'any';
export type AccessCodeStatus = 'unused' | 'used' | 'revoked';

export interface GeneratedAccessCodeResult {
  code: string; // Plaintext returned ONCE to the generating Admin/Owner
  maskedCode: string;
  codeHash: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  allowedRole: AccessCodeAllowedRole;
  status: 'unused';
  expiresAtIso: string;
  generatedAtIso: string;
  generatedByUid: string;
  generatedByEmail: string;
  generatedByName: string;
  notes?: string;
}

export interface ValidateAccessCodeResult {
  valid: boolean;
  canClaim: boolean;
  status: 'unused' | 'used' | 'expired' | 'revoked' | 'role_mismatch' | 'invalid';
  maskedCode: string;
  studentName?: string;
  allowedRole?: AccessCodeAllowedRole;
  expiresAtIso?: string;
  message: string;
}

export interface ClaimAccessCodeResult {
  claimed: boolean;
  studentId: string;
  studentName: string;
  maskedCode: string;
  codeHash: string;
  usedAtIso: string;
}

// --- Code Generation, Normalization, Masking & Hashing ---

export function generatePlaintextAccessCode(): string {
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `ZHA-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function normalizeAccessCodeInput(raw: string): string {
  const compact = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\u2012\u2013\u2014\u2015\s]+/g, '')
    .replace(/[^A-Z0-9\-]/g, '');

  const noDashes = compact.replace(/-/g, '');
  if (/^ZHA[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$/.test(noDashes)) {
    return `ZHA-${noDashes.slice(3, 7)}-${noDashes.slice(7, 11)}-${noDashes.slice(11, 15)}`;
  }
  return compact;
}

export function maskAccessCode(normalizedCode: string): string {
  const tail = normalizedCode.slice(-4);
  if (normalizedCode.startsWith('ZHA-') && normalizedCode.length >= 16) {
    return `ZHA-••••-••••-${tail}`;
  }
  return `••••-${tail}`;
}

export function hashAccessCode(normalizedCode: string): string {
  return crypto
    .createHmac('sha256', ACCESS_CODE_HMAC_SECRET)
    .update(normalizedCode)
    .digest('hex');
}

const ENCRYPTED_CODE_REGEX = /^v1\.[0-9a-f]{24}\.[0-9a-f]{32}\.[0-9a-f]+$/;

export function resolveAccessCodeEncryptionKey(requiredForOperation: boolean): Buffer | null {
  const raw = process.env.ACCESS_CODE_ENCRYPTION_KEY?.trim() || '';
  if (!raw) {
    if (requiredForOperation) {
      throw new HttpAuthError(
        503,
        'Access code recovery is not configured on this server (missing ACCESS_CODE_ENCRYPTION_KEY). Click Replace to generate a new code.'
      );
    }
    return null;
  }

  if (/^[a-fA-F0-9]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }

  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(raw) && raw.length >= 43 && raw.length <= 44) {
    const normalizedB64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = Buffer.from(normalizedB64, 'base64');
    if (decoded.length === 32) {
      return decoded;
    }
  }

  if (Buffer.byteLength(raw, 'utf8') === 32) {
    return Buffer.from(raw, 'utf8');
  }

  throw new HttpAuthError(
    500,
    'ACCESS_CODE_ENCRYPTION_KEY is misconfigured and must be a valid 32-byte key.'
  );
}

export function encryptAccessCode(plaintextCode: string, codeHash: string): string | undefined {
  const key = resolveAccessCodeEncryptionKey(false);
  if (!key) return undefined;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(codeHash, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(plaintextCode, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  const payload = `v1.${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
  if (payload.length < 64 || payload.length > 256 || !ENCRYPTED_CODE_REGEX.test(payload)) {
    throw new HttpAuthError(500, 'Encrypted access code payload exceeded schema bounds.');
  }
  return payload;
}

export function decryptAccessCode(encryptedCode: string, expectedCodeHash: string): string {
  const key = resolveAccessCodeEncryptionKey(true)!;
  const trimmed = String(encryptedCode || '').trim();
  if (trimmed.length < 64 || trimmed.length > 256 || !ENCRYPTED_CODE_REGEX.test(trimmed)) {
    throw new HttpAuthError(
      422,
      'Stored encrypted access code format is invalid. Click Replace to issue a new code.'
    );
  }

  const [, ivHex, tagHex, ciphertextHex] = trimmed.split('.');
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');

  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(expectedCodeHash, 'utf8'));
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
    return normalizeAccessCodeInput(decrypted);
  } catch {
    throw new HttpAuthError(
      422,
      'Unable to decrypt this access code with the active server key. Click Replace to issue a new code.'
    );
  }
}

export interface RetrievedAccessCodeResult {
  code: string;
  maskedCode: string;
  codeHash: string;
  studentId: string;
  studentName: string;
  allowedRole: AccessCodeAllowedRole;
  expiresAtIso: string;
}

// --- In-Memory Rate Limiter & Per-Code Mutex ---

interface RateBucket {
  count: number;
  resetAtMs: number;
}

const attemptRateBuckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 15;

export function assertAccessCodeAttemptRateLimit(key: string): void {
  const now = Date.now();
  const existing = attemptRateBuckets.get(key);
  if (!existing || now >= existing.resetAtMs) {
    if (attemptRateBuckets.size > 5000) {
      attemptRateBuckets.clear();
    }
    attemptRateBuckets.set(key, { count: 1, resetAtMs: now + RATE_WINDOW_MS });
    return;
  }
  if (existing.count >= RATE_MAX_ATTEMPTS) {
    const waitSec = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
    throw new HttpAuthError(
      429,
      `Too many access code verification attempts. Please wait ${waitSec} seconds before trying again.`
    );
  }
  existing.count += 1;
}

const codeClaimMutexes = new Map<string, Promise<unknown>>();

async function withCodeClaimLock<T>(codeHash: string, fn: () => Promise<T>): Promise<T> {
  const previous = codeClaimMutexes.get(codeHash) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current, () => current);
  codeClaimMutexes.set(codeHash, chained);

  try {
    await previous.catch(() => undefined);
    return await fn();
  } finally {
    release();
    if (codeClaimMutexes.get(codeHash) === chained) {
      codeClaimMutexes.delete(codeHash);
    }
  }
}

// --- Firestore REST Helpers (caller's verified Firebase ID token) ---

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

function encodeValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeValue(item)) } };
  }
  if (typeof val === 'object') {
    const record = val as Record<string, unknown>;
    if (typeof record.__timestampIso === 'string') {
      return { timestampValue: record.__timestampIso };
    }
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(record)) {
      if (v !== undefined) {
        fields[k] = encodeValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function encodeFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeValue(v);
    }
  }
  return fields;
}

function decodeValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((v) => decodeValue(v));
  }
  if (val.mapValue) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return undefined;
}

export function getDocPath(collectionName: string, docId: string): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfigForServer();
  return `projects/${projectId}/databases/${firestoreDatabaseId}/documents/${collectionName}/${docId}`;
}

export function getDocsBaseUrl(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfigForServer();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
}

export async function fetchRestDocument(
  collectionName: string,
  docId: string,
  rawToken: string,
  options?: { allowForbidden?: boolean }
): Promise<{ exists: boolean; forbidden?: boolean; updateTime?: string; data: Record<string, unknown> }> {
  if (!/^[a-zA-Z0-9_\-]+$/.test(docId) || docId.length > 128) {
    throw new HttpAuthError(400, `Invalid document identifier for ${collectionName}.`);
  }
  const url = `${getDocsBaseUrl()}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${rawToken}` },
  });

  if (resp.status === 404) {
    return { exists: false, data: {} };
  }
  if (resp.status === 403) {
    if (options?.allowForbidden) {
      return { exists: true, forbidden: true, data: {} };
    }
    throw new HttpAuthError(403, `Access denied reading ${collectionName}.`);
  }
  if (!resp.ok) {
    throw new HttpAuthError(503, `Unable to fetch ${collectionName} record from Firestore.`);
  }

  const json = (await resp.json()) as {
    updateTime?: string;
    fields?: Record<string, FirestoreValue>;
  };
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields || {})) {
    decoded[k] = decodeValue(v);
  }
  return {
    exists: true,
    updateTime: json.updateTime,
    data: decoded,
  };
}

export interface CommitWriteInput {
  update?: {
    name: string;
    fields: Record<string, FirestoreValue>;
  };
  updateMask?: { fieldPaths: string[] };
  updateTransforms?: Array<{
    fieldPath: string;
    setToServerValue?: 'REQUEST_TIME';
    appendMissingElements?: { values: FirestoreValue[] };
  }>;
  currentDocument?: {
    exists?: boolean;
    updateTime?: string;
  };
}

export async function commitRestWrites(writes: CommitWriteInput[], rawToken: string): Promise<void> {
  const { projectId, firestoreDatabaseId } = getFirebaseConfigForServer();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${rawToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (resp.status === 409 || resp.status === 412) {
    throw new HttpAuthError(
      409,
      'This record changed concurrently. Please refresh and try again.'
    );
  }
  if (resp.status === 403) {
    const errText = await resp.text().catch(() => '');
    throw new HttpAuthError(
      403,
      `Firestore permission check rejected this operation.${errText ? ` (${errText.slice(0, 120)})` : ''}`
    );
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new HttpAuthError(
      502,
      `Unable to persist update (${resp.status}). ${errText.slice(0, 140)}`
    );
  }
}

export async function appendAuditLogBestEffort(params: {
  caller: VerifiedUserContext;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const logId = `log_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  try {
    await commitRestWrites(
      [
        {
          update: {
            name: getDocPath('auditLogs', logId),
            fields: encodeFields({
              actorUid: params.caller.uid,
              actorEmail: (params.caller.email || 'unknown@zetahub.local').slice(0, 160),
              actorRole: params.caller.role,
              action: params.action.slice(0, 80),
              targetType: params.targetType.slice(0, 60),
              targetId: params.targetId.slice(0, 128),
              summary: params.summary.slice(0, 500),
            }),
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        },
      ],
      params.caller.rawToken
    );
  } catch {
    // Non-blocking audit log fallback
  }
}

export async function fetchActiveAdminUids(caller: VerifiedUserContext): Promise<string[]> {
  try {
    const dir = await fetchRestDocument('adminDirectory', 'active', caller.rawToken, {
      allowForbidden: true,
    });
    const list = Array.isArray(dir.data.activeAdminUids)
      ? dir.data.activeAdminUids.filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(id))
      : [];
    const merged = caller.role === 'admin' ? [caller.uid, ...list] : list;
    return Array.from(new Set(merged)).slice(0, 20);
  } catch {
    return caller.role === 'admin' ? [caller.uid] : [];
  }
}

export async function createStaffNotificationBestEffort(params: {
  caller: VerifiedUserContext;
  category:
    | 'parent_registered'
    | 'child_profile_created'
    | 'teacher_application'
    | 'link_request'
    | 'enrolment_created'
    | 'payment_event'
    | 'security_alert';
  severity: 'info' | 'warning' | 'alert';
  actionStatus: 'info' | 'pending';
  title: string;
  message: string;
  targetType?: string;
  targetId?: string;
}): Promise<void> {
  const notifId = `snotif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  try {
    const adminAccessUids = await fetchActiveAdminUids(params.caller);
    const createdAtIso = new Date().toISOString();
    await commitRestWrites(
      [
        {
          update: {
            name: getDocPath('staffNotifications', notifId),
            fields: encodeFields({
              category: params.category,
              severity: params.severity,
              actionStatus: params.actionStatus,
              title: params.title.trim().slice(0, 180) || 'Platform Notification',
              message: params.message.trim().slice(0, 1000) || 'Event recorded.',
              actorUid: params.caller.uid,
              actorEmail: (params.caller.email || '').toLowerCase().slice(0, 160),
              actorName: (params.caller.displayName || params.caller.email || 'User').slice(0, 120),
              actorRole: params.caller.role,
              ...(params.targetType ? { targetType: params.targetType.slice(0, 60) } : {}),
              ...(params.targetId ? { targetId: params.targetId.slice(0, 128) } : {}),
              readByUids: [],
              adminAccessUids,
              createdAtIso,
            }),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        },
      ],
      params.caller.rawToken
    );
  } catch {
    // Non-blocking notification fallback
  }
}

function resolveExpiryIso(expiresInDays?: number, expiresAtIsoInput?: string): string {
  const now = Date.now();
  if (typeof expiresAtIsoInput === 'string' && expiresAtIsoInput.trim()) {
    const parsed = Date.parse(expiresAtIsoInput.trim());
    if (!Number.isFinite(parsed) || parsed <= now + 60_000) {
      throw new HttpAuthError(400, 'Expiry date/time must be in the future.');
    }
    const maxAllowed = now + MAX_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
    if (parsed > maxAllowed) {
      throw new HttpAuthError(400, `Expiry cannot exceed ${MAX_EXPIRY_DAYS} days.`);
    }
    return new Date(parsed).toISOString();
  }

  const days =
    typeof expiresInDays === 'number' && Number.isFinite(expiresInDays)
      ? Math.max(1, Math.min(MAX_EXPIRY_DAYS, Math.round(expiresInDays)))
      : DEFAULT_EXPIRY_DAYS;
  return new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
}

function normalizeAllowedRole(raw: unknown): AccessCodeAllowedRole {
  return raw === 'student' || raw === 'parent' ? raw : 'any';
}

// --- Public Service Operations ---

export async function generateLearnerAccessCodeServer(params: {
  caller: VerifiedUserContext;
  studentId: string;
  allowedRole?: AccessCodeAllowedRole;
  expiresInDays?: number;
  expiresAtIso?: string;
  replaceCodeHash?: string;
  notes?: string;
}): Promise<GeneratedAccessCodeResult> {
  const { caller, studentId } = params;
  const studentRes = await fetchRestDocument('students', studentId, caller.rawToken);
  if (!studentRes.exists) {
    throw new HttpAuthError(404, 'Student record not found.');
  }

  const studentName = String(studentRes.data.fullName || 'Student').slice(0, 120);
  const teacherId = String(studentRes.data.teacherId || 'platform_owner').slice(0, 128);
  const studentAdminUids = Array.isArray(studentRes.data.adminAccessUids)
    ? studentRes.data.adminAccessUids.filter((u): u is string => typeof u === 'string')
    : [];
  const activeAdminUids = await fetchActiveAdminUids(caller);
  const adminAccessUids = Array.from(new Set([...activeAdminUids, ...studentAdminUids])).slice(0, 20);

  const plaintextCode = generatePlaintextAccessCode();
  const maskedCode = maskAccessCode(plaintextCode);
  const codeHash = hashAccessCode(plaintextCode);
  const encryptedCode = encryptAccessCode(plaintextCode, codeHash);
  const expiresAtIso = resolveExpiryIso(params.expiresInDays, params.expiresAtIso);
  const generatedAtIso = new Date().toISOString();
  const allowedRole = normalizeAllowedRole(params.allowedRole);
  const cleanNotes = typeof params.notes === 'string' ? params.notes.trim().slice(0, 200) : '';

  const writes: CommitWriteInput[] = [];

  if (params.replaceCodeHash && /^[a-f0-9]{64}$/.test(params.replaceCodeHash)) {
    const oldRes = await fetchRestDocument(
      'learnerAccessCodes',
      params.replaceCodeHash,
      caller.rawToken
    );
    if (oldRes.exists && oldRes.data.status === 'unused') {
      writes.push({
        update: {
          name: getDocPath('learnerAccessCodes', params.replaceCodeHash),
          fields: encodeFields({
            status: 'revoked',
            revokedAtIso: generatedAtIso,
            revokedByUid: caller.uid,
            revokedByEmail: (caller.email || '').toLowerCase().slice(0, 160),
            revokeReason: 'Replaced by newly generated access code',
            replacedByCodeHash: codeHash,
          }),
        },
        updateMask: {
          fieldPaths: [
            'status',
            'revokedAtIso',
            'revokedByUid',
            'revokedByEmail',
            'revokeReason',
            'replacedByCodeHash',
          ],
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: oldRes.updateTime ? { updateTime: oldRes.updateTime } : { exists: true },
      });
    }
  }

  writes.push({
    update: {
      name: getDocPath('learnerAccessCodes', codeHash),
      fields: encodeFields({
        codeHash,
        maskedCode,
        ...(encryptedCode ? { encryptedCode } : {}),
        studentId,
        studentName,
        teacherId,
        allowedRole,
        status: 'unused',
        expiresAt: { __timestampIso: expiresAtIso },
        expiresAtIso,
        generatedAtIso,
        generatedByUid: caller.uid,
        generatedByEmail: (caller.email || '').toLowerCase().slice(0, 160),
        generatedByName: (caller.displayName || caller.email || 'Administrator').slice(0, 120),
        generatedByRole: caller.role === 'owner' ? 'owner' : 'admin',
        adminAccessUids,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
      }),
    },
    updateTransforms: [
      { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
    currentDocument: { exists: false },
  });

  await commitRestWrites(writes, caller.rawToken);

  await appendAuditLogBestEffort({
    caller,
    action: params.replaceCodeHash ? 'learner_access_code_replaced' : 'learner_access_code_generated',
    targetType: 'learnerAccessCode',
    targetId: codeHash.slice(0, 32),
    summary: `Generated ${maskedCode} (${allowedRole}) for student ${studentName} (expires ${expiresAtIso.slice(0, 10)}).`,
  });

  return {
    code: plaintextCode,
    maskedCode,
    codeHash,
    studentId,
    studentName,
    teacherId,
    allowedRole,
    status: 'unused',
    expiresAtIso,
    generatedAtIso,
    generatedByUid: caller.uid,
    generatedByEmail: (caller.email || '').toLowerCase(),
    generatedByName: caller.displayName || caller.email || 'Administrator',
    ...(cleanNotes ? { notes: cleanNotes } : {}),
  };
}

export async function parentIssueStudentAccessCodeServer(params: {
  caller: VerifiedUserContext;
  studentId: string;
  expiresInDays?: number;
  notes?: string;
}): Promise<GeneratedAccessCodeResult> {
  const { caller, studentId } = params;
  if (caller.role !== 'parent') {
    throw new HttpAuthError(
      403,
      'Only active Parent accounts may issue student login invitation codes.'
    );
  }

  const studentRes = await fetchRestDocument('students', studentId, caller.rawToken);
  if (!studentRes.exists) {
    throw new HttpAuthError(404, 'Child profile was not found.');
  }

  const linkedUids = Array.isArray(studentRes.data.learnerAccessUids)
    ? studentRes.data.learnerAccessUids.filter((u): u is string => typeof u === 'string')
    : [];
  if (!linkedUids.includes(caller.uid)) {
    throw new HttpAuthError(
      403,
      'You can only generate student access codes for children linked to your parent account.'
    );
  }

  const studentName = String(studentRes.data.fullName || 'Student').slice(0, 120);
  const teacherId = String(studentRes.data.teacherId || 'platform_owner').slice(0, 128);
  const studentAdminUids = Array.isArray(studentRes.data.adminAccessUids)
    ? studentRes.data.adminAccessUids.filter((u): u is string => typeof u === 'string')
    : [];
  const activeAdminUids = await fetchActiveAdminUids(caller);
  const adminAccessUids = Array.from(new Set([...activeAdminUids, ...studentAdminUids])).slice(0, 20);

  const plaintextCode = generatePlaintextAccessCode();
  const maskedCode = maskAccessCode(plaintextCode);
  const codeHash = hashAccessCode(plaintextCode);
  const encryptedCode = encryptAccessCode(plaintextCode, codeHash);
  const days =
    typeof params.expiresInDays === 'number' && Number.isFinite(params.expiresInDays)
      ? Math.max(1, Math.min(30, Math.round(params.expiresInDays)))
      : PARENT_STUDENT_CODE_DEFAULT_DAYS;
  const expiresAtIso = resolveExpiryIso(days);
  const generatedAtIso = new Date().toISOString();
  const cleanNotes =
    typeof params.notes === 'string' && params.notes.trim()
      ? params.notes.trim().slice(0, 200)
      : `Issued by parent for ${studentName}`;

  await commitRestWrites(
    [
      {
        update: {
          name: getDocPath('learnerAccessCodes', codeHash),
          fields: encodeFields({
            codeHash,
            maskedCode,
            ...(encryptedCode ? { encryptedCode } : {}),
            studentId,
            studentName,
            teacherId,
            allowedRole: 'student',
            status: 'unused',
            expiresAt: { __timestampIso: expiresAtIso },
            expiresAtIso,
            generatedAtIso,
            generatedByUid: caller.uid,
            generatedByEmail: (caller.email || '').toLowerCase().slice(0, 160),
            generatedByName: (caller.displayName || caller.email || 'Parent').slice(0, 120),
            generatedByRole: 'parent',
            adminAccessUids,
            notes: cleanNotes,
          }),
        },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      },
    ],
    caller.rawToken
  );

  await appendAuditLogBestEffort({
    caller,
    action: 'parent_issued_student_access_code',
    targetType: 'learnerAccessCode',
    targetId: codeHash.slice(0, 32),
    summary: `Parent ${caller.email || caller.uid} issued student code ${maskedCode} for child ${studentName}.`,
  });

  await createStaffNotificationBestEffort({
    caller,
    category: 'link_request',
    severity: 'info',
    actionStatus: 'info',
    title: `Parent issued student code for ${studentName}`,
    message: `${caller.displayName || caller.email || 'Parent'} generated single-use student code ${maskedCode} for ${studentName}.`,
    targetType: 'learnerAccessCode',
    targetId: codeHash.slice(0, 32),
  });

  return {
    code: plaintextCode,
    maskedCode,
    codeHash,
    studentId,
    studentName,
    teacherId,
    allowedRole: 'student',
    status: 'unused',
    expiresAtIso,
    generatedAtIso,
    generatedByUid: caller.uid,
    generatedByEmail: (caller.email || '').toLowerCase(),
    generatedByName: caller.displayName || caller.email || 'Parent',
    notes: cleanNotes,
  };
}

export async function bulkGenerateLearnerAccessCodesServer(params: {
  caller: VerifiedUserContext;
  studentIds: string[];
  allowedRole?: AccessCodeAllowedRole;
  expiresInDays?: number;
  expiresAtIso?: string;
  notes?: string;
}): Promise<{
  generated: GeneratedAccessCodeResult[];
  errors: Array<{ studentId: string; message: string }>;
}> {
  const uniqueIds = Array.from(
    new Set(
      (params.studentIds || []).filter(
        (id) => typeof id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(id) && id.length <= 128
      )
    )
  ).slice(0, MAX_BULK_STUDENTS);

  if (uniqueIds.length === 0) {
    throw new HttpAuthError(400, 'Select at least one valid student to generate access codes.');
  }

  const expiresAtIso = resolveExpiryIso(params.expiresInDays, params.expiresAtIso);
  const allowedRole = normalizeAllowedRole(params.allowedRole);
  const generatedAtIso = new Date().toISOString();
  const cleanNotes = typeof params.notes === 'string' ? params.notes.trim().slice(0, 200) : '';
  const activeAdminUids = await fetchActiveAdminUids(params.caller);

  const generated: GeneratedAccessCodeResult[] = [];
  const errors: Array<{ studentId: string; message: string }> = [];
  const writes: CommitWriteInput[] = [];

  for (const studentId of uniqueIds) {
    try {
      const studentRes = await fetchRestDocument('students', studentId, params.caller.rawToken);
      if (!studentRes.exists) {
        errors.push({ studentId, message: 'Student profile not found.' });
        continue;
      }
      const studentName = String(studentRes.data.fullName || 'Student').slice(0, 120);
      const teacherId = String(studentRes.data.teacherId || 'platform_owner').slice(0, 128);
      const studentAdminUids = Array.isArray(studentRes.data.adminAccessUids)
        ? studentRes.data.adminAccessUids.filter((u): u is string => typeof u === 'string')
        : [];
      const adminAccessUids = Array.from(
        new Set([...activeAdminUids, ...studentAdminUids])
      ).slice(0, 20);

      const plaintextCode = generatePlaintextAccessCode();
      const maskedCode = maskAccessCode(plaintextCode);
      const codeHash = hashAccessCode(plaintextCode);
      const encryptedCode = encryptAccessCode(plaintextCode, codeHash);

      writes.push({
        update: {
          name: getDocPath('learnerAccessCodes', codeHash),
          fields: encodeFields({
            codeHash,
            maskedCode,
            ...(encryptedCode ? { encryptedCode } : {}),
            studentId,
            studentName,
            teacherId,
            allowedRole,
            status: 'unused',
            expiresAt: { __timestampIso: expiresAtIso },
            expiresAtIso,
            generatedAtIso,
            generatedByUid: params.caller.uid,
            generatedByEmail: (params.caller.email || '').toLowerCase().slice(0, 160),
            generatedByName: (
              params.caller.displayName ||
              params.caller.email ||
              'Administrator'
            ).slice(0, 120),
            adminAccessUids,
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          }),
        },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      });

      generated.push({
        code: plaintextCode,
        maskedCode,
        codeHash,
        studentId,
        studentName,
        teacherId,
        allowedRole,
        status: 'unused',
        expiresAtIso,
        generatedAtIso,
        generatedByUid: params.caller.uid,
        generatedByEmail: (params.caller.email || '').toLowerCase(),
        generatedByName: params.caller.displayName || params.caller.email || 'Administrator',
        ...(cleanNotes ? { notes: cleanNotes } : {}),
      });
    } catch (err) {
      errors.push({
        studentId,
        message: err instanceof Error ? err.message : 'Unable to generate code.',
      });
    }
  }

  if (writes.length > 0) {
    await commitRestWrites(writes, params.caller.rawToken);
    await appendAuditLogBestEffort({
      caller: params.caller,
      action: 'learner_access_codes_bulk_generated',
      targetType: 'learnerAccessCode',
      targetId: `bulk_${writes.length}`,
      summary: `Bulk-generated ${writes.length} learner access code(s) (${allowedRole}, expires ${expiresAtIso.slice(0, 10)}).`,
    });
  }

  return { generated, errors };
}

export async function revokeLearnerAccessCodeServer(params: {
  caller: VerifiedUserContext;
  codeHash: string;
  reason?: string;
}): Promise<{ revoked: boolean; codeHash: string; revokedAtIso: string }> {
  const { caller, codeHash } = params;
  if (!/^[a-f0-9]{64}$/.test(codeHash)) {
    throw new HttpAuthError(400, 'Invalid access code identifier.');
  }

  const existingRes = await fetchRestDocument('learnerAccessCodes', codeHash, caller.rawToken);
  if (!existingRes.exists) {
    throw new HttpAuthError(404, 'Learner access code record was not found.');
  }
  const currentStatus = String(existingRes.data.status || '');
  if (currentStatus !== 'unused') {
    throw new HttpAuthError(
      400,
      `Only unused access codes can be revoked (current status: ${currentStatus}).`
    );
  }

  const revokedAtIso = new Date().toISOString();
  const revokeReason =
    typeof params.reason === 'string' && params.reason.trim()
      ? params.reason.trim().slice(0, 240)
      : 'Revoked by administrator';

  await commitRestWrites(
    [
      {
        update: {
          name: getDocPath('learnerAccessCodes', codeHash),
          fields: encodeFields({
            status: 'revoked',
            revokedAtIso,
            revokedByUid: caller.uid,
            revokedByEmail: (caller.email || '').toLowerCase().slice(0, 160),
            revokeReason,
          }),
        },
        updateMask: {
          fieldPaths: [
            'status',
            'revokedAtIso',
            'revokedByUid',
            'revokedByEmail',
            'revokeReason',
          ],
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: existingRes.updateTime
          ? { updateTime: existingRes.updateTime }
          : { exists: true },
      },
    ],
    caller.rawToken
  );

  await appendAuditLogBestEffort({
    caller,
    action: 'learner_access_code_revoked',
    targetType: 'learnerAccessCode',
    targetId: codeHash.slice(0, 32),
    summary: `Revoked ${String(existingRes.data.maskedCode || codeHash.slice(0, 12))} for ${String(
      existingRes.data.studentName || 'student'
    )}. Reason: ${revokeReason}`,
  });

  return { revoked: true, codeHash, revokedAtIso };
}

export async function retrieveLearnerAccessCodeServer(params: {
  caller: VerifiedUserContext;
  codeHash: string;
}): Promise<RetrievedAccessCodeResult> {
  const { caller, codeHash } = params;
  if (
    caller.role !== 'owner' &&
    !(caller.role === 'admin' && caller.adminScopes.canManageAccessCodes)
  ) {
    throw new HttpAuthError(
      403,
      'Only the Platform Owner or an Administrator with Access Code permissions may reveal active codes.'
    );
  }
  if (!/^[a-f0-9]{64}$/.test(codeHash)) {
    throw new HttpAuthError(400, 'Invalid access code identifier.');
  }

  const docRes = await fetchRestDocument('learnerAccessCodes', codeHash, caller.rawToken);
  if (!docRes.exists) {
    throw new HttpAuthError(404, 'Learner access code record was not found.');
  }

  if (caller.role !== 'owner') {
    const adminAccessUids = Array.isArray(docRes.data.adminAccessUids)
      ? docRes.data.adminAccessUids.filter((u): u is string => typeof u === 'string')
      : [];
    const generatedByUid = String(docRes.data.generatedByUid || '');
    if (!adminAccessUids.includes(caller.uid) && generatedByUid !== caller.uid) {
      throw new HttpAuthError(
        403,
        'You do not have administrative access to retrieve this learner access code.'
      );
    }
  }

  const status = String(docRes.data.status || '');
  if (status === 'used') {
    throw new HttpAuthError(
      400,
      'Used access codes cannot be revealed. Issue a new access code if needed.'
    );
  }
  if (status === 'revoked') {
    throw new HttpAuthError(
      400,
      'Revoked access codes cannot be revealed. Generate a replacement code instead.'
    );
  }
  if (status !== 'unused') {
    throw new HttpAuthError(400, 'Only active unused access codes can be revealed.');
  }

  const expiresAtIso = String(docRes.data.expiresAtIso || '');
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    throw new HttpAuthError(
      400,
      'Expired access codes cannot be revealed. Click Replace to issue a new code.'
    );
  }

  const storedCodeHash = String(docRes.data.codeHash || '');
  if (storedCodeHash !== codeHash) {
    throw new HttpAuthError(422, 'Access code record hash mismatch.');
  }

  // Ensure encryption key is configured on the server before checking stored payload
  resolveAccessCodeEncryptionKey(true);

  const encryptedCode =
    typeof docRes.data.encryptedCode === 'string' ? docRes.data.encryptedCode.trim() : '';
  if (!encryptedCode) {
    throw new HttpAuthError(
      404,
      'This access code was created before encrypted recovery was enabled. Click Replace to issue a new recoverable code.'
    );
  }

  const plaintext = decryptAccessCode(encryptedCode, codeHash);
  if (!plaintext) {
    throw new HttpAuthError(422, 'Decrypted access code payload is empty.');
  }

  const computedHash = hashAccessCode(plaintext);
  const a = Buffer.from(computedHash, 'utf8');
  const b = Buffer.from(codeHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new HttpAuthError(
      422,
      'Decrypted access code failed cryptographic integrity verification.'
    );
  }

  const maskedCode = String(docRes.data.maskedCode || maskAccessCode(plaintext));
  const studentId = String(docRes.data.studentId || '');
  const studentName = String(docRes.data.studentName || 'Student');
  const allowedRole = normalizeAllowedRole(docRes.data.allowedRole);

  await appendAuditLogBestEffort({
    caller,
    action: 'learner_access_code_retrieved',
    targetType: 'learnerAccessCode',
    targetId: codeHash.slice(0, 32),
    summary: `Retrieved active code ${maskedCode} for student ${studentName}.`,
  });

  return {
    code: plaintext,
    maskedCode,
    codeHash,
    studentId,
    studentName,
    allowedRole,
    expiresAtIso,
  };
}

export async function validateLearnerAccessCodeServer(params: {
  caller: VerifiedUserContext;
  rawCode: string;
  attemptKey: string;
}): Promise<ValidateAccessCodeResult> {
  assertAccessCodeAttemptRateLimit(`validate:${params.attemptKey}`);

  const normalized = normalizeAccessCodeInput(params.rawCode);
  if (!normalized || normalized.length < 8) {
    return {
      valid: false,
      canClaim: false,
      status: 'invalid',
      maskedCode: '',
      message: 'Enter a valid ZetaHub Acad learner access code (e.g. ZHA-XXXX-XXXX-XXXX).',
    };
  }

  const maskedCode = maskAccessCode(normalized);
  const codeHash = hashAccessCode(normalized);
  const docRes = await fetchRestDocument('learnerAccessCodes', codeHash, params.caller.rawToken, {
    allowForbidden: true,
  });

  if (!docRes.exists || docRes.forbidden) {
    return {
      valid: false,
      canClaim: false,
      status: 'invalid',
      maskedCode,
      message: 'Invalid or unrecognized learner access code.',
    };
  }

  const status = String(docRes.data.status || '');
  const expiresAtIso = String(docRes.data.expiresAtIso || '');
  const allowedRole = normalizeAllowedRole(docRes.data.allowedRole);
  const studentName = String(docRes.data.studentName || 'Student');

  if (status === 'revoked') {
    return {
      valid: false,
      canClaim: false,
      status: 'revoked',
      maskedCode,
      message: 'This access code has been revoked. Please request a new code from an administrator.',
    };
  }
  if (status === 'used') {
    return {
      valid: false,
      canClaim: false,
      status: 'used',
      maskedCode,
      message: 'This access code has already been redeemed.',
    };
  }

  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    return {
      valid: false,
      canClaim: false,
      status: 'expired',
      maskedCode,
      expiresAtIso,
      message: 'This learner access code has expired. Ask an administrator for a replacement.',
    };
  }

  if (params.caller.role !== 'student' && params.caller.role !== 'parent') {
    return {
      valid: true,
      canClaim: false,
      status: 'unused',
      maskedCode,
      studentName,
      allowedRole,
      expiresAtIso,
      message: 'Code is active. Sign in with a Student or Parent account to claim it.',
    };
  }

  if (allowedRole !== 'any' && allowedRole !== params.caller.role) {
    return {
      valid: false,
      canClaim: false,
      status: 'role_mismatch',
      maskedCode,
      allowedRole,
      expiresAtIso,
      message: `This access code is reserved for a ${allowedRole} account.`,
    };
  }

  return {
    valid: true,
    canClaim: true,
    status: 'unused',
    maskedCode,
    studentName,
    allowedRole,
    expiresAtIso,
    message: `Verified code for ${studentName}. Ready to link to your account.`,
  };
}

export async function claimLearnerAccessCodeServer(params: {
  caller: VerifiedUserContext;
  rawCode: string;
  attemptKey: string;
}): Promise<ClaimAccessCodeResult> {
  assertAccessCodeAttemptRateLimit(`claim:${params.attemptKey}`);

  const { caller } = params;
  if (caller.role !== 'student' && caller.role !== 'parent') {
    throw new HttpAuthError(
      403,
      'Only Student or Parent accounts may claim a learner access code.'
    );
  }
  if (!caller.email) {
    throw new HttpAuthError(400, 'A verified email address is required to claim an access code.');
  }

  const normalized = normalizeAccessCodeInput(params.rawCode);
  if (!normalized || normalized.length < 8) {
    throw new HttpAuthError(400, 'Enter a valid learner access code (ZHA-XXXX-XXXX-XXXX).');
  }

  const codeHash = hashAccessCode(normalized);
  const maskedCode = maskAccessCode(normalized);

  return withCodeClaimLock(codeHash, async () => {
    const codeRes = await fetchRestDocument('learnerAccessCodes', codeHash, caller.rawToken, {
      allowForbidden: true,
    });

    if (!codeRes.exists || codeRes.forbidden) {
      throw new HttpAuthError(404, 'Invalid or unrecognized learner access code.');
    }

    const status = String(codeRes.data.status || '');
    const expiresAtIso = String(codeRes.data.expiresAtIso || '');
    const allowedRole = normalizeAllowedRole(codeRes.data.allowedRole);
    const studentId = String(codeRes.data.studentId || '');
    const studentName = String(codeRes.data.studentName || 'Student');

    if (status === 'revoked') {
      throw new HttpAuthError(
        400,
        'This access code has been revoked. Please contact an administrator for a new code.'
      );
    }
    if (status === 'used') {
      throw new HttpAuthError(409, 'This access code has already been used.');
    }
    const expiresMs = Date.parse(expiresAtIso);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      throw new HttpAuthError(
        400,
        'This learner access code has expired. Please contact an administrator for a new code.'
      );
    }
    if (allowedRole !== 'any' && allowedRole !== caller.role) {
      throw new HttpAuthError(
        403,
        `This access code is restricted to a ${allowedRole} account.`
      );
    }
    if (!studentId || !/^[a-zA-Z0-9_\-]+$/.test(studentId)) {
      throw new HttpAuthError(400, 'Access code is missing a valid student reference.');
    }

    // Check BEFORE consuming the code if the learner already has access to this student
    const preCheckStudent = await fetchRestDocument('students', studentId, caller.rawToken, {
      allowForbidden: true,
    });
    if (preCheckStudent.exists && !preCheckStudent.forbidden) {
      const currentAccessUids = Array.isArray(preCheckStudent.data.learnerAccessUids)
        ? preCheckStudent.data.learnerAccessUids
        : [];
      if (currentAccessUids.includes(caller.uid)) {
        throw new HttpAuthError(
          400,
          `Your account is already linked to ${studentName}. This unused access code was not consumed.`
        );
      }
    }

    const usedAtIso = new Date().toISOString();

    // Step 1: Atomically claim single-use code with optimistic concurrency check
    await commitRestWrites(
      [
        {
          update: {
            name: getDocPath('learnerAccessCodes', codeHash),
            fields: encodeFields({
              status: 'used',
              usedAtIso,
              usedByUid: caller.uid,
              usedByEmail: (caller.email ?? '').toLowerCase().slice(0, 160),
            }),
          },
          updateMask: {
            fieldPaths: ['status', 'usedAtIso', 'usedByUid', 'usedByEmail'],
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: codeRes.updateTime
            ? { updateTime: codeRes.updateTime }
            : { exists: true },
        },
      ],
      caller.rawToken
    );

    // Step 2: Link ONLY the matching student record to this authenticated learner UID
    await commitRestWrites(
      [
        {
          update: {
            name: getDocPath('students', studentId),
            fields: encodeFields({
              lastClaimedInviteCode: codeHash,
            }),
          },
          updateMask: {
            fieldPaths: ['lastClaimedInviteCode'],
          },
          updateTransforms: [
            {
              fieldPath: 'learnerAccessUids',
              appendMissingElements: { values: [{ stringValue: caller.uid }] },
            },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: true },
        },
      ],
      caller.rawToken
    );

    // Step 3: Mirror linkedStudentIds on caller's platformUsers/{uid} document with studentId at index 0
    const userRes = await fetchRestDocument('platformUsers', caller.uid, caller.rawToken);
    if (userRes.exists) {
      const prevLinked = Array.isArray(userRes.data.linkedStudentIds)
        ? userRes.data.linkedStudentIds.filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(id)
          )
        : [];
      const nextLinked = [studentId, ...prevLinked.filter((id) => id !== studentId)].slice(0, 20);
      await commitRestWrites(
        [
          {
            update: {
              name: getDocPath('platformUsers', caller.uid),
              fields: encodeFields({
                linkedStudentIds: nextLinked,
              }),
            },
            updateMask: { fieldPaths: ['linkedStudentIds'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: true },
          },
        ],
        caller.rawToken
      );
    }

    await appendAuditLogBestEffort({
      caller,
      action: 'learner_access_code_claimed',
      targetType: 'student',
      targetId: studentId,
      summary: `${caller.email} redeemed single-use access code ${maskedCode} for ${studentName}.`,
    });

    return {
      claimed: true,
      studentId,
      studentName,
      maskedCode,
      codeHash,
      usedAtIso,
    };
  });
}
