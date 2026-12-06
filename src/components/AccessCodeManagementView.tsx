import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  getEffectiveAccessCodeStatus,
  PlatformRole,
  type EffectiveAccessCodeStatus,
  type LearnerAccessCode,
  type PlatformUser,
  type Student,
} from '../types/teaching';
import {
  bulkGenerateLearnerAccessCodesApi,
  generateLearnerAccessCodeApi,
  isBootstrapOwnerEmail,
  retrieveLearnerAccessCodeApi,
  revokeLearnerAccessCodeApi,
  type GeneratedAccessCodeResponse,
} from '../lib/platformService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../lib/uiTokens';

interface AccessCodeManagementViewProps {
  firebaseUser: User;
  staffUser: PlatformUser;
  students: Student[];
  accessCodes: LearnerAccessCode[];
  defaultStudentId?: string;
  onOpenStudent?: (studentId: string) => void;
}

type ExpiryPreset = '7' | '14' | '30' | '90' | 'custom';
type StatusFilter = 'all' | EffectiveAccessCodeStatus | 'expiring_soon';

function formatIsoDisplay(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isExpiringSoon(code: LearnerAccessCode, nowMs: number): boolean {
  if (getEffectiveAccessCodeStatus(code, nowMs) !== 'unused') return false;
  const expMs = Date.parse(code.expiresAtIso);
  if (!Number.isFinite(expMs)) return false;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return expMs - nowMs <= sevenDaysMs && expMs > nowMs;
}

function getStatusBadgeClass(status: EffectiveAccessCodeStatus): string {
  switch (status) {
    case 'unused':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case 'used':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case 'expired':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case 'revoked':
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
  }
}

export function AccessCodeManagementView({
  firebaseUser,
  staffUser,
  students,
  accessCodes,
  defaultStudentId,
  onOpenStudent,
}: AccessCodeManagementViewProps) {
  const isOwner =
    staffUser.role === PlatformRole.OWNER || isBootstrapOwnerEmail(staffUser.email);
  const canManageCodes =
    isOwner ||
    (staffUser.role === PlatformRole.ADMIN &&
      Boolean(staffUser.adminScopes?.canManageAccessCodes));

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students]
  );

  // Single code generation state
  const [selectedStudentId, setSelectedStudentId] = useState(
    defaultStudentId || sortedStudents[0]?.id || ''
  );
  const [allowedRole, setAllowedRole] = useState<'any' | 'student' | 'parent'>('any');
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>('30');
  const [customDays, setCustomDays] = useState('45');
  const [notes, setNotes] = useState('');
  const [generating, setGenerating] = useState(false);

  // Bulk generation modal/panel state
  const [showBulkPanel, setShowBulkPanel] = useState(false);
  const [bulkSearch, setBulkSearch] = useState('');
  const [bulkStudentIds, setBulkStudentIds] = useState<string[]>([]);
  const [bulkRole, setBulkRole] = useState<'any' | 'student' | 'parent'>('any');
  const [bulkExpiryPreset, setBulkExpiryPreset] = useState<ExpiryPreset>('30');
  const [bulkCustomDays, setBulkCustomDays] = useState('45');
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkGenerating, setBulkGenerating] = useState(false);

  // Ephemeral plaintext reveal store (newly generated + on-demand recovered)
  const [revealedCodes, setRevealedCodes] = useState<GeneratedAccessCodeResponse[]>([]);
  const [revealedRowCodes, setRevealedRowCodes] = useState<Record<string, string>>({});
  const [revealingHash, setRevealingHash] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Filters & revocation state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyHash, setBusyHash] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<LearnerAccessCode | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveSelectedStudentId = useMemo(() => {
    if (selectedStudentId && sortedStudents.some((s) => s.id === selectedStudentId)) {
      return selectedStudentId;
    }
    if (defaultStudentId && sortedStudents.some((s) => s.id === defaultStudentId)) {
      return defaultStudentId;
    }
    return sortedStudents[0]?.id || '';
  }, [defaultStudentId, selectedStudentId, sortedStudents]);

  const nowMs = Date.now();

  const stats = useMemo(() => {
    let unused = 0;
    let used = 0;
    let expired = 0;
    let revoked = 0;
    let expiringSoon = 0;
    for (const code of accessCodes) {
      const status = getEffectiveAccessCodeStatus(code, nowMs);
      if (status === 'unused') {
        unused += 1;
        if (isExpiringSoon(code, nowMs)) expiringSoon += 1;
      } else if (status === 'used') {
        used += 1;
      } else if (status === 'expired') {
        expired += 1;
      } else {
        revoked += 1;
      }
    }
    return { unused, used, expired, revoked, expiringSoon };
  }, [accessCodes, nowMs]);

  const filteredCodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accessCodes.filter((code) => {
      const effective = getEffectiveAccessCodeStatus(code, nowMs);
      if (statusFilter === 'expiring_soon') {
        if (!isExpiringSoon(code, nowMs)) return false;
      } else if (statusFilter !== 'all' && effective !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        code.studentName.toLowerCase().includes(q) ||
        code.maskedCode.toLowerCase().includes(q) ||
        (code.generatedByEmail || '').toLowerCase().includes(q) ||
        (code.usedByEmail || '').toLowerCase().includes(q) ||
        (code.notes || '').toLowerCase().includes(q)
      );
    });
  }, [accessCodes, nowMs, searchQuery, statusFilter]);

  const bulkFilteredStudents = useMemo(() => {
    const q = bulkSearch.trim().toLowerCase();
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        (s.grade || '').toLowerCase().includes(q) ||
        (s.guardianName || '').toLowerCase().includes(q)
    );
  }, [bulkSearch, sortedStudents]);

  const resolveDays = (preset: ExpiryPreset, custom: string): number => {
    if (preset !== 'custom') return Number(preset);
    const parsed = Number(custom);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 365) {
      throw new Error('Custom expiry must be between 1 and 365 days.');
    }
    return Math.round(parsed);
  };

  const handleGenerateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCodes) return;
    setErrorMsg(null);
    setFeedback(null);
    if (!effectiveSelectedStudentId) {
      setErrorMsg('Select a student before generating an access code.');
      return;
    }
    setGenerating(true);
    try {
      const expiresInDays = resolveDays(expiryPreset, customDays);
      const created = await generateLearnerAccessCodeApi(firebaseUser, {
        studentId: effectiveSelectedStudentId,
        allowedRole,
        expiresInDays,
        notes: notes.trim() || undefined,
      });
      setRevealedCodes((prev) => [created, ...prev]);
      setNotes('');
      setFeedback(
        `Generated single-use learner access code for ${created.studentName}. Copy it now or reveal it anytime while still active.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate learner access code.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCodes) return;
    setErrorMsg(null);
    setFeedback(null);
    if (bulkStudentIds.length === 0) {
      setErrorMsg('Select at least one student for bulk generation.');
      return;
    }
    setBulkGenerating(true);
    try {
      const expiresInDays = resolveDays(bulkExpiryPreset, bulkCustomDays);
      const res = await bulkGenerateLearnerAccessCodesApi(firebaseUser, {
        studentIds: bulkStudentIds,
        allowedRole: bulkRole,
        expiresInDays,
        notes: bulkNotes.trim() || undefined,
      });
      if (res.generated.length > 0) {
        setRevealedCodes((prev) => [...res.generated, ...prev]);
      }
      if (res.errors.length > 0) {
        setErrorMsg(
          `Generated ${res.generated.length} code(s), but ${res.errors.length} failed: ${res.errors
            .map((er) => er.message)
            .join('; ')}`
        );
      } else {
        setFeedback(
          `Generated ${res.generated.length} single-use learner access code(s). Download CSV, copy them now, or reveal active codes later.`
        );
      }
      setBulkStudentIds([]);
      setBulkNotes('');
      setShowBulkPanel(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to bulk-generate learner access codes.'
      );
    } finally {
      setBulkGenerating(false);
    }
  };

  const handleRevealCode = async (code: LearnerAccessCode) => {
    if (!canManageCodes) return;
    setErrorMsg(null);
    setFeedback(null);
    setRevealingHash(code.id);
    try {
      const res = await retrieveLearnerAccessCodeApi(firebaseUser, code.id);
      setRevealedRowCodes((prev) => ({ ...prev, [code.id]: res.code }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to retrieve active access code.'
      );
    } finally {
      setRevealingHash(null);
    }
  };

  const handleHideRowCode = (codeHash: string) => {
    setRevealedRowCodes((prev) => {
      const next = { ...prev };
      delete next[codeHash];
      return next;
    });
  };

  const handleReplaceCode = async (code: LearnerAccessCode) => {
    if (!canManageCodes) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusyHash(code.id);
    try {
      const created = await generateLearnerAccessCodeApi(firebaseUser, {
        studentId: code.studentId,
        allowedRole: code.allowedRole,
        expiresInDays: 30,
        replaceCodeHash: code.id,
        notes: code.notes || 'Replacement access code',
      });
      handleHideRowCode(code.id);
      setRevealedCodes((prev) => [created, ...prev]);
      setFeedback(
        `Revoked ${code.maskedCode} and generated replacement code for ${code.studentName}. Copy the new code now.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to replace access code.'
      );
    } finally {
      setBusyHash(null);
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget || !canManageCodes) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusyHash(revokeTarget.id);
    try {
      await revokeLearnerAccessCodeApi(
        firebaseUser,
        revokeTarget.id,
        revokeReason.trim() || 'Revoked by administrator'
      );
      handleHideRowCode(revokeTarget.id);
      setFeedback(
        `Revoked access code ${revokeTarget.maskedCode} for ${revokeTarget.studentName}.`
      );
      setRevokeTarget(null);
      setRevokeReason('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to revoke access code.'
      );
    } finally {
      setBusyHash(null);
    }
  };

  const copyText = async (key: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore iframe clipboard restrictions
    }
  };

  const handleDownloadRevealedCsv = () => {
    if (revealedCodes.length === 0) return;
    const headers = ['StudentName', 'AccessCode', 'AllowedRole', 'ExpiresAt', 'MaskedCode'];
    const rows = revealedCodes.map((c) => [
      c.studentName,
      c.code,
      c.allowedRole,
      c.expiresAtIso,
      c.maskedCode,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zetahub-learner-access-codes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canManageCodes) {
    return (
      <div className={`${ELEVATED_CARD_CLASS} p-5 sm:p-8 text-center space-y-3`}>
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-[#172033] dark:text-white">
          Access Code Permission Required
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Only the Platform Owner or an Administrator with the{' '}
          <span className="font-semibold">Learner Access Codes</span> scope may generate,
          view, or revoke single-use portal access codes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>Encrypted Cryptographic Onboarding</span>
          </div>
          <h2 className="text-xl font-bold text-[#172033] dark:text-white">
            Learner Portal Access Codes
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Issue single-use, time-limited <code className="font-mono text-xs break-all">ZHA-XXXX-XXXX-XXXX</code>{' '}
            codes for students or parents. Codes are stored hashed and server-encrypted; authorized administrators can reveal active unused codes anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBulkPanel((prev) => !prev)}
          className={`${showBulkPanel ? SECONDARY_BTN_CLASS : ACCENT_BTN_CLASS} w-full sm:w-auto shrink-0`}
        >
          <Layers className="w-4 h-4" />
          {showBulkPanel ? 'Close Bulk Generator' : 'Bulk Generate Codes'}
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* One-time Plaintext Reveal Banner */}
      {revealedCodes.length > 0 && (
        <div className={`${ELEVATED_CARD_CLASS} p-4 sm:p-5 border-2 border-[#6D28D9]/40 bg-[#F3E8FF]/45 dark:bg-[#171E35] space-y-4`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[#172033] dark:text-white">
                  Newly Generated Access Codes ({revealedCodes.length})
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Copy or export these codes now. Active unused codes can also be revealed again from the registry below.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    'all-revealed',
                    revealedCodes
                      .map((c) => `${c.studentName}: ${c.code} (${c.allowedRole}, expires ${c.expiresAtIso.slice(0, 10)})`)
                      .join('\n')
                  )
                }
                className={`${SECONDARY_BTN_CLASS} w-full min-[420px]:w-auto`}
              >
                {copiedKey === 'all-revealed' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    Copied All
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy All
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadRevealedCsv}
                className={`${PRIMARY_BTN_CLASS} w-full min-[420px]:w-auto`}
              >
                <Download className="w-4 h-4" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => setRevealedCodes([])}
                className={`${SECONDARY_BTN_CLASS} w-full min-[420px]:w-auto`}
                aria-label="Hide revealed plaintext codes"
              >
                <EyeOff className="w-4 h-4" />
                Clear Reveal
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {revealedCodes.map((rc) => (
              <div
                key={rc.codeHash}
                className="p-3.5 rounded-xl bg-white dark:bg-[#0F1526] border border-[#6D28D9]/20 flex flex-col min-[380px]:flex-row min-[380px]:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {rc.studentName} ·{' '}
                    <span className="capitalize">
                      {rc.allowedRole === 'any' ? 'Student or Parent' : `${rc.allowedRole} only`}
                    </span>
                  </p>
                  <code className="block text-base font-mono font-bold text-[#6D28D9] dark:text-[#C4B5FD] tracking-wider mt-0.5 select-all break-all">
                    {rc.code}
                  </code>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Expires {formatIsoDisplay(rc.expiresAtIso)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(rc.codeHash, rc.code)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[36px] text-xs font-semibold rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE] hover:bg-[#6D28D9] hover:text-white transition-colors shrink-0"
                >
                  {copiedKey === rc.codeHash ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-5 gap-3">
        {[
          { label: 'Unused Active', value: stats.unused, tone: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Used / Claimed', value: stats.used, tone: 'text-indigo-600 dark:text-indigo-400' },
          { label: 'Expiring ≤ 7d', value: stats.expiringSoon, tone: 'text-[#F97316]' },
          { label: 'Expired', value: stats.expired, tone: 'text-amber-700 dark:text-amber-400' },
          { label: 'Revoked', value: stats.revoked, tone: 'text-rose-600 dark:text-rose-400' },
        ].map((item, idx, arr) => (
          <div
            key={item.label}
            className={`${CARD_CLASS} p-3.5 sm:p-4 ${
              idx === arr.length - 1 ? 'col-span-2 min-[480px]:col-span-1' : ''
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {item.label}
            </p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${item.tone}`}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Bulk Generation Panel */}
      {showBulkPanel && (
        <form onSubmit={handleBulkGenerate} className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-[#172033] dark:text-white">
                Bulk Generate Learner Access Codes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select up to 100 students to generate unique single-use access codes in one batch.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
              {bulkStudentIds.length} selected
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Allowed Portal Role
              </label>
              <select
                value={bulkRole}
                onChange={(e) => setBulkRole(e.target.value as 'any' | 'student' | 'parent')}
                className={INPUT_CLASS}
              >
                <option value="any">Student or Parent</option>
                <option value="student">Student Only</option>
                <option value="parent">Parent / Guardian Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Expiration Window
              </label>
              <select
                value={bulkExpiryPreset}
                onChange={(e) => setBulkExpiryPreset(e.target.value as ExpiryPreset)}
                className={INPUT_CLASS}
              >
                <option value="7">7 Days</option>
                <option value="14">14 Days</option>
                <option value="30">30 Days (Recommended)</option>
                <option value="90">90 Days (1 Term)</option>
                <option value="custom">Custom Days...</option>
              </select>
            </div>
            {bulkExpiryPreset === 'custom' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Custom Expiry (Days, 1–365)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={bulkCustomDays}
                  onChange={(e) => setBulkCustomDays(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Batch Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={bulkNotes}
                  onChange={(e) => setBulkNotes(e.target.value)}
                  placeholder="e.g., Term 2 onboarding"
                  className={INPUT_CLASS}
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative w-full sm:flex-1 sm:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bulkSearch}
                  onChange={(e) => setBulkSearch(e.target.value)}
                  placeholder="Filter students..."
                  className={`${FILTER_INPUT_CLASS} pl-9`}
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setBulkStudentIds(bulkFilteredStudents.slice(0, 100).map((s) => s.id))
                  }
                  className="inline-flex items-center min-h-[36px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                >
                  Select Visible ({Math.min(100, bulkFilteredStudents.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setBulkStudentIds([])}
                  className="inline-flex items-center min-h-[36px] text-xs font-semibold text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-3 rounded-xl bg-[#F8F7FC] dark:bg-[#0F1526] border border-slate-200 dark:border-white/10">
              {bulkFilteredStudents.map((s) => {
                const checked = bulkStudentIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex items-center gap-2.5 px-2.5 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-white font-semibold'
                        : 'hover:bg-white dark:hover:bg-white/5 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setBulkStudentIds((prev) =>
                          e.target.checked
                            ? [...prev.filter((id) => id !== s.id), s.id].slice(0, 100)
                            : prev.filter((id) => id !== s.id)
                        )
                      }
                      className="rounded border-slate-300 text-[#6D28D9]"
                    />
                    <span className="truncate">{s.fullName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBulkPanel(false)}
              className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={bulkGenerating || bulkStudentIds.length === 0}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <Layers className="w-4 h-4" />
              {bulkGenerating
                ? 'Generating Batch...'
                : `Generate ${bulkStudentIds.length} Access Code(s)`}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Generator + Registry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleGenerateSingle}
          className={`lg:col-span-4 ${CARD_CLASS} p-4 sm:p-6 space-y-4 self-start`}
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#172033] dark:text-white">
                Generate Single Access Code
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Single-use token bound to one student profile.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Target Student *
            </label>
            <select
              value={effectiveSelectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
              disabled={sortedStudents.length === 0}
              className={INPUT_CLASS}
            >
              {sortedStudents.length === 0 ? (
                <option value="">No students available</option>
              ) : (
                sortedStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} {s.grade ? `(${s.grade})` : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Authorized Account Type
            </label>
            <select
              value={allowedRole}
              onChange={(e) => setAllowedRole(e.target.value as 'any' | 'student' | 'parent')}
              className={INPUT_CLASS}
            >
              <option value="any">Student or Parent / Guardian</option>
              <option value="student">Student Account Only</option>
              <option value="parent">Parent / Guardian Account Only</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={expiryPreset === 'custom' ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Code Expiration
              </label>
              <select
                value={expiryPreset}
                onChange={(e) => setExpiryPreset(e.target.value as ExpiryPreset)}
                className={INPUT_CLASS}
              >
                <option value="7">Expires in 7 days</option>
                <option value="14">Expires in 14 days</option>
                <option value="30">Expires in 30 days</option>
                <option value="90">Expires in 90 days</option>
                <option value="custom">Custom days...</option>
              </select>
            </div>
            {expiryPreset === 'custom' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Days (1–365)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Internal Note (optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Issued for parent portal onboarding"
              className={INPUT_CLASS}
            />
          </div>

          <button
            type="submit"
            disabled={generating || sortedStudents.length === 0}
            className={`w-full ${PRIMARY_BTN_CLASS}`}
          >
            <KeyRound className="w-4 h-4" />
            {generating ? 'Generating Secure Code...' : 'Generate Access Code'}
          </button>
        </form>

        {/* Registry Table */}
        <div className={`lg:col-span-8 ${CARD_CLASS} overflow-hidden`}>
          <div className="p-4 sm:px-5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172033] dark:text-white">
                Issued Access Codes ({filteredCodes.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Full lifecycle attribution (unused, used, expired, revoked).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative w-full sm:w-52">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Student, suffix, issuer..."
                  className={`${FILTER_INPUT_CLASS} pl-9`}
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter access codes by status"
                className={`${FILTER_INPUT_CLASS} sm:w-auto`}
              >
                <option value="all">All Statuses</option>
                <option value="unused">Unused (Active)</option>
                <option value="expiring_soon">Expiring Soon (≤ 7d)</option>
                <option value="used">Used / Claimed</option>
                <option value="expired">Expired</option>
                <option value="revoked">Revoked</option>
              </select>
            </div>
          </div>

          {filteredCodes.length === 0 ? (
            <div className="p-6 sm:p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No learner access codes match the current filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCodes.map((code) => {
                const effectiveStatus = getEffectiveAccessCodeStatus(code, nowMs);
                const soon = isExpiringSoon(code, nowMs);
                const isBusy = busyHash === code.id;
                const isRevealing = revealingHash === code.id;
                const revealedPlaintext =
                  effectiveStatus === 'unused' ? revealedRowCodes[code.id] : undefined;

                return (
                  <div key={code.id} className="p-4 sm:px-5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="text-sm font-mono font-bold text-[#172033] dark:text-white tracking-wide break-all">
                            {revealedPlaintext || code.maskedCode}
                          </code>
                          {revealedPlaintext && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void copyText(`row-${code.id}`, revealedPlaintext)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] sm:min-h-[26px] text-xs sm:text-[11px] font-semibold rounded-md bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE] hover:bg-[#6D28D9] hover:text-white transition-colors"
                              >
                                {copiedKey === `row-${code.id}` ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleHideRowCode(code.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] sm:min-h-[26px] text-xs sm:text-[11px] font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                              >
                                <EyeOff className="w-3 h-3" />
                                Hide
                              </button>
                            </div>
                          )}
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${getStatusBadgeClass(
                              effectiveStatus
                            )}`}
                          >
                            {effectiveStatus}
                          </span>
                          {soon && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-[#FFF7ED] text-[#C2410C] border border-[#F97316]/30 dark:bg-[#F97316]/20 dark:text-[#FDBA74]">
                              <Clock className="w-3 h-3" />
                              Expiring soon
                            </span>
                          )}
                          <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                            {code.allowedRole === 'any'
                              ? 'Student / Parent'
                              : `${code.allowedRole} only`}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          {onOpenStudent ? (
                            <button
                              type="button"
                              onClick={() => onOpenStudent(code.studentId)}
                              className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                            >
                              {code.studentName}
                            </button>
                          ) : (
                            <span className="font-semibold text-[#172033] dark:text-white">
                              {code.studentName}
                            </span>
                          )}
                          <span className="break-all">
                            Issued by <span className="font-medium">{code.generatedByEmail}</span>
                          </span>
                          <span>Created {formatIsoDisplay(code.generatedAtIso)}</span>
                          <span>Expires {formatIsoDisplay(code.expiresAtIso)}</span>
                        </div>

                        {code.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Note: {code.notes}
                          </p>
                        )}
                        {effectiveStatus === 'used' && (
                          <p className="text-xs text-indigo-700 dark:text-indigo-300 break-all">
                            Claimed by <span className="font-semibold">{code.usedByEmail || code.usedByUid}</span> on{' '}
                            {formatIsoDisplay(code.usedAtIso)}
                          </p>
                        )}
                        {effectiveStatus === 'revoked' && (
                          <p className="text-xs text-rose-700 dark:text-rose-300 break-all">
                            Revoked by <span className="font-semibold">{code.revokedByEmail || code.revokedByUid}</span> on{' '}
                            {formatIsoDisplay(code.revokedAtIso)}
                            {code.revokeReason ? ` · ${code.revokeReason}` : ''}
                          </p>
                        )}
                      </div>

                      {effectiveStatus === 'unused' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!revealedPlaintext && (
                            <button
                              type="button"
                              disabled={isBusy || isRevealing}
                              onClick={() => void handleRevealCode(code)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[34px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 rounded-lg transition-colors disabled:opacity-60"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {isRevealing ? 'Revealing...' : 'Reveal Code'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReplaceCode(code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[34px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] dark:hover:bg-[#6D28D9]/30 rounded-lg transition-colors disabled:opacity-60"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Replace
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRevokeTarget(code);
                              setRevokeReason('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[34px] text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 rounded-lg transition-colors disabled:opacity-60"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Revoke
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Revoke Confirmation Modal */}
      {revokeTarget && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmRevoke}
            className={`${MODAL_PANEL_CLASS} max-w-md p-4 sm:p-6 space-y-4`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
                <Ban className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Revoke Learner Access Code
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                  Code <code className="font-mono font-bold break-all">{revokeTarget.maskedCode}</code> for{' '}
                  <strong>{revokeTarget.studentName}</strong> will immediately become unusable.
                </p>
              </div>
            </div>

            <div className={`${SUBTLE_SURFACE_CLASS} p-3 text-xs text-slate-600 dark:text-slate-300`}>
              Revoking an unused code does not remove already-linked parents or students from the student record.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Reason (optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="e.g., Issued to wrong email or replaced"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyHash === revokeTarget.id}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors disabled:opacity-60"
              >
                <Ban className="w-4 h-4" />
                {busyHash === revokeTarget.id ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
