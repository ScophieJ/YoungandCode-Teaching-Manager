import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Crown,
  Link2,
  Plus,
  Save,
  Settings,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ClassReportStatus,
  DEFAULT_TEACHER_PERMISSIONS,
  isHomeworkCompleted,
  LearnerLinkRequestStatus,
  MonthlyReportStatus,
  PlatformAccountStatus,
  PlatformRole,
  Subject,
  TeacherInviteStatus,
  type ActivityAuditLog,
  type ApprovedAiReport,
  type ClassReport,
  type Homework,
  type LearnerLinkRequest,
  type LessonPlan,
  type MonthlyReport,
  type PlatformSettings,
  type PlatformUser,
  type Student,
  type TeacherInvite,
  type TeacherPermissions,
} from '../types/teaching';
import {
  createTeacherInvite,
  isBootstrapOwnerEmail,
  reassignStudentTeachers,
  reviewLearnerLinkRequest,
  savePlatformSettings,
  updatePlatformUserAdmin,
  updateTeacherInvitePermissionsOrStatus,
} from '../lib/platformService';
import { CARD_CLASS, FILTER_INPUT_CLASS, INPUT_CLASS } from '../lib/uiTokens';

type OwnerTab =
  | 'overview'
  | 'teachers'
  | 'assignments'
  | 'requests'
  | 'settings'
  | 'audit';

interface OwnerAdminViewProps {
  owner: PlatformUser;
  platformSettings: PlatformSettings;
  users: PlatformUser[];
  teacherInvites: TeacherInvite[];
  allStudents: Student[];
  allLessonPlans: LessonPlan[];
  allClassReports: ClassReport[];
  allHomework: Homework[];
  allAiReports: ApprovedAiReport[];
  allMonthlyReports: MonthlyReport[];
  linkRequests: LearnerLinkRequest[];
  auditLogs: ActivityAuditLog[];
}

const PERMISSION_FIELDS: Array<{ key: keyof TeacherPermissions; label: string }> = [
  { key: 'canManageStudents', label: 'Students' },
  { key: 'canManageLessonPlans', label: 'Lesson Plans' },
  { key: 'canManageClassReports', label: 'Class Docs' },
  { key: 'canUseAiReports', label: 'AI Reports' },
  { key: 'canManageHomework', label: 'Homework' },
  { key: 'canManageMonthlyReports', label: 'Monthly Reports' },
  { key: 'canManageIntegrations', label: 'Integrations' },
];

export function OwnerAdminView({
  owner,
  platformSettings,
  users,
  teacherInvites,
  allStudents,
  allLessonPlans,
  allClassReports,
  allHomework,
  allAiReports,
  allMonthlyReports,
  linkRequests,
  auditLogs,
}: OwnerAdminViewProps) {
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Invite Teacher form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePerms, setInvitePerms] = useState<TeacherPermissions>({
    ...DEFAULT_TEACHER_PERMISSIONS,
  });
  const [inviting, setInviting] = useState(false);

  // User filter + permission editor state
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | PlatformRole>('all');
  const [editingUserUid, setEditingUserUid] = useState<string | null>(null);
  const [editUserPerms, setEditUserPerms] = useState<TeacherPermissions>({
    ...DEFAULT_TEACHER_PERMISSIONS,
  });
  const [savingUser, setSavingUser] = useState(false);

  // Student assignment state per student
  const [assignmentDrafts, setAssignmentDrafts] = useState<
    Record<string, { primaryTeacherId: string; assignedTeacherIds: string[] }>
  >({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);

  // Link request selected target student
  const [requestTargetMap, setRequestTargetMap] = useState<Record<string, string>>({});
  const [reviewingReqId, setReviewingReqId] = useState<string | null>(null);

  // Platform Settings state
  const [platformName, setPlatformName] = useState(platformSettings.platformName);
  const [tagline, setTagline] = useState(platformSettings.tagline);
  const [supportEmail, setSupportEmail] = useState(platformSettings.supportEmail);
  const [registrationMode, setRegistrationMode] = useState<
    'open_learner_signup' | 'invite_only'
  >(platformSettings.registrationMode);
  const [globalBanner, setGlobalBanner] = useState(platformSettings.globalBanner);
  const [defaultSubjects, setDefaultSubjects] = useState<Subject[]>(
    platformSettings.defaultSubjects
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Audit search
  const [auditQuery, setAuditQuery] = useState('');

  useEffect(() => {
    setPlatformName(platformSettings.platformName);
    setTagline(platformSettings.tagline);
    setSupportEmail(platformSettings.supportEmail);
    setRegistrationMode(platformSettings.registrationMode);
    setGlobalBanner(platformSettings.globalBanner);
    setDefaultSubjects(platformSettings.defaultSubjects);
  }, [platformSettings]);

  const staffAccounts = users.filter(
    (u) =>
      (u.role === PlatformRole.OWNER || u.role === PlatformRole.TEACHER) &&
      u.status === PlatformAccountStatus.ACTIVE
  );

  const teacherUsersCount = users.filter((u) => u.role === PlatformRole.TEACHER).length;
  const learnerUsersCount = users.filter(
    (u) => u.role === PlatformRole.STUDENT || u.role === PlatformRole.PARENT
  ).length;
  const completedClassesCount = allClassReports.filter(
    (r) => r.status === ClassReportStatus.COMPLETED
  ).length;
  const completedHwCount = allHomework.filter((h) => isHomeworkCompleted(h)).length;
  const hwRate =
    allHomework.length > 0
      ? Math.round((completedHwCount / allHomework.length) * 100)
      : 0;
  const approvedMonthlyCount = allMonthlyReports.filter(
    (r) => r.status === MonthlyReportStatus.APPROVED
  ).length;
  const pendingLinkRequests = linkRequests.filter(
    (r) => r.status === LearnerLinkRequestStatus.PENDING
  );

  const handleInviteTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    setBannerErr(null);
    setInviting(true);
    try {
      await createTeacherInvite({
        owner,
        email: inviteEmail,
        displayName: inviteName,
        permissions: invitePerms,
      });
      setInviteEmail('');
      setInviteName('');
      setInvitePerms({ ...DEFAULT_TEACHER_PERMISSIONS });
      setBannerMsg('Teacher invitation created. They can now sign in via Teacher Login.');
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to invite teacher.'
      );
    } finally {
      setInviting(false);
    }
  };

  const handleToggleUserStatus = async (target: PlatformUser) => {
    setBannerMsg(null);
    setBannerErr(null);
    try {
      const nextStatus =
        target.status === PlatformAccountStatus.SUSPENDED
          ? PlatformAccountStatus.ACTIVE
          : PlatformAccountStatus.SUSPENDED;
      await updatePlatformUserAdmin({
        owner,
        targetUser: target,
        status: nextStatus,
      });
      setBannerMsg(`${target.displayName} is now ${nextStatus}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to update user status.'
      );
    }
  };

  const handleSaveEditedPerms = async (target: PlatformUser) => {
    setBannerMsg(null);
    setBannerErr(null);
    setSavingUser(true);
    try {
      await updatePlatformUserAdmin({
        owner,
        targetUser: target,
        permissions: editUserPerms,
      });
      setEditingUserUid(null);
      setBannerMsg(`Updated permissions for ${target.displayName}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to update permissions.'
      );
    } finally {
      setSavingUser(false);
    }
  };

  const getAssignmentDraft = (student: Student) => {
    return (
      assignmentDrafts[student.id] ?? {
        primaryTeacherId: student.teacherId,
        assignedTeacherIds: (student.assignedTeacherIds ?? []).filter(
          (id) => id !== student.teacherId
        ),
      }
    );
  };

  const handleSaveStudentAssignment = async (student: Student) => {
    const draft = getAssignmentDraft(student);
    setBannerMsg(null);
    setBannerErr(null);
    setSavingStudentId(student.id);
    try {
      await reassignStudentTeachers({
        owner,
        student,
        primaryTeacherId: draft.primaryTeacherId,
        assignedTeacherIds: draft.assignedTeacherIds,
      });
      setBannerMsg(`Saved teacher assignments for ${student.fullName}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to reassign student teachers.'
      );
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleReviewRequest = async (
    req: LearnerLinkRequest,
    action: 'approved' | 'rejected'
  ) => {
    setBannerMsg(null);
    setBannerErr(null);
    setReviewingReqId(req.id);
    try {
      const fallbackMatch = allStudents.find(
        (s) =>
          s.fullName.trim().toLowerCase() ===
          req.requestedStudentName.trim().toLowerCase()
      );
      const chosenId = requestTargetMap[req.id] || fallbackMatch?.id || '';
      const targetStudent = allStudents.find((s) => s.id === chosenId);

      await reviewLearnerLinkRequest({
        staffUser: owner,
        request: req,
        action,
        student: action === 'approved' ? targetStudent : undefined,
      });
      setBannerMsg(
        action === 'approved'
          ? `Approved access for ${req.requesterEmail}.`
          : `Declined request from ${req.requesterEmail}.`
      );
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to review link request.'
      );
    } finally {
      setReviewingReqId(null);
    }
  };

  const handleSavePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    setBannerErr(null);
    setSavingSettings(true);
    try {
      await savePlatformSettings(owner.uid, owner.email, {
        platformName,
        tagline,
        supportEmail,
        registrationMode,
        globalBanner,
        defaultSubjects,
      });
      setBannerMsg('Platform settings updated.');
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to save platform settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleDefaultSubject = (subj: Subject) => {
    setDefaultSubjects((prev) =>
      prev.includes(subj)
        ? prev.length > 1
          ? prev.filter((s) => s !== subj)
          : prev
        : [...prev, subj]
    );
  };

  const filteredUsers = users.filter((u) =>
    userRoleFilter === 'all' ? true : u.role === userRoleFilter
  );

  const filteredAuditLogs = auditLogs.filter((log) => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      log.actorEmail.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.summary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500" />
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Owner &amp; Platform Console
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Manage teachers, granular permissions, student assignments, learner access requests,
            settings, and platform audit trails.
          </p>
        </div>
      </div>

      {bannerErr && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
        >
          {bannerErr}
        </div>
      )}
      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* Owner Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#131D33] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-x-auto shadow-xs">
        {(
          [
            { id: 'overview', label: 'Platform Stats', icon: BarChart3 },
            { id: 'teachers', label: 'Teachers & Users', icon: Users },
            { id: 'assignments', label: 'Student Assignments', icon: Link2 },
            {
              id: 'requests',
              label:
                pendingLinkRequests.length > 0
                  ? `Link Requests (${pendingLinkRequests.length})`
                  : 'Link Requests',
              icon: UserCheck,
            },
            { id: 'settings', label: 'Platform Settings', icon: Settings },
            { id: 'audit', label: 'Activity Audit', icon: Activity },
          ] as Array<{ id: OwnerTab; label: string; icon: typeof BarChart3 }>
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. Platform-Wide Statistics */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`${CARD_CLASS} p-5`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Registered Platform Users
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {users.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {teacherUsersCount} teachers · {learnerUsersCount} students/parents
              </p>
            </div>
            <div className={`${CARD_CLASS} p-5`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Students on Platform
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {allStudents.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {allLessonPlans.length} lesson plans scheduled/logged
              </p>
            </div>
            <div className={`${CARD_CLASS} p-5`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Completed Classes &amp; AI Reports
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {completedClassesCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {allAiReports.length} approved session reports
              </p>
            </div>
            <div className={`${CARD_CLASS} p-5`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Homework &amp; Monthly Reports
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {hwRate}%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {completedHwCount}/{allHomework.length} HW · {approvedMonthlyCount} approved
                monthly
              </p>
            </div>
          </div>

          <div className={`${CARD_CLASS} p-6 space-y-3`}>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Teacher Roster Snapshot
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffAccounts.map((staff) => {
                const primaryCount = allStudents.filter(
                  (s) => s.teacherId === staff.uid
                ).length;
                const sharedCount = allStudents.filter((s) =>
                  (s.assignedTeacherIds ?? []).includes(staff.uid)
                ).length;
                return (
                  <div
                    key={staff.uid}
                    className="py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {staff.displayName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {staff.email} · {staff.role === PlatformRole.OWNER ? 'Owner' : 'Teacher'}
                      </p>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {primaryCount} primary · {sharedCount} co-assigned students
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. Teachers, Invites & User Governance */}
      {tab === 'teachers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleInviteTeacher}
              className={`lg:col-span-5 ${CARD_CLASS} p-6 space-y-4 self-start`}
            >
              <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Invite Teacher Account
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Authorize a teacher email and select permitted modules.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Teacher Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g., Ada Lovelace"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Google Account Email *
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teacher@gmail.com"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Teacher Permissions
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {PERMISSION_FIELDS.map((pf) => (
                    <label
                      key={pf.key}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={invitePerms[pf.key]}
                        onChange={(e) =>
                          setInvitePerms((prev) => ({
                            ...prev,
                            [pf.key]: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>{pf.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={inviting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-60 transition-all"
              >
                <Plus className="w-4 h-4" />
                {inviting ? 'Sending Invite...' : 'Authorize Teacher Email'}
              </button>
            </form>

            <div className={`lg:col-span-7 ${CARD_CLASS} overflow-hidden`}>
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Teacher Invitations
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {teacherInvites.length} total
                </span>
              </div>

              {teacherInvites.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No teacher invitations issued yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {teacherInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {inv.displayName}
                          </p>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                              inv.status === TeacherInviteStatus.ACCEPTED
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : inv.status === TeacherInviteStatus.REVOKED
                                ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {inv.email}
                        </p>
                      </div>

                      {inv.status === TeacherInviteStatus.PENDING && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateTeacherInvitePermissionsOrStatus({
                              owner,
                              invite: inv,
                              status: TeacherInviteStatus.REVOKED,
                            })
                          }
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg transition-colors"
                        >
                          Revoke Invite
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* All Platform Users Table */}
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Active &amp; Registered Accounts ({filteredUsers.length})
              </h2>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as 'all' | PlatformRole)}
                aria-label="Filter users by role"
                className={FILTER_INPUT_CLASS}
              >
                <option value="all">All Roles</option>
                <option value={PlatformRole.OWNER}>Owners</option>
                <option value={PlatformRole.TEACHER}>Teachers</option>
                <option value={PlatformRole.STUDENT}>Students</option>
                <option value={PlatformRole.PARENT}>Parents</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((u) => {
                const isPrimaryOwner = isBootstrapOwnerEmail(u.email);
                const isEditingPerms = editingUserUid === u.uid;
                const isStaff =
                  u.role === PlatformRole.TEACHER || u.role === PlatformRole.OWNER;

                return (
                  <div key={u.uid} className="px-5 py-4 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {u.displayName}
                          </p>
                          <span className="px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30">
                            {u.role}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                              u.status === PlatformAccountStatus.ACTIVE
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                            }`}
                          >
                            {u.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {u.email}
                          {u.gradeOrTitle ? ` · ${u.gradeOrTitle}` : ''}
                        </p>
                      </div>

                      {!isPrimaryOwner && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isStaff && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingPerms) {
                                  setEditingUserUid(null);
                                } else {
                                  setEditingUserUid(u.uid);
                                  setEditUserPerms({ ...u.permissions });
                                }
                              }}
                              className="px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded-lg transition-colors"
                            >
                              {isEditingPerms ? 'Close Permissions' : 'Edit Permissions'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleUserStatus(u)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                              u.status === PlatformAccountStatus.SUSPENDED
                                ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
                                : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15'
                            }`}
                          >
                            {u.status === PlatformAccountStatus.SUSPENDED
                              ? 'Restore Account'
                              : 'Suspend'}
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditingPerms && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {PERMISSION_FIELDS.map((pf) => (
                            <label
                              key={pf.key}
                              className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={editUserPerms[pf.key]}
                                onChange={(e) =>
                                  setEditUserPerms((prev) => ({
                                    ...prev,
                                    [pf.key]: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-300 text-blue-600"
                              />
                              <span>{pf.label}</span>
                            </label>
                          ))}
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingUser}
                            onClick={() => void handleSaveEditedPerms(u)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingUser ? 'Saving...' : 'Save Permissions'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Student Teacher Assignments */}
      {tab === 'assignments' && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Assign &amp; Co-Assign Students to Teachers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Reassignment automatically propagates teacher access across lesson plans, class
              documentation, AI reports, homework, resources, and monthly reports.
            </p>
          </div>

          {allStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No students created yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {allStudents.map((student) => {
                const draft = getAssignmentDraft(student);
                const otherStaff = staffAccounts.filter(
                  (st) => st.uid !== draft.primaryTeacherId
                );

                return (
                  <div key={student.id} className="p-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {student.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {student.subjects.join(' · ')}
                          {student.grade ? ` · ${student.grade}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Primary Teacher:
                          </span>
                          <select
                            value={draft.primaryTeacherId}
                            onChange={(e) => {
                              const nextPrimary = e.target.value;
                              setAssignmentDrafts((prev) => ({
                                ...prev,
                                [student.id]: {
                                  primaryTeacherId: nextPrimary,
                                  assignedTeacherIds: draft.assignedTeacherIds.filter(
                                    (id) => id !== nextPrimary
                                  ),
                                },
                              }));
                            }}
                            className={FILTER_INPUT_CLASS}
                          >
                            {staffAccounts.map((st) => (
                              <option key={st.uid} value={st.uid}>
                                {st.displayName} ({st.role})
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          disabled={savingStudentId === student.id}
                          onClick={() => void handleSaveStudentAssignment(student)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingStudentId === student.id ? 'Syncing...' : 'Save Assignment'}
                        </button>
                      </div>
                    </div>

                    {otherStaff.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Co-Teachers:
                        </span>
                        {otherStaff.map((co) => {
                          const checked = draft.assignedTeacherIds.includes(co.uid);
                          return (
                            <label
                              key={co.uid}
                              className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const nextCo = e.target.checked
                                    ? [...draft.assignedTeacherIds, co.uid]
                                    : draft.assignedTeacherIds.filter(
                                        (id) => id !== co.uid
                                      );
                                  setAssignmentDrafts((prev) => ({
                                    ...prev,
                                    [student.id]: {
                                      primaryTeacherId: draft.primaryTeacherId,
                                      assignedTeacherIds: nextCo,
                                    },
                                  }));
                                }}
                                className="rounded border-slate-300 text-blue-600"
                              />
                              <span>{co.displayName}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Learner Link Requests Queue */}
      {tab === 'requests' && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Learner &amp; Parent Link Requests
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {pendingLinkRequests.length} pending · {linkRequests.length} total
            </span>
          </div>

          {linkRequests.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No learner link requests submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkRequests.map((req) => {
                const defaultMatch = allStudents.find(
                  (s) =>
                    s.fullName.trim().toLowerCase() ===
                    req.requestedStudentName.trim().toLowerCase()
                );
                const selectedTargetId =
                  requestTargetMap[req.id] ?? defaultMatch?.id ?? allStudents[0]?.id ?? '';

                return (
                  <div
                    key={req.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {req.requesterName} ({req.requesterRole})
                        </p>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                            req.status === LearnerLinkRequestStatus.APPROVED
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : req.status === LearnerLinkRequestStatus.REJECTED
                              ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {req.requesterEmail} · Requested student:{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {req.requestedStudentName}
                        </span>
                        {req.reviewNote ? ` · ${req.reviewNote}` : ''}
                      </p>
                    </div>

                    {req.status === LearnerLinkRequestStatus.PENDING && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={selectedTargetId}
                          onChange={(e) =>
                            setRequestTargetMap((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          aria-label="Select target student profile"
                          className={FILTER_INPUT_CLASS}
                        >
                          {allStudents.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={reviewingReqId === req.id || !selectedTargetId}
                          onClick={() => void handleReviewRequest(req, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={reviewingReqId === req.id}
                          onClick={() => void handleReviewRequest(req, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-xl disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. Platform Settings */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSavePlatformSettings}
          className={`${CARD_CLASS} p-6 max-w-3xl space-y-5`}
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Global Platform Branding &amp; Access Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Platform Name *
              </label>
              <input
                type="text"
                required
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Support Contact Email
              </label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Public Portal Tagline
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Global Announcement Banner (optional, shown on Public &amp; Learner Portals)
            </label>
            <input
              type="text"
              value={globalBanner}
              onChange={(e) => setGlobalBanner(e.target.value)}
              placeholder="e.g., Summer Coding Intensive opens next Monday!"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Learner Registration Policy
              </label>
              <select
                value={registrationMode}
                onChange={(e) =>
                  setRegistrationMode(
                    e.target.value as 'open_learner_signup' | 'invite_only'
                  )
                }
                className={INPUT_CLASS}
              >
                <option value="open_learner_signup">
                  Open Learner Registration + Link Requests
                </option>
                <option value="invite_only">
                  Invite-Only (Require Student Access Code)
                </option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Active Platform Subjects
              </span>
              <div className="flex items-center gap-4 pt-1">
                {[Subject.MATHEMATICS, Subject.TECHNOLOGY].map((subj) => (
                  <label
                    key={subj}
                    className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={defaultSubjects.includes(subj)}
                      onChange={() => toggleDefaultSubject(subj)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>{subj}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 rounded-xl disabled:opacity-60 transition-all"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Saving Settings...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      {/* 6. Security & Activity Audit Log */}
      {tab === 'audit' && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Platform Activity &amp; Access Audit Log
              </h2>
            </div>
            <input
              type="search"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Filter by email or action..."
              className={FILTER_INPUT_CLASS}
            />
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching audit log events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAuditLogs.slice(0, 80).map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        {log.action}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {log.actorEmail}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                        ({log.actorRole})
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {log.summary}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 shrink-0">
                    {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : 'Recent'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
