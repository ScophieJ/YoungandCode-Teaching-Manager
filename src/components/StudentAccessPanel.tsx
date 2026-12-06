import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  getEffectiveAccessCodeStatus,
  LearnerLinkRequestStatus,
  PlatformRole,
  type EffectiveAccessCodeStatus,
  type LearnerAccessCode,
  type LearnerLinkRequest,
  type PlatformUser,
  type Student,
  type StudentInvite,
} from '../types/teaching';
import {
  generateLearnerAccessCodeApi,
  isBootstrapOwnerEmail,
  recordAuditLog,
  retrieveLearnerAccessCodeApi,
  reviewLearnerLinkRequest,
  revokeLearnerAccessCodeApi,
  syncStudentAccessAcrossCollections,
  type GeneratedAccessCodeResponse,
} from '../lib/platformService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  INPUT_CLASS,
  PRIMARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../lib/uiTokens';

interface StudentAccessPanelProps {
  firebaseUser?: User;
  staffUser: PlatformUser;
  student: Student;
  accessCodes?: LearnerAccessCode[];
  studentInvites?: StudentInvite[];
  linkRequests: LearnerLinkRequest[];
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

export function StudentAccessPanel({
  firebaseUser,
  staffUser,
  student,
  accessCodes = [],
  linkRequests,
}: StudentAccessPanelProps) {
  const [studentEmail, setStudentEmail] = useState(student.studentEmail ?? '');
  const [guardianEmailsRaw, setGuardianEmailsRaw] = useState(
    (student.guardianEmails ?? []).join(', ')
  );
  const [savingEmails, setSavingEmails] = useState(false);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [emailErr, setEmailErr] = useState<string | null>(null);

  const [allowedRole, setAllowedRole] = useState<'any' | 'student' | 'parent'>('any');
  const [expiresInDays, setExpiresInDays] = useState<number>(30);
  const [creatingCode, setCreatingCode] = useState(false);
  const [busyCodeHash, setBusyCodeHash] = useState<string | null>(null);
  const [revealingCodeHash, setRevealingCodeHash] = useState<string | null>(null);
  const [revealedByHash, setRevealedByHash] = useState<Record<string, string>>({});
  const [revealedCode, setRevealedCode] = useState<GeneratedAccessCodeResponse | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  useEffect(() => {
    setStudentEmail(student.studentEmail ?? '');
    setGuardianEmailsRaw((student.guardianEmails ?? []).join(', '));
    setEmailMsg(null);
    setEmailErr(null);
    setActionErr(null);
    setRevealedCode(null);
    setRevealedByHash({});
  }, [student]);

  const isOwner =
    staffUser.role === PlatformRole.OWNER || isBootstrapOwnerEmail(staffUser.email);
  const canManageAccessCodes =
    isOwner ||
    (staffUser.role === PlatformRole.ADMIN &&
      Boolean(staffUser.adminScopes?.canManageAccessCodes));
  const canManage =
    isOwner ||
    (staffUser.role === PlatformRole.ADMIN &&
      Boolean(staffUser.adminScopes?.canManageStudents)) ||
    (staffUser.role === PlatformRole.TEACHER && staffUser.permissions.canManageStudents);

  const codesForStudent = accessCodes.filter((c) => c.studentId === student.id);
  const pendingRequests = linkRequests.filter(
    (req) => req.status === LearnerLinkRequestStatus.PENDING
  );
  const linkedUids = student.learnerAccessUids ?? [];

  const handleSaveAuthorizedEmails = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailMsg(null);
    setEmailErr(null);
    setSavingEmails(true);
    try {
      const cleanStudentEmail = studentEmail.trim().toLowerCase();
      const cleanGuardianEmails = guardianEmailsRaw
        .split(/[\n,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.includes('@'));

      const combinedAuthorized = Array.from(
        new Set([cleanStudentEmail, ...cleanGuardianEmails].filter((s) => s.includes('@')))
      );

      await syncStudentAccessAcrossCollections(student.id, {
        studentEmail: cleanStudentEmail,
        guardianEmails: cleanGuardianEmails,
        authorizedEmails: combinedAuthorized,
      });

      await recordAuditLog({
        actorUid: staffUser.uid,
        actorEmail: staffUser.email,
        actorRole: staffUser.role,
        action: 'student_authorized_emails_updated',
        targetType: 'student',
        targetId: student.id,
        summary: `Updated authorized learner/parent emails for ${student.fullName} (${combinedAuthorized.length} addresses).`,
      });

      setEmailMsg(
        'Authorized emails saved. Matching student or parent Google accounts will link automatically on sign-in.'
      );
    } catch (err) {
      setEmailErr(
        err instanceof Error ? err.message : 'Unable to save authorized emails.'
      );
    } finally {
      setSavingEmails(false);
    }
  };

  const handleGenerateCode = async () => {
    if (!canManageAccessCodes || !firebaseUser) return;
    setActionErr(null);
    setCreatingCode(true);
    try {
      const generated = await generateLearnerAccessCodeApi(firebaseUser, {
        studentId: student.id,
        allowedRole,
        expiresInDays,
      });
      setRevealedCode(generated);
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to generate learner access code.'
      );
    } finally {
      setCreatingCode(false);
    }
  };

  const handleHideRowCode = (codeHash: string) => {
    setRevealedByHash((prev) => {
      const next = { ...prev };
      delete next[codeHash];
      return next;
    });
  };

  const handleRevealRowCode = async (code: LearnerAccessCode) => {
    if (!canManageAccessCodes || !firebaseUser) return;
    setActionErr(null);
    setRevealingCodeHash(code.id);
    try {
      const res = await retrieveLearnerAccessCodeApi(firebaseUser, code.id);
      setRevealedByHash((prev) => ({ ...prev, [code.id]: res.code }));
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to retrieve active access code.'
      );
    } finally {
      setRevealingCodeHash(null);
    }
  };

  const handleReplaceCode = async (code: LearnerAccessCode) => {
    if (!canManageAccessCodes || !firebaseUser) return;
    setActionErr(null);
    setBusyCodeHash(code.id);
    try {
      const generated = await generateLearnerAccessCodeApi(firebaseUser, {
        studentId: student.id,
        allowedRole: code.allowedRole,
        expiresInDays,
        replaceCodeHash: code.id,
      });
      handleHideRowCode(code.id);
      setRevealedCode(generated);
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to replace access code.'
      );
    } finally {
      setBusyCodeHash(null);
    }
  };

  const handleRevokeCode = async (codeHash: string) => {
    if (!canManageAccessCodes || !firebaseUser) return;
    setActionErr(null);
    setBusyCodeHash(codeHash);
    try {
      await revokeLearnerAccessCodeApi(firebaseUser, codeHash, 'Revoked from student profile');
      handleHideRowCode(codeHash);
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to revoke access code.'
      );
    } finally {
      setBusyCodeHash(null);
    }
  };

  const handleCopyCode = async (code: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Ignore iframe clipboard restrictions
    }
  };

  const handleRevokeUid = async (uidToRemove: string) => {
    setActionErr(null);
    try {
      const nextUids = linkedUids.filter((u) => u !== uidToRemove);
      await syncStudentAccessAcrossCollections(student.id, {
        learnerAccessUids: nextUids,
      });
      await recordAuditLog({
        actorUid: staffUser.uid,
        actorEmail: staffUser.email,
        actorRole: staffUser.role,
        action: 'learner_access_revoked',
        targetType: 'student',
        targetId: student.id,
        summary: `Revoked learner UID ${uidToRemove} from ${student.fullName}.`,
      });
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to revoke learner access.'
      );
    }
  };

  const handleReviewRequest = async (
    req: LearnerLinkRequest,
    action: 'approved' | 'rejected'
  ) => {
    setActionErr(null);
    setReviewingId(req.id);
    try {
      await reviewLearnerLinkRequest({
        staffUser,
        request: req,
        action,
        student: action === 'approved' ? student : undefined,
      });
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to process link request.'
      );
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {actionErr && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
        >
          {actionErr}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Authorized Emails */}
        <form
          onSubmit={handleSaveAuthorizedEmails}
          className={`lg:col-span-6 ${CARD_CLASS} p-4 sm:p-6 space-y-4`}
        >
          <div className="flex items-start sm:items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Pre-Authorized Student &amp; Parent Emails
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Accounts signing into the Learner Portal with these Google emails link automatically.
              </p>
            </div>
          </div>

          {emailErr && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              {emailErr}
            </div>
          )}
          {emailMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{emailMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Student Google Email (optional)
            </label>
            <input
              type="email"
              value={studentEmail}
              onChange={(e) => setStudentEmail(e.target.value)}
              placeholder="student@example.com"
              disabled={!canManage}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Parent / Guardian Emails (comma-separated)
            </label>
            <textarea
              rows={2}
              value={guardianEmailsRaw}
              onChange={(e) => setGuardianEmailsRaw(e.target.value)}
              placeholder="parent1@example.com, parent2@example.com"
              disabled={!canManage}
              className={INPUT_CLASS}
            />
          </div>

          {canManage && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingEmails}
                className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
              >
                {savingEmails ? 'Saving...' : 'Save Authorized Emails'}
              </button>
            </div>
          )}
        </form>

        {/* Learner Access Codes (Owner / Scoped Admin only) */}
        <div className={`lg:col-span-6 ${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex items-start sm:items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Learner Portal Access Codes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Single-use cryptographic onboarding codes managed by Admin/Owner.
              </p>
            </div>
          </div>

          {!canManageAccessCodes ? (
            <div className={`${SUBTLE_SURFACE_CLASS} p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300`}>
              <Lock className="w-4 h-4 text-[#6D28D9] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[#172033] dark:text-white">
                  Restricted to Platform Administrators &amp; Owner
                </p>
                <p>
                  Generating or revoking single-use <code className="font-mono">ZHA-XXXX-XXXX-XXXX</code>{' '}
                  learner portal access codes requires Admin Access Code privileges. You can link families via pre-authorized emails or approve pending link requests below ({linkedUids.length} account(s) currently linked).
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5">
                <select
                  value={allowedRole}
                  onChange={(e) =>
                    setAllowedRole(e.target.value as 'any' | 'student' | 'parent')
                  }
                  aria-label="Access code allowed role"
                  className={`${INPUT_CLASS} sm:w-auto sm:min-h-[38px] sm:py-2 sm:text-xs font-medium`}
                >
                  <option value="any">Student or Parent</option>
                  <option value="student">Student Only</option>
                  <option value="parent">Parent Only</option>
                </select>
                <select
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  aria-label="Access code expiry"
                  className={`${INPUT_CLASS} sm:w-auto sm:min-h-[38px] sm:py-2 sm:text-xs font-medium`}
                >
                  <option value={7}>7 days</option>
                  <option value={14}>14 days</option>
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleGenerateCode()}
                  disabled={creatingCode || !firebaseUser}
                  className={`${ACCENT_BTN_CLASS} min-[420px]:col-span-2 sm:col-span-1 w-full sm:w-auto`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {creatingCode ? 'Generating...' : 'Generate Access Code'}
                </button>
              </div>

              {revealedCode && (
                <div className="p-3.5 rounded-xl bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 border border-[#6D28D9]/30 space-y-2">
                  <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                      Generated Access Code (Reveal Anytime While Unused)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(revealedCode.code)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-semibold text-white bg-[#6D28D9] rounded-lg shrink-0"
                    >
                      {copiedCode === revealedCode.code ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Code
                        </>
                      )}
                    </button>
                  </div>
                  <code className="block text-base font-mono font-bold text-[#172033] dark:text-white tracking-wider select-all break-all">
                    {revealedCode.code}
                  </code>
                </div>
              )}

              {codesForStudent.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No access codes generated for {student.fullName} yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                  {codesForStudent.map((code) => {
                    const effectiveStatus = getEffectiveAccessCodeStatus(code);
                    const isBusy = busyCodeHash === code.id;
                    const isRevealing = revealingCodeHash === code.id;
                    const revealedPlaintext =
                      effectiveStatus === 'unused' ? revealedByHash[code.id] : undefined;
                    return (
                      <div
                        key={code.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="text-sm font-mono font-bold text-slate-900 dark:text-white select-all break-all">
                              {revealedPlaintext || code.maskedCode}
                            </code>
                            {revealedPlaintext && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyCode(revealedPlaintext)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] sm:min-h-[26px] text-xs sm:text-[11px] font-semibold text-white bg-[#6D28D9] rounded-md"
                                >
                                  {copiedCode === revealedPlaintext ? (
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
                                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] sm:min-h-[26px] text-xs sm:text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-md"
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
                            <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                              {code.allowedRole === 'any'
                                ? 'Student/Parent'
                                : `${code.allowedRole} only`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 break-all">
                            Expires {new Date(code.expiresAtIso).toLocaleDateString()}
                            {code.usedByEmail ? ` · Claimed by ${code.usedByEmail}` : ''}
                          </p>
                        </div>

                        {effectiveStatus === 'unused' && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {!revealedPlaintext && (
                              <button
                                type="button"
                                disabled={isBusy || isRevealing || !firebaseUser}
                                onClick={() => void handleRevealRowCode(code)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-60"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {isRevealing ? 'Revealing...' : 'Reveal'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReplaceCode(code)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] rounded-lg transition-colors disabled:opacity-60"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Replace
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRevokeCode(code.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 rounded-lg transition-colors disabled:opacity-60"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Revoke
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Currently Linked Learner Accounts + Pending Link Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`lg:col-span-6 ${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex items-start sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Linked Learner &amp; Parent Accounts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Authorized Firebase user IDs able to view {student.fullName}&apos;s portal data.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {linkedUids.length} linked
            </span>
          </div>

          {linkedUids.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No learner or parent accounts have linked to {student.fullName} yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedUids.map((uid) => (
                <div
                  key={uid}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <code className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate min-w-0">
                    {uid}
                  </code>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeUid(uid)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg transition-colors shrink-0"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`lg:col-span-6 ${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex items-start sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Pending Link Requests
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Approve a learner/parent request to grant access to {student.fullName}.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {pendingRequests.length} pending
            </span>
          </div>

          {pendingRequests.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No pending link requests right now.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingRequests.map((req) => (
                <div key={req.id} className="py-3 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {req.requesterName}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({req.requesterRole})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 break-all mt-0.5">
                        {req.requesterEmail} · Requested:{' '}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {req.requestedStudentName}
                        </span>
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleReviewRequest(req, 'approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 rounded-lg disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Link to {student.fullName.split(' ')[0]}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleReviewRequest(req, 'rejected')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[30px] text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
