import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const BOOTSTRAP_OWNER_EMAIL = 'scophiej2@gmail.com';

export interface TeacherPermissionsPayload {
  canManageStudents: boolean;
  canManageLessonPlans: boolean;
  canManageClassReports: boolean;
  canUseAiReports: boolean;
  canManageHomework: boolean;
  canManageMonthlyReports: boolean;
  canManageIntegrations: boolean;
}

const FULL_OWNER_PERMISSIONS: TeacherPermissionsPayload = {
  canManageStudents: true,
  canManageLessonPlans: true,
  canManageClassReports: true,
  canUseAiReports: true,
  canManageHomework: true,
  canManageMonthlyReports: true,
  canManageIntegrations: true,
};

export class HttpAuthError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

function readFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as {
    projectId?: string;
    firestoreDatabaseId?: string;
  };
  const projectId = envProjectId || parsed.projectId;
  if (!projectId) {
    throw new Error('Firebase projectId is missing in firebase-applet-config.json.');
  }
  return {
    projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId?.trim() || '(default)',
  };
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error('Unable to fetch Firebase token verification certificates.');
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await response.json()) as Record<string, string>;

  certCache = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

export interface AdminScopesPayload {
  canManageAccessCodes: boolean;
  canManageStudents: boolean;
  canManageCourses: boolean;
  canManageLinkRequests: boolean;
  canManagePricing: boolean;
  canManagePayments: boolean;
  canManageTeachers: boolean;
}

export const FULL_OWNER_ADMIN_SCOPES: AdminScopesPayload = {
  canManageAccessCodes: true,
  canManageStudents: true,
  canManageCourses: true,
  canManageLinkRequests: true,
  canManagePricing: true,
  canManagePayments: true,
  canManageTeachers: true,
};

export const NONE_ADMIN_SCOPES: AdminScopesPayload = {
  canManageAccessCodes: false,
  canManageStudents: false,
  canManageCourses: false,
  canManageLinkRequests: false,
  canManagePricing: false,
  canManagePayments: false,
  canManageTeachers: false,
};

export interface VerifiedTeacherToken {
  uid: string;
  email?: string;
  rawToken: string;
}

export interface VerifiedStaffContext {
  uid: string;
  email?: string;
  displayName?: string;
  role: 'owner' | 'admin' | 'teacher';
  status: 'active';
  permissions: TeacherPermissionsPayload;
  adminScopes: AdminScopesPayload;
  rawToken: string;
}

export async function verifyFirebaseBearerToken(
  authorizationHeader: string | undefined
): Promise<VerifiedTeacherToken> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    throw new HttpAuthError(401, 'Authentication required. Please sign in again.');
  }

  const token = authorizationHeader.slice('Bearer '.length).trim();
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new HttpAuthError(401, 'Invalid authentication token format.');
  }

  const [headerB64, payloadB64, signatureB64] = segments;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    user_id?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
  } catch {
    throw new HttpAuthError(401, 'Unable to decode authentication token.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new HttpAuthError(401, 'Unsupported authentication token algorithm.');
  }

  const certs = await getGooglePublicCerts();
  const pem = certs[header.kid];
  if (!pem) {
    throw new HttpAuthError(401, 'Authentication key could not be verified. Please sign in again.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(pem, decodeBase64Url(signatureB64));
  if (!signatureValid) {
    throw new HttpAuthError(401, 'Invalid authentication token signature.');
  }

  const { projectId } = readFirebaseConfig();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) {
    throw new HttpAuthError(401, 'Authentication token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new HttpAuthError(401, 'Authentication token issuer mismatch.');
  }
  const uid = payload.sub || payload.user_id || '';
  if (!uid || uid.length > 128) {
    throw new HttpAuthError(401, 'Authentication token subject is missing.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new HttpAuthError(401, 'Your sign-in session has expired. Please refresh and try again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new HttpAuthError(401, 'Authentication token issue time is invalid.');
  }
  if (payload.email_verified !== true) {
    throw new HttpAuthError(401, 'A verified email address is required.');
  }

  return {
    uid,
    email: payload.email,
    rawToken: token,
  };
}

interface FirestoreRestValue {
  stringValue?: string;
  booleanValue?: boolean;
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

export function getFirebaseConfigForServer(): { projectId: string; firestoreDatabaseId: string } {
  return readFirebaseConfig();
}

export type PlatformRoleName = 'owner' | 'admin' | 'teacher' | 'student' | 'parent';

export interface VerifiedUserContext {
  uid: string;
  email?: string;
  displayName?: string;
  role: PlatformRoleName;
  status: 'active' | 'pending' | 'suspended';
  adminScopes: AdminScopesPayload;
  rawToken: string;
}

function parseAdminScopesFromFields(
  fields: Record<string, FirestoreRestValue> | undefined,
  role: PlatformRoleName
): AdminScopesPayload {
  if (role === 'owner') return { ...FULL_OWNER_ADMIN_SCOPES };
  if (role !== 'admin') return { ...NONE_ADMIN_SCOPES };
  const scopeFields = fields?.adminScopes?.mapValue?.fields ?? {};
  return {
    canManageAccessCodes: Boolean(scopeFields.canManageAccessCodes?.booleanValue),
    canManageStudents: Boolean(scopeFields.canManageStudents?.booleanValue),
    canManageCourses: Boolean(scopeFields.canManageCourses?.booleanValue),
    canManageLinkRequests: Boolean(scopeFields.canManageLinkRequests?.booleanValue),
    canManagePricing: Boolean(scopeFields.canManagePricing?.booleanValue),
    canManagePayments: Boolean(scopeFields.canManagePayments?.booleanValue),
    canManageTeachers: Boolean(scopeFields.canManageTeachers?.booleanValue),
  };
}

function parseTeacherPermissionsFromFields(
  fields: Record<string, FirestoreRestValue> | undefined
): TeacherPermissionsPayload {
  const permFields = fields?.permissions?.mapValue?.fields ?? {};
  return {
    canManageStudents: Boolean(permFields.canManageStudents?.booleanValue),
    canManageLessonPlans: Boolean(permFields.canManageLessonPlans?.booleanValue),
    canManageClassReports: Boolean(permFields.canManageClassReports?.booleanValue),
    canUseAiReports: Boolean(permFields.canUseAiReports?.booleanValue),
    canManageHomework: Boolean(permFields.canManageHomework?.booleanValue),
    canManageMonthlyReports: Boolean(permFields.canManageMonthlyReports?.booleanValue),
    canManageIntegrations: Boolean(permFields.canManageIntegrations?.booleanValue),
  };
}

export async function verifyAuthenticatedUserRole(
  authorizationHeader: string | undefined,
  allowedRoles: PlatformRoleName[]
): Promise<VerifiedUserContext> {
  const verified = await verifyFirebaseBearerToken(authorizationHeader);
  const normalizedEmail = (verified.email || '').trim().toLowerCase();

  if (normalizedEmail === BOOTSTRAP_OWNER_EMAIL && allowedRoles.includes('owner')) {
    return {
      uid: verified.uid,
      email: verified.email,
      displayName: 'Platform Owner',
      role: 'owner',
      status: 'active',
      adminScopes: { ...FULL_OWNER_ADMIN_SCOPES },
      rawToken: verified.rawToken,
    };
  }

  const { projectId, firestoreDatabaseId } = readFirebaseConfig();
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(
    firestoreDatabaseId
  )}/documents/platformUsers/${encodeURIComponent(verified.uid)}`;

  let resp: Response;
  try {
    resp = await fetch(docUrl, {
      headers: {
        Authorization: `Bearer ${verified.rawToken}`,
      },
    });
  } catch {
    throw new HttpAuthError(
      503,
      'Unable to verify account role right now. Please try again.'
    );
  }

  if (resp.status === 404 || resp.status === 403) {
    throw new HttpAuthError(
      403,
      'Your account profile is not yet registered or lacks permission for this action.'
    );
  }
  if (!resp.ok) {
    throw new HttpAuthError(503, 'Unable to verify user profile from Firestore.');
  }

  const docJson = (await resp.json()) as {
    fields?: Record<string, FirestoreRestValue>;
  };
  const fields = docJson.fields ?? {};
  const role = (fields.role?.stringValue || '') as PlatformRoleName;
  const status = (fields.status?.stringValue || '') as VerifiedUserContext['status'];
  const displayName = fields.displayName?.stringValue || verified.email || 'User';

  if (status !== 'active') {
    throw new HttpAuthError(403, 'This account is suspended or awaiting activation.');
  }
  if (!allowedRoles.includes(role)) {
    throw new HttpAuthError(
      403,
      'Your account role does not have permission to perform this action.'
    );
  }

  return {
    uid: verified.uid,
    email: verified.email,
    displayName,
    role,
    status: 'active',
    adminScopes: parseAdminScopesFromFields(fields, role),
    rawToken: verified.rawToken,
  };
}

export async function verifyOwnerAuthorization(
  authorizationHeader: string | undefined
): Promise<VerifiedUserContext> {
  return verifyAuthenticatedUserRole(authorizationHeader, ['owner']);
}

export async function verifyAdminOrOwnerAuthorization(
  authorizationHeader: string | undefined,
  requiredScope?: keyof AdminScopesPayload
): Promise<VerifiedUserContext> {
  const ctx = await verifyAuthenticatedUserRole(authorizationHeader, ['owner', 'admin']);
  if (ctx.role === 'admin' && requiredScope && !ctx.adminScopes[requiredScope]) {
    throw new HttpAuthError(
      403,
      'Your administrator scope does not currently permit this operation.'
    );
  }
  return ctx;
}

export async function verifyStaffAuthorization(
  authorizationHeader: string | undefined,
  requiredPermission?: keyof TeacherPermissionsPayload
): Promise<VerifiedStaffContext> {
  const verified = await verifyFirebaseBearerToken(authorizationHeader);
  const normalizedEmail = (verified.email || '').trim().toLowerCase();

  if (normalizedEmail === BOOTSTRAP_OWNER_EMAIL) {
    return {
      uid: verified.uid,
      email: verified.email,
      displayName: 'Platform Owner',
      role: 'owner',
      status: 'active',
      permissions: FULL_OWNER_PERMISSIONS,
      adminScopes: { ...FULL_OWNER_ADMIN_SCOPES },
      rawToken: verified.rawToken,
    };
  }

  const { projectId, firestoreDatabaseId } = readFirebaseConfig();
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(
    firestoreDatabaseId
  )}/documents/platformUsers/${encodeURIComponent(verified.uid)}`;

  let resp: Response;
  try {
    resp = await fetch(docUrl, {
      headers: {
        Authorization: `Bearer ${verified.rawToken}`,
      },
    });
  } catch {
    throw new HttpAuthError(
      503,
      'Unable to verify staff role permissions right now. Please try again.'
    );
  }

  if (resp.status === 404 || resp.status === 403) {
    throw new HttpAuthError(
      403,
      'Staff authorization is required to perform this action.'
    );
  }
  if (!resp.ok) {
    throw new HttpAuthError(503, 'Unable to verify staff role from Firestore.');
  }

  const docJson = (await resp.json()) as {
    fields?: Record<string, FirestoreRestValue>;
  };
  const fields = docJson.fields ?? {};
  const role = fields.role?.stringValue || '';
  const status = fields.status?.stringValue || '';
  const displayName = fields.displayName?.stringValue || verified.email || 'Staff';

  if (status !== 'active') {
    throw new HttpAuthError(
      403,
      'This staff account is currently suspended or awaiting activation.'
    );
  }
  if (role !== 'owner' && role !== 'admin' && role !== 'teacher') {
    throw new HttpAuthError(
      403,
      'Student and parent accounts cannot access staff or administration endpoints.'
    );
  }

  const permissions = parseTeacherPermissionsFromFields(fields);
  const adminScopes = parseAdminScopesFromFields(fields, role as PlatformRoleName);

  if (role === 'teacher' && requiredPermission && !permissions[requiredPermission]) {
    throw new HttpAuthError(
      403,
      'Your teacher permissions do not currently include access to this capability.'
    );
  }

  return {
    uid: verified.uid,
    email: verified.email,
    displayName,
    role: role as VerifiedStaffContext['role'],
    status: 'active',
    permissions: role === 'owner' ? FULL_OWNER_PERMISSIONS : permissions,
    adminScopes,
    rawToken: verified.rawToken,
  };
}
