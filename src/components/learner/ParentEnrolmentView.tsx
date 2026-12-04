import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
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
  TECH_SKILL_LEVELS,
} from '../../lib/courseCatalogueData';
import { findMatchingCurriculumTemplate } from '../../lib/curriculumService';
import {
  computeEffectiveMonthlyMode,
  computeNextBillingDateIso,
  createParentChildProfile,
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
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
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
  onEnrolmentCompleted: () => void;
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
  const [selectedPlan, setSelectedPlan] =
    useState<SelectedCheckoutPlanType>('one_time');
  const [startingCheckout, setStartingCheckout] = useState(false);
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

  const handleOpenEnrolModal = (course: CatalogCourse) => {
    setStatusBanner(null);
    setCheckoutSession(null);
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

  const isDuplicateActiveEnrolment = useMemo(() => {
    if (!activeChild || !checkoutCourse) return false;
    return enrollments.some(
      (e) =>
        e.studentId === activeChild.id &&
        e.courseId === checkoutCourse.id &&
        (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
    );
  }, [activeChild, checkoutCourse, enrollments]);

  const previewTemplateMatch = useMemo(() => {
    if (!checkoutCourse) return null;
    return findMatchingCurriculumTemplate(
      templates,
      checkoutCourse.id,
      selectedLevel,
      selectedFramework
    );
  }, [checkoutCourse, templates, selectedLevel, selectedFramework]);

  const checkoutOptionReady = isPricingOptionCheckoutReady(
    selectedCoursePricing,
    selectedPlan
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
      });
      if (outcome.verified) {
        setStatusBanner({ type: 'success', text: outcome.message });
        setCheckoutCourse(null);
        setCheckoutSession(null);
        onEnrolmentCompleted();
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

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`${NAVY_PANEL_CLASS} p-5 sm:p-6 relative overflow-hidden`}>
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
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Enrol Your Child in ZetaHub Acad Programmes
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Browse technology and academic courses, inspect structured weekly schemes of work, choose a one-time or monthly payment arrangement, and activate learning immediately upon payment verification.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setAddChildOpen(true)}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl shadow-sm transition-colors whitespace-nowrap"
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

        <div className="flex flex-wrap items-center gap-2.5">
          {linkedStudents.length > 0 && (
            <select
              value={activeChild?.id || ''}
              onChange={(e) => setSelectedChildId(e.target.value)}
              aria-label="Select child to enrol"
              className={FILTER_INPUT_CLASS}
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
              <Lock className="w-3.5 h-3.5" />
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
            const alreadyEnrolled = Boolean(
              activeChild &&
                enrollments.some(
                  (e) =>
                    e.studentId === activeChild.id &&
                    e.courseId === course.id &&
                    (e.status === EnrollmentStatus.ACTIVE ||
                      e.status === EnrollmentStatus.PAUSED)
                )
            );
            const hasOneTime = isPricingOptionCheckoutReady(pricing, 'one_time');
            const hasMonthly =
              isPricingOptionCheckoutReady(pricing, 'monthly_recurring') ||
              isPricingOptionCheckoutReady(pricing, 'fixed_instalments');
            const isOpen = Boolean(pricing?.isOpenForEnrolment);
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
                            : 'Price to be announced'}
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
                            : 'Price to be announced'}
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

                <div className="px-4 pb-4 pt-1 flex items-center justify-between gap-2">
                  {alreadyEnrolled ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      {activeChild?.fullName} enrolled
                    </span>
                  ) : !isOpen || !hasAnyPrice ? (
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      {!isOpen ? 'Enrolment closed' : 'Price to be announced'}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Instant curriculum setup
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenEnrolModal(course)}
                    className={
                      alreadyEnrolled || !isOpen || !hasAnyPrice
                        ? SECONDARY_BTN_CLASS
                        : ACCENT_BTN_CLASS
                    }
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {alreadyEnrolled
                      ? 'View Details'
                      : isOpen && hasAnyPrice
                        ? 'Enrol Child'
                        : 'Inspect'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Child Modal */}
      {addChildOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`${CARD_CLASS} w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4`}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#172033] dark:text-white flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#6D28D9]" />
                Add Child Profile
              </h2>
              <button
                type="button"
                onClick={() => setAddChildOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddChildOpen(false)}
                  className={SECONDARY_BTN_CLASS}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingChild}
                  className={PRIMARY_BTN_CLASS}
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
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`${CARD_CLASS} w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 space-y-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
                  {checkoutCourse.division === 'technology'
                    ? 'Technology & Digital Skills'
                    : 'Academic Subject'}{' '}
                  · {checkoutCourse.category}
                </p>
                <h2 className="text-xl font-bold text-[#172033] dark:text-white mt-0.5">
                  {checkoutCourse.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCheckoutCourse(null);
                  setCheckoutSession(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {checkoutCourse.description}
            </p>

            {/* Enrolling Child + Level + Curriculum Framework */}
            <div className={`${SUBTLE_SURFACE_CLASS} p-4 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  1. Student &amp; Academic Alignment
                </span>
                <button
                  type="button"
                  onClick={() => setAddChildOpen(true)}
                  className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1"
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
              )}

              {previewTemplateMatch?.template && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] dark:text-[#C4B5FD]">
                    <Layers className="w-3.5 h-3.5" />
                    Auto-Assigned Scheme Preview ({previewTemplateMatch.template.termOrDuration})
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {previewTemplateMatch.template.learningObjectives}
                  </p>
                  {previewTemplateMatch.template.modules.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {previewTemplateMatch.template.modules.slice(0, 4).map((m) => (
                        <span
                          key={m.moduleId}
                          className="px-2 py-0.5 text-[11px] rounded bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#4C1D95] dark:text-[#DDD6FE]"
                        >
                          {m.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Payment Option Picker */}
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                2. Select Payment Arrangement
              </p>

              {!selectedCoursePricing || !selectedCoursePricing.isOpenForEnrolment ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-sm text-amber-800 dark:text-amber-200">
                  {selectedCoursePricing
                    ? 'Online enrolment is currently closed for this programme.'
                    : 'Price to be announced. Online checkout unlocks once the administrator configures programme fees.'}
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
                      {isPricingOptionCheckoutReady(selectedCoursePricing, 'one_time')
                        ? formatProgrammeFee(
                            selectedCoursePricing.oneTimeAmount,
                            selectedCoursePricing.currency
                          )
                        : 'Price to be announced'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Settle full programme tuition once; zero future instalments.
                    </p>
                  </button>

                  {/* Monthly Option */}
                  {(() => {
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
                            : 'Price to be announced'}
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
              {selectedCoursePricing && computedSummary && checkoutOptionReady && (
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

            {isDuplicateActiveEnrolment && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200">
                {activeChild?.fullName} already has an active enrolment in{' '}
                <strong>{checkoutCourse.title}</strong>. Manage ongoing monthly payments in
                the Payments &amp; Receipts tab.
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
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={checkoutSession.authorizationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={ACCENT_BTN_CLASS}
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open {checkoutSession.provider === 'paystack' ? 'Paystack' : 'Flutterwave'} Checkout
                  </a>
                  <button
                    type="button"
                    disabled={verifyingSession}
                    onClick={() => void handleVerifySessionNow()}
                    className={PRIMARY_BTN_CLASS}
                  >
                    <RefreshCw className={`w-4 h-4 ${verifyingSession ? 'animate-spin' : ''}`} />
                    {verifyingSession ? 'Verifying with Server...' : 'Verify Payment & Enrol'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Fees are verified server-side and locked for this enrolment.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutCourse(null)}
                    className={SECONDARY_BTN_CLASS}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={
                      startingCheckout ||
                      !activeChild ||
                      !checkoutOptionReady ||
                      !gatewayReady ||
                      isDuplicateActiveEnrolment
                    }
                    onClick={() => void handleStartCheckout()}
                    className={ACCENT_BTN_CLASS}
                  >
                    <CreditCard className="w-4 h-4" />
                    {startingCheckout
                      ? 'Preparing Checkout...'
                      : !gatewayReady
                        ? 'Gateway Awaiting Setup'
                        : 'Proceed to Payment'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
