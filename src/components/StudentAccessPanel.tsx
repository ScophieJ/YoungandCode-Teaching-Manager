import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  LearnerLinkRequestStatus,
  PlatformRole,
  type LearnerLinkRequest,
  type PlatformUser,
  type Student,
  type StudentInvite,
} from '../types/teaching';
import {
  createStudentInvite,
  deleteStudentInvite,
  recordAuditLog,
  reviewLearnerLinkRequest,
  syncStudentAccessAcrossCollections,
  toggleStudentInviteActive,
} from '../lib/platformService';
import { CARD_CLASS, INPUT_CLASS } from '../lib/uiTokens';

interface StudentAccessPanelProps {
  staffUser: PlatformUser;
  student: Student;
  studentInvites: StudentInvite[];
  linkRequests: LearnerLinkRequest[];
}

export function StudentAccessPanel({
  staffUser,
  student,
  studentInvites,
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
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  useEffect(() => {
    setStudentEmail(student.studentEmail ?? '');
    setGuardianEmailsRaw((student.guardianEmails ?? []).join(', '));
    setEmailMsg(null);
    setEmailErr(null);
    setActionErr(null);
  }, [student]);

  const invitesForStudent = studentInvites.filter((inv) => inv.studentId === student.id);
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
        new Set(
          [cleanStudentEmail, ...cleanGuardianEmails].filter((s) => s.includes('@'))
        )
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

  const handleGenerateInvite = async () => {
    setActionErr(null);
    setCreatingInvite(true);
    try {
      const code = await createStudentInvite(staffUser.uid, student, allowedRole);
      await recordAuditLog({
        actorUid: staffUser.uid,
        actorEmail: staffUser.email,
        actorRole: staffUser.role,
        action: 'student_invite_created',
        targetType: 'studentInvite',
        targetId: code,
        summary: `Generated access code ${code} (${allowedRole}) for ${student.fullName}.`,
      });
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'Unable to generate access code.'
      );
    } finally {
      setCreatingInvite(false);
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

  const canManage =
    staffUser.role === PlatformRole.OWNER || staffUser.permissions.canManageStudents;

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
          className={`lg:col-span-6 ${CARD_CLASS} p-6 space-y-4`}
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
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
                className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 rounded-xl disabled:opacity-60 transition-all"
              >
                {savingEmails ? 'Saving...' : 'Save Authorized Emails'}
              </button>
            </div>
          )}
        </form>

        {/* Student Invite Access Codes */}
        <div className={`lg:col-span-6 ${CARD_CLASS} p-6 space-y-4`}>
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Learner Portal Access Codes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Share an active code with a student or parent to link their portal account.
              </p>
            </div>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={allowedRole}
                onChange={(e) =>
                  setAllowedRole(e.target.value as 'any' | 'student' | 'parent')
                }
                aria-label="Invite allowed role"
                className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0E1629] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500"
              >
                <option value="any">Student or Parent</option>
                <option value="student">Student Only</option>
                <option value="parent">Parent Only</option>
              </select>
              <button
                type="button"
                onClick={() => void handleGenerateInvite()}
                disabled={creatingInvite}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl disabled:opacity-60 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingInvite ? 'Generating...' : 'Generate Access Code'}
              </button>
            </div>
          )}

          {invitesForStudent.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No access codes generated for {student.fullName} yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {invitesForStudent.map((inv) => (
                <div
                  key={inv.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <code className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                        {inv.id}
                      </code>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                          inv.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {inv.active ? 'Active' : 'Paused'}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                        {inv.allowedRole === 'any' ? 'Student/Parent' : `${inv.allowedRole} only`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    >
                      {copiedCode === inv.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleStudentInviteActive(inv.id, !inv.active)
                          }
                          className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-lg transition-colors"
                        >
                          {inv.active ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteStudentInvite(inv.id)}
                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                          aria-label={`Delete invite ${inv.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Currently Linked Learner Accounts + Pending Link Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`lg:col-span-6 ${CARD_CLASS} p-6 space-y-4`}>
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Linked Learner &amp; Parent Accounts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Authorized Firebase user IDs able to view {student.fullName}&apos;s portal data.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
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
                  <code className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                    {uid}
                  </code>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeUid(uid)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg transition-colors shrink-0"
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

        <div className={`lg:col-span-6 ${CARD_CLASS} p-6 space-y-4`}>
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Pending Link Requests
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Approve a learner/parent request to grant access to {student.fullName}.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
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
                <div key={req.id} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {req.requesterName}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({req.requesterRole})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {req.requesterEmail} · Requested:{' '}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {req.requestedStudentName}
                        </span>
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleReviewRequest(req, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 rounded-lg disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Link to {student.fullName.split(' ')[0]}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleReviewRequest(req, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg disabled:opacity-60"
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
