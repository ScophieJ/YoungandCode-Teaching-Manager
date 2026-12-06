import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  KeyRound,
  ShieldAlert,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_TEACHER_PERMISSIONS,
  PlatformRole,
  Subject,
  type AdminScopes,
  type PlatformUser,
  type StaffNotification,
  type StaffNotificationCategory,
  type TeacherApplication,
  type TeacherPermissions,
} from '../types/teaching';
import {
  markStaffNotificationRead,
  resolveStaffNotification,
  reviewTeacherApplicationApi,
} from '../lib/platformService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
} from '../lib/uiTokens';

interface StaffNotificationsPanelProps {
  firebaseUser: User;
  currentUser: PlatformUser;
  notifications: StaffNotification[];
  teacherApplications: TeacherApplication[];
  canReviewTeachers: boolean;
}

type CategoryFilter = 'all' | 'unread' | StaffNotificationCategory;

const CATEGORY_LABELS: Record<StaffNotificationCategory, string> = {
  parent_registered: 'Parent Signup',
  child_profile_created: 'Child Profile',
  teacher_application: 'Teacher Application',
  link_request: 'Access & Link',
  enrolment_created: 'Enrolment',
  payment_event: 'Payment',
  security_alert: 'Security Alert',
};

const PERMISSION_LABELS: Array<{ key: keyof TeacherPermissions; label: string }> = [
  { key: 'canManageStudents', label: 'Manage assigned students' },
  { key: 'canManageLessonPlans', label: 'Manage lesson plans' },
  { key: 'canManageClassReports', label: 'Manage class documentation' },
  { key: 'canUseAiReports', label: 'Use AI class report drafting' },
  { key: 'canManageHomework', label: 'Assign & grade homework' },
  { key: 'canManageMonthlyReports', label: 'Generate monthly reports' },
  { key: 'canManageIntegrations', label: 'Use workspace integrations' },
];

function getCategoryIcon(category: StaffNotificationCategory) {
  switch (category) {
    case 'parent_registered':
      return <UserPlus className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />;
    case 'child_profile_created':
      return <GraduationCap className="w-4 h-4 text-[#F97316] dark:text-[#FDBA74]" />;
    case 'teacher_application':
      return <UserCheck className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />;
    case 'link_request':
      return <KeyRound className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    case 'enrolment_created':
    case 'payment_event':
      return <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    case 'security_alert':
      return <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
  }
}

export function StaffNotificationsPanel({
  firebaseUser,
  currentUser,
  notifications,
  teacherApplications,
  canReviewTeachers,
}: StaffNotificationsPanelProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [reviewingApp, setReviewingApp] = useState<TeacherApplication | null>(null);
  const [reviewPerms, setReviewPerms] = useState<TeacherPermissions>({
    ...DEFAULT_TEACHER_PERMISSIONS,
  });
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isOwner = currentUser.role === PlatformRole.OWNER;
  const adminScopes: AdminScopes | undefined = currentUser.adminScopes;
  const showTeacherApplicationsSection =
    isOwner || canReviewTeachers || Boolean(adminScopes?.canManageTeachers);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !(n.readByUids || []).includes(currentUser.uid)).length,
    [notifications, currentUser.uid]
  );

  const pendingApps = useMemo(
    () => teacherApplications.filter((a) => a.status === 'pending'),
    [teacherApplications]
  );

  const filteredNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'unread') {
      return notifications.filter((n) => !(n.readByUids || []).includes(currentUser.uid));
    }
    return notifications.filter((n) => n.category === filter);
  }, [notifications, filter, currentUser.uid]);

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !(n.readByUids || []).includes(currentUser.uid));
    await Promise.all(unread.slice(0, 30).map((n) => markStaffNotificationRead(n.id, currentUser.uid)));
  };

  const handleReviewApplication = async (action: 'approved' | 'rejected') => {
    if (!reviewingApp) return;
    setFeedback(null);
    setReviewBusy(true);
    try {
      const res = await reviewTeacherApplicationApi(firebaseUser, {
        applicationId: reviewingApp.id,
        action,
        permissions: action === 'approved' ? reviewPerms : undefined,
        reviewNote: reviewNote.trim() || undefined,
      });
      setFeedback({
        type: 'ok',
        text:
          action === 'approved'
            ? `Approved ${res.applicantName}. Teacher invite created for ${res.applicantEmail}.`
            : `Declined teacher application for ${res.applicantName}.`,
      });
      const linkedNotif = notifications.find(
        (n) => n.category === 'teacher_application' && n.targetId === reviewingApp.id
      );
      if (linkedNotif) {
        await resolveStaffNotification(linkedNotif.id, currentUser.uid, 'resolved');
      }
      setReviewingApp(null);
      setReviewNote('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to review application.',
      });
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl text-sm border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Teacher Applications Review Queue (Owner & Admin with canManageTeachers) */}
      {showTeacherApplicationsSection && (
        <div className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#6D28D9]/10 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Teacher Applications ({pendingApps.length} pending)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Approve applicants to issue a Teacher-only invitation, or decline with a review note.
                </p>
              </div>
            </div>
          </div>

          {teacherApplications.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
              No prospective teacher applications have been submitted yet.
            </p>
          ) : (
            <div className="space-y-3">
              {teacherApplications.map((app) => (
                <div
                  key={app.id}
                  className="p-3.5 sm:p-4 rounded-xl bg-[#F8F7FC] dark:bg-[#0E1528] border border-[#6D28D9]/12 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#172033] dark:text-white">
                        {app.displayName}
                      </p>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all">
                        {app.email}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md capitalize ${
                          app.status === 'pending'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : app.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Subjects:</span>{' '}
                      {(app.subjects || [Subject.TECHNOLOGY]).join(', ')}
                      {app.preferredGrades ? ` · Grades/Levels: ${app.preferredGrades}` : ''}
                      {app.phone ? ` · Phone: ${app.phone}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Qualifications:</span> {app.qualifications}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {app.experienceSummary}
                    </p>
                    {app.reviewNote && app.status !== 'pending' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Reviewed by {app.reviewedByEmail || 'Staff'}: {app.reviewNote}
                      </p>
                    )}
                  </div>

                  {app.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingApp(app);
                          setReviewPerms({ ...DEFAULT_TEACHER_PERMISSIONS });
                          setReviewNote('');
                        }}
                        className={`${PRIMARY_BTN_CLASS} w-full md:w-auto`}
                      >
                        <UserCheck className="w-4 h-4" />
                        Review Application
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {reviewingApp && (
            <div className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 space-y-4 mt-3`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#172033] dark:text-white">
                    Review Teacher Application — {reviewingApp.displayName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Approving generates a Teacher portal invitation only (never Admin/Owner).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewingApp(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERMISSION_LABELS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-[#0F1526] px-3 py-2 rounded-lg border border-[#6D28D9]/15 dark:border-white/10"
                  >
                    <input
                      type="checkbox"
                      checked={reviewPerms[key]}
                      onChange={(e) =>
                        setReviewPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-[#6D28D9] focus:ring-[#6D28D9]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Review Note (optional, visible to applicant if declined)
                </label>
                <input
                  type="text"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Welcome to ZetaHub Acad or reason for decision..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={reviewBusy}
                  onClick={() => void handleReviewApplication('approved')}
                  className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
                >
                  <Check className="w-4 h-4" />
                  {reviewBusy ? 'Processing...' : 'Approve & Send Teacher Invite'}
                </button>
                <button
                  type="button"
                  disabled={reviewBusy}
                  onClick={() => void handleReviewApplication('rejected')}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] w-full sm:w-auto px-4 py-2 text-sm font-semibold text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-xl transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                  Decline Application
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Operational & Security Notifications Feed */}
      <div className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#6D28D9]/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/15 text-[#F97316] dark:text-[#FDBA74] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#172033] dark:text-white">
                Activity &amp; Security Notifications
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time alerts for parent registrations, child profiles, teacher applications, enrolments, and blocked access attempts.
              </p>
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <CheckCheck className="w-4 h-4" />
              Mark {unreadCount} Read
            </button>
          )}
        </div>

        <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {(
            [
              { id: 'all', label: `All (${notifications.length})` },
              { id: 'unread', label: `Unread (${unreadCount})` },
              { id: 'teacher_application', label: 'Teacher Applications' },
              { id: 'parent_registered', label: 'Parent Signups' },
              { id: 'child_profile_created', label: 'Child Profiles' },
              { id: 'enrolment_created', label: 'Enrolments' },
              { id: 'payment_event', label: 'Payments' },
              { id: 'security_alert', label: 'Security Alerts' },
            ] as Array<{ id: CategoryFilter; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === item.id
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#F8F7FC] dark:bg-[#0E1528] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 hover:border-[#6D28D9]/40'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {filteredNotifications.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            No notifications match this filter.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredNotifications.map((notif) => {
              const isRead = (notif.readByUids || []).includes(currentUser.uid);
              return (
                <div
                  key={notif.id}
                  className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    notif.severity === 'alert'
                      ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60'
                      : isRead
                        ? 'bg-[#F8F7FC]/70 dark:bg-[#0E1528]/60 border-slate-200/70 dark:border-white/10'
                        : 'bg-white dark:bg-[#131B31] border-[#6D28D9]/25 dark:border-[#A78BFA]/30'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 shrink-0">{getCategoryIcon(notif.category)}</div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6D28D9] dark:text-[#C4B5FD]">
                          {CATEGORY_LABELS[notif.category] || notif.category}
                        </span>
                        {!isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#F97316]" aria-label="Unread" />
                        )}
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {notif.createdAtIso ? new Date(notif.createdAtIso).toLocaleString() : ''}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#172033] dark:text-white">
                        {notif.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {notif.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isRead && (
                      <button
                        type="button"
                        onClick={() => void markStaffNotificationRead(notif.id, currentUser.uid)}
                        className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE] hover:opacity-90"
                      >
                        Mark Read
                      </button>
                    )}
                    {notif.actionStatus === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void resolveStaffNotification(notif.id, currentUser.uid, 'resolved')}
                        className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
