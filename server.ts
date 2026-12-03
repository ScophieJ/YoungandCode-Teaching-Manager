import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  HttpAuthError,
  verifyStaffAuthorization,
  type VerifiedStaffContext,
} from './server/firebaseAuth.ts';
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

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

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

  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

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

  // Server-side Gemini class report generation (requires verified Teacher or Owner role)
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

  // Server-side Gemini monthly academic progress report generation (requires verified Teacher or Owner role)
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

  // Server-side Gemini analysis of collected/captured teaching activities (requires verified Teacher or Owner role)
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

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`YoungAndCode Teaching Manager running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
