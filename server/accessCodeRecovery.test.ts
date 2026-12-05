import assert from 'assert';
import crypto from 'crypto';
import {
  decryptAccessCode,
  encryptAccessCode,
  generatePlaintextAccessCode,
  hashAccessCode,
  resolveAccessCodeEncryptionKey,
  retrieveLearnerAccessCodeServer,
} from './accessCodeService.ts';
import { HttpAuthError, type VerifiedUserContext } from './firebaseAuth.ts';

function makeCaller(overrides: Partial<VerifiedUserContext> = {}): VerifiedUserContext {
  return {
    uid: 'owner_uid_1',
    email: 'scophiej2@gmail.com',
    displayName: 'Platform Owner',
    role: 'owner',
    status: 'active',
    adminScopes: {
      canManageAccessCodes: true,
      canManageStudents: true,
      canManageCourses: true,
      canManageLinkRequests: true,
      canManagePricing: true,
      canManagePayments: true,
      canManageTeachers: true,
    },
    rawToken: 'mock-firebase-id-token',
    ...overrides,
  };
}

function makeFirestoreDocResponse(fields: Record<string, unknown>) {
  const encoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === 'string') {
      encoded[k] = { stringValue: v };
    } else if (Array.isArray(v)) {
      encoded[k] = { arrayValue: { values: v.map((item) => ({ stringValue: String(item) })) } };
    }
  }
  return new Response(JSON.stringify({ fields: encoded }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function runTests() {
  const prevKey = process.env.ACCESS_CODE_ENCRYPTION_KEY;
  const origFetch = globalThis.fetch;

  try {
    // 1. Key resolution tests
    delete process.env.ACCESS_CODE_ENCRYPTION_KEY;
    assert.strictEqual(resolveAccessCodeEncryptionKey(false), null);
    assert.throws(
      () => resolveAccessCodeEncryptionKey(true),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 503
    );

    process.env.ACCESS_CODE_ENCRYPTION_KEY = 'too-short-key';
    assert.throws(
      () => resolveAccessCodeEncryptionKey(false),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 500
    );

    // 64-char hex key
    const hexKey = crypto.randomBytes(32).toString('hex');
    process.env.ACCESS_CODE_ENCRYPTION_KEY = hexKey;
    assert.strictEqual(resolveAccessCodeEncryptionKey(true)?.length, 32);

    // 44-char base64 key
    process.env.ACCESS_CODE_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
    assert.strictEqual(resolveAccessCodeEncryptionKey(true)?.length, 32);

    // 32-byte UTF-8 key
    process.env.ACCESS_CODE_ENCRYPTION_KEY = 'ZetaHubAcadSecretKey32BytesExact';
    assert.strictEqual(resolveAccessCodeEncryptionKey(true)?.length, 32);

    // 2. AES-256-GCM encryption & decryption round-trip + schema bounds
    process.env.ACCESS_CODE_ENCRYPTION_KEY = hexKey;
    const code = generatePlaintextAccessCode();
    const codeHash = hashAccessCode(code);
    const encrypted = encryptAccessCode(code, codeHash);
    assert.ok(encrypted, 'Expected encrypted payload when key is configured');
    assert.ok(encrypted.length >= 64 && encrypted.length <= 256);
    assert.match(encrypted, /^v1\.[0-9a-f]{24}\.[0-9a-f]{32}\.[0-9a-f]+$/);
    assert.ok(!encrypted.includes(code), 'Encrypted payload must never contain plaintext code');

    const decrypted = decryptAccessCode(encrypted, codeHash);
    assert.strictEqual(decrypted, code);

    // 3. Reject tampered ciphertext / tag / wrong AAD hash
    const tampered = `${encrypted.slice(0, -2)}${encrypted.endsWith('aa') ? 'bb' : 'aa'}`;
    assert.throws(
      () => decryptAccessCode(tampered, codeHash),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 422
    );
    assert.throws(
      () => decryptAccessCode(encrypted, 'f'.repeat(64)),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 422
    );

    // 4. Retrieval authorization, lifecycle guards & audit safety
    const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const auditPayloads: string[] = [];

    const mockFetchWithDoc = (docFields: Record<string, unknown>): typeof fetch => {
      return async (input, init) => {
        const url = String(input);
        if (url.includes(':commit')) {
          if (typeof init?.body === 'string') {
            auditPayloads.push(init.body);
          }
          return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
        }
        return makeFirestoreDocResponse(docFields);
      };
    };

    // Owner retrieves active unused code
    globalThis.fetch = mockFetchWithDoc({
      codeHash,
      maskedCode: `ZHA-••••-••••-${code.slice(-4)}`,
      encryptedCode: encrypted,
      studentId: 'stu_1',
      studentName: 'Tahir Salawu',
      allowedRole: 'any',
      status: 'unused',
      expiresAtIso: futureIso,
      generatedByUid: 'owner_uid_1',
      adminAccessUids: ['admin_uid_1'],
    });

    const retrieved = await retrieveLearnerAccessCodeServer({
      caller: makeCaller(),
      codeHash,
    });
    assert.strictEqual(retrieved.code, code);
    assert.strictEqual(retrieved.studentName, 'Tahir Salawu');
    assert.ok(auditPayloads.length > 0);
    assert.ok(!auditPayloads.join('\n').includes(code), 'Audit log must not contain plaintext code');
    assert.ok(!auditPayloads.join('\n').includes(hexKey), 'Audit log must not contain encryption key');

    // Authorized scoped admin can retrieve
    const adminRetrieved = await retrieveLearnerAccessCodeServer({
      caller: makeCaller({ uid: 'admin_uid_1', role: 'admin', email: 'admin@example.com' }),
      codeHash,
    });
    assert.strictEqual(adminRetrieved.code, code);

    // Unscoped admin & non-admin roles blocked (403)
    await assert.rejects(
      () =>
        retrieveLearnerAccessCodeServer({
          caller: makeCaller({
            uid: 'admin_uid_2',
            role: 'admin',
            adminScopes: {
              canManageAccessCodes: false,
              canManageStudents: true,
              canManageCourses: false,
              canManageLinkRequests: false,
              canManagePricing: false,
              canManagePayments: false,
              canManageTeachers: false,
            },
          }),
          codeHash,
        }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 403
    );

    await assert.rejects(
      () =>
        retrieveLearnerAccessCodeServer({
          caller: makeCaller({ uid: 'student_1', role: 'student' }),
          codeHash,
        }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 403
    );

    // Scoped admin not in adminAccessUids blocked (403)
    await assert.rejects(
      () =>
        retrieveLearnerAccessCodeServer({
          caller: makeCaller({ uid: 'other_admin_uid', role: 'admin' }),
          codeHash,
        }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 403
    );

    // Used code blocked
    globalThis.fetch = mockFetchWithDoc({
      codeHash,
      maskedCode: `ZHA-••••-••••-${code.slice(-4)}`,
      encryptedCode: encrypted,
      studentId: 'stu_1',
      studentName: 'Tahir Salawu',
      allowedRole: 'any',
      status: 'used',
      expiresAtIso: futureIso,
    });
    await assert.rejects(
      () => retrieveLearnerAccessCodeServer({ caller: makeCaller(), codeHash }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 400
    );

    // Revoked code blocked
    globalThis.fetch = mockFetchWithDoc({
      codeHash,
      maskedCode: `ZHA-••••-••••-${code.slice(-4)}`,
      encryptedCode: encrypted,
      studentId: 'stu_1',
      studentName: 'Tahir Salawu',
      allowedRole: 'any',
      status: 'revoked',
      expiresAtIso: futureIso,
    });
    await assert.rejects(
      () => retrieveLearnerAccessCodeServer({ caller: makeCaller(), codeHash }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 400
    );

    // Expired code blocked
    globalThis.fetch = mockFetchWithDoc({
      codeHash,
      maskedCode: `ZHA-••••-••••-${code.slice(-4)}`,
      encryptedCode: encrypted,
      studentId: 'stu_1',
      studentName: 'Tahir Salawu',
      allowedRole: 'any',
      status: 'unused',
      expiresAtIso: pastIso,
    });
    await assert.rejects(
      () => retrieveLearnerAccessCodeServer({ caller: makeCaller(), codeHash }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 400
    );

    // Legacy code without encryptedCode returns clear 404
    globalThis.fetch = mockFetchWithDoc({
      codeHash,
      maskedCode: `ZHA-••••-••••-${code.slice(-4)}`,
      studentId: 'stu_1',
      studentName: 'Tahir Salawu',
      allowedRole: 'any',
      status: 'unused',
      expiresAtIso: futureIso,
    });
    await assert.rejects(
      () => retrieveLearnerAccessCodeServer({ caller: makeCaller(), codeHash }),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 404
    );

    console.log('ALL_ACCESS_CODE_RECOVERY_TESTS_PASSED');
  } finally {
    globalThis.fetch = origFetch;
    if (prevKey === undefined) {
      delete process.env.ACCESS_CODE_ENCRYPTION_KEY;
    } else {
      process.env.ACCESS_CODE_ENCRYPTION_KEY = prevKey;
    }
  }
}

runTests().catch((err) => {
  console.error('Test failure:', err);
  process.exit(1);
});
