import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Layers,
  Link2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CapturedSourceType,
  CapturePhase,
  CaptureSessionStatus,
  IntegrationConnectionStatus,
  ResourceSyncStatus,
  type CapturedActivity,
  type CaptureSession,
  type ClassReport,
  type GeneratedLessonDraftFromCapture,
  type IntegrationResource,
  type LessonPlan,
  type Student,
  type TeacherIntegration,
} from '../types/teaching';
import {
  createCaptureSession,
  createCapturedActivity,
  deleteCapturedActivity,
  sanitizeHttpUrl,
  updateCaptureSession,
  updateCapturedActivity,
  updateIntegrationResource,
} from '../lib/firestoreService';
import {
  analyzeCapturedActivitiesWithGemini,
  fetchMiroBoardSnapshot,
  fetchMiroStatus,
  type MiroStatusPayload,
} from '../lib/integrationService';
import { CARD_CLASS, INPUT_CLASS } from '../lib/uiTokens';

interface LessonActivityCapturePanelProps {
  teacherId: string;
  classReport: ClassReport;
  student: Student | undefined;
  lessonPlans: LessonPlan[];
  integrations: TeacherIntegration[];
  integrationResources: IntegrationResource[];
  captureSessions: CaptureSession[];
  capturedActivities: CapturedActivity[];
  readOnly?: boolean;
  onApplyDraftToForm?: (draft: GeneratedLessonDraftFromCapture) => void;
  onOpenMiroSetup?: () => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  miro: 'Miro Whiteboard',
  google_meet: 'Google Meet',
  google_docs: 'Google Docs',
  google_classroom: 'Google Classroom',
  zoom: 'Zoom',
  ms_teams: 'Microsoft Teams',
  github: 'GitHub',
  notion: 'Notion',
  teacher_notes: 'Teacher Notes / Uploads',
};

function formatProviderLabel(id: string, integrations: TeacherIntegration[]): string {
  const custom = integrations.find((i) => i.catalogId === id || i.id === id);
  if (custom) return custom.name;
  return PROVIDER_LABELS[id] ?? id;
}

function formatCaptureStatusBadge(status: CaptureSessionStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case CaptureSessionStatus.ACTIVE:
      return {
        label: 'Capture Active',
        className:
          'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
      };
    case CaptureSessionStatus.DRAFT_GENERATED:
      return {
        label: 'AI Draft Prepared',
        className:
          'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30',
      };
    case CaptureSessionStatus.APPROVED:
      return {
        label: 'Approved & Applied',
        className:
          'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
      };
    case CaptureSessionStatus.STOPPED:
    default:
      return {
        label: 'Capture Paused',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      };
  }
}

function formatPhaseLabel(phase: CapturePhase): string {
  switch (phase) {
    case CapturePhase.LESSON_START:
      return 'Lesson Start';
    case CapturePhase.DURING_LESSON:
      return 'During Lesson';
    case CapturePhase.LESSON_END:
      return 'Lesson End';
    case CapturePhase.POST_LESSON:
    default:
      return 'Post-Lesson';
  }
}

export function LessonActivityCapturePanel({
  teacherId,
  classReport,
  student,
  lessonPlans,
  integrations,
  integrationResources,
  captureSessions,
  capturedActivities,
  readOnly = false,
  onApplyDraftToForm,
  onOpenMiroSetup,
}: LessonActivityCapturePanelProps) {
  const [miroStatus, setMiroStatus] = useState<MiroStatusPayload | null>(null);
  const [startingSession, setStartingSession] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Provider selection when starting or editing capture
  const availableProviders = useMemo(() => {
    const base: Array<{ id: string; label: string }> = [
      { id: 'miro', label: 'Miro Whiteboard' },
      { id: 'teacher_notes', label: 'Teacher Transcripts & Lesson Notes' },
    ];
    for (const item of integrations) {
      if (item.status !== IntegrationConnectionStatus.CONNECTED) continue;
      if (base.some((b) => b.id === item.catalogId)) continue;
      base.push({ id: item.catalogId, label: item.name });
    }
    return base;
  }, [integrations]);

  const [initialSelectedProviders, setInitialSelectedProviders] = useState<string[]>([
    'miro',
    'teacher_notes',
  ]);

  // Active capture session for this class report
  const activeSession = useMemo(() => {
    const exact = captureSessions.find((s) => s.classReportId === classReport.id);
    if (exact) return exact;
    if (classReport.lessonPlanId) {
      return (
        captureSessions.find(
          (s) =>
            s.lessonPlanId === classReport.lessonPlanId &&
            s.studentId === classReport.studentId
        ) ?? null
      );
    }
    return null;
  }, [captureSessions, classReport.id, classReport.lessonPlanId, classReport.studentId]);

  const sessionActivities = useMemo(() => {
    if (!activeSession) return [];
    return capturedActivities
      .filter((a) => a.captureSessionId === activeSession.id)
      .sort((a, b) => a.capturedAtIso.localeCompare(b.capturedAtIso));
  }, [capturedActivities, activeSession]);

  const studentResources = useMemo(
    () =>
      integrationResources.filter(
        (r) =>
          r.studentId === classReport.studentId &&
          (!r.subject || r.subject === classReport.subject)
      ),
    [integrationResources, classReport.studentId, classReport.subject]
  );

  const studentMiroBoards = useMemo(
    () =>
      integrationResources.filter(
        (r) => r.providerId === 'miro' && r.studentId === classReport.studentId
      ),
    [integrationResources, classReport.studentId]
  );

  const [selectedBoardResourceId, setSelectedBoardResourceId] = useState('');
  const [capturingMiroPhase, setCapturingMiroPhase] = useState<CapturePhase | null>(
    null
  );

  // Teacher-provided source import (always available without OAuth)
  const [showImportForm, setShowImportForm] = useState(false);
  const [importProvider, setImportProvider] = useState('google_meet');
  const [importSourceType, setImportSourceType] = useState<CapturedSourceType>(
    CapturedSourceType.TRANSCRIPT
  );
  const [importPhase, setImportPhase] = useState<CapturePhase>(
    CapturePhase.DURING_LESSON
  );
  const [importTitle, setImportTitle] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [importContent, setImportContent] = useState('');
  const [savingImport, setSavingImport] = useState(false);
  const [quickNote, setQuickNote] = useState('');
  const [quickNotePhase, setQuickNotePhase] = useState<CapturePhase>(
    CapturePhase.DURING_LESSON
  );
  const [savingQuickNote, setSavingQuickNote] = useState(false);

  // Expanded captured items & exclusion reason
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [excludingId, setExcludingId] = useState<string | null>(null);
  const [excludeReasonDraft, setExcludeReasonDraft] = useState('');

  // Gemini Draft Generation & Review
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [editableDraft, setEditableDraft] =
    useState<GeneratedLessonDraftFromCapture | null>(null);
  const [draftExpanded, setDraftExpanded] = useState(true);

  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);

  const loadMiro = useCallback(async () => {
    try {
      const s = await fetchMiroStatus();
      setMiroStatus(s);
    } catch {
      // keep silent; Miro panel handles deep errors
    }
  }, []);

  useEffect(() => {
    void loadMiro();
  }, [loadMiro]);

  useEffect(() => {
    if (studentMiroBoards.length > 0 && !selectedBoardResourceId) {
      const planMatch = classReport.lessonPlanId
        ? studentMiroBoards.find((b) => b.lessonPlanId === classReport.lessonPlanId)
        : undefined;
      setSelectedBoardResourceId((planMatch ?? studentMiroBoards[0]).id);
    }
  }, [studentMiroBoards, selectedBoardResourceId, classReport.lessonPlanId]);

  useEffect(() => {
    if (!activeSession?.latestDraftJson) {
      setEditableDraft(null);
      return;
    }
    try {
      const parsed = JSON.parse(
        activeSession.latestDraftJson
      ) as GeneratedLessonDraftFromCapture;
      setEditableDraft(parsed);
    } catch {
      setEditableDraft(null);
    }
  }, [activeSession?.latestDraftJson]);

  const handleToggleInitialProvider = (id: string) => {
    setInitialSelectedProviders((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleStartCapture = async () => {
    setPanelError(null);
    setPanelNotice(null);
    if (initialSelectedProviders.length === 0) {
      setPanelError('Select at least one tool or teacher source before starting capture.');
      return;
    }
    setStartingSession(true);
    try {
      await createCaptureSession(teacherId, {
        classReportId: classReport.id,
        lessonPlanId: classReport.lessonPlanId || '',
        studentId: classReport.studentId,
        studentName: classReport.studentName,
        subject: classReport.subject,
        topic: classReport.topic,
        status: CaptureSessionStatus.ACTIVE,
        selectedProviders: initialSelectedProviders,
        associationConfirmed: true,
      });
      setPanelNotice('Activity capture started for this lesson.');
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to start activity capture.'
      );
    } finally {
      setStartingSession(false);
    }
  };

  const handleToggleCaptureRunning = async () => {
    if (!activeSession) return;
    setTogglingStatus(true);
    setPanelError(null);
    try {
      const isCurrentlyActive =
        activeSession.status === CaptureSessionStatus.ACTIVE;
      await updateCaptureSession(activeSession.id, {
        status: isCurrentlyActive
          ? CaptureSessionStatus.STOPPED
          : CaptureSessionStatus.ACTIVE,
        ...(isCurrentlyActive ? { stoppedAtIso: new Date().toISOString() } : {}),
      });
      setPanelNotice(
        isCurrentlyActive
          ? 'Activity capture paused. Review collected items below.'
          : 'Activity capture resumed.'
      );
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to update capture status.'
      );
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleToggleSessionProvider = async (providerId: string) => {
    if (!activeSession) return;
    const current = activeSession.selectedProviders;
    const next = current.includes(providerId)
      ? current.filter((p) => p !== providerId)
      : [...current, providerId];
    if (next.length === 0) {
      setPanelError('At least one capture source must remain enabled.');
      return;
    }
    setPanelError(null);
    await updateCaptureSession(activeSession.id, { selectedProviders: next });
  };

  const handleConfirmResourceAssociation = async (resItem: IntegrationResource) => {
    setPanelError(null);
    try {
      await updateIntegrationResource(resItem.id, {
        studentId: classReport.studentId,
        studentName: classReport.studentName,
        subject: classReport.subject,
        lessonPlanId: classReport.lessonPlanId || '',
      });
      if (activeSession && !activeSession.associationConfirmed) {
        await updateCaptureSession(activeSession.id, {
          associationConfirmed: true,
        });
      }
      setPanelNotice(
        `Confirmed association of "${resItem.title}" with ${classReport.studentName}'s ${classReport.topic} lesson.`
      );
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to confirm lesson association.'
      );
    }
  };

  const handleCaptureMiroSnapshot = async (phase: CapturePhase) => {
    if (!activeSession) return;
    const boardRes = studentMiroBoards.find((b) => b.id === selectedBoardResourceId);
    if (!boardRes) {
      setPanelError(
        'Attach or select a Miro board for this student before capturing board content.'
      );
      return;
    }

    const boardId =
      boardRes.externalId ||
      boardRes.externalUrl.match(/miro\.com\/app\/board\/([a-zA-Z0-9_=\-]+)/i)?.[1] ||
      '';
    if (!boardId) {
      setPanelError('Unable to extract Miro board ID from this board link.');
      return;
    }

    let previousItems: Array<{ id: string; hash: string }> | undefined;
    if (phase !== CapturePhase.LESSON_START && boardRes.snapshotStateJson) {
      try {
        const parsed = JSON.parse(boardRes.snapshotStateJson) as Array<{
          id: string;
          hash: string;
        }>;
        if (Array.isArray(parsed)) previousItems = parsed;
      } catch {
        // ignore invalid baseline
      }
    }

    setCapturingMiroPhase(phase);
    setPanelError(null);
    setPanelNotice(null);
    try {
      const snap = await fetchMiroBoardSnapshot(boardId, previousItems);
      const isDiff =
        phase !== CapturePhase.LESSON_START && snap.diff.hasBaseline;

      const textBody = isDiff
        ? snap.diffFormattedText || snap.formattedText
        : snap.formattedText;

      const summaryCounts = Object.entries(snap.countsByType)
        .map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`)
        .join(', ');

      await createCapturedActivity(teacherId, {
        captureSessionId: activeSession.id,
        classReportId: classReport.id,
        lessonPlanId: classReport.lessonPlanId || '',
        studentId: classReport.studentId,
        providerId: 'miro',
        sourceType: isDiff
          ? CapturedSourceType.BOARD_DIFF
          : CapturedSourceType.BOARD_SNAPSHOT,
        capturePhase: phase,
        sourceTitle: `${boardRes.title} (${formatPhaseLabel(phase)})`,
        sourceUrl: boardRes.externalUrl,
        externalItemId: boardId,
        content: textBody.slice(0, BLUEPRINT_LIMITS.capturedActivity.contentMax),
        metadataSummary: isDiff
          ? `Miro API v2 diff: ${snap.diff.addedItems.length} added, ${snap.diff.modifiedItems.length} modified, ${snap.diff.unchangedCount} unchanged (${summaryCounts || '0 items'}).`
          : `Miro API v2 snapshot: ${snap.items.length} item(s) retrieved (${summaryCounts || '0 items'}).`,
        includedInDraft: true,
        capturedAtIso: snap.syncedAtIso,
      });

      const compactState = JSON.stringify(
        snap.items.slice(0, 350).map((it) => ({ id: it.id, hash: it.hash }))
      ).slice(0, 29000);

      await updateIntegrationResource(boardRes.id, {
        syncStatus: ResourceSyncStatus.SYNC_SUCCESSFUL,
        syncError: '',
        lastSyncedAtIso: snap.syncedAtIso,
        itemCount: snap.items.length,
        snapshotSummary: summaryCounts
          ? `Retrieved ${snap.items.length} item(s): ${summaryCounts}`
          : `Retrieved ${snap.items.length} item(s).`,
        snapshotStateJson: compactState,
      });

      setPanelNotice(
        `Captured ${formatPhaseLabel(phase)} Miro snapshot for "${boardRes.title}" (${snap.items.length} items).`
      );
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to capture Miro board snapshot.'
      );
    } finally {
      setCapturingMiroPhase(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!importTitle.trim()) {
      setImportTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setImportContent(text.slice(0, BLUEPRINT_LIMITS.capturedActivity.contentMax));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddTeacherSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    setPanelError(null);

    if (!importTitle.trim()) {
      setPanelError('Provide a short title for this lesson artifact.');
      return;
    }
    if (!importContent.trim()) {
      setPanelError('Paste or upload the transcript, notes, or assignment text.');
      return;
    }
    if (importUrl.trim() && !sanitizeHttpUrl(importUrl)) {
      setPanelError('Source link must start with https:// or http://');
      return;
    }

    setSavingImport(true);
    try {
      await createCapturedActivity(teacherId, {
        captureSessionId: activeSession.id,
        classReportId: classReport.id,
        lessonPlanId: classReport.lessonPlanId || '',
        studentId: classReport.studentId,
        providerId: importProvider,
        sourceType: importSourceType,
        capturePhase: importPhase,
        sourceTitle: importTitle.trim(),
        sourceUrl: importUrl.trim() || undefined,
        content: importContent.trim(),
        metadataSummary: `Teacher-provided ${importSourceType.replace(/_/g, ' ')} from ${formatProviderLabel(
          importProvider,
          integrations
        )}`,
        includedInDraft: true,
      });
      setImportTitle('');
      setImportUrl('');
      setImportContent('');
      setShowImportForm(false);
      setPanelNotice('Added teaching artifact to this capture session.');
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to save teaching artifact.'
      );
    } finally {
      setSavingImport(false);
    }
  };

  const handleSaveQuickNote = async () => {
    if (!activeSession || !quickNote.trim()) return;
    setSavingQuickNote(true);
    setPanelError(null);
    setPanelNotice(null);
    const capturedAtIso = new Date().toISOString();
    try {
      await createCapturedActivity(teacherId, {
        captureSessionId: activeSession.id,
        classReportId: classReport.id,
        lessonPlanId: classReport.lessonPlanId || '',
        studentId: classReport.studentId,
        providerId: 'teacher_notes',
        sourceType: CapturedSourceType.TEACHER_EVIDENCE,
        capturePhase: quickNotePhase,
        sourceTitle: `Teacher note · ${new Date(capturedAtIso).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`,
        content: quickNote.trim(),
        metadataSummary: 'Quick observation recorded during the lesson.',
        includedInDraft: true,
        capturedAtIso,
      });
      setQuickNote('');
      setPanelNotice('Your teaching note has been saved to this class record.');
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to save this teaching note.'
      );
    } finally {
      setSavingQuickNote(false);
    }
  };

  const handleToggleInclude = async (item: CapturedActivity, reason?: string) => {
    setPanelError(null);
    try {
      await updateCapturedActivity(item.id, {
        includedInDraft: !item.includedInDraft,
        excludedReason: item.includedInDraft ? (reason ?? '').trim() : '',
      });
      setExcludingId(null);
      setExcludeReasonDraft('');
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to update item inclusion.'
      );
    }
  };

  const handleDeleteActivity = async (activityId: string) => {
    setPanelError(null);
    try {
      await deleteCapturedActivity(activityId);
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to remove captured item.'
      );
    }
  };

  const includedActivities = sessionActivities.filter((a) => a.includedInDraft);

  const handleGenerateDraft = async () => {
    if (!activeSession) return;
    if (includedActivities.length === 0) {
      setPanelError(
        'Include at least one captured board snapshot, transcript, or lesson note before preparing an AI draft.'
      );
      return;
    }

    setGeneratingDraft(true);
    setPanelError(null);
    setPanelNotice(null);
    try {
      const draft = await analyzeCapturedActivitiesWithGemini({
        studentName: classReport.studentName,
        subject: classReport.subject,
        topic: classReport.topic,
        sessionDate: classReport.sessionDate,
        durationMinutes: classReport.durationMinutes,
        activities: sessionActivities,
      });

      const compactJson = JSON.stringify(draft).slice(
        0,
        BLUEPRINT_LIMITS.captureSession.latestDraftJsonMax
      );

      await updateCaptureSession(activeSession.id, {
        status: CaptureSessionStatus.DRAFT_GENERATED,
        latestDraftJson: compactJson,
      });

      setEditableDraft(draft);
      setDraftExpanded(true);
      setPanelNotice(
        'Prepared evidence-grounded lesson documentation draft from your included items. Review and edit before applying.'
      );
    } catch (err) {
      setPanelError(
        err instanceof Error
          ? err.message
          : 'Unable to prepare draft documentation with Gemini AI.'
      );
    } finally {
      setGeneratingDraft(false);
    }
  };

  const handleApproveAndApply = async () => {
    if (!activeSession || !editableDraft || !onApplyDraftToForm) return;
    setPanelError(null);
    try {
      const compactJson = JSON.stringify(editableDraft).slice(
        0,
        BLUEPRINT_LIMITS.captureSession.latestDraftJsonMax
      );
      await updateCaptureSession(activeSession.id, {
        status: CaptureSessionStatus.APPROVED,
        latestDraftJson: compactJson,
        approvedAtIso: new Date().toISOString(),
      });
      onApplyDraftToForm(editableDraft);
      setPanelNotice(
        'Approved draft applied to the Class Documentation fields above. Save or mark completed whenever ready.'
      );
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Unable to approve capture draft.'
      );
    }
  };

  const linkedPlan = classReport.lessonPlanId
    ? lessonPlans.find((p) => p.id === classReport.lessonPlanId)
    : undefined;

  return (
    <section
      id="activity-capture-panel"
      className={`${CARD_CLASS} overflow-hidden`}
    >
      {/* Panel Header */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-indigo-50/70 via-white to-teal-50/50 dark:from-indigo-500/15 dark:via-[#131D33] dark:to-teal-500/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Intelligent Teaching Activity Capture
              </h2>
              {activeSession && (
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-md border ${
                    formatCaptureStatusBadge(activeSession.status).className
                  }`}
                >
                  {formatCaptureStatusBadge(activeSession.status).label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Teacher-controlled evidence capture for{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {student?.fullName ?? classReport.studentName}
              </span>{' '}
              ({classReport.subject} · {linkedPlan ? linkedPlan.topic : classReport.topic}). Review and exclude items before Gemini drafts your report.
            </p>
          </div>
        </div>

        {activeSession && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleCaptureRunning()}
              disabled={togglingStatus}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                activeSession.status === CaptureSessionStatus.ACTIVE
                  ? 'text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100'
                  : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100'
              }`}
            >
              {activeSession.status === CaptureSessionStatus.ACTIVE ? (
                <>
                  <PauseCircle className="w-4 h-4" />
                  Stop Capture
                </>
              ) : (
                <>
                  <PlayCircle className="w-4 h-4" />
                  Resume Capture
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="p-6 space-y-5">
        {panelError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{panelError}</span>
          </div>
        )}

        {panelNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{panelNotice}</span>
          </div>
        )}

        {/* STATE A: No capture session started yet */}
        {!activeSession ? (
          <div className="p-5 rounded-xl bg-slate-50/80 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Choose Sources Allowed for This Lesson
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Capture never starts automatically without your permission. Choose which connected apps or teacher-provided sources can contribute evidence to this lesson.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {availableProviders.map((prov) => {
                const checked = initialSelectedProviders.includes(prov.id);
                return (
                  <label
                    key={prov.id}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      checked
                        ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-800 dark:text-blue-200'
                        : 'bg-white dark:bg-[#131D33] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleInitialProvider(prov.id)}
                      className="accent-blue-600"
                    />
                    {prov.label}
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Student: <span className="font-semibold">{classReport.studentName}</span> · Topic:{' '}
                <span className="font-semibold">{classReport.topic}</span>
              </p>
              <button
                type="button"
                onClick={() => void handleStartCapture()}
                disabled={startingSession}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 rounded-xl shadow-xs transition-all disabled:opacity-60"
              >
                <PlayCircle className="w-4 h-4" />
                {startingSession ? 'Starting Capture...' : 'Start Activity Capture'}
              </button>
            </div>
          </div>
        ) : (
          /* STATE B: Active / Managed Capture Session */
          <div className="space-y-5">
            {/* 1. Permitted Sources + Intelligent Lesson Association */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Permitted Capture Sources
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {availableProviders.map((prov) => {
                    const enabled = activeSession.selectedProviders.includes(prov.id);
                    return (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => void handleToggleSessionProvider(prov.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                          enabled
                            ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300'
                            : 'bg-white dark:bg-[#131D33] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            enabled ? 'bg-blue-600 dark:bg-blue-400' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                        {prov.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Student &amp; Lesson Association ({studentResources.length} linked{' '}
                  {studentResources.length === 1 ? 'resource' : 'resources'})
                </p>
                {studentResources.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No external boards or documents attached to {classReport.studentName} yet. You can import Miro boards in Integrations or add lesson evidence below.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {studentResources.slice(0, 3).map((resItem) => {
                      const matchesPlan =
                        Boolean(classReport.lessonPlanId) &&
                        resItem.lessonPlanId === classReport.lessonPlanId;
                      return (
                        <div
                          key={resItem.id}
                          className="flex items-center justify-between gap-2 text-xs p-2 rounded-lg bg-white dark:bg-[#131D33] border border-slate-200/70 dark:border-slate-700"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <Link2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {resItem.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {matchesPlan ? (
                              <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                Confirmed for Lesson
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleConfirmResourceAssociation(resItem)
                                }
                                className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100"
                              >
                                Associate to This Lesson
                              </button>
                            )}
                            <a
                              href={resItem.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
                              aria-label={`Open ${resItem.title}`}
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Miro Snapshot Capture (when Miro is permitted) */}
            {activeSession.selectedProviders.includes('miro') && (
              <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Miro Whiteboard Content Capture
                    </h3>
                  </div>

                  {miroStatus && !miroStatus.connected && onOpenMiroSetup && (
                    <button
                      type="button"
                      onClick={onOpenMiroSetup}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-700 rounded-lg hover:bg-amber-50"
                    >
                      <KeyRound className="w-3 h-3" />
                      {miroStatus.configured
                        ? 'Connect Miro OAuth'
                        : 'Configure Miro Credentials'}
                    </button>
                  )}
                </div>

                {miroStatus?.connected ? (
                  studentMiroBoards.length === 0 ? (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <span>
                        Miro OAuth is active, but no Miro board is linked to {classReport.studentName} yet.
                      </span>
                      {onOpenMiroSetup && (
                        <button
                          type="button"
                          onClick={onOpenMiroSetup}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shrink-0"
                        >
                          Import Miro Board
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <select
                          value={selectedBoardResourceId}
                          onChange={(e) => setSelectedBoardResourceId(e.target.value)}
                          aria-label="Select student Miro board"
                          className={`${INPUT_CLASS} sm:max-w-xs`}
                        >
                          {studentMiroBoards.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                        </select>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={Boolean(capturingMiroPhase)}
                            onClick={() =>
                              void handleCaptureMiroSnapshot(CapturePhase.LESSON_START)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                          >
                            <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            {capturingMiroPhase === CapturePhase.LESSON_START
                              ? 'Capturing...'
                              : 'Lesson-Start Snapshot'}
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(capturingMiroPhase)}
                            onClick={() =>
                              void handleCaptureMiroSnapshot(CapturePhase.DURING_LESSON)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                capturingMiroPhase === CapturePhase.DURING_LESSON
                                  ? 'animate-spin'
                                  : ''
                              }`}
                            />
                            Sync Board Changes
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(capturingMiroPhase)}
                            onClick={() =>
                              void handleCaptureMiroSnapshot(CapturePhase.LESSON_END)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 rounded-lg disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Lesson-End Final Snapshot
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Miro API v2 captures sticky notes, text items, shapes, cards, frames, and document/embed titles — never freehand pen ink strokes.
                      </p>
                    </div>
                  )
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Miro OAuth is{' '}
                    <span className="font-semibold">
                      {miroStatus?.configured ? 'Not Connected' : 'Awaiting Credentials'}
                    </span>
                    . You can open Miro boards via Direct Link or paste Miro board notes below using Teacher-Provided Source Import.
                  </p>
                )}
              </div>
            )}

            {/* Quick lesson notes: save observations as they happen */}
            <div className="rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/5 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Quick lesson notes
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Record what you just taught, the student's response, a difficulty, or a breakthrough. Each note is saved with its own timestamp.
                  </p>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Saved to this class
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                <select
                  value={quickNotePhase}
                  onChange={(e) => setQuickNotePhase(e.target.value as CapturePhase)}
                  className={INPUT_CLASS}
                  aria-label="Quick note lesson phase"
                >
                  <option value={CapturePhase.LESSON_START}>Lesson start</option>
                  <option value={CapturePhase.DURING_LESSON}>During lesson</option>
                  <option value={CapturePhase.LESSON_END}>Lesson end</option>
                  <option value={CapturePhase.POST_LESSON}>Post-lesson</option>
                </select>
                <span className="self-center text-[11px] text-slate-500 dark:text-slate-400">
                  {quickNote.length.toLocaleString()} / {BLUEPRINT_LIMITS.capturedActivity.contentMax}
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={BLUEPRINT_LIMITS.capturedActivity.contentMax}
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Example: We practised multiplying 2-digit numbers. The student solved 24 × 13 independently, but needed help carrying in the second step..."
                className={INPUT_CLASS}
                disabled={readOnly || activeSession.status !== CaptureSessionStatus.ACTIVE}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Notes are included in the evidence used for the AI class draft. Nothing is inferred until you review it.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSaveQuickNote()}
                  disabled={readOnly || activeSession.status !== CaptureSessionStatus.ACTIVE || !quickNote.trim() || savingQuickNote}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                >
                  {savingQuickNote ? 'Saving note...' : 'Save lesson note'}
                </button>
              </div>
            </div>

            {/* 3. Teacher-Provided Source Import (Works with zero external OAuth!) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Collected Teaching Artifacts ({sessionActivities.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add Google Meet/Zoom transcripts, Google Docs lesson notes, Classroom instructions, or Miro summaries, and exclude anything irrelevant before AI analysis.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 rounded-xl transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showImportForm ? 'Close Import Form' : 'Add Transcript / Notes / Source'}
                </button>
              </div>

              {showImportForm && (
                <form
                  onSubmit={handleAddTeacherSource}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Source Application
                      </label>
                      <select
                        value={importProvider}
                        onChange={(e) => setImportProvider(e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="google_meet">Google Meet</option>
                        <option value="zoom">Zoom</option>
                        <option value="google_docs">Google Docs</option>
                        <option value="google_classroom">Google Classroom</option>
                        <option value="miro">Miro (Manual Notes)</option>
                        <option value="teacher_notes">Teacher Observation Notes</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Artifact Type
                      </label>
                      <select
                        value={importSourceType}
                        onChange={(e) =>
                          setImportSourceType(e.target.value as CapturedSourceType)
                        }
                        className={INPUT_CLASS}
                      >
                        <option value={CapturedSourceType.TRANSCRIPT}>
                          Meeting Transcript
                        </option>
                        <option value={CapturedSourceType.DOCUMENT}>
                          Document / Lesson Notes
                        </option>
                        <option value={CapturedSourceType.ASSIGNMENT}>
                          Assignment / Classwork
                        </option>
                        <option value={CapturedSourceType.TEACHER_EVIDENCE}>
                          Teacher Activity Summary
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Lesson Phase
                      </label>
                      <select
                        value={importPhase}
                        onChange={(e) => setImportPhase(e.target.value as CapturePhase)}
                        className={INPUT_CLASS}
                      >
                        <option value={CapturePhase.LESSON_START}>Lesson Start</option>
                        <option value={CapturePhase.DURING_LESSON}>During Lesson</option>
                        <option value={CapturePhase.LESSON_END}>Lesson End</option>
                        <option value={CapturePhase.POST_LESSON}>Post-Lesson</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.capturedActivity.sourceTitleMax}
                        value={importTitle}
                        onChange={(e) => setImportTitle(e.target.value)}
                        placeholder="e.g., Google Meet Lesson Transcript or Shared Fraction Worksheet"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Source Link (optional)
                      </label>
                      <input
                        type="url"
                        maxLength={BLUEPRINT_LIMITS.capturedActivity.urlMax}
                        value={importUrl}
                        onChange={(e) => setImportUrl(e.target.value)}
                        placeholder="https://docs.google.com/..."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Content / Transcript / Worked Examples *
                      </label>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50">
                        <Upload className="w-3 h-3" />
                        Upload .txt / .md / .vtt
                        <input
                          type="file"
                          accept=".txt,.md,.vtt,.csv"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <textarea
                      rows={4}
                      required
                      maxLength={BLUEPRINT_LIMITS.capturedActivity.contentMax}
                      value={importContent}
                      onChange={(e) => setImportContent(e.target.value)}
                      placeholder="Paste lesson transcript excerpts, worked board examples, or shared document notes..."
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowImportForm(false)}
                      className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingImport}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
                    >
                      {savingImport ? 'Saving...' : 'Save Collected Artifact'}
                    </button>
                  </div>
                </form>
              )}

              {/* Collected Items Review & Exclusion List */}
              {sessionActivities.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                  No teaching artifacts collected yet. Capture a Miro snapshot or add lesson transcripts/notes above.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {sessionActivities.map((item) => {
                    const isExpanded = expandedItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-4 space-y-2 transition-colors ${
                          item.includedInDraft
                            ? 'bg-white dark:bg-[#131D33]'
                            : 'bg-slate-50/90 dark:bg-[#0E1629] opacity-75'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {item.sourceTitle}
                              </span>
                              <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                {formatProviderLabel(item.providerId, integrations)}
                              </span>
                              <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {formatPhaseLabel(item.capturePhase)}
                              </span>
                              {!item.includedInDraft && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                  Excluded from Draft
                                </span>
                              )}
                            </div>

                            {item.metadataSummary && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {item.metadataSummary}
                              </p>
                            )}
                            {!item.includedInDraft && item.excludedReason && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                Exclusion note: {item.excludedReason}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedItemId(isExpanded ? null : item.id)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="w-3 h-3" />
                                  Hide Content
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-3 h-3" />
                                  Inspect
                                </>
                              )}
                            </button>

                            {item.includedInDraft ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setExcludingId(item.id);
                                  setExcludeReasonDraft('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-lg"
                              >
                                <EyeOff className="w-3 h-3" />
                                Exclude
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleToggleInclude(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg"
                              >
                                <Eye className="w-3 h-3" />
                                Include Again
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleDeleteActivity(item.id)}
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                              aria-label={`Delete ${item.sourceTitle}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {excludingId === item.id && (
                          <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex flex-col sm:flex-row sm:items-center gap-2">
                            <input
                              type="text"
                              value={excludeReasonDraft}
                              onChange={(e) => setExcludeReasonDraft(e.target.value)}
                              placeholder="Optional reason (e.g., off-topic warmup board or another student's note)"
                              className={`${INPUT_CLASS} flex-1 py-1 text-xs`}
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleInclude(item, excludeReasonDraft)
                                }
                                className="px-3 py-1 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
                              >
                                Confirm Exclude
                              </button>
                              <button
                                type="button"
                                onClick={() => setExcludingId(null)}
                                className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {isExpanded && (
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap max-h-60 overflow-y-auto font-mono">
                            {item.content}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Gemini Draft Preparation & Teacher Approval */}
            <div className="p-4 rounded-xl bg-violet-50/60 dark:bg-violet-950/20 border border-violet-200/80 dark:border-violet-800/50 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    Prepare Evidence-Grounded Draft Documentation
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Gemini drafts lesson fields strictly from the {includedActivities.length} included{' '}
                    {includedActivities.length === 1 ? 'item' : 'items'} above—never inventing unrecorded student responses.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerateDraft()}
                  disabled={generatingDraft || includedActivities.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-xl shadow-xs transition-all disabled:opacity-50 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generatingDraft
                    ? 'Analyzing Included Items...'
                    : editableDraft
                      ? 'Regenerate Draft'
                      : 'Prepare Draft with Gemini'}
                </button>
              </div>

              {editableDraft && (
                <div className="space-y-4 pt-2 border-t border-violet-200/70 dark:border-violet-800/50">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setDraftExpanded((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-800 dark:text-violet-300"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Review &amp; Edit Prepared Draft
                      {draftExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {!readOnly && onApplyDraftToForm && (
                      <button
                        type="button"
                        onClick={() => void handleApproveAndApply()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve &amp; Apply to Class Documentation
                      </button>
                    )}
                  </div>

                  {editableDraft.evidenceLimitationsNote && (
                    <div className="p-3 rounded-lg bg-white dark:bg-[#131D33] border border-violet-200/80 dark:border-violet-800/50 text-xs text-slate-700 dark:text-slate-200">
                      <span className="font-semibold text-violet-700 dark:text-violet-300">
                        Evidence Scope Note:{' '}
                      </span>
                      {editableDraft.evidenceLimitationsNote}
                    </div>
                  )}

                  {draftExpanded && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(
                        [
                          { key: 'topicsCovered', label: 'Topics Covered' },
                          { key: 'conceptsExplained', label: 'Concepts Explained' },
                          { key: 'activitiesPerformed', label: 'Activities Performed' },
                          {
                            key: 'examplesAndExercisesCompleted',
                            label: 'Examples & Exercises Completed',
                          },
                          {
                            key: 'studentContributionsAndResponses',
                            label: 'Student Contributions & Responses',
                          },
                          {
                            key: 'evidenceOfUnderstanding',
                            label: 'Evidence of Understanding',
                          },
                          {
                            key: 'areasRequiringFurtherAttention',
                            label: 'Areas Requiring Further Attention',
                          },
                          {
                            key: 'homeworkAndNextSteps',
                            label: 'Homework & Next Steps',
                          },
                        ] as const
                      ).map((field) => (
                        <div key={field.key}>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {field.label}
                          </label>
                          <textarea
                            rows={2}
                            value={editableDraft[field.key]}
                            onChange={(e) =>
                              setEditableDraft({
                                ...editableDraft,
                                [field.key]: e.target.value,
                              })
                            }
                            className={`${INPUT_CLASS} text-xs`}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {readOnly && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Click &ldquo;Edit Documentation&rdquo; at the top of this record to apply this approved draft into the class documentation fields.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
