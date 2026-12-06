import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  GraduationCap,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ACADEMIC_GRADES,
  CURRICULUM_FRAMEWORKS,
  getCourseDurationConfig,
  TECH_SKILL_LEVELS,
} from '../../lib/courseCatalogueData';
import {
  addMonthsIso,
  generateIndividualizedCurriculumPlan,
  isValidIsoDate,
} from '../../lib/curriculumGenerator';
import { findMatchingCurriculumTemplate } from '../../lib/curriculumService';
import { todayIsoDate } from '../../lib/firestoreService';
import {
  computeEffectiveMonthlyMode,
  computeNextBillingDateIso,
  createParentChildProfile,
  enrolParentChildDirect,
  initiateParentCheckout,
  verifyAndFinalizeCheckout,
  type InitiatedCheckoutResult,
} from '../../lib/paymentService';
import {
  CurriculumFrameworkId,
  EnrollmentStatus,
  formatProgrammeFee,
  isFeeConfigured,
  isPricingOptionCheckoutReady,
  Subject,
  type CatalogCourse,
  type CourseDivision,
  type CurriculumTemplate,
  type PaymentGatewayConfig,
  type PlatformSettings,
  type PlatformUser,
  type ProgrammePricing,
  type SelectedCheckoutPlanType,
  type Student,
  type StudentEnrollment,
} from '../../types/teaching';
import { getCourseCategoryAsset } from '../../lib/visualAssets';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../../lib/uiTokens';

interface ParentEnrolmentViewProps {
  firebaseUser: User;
  platformUser: PlatformUser;
  platformSettings: PlatformSettings;
  linkedStudents: Student[];
  courses: CatalogCourse[];
  templates: CurriculumTemplate[];
  pricingList: ProgrammePricing[];
  enrollments: StudentEnrollment[];
  gatewayConfig: PaymentGatewayConfig | null;
  onEnrolmentCompleted: (enrollmentId?: string) => void;
  onOpenEnrolledScheme?: (enrollmentId: string) => void;
}

export function ParentEnrolmentView({
  firebaseUser,
  platformUser,
  platformSettings,
  linkedStudents,
  courses,
  templates,
  pricingList,
  enrollments,
  gatewayConfig,
  onEnrolmentCompleted,
  onOpenEnrolledScheme,
}: ParentEnrolmentViewProps) {
  const defaultFw =
    platformSettings.defaultCurriculumFrameworkId ?? CurriculumFrameworkId.NG_NERDC;

  const [selectedChildId, setSelectedChildId] = useState<string>(
    linkedStudents[0]?.id || ''
  );
  const [divisionFilter, setDivisionFilter] = useState<'all' | CourseDivision>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Child Modal
  const [addChildOpen, setAddChildOpen] = useState(false);
  const [childForm, setChildForm] = useState({
    fullName: '',
    age: '',
    grade: 'Primary 5',
    curriculumFrameworkId: defaultFw,
    school: '',
    learningGoals: '',
  });
  const [savingChild, setSavingChild] = useState(false);

  // Course / Enrolment Checkout Modal
  const [checkoutCourse, setCheckoutCourse] = useState<CatalogCourse | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<string>('Beginner');
  const [selectedFramework, setSelectedFramework] =
    useState<CurriculumFrameworkId>(defaultFw);
  const [selectedDurationMonths, setSelectedDurationMonths] = useState<number>(3);
  const [selectedStartDateIso, setSelectedStartDateIso] = useState<string>(todayIsoDate());
  const [selectedSessionsPerWeek, setSelectedSessionsPerWeek] = useState<number>(2);
  const [selectedHoursPerWeek, setSelectedHoursPerWeek] = useState<number>(3);
  const [selectedPlan, setSelectedPlan] =
    useState<SelectedCheckoutPlanType>('one_time');
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [directEnrolling, setDirectEnrolling] = useState(false);
  const [schemePreviewExpanded, setSchemePreviewExpanded] = useState(false);
  const [checkoutSession, setCheckoutSession] =
    useState<InitiatedCheckoutResult | null>(null);
  const [verifyingSession, setVerifyingSession] = useState(false);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const pricingByCourseId = useMemo(
    () => new Map(pricingList.map((p) => [p.courseId, p])),
    [pricingList]
  );

  const activeChild = useMemo(
    () =>
      linkedStudents.find((s) => s.id === selectedChildId) ||
      linkedStudents[0] ||
      null,
    [linkedStudents, selectedChildId]
  );

  const gatewayReady = Boolean(
    gatewayConfig &&
      (gatewayConfig.activeProvider === 'paystack'
        ? gatewayConfig.paystackReady
        : gatewayConfig.flutterwaveReady)
  );

  const activeCourses = useMemo(
    () => courses.filter((c) => c.isActive),
    [courses]
  );

  const categories = useMemo(() => {
    const src =
      divisionFilter === 'all'
        ? activeCourses
        : activeCourses.filter((c) => c.division === divisionFilter);
    return Array.from(new Set(src.map((c) => c.category)));
  }, [activeCourses, divisionFilter]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeCourses.filter((c) => {
      if (divisionFilter !== 'all' && c.division !== divisionFilter) return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (q) {
        return (
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeCourses, divisionFilter, categoryFilter, searchQuery]);

  const handleOpenEnrolModal = (course: CatalogCourse, expandScheme = false) => {
    setStatusBanner(null);
    setCheckoutSession(null);
    setSchemePreviewExpanded(expandScheme);
    setCheckoutCourse(course);

    const child = activeChild;
    const defaultLevel =
      course.division === 'academic'
        ? child?.grade && ACADEMIC_GRADES.includes(child.grade as (typeof ACADEMIC_GRADES)[number])
          ? child.grade
          : course.applicableLevels[0] || 'Primary 5'
        : course.applicableLevels[0] || 'Beginner';
    setSelectedLevel(defaultLevel);
    setSelectedFramework(child?.curriculumFrameworkId ?? defaultFw);

    const cfg = getCourseDurationConfig(course);
    setSelectedDurationMonths(cfg.defaultDurationMonths);
    setSelectedStartDateIso(todayIsoDate());
    setSelectedSessionsPerWeek(cfg.recommendedSessionsPerWeek);
    setSelectedHoursPerWeek(cfg.expectedHoursPerWeek);

    const pricing = pricingByCourseId.get(course.id);
    if (pricing && isPricingOptionCheckoutReady(pricing, 'one_time')) {
      setSelectedPlan('one_time');
    } else if (pricing) {
      const mode = computeEffectiveMonthlyMode(pricing);
      setSelectedPlan(mode);
    } else {
      setSelectedPlan('one_time');
    }
  };

  const handleAddChildSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    setSavingChild(true);
    try {
      const newId = await createParentChildProfile(platformUser, {
        fullName: childForm.fullName,
        age: childForm.age,
        grade: childForm.grade,
        curriculumFrameworkId: childForm.curriculumFrameworkId,
        school: childForm.school,
        subjects: [Subject.TECHNOLOGY, Subject.MATHEMATICS],
        learningGoals: childForm.learningGoals,
      });
      setSelectedChildId(newId);
      setAddChildOpen(false);
      setChildForm({
        fullName: '',
        age: '',
        grade: 'Primary 5',
        curriculumFrameworkId: defaultFw,
        school: '',
        learningGoals: '',
      });
      setStatusBanner({
        type: 'success',
        text: 'Child profile added! Select a programme below to enrol them.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to add child profile.',
      });
    } finally {
      setSavingChild(false);
    }
  };

  const selectedCoursePricing = checkoutCourse
    ? pricingByCourseId.get(checkoutCourse.id) || null
    : null;

  const existingActiveEnrollment = useMemo(() => {
    if (!activeChild || !checkoutCourse) return null;
    return (
      enrollments.find(
        (e) =>
          e.studentId === activeChild.id &&
          e.courseId === checkoutCourse.id &&
          (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
      ) ?? null
    );
  }, [activeChild, checkoutCourse, enrollments]);

  const isDuplicateActiveEnrolment = Boolean(existingActiveEnrollment);

  const previewTemplateMatch = useMemo(() => {
    if (!checkoutCourse) return null;
    const exact = findMatchingCurriculumTemplate(
      templates,
      checkoutCourse.id,
      selectedLevel,
      selectedFramework
    );
    if (exact.template) {
      return { template: exact.template, matchReason: exact.matchReason, isExact: true };
    }
    const fallback =
      templates.find(
        (t) =>
          t.status === 'active' &&
          t.courseId === checkoutCourse.id &&
          (t.frameworkId === selectedFramework || t.frameworkId === 'universal')
      ) ??
      templates.find((t) => t.status === 'active' && t.courseId === checkoutCourse.id) ??
      null;
    if (fallback) {
      return {
        template: fallback,
        matchReason: `Adapted from ${checkoutCourse.title} (${fallback.gradeOrLevel}) syllabus for ${selectedLevel}.`,
        isExact: false,
      };
    }
    return { template: null, matchReason: exact.matchReason, isExact: false };
  }, [checkoutCourse, templates, selectedLevel, selectedFramework]);

  const generatedPreviewPlan = useMemo(() => {
    if (!checkoutCourse || !previewTemplateMatch?.template) return null;
    return generateIndividualizedCurriculumPlan({
      course: checkoutCourse,
      template: previewTemplateMatch.template,
      durationMonths: selectedDurationMonths,
      startDateIso: isValidIsoDate(selectedStartDateIso)
        ? selectedStartDateIso
        : todayIsoDate(),
      sessionsPerWeek: selectedSessionsPerWeek,
      hoursPerWeek: selectedHoursPerWeek,
    });
  }, [
    checkoutCourse,
    previewTemplateMatch,
    selectedDurationMonths,
    selectedStartDateIso,
    selectedSessionsPerWeek,
    selectedHoursPerWeek,
  ]);

  const checkoutOptionReady = isPricingOptionCheckoutReady(
    selectedCoursePricing,
    selectedPlan
  );

  const selectedCourseClosed = Boolean(
    selectedCoursePricing && selectedCoursePricing.isOpenForEnrolment === false
  );

  const hasConfiguredPaidPricing = Boolean(
    selectedCoursePricing &&
      selectedCoursePricing.isOpenForEnrolment &&
      selectedCoursePricing.pricingStatus === 'configured' &&
      (isPricingOptionCheckoutReady(selectedCoursePricing, 'one_time') ||
        isPricingOptionCheckoutReady(
          selectedCoursePricing,
          computeEffectiveMonthlyMode(selectedCoursePricing)
        ))
  );

  const computedSummary = useMemo(() => {
    if (!selectedCoursePricing) return null;
    const regFee = isFeeConfigured(selectedCoursePricing.registrationFee)
      ? selectedCoursePricing.registrationFee
      : 0;

    if (selectedPlan === 'one_time') {
      const base = isFeeConfigured(selectedCoursePricing.oneTimeAmount)
        ? selectedCoursePricing.oneTimeAmount
        : null;
      return {
        baseAmount: base,
        regFee,
        dueToday: base !== null ? Math.round((base + regFee) * 100) / 100 : null,
        nextPaymentIso: '',
        totalProgrammeAmount:
          base !== null ? Math.round((base + regFee) * 100) / 100 : null,
        instalmentCount: 1,
      };
    }

    const monthly = isFeeConfigured(selectedCoursePricing.monthlyAmount)
      ? selectedCoursePricing.monthlyAmount
      : null;
    const instCount =
      selectedPlan === 'fixed_instalments'
        ? selectedCoursePricing.instalmentCount ?? 3
        : null;
    const nextPaymentIso = computeNextBillingDateIso(
      selectedCoursePricing.billingStartRule,
      selectedCoursePricing.billingCycleDays
    );
    return {
      baseAmount: monthly,
      regFee,
      dueToday: monthly !== null ? Math.round((monthly + regFee) * 100) / 100 : null,
      nextPaymentIso,
      totalProgrammeAmount:
        monthly !== null && instCount !== null
          ? Math.round((monthly * instCount + regFee) * 100) / 100
          : null,
      instalmentCount: instCount,
    };
  }, [selectedCoursePricing, selectedPlan]);

  const handleStartCheckout = async () => {
    if (!checkoutCourse || !activeChild || !selectedCoursePricing) return;
    setStatusBanner(null);
    setStartingCheckout(true);
    try {
      const res = await initiateParentCheckout({
        firebaseUser,
        parentUser: platformUser,
        student: activeChild,
        course: checkoutCourse,
        pricing: selectedCoursePricing,
        selectedPlanType: selectedPlan,
        kind: selectedPlan === 'one_time' ? 'one_time' : 'initial_monthly',
        gradeOrLevel: selectedLevel,
        frameworkId: selectedFramework,
        durationMonths: selectedDurationMonths,
        startDateIso: selectedStartDateIso,
        sessionsPerWeek: selectedSessionsPerWeek,
        hoursPerWeek: selectedHoursPerWeek,
      });
      setCheckoutSession(res);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to start payment checkout.',
      });
    } finally {
      setStartingCheckout(false);
    }
  };

  const handleVerifySessionNow = async () => {
    if (!checkoutSession) return;
    setVerifyingSession(true);
    setStatusBanner(null);
    try {
      const outcome = await verifyAndFinalizeCheckout({
        firebaseUser,
        parentUser: platformUser,
        reference: checkoutSession.reference,
        students: linkedStudents,
        courses,
        pricingList,
        templates,
        existingEnrollments: enrollments,
        requestedGradeOrLevel: selectedLevel,
        requestedFrameworkId: selectedFramework,
        requestedDurationMonths: selectedDurationMonths,
        requestedStartDateIso: selectedStartDateIso,
        requestedSessionsPerWeek: selectedSessionsPerWeek,
        requestedHoursPerWeek: selectedHoursPerWeek,
      });
      if (outcome.verified) {
        setStatusBanner({ type: 'success', text: outcome.message });
        setCheckoutCourse(null);
        setCheckoutSession(null);
        onEnrolmentCompleted(outcome.enrolmentId);
      } else {
        setStatusBanner({ type: 'warning', text: outcome.message });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Verification could not complete.',
      });
    } finally {
      setVerifyingSession(false);
    }
  };

  const handleDirectEnrol = async () => {
    if (!checkoutCourse || !activeChild) return;
    setDirectEnrolling(true);
    setStatusBanner(null);
    try {
      const outcome = await enrolParentChildDirect({
        parentUser: platformUser,
        student: activeChild,
        course: checkoutCourse,
        pricing: selectedCoursePricing,
        templates,
        existingEnrollments: enrollments,
        gradeOrLevel: selectedLevel,
        frameworkId: selectedFramework,
        durationMonths: selectedDurationMonths,
        startDateIso: selectedStartDateIso,
        sessionsPerWeek: selectedSessionsPerWeek,
        hoursPerWeek: selectedHoursPerWeek,
      });
      setStatusBanner({ type: 'success', text: outcome.message });
      setCheckoutCourse(null);
      setCheckoutSession(null);
      onEnrolmentCompleted(outcome.enrolmentId);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to complete enrolment.',
      });
    } finally {
      setDirectEnrolling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`${NAVY_PANEL_CLASS} p-4 sm:p-6 relative overflow-hidden`}>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#6D28D9]/30 blur-3xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
              <GraduationCap className="w-4 h-4 text-[#F97316]" />
              <span>Online Programme Enrolment</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Enrol Your Child in ZetaHub Acad Programmes
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Browse technology and academic courses, inspect structured weekly schemes of work, choose a one-time or monthly payment arrangement, and activate learning immediately upon payment verification.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setAddChildOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-4 py-2 w-full sm:w-auto text-xs sm:text-sm font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl shadow-sm transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Add Child Profile
            </button>
          </div>
        </div>
      </div>

      {/* Child Context Selector Bar */}
      <div className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
        <div className="flex items-center gap-3 min-w-0">
          <Sparkles className="w-5 h-5 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
              Enrolling Child
            </p>
            <p className="text-sm font-bold text-[#172033] dark:text-white truncate">
              {activeChild
                ? `${activeChild.fullName} · ${activeChild.grade || 'Level not set'}`
                : 'No child profile linked yet — click Add Child Profile to get started'}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {linkedStudents.length > 0 && (
            <select
              value={activeChild?.id || ''}
              onChange={(e) => setSelectedChildId(e.target.value)}
              aria-label="Select child to enrol"
              className={`${FILTER_INPUT_CLASS} w-full sm:w-auto`}
            >
              {linkedStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.grade || 'Student'})
                </option>
              ))}
            </select>
          )}
          {!gatewayReady && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Online payment gateway awaiting admin setup
            </span>
          )}
        </div>
      </div>

      {statusBanner && (
        <div
          role={statusBanner.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : statusBanner.type === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* Programme Filters */}
      <div className={`${CARD_CLASS} p-4 flex flex-col md:flex-row md:items-center gap-3`}>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search programmes by name, skill, or subject..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
        <select
          value={divisionFilter}
          onChange={(e) => {
            setDivisionFilter(e.target.value as 'all' | CourseDivision);
            setCategoryFilter('all');
          }}
          className={FILTER_INPUT_CLASS}
        >
          <option value="all">All Divisions</option>
          <option value="technology">Technology &amp; Digital Skills</option>
          <option value="academic">Academic Subjects</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className={FILTER_INPUT_CLASS}
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Programme Grid */}
      {filteredCourses.length === 0 ? (
        <div className={`${CARD_CLASS} p-10 text-center text-sm text-slate-500 dark:text-slate-400`}>
          No active programmes match your current search or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCourses.map((course) => {
            const pricing = pricingByCourseId.get(course.id);
            const visual = getCourseCategoryAsset(course.division, course.category);
            const matchedEnrollment = activeChild
              ? enrollments.find(
                  (e) =>
                    e.studentId === activeChild.id &&
                    e.courseId === course.id &&
                    (e.status === EnrollmentStatus.ACTIVE ||
                      e.status === EnrollmentStatus.PAUSED)
                ) ?? null
              : null;
            const alreadyEnrolled = Boolean(matchedEnrollment);
            const hasOneTime = isPricingOptionCheckoutReady(pricing, 'one_time');
            const hasMonthly =
              isPricingOptionCheckoutReady(pricing, 'monthly_recurring') ||
              isPricingOptionCheckoutReady(pricing, 'fixed_instalments');
            const isExplicitlyClosed = Boolean(
              pricing && pricing.isOpenForEnrolment === false
            );
            const isOpen = !isExplicitlyClosed;
            const hasAnyPrice = hasOneTime || hasMonthly;

            return (
              <div
                key={course.id}
                className={`${ELEVATED_CARD_CLASS} overflow-hidden flex flex-col justify-between`}
              >
                <div>
                  <div
                    className={`relative h-36 bg-gradient-to-br ${visual.fallbackGradient} overflow-hidden`}
                  >
                    <img
                      src={visual.src}
                      alt={course.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/85 via-[#172033]/25 to-transparent" />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-[#172033]/80 text-[#FDBA74] border border-white/15">
                        {course.division === 'technology' ? 'Technology' : 'Academic'}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-black/50 text-slate-200">
                        {pricing?.durationLabel || `${course.defaultDurationWeeks} Weeks`}
                      </span>
                    </div>
                    <p className="absolute bottom-3 left-3 right-3 text-base font-bold text-white leading-snug line-clamp-2">
                      {course.title}
                    </p>
                  </div>

                  <div className="p-4 space-y-3">
                    <p className="text-[11px] font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                      {course.category}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {course.description}
                    </p>

                    <div className={`${SUBTLE_SURFACE_CLASS} p-3 space-y-1.5`}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">One-Time Fee</span>
                        <span className="font-bold font-mono text-[#172033] dark:text-white">
                          {hasOneTime && pricing
                            ? formatProgrammeFee(pricing.oneTimeAmount, pricing.currency)
                            : 'Tuition TBA / Direct'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          {pricing?.monthlyMode === 'fixed_instalments' &&
                          pricing.instalmentCount
                            ? `Monthly (${pricing.instalmentCount}x)`
                            : 'Monthly Plan'}
                        </span>
                        <span className="font-bold font-mono text-[#6D28D9] dark:text-[#C4B5FD]">
                          {hasMonthly && pricing
                            ? formatProgrammeFee(pricing.monthlyAmount, pricing.currency)
                            : 'Tuition TBA / Direct'}
                        </span>
                      </div>
                      {pricing && isFeeConfigured(pricing.registrationFee) && (
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/70 dark:border-white/10">
                          <span className="text-slate-500 dark:text-slate-400">
                            Registration Fee
                          </span>
                          <span className="font-mono text-slate-700 dark:text-slate-200">
                            {formatProgrammeFee(pricing.registrationFee, pricing.currency)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-1 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    {alreadyEnrolled ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        {activeChild?.fullName} enrolled
                      </span>
                    ) : !isOpen ? (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                        Enrolment closed
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        {hasAnyPrice ? 'Open · Online Checkout' : 'Open · Instant Scheme Setup'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col min-[380px]:flex-row items-stretch min-[380px]:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (alreadyEnrolled && matchedEnrollment && onOpenEnrolledScheme) {
                          onOpenEnrolledScheme(matchedEnrollment.id);
                        } else {
                          handleOpenEnrolModal(course, true);
                        }
                      }}
                      className={`${SECONDARY_BTN_CLASS} flex-1`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {alreadyEnrolled ? 'View Course & Scheme' : 'Course & Scheme'}
                    </button>

                    {!alreadyEnrolled && (
                      <button
                        type="button"
                        onClick={() => handleOpenEnrolModal(course, false)}
                        className={`${isOpen ? ACCENT_BTN_CLASS : SECONDARY_BTN_CLASS} flex-1`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        {isOpen ? 'Enrol Now' : 'View Details'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Child Modal */}
      {addChildOpen && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-lg p-4 sm:p-6 space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#172033] dark:text-white flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#6D28D9] shrink-0" />
                Add Child Profile
              </h2>
              <button
                type="button"
                onClick={() => setAddChildOpen(false)}
                aria-label="Close Add Child dialog"
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddChildSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Child&apos;s Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={childForm.fullName}
                  onChange={(e) =>
                    setChildForm((f) => ({ ...f, fullName: e.target.value }))
                  }
                  placeholder="e.g., Amara Okafor"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Age (optional)
                  </label>
                  <input
                    type="text"
                    value={childForm.age}
                    onChange={(e) =>
                      setChildForm((f) => ({ ...f, age: e.target.value }))
                    }
                    placeholder="e.g., 10"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Grade / Class Level *
                  </label>
                  <select
                    value={childForm.grade}
                    onChange={(e) =>
                      setChildForm((f) => ({ ...f, grade: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  >
                    {ACADEMIC_GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Curriculum System *
                  </label>
                  <select
                    value={childForm.curriculumFrameworkId}
                    onChange={(e) =>
                      setChildForm((f) => ({
                        ...f,
                        curriculumFrameworkId: e.target.value as CurriculumFrameworkId,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                      <option key={fw.id} value={fw.id}>
                        {fw.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Current School (optional)
                  </label>
                  <input
                    type="text"
                    value={childForm.school}
                    onChange={(e) =>
                      setChildForm((f) => ({ ...f, school: e.target.value }))
                    }
                    placeholder="School name"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Learning Goals (optional)
                </label>
                <textarea
                  rows={2}
                  value={childForm.learningGoals}
                  onChange={(e) =>
                    setChildForm((f) => ({ ...f, learningGoals: e.target.value }))
                  }
                  placeholder="Coding confidence, exam prep, STEM enrichment..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddChildOpen(false)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingChild}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
                >
                  <Plus className="w-4 h-4" />
                  {savingChild ? 'Adding Child...' : 'Save Child Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Programme Inspection & Online Checkout Modal */}
      {checkoutCourse && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-2xl p-4 sm:p-6 space-y-5`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                  {checkoutCourse.division === 'technology'
                    ? 'Technology & Digital Skills'
                    : 'Academic Subject'}{' '}
                  · {checkoutCourse.category}
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-[#172033] dark:text-white mt-0.5">
                  {checkoutCourse.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCheckoutCourse(null);
                  setCheckoutSession(null);
                }}
                aria-label="Close programme details"
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {checkoutCourse.description}
            </p>

            {/* Enrolling Child + Level + Curriculum Framework */}
            <div className={`${SUBTLE_SURFACE_CLASS} p-3.5 sm:p-4 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  1. Student &amp; Academic Alignment
                </span>
                <button
                  type="button"
                  onClick={() => setAddChildOpen(true)}
                  className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1 min-h-[36px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add another child
                </button>
              </div>

              {linkedStudents.length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200">
                  Please add your child&apos;s profile before starting online enrolment.
                </div>
              ) : (
                <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Child
                    </label>
                    <select
                      value={activeChild?.id || ''}
                      onChange={(e) => setSelectedChildId(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {linkedStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Programme Level / Grade
                    </label>
                    <select
                      value={selectedLevel}
                      onChange={(e) => setSelectedLevel(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {(checkoutCourse.division === 'technology'
                        ? TECH_SKILL_LEVELS
                        : ACADEMIC_GRADES
                      ).map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Curriculum Framework
                    </label>
                    <select
                      value={selectedFramework}
                      onChange={(e) =>
                        setSelectedFramework(e.target.value as CurriculumFrameworkId)
                      }
                      className={INPUT_CLASS}
                    >
                      {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                        <option key={fw.id} value={fw.id}>
                          {fw.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Learning Duration
                    </label>
                    <select
                      value={selectedDurationMonths}
                      onChange={(e) => setSelectedDurationMonths(Number(e.target.value) || 3)}
                      className={INPUT_CLASS}
                    >
                      {getCourseDurationConfig(checkoutCourse).availableDurationMonths.map(
                        (m) => (
                          <option key={m} value={m}>
                            {m} Months
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Preferred Start Date
                    </label>
                    <input
                      type="date"
                      value={selectedStartDateIso}
                      onChange={(e) => setSelectedStartDateIso(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Weekly Pace
                    </label>
                    <select
                      value={selectedSessionsPerWeek}
                      onChange={(e) => {
                        const spw = Number(e.target.value) || 2;
                        setSelectedSessionsPerWeek(spw);
                        setSelectedHoursPerWeek(Number((spw * 1.5).toFixed(1)));
                      }}
                      className={INPUT_CLASS}
                    >
                      {[1, 2, 3, 4, 5].map((spw) => (
                        <option key={spw} value={spw}>
                          {spw} {spw === 1 ? 'session' : 'sessions'}/wk (~{(spw * 1.5).toFixed(1)}h)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#4C1D95] dark:text-[#C4B5FD]">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    Course Syllabus &amp; {selectedDurationMonths}-Month Weekly Scheme
                  </span>
                  {isValidIsoDate(selectedStartDateIso) && (
                    <span className="font-mono text-[11px]">
                      {selectedStartDateIso} -&gt;{' '}
                      {generatedPreviewPlan?.expectedCompletionDateIso ??
                        addMonthsIso(selectedStartDateIso, selectedDurationMonths)}
                    </span>
                  )}
                </div>

                {previewTemplateMatch?.template ? (
                  <div className="space-y-3">
                    {!previewTemplateMatch.isExact && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {previewTemplateMatch.matchReason}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-white dark:bg-[#171E35] border border-slate-200/80 dark:border-white/10 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                          Learning Objectives
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {previewTemplateMatch.template.learningObjectives}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-[#171E35] border border-slate-200/80 dark:border-white/10 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                          Expected Outcomes
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {previewTemplateMatch.template.expectedOutcomes}
                        </p>
                      </div>
                    </div>

                    {generatedPreviewPlan && generatedPreviewPlan.modules.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Curriculum Modules ({generatedPreviewPlan.modules.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {generatedPreviewPlan.modules.map((m, idx) => (
                            <span
                              key={m.moduleId}
                              className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#4C1D95] dark:text-[#DDD6FE]"
                            >
                              {idx + 1}. {m.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {generatedPreviewPlan && generatedPreviewPlan.topics.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Weekly Scheme of Work ({generatedPreviewPlan.topics.length} Topics)
                          </p>
                          <button
                            type="button"
                            onClick={() => setSchemePreviewExpanded((prev) => !prev)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                          >
                            {schemePreviewExpanded ? (
                              <>
                                Collapse Plan <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                View Full Weekly Scheme <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </div>

                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {(schemePreviewExpanded
                            ? generatedPreviewPlan.topics
                            : generatedPreviewPlan.topics.slice(0, 4)
                          ).map((topic) => (
                            <div
                              key={topic.topicId}
                              className="p-2.5 rounded-xl bg-white dark:bg-[#171E35] border border-slate-200/80 dark:border-white/10 text-xs space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                                  Week {topic.weekNumber} · {topic.moduleTitle}
                                </span>
                                {topic.targetDateIso && (
                                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                    {topic.targetDateIso}
                                  </span>
                                )}
                              </div>
                              <p className="font-semibold text-[#172033] dark:text-white">
                                {topic.title}
                              </p>
                              {topic.subtopics.length > 0 && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {topic.subtopics.join(' · ')}
                                </p>
                              )}
                              {(topic.practicalActivities || topic.projects || topic.assessmentTasks) && (
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                  {topic.projects
                                    ? `Project: ${topic.projects}`
                                    : topic.assessmentTasks
                                      ? `Assessment: ${topic.assessmentTasks}`
                                      : `Activity: ${topic.practicalActivities}`}
                                </p>
                              )}
                            </div>
                          ))}
                          {!schemePreviewExpanded && generatedPreviewPlan.topics.length > 4 && (
                            <button
                              type="button"
                              onClick={() => setSchemePreviewExpanded(true)}
                              className="w-full py-2 rounded-xl border border-dashed border-[#6D28D9]/35 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:bg-[#F3E8FF]/60 dark:hover:bg-[#6D28D9]/15 transition-colors"
                            >
                              Show all {generatedPreviewPlan.topics.length} weeks of curriculum
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    An individualized learning scheme covering {selectedDurationMonths} months ({selectedSessionsPerWeek}x/week) will be attached upon enrolment.
                  </p>
                )}
              </div>
            </div>

            {/* Section 2: Enrolment / Payment Option */}
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                2. Enrolment &amp; Tuition Arrangement
              </p>

              {selectedCourseClosed ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-sm text-amber-800 dark:text-amber-200">
                  Online enrolment is currently closed for this programme by the administrator.
                </div>
              ) : !hasConfiguredPaidPricing ? (
                <div className={`${LAVENDER_PANEL_CLASS} p-4 text-xs sm:text-sm space-y-1.5`}>
                  <p className="font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
                    Open Enrolment · Instant Curriculum &amp; Scheme Activation
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    No upfront online checkout fee is required right now for this programme. Click{' '}
                    <strong>Enrol Now &amp; View Scheme</strong> below to enrol{' '}
                    <strong>{activeChild?.fullName || 'your child'}</strong> immediately and view their full {selectedDurationMonths}-month curriculum and weekly scheme of work.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* One-Time Option */}
                  <button
                    type="button"
                    disabled={!isPricingOptionCheckoutReady(selectedCoursePricing, 'one_time')}
                    onClick={() => setSelectedPlan('one_time')}
                    className={`text-left p-4 rounded-xl border transition-all disabled:opacity-50 ${
                      selectedPlan === 'one_time'
                        ? 'border-[#6D28D9] bg-[#F3E8FF]/60 dark:bg-[#6D28D9]/20 ring-2 ring-[#6D28D9]/25'
                        : 'border-slate-200 dark:border-white/10 hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#172033] dark:text-white">
                      One-Time Full Payment
                    </p>
                    <p className="text-lg font-bold font-mono text-[#6D28D9] dark:text-[#C4B5FD] mt-1">
                      {isPricingOptionCheckoutReady(selectedCoursePricing, 'one_time') &&
                      selectedCoursePricing
                        ? formatProgrammeFee(
                            selectedCoursePricing.oneTimeAmount,
                            selectedCoursePricing.currency
                          )
                        : 'Not enabled'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Settle full programme tuition once; zero future instalments.
                    </p>
                  </button>

                  {/* Monthly Option */}
                  {selectedCoursePricing &&
                    (() => {
                      const monthlyMode = computeEffectiveMonthlyMode(selectedCoursePricing);
                      const monthlyReady = isPricingOptionCheckoutReady(
                        selectedCoursePricing,
                        monthlyMode
                      );
                      return (
                        <button
                          type="button"
                          disabled={!monthlyReady}
                          onClick={() => setSelectedPlan(monthlyMode)}
                          className={`text-left p-4 rounded-xl border transition-all disabled:opacity-50 ${
                            selectedPlan !== 'one_time'
                              ? 'border-[#6D28D9] bg-[#F3E8FF]/60 dark:bg-[#6D28D9]/20 ring-2 ring-[#6D28D9]/25'
                              : 'border-slate-200 dark:border-white/10 hover:border-[#6D28D9]/40'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#172033] dark:text-white">
                            {monthlyMode === 'fixed_instalments'
                              ? `Fixed Monthly Instalments (${selectedCoursePricing.instalmentCount ?? '-'} months)`
                              : 'Monthly Recurring Subscription'}
                          </p>
                          <p className="text-lg font-bold font-mono text-[#6D28D9] dark:text-[#C4B5FD] mt-1">
                            {monthlyReady
                              ? `${formatProgrammeFee(
                                  selectedCoursePricing.monthlyAmount,
                                  selectedCoursePricing.currency
                                )} / mo`
                              : 'Not enabled'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {monthlyMode === 'fixed_instalments'
                              ? 'Grandfathered fixed monthly schedule until balance reaches zero.'
                              : 'Billed each monthly cycle at your locked enrolment rate.'}
                          </p>
                        </button>
                      );
                    })()}
                </div>
              )}

              {/* Clear Pre-Payment Breakdown */}
              {hasConfiguredPaidPricing && selectedCoursePricing && computedSummary && checkoutOptionReady && (
                <div className={`${LAVENDER_PANEL_CLASS} p-4 space-y-2 text-xs`}>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-300">
                      Tuition ({selectedPlan === 'one_time' ? 'One-Time' : 'First Month'})
                    </span>
                    <span className="font-mono font-semibold text-[#172033] dark:text-white">
                      {formatProgrammeFee(
                        computedSummary.baseAmount,
                        selectedCoursePricing.currency
                      )}
                    </span>
                  </div>
                  {computedSummary.regFee > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">
                        One-Off Registration Fee
                      </span>
                      <span className="font-mono font-semibold text-[#172033] dark:text-white">
                        {formatProgrammeFee(
                          computedSummary.regFee,
                          selectedCoursePricing.currency
                        )}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-[#6D28D9]/15 dark:border-white/10 text-sm font-bold">
                    <span className="text-[#172033] dark:text-white">Due Today</span>
                    <span className="font-mono text-[#6D28D9] dark:text-[#C4B5FD]">
                      {formatProgrammeFee(
                        computedSummary.dueToday,
                        selectedCoursePricing.currency
                      )}
                    </span>
                  </div>
                  {computedSummary.nextPaymentIso && (
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5 text-[#F97316]" />
                        Next Billing Date (Locked Rate)
                      </span>
                      <span className="font-mono font-semibold">
                        {computedSummary.nextPaymentIso}
                      </span>
                    </div>
                  )}
                  {computedSummary.totalProgrammeAmount !== null &&
                    selectedPlan === 'fixed_instalments' && (
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                        <span>
                          Total Fixed Programme Cost ({computedSummary.instalmentCount}{' '}
                          instalments + reg fee)
                        </span>
                        <span className="font-mono font-semibold">
                          {formatProgrammeFee(
                            computedSummary.totalProgrammeAmount,
                            selectedCoursePricing.currency
                          )}
                        </span>
                      </div>
                    )}
                </div>
              )}
            </div>

            {isDuplicateActiveEnrolment && existingActiveEnrollment && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <span>
                  {activeChild?.fullName} is already enrolled in{' '}
                  <strong>{checkoutCourse.title}</strong>.
                </span>
                {onOpenEnrolledScheme && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = existingActiveEnrollment.id;
                      setCheckoutCourse(null);
                      onOpenEnrolledScheme(targetId);
                    }}
                    className={`${PRIMARY_BTN_CLASS} shrink-0`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Open Course &amp; Scheme
                  </button>
                )}
              </div>
            )}

            {/* Checkout Session Active Panel */}
            {checkoutSession ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1 text-emerald-900 dark:text-emerald-100">
                    <p className="font-bold text-sm">
                      Secure Checkout Session Ready ({checkoutSession.provider.toUpperCase()} ·{' '}
                      {checkoutSession.mode.toUpperCase()})
                    </p>
                    <p>
                      Reference:{' '}
                      <span className="font-mono font-semibold">{checkoutSession.reference}</span>{' '}
                      · Amount:{' '}
                      <span className="font-mono font-semibold">
                        {formatProgrammeFee(checkoutSession.amount, checkoutSession.currency)}
                      </span>
                    </p>
                    <p>
                      Complete payment on the hosted gateway page, then return or click{' '}
                      <strong>Verify Payment &amp; Enrol</strong> below. Enrolment is only
                      activated after server verification confirms payment success.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                  <a
                    href={checkoutSession.authorizationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open {checkoutSession.provider === 'paystack' ? 'Paystack' : 'Flutterwave'} Checkout
                  </a>
                  <button
                    type="button"
                    disabled={verifyingSession}
                    onClick={() => void handleVerifySessionNow()}
                    className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
                  >
                    <RefreshCw className={`w-4 h-4 ${verifyingSession ? 'animate-spin' : ''}`} />
                    {verifyingSession ? 'Verifying with Server...' : 'Verify Payment & Enrol'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {hasConfiguredPaidPricing
                    ? 'Fees are verified server-side and locked for this enrolment.'
                    : 'Individualized curriculum & weekly scheme generated upon enrolment.'}
                </span>
                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setCheckoutCourse(null)}
                    className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
                  >
                    Close
                  </button>
                  {!selectedCourseClosed && !isDuplicateActiveEnrolment && (
                    hasConfiguredPaidPricing ? (
                      <button
                        type="button"
                        disabled={
                          startingCheckout ||
                          !activeChild ||
                          !checkoutOptionReady ||
                          !gatewayReady
                        }
                        onClick={() => void handleStartCheckout()}
                        className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
                      >
                        <CreditCard className="w-4 h-4" />
                        {startingCheckout
                          ? 'Preparing Checkout...'
                          : !gatewayReady
                            ? 'Gateway Awaiting Setup'
                            : 'Proceed to Payment'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={directEnrolling || !activeChild}
                        onClick={() => void handleDirectEnrol()}
                        className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
                      >
                        <Sparkles className="w-4 h-4" />
                        {directEnrolling ? 'Enrolling & Preparing Scheme...' : 'Enrol Now & View Scheme'}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
