import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, KeyRound, Save, User as UserIcon, Users } from 'lucide-react';
import {
  PlatformRole,
  type LearnerLinkRequest,
  type PlatformUser,
  type Student,
} from '../../types/teaching';
import {
  claimStudentInviteCode,
  submitLearnerLinkRequest,
  updateOwnPlatformProfile,
} from '../../lib/platformService';
import {
  CARD_CLASS,
  getStudentAvatarGradient,
  getStudentInitials,
  getSubjectBadgeClass,
  INPUT_CLASS,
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

  useEffect(() => {
    setDisplayName(platformUser.displayName);
    setPhone(platformUser.phone ?? '');
    setGradeOrTitle(platformUser.gradeOrTitle ?? '');
    setBio(platformUser.bio ?? '');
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
      const role =
        platformUser.role === PlatformRole.PARENT
          ? PlatformRole.PARENT
          : PlatformRole.STUDENT;
      const res = await claimStudentInviteCode(firebaseUser, inviteCode, role);
      setInviteCode('');
      setLinkMsg(`Linked to ${res.studentName}.`);
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : 'Unable to claim invite code.');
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Profile &amp; Account Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Manage your profile details, notification preferences, and linked student accounts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account Settings Form */}
        <form onSubmit={handleSaveProfile} className={`lg:col-span-7 ${CARD_CLASS} p-6 space-y-4`}>
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <UserIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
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
              Learning Interests / Notes
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Notification Preferences
            </p>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={homeworkAlerts}
                onChange={(e) => setHomeworkAlerts(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              Homework reminders and feedback alerts
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={reportAlerts}
                onChange={(e) => setReportAlerts(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              Approved class &amp; monthly report notifications
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={announcementAlerts}
                onChange={(e) => setAnnouncementAlerts(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              Instructor announcements &amp; schedule changes
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 rounded-xl disabled:opacity-60 transition-all"
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>

        {/* Linked Students & Link Management */}
        <div className="lg:col-span-5 space-y-6">
          <div className={`${CARD_CLASS} p-6 space-y-4`}>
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
          </div>

          <div className={`${CARD_CLASS} p-6 space-y-4`}>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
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
                Claim Student Invite Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="YC-STUDENT-1234"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
                <button
                  type="submit"
                  disabled={linking}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg shrink-0"
                >
                  Claim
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
              <div className="flex gap-2">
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
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg shrink-0"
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
                    <span className="capitalize font-semibold text-sky-700 dark:text-sky-300">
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
