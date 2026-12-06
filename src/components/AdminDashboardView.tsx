import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  LearnerLinkRequestStatus,
  NONE_ADMIN_SCOPES,
  type AdminScopes,
  type CatalogCourse,
  type CurriculumTemplate,
  type LearnerAccessCode,
  type LearnerLinkRequest,
  type PaymentAgreement,
  type PaymentTransaction,
  type PlatformSettings,
  type PlatformUser,
  type PricingHistoryRecord,
  type ProgrammePricing,
  type StaffNotification,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type TeacherApplication,
} from '../types/teaching';
import { useTimeAwareGreeting } from '../lib/greeting';
import { reviewLearnerLinkRequest } from '../lib/platformService';
import {
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
} from '../lib/uiTokens';
import { VISUAL_ASSETS } from '../lib/visualAssets';
import { AccessCodeManagementView } from './AccessCodeManagementView';
import { CourseCatalogueView } from './CourseCatalogueView';
import { DashboardHero } from './DashboardHero';
import { StaffNotificationsPanel } from './StaffNotificationsPanel';
import { StudentsView } from './StudentsView';
import { AdminPaymentsDashboardView } from './payments/AdminPaymentsDashboardView';
import { AdminPricingManagementView } from './payments/AdminPricingManagementView';

export type AdminTab =
  | 'welcome'
  | 'notifications'
  | 'access-codes'
  | 'students'
  | 'courses'
  | 'requests'
  | 'pricing'
  | 'payments';

interface AdminDashboardViewProps {
  firebaseUser: User;
  admin: PlatformUser;
  platformSettings: PlatformSettings;
  students: Student[];
  courses: CatalogCourse[];
  templates: CurriculumTemplate[];
  enrollments: StudentEnrollment[];
  curricula: StudentCurriculum[];
  pricingList: ProgrammePricing[];
  pricingHistory: PricingHistoryRecord[];
  paymentAgreements: PaymentAgreement[];
  paymentTransactions: PaymentTransaction[];
  linkRequests: LearnerLinkRequest[];
  accessCodes: LearnerAccessCode[];
  teacherApplications?: TeacherApplication[];
  staffNotifications?: StaffNotification[];
  initialTab?: AdminTab;
  onOpenStudent: (studentId: string) => void;
}

const SCOPE_LABELS: Array<{ key: keyof AdminScopes; label: string }> = [
  { key: 'canManageAccessCodes', label: 'Learner Access Codes' },
  { key: 'canManageStudents', label: 'Students' },
  { key: 'canManageCourses', label: 'Course Catalogue' },
  { key: 'canManageLinkRequests', label: 'Link Requests' },
  { key: 'canManagePricing', label: 'Programme Pricing' },
  { key: 'canManagePayments', label: 'Payment Balances' },
  { key: 'canManageTeachers', label: 'Staff Oversight' },
];

export function AdminDashboardView({
  firebaseUser,
  admin,
  platformSettings,
  students,
  courses,
  templates,
  enrollments,
  curricula,
  pricingList,
  pricingHistory,
  paymentAgreements,
  paymentTransactions,
  linkRequests,
  accessCodes,
  teacherApplications = [],
  staffNotifications = [],
  initialTab = 'welcome',
  onOpenStudent,
}: AdminDashboardViewProps) {
  const scopes: AdminScopes = admin.adminScopes ?? NONE_ADMIN_SCOPES;
  const { headline, formattedDate, timeZone } = useTimeAwareGreeting(
    admin.displayName,
    admin.timezone
  );

  const pendingTeacherApps = teacherApplications.filter((a) => a.status === 'pending');
  const unreadNotificationsCount = staffNotifications.filter(
    (n) => !(n.readByUids || []).includes(admin.uid)
  ).length;

  const availableTabs = useMemo(() => {
    const items: Array<{
      id: AdminTab;
      label: string;
      icon: typeof Sparkles;
      hasDot?: boolean;
    }> = [{ id: 'welcome', label: 'Overview', icon: Sparkles }];
    items.push({
      id: 'notifications',
      label: scopes.canManageTeachers ? 'Applications & Alerts' : 'Notifications',
      icon: Bell,
      hasDot:
        unreadNotificationsCount > 0 ||
        (Boolean(scopes.canManageTeachers) && pendingTeacherApps.length > 0),
    });
    if (scopes.canManageAccessCodes) {
      items.push({ id: 'access-codes', label: 'Learner Access Codes', icon: KeyRound });
    }
    if (scopes.canManageStudents) {
      items.push({ id: 'students', label: 'Students', icon: Users });
    }
    if (scopes.canManageCourses) {
      items.push({ id: 'courses', label: 'Courses & Curriculum', icon: BookOpen });
    }
    if (scopes.canManageLinkRequests) {
      items.push({
        id: 'requests',
        label: 'Link Requests',
        icon: UserCheck,
        hasDot: linkRequests.some((r) => r.status === LearnerLinkRequestStatus.PENDING),
      });
    }
    if (scopes.canManagePricing) {
      items.push({ id: 'pricing', label: 'Programme Pricing', icon: Sliders });
    }
    if (scopes.canManagePayments) {
      items.push({ id: 'payments', label: 'Payment Ledger', icon: Wallet });
    }
    return items;
  }, [linkRequests, pendingTeacherApps.length, scopes, unreadNotificationsCount]);

  const [tab, setTab] = useState<AdminTab>(() =>
    availableTabs.some((t) => t.id === initialTab) ? initialTab : 'welcome'
  );

  useEffect(() => {
    if (availableTabs.some((t) => t.id === initialTab)) {
      setTab(initialTab);
    }
  }, [initialTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!availableTabs.some((t) => t.id === tab)) {
      setTab('welcome');
    }
  }, [availableTabs, tab]);

  const [requestTargetMap, setRequestTargetMap] = useState<Record<string, string>>({});
  const [reviewingReqId, setReviewingReqId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  const pendingRequests = linkRequests.filter(
    (r) => r.status === LearnerLinkRequestStatus.PENDING
  );

  const handleReviewRequest = async (
    req: LearnerLinkRequest,
    action: 'approved' | 'rejected'
  ) => {
    setBannerMsg(null);
    setBannerErr(null);
    setReviewingReqId(req.id);
    try {
      const fallbackMatch = students.find(
        (s) =>
          s.fullName.trim().toLowerCase() ===
          req.requestedStudentName.trim().toLowerCase()
      );
      const chosenId = requestTargetMap[req.id] || fallbackMatch?.id || '';
      const targetStudent = students.find((s) => s.id === chosenId);

      await reviewLearnerLinkRequest({
        staffUser: admin,
        request: req,
        action,
        student: action === 'approved' ? targetStudent : undefined,
      });
      setBannerMsg(
        action === 'approved'
          ? `Approved portal link for ${req.requesterEmail}.`
          : `Declined link request from ${req.requesterEmail}.`
      );
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to review link request.'
      );
    } finally {
      setReviewingReqId(null);
    }
  };

  const activeScopeLabels = SCOPE_LABELS.filter((s) => Boolean(scopes[s.key]));

  return (
    <div className="space-y-6">
      {tab === 'welcome' ? (
        <DashboardHero
          eyebrow="ADMIN WORKSPACE"
          mainHeading={`${headline}.`}
          supportingHeading="Keep academic operations and onboarding running smoothly."
          description="Your administration workspace is ready. Manage authorised students, issue learner access codes, review family requests and oversee programmes."
          dateLabel={formattedDate}
          roleLabel="Scoped Administrator"
          secondaryContext={`${timeZone} · ${platformSettings.platformName || 'ZetaHub Acad'}`}
          visual={VISUAL_ASSETS.heroClassroom}
          visualTitle="Operations & Enrolment"
          actions={
            <>
              {scopes.canManageAccessCodes && (
                <button
                  type="button"
                  onClick={() => setTab('access-codes')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-4 h-4" />
                  Manage Learner Access Codes
                </button>
              )}
              {scopes.canManageStudents && (
                <button
                  type="button"
                  onClick={() => setTab('students')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
                >
                  <Users className="w-4 h-4" />
                  Students
                </button>
              )}
              {scopes.canManagePricing && (
                <button
                  type="button"
                  onClick={() => setTab('pricing')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
                >
                  <Sliders className="w-4 h-4" />
                  Programme Pricing
                </button>
              )}
            </>
          }
          secondaryRow={
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs text-slate-300/85">
              <span className="font-semibold text-[#DDD6FE]">Authorised Scopes</span>
              <span>
                {activeScopeLabels.length === 0
                  ? 'No admin scopes assigned yet'
                  : activeScopeLabels.map((sc) => sc.label).join(' · ')}
              </span>
            </div>
          }
        />
      ) : (
        <div className={`${NAVY_PANEL_CLASS} overflow-hidden relative`}>
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(109,40,217,0.38),transparent_58%)] pointer-events-none"
            aria-hidden="true"
          />
          <div className="relative px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#FDBA74]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F97316]" />
                <span>ADMIN WORKSPACE</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Scoped Administrator Console
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <p className="text-xs font-medium text-slate-300/85 tabular-nums">
                {formattedDate} · {timeZone} · {platformSettings.platformName || 'ZetaHub Acad'}
              </p>
              <button
                type="button"
                onClick={() => setTab('welcome')}
                className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-lg transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FDBA74]" />
                Overview
              </button>
            </div>
          </div>
        </div>
      )}

      {bannerErr && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-300"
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

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#14192B] border border-[#6D28D9]/12 dark:border-white/10 rounded-2xl overflow-x-auto no-scrollbar shadow-xs">
        {availableTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] sm:min-h-[42px] text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#6D28D9] text-white shadow-sm shadow-[#6D28D9]/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/60 dark:hover:bg-white/[0.06] hover:text-[#172033] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.hasDot && (
                <span
                  aria-label="Pending requests awaiting review"
                  className={`w-2 h-2 rounded-full ${
                    active ? 'bg-[#FDBA74]' : 'bg-[#F97316]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {tab === 'welcome' && (
        <div className="space-y-6">

          {scopes.canManageTeachers && pendingTeacherApps.length > 0 && (
            <div className={`${ELEVATED_CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#172033] dark:text-white">
                    Teacher Applications Awaiting Review
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Prospective instructor applications are ready for review and Teacher-only invitation approval.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('notifications')}
                className={PRIMARY_BTN_CLASS}
              >
                Review Applications
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {scopes.canManageLinkRequests && pendingRequests.length > 0 && (
            <div className={`${ELEVATED_CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#172033] dark:text-white">
                    Family Link Requests Awaiting Review
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pending student and parent link requests are ready for verification.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={PRIMARY_BTN_CLASS}
              >
                Review Requests
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableTabs
              .filter((t) => t.id !== 'welcome')
              .map((item) => {
                const Icon = item.icon;
                const descriptions: Record<Exclude<AdminTab, 'welcome'>, string> = {
                  notifications: scopes.canManageTeachers
                    ? 'Review prospective teacher applications, parent registrations, payments, and security alerts.'
                    : 'Monitor parent signups, child enrolments, payments, and security alerts.',
                  'access-codes':
                    'Generate single or bulk learner access codes, export CSVs, and revoke unused tokens.',
                  students:
                    'View student records, enrollments, and manage academic profiles within your scope.',
                  courses:
                    'Administer the course catalogue, curriculum templates, and schemes of work.',
                  requests:
                    'Approve or decline student and parent portal linking requests.',
                  pricing:
                    'Update programme fees, payment plans, and enrolment switches.',
                  payments:
                    'Review parent transactions, instalment schedules, and receipts.',
                };
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`group text-left ${ELEVATED_CARD_CLASS} p-5 hover:border-[#6D28D9]/40 transition-all flex items-start justify-between gap-3`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172033] dark:text-white group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD]">
                          {item.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {descriptions[item.id as Exclude<AdminTab, 'welcome'>]}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#6D28D9] shrink-0 mt-1" />
                  </button>
                );
              })}
          </div>

          <div className={`${CARD_CLASS} p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300`}>
            <Lock className="w-4 h-4 text-[#6D28D9] shrink-0 mt-0.5" />
            <p>
              Owner-only governance controls—including payment gateway API keys, transaction refunds,
              role promotions, platform branding settings, and activity audit logs—are strictly
              reserved for the Platform Owner Console.
            </p>
          </div>
        </div>
      )}

      {tab === 'access-codes' && scopes.canManageAccessCodes && (
        <AccessCodeManagementView
          firebaseUser={firebaseUser}
          staffUser={admin}
          students={students}
          accessCodes={accessCodes}
          onOpenStudent={onOpenStudent}
        />
      )}

      {tab === 'students' && scopes.canManageStudents && (
        <StudentsView
          teacherId={admin.uid}
          students={students}
          classReports={[]}
          homework={[]}
          loading={false}
          platformSettings={platformSettings}
          enrollments={enrollments}
          onOpenProfile={onOpenStudent}
        />
      )}

      {tab === 'courses' && scopes.canManageCourses && (
        <CourseCatalogueView
          staffUid={admin.uid}
          isOwner={Boolean(scopes.canManageCourses)}
          courses={courses}
          templates={templates}
          enrollments={enrollments}
          curricula={curricula}
          students={students}
          platformSettings={platformSettings}
          onOpenStudent={onOpenStudent}
        />
      )}

      {tab === 'requests' && scopes.canManageLinkRequests && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#172033] dark:text-white">
              Learner &amp; Parent Link Requests
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {pendingRequests.length} pending · {linkRequests.length} total
            </span>
          </div>

          {linkRequests.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No learner link requests submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkRequests.map((req) => {
                const defaultMatch = students.find(
                  (s) =>
                    s.fullName.trim().toLowerCase() ===
                    req.requestedStudentName.trim().toLowerCase()
                );
                const selectedTargetId =
                  requestTargetMap[req.id] ?? defaultMatch?.id ?? students[0]?.id ?? '';

                return (
                  <div
                    key={req.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {req.requesterName} ({req.requesterRole})
                        </p>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                            req.status === LearnerLinkRequestStatus.APPROVED
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : req.status === LearnerLinkRequestStatus.REJECTED
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                        <span className="break-all">{req.requesterEmail}</span> · Requested student:{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {req.requestedStudentName}
                        </span>
                        {req.reviewNote ? ` · ${req.reviewNote}` : ''}
                      </p>
                    </div>

                    {req.status === LearnerLinkRequestStatus.PENDING && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 w-full lg:w-auto">
                        <select
                          value={selectedTargetId}
                          onChange={(e) =>
                            setRequestTargetMap((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          aria-label="Select target student profile"
                          className={`${FILTER_INPUT_CLASS} w-full sm:w-52`}
                        >
                          {students.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName}
                            </option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 sm:flex items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewingReqId === req.id || !selectedTargetId}
                            onClick={() => void handleReviewRequest(req, 'approved')}
                            className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={reviewingReqId === req.id}
                            onClick={() => void handleReviewRequest(req, 'rejected')}
                            className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 rounded-xl disabled:opacity-60"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'pricing' && scopes.canManagePricing && (
        <AdminPricingManagementView
          firebaseUser={firebaseUser}
          owner={admin}
          courses={courses}
          pricingList={pricingList}
          pricingHistory={pricingHistory}
          gatewayConfigDoc={null}
          hideGatewayConfig
        />
      )}

      {tab === 'payments' && scopes.canManagePayments && (
        <AdminPaymentsDashboardView
          firebaseUser={firebaseUser}
          owner={admin}
          transactions={paymentTransactions}
          agreements={paymentAgreements}
          platformName={platformSettings.platformName || 'ZetaHub Acad'}
          allowRefunds={false}
        />
      )}

      {tab === 'notifications' && (
        <StaffNotificationsPanel
          firebaseUser={firebaseUser}
          currentUser={admin}
          notifications={staffNotifications}
          teacherApplications={scopes.canManageTeachers ? teacherApplications : []}
          canReviewTeachers={Boolean(scopes.canManageTeachers)}
        />
      )}
    </div>
  );
}
