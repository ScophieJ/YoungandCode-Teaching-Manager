import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  HttpAuthError,
  verifyAdminOrOwnerAuthorization,
  verifyAuthenticatedUserRole,
  verifyOwnerAuthorization,
  verifyStaffAuthorization,
  type VerifiedStaffContext,
} from './server/firebaseAuth.ts';
import {
  bulkGenerateLearnerAccessCodesServer,
  claimLearnerAccessCodeServer,
  generateLearnerAccessCodeServer,
  parentIssueStudentAccessCodeServer,
  revokeLearnerAccessCodeServer,
  validateLearnerAccessCodeServer,
  type AccessCodeAllowedRole,
} from './server/accessCodeService.ts';
import {
  reportSecurityEventServer,
  reviewTeacherApplicationServer,
} from './server/staffWorkflowService.ts';
import { assertRateLimit, getClientAttemptKey } from './server/rateLimit.ts';
import {
  getRecordedWebhookEvent,
  getSafeGatewayStatus,
  initializeCheckoutSession,
  processProviderRefund,
  updateAndTestGatewaySettings,
  verifyAndProcessGatewayWebhook,
  verifyCheckoutTransaction,
} from './server/paymentService.ts';
import {
  AiGenerationError,
  generateStructuredClassReport,
  hasSubstantiveClassData,
  type ClassReportSourceInput,
} from './server/aiReportGenerator.ts';
import {
  generateStructuredMonthlyReport,
  type MonthlyReportSourcePayload,
} from './server/monthlyReportGenerator.ts';
import {
  getIntegrationCapabilitiesSnapshot,
  verifyWebhookSignature,
} from './server/integrationRegistry.ts';
import {
  buildSafeMiroStatus,
  createMiroAuthorizeUrl,
  disconnectMiroTeacher,
  fetchMiroBoards,
  fetchMiroBoardSnapshot,
  handleMiroOAuthCallback,
  recordVerifiedMiroWebhookPayload,
  resolveRequestOrigin,
} from './server/miroIntegration.ts';
import {
  createGmailAuthUrl,
  disconnectGmail,
  getGmailConnectionStatus,
  handleGmailOAuthCallback,
  listGeminiDocumentationEmails,
  sendGmailMessage,
} from './server/gmailIntegration.ts';
import {
  analyzeCapturedTeachingActivities,
  type CapturedActivityPromptItem,
} from './server/capturedActivityAnalyzer.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('Vary', 'Authorization');
    } else if (
      req.path === '/sw.js' ||
      req.path === '/registerSW.js' ||
      req.path === '/manifest.webmanifest'
    ) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
    next();
  });

  // Signed webhook endpoint receives raw bytes for HMAC verification before JSON parsing
  app.post(
    '/api/integrations/webhooks/:providerId',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req, res) => {
      const providerId = String(req.params.providerId || '').toLowerCase();
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : '');
      const check = verifyWebhookSignature(providerId, rawBody, req.headers);
      if (!check.ok) {
        res.status(check.status).json({ error: check.message });
        return;
      }

      let parsedBody: Record<string, unknown> | null = null;
      try {
        parsedBody = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        parsedBody = null;
      }

      // Miro webhook URL registration sends a signed challenge payload
      if (providerId === 'miro' && parsedBody && typeof parsedBody.challenge === 'string') {
        res.status(200).json({ challenge: parsedBody.challenge });
        return;
      }

      if (providerId === 'miro' && parsedBody) {
        recordVerifiedMiroWebhookPayload(parsedBody);
      }

      res.status(202).json({
        received: true,
        provider: providerId,
        message: check.message,
      });
    }
  );

  // Payment Gateway Webhooks (raw body required BEFORE express.json() for Paystack HMAC-SHA512 / Flutterwave hash verification)
  app.post(
    '/api/payments/webhook/:provider',
    express.raw({ type: 'application/json', limit: '512kb' }),
    (req, res) => {
      const provider = String(req.params.provider || '').toLowerCase();
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : '');
      const result = verifyAndProcessGatewayWebhook({
        provider,
        rawBody,
        headers: req.headers,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.message });
        return;
      }
      res.status(result.status).json({
        received: true,
        duplicate: Boolean(result.duplicate),
        message: result.message,
        reference: result.event?.reference || '',
        status: result.event?.canonicalStatus || '',
      });
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // Health endpoint for server verification
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'youngandcode-teaching-manager',
      timestamp: new Date().toISOString(),
    });
  });

  // Server-side integration capabilities & OAuth/API readiness (never exposes secret values)
  app.get('/api/integrations/capabilities', async (req, res) => {
    try {
      await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Teacher authorization required to inspect integration capabilities.',
      });
      return;
    }

    const origin = resolveRequestOrigin(req);
    res.json({
      capabilities: getIntegrationCapabilitiesSnapshot(origin),
      checkedAt: new Date().toISOString(),
    });
  });

  app.get('/api/integrations/oauth/:providerId/status', async (req, res) => {
    try {
      await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Teacher authorization required to check OAuth status.',
      });
      return;
    }

    const origin = resolveRequestOrigin(req);
    const providerId = String(req.params.providerId || '').toLowerCase();
    const match = getIntegrationCapabilitiesSnapshot(origin).find((c) => c.key === providerId);
    if (!match) {
      res.json({
        providerId,
        configured: false,
        authMode: 'direct_link',
        notes: 'No server-side OAuth configuration required for direct-link access.',
      });
      return;
    }

    res.json({
      providerId,
      ...match,
    });
  });

  // --- Teacher-owned Gmail documentation connection ---
  app.get('/api/integrations/gmail/status', async (req, res) => {
    try {
      const teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
      res.json(await getGmailConnectionStatus(teacher.uid, teacher.rawToken));
    } catch (err) {
      res.status(err instanceof HttpAuthError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Unable to check Gmail connection.',
      });
    }
  });

  app.post('/api/integrations/gmail/auth-url', async (req, res) => {
    try {
      const teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
      const created = createGmailAuthUrl({
        teacherUid: teacher.uid,
        teacherEmail: teacher.email || '',
        firebaseToken: teacher.rawToken,
        req,
      });
      if (!created.ok) {
        res.status(created.status).json({ error: created.message });
        return;
      }
      res.json({ authUrl: created.authUrl, redirectUri: created.redirectUri });
    } catch (err) {
      res.status(err instanceof HttpAuthError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Unable to start Gmail authorization.',
      });
    }
  });

  app.get(['/api/integrations/gmail/callback', '/api/integrations/gmail/callback/'], (req, res) => {
    void handleGmailOAuthCallback(req, res);
  });

  app.post('/api/integrations/gmail/disconnect', async (req, res) => {
    try {
      const teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
      res.json(await disconnectGmail(teacher.uid, teacher.rawToken));
    } catch (err) {
      res.status(err instanceof HttpAuthError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Unable to disconnect Gmail.',
      });
    }
  });

  app.get('/api/integrations/gmail/documentation', async (req, res) => {
    try {
      const teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
      res.json(await listGeminiDocumentationEmails(teacher.uid, teacher.rawToken));
    } catch (err) {
      res.status(err instanceof HttpAuthError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Unable to retrieve Gemini documentation emails.',
      });
    }
  });

  app.post('/api/integrations/gmail/send', async (req, res) => {
    try {
      const teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 180) : '';
      const bodyText = typeof req.body?.bodyText === 'string' ? req.body.bodyText.trim().slice(0, 30000) : '';
      if (!subject || !bodyText) {
        res.status(400).json({ error: 'Email subject and report content are required.' });
        return;
      }
      res.json(await sendGmailMessage(teacher.uid, teacher.rawToken, subject, bodyText));
    } catch (err) {
      res.status(err instanceof HttpAuthError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Unable to email this daily report.',
      });
    }
  });

  app.post('/api/integrations/gmail/send-test', async (req, res) => {
    try {
      const teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
      res.json(await sendGmailMessage(
        teacher.uid,
        teacher.rawToken,
        'ZetaHub Gmail connection test',
        'Your teacher-specific Gmail connection is working. This message was sent from your own connected account.'
      ));
    } catch (err) {
      res.status(err instanceof HttpAuthError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Unable to send Gmail test message.',
      });
    }
  });

  // --- Official Miro OAuth 2.0 & Boards API v2 (secrets stay strictly on server) ---
  app.get('/api/integrations/miro/status', async (req, res) => {
    let teacher: VerifiedStaffContext;
    try {
      teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error: authErr instanceof Error ? authErr.message : 'Teacher authorization required.',
      });
      return;
    }

    const statusPayload = await buildSafeMiroStatus(teacher.uid, req, res);
    res.json(statusPayload);
  });

  app.post('/api/integrations/miro/auth-url', async (req, res) => {
    let teacher: VerifiedStaffContext;
    try {
      teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error: authErr instanceof Error ? authErr.message : 'Teacher authorization required.',
      });
      return;
    }

    const created = createMiroAuthorizeUrl(teacher.uid, req);
    if (!created.ok) {
      res.status(created.status).json({ error: created.message });
      return;
    }

    res.json({
      authUrl: created.authUrl,
      redirectUri: created.redirectUri,
    });
  });

  app.get(['/api/integrations/miro/callback', '/api/integrations/miro/callback/'], (req, res) => {
    void handleMiroOAuthCallback(req, res);
  });

  app.post('/api/integrations/miro/disconnect', async (req, res) => {
    let teacher: VerifiedStaffContext;
    try {
      teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error: authErr instanceof Error ? authErr.message : 'Teacher authorization required.',
      });
      return;
    }

    await disconnectMiroTeacher(teacher.uid, req, res);
    res.json({ disconnected: true });
  });

  app.get('/api/integrations/miro/boards', async (req, res) => {
    let teacher: VerifiedStaffContext;
    try {
      teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error: authErr instanceof Error ? authErr.message : 'Teacher authorization required.',
      });
      return;
    }

    const q = typeof req.query.query === 'string' ? req.query.query : '';
    const result = await fetchMiroBoards(teacher.uid, q, req, res);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }

    res.json({ boards: result.boards });
  });

  app.post('/api/integrations/miro/boards/:boardId/snapshot', async (req, res) => {
    let teacher: VerifiedStaffContext;
    try {
      teacher = await verifyStaffAuthorization(req.headers.authorization, 'canManageIntegrations');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error: authErr instanceof Error ? authErr.message : 'Teacher authorization required.',
      });
      return;
    }

    const boardId = String(req.params.boardId || '').trim();
    const body = req.body as {
      previousItems?: Array<{ id?: unknown; hash?: unknown }>;
    } | null;
    const previousItems = Array.isArray(body?.previousItems)
      ? body.previousItems
          .filter(
            (x): x is { id: string; hash: string } =>
              Boolean(x && typeof x.id === 'string' && typeof x.hash === 'string')
          )
          .slice(0, 500)
      : undefined;

    const result = await fetchMiroBoardSnapshot(teacher.uid, boardId, previousItems, req, res);
    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }

    res.json({ snapshot: result.snapshot });
  });

  // --- Learner Portal Access Code Management Endpoints (Server-Side Hashed & Atomic) ---

  app.post('/api/access-codes/generate', async (req, res) => {
    try {
      const caller = await verifyAdminOrOwnerAuthorization(
        req.headers.authorization,
        'canManageAccessCodes'
      );
      const body = (req.body || {}) as {
        studentId?: unknown;
        allowedRole?: unknown;
        expiresInDays?: unknown;
        expiresAtIso?: unknown;
        replaceCodeHash?: unknown;
        notes?: unknown;
      };
      if (typeof body.studentId !== 'string' || !body.studentId.trim()) {
        res.status(400).json({ error: 'Student ID is required.' });
        return;
      }
      const generated = await generateLearnerAccessCodeServer({
        caller,
        studentId: body.studentId.trim(),
        allowedRole: (typeof body.allowedRole === 'string'
          ? body.allowedRole
          : 'any') as AccessCodeAllowedRole,
        expiresInDays:
          typeof body.expiresInDays === 'number' ? body.expiresInDays : undefined,
        expiresAtIso:
          typeof body.expiresAtIso === 'string' ? body.expiresAtIso : undefined,
        replaceCodeHash:
          typeof body.replaceCodeHash === 'string' ? body.replaceCodeHash.trim() : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      });
      res.status(201).json(generated);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to generate learner access code.',
      });
    }
  });

  app.post('/api/access-codes/bulk-generate', async (req, res) => {
    try {
      const caller = await verifyAdminOrOwnerAuthorization(
        req.headers.authorization,
        'canManageAccessCodes'
      );
      const body = (req.body || {}) as {
        studentIds?: unknown;
        allowedRole?: unknown;
        expiresInDays?: unknown;
        expiresAtIso?: unknown;
        notes?: unknown;
      };
      if (!Array.isArray(body.studentIds) || body.studentIds.length === 0) {
        res.status(400).json({ error: 'Select at least one student to generate access codes.' });
        return;
      }
      const studentIds = body.studentIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      );
      const result = await bulkGenerateLearnerAccessCodesServer({
        caller,
        studentIds,
        allowedRole: (typeof body.allowedRole === 'string'
          ? body.allowedRole
          : 'any') as AccessCodeAllowedRole,
        expiresInDays:
          typeof body.expiresInDays === 'number' ? body.expiresInDays : undefined,
        expiresAtIso:
          typeof body.expiresAtIso === 'string' ? body.expiresAtIso : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to bulk-generate learner access codes.',
      });
    }
  });

  app.post('/api/access-codes/revoke', async (req, res) => {
    try {
      const caller = await verifyAdminOrOwnerAuthorization(
        req.headers.authorization,
        'canManageAccessCodes'
      );
      const body = (req.body || {}) as { codeHash?: unknown; reason?: unknown };
      if (typeof body.codeHash !== 'string' || !body.codeHash.trim()) {
        res.status(400).json({ error: 'Access code hash identifier is required.' });
        return;
      }
      const result = await revokeLearnerAccessCodeServer({
        caller,
        codeHash: body.codeHash.trim(),
        reason: typeof body.reason === 'string' ? body.reason : undefined,
      });
      res.json(result);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to revoke learner access code.',
      });
    }
  });

  app.post('/api/access-codes/validate', async (req, res) => {
    try {
      const caller = await verifyAuthenticatedUserRole(req.headers.authorization, [
        'student',
        'parent',
        'owner',
        'admin',
        'teacher',
      ]);
      const body = (req.body || {}) as { code?: unknown };
      if (typeof body.code !== 'string' || !body.code.trim()) {
        res.status(400).json({ error: 'Enter a learner access code.' });
        return;
      }
      const result = await validateLearnerAccessCodeServer({
        caller,
        rawCode: body.code,
        attemptKey: `${caller.uid}:${req.ip || 'unknown'}`,
      });
      res.json(result);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to validate learner access code.',
      });
    }
  });

  app.post('/api/access-codes/claim', async (req, res) => {
    try {
      const caller = await verifyAuthenticatedUserRole(req.headers.authorization, [
        'student',
        'parent',
      ]);
      const body = (req.body || {}) as { code?: unknown };
      if (typeof body.code !== 'string' || !body.code.trim()) {
        res.status(400).json({ error: 'Enter a learner access code.' });
        return;
      }
      const result = await claimLearnerAccessCodeServer({
        caller,
        rawCode: body.code,
        attemptKey: `${caller.uid}:${req.ip || 'unknown'}`,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof HttpAuthError && err.statusCode === 429) {
        void reportSecurityEventServer({
          authorizationHeader: req.headers.authorization,
          ip: req.ip,
          eventType: 'access_code_rate_limit_exceeded',
          attemptedPath: '/api/access-codes/claim',
          details: err.message,
        });
      }
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to claim learner access code.',
      });
    }
  });

  app.post('/api/access-codes/parent-issue-student', async (req, res) => {
    try {
      const caller = await verifyAuthenticatedUserRole(req.headers.authorization, ['parent']);
      assertRateLimit({
        namespace: 'parent_issue_student_code',
        key: getClientAttemptKey(req.ip, caller.uid),
        windowMs: 10 * 60 * 1000,
        maxRequests: 12,
        errorMessage: 'Too many student invitation codes generated. Please wait a few minutes.',
      });
      const body = (req.body || {}) as {
        studentId?: unknown;
        expiresInDays?: unknown;
        notes?: unknown;
      };
      if (typeof body.studentId !== 'string' || !body.studentId.trim()) {
        res.status(400).json({ error: 'Child student ID is required.' });
        return;
      }
      const generated = await parentIssueStudentAccessCodeServer({
        caller,
        studentId: body.studentId.trim(),
        expiresInDays:
          typeof body.expiresInDays === 'number' ? body.expiresInDays : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      });
      res.status(201).json(generated);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to generate student portal access code.',
      });
    }
  });

  app.post('/api/teacher-applications/review', async (req, res) => {
    try {
      const caller = await verifyAdminOrOwnerAuthorization(
        req.headers.authorization,
        'canManageTeachers'
      );
      assertRateLimit({
        namespace: 'teacher_application_review',
        key: getClientAttemptKey(req.ip, caller.uid),
        windowMs: 5 * 60 * 1000,
        maxRequests: 40,
      });
      const body = (req.body || {}) as {
        applicationId?: unknown;
        action?: unknown;
        permissions?: Record<string, unknown>;
        reviewNote?: unknown;
        inviteRole?: unknown;
      };
      if (body.inviteRole === 'admin') {
        void reportSecurityEventServer({
          authorizationHeader: req.headers.authorization,
          ip: req.ip,
          eventType: 'teacher_review_admin_escalation_blocked',
          attemptedPath: '/api/teacher-applications/review',
          details: 'Attempted to issue an admin invite via teacher application review.',
        });
        res.status(403).json({
          error: 'Teacher application approvals may only grant the Teacher role.',
        });
        return;
      }
      if (
        typeof body.applicationId !== 'string' ||
        !body.applicationId.trim() ||
        (body.action !== 'approved' && body.action !== 'rejected')
      ) {
        res.status(400).json({
          error: 'Valid applicationId and review action (approved or rejected) are required.',
        });
        return;
      }
      const perms = body.permissions && typeof body.permissions === 'object'
        ? {
            canManageStudents: body.permissions.canManageStudents !== false,
            canManageLessonPlans: body.permissions.canManageLessonPlans !== false,
            canManageClassReports: body.permissions.canManageClassReports !== false,
            canUseAiReports: body.permissions.canUseAiReports !== false,
            canManageHomework: body.permissions.canManageHomework !== false,
            canManageMonthlyReports: body.permissions.canManageMonthlyReports !== false,
            canManageIntegrations: body.permissions.canManageIntegrations !== false,
          }
        : undefined;

      const result = await reviewTeacherApplicationServer({
        caller,
        applicationId: body.applicationId.trim(),
        action: body.action,
        permissions: perms,
        reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote : undefined,
      });
      res.json(result);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to complete teacher application review.',
      });
    }
  });

  app.post('/api/security/report-event', async (req, res) => {
    try {
      assertRateLimit({
        namespace: 'security_report_event',
        key: getClientAttemptKey(req.ip),
        windowMs: 5 * 60 * 1000,
        maxRequests: 30,
        errorMessage: 'Too many security telemetry events reported.',
      });
      const body = (req.body || {}) as {
        eventType?: unknown;
        attemptedPath?: unknown;
        details?: unknown;
      };
      const result = await reportSecurityEventServer({
        authorizationHeader: req.headers.authorization,
        ip: req.ip,
        eventType: typeof body.eventType === 'string' ? body.eventType : 'unauthorized_route_attempt',
        attemptedPath: typeof body.attemptedPath === 'string' ? body.attemptedPath : '',
        details: typeof body.details === 'string' ? body.details : 'Blocked restricted action attempt.',
      });
      res.status(202).json(result);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to log security event.',
      });
    }
  });

  // Server-side Gemini class report generation (requires verified Teacher, Admin, or Owner role)
  app.post('/api/ai/generate-class-report', async (req, res) => {
    try {
      await verifyStaffAuthorization(req.headers.authorization, 'canUseAiReports');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Teacher authorization required to generate AI reports.',
      });
      return;
    }

    const body = req.body as { classReport?: Partial<ClassReportSourceInput> } | null;
    const raw = body?.classReport;

    if (!raw || typeof raw !== 'object') {
      res.status(400).json({ error: 'Missing saved class documentation payload.' });
      return;
    }

    if (
      typeof raw.studentName !== 'string' ||
      !raw.studentName.trim() ||
      (raw.subject !== 'Mathematics' && raw.subject !== 'Technology') ||
      typeof raw.topic !== 'string' ||
      !raw.topic.trim() ||
      typeof raw.sessionDate !== 'string' ||
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw.sessionDate)
    ) {
      res.status(400).json({
        error:
          'Class documentation must include a valid student name, subject, lesson topic, and session date.',
      });
      return;
    }

    const rawLevel = raw.understandingLevel;
    const understandingLevel: ClassReportSourceInput['understandingLevel'] =
      rawLevel === 'developing' ||
      rawLevel === 'steady' ||
      rawLevel === 'strong' ||
      rawLevel === 'mastered'
        ? rawLevel
        : 'steady';

    const sourceInput: ClassReportSourceInput = {
      studentName: raw.studentName,
      subject: raw.subject,
      topic: raw.topic,
      sessionDate: raw.sessionDate,
      durationMinutes:
        typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes)
          ? raw.durationMinutes
          : 0,
      understandingLevel,
      objectivesCovered:
        typeof raw.objectivesCovered === 'string' ? raw.objectivesCovered : '',
      conceptsTaught: typeof raw.conceptsTaught === 'string' ? raw.conceptsTaught : '',
      activitiesCompleted:
        typeof raw.activitiesCompleted === 'string' ? raw.activitiesCompleted : '',
      practicalExercisesPerformed:
        typeof raw.practicalExercisesPerformed === 'string'
          ? raw.practicalExercisesPerformed
          : '',
      classworkGiven: typeof raw.classworkGiven === 'string' ? raw.classworkGiven : '',
      studentParticipation:
        typeof raw.studentParticipation === 'string' ? raw.studentParticipation : '',
      understoodWell: typeof raw.understoodWell === 'string' ? raw.understoodWell : '',
      struggledWith: typeof raw.struggledWith === 'string' ? raw.struggledWith : '',
      challengesEncountered:
        typeof raw.challengesEncountered === 'string' ? raw.challengesEncountered : '',
      homeworkAssigned:
        typeof raw.homeworkAssigned === 'string' ? raw.homeworkAssigned : '',
      teacherObservations:
        typeof raw.teacherObservations === 'string' ? raw.teacherObservations : '',
      recommendationsNextFocus:
        typeof raw.recommendationsNextFocus === 'string'
          ? raw.recommendationsNextFocus
          : '',
      notes: typeof raw.notes === 'string' ? raw.notes : '',
      progressNotes: typeof raw.progressNotes === 'string' ? raw.progressNotes : '',
    };

    if (!hasSubstantiveClassData(sourceInput)) {
      res.status(400).json({
        error:
          'This class documentation record has no recorded teaching details yet. Please enter lesson notes, objectives, activities, or observations before generating an AI report.',
      });
      return;
    }

    try {
      const report = await generateStructuredClassReport(sourceInput);
      res.json({ report });
    } catch (err) {
      if (err instanceof AiGenerationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Unexpected error while generating the class report. Please try again.',
      });
    }
  });

  // Server-side Gemini monthly academic progress report generation (requires verified Teacher, Admin, or Owner role)
  app.post('/api/ai/generate-monthly-report', async (req, res) => {
    try {
      await verifyStaffAuthorization(req.headers.authorization, 'canManageMonthlyReports');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Teacher authorization required to generate monthly progress reports.',
      });
      return;
    }

    const body = req.body as { payload?: Partial<MonthlyReportSourcePayload> } | null;
    const raw = body?.payload;

    if (!raw || typeof raw !== 'object' || !raw.student || typeof raw.student !== 'object') {
      res.status(400).json({ error: 'Missing compiled student monthly records payload.' });
      return;
    }

    if (
      typeof raw.student.fullName !== 'string' ||
      !raw.student.fullName.trim() ||
      typeof raw.monthKey !== 'string' ||
      !/^[0-9]{4}-[0-9]{2}$/.test(raw.monthKey) ||
      typeof raw.reportingMonthLabel !== 'string' ||
      !raw.reportingMonthLabel.trim() ||
      !Array.isArray(raw.subjectsCoveredList) ||
      raw.subjectsCoveredList.length === 0
    ) {
      res.status(400).json({
        error: 'Monthly report request must specify a valid student, monthKey (YYYY-MM), and subjects.',
      });
      return;
    }

    const validSubjects = raw.subjectsCoveredList.filter(
      (s): s is 'Mathematics' | 'Technology' => s === 'Mathematics' || s === 'Technology'
    );
    if (validSubjects.length === 0) {
      res.status(400).json({ error: 'Monthly report requires at least one valid subject.' });
      return;
    }

    const safePayload: MonthlyReportSourcePayload = {
      student: {
        id: typeof raw.student.id === 'string' ? raw.student.id : '',
        fullName: raw.student.fullName,
        age: typeof raw.student.age === 'string' ? raw.student.age : '',
        grade: typeof raw.student.grade === 'string' ? raw.student.grade : '',
        gradeAndAge:
          typeof raw.student.gradeAndAge === 'string' && raw.student.gradeAndAge.trim()
            ? raw.student.gradeAndAge
            : 'Not recorded',
        school: typeof raw.student.school === 'string' ? raw.student.school : '',
        subjects: Array.isArray(raw.student.subjects)
          ? raw.student.subjects.filter(
              (s): s is 'Mathematics' | 'Technology' =>
                s === 'Mathematics' || s === 'Technology'
            )
          : validSubjects,
        mathLevel: typeof raw.student.mathLevel === 'string' ? raw.student.mathLevel : '',
        techLevel: typeof raw.student.techLevel === 'string' ? raw.student.techLevel : '',
        learningGoals:
          typeof raw.student.learningGoals === 'string' ? raw.student.learningGoals : '',
        teachingNotes:
          typeof raw.student.teachingNotes === 'string' ? raw.student.teachingNotes : '',
      },
      monthKey: raw.monthKey,
      reportYear:
        typeof raw.reportYear === 'number' && Number.isFinite(raw.reportYear)
          ? Math.round(raw.reportYear)
          : Number(raw.monthKey.slice(0, 4)),
      reportMonth:
        typeof raw.reportMonth === 'number' && Number.isFinite(raw.reportMonth)
          ? Math.round(raw.reportMonth)
          : Number(raw.monthKey.slice(5, 7)),
      reportingMonthLabel: raw.reportingMonthLabel,
      subjectsCoveredList: validSubjects,
      subjectsCoveredText:
        typeof raw.subjectsCoveredText === 'string' && raw.subjectsCoveredText.trim()
          ? raw.subjectsCoveredText
          : validSubjects.join(', '),
      stats: {
        completedClassesCount: Number(raw.stats?.completedClassesCount ?? 0) || 0,
        approvedAiReportsCount: Number(raw.stats?.approvedAiReportsCount ?? 0) || 0,
        totalInstructionMinutes: Number(raw.stats?.totalInstructionMinutes ?? 0) || 0,
        homeworkAssignedCount: Number(raw.stats?.homeworkAssignedCount ?? 0) || 0,
        homeworkCompletedCount: Number(raw.stats?.homeworkCompletedCount ?? 0) || 0,
        homeworkOutstandingCount: Number(raw.stats?.homeworkOutstandingCount ?? 0) || 0,
        homeworkSubmittedOrReviewCount:
          Number(raw.stats?.homeworkSubmittedOrReviewCount ?? 0) || 0,
        homeworkOverdueCount: Number(raw.stats?.homeworkOverdueCount ?? 0) || 0,
        excludedCancelledPlansCount: Number(raw.stats?.excludedCancelledPlansCount ?? 0) || 0,
        excludedDraftOrLiveClassesCount:
          Number(raw.stats?.excludedDraftOrLiveClassesCount ?? 0) || 0,
        uncompletedPlannedLessonsCount:
          Number(raw.stats?.uncompletedPlannedLessonsCount ?? 0) || 0,
      },
      completedClasses: Array.isArray(raw.completedClasses) ? raw.completedClasses : [],
      standaloneApprovedAiReports: Array.isArray(raw.standaloneApprovedAiReports)
        ? raw.standaloneApprovedAiReports
        : [],
      uncompletedPlannedLessons: Array.isArray(raw.uncompletedPlannedLessons)
        ? raw.uncompletedPlannedLessons
        : [],
      homeworkRecords: Array.isArray(raw.homeworkRecords) ? raw.homeworkRecords : [],
    };

    try {
      const report = await generateStructuredMonthlyReport(safePayload);
      res.json({ report });
    } catch (err) {
      if (err instanceof AiGenerationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Unexpected error while generating the monthly progress report. Please try again.',
      });
    }
  });

  // Server-side Gemini analysis of collected/captured teaching activities (requires verified Teacher, Admin, or Owner role)
  app.post('/api/ai/analyze-captured-activity', async (req, res) => {
    try {
      await verifyStaffAuthorization(req.headers.authorization, 'canUseAiReports');
    } catch (authErr) {
      const statusCode = authErr instanceof HttpAuthError ? authErr.statusCode : 401;
      res.status(statusCode).json({
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Teacher authorization required to analyze captured teaching activities.',
      });
      return;
    }

    const body = req.body as {
      studentName?: unknown;
      subject?: unknown;
      topic?: unknown;
      sessionDate?: unknown;
      durationMinutes?: unknown;
      activities?: unknown;
    } | null;

    if (
      !body ||
      typeof body.studentName !== 'string' ||
      !body.studentName.trim() ||
      (body.subject !== 'Mathematics' && body.subject !== 'Technology') ||
      typeof body.topic !== 'string' ||
      !body.topic.trim() ||
      typeof body.sessionDate !== 'string' ||
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(body.sessionDate) ||
      !Array.isArray(body.activities)
    ) {
      res.status(400).json({
        error:
          'Activity analysis requires a valid student name, subject, lesson topic, session date, and collected items.',
      });
      return;
    }

    const validActivities: CapturedActivityPromptItem[] = body.activities
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as Record<string, unknown>).content === 'string' &&
              String((item as Record<string, unknown>).content).trim().length > 0
          )
      )
      .slice(0, 30)
      .map((item) => ({
        providerId:
          typeof item.providerId === 'string' ? item.providerId.slice(0, 80) : 'custom',
        sourceType:
          typeof item.sourceType === 'string'
            ? item.sourceType.slice(0, 60)
            : 'teacher_evidence',
        capturePhase:
          typeof item.capturePhase === 'string'
            ? item.capturePhase.slice(0, 40)
            : 'post_lesson',
        sourceTitle:
          typeof item.sourceTitle === 'string' && item.sourceTitle.trim()
            ? item.sourceTitle.slice(0, 200)
            : 'Collected Evidence',
        capturedAtIso:
          typeof item.capturedAtIso === 'string' ? item.capturedAtIso.slice(0, 40) : '',
        metadataSummary:
          typeof item.metadataSummary === 'string'
            ? item.metadataSummary.slice(0, 1000)
            : '',
        content: String(item.content).slice(0, 12000),
      }));

    if (validActivities.length === 0) {
      res.status(400).json({
        error:
          'Include at least one captured activity, board snapshot, transcript, or evidence note before running Gemini analysis.',
      });
      return;
    }

    try {
      const draft = await analyzeCapturedTeachingActivities({
        studentName: body.studentName.trim().slice(0, 120),
        subject: body.subject,
        topic: body.topic.trim().slice(0, 200),
        sessionDate: body.sessionDate,
        durationMinutes:
          typeof body.durationMinutes === 'number' && Number.isFinite(body.durationMinutes)
            ? body.durationMinutes
            : 45,
        activities: validActivities,
      });
      res.json({ draft });
    } catch (err) {
      if (err instanceof AiGenerationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Unexpected error while analyzing captured teaching activities.',
      });
    }
  });

  // --- ZetaHub Acad Payment Gateway & Verification Endpoints ---

  app.get('/api/payments/gateway-status', async (req, res) => {
    try {
      await verifyAuthenticatedUserRole(req.headers.authorization, ['owner', 'admin', 'parent', 'student']);
      const originBase = resolveRequestOrigin(req);
      res.json(getSafeGatewayStatus(originBase));
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 401;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to check payment gateway status.',
      });
    }
  });

  app.post('/api/payments/admin/gateway-config', async (req, res) => {
    try {
      await verifyOwnerAuthorization(req.headers.authorization);
      const body = (req.body || {}) as {
        activeProvider?: 'paystack' | 'flutterwave';
        mode?: 'test' | 'live';
        livePaymentsEnabled?: boolean;
        paystackSecretKey?: string;
        paystackPublicKey?: string;
        paystackWebhookSecret?: string;
        flutterwaveSecretKey?: string;
        flutterwavePublicKey?: string;
        flutterwaveWebhookHash?: string;
        testProviderConnection?: boolean;
      };
      const originBase = resolveRequestOrigin(req);
      const result = await updateAndTestGatewaySettings({
        ...body,
        originBase,
      });
      res.json(result);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Failed to update gateway configuration.',
      });
    }
  });

  app.post('/api/payments/initialize', async (req, res) => {
    try {
      const caller = await verifyAuthenticatedUserRole(req.headers.authorization, ['owner', 'parent']);
      const body = (req.body || {}) as {
        studentId?: string;
        courseId?: string;
        selectedPlanType?: 'one_time' | 'monthly_recurring' | 'fixed_instalments';
        kind?: 'one_time' | 'initial_monthly' | 'monthly_instalment' | 'recurring_renewal' | 'retry';
        agreementId?: string;
        callbackUrl?: string;
      };
      if (
        !body.studentId ||
        !body.courseId ||
        !body.selectedPlanType ||
        !body.kind ||
        !['one_time', 'monthly_recurring', 'fixed_instalments'].includes(body.selectedPlanType) ||
        !['one_time', 'initial_monthly', 'monthly_instalment', 'recurring_renewal', 'retry'].includes(body.kind)
      ) {
        res.status(400).json({ error: 'Invalid payment checkout request parameters.' });
        return;
      }

      const origin = resolveRequestOrigin(req);
      const safeCallback =
        typeof body.callbackUrl === 'string' && body.callbackUrl.startsWith(origin)
          ? body.callbackUrl
          : `${origin}/?payment_verify=1`;

      const session = await initializeCheckoutSession({
        caller,
        studentId: body.studentId.trim(),
        courseId: body.courseId.trim(),
        selectedPlanType: body.selectedPlanType,
        kind: body.kind,
        agreementId: body.agreementId?.trim(),
        callbackUrl: safeCallback,
      });
      res.json(session);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to initialize checkout session.',
      });
    }
  });

  app.post('/api/payments/verify', async (req, res) => {
    try {
      const caller = await verifyAuthenticatedUserRole(req.headers.authorization, ['owner', 'parent']);
      const body = (req.body || {}) as { reference?: string };
      if (!body.reference || typeof body.reference !== 'string') {
        res.status(400).json({ error: 'Transaction reference is required.' });
        return;
      }
      const verified = await verifyCheckoutTransaction({
        caller,
        reference: body.reference.trim(),
      });
      res.json(verified);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to verify payment transaction.',
      });
    }
  });

  app.get('/api/payments/webhook-event/:reference', async (req, res) => {
    try {
      await verifyAuthenticatedUserRole(req.headers.authorization, ['owner', 'admin', 'parent']);
      const ref = String(req.params.reference || '').trim();
      const event = getRecordedWebhookEvent(ref);
      res.json({ found: Boolean(event), event });
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 401;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unauthorized.',
      });
    }
  });

  app.post('/api/payments/refund', async (req, res) => {
    try {
      const caller = await verifyOwnerAuthorization(req.headers.authorization);
      const body = (req.body || {}) as {
        reference?: string;
        amount?: number;
        reason?: string;
      };
      if (!body.reference || !body.reason || body.reason.trim().length < 3) {
        res.status(400).json({ error: 'Transaction reference and refund reason are required.' });
        return;
      }
      const refund = await processProviderRefund({
        caller,
        reference: body.reference.trim(),
        amount: typeof body.amount === 'number' ? body.amount : undefined,
        reason: body.reason.trim(),
      });
      res.json(refund);
    } catch (err) {
      const status = err instanceof HttpAuthError ? err.statusCode : 400;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to process refund.',
      });
    }
  });

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(id) { return id; }
`);
      });
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base === 'index.html' ||
            base === 'offline.html'
          ) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`YoungAndCode Teaching Manager running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
