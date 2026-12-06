import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Info,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unplug,
} from 'lucide-react';
import {
  IntegrationResourceKind,
  isScheduledLessonStatus,
  LessonPlanStatus,
  ResourceSyncStatus,
  StudentStatus,
  Subject,
  type IntegrationResource,
  type LessonPlan,
  type Student,
} from '../types/teaching';
import {
  createIntegrationResource,
  deleteIntegrationResource,
  sanitizeHttpUrl,
  updateIntegrationResource,
} from '../lib/firestoreService';
import {
  connectMiroViaPopup,
  disconnectMiroAccount,
  fetchMiroBoards,
  fetchMiroBoardSnapshot,
  fetchMiroStatus,
  type MiroBoardSnapshotResult,
  type MiroBoardSummary,
  type MiroStatusPayload,
} from '../lib/integrationService';
import {
  CARD_CLASS,
  FILTER_INPUT_CLASS,
  getSubjectBadgeClass,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
} from '../lib/uiTokens';
import { ConfirmDialog } from './ConfirmDialog';

interface MiroWorkspacePanelProps {
  teacherId: string;
  students: Student[];
  lessonPlans: LessonPlan[];
  integrationResources: IntegrationResource[];
  onStartClassWithBoard?: (opts: {
    studentId: string;
    subject: Subject;
    topic?: string;
    lessonPlanId?: string;
  }) => void;
}

function formatSyncStatusBadge(status: ResourceSyncStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case ResourceSyncStatus.SYNC_SUCCESSFUL:
      return {
        label: 'Synchronization Successful',
        className:
          'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
      };
    case ResourceSyncStatus.SYNC_FAILED:
      return {
        label: 'Synchronization Failed',
        className:
          'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
      };
    case ResourceSyncStatus.PERMISSION_REQUIRED:
      return {
        label: 'Permission Required',
        className:
          'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
      };
    case ResourceSyncStatus.AWAITING_CREDENTIALS:
      return {
        label: 'Awaiting Credentials (Direct Link Active)',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      };
    case ResourceSyncStatus.NOT_SYNCED:
    default:
      return {
        label: 'Not Synced Yet',
        className:
          'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
      };
  }
}

export function MiroWorkspacePanel({
  teacherId,
  students,
  lessonPlans,
  integrationResources,
  onStartClassWithBoard,
}: MiroWorkspacePanelProps) {
  const activeStudents = useMemo(
    () => students.filter((s) => s.status === StudentStatus.ACTIVE),
    [students]
  );
  const selectableStudents = activeStudents.length > 0 ? activeStudents : students;

  const miroResources = useMemo(
    () => integrationResources.filter((r) => r.providerId === 'miro'),
    [integrationResources]
  );

  const [miroStatus, setMiroStatus] = useState<MiroStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  const [boards, setBoards] = useState<MiroBoardSummary[]>([]);
  const [boardQuery, setBoardQuery] = useState('');
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [boardsError, setBoardsError] = useState<string | null>(null);

  // Import / attach modal state for an OAuth board
  const [importingBoard, setImportingBoard] = useState<MiroBoardSummary | null>(null);
  const [importStudentId, setImportStudentId] = useState('');
  const [importSubject, setImportSubject] = useState<Subject>(Subject.MATHEMATICS);
  const [importLessonPlanId, setImportLessonPlanId] = useState('');
  const [savingImport, setSavingImport] = useState(false);

  // Manual Direct-Link Miro Board form (works even without Miro OAuth credentials)
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualSubject, setManualSubject] = useState<Subject>(Subject.MATHEMATICS);
  const [manualPlanId, setManualPlanId] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Syncing & snapshot inspection
  const [syncingResourceId, setSyncingResourceId] = useState<string | null>(null);
  const [latestSnapshotByResource, setLatestSnapshotByResource] = useState<
    Record<string, MiroBoardSnapshotResult>
  >({});
  const [expandedSnapshotId, setExpandedSnapshotId] = useState<string | null>(null);

  // Open & Associate Lesson confirmation dialog
  const [associatingResource, setAssociatingResource] =
    useState<IntegrationResource | null>(null);
  const [assocStudentId, setAssocStudentId] = useState('');
  const [assocSubject, setAssocSubject] = useState<Subject>(Subject.MATHEMATICS);
  const [assocPlanId, setAssocPlanId] = useState('');
  const [savingAssoc, setSavingAssoc] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<IntegrationResource | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!manualStudentId && selectableStudents.length > 0) {
      const def = selectableStudents[0];
      setManualStudentId(def.id);
      setManualSubject(def.subjects.includes(Subject.MATHEMATICS) ? Subject.MATHEMATICS : def.subjects[0] ?? Subject.MATHEMATICS);
    }
  }, [selectableStudents, manualStudentId]);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const s = await fetchMiroStatus();
      setMiroStatus(s);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Unable to check Miro integration status.'
      );
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const loadBoards = useCallback(async (q = '') => {
    setLoadingBoards(true);
    setBoardsError(null);
    try {
      const list = await fetchMiroBoards(q);
      setBoards(list);
    } catch (err) {
      setBoardsError(
        err instanceof Error ? err.message : 'Unable to list boards from Miro.'
      );
      await loadStatus();
    } finally {
      setLoadingBoards(false);
    }
  }, [loadStatus]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (miroStatus?.connected) {
      void loadBoards('');
    } else {
      setBoards([]);
    }
  }, [miroStatus?.connected, loadBoards]);

  const handleConnectMiro = async () => {
    setConnecting(true);
    setStatusError(null);
    setNotice(null);
    try {
      const result = await connectMiroViaPopup();
      if (result.ok) {
        setNotice(result.message);
      } else {
        setStatusError(result.message);
      }
      await loadStatus();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not open Miro authorization.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectMiro = async () => {
    setDisconnecting(true);
    setStatusError(null);
    setNotice(null);
    try {
      await disconnectMiroAccount();
      setBoards([]);
      setNotice('Disconnected Miro account. Previously saved student boards remain safely stored.');
      await loadStatus();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to disconnect Miro.');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCopyRedirectUri = async () => {
    if (!miroStatus?.redirectUri) return;
    try {
      await navigator.clipboard.writeText(miroStatus.redirectUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const beginImportBoard = (board: MiroBoardSummary) => {
    const defStudent = selectableStudents[0];
    setImportingBoard(board);
    setImportStudentId(defStudent?.id ?? '');
    setImportSubject(
      defStudent?.subjects.includes(Subject.MATHEMATICS)
        ? Subject.MATHEMATICS
        : defStudent?.subjects[0] ?? Subject.MATHEMATICS
    );
    setImportLessonPlanId('');
  };

  const importStudent = students.find((s) => s.id === importStudentId);
  const importAllowedSubjects =
    importStudent && importStudent.subjects.length > 0
      ? importStudent.subjects
      : [Subject.MATHEMATICS, Subject.TECHNOLOGY];
  const importPlans = lessonPlans.filter(
    (p) =>
      p.studentId === importStudentId &&
      p.status !== LessonPlanStatus.CANCELLED
  );

  const handleConfirmImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importingBoard || !importStudent) return;
    setSavingImport(true);
    setBoardsError(null);
    try {
      await createIntegrationResource(teacherId, {
        providerId: 'miro',
        externalId: importingBoard.id,
        resourceKind: IntegrationResourceKind.BOARD,
        title: importingBoard.name,
        description: importingBoard.description,
        externalUrl: importingBoard.viewLink,
        studentId: importStudent.id,
        studentName: importStudent.fullName,
        lessonPlanId: importLessonPlanId || undefined,
        subject: importAllowedSubjects.includes(importSubject)
          ? importSubject
          : importAllowedSubjects[0],
        syncStatus: ResourceSyncStatus.NOT_SYNCED,
        itemCount: 0,
      });
      setNotice(
        `Imported "${importingBoard.name}" and attached it to ${importStudent.fullName}.`
      );
      setImportingBoard(null);
    } catch (err) {
      setBoardsError(err instanceof Error ? err.message : 'Failed to import Miro board.');
    } finally {
      setSavingImport(false);
    }
  };

  const manualStudent = students.find((s) => s.id === manualStudentId);
  const manualAllowedSubjects =
    manualStudent && manualStudent.subjects.length > 0
      ? manualStudent.subjects
      : [Subject.MATHEMATICS, Subject.TECHNOLOGY];
  const manualPlans = lessonPlans.filter(
    (p) =>
      p.studentId === manualStudentId &&
      p.status !== LessonPlanStatus.CANCELLED
  );

  const handleCreateManualBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);

    if (!manualStudent) {
      setManualError('Please select a student.');
      return;
    }
    if (!manualTitle.trim()) {
      setManualError('Board title is required.');
      return;
    }
    const safeUrl = sanitizeHttpUrl(manualUrl);
    if (!safeUrl || !safeUrl.toLowerCase().includes('miro.com')) {
      setManualError('Enter a valid Miro board URL starting with https://miro.com/...');
      return;
    }

    // Attempt to extract Miro board ID cleanly from URL (optional)
    const idMatch = safeUrl.match(/miro\.com\/app\/board\/([a-zA-Z0-9_=\-]+)/i);
    const extractedId = idMatch?.[1] ?? '';

    setSavingManual(true);
    try {
      await createIntegrationResource(teacherId, {
        providerId: 'miro',
        externalId: extractedId,
        resourceKind: IntegrationResourceKind.BOARD,
        title: manualTitle.trim(),
        description: manualDesc.trim(),
        externalUrl: safeUrl,
        studentId: manualStudent.id,
        studentName: manualStudent.fullName,
        lessonPlanId: manualPlanId || undefined,
        subject: manualAllowedSubjects.includes(manualSubject)
          ? manualSubject
          : manualAllowedSubjects[0],
        syncStatus: miroStatus?.connected
          ? ResourceSyncStatus.NOT_SYNCED
          : ResourceSyncStatus.AWAITING_CREDENTIALS,
        itemCount: 0,
      });
      setManualTitle('');
      setManualUrl('');
      setManualDesc('');
      setManualPlanId('');
      setShowManualForm(false);
      setNotice(`Linked Miro board "${manualTitle.trim()}" to ${manualStudent.fullName}.`);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Unable to attach Miro board.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleSyncBoardResource = async (resItem: IntegrationResource) => {
    setSyncingResourceId(resItem.id);
    setNotice(null);
    const boardId =
      resItem.externalId ||
      resItem.externalUrl.match(/miro\.com\/app\/board\/([a-zA-Z0-9_=\-]+)/i)?.[1] ||
      '';

    if (!boardId) {
      await updateIntegrationResource(resItem.id, {
        syncStatus: ResourceSyncStatus.SYNC_FAILED,
        syncError: 'Could not identify a Miro board ID from this URL.',
      });
      setSyncingResourceId(null);
      return;
    }

    let previousItems: Array<{ id: string; hash: string }> | undefined;
    if (resItem.snapshotStateJson) {
      try {
        const parsed = JSON.parse(resItem.snapshotStateJson) as Array<{
          id: string;
          hash: string;
        }>;
        if (Array.isArray(parsed)) previousItems = parsed;
      } catch {
        // ignore invalid baseline
      }
    }

    try {
      const snap = await fetchMiroBoardSnapshot(boardId, previousItems);
      setLatestSnapshotByResource((prev) => ({ ...prev, [resItem.id]: snap }));
      setExpandedSnapshotId(resItem.id);

      const compactState = JSON.stringify(
        snap.items.slice(0, 350).map((it) => ({ id: it.id, hash: it.hash }))
      ).slice(0, 29000);

      const typeSummary = Object.entries(snap.countsByType)
        .map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`)
        .join(', ');

      await updateIntegrationResource(resItem.id, {
        title: snap.board.name || resItem.title,
        description: snap.board.description || resItem.description,
        syncStatus: ResourceSyncStatus.SYNC_SUCCESSFUL,
        syncError: '',
        lastSyncedAtIso: snap.syncedAtIso,
        itemCount: snap.items.length,
        snapshotSummary: typeSummary
          ? `Retrieved ${snap.items.length} item(s): ${typeSummary}`
          : `Retrieved ${snap.items.length} item(s).`,
        snapshotStateJson: compactState,
      });

      setNotice(
        `Synchronized "${snap.board.name}" (${snap.items.length} board items retrieved).`
      );
    } catch (err) {
      const errCode = (err as { code?: string })?.code ?? '';
      const nextStatus =
        errCode === 'AWAITING_CREDENTIALS'
          ? ResourceSyncStatus.AWAITING_CREDENTIALS
          : errCode === 'PERMISSION_REQUIRED' || errCode === 'TOKEN_EXPIRED' || errCode === 'NOT_CONNECTED'
            ? ResourceSyncStatus.PERMISSION_REQUIRED
            : ResourceSyncStatus.SYNC_FAILED;

      await updateIntegrationResource(resItem.id, {
        syncStatus: nextStatus,
        syncError: err instanceof Error ? err.message : 'Miro synchronization failed.',
      });

      if (errCode === 'TOKEN_EXPIRED' || errCode === 'PERMISSION_REQUIRED') {
        await loadStatus();
      }
    } finally {
      setSyncingResourceId(null);
    }
  };

  const openBoardWithAssociation = (resItem: IntegrationResource) => {
    // Open the board directly for the teacher
    window.open(resItem.externalUrl, '_blank', 'noopener,noreferrer');

    // Prompt intelligent lesson association confirmation rather than silently guessing
    setAssociatingResource(resItem);
    setAssocStudentId(resItem.studentId);
    const stu = students.find((s) => s.id === resItem.studentId);
    const allowed =
      stu && stu.subjects.length > 0
        ? stu.subjects
        : [Subject.MATHEMATICS, Subject.TECHNOLOGY];

    let resolvedSubject =
      resItem.subject && allowed.includes(resItem.subject) ? resItem.subject : allowed[0];

    let suggestedPlanId = resItem.lessonPlanId ?? '';
    if (!suggestedPlanId && stu) {
      const scheduledCandidates = lessonPlans.filter(
        (p) =>
          p.studentId === stu.id &&
          isScheduledLessonStatus(p.status) &&
          (!resItem.subject || p.subject === resItem.subject)
      );
      if (scheduledCandidates.length === 1) {
        suggestedPlanId = scheduledCandidates[0].id;
        resolvedSubject = scheduledCandidates[0].subject;
      }
    }

    setAssocSubject(resolvedSubject);
    setAssocPlanId(suggestedPlanId);
  };

  const assocStudent = students.find((s) => s.id === assocStudentId);
  const assocAllowedSubjects =
    assocStudent && assocStudent.subjects.length > 0
      ? assocStudent.subjects
      : [Subject.MATHEMATICS, Subject.TECHNOLOGY];
  const assocCandidatePlans = lessonPlans.filter(
    (p) =>
      p.studentId === assocStudentId &&
      p.status !== LessonPlanStatus.CANCELLED
  );

  const handleSaveAssociation = async (startSessionAfter: boolean) => {
    if (!associatingResource || !assocStudent) return;
    setSavingAssoc(true);
    try {
      const resolvedSubj = assocAllowedSubjects.includes(assocSubject)
        ? assocSubject
        : assocAllowedSubjects[0];

      await updateIntegrationResource(associatingResource.id, {
        studentId: assocStudent.id,
        studentName: assocStudent.fullName,
        subject: resolvedSubj,
        lessonPlanId: assocPlanId || '',
      });

      const linkedPlan = assocCandidatePlans.find((p) => p.id === assocPlanId);
      setAssociatingResource(null);

      if (startSessionAfter && onStartClassWithBoard) {
        onStartClassWithBoard({
          studentId: assocStudent.id,
          subject: linkedPlan?.subject ?? resolvedSubj,
          topic: linkedPlan?.topic ?? associatingResource.title,
          lessonPlanId: linkedPlan?.id,
        });
      } else {
        setNotice(
          `Confirmed association: "${associatingResource.title}" -> ${assocStudent.fullName}${linkedPlan ? ` (${linkedPlan.topic})` : ''}.`
        );
      }
    } finally {
      setSavingAssoc(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteIntegrationResource(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const connectionBadge = (() => {
    if (loadingStatus || !miroStatus) {
      return {
        label: 'Checking Miro Status...',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      };
    }
    switch (miroStatus.status) {
      case 'connected':
        return {
          label: 'Connected (OAuth Active)',
          className:
            'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
        };
      case 'permission_required':
        return {
          label: 'Permission Required / Reconnect',
          className:
            'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
        };
      case 'not_connected':
        return {
          label: 'Not Connected',
          className:
            'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
        };
      case 'awaiting_credentials':
      default:
        return {
          label: 'Awaiting Credentials',
          className:
            'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
        };
    }
  })();

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {statusError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}

      {/* 1. Miro OAuth Connection & Configuration Card */}
      <section className={`${CARD_CLASS} overflow-hidden`}>
        <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-gradient-to-r from-amber-50/70 via-white to-[#F3E8FF]/60 dark:from-[#F97316]/12 dark:via-[#14192B] dark:to-[#6D28D9]/15">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Miro Interactive Whiteboard Integration
                </h2>
                <span
                  className={`px-2.5 py-0.5 text-xs font-semibold rounded-md border ${connectionBadge.className}`}
                >
                  {connectionBadge.label}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Connect your Miro account via official OAuth 2.0 to browse, import, and retrieve board notes, diagrams, and worked examples into Mathematics and Technology lessons.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loadingStatus}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>

            {miroStatus?.connected ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleConnectMiro()}
                  disabled={connecting}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 border border-[#6D28D9]/25 dark:border-[#8B5CF6]/30 hover:bg-[#E9D5FF] dark:hover:bg-[#6D28D9]/30 rounded-xl transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reconnect
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnectMiro()}
                  disabled={disconnecting}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-xl transition-colors"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  {disconnecting ? 'Disconnecting...' : 'Disconnect'}
                </button>
              </>
            ) : miroStatus?.configured ? (
              <button
                type="button"
                onClick={() => void handleConnectMiro()}
                disabled={connecting}
                className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
              >
                <KeyRound className="w-4 h-4" />
                {connecting
                  ? 'Authorizing Miro...'
                  : miroStatus.needsReconnect
                    ? 'Reconnect Miro Account'
                    : 'Connect Miro Account'}
              </button>
            ) : null}
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* Active OAuth Details */}
          {miroStatus?.connected && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  Authorized Miro Workspace
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {miroStatus.miroTeamName || 'Miro Team'}
                </p>
                {miroStatus.miroUserName && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Account: {miroStatus.miroUserName}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Permissions Granted
                </p>
                <p className="text-sm font-mono text-slate-900 dark:text-white mt-1">
                  {miroStatus.scopes.length > 0 ? miroStatus.scopes.join(', ') : 'boards:read'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Read-only access — ZetaHub Acad never modifies your Miro boards.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Token Storage &amp; Privacy
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-200 mt-1 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
                  Access tokens stay encrypted on the backend server only.
                </p>
              </div>
            </div>
          )}

          {/* Clear Configuration Screen when Miro OAuth credentials are missing */}
          {miroStatus && !miroStatus.configured && (
            <div className="p-5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/90 dark:border-amber-800/60 space-y-4">
              <div className="flex items-start gap-3">
                <KeyRound className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Miro OAuth Credentials Required for Automatic Board Import &amp; Sync
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                    ZetaHub Acad never simulates an OAuth connection or blocks your teaching workspace. All other features and Direct Link Miro boards work right now. When you are ready to enable official Miro API v2 board import and content retrieval:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-white dark:bg-[#14192B] border border-amber-200/70 dark:border-slate-700 space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    1. Create a Miro Developer App
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300">
                    <li>Open Miro Developer Portal (developers.miro.com) and create an app.</li>
                    <li>
                      Enable only the read-only permission: <code className="font-mono font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">boards:read</code>.
                    </li>
                    <li>Register the exact Redirect URI below in Miro app settings.</li>
                  </ol>
                  <div className="pt-1 flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-2">
                    <code className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-[11px] font-mono text-slate-800 dark:text-slate-200 truncate">
                      {miroStatus.redirectUri}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyRedirectUri()}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-[38px] sm:min-h-[30px] rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-medium shrink-0"
                    >
                      {copiedUri ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedUri ? 'Copied' : 'Copy URI'}
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white dark:bg-[#14192B] border border-amber-200/70 dark:border-slate-700 space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    2. Add Backend Server Secrets
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Set these environment variables on your server (never in browser code):
                  </p>
                  <div className="space-y-1 font-mono text-[11px]">
                    <div className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                      MIRO_CLIENT_ID=&quot;...&quot;
                    </div>
                    <div className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                      MIRO_CLIENT_SECRET=&quot;...&quot;
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Once configured, reload status above and click Connect Miro Account.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Honest API Limitations Disclosure */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <Info className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                What Miro API v2 Captures &amp; Known Limitations
              </p>
              <ul className="list-disc list-inside space-y-0.5">
                {(miroStatus?.limitations ?? []).map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Browse & Import Miro Boards (Only when OAuth is connected) */}
      {miroStatus?.connected && (
        <section className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Import Boards from Your Miro Account
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search authorized boards and attach them to a student and lesson plan.
              </p>
            </div>
            <div className="flex flex-col min-[380px]:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={boardQuery}
                  onChange={(e) => setBoardQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void loadBoards(boardQuery);
                  }}
                  placeholder="Search Miro boards..."
                  className={`${FILTER_INPUT_CLASS} pl-8 w-full sm:w-56`}
                />
              </div>
              <button
                type="button"
                onClick={() => void loadBoards(boardQuery)}
                disabled={loadingBoards}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors shrink-0"
              >
                {loadingBoards ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>

          {boardsError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
              {boardsError}
            </div>
          )}

          {boards.length === 0 && !loadingBoards ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              No boards matched your search in the authorized Miro workspace.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {boards.map((b) => (
                <div
                  key={b.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1629] flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {b.name}
                      </h4>
                      {b.teamName && (
                        <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                          {b.teamName}
                        </span>
                      )}
                    </div>
                    {b.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                        {b.description}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-mono">
                      {b.modifiedAt ? `Updated ${b.modifiedAt.slice(0, 10)}` : 'Miro Board'}
                      {b.ownerName ? ` · ${b.ownerName}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => beginImportBoard(b)}
                      className="flex-1 min-h-[40px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Import &amp; Attach to Student
                    </button>
                    <a
                      href={b.viewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] sm:min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-lg"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Inline Import & Associate Form */}
          {importingBoard && (
            <form
              onSubmit={handleConfirmImport}
              className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Attach &ldquo;{importingBoard.name}&rdquo; to Student &amp; Lesson
                </h4>
                <button
                  type="button"
                  onClick={() => setImportingBoard(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Student *
                  </label>
                  <select
                    required
                    value={importStudentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setImportStudentId(nextId);
                      setImportLessonPlanId('');
                      const st = students.find((s) => s.id === nextId);
                      if (st && st.subjects.length > 0 && !st.subjects.includes(importSubject)) {
                        setImportSubject(st.subjects[0]);
                      }
                    }}
                    className={INPUT_CLASS}
                  >
                    {selectableStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subject *
                  </label>
                  <select
                    value={importSubject}
                    onChange={(e) => setImportSubject(e.target.value as Subject)}
                    className={INPUT_CLASS}
                  >
                    {importAllowedSubjects.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Lesson Plan (Optional)
                  </label>
                  <select
                    value={importLessonPlanId}
                    onChange={(e) => setImportLessonPlanId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Attach to student profile only</option>
                    {importPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.scheduledDate} · {p.topic}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={savingImport}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl disabled:opacity-60"
                >
                  {savingImport ? 'Importing...' : 'Save Attached Board'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 3. Attached Miro Boards & Content Retrieval */}
      <section className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Attached Miro Boards ({miroResources.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Boards linked to students and Mathematics/Technology lessons. Open a board to confirm lesson association, or sync retrieved items when Miro OAuth is active.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="w-full sm:w-auto min-h-[40px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" />
            {showManualForm ? 'Close Link Form' : 'Attach Miro Board URL'}
          </button>
        </div>

        {showManualForm && (
          <form
            onSubmit={handleCreateManualBoard}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 space-y-3"
          >
            {manualError && (
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {manualError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Board Title *
                </label>
                <input
                  type="text"
                  required
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="e.g., Tahir — Fractions Visual Board"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Miro Board URL *
                </label>
                <input
                  type="url"
                  required
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="https://miro.com/app/board/..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Student *
                </label>
                <select
                  value={manualStudentId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setManualStudentId(nextId);
                    setManualPlanId('');
                    const st = students.find((s) => s.id === nextId);
                    if (st && st.subjects.length > 0 && !st.subjects.includes(manualSubject)) {
                      setManualSubject(st.subjects[0]);
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  {selectableStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <select
                  value={manualSubject}
                  onChange={(e) => setManualSubject(e.target.value as Subject)}
                  className={INPUT_CLASS}
                >
                  {manualAllowedSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Lesson Plan (Optional)
                </label>
                <select
                  value={manualPlanId}
                  onChange={(e) => setManualPlanId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">No specific plan yet</option>
                  {manualPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.scheduledDate} · {p.topic}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                placeholder="Worked examples, geometry shapes, or homework board notes"
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingManual}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl disabled:opacity-60"
              >
                {savingManual ? 'Attaching...' : 'Attach Miro Board'}
              </button>
            </div>
          </form>
        )}

        {miroResources.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No Miro boards attached yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {miroStatus?.connected
                ? 'Import a board from your Miro account above or attach a board URL directly.'
                : 'Attach any Miro board URL above right now, or configure Miro OAuth credentials to import boards automatically.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {miroResources.map((resItem) => {
              const linkedPlan = resItem.lessonPlanId
                ? lessonPlans.find((p) => p.id === resItem.lessonPlanId)
                : undefined;
              const badge = formatSyncStatusBadge(resItem.syncStatus);
              const snap = latestSnapshotByResource[resItem.id];
              const isExpanded = expandedSnapshotId === resItem.id;

              return (
                <div
                  key={resItem.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1629] space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {resItem.title}
                        </h4>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {resItem.subject && (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                              resItem.subject
                            )}`}
                          >
                            {resItem.subject}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Student: <span className="font-semibold">{resItem.studentName}</span>
                        {linkedPlan
                          ? ` · Lesson: ${linkedPlan.topic} (${linkedPlan.scheduledDate})`
                          : ' · Not yet linked to a specific lesson plan'}
                      </p>
                      {resItem.snapshotSummary && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {resItem.snapshotSummary}
                          {resItem.lastSyncedAtIso
                            ? ` · Synced ${resItem.lastSyncedAtIso.slice(0, 16).replace('T', ' ')}`
                            : ''}
                        </p>
                      )}
                      {resItem.syncError && (
                        <p className="text-xs text-red-600 dark:text-red-400">
                          {resItem.syncError}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openBoardWithAssociation(resItem)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open &amp; Associate Lesson
                      </button>

                      {miroStatus?.connected && (
                        <button
                          type="button"
                          onClick={() => void handleSyncBoardResource(resItem)}
                          disabled={syncingResourceId === resItem.id}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              syncingResourceId === resItem.id ? 'animate-spin' : ''
                            }`}
                          />
                          {syncingResourceId === resItem.id ? 'Syncing...' : 'Sync Board Content'}
                        </button>
                      )}

                      {snap && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSnapshotId(isExpanded ? null : resItem.id)
                          }
                          className="px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          {isExpanded ? 'Hide Retrieved Items' : `View ${snap.items.length} Items`}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(resItem)}
                        className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-red-600 dark:hover:text-red-400 ml-auto sm:ml-0`}
                        aria-label={`Remove ${resItem.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {snap && isExpanded && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-[#14192B] border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          Retrieved Miro Content ({snap.items.length} items)
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono">
                          Synced {snap.syncedAtIso.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                      <pre className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans max-h-60 overflow-y-auto leading-relaxed">
                        {snap.formattedText}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Association Confirmation Modal when opening a Miro board */}
      {associatingResource && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
          aria-labelledby="miro-assoc-title"
        >
          <div className={`${MODAL_PANEL_CLASS} max-w-lg p-4 sm:p-6 space-y-4`}>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="miro-assoc-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Confirm Lesson Association for Miro Board
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Confirm which student and lesson &ldquo;{associatingResource.title}&rdquo; belongs to so any synced board content maps to the right Class Documentation record.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Student
                </label>
                <select
                  value={assocStudentId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAssocStudentId(nextId);
                    setAssocPlanId('');
                    const st = students.find((s) => s.id === nextId);
                    if (st && st.subjects.length > 0 && !st.subjects.includes(assocSubject)) {
                      setAssocSubject(st.subjects[0]);
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  {selectableStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <select
                  value={assocSubject}
                  onChange={(e) => setAssocSubject(e.target.value as Subject)}
                  className={INPUT_CLASS}
                >
                  {assocAllowedSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Associated Lesson Plan
                </label>
                <select
                  value={assocPlanId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setAssocPlanId(id);
                    const matched = assocCandidatePlans.find((p) => p.id === id);
                    if (matched && assocAllowedSubjects.includes(matched.subject)) {
                      setAssocSubject(matched.subject);
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Select a lesson (optional)...</option>
                  {assocCandidatePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.scheduledDate} · {p.topic} ({p.subject})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap sm:items-center sm:justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAssociatingResource(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                Close
              </button>
              <button
                type="button"
                disabled={savingAssoc}
                onClick={() => void handleSaveAssociation(false)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 border border-[#6D28D9]/25 dark:border-[#8B5CF6]/30 rounded-xl"
              >
                Save Association
              </button>
              {onStartClassWithBoard && (
                <button
                  type="button"
                  disabled={savingAssoc}
                  onClick={() => void handleSaveAssociation(true)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  Save &amp; Start Class Documentation
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Attached Miro Board"
        description={`Remove "${deleteTarget?.title ?? 'this board'}" from ZetaHub Acad? Your original board in Miro will not be modified or deleted.`}
        confirmLabel="Remove Link"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
