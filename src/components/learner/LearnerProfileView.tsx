import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, CheckCircle2, Copy, KeyRound, Save, User as UserIcon, Users } from 'lucide-react';
import {
  PlatformRole,
  type LearnerLinkRequest,
  type PlatformUser,
  type Student,
} from '../../types/teaching';
import { COMMON_TIMEZONES, getDetectedTimeZone } from '../../lib/greeting';
import {
  claimLearnerAccessCodeApi,
  parentIssueStudentAccessCodeApi,
  submitLearnerLinkRequest,
  updateOwnPlatformProfile,
  validateLearnerAccessCodeApi,
} from '../../lib/platformService';
import {
  CARD_CLASS,
  getStudentAvatarGradient,
  getStudentInitials,
  getSubjectBadgeClass,
  INPUT_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
} from '../../lib/uiTokens';

interface LearnerProfileViewProps {
  firebaseUser: User;
  platformUser: PlatformUser;
  linkedStudents: Student[];
  linkRequests: LearnerLinkRequest[];
}

export function LearnerProfileView({
  firebaseUser,
  platformUser,
  linkedStudents,
  linkRequests,
}: LearnerProfileViewProps) {
  const [displayName, setDisplayName] = useState(platformUser.displayName);
  const [phone, setPhone] = useState(platformUser.phone ?? '');
  const [gradeOrTitle, setGradeOrTitle] = useState(platformUser.gradeOrTitle ?? '');
  const [bio, setBio] = useState(platformUser.bio ?? '');
  const [timezone, setTimezone] = useState(platformUser.timezone ?? '');
  const [homeworkAlerts, setHomeworkAlerts] = useState(
    platformUser.notificationPrefs?.homeworkAlerts ?? true
  );
  const [reportAlerts, setReportAlerts] = useState(
    platformUser.notificationPrefs?.reportAlerts ?? true
  );
  const [announcementAlerts, setAnnouncementAlerts] = useState(
    platformUser.notificationPrefs?.announcementAlerts ?? true
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [inviteCode, setInviteCode] = useState('');
  const [requestedStudentName, setRequestedStudentName] = useState('');
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const [selectedChildIdForCode, setSelectedChildIdForCode] = useState(
    linkedStudents[0]?.id ?? ''
  );
  const [issuingChildCode, setIssuingChildCode] = useState(false);
  const [issuedChildCode, setIssuedChildCode] = useState<{
    code: string;
    studentName: string;
    expiresAtIso: string;
  } | null>(null);
  const [childCodeErr, setChildCodeErr] = useState<string | null>(null);
  const [copiedChildCode, setCopiedChildCode] = useState(false);

  const detectedTz = getDetectedTimeZone();

  useEffect(() => {
    setDisplayName(platformUser.displayName);
    setPhone(platformUser.phone ?? '');
    setGradeOrTitle(platformUser.gradeOrTitle ?? '');
    setBio(platformUser.bio ?? '');
    setTimezone(platformUser.timezone ?? '');
    setHomeworkAlerts(platformUser.notificationPrefs?.homeworkAlerts ?? true);
    setReportAlerts(platformUser.notificationPrefs?.reportAlerts ?? true);
    setAnnouncementAlerts(platformUser.notificationPrefs?.announcementAlerts ?? true);
  }, [platformUser]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      await updateOwnPlatformProfile(platformUser.uid, {
        displayName,
        phone,
        gradeOrTitle,
        bio,
        timezone,
        notificationPrefs: {
          homeworkAlerts,
          reportAlerts,
          announcementAlerts,
        },
      });
      setProfileMsg('Account settings saved.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleClaimCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkErr(null);
    setLinkMsg(null);
    setLinking(true);
    try {
      const check = await validateLearnerAccessCodeApi(firebaseUser, inviteCode);
      if (!check.canClaim) {
        throw new Error(check.message || 'This learner access code cannot be claimed.');
      }
      const res = await claimLearnerAccessCodeApi(firebaseUser, inviteCode);
      setInviteCode('');
      setLinkMsg(`Linked to ${res.studentName} using access code ${res.maskedCode}.`);
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : 'Unable to claim learner access code.');
    } finally {
      setLinking(false);
    }
  };

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkErr(null);
    setLinkMsg(null);
    setLinking(true);
    try {
      const role =
        platformUser.role === PlatformRole.PARENT
          ? PlatformRole.PARENT
          : PlatformRole.STUDENT;
      await submitLearnerLinkRequest(firebaseUser, role, requestedStudentName);
      setRequestedStudentName('');
      setLinkMsg('Link request sent to your instructor.');
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : 'Unable to send link request.');
    } finally {
      setLinking(false);
    }
  };

  const handleIssueChildCode = async () => {
    const targetId = selectedChildIdForCode || linkedStudents[0]?.id || '';
    if (!targetId) return;
    setChildCodeErr(null);
    setIssuingChildCode(true);
    try {
      const res = await parentIssueStudentAccessCodeApi(firebaseUser, {
        studentId: targetId,
        expiresInDays: 7,
      });
      setIssuedChildCode({
        code: res.code,
        studentName: res.studentName,
        expiresAtIso: res.expiresAtIso,
      });
      setCopiedChildCode(false);
    } catch (err) {
      setChildCodeErr(
        err instanceof Error ? err.message : 'Unable to generate student access code.'
      );
    } finally {
      setIssuingChildCode(false);
    }
  };

  const handleCopyChildCode = async () => {
    if (!issuedChildCode || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(issuedChildCode.code);
      setCopiedChildCode(true);
      setTimeout(() => setCopiedChildCode(false), 2000);
    } catch {
      // Clipboard may be restricted inside iframes
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Profile &amp; Account Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Manage your profile details, notification preferences, and linked student accounts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account Settings Form */}
        <form onSubmit={handleSaveProfile} className={`lg:col-span-7 ${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <UserIcon className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
            <h2 className="text-base font-bold text-[#172033] dark:text-white">
              Account Details
            </h2>
          </div>

          {profileErr && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              {profileErr}
            </div>
          )}
          {profileMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Signed-in Email
              </label>
              <input
                type="email"
                disabled
                value={platformUser.email}
                className={`${INPUT_CLASS} opacity-70`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Phone Number (optional)
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) ..."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {platformUser.role === PlatformRole.PARENT ? 'Relationship / Note' : 'Grade Level'}
              </label>
              <input
                type="text"
                value={gradeOrTitle}
                onChange={(e) => setGradeOrTitle(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Time Zone (Dashboard Greeting)
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Browser / Device Default ({detectedTz})</option>
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Learning Interests / Notes
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Notification Preferences
            </p>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 min-h-[38px] sm:min-h-0 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={homeworkAlerts}
                onChange={(e) => setHomeworkAlerts(e.target.checked)}
                className="w-4 h-4 shrink-0 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
              />
              <span>Homework reminders and feedback alerts</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 min-h-[38px] sm:min-h-0 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={reportAlerts}
                onChange={(e) => setReportAlerts(e.target.checked)}
                className="w-4 h-4 shrink-0 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
              />
              <span>Approved class &amp; monthly report notifications</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 min-h-[38px] sm:min-h-0 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={announcementAlerts}
                onChange={(e) => setAnnouncementAlerts(e.target.checked)}
                className="w-4 h-4 shrink-0 rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
              />
              <span>Instructor announcements &amp; schedule changes</span>
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>

        {/* Linked Students & Link Management */}
        <div className="lg:col-span-5 space-y-6">
          <div className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Linked Student Accounts
              </h2>
            </div>

            {linkedStudents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No student profiles linked yet. Use an instructor invite code below.
              </p>
            ) : (
              <div className="space-y-3">
                {linkedStudents.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 flex items-center gap-3"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getStudentAvatarGradient(
                        s.fullName
                      )} text-white text-xs font-bold flex items-center justify-center shrink-0`}
                    >
                      {getStudentInitials(s.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {s.fullName}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {s.subjects.map((subj) => (
                          <span
                            key={subj}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded border ${getSubjectBadgeClass(
                              subj
                            )}`}
                          >
                            {subj}
                          </span>
                        ))}
                        {s.grade && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {s.grade}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {platformUser.role === PlatformRole.PARENT && linkedStudents.length > 0 && (
              <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div>
                  <p className="text-xs font-bold text-[#172033] dark:text-white">
                    Invite Your Child to Student Portal
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Generate a single-use student access code so your child can log into their own Student account.
                  </p>
                </div>
                {childCodeErr && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
                    {childCodeErr}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedChildIdForCode || linkedStudents[0]?.id || ''}
                    onChange={(e) => setSelectedChildIdForCode(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {linkedStudents.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.fullName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={issuingChildCode}
                    onClick={() => void handleIssueChildCode()}
                    className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto shrink-0`}
                  >
                    <KeyRound className="w-4 h-4" />
                    {issuingChildCode ? 'Generating...' : 'Generate Code'}
                  </button>
                </div>

                {issuedChildCode && (
                  <div className="p-3.5 rounded-xl bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/15 border border-[#6D28D9]/25 dark:border-[#A78BFA]/30 space-y-2">
                    <p className="text-[11px] font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
                      One-time Student Access Code for {issuedChildCode.studentName}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#0F1526] border border-[#6D28D9]/20 dark:border-white/10 rounded-lg px-3 py-2">
                      <code className="flex-1 font-mono text-xs sm:text-sm font-bold text-[#172033] dark:text-white select-all break-all">
                        {issuedChildCode.code}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyChildCode()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] sm:min-h-[30px] text-xs font-semibold rounded-md bg-[#F3E8FF] dark:bg-[#6D28D9]/30 text-[#4C1D95] dark:text-[#DDD6FE] shrink-0"
                      >
                        {copiedChildCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedChildCode ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Copy this code now — for security, the plaintext code is shown once (expires{' '}
                      {new Date(issuedChildCode.expiresAtIso).toLocaleDateString()}).
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#F97316]" />
              <h2 className="text-base font-bold text-[#172033] dark:text-white">
                Link Another Student
              </h2>
            </div>

            {linkErr && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {linkErr}
              </div>
            )}
            {linkMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300">
                {linkMsg}
              </div>
            )}

            <form onSubmit={handleClaimCode} className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Claim Learner Access Code
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="ZHA-XXXX-XXXX-XXXX"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
                <button
                  type="submit"
                  disabled={linking}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
                >
                  {linking ? 'Claiming...' : 'Claim'}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleRequestLink}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
            >
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Or Request Teacher Approval
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={requestedStudentName}
                  onChange={(e) => setRequestedStudentName(e.target.value)}
                  placeholder="Student full name"
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  disabled={linking}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
                >
                  Request
                </button>
              </div>
            </form>

            {linkRequests.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Link Request History
                </p>
                {linkRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0"
                  >
                    <span className="text-slate-700 dark:text-slate-200">
                      {req.requestedStudentName}
                    </span>
                    <span className="capitalize font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
