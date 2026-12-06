import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { fetchActiveAdminUidsBestEffort, todayIsoDate } from './firestoreService';
import { getCourseDurationConfig } from './courseCatalogueData';
import {
  generateIndividualizedCurriculumPlan,
  isValidIsoDate,
} from './curriculumGenerator';
import { findMatchingCurriculumTemplate } from './curriculumService';
import { createStaffNotificationBestEffort, recordAuditLog } from './platformService';
import {
  AcademicGradeLevel,
  BLUEPRINT_LIMITS,
  CurriculumFrameworkId,
  EnrollmentStatus,
  isFeeConfigured,
  PlatformRole,
  Subject,
  type BillingStartRule,
  type CatalogCourse,
  type CurriculumTemplate,
  type MonthlyPaymentMode,
  type PaymentAgreement,
  type PaymentArrangementType,
  type PaymentCurrency,
  type PaymentGatewayConfig,
  type PaymentGatewayProvider,
  type PaymentNotification,
  type PaymentTransaction,
  type PaymentTransactionKind,
  type PaymentTransactionStatus,
  type PlatformUser,
  type PricingHistoryRecord,
  type ProgrammePricing,
  type SelectedCheckoutPlanType,
  type Student,
  type StudentEnrollment,
} from '../types/teaching';

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

async function getIdTokenOrThrow(user: User): Promise<string> {
  const token = await user.getIdToken();
  if (!token) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  return token;
}

export function computeNextBillingDateIso(
  rule: BillingStartRule,
  cycleDays: number = 30,
  fromDate: Date = new Date()
): string {
  const safeDays = Math.max(1, Math.min(365, Math.round(cycleDays || 30)));
  if (rule === 'first_of_next_month') {
    const nextMonth = new Date(fromDate.getFullYear(), fromDate.getMonth() + 1, 1);
    const y = nextMonth.getFullYear();
    const m = String(nextMonth.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  }
  const target = new Date(fromDate.getTime());
  target.setDate(target.getDate() + safeDays);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeEffectiveMonthlyMode(
  pricing: ProgrammePricing
): MonthlyPaymentMode {
  if (pricing.paymentArrangement === 'fixed_instalments') return 'fixed_instalments';
  if (pricing.paymentArrangement === 'monthly_recurring') return 'monthly_recurring';
  return pricing.monthlyMode === 'fixed_instalments'
    ? 'fixed_instalments'
    : 'monthly_recurring';
}

// --- Live Firestore Subscriptions ---

export function subscribeProgrammePricing(
  onData: (items: ProgrammePricing[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'programmePricing'), where('visibility', '==', 'catalog')),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ProgrammePricing, 'id'>) }))
        .sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'programmePricing');
    }
  );
}

export function subscribePricingHistory(
  isOwnerUser: boolean,
  onData: (items: PricingHistoryRecord[]) => void,
  adminUid?: string,
  onError?: (msg: string) => void
): () => void {
  if (!isOwnerUser && !adminUid) {
    onData([]);
    return () => {};
  }
  const q = isOwnerUser
    ? query(collection(db, 'pricingHistory'))
    : query(collection(db, 'pricingHistory'), where('adminAccessUids', 'array-contains', adminUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PricingHistoryRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load pricing history: ${err.message}`
          : 'Unable to load pricing history.'
      );
    }
  );
}

export function subscribeParentPaymentAgreements(
  parentUid: string,
  onData: (items: PaymentAgreement[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'paymentAgreements'), where('parentUid', '==', parentUid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAgreement, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeAllPaymentAgreements(
  isOwnerUser: boolean,
  onData: (items: PaymentAgreement[]) => void,
  adminUid?: string,
  onError?: (msg: string) => void
): () => void {
  if (!isOwnerUser && !adminUid) {
    onData([]);
    return () => {};
  }
  const q = isOwnerUser
    ? query(collection(db, 'paymentAgreements'))
    : query(collection(db, 'paymentAgreements'), where('adminAccessUids', 'array-contains', adminUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAgreement, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load payment agreements: ${err.message}`
          : 'Unable to load payment agreements.'
      );
    }
  );
}

export function subscribeParentPaymentTransactions(
  parentUid: string,
  onData: (items: PaymentTransaction[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'paymentTransactions'), where('parentUid', '==', parentUid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentTransaction, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeAllPaymentTransactions(
  isOwnerUser: boolean,
  onData: (items: PaymentTransaction[]) => void,
  adminUid?: string,
  onError?: (msg: string) => void
): () => void {
  if (!isOwnerUser && !adminUid) {
    onData([]);
    return () => {};
  }
  const q = isOwnerUser
    ? query(collection(db, 'paymentTransactions'))
    : query(collection(db, 'paymentTransactions'), where('adminAccessUids', 'array-contains', adminUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentTransaction, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load payment transactions: ${err.message}`
          : 'Unable to load payment transactions.'
      );
    }
  );
}

export function subscribeParentPaymentNotifications(
  parentUid: string,
  onData: (items: PaymentNotification[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'paymentNotifications'), where('parentUid', '==', parentUid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentNotification, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribePaymentGatewayConfig(
  onData: (cfg: PaymentGatewayConfig | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'paymentGatewayConfig', 'active'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<PaymentGatewayConfig, 'id'>) });
    },
    () => onData(null)
  );
}

// --- Parent Child Profile Creation ---

export interface ParentChildInput {
  fullName: string;
  age?: string;
  grade: AcademicGradeLevel | string;
  curriculumFrameworkId: CurriculumFrameworkId;
  school?: string;
  subjects?: Subject[];
  learningGoals?: string;
}

export async function createParentChildProfile(
  parentUser: PlatformUser,
  input: ParentChildInput
): Promise<string> {
  const fullName = clampStr(input.fullName, BLUEPRINT_LIMITS.student.fullNameMax);
  if (!fullName) throw new Error("Child's full name is required.");
  const emailLower = (parentUser.email || '').trim().toLowerCase();
  if (!emailLower) throw new Error('A verified parent email is required.');

  const subjects: Subject[] =
    input.subjects && input.subjects.length > 0
      ? input.subjects.slice(0, 2)
      : [Subject.TECHNOLOGY, Subject.MATHEMATICS];

  const adminAccessUids = await fetchActiveAdminUidsBestEffort();
  const studentRef = doc(collection(db, 'students'));
  const childPayload: Record<string, unknown> = {
    teacherId: 'platform_owner',
    assignedTeacherIds: [],
    guardianEmails: [emailLower],
    authorizedEmails: [emailLower],
    learnerAccessUids: [parentUser.uid],
    ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
    fullName,
    subjects,
    age: clampStr(input.age, BLUEPRINT_LIMITS.student.ageMax),
    grade: clampStr(input.grade, BLUEPRINT_LIMITS.student.gradeMax) || 'Primary 5',
    curriculumFrameworkId: input.curriculumFrameworkId || CurriculumFrameworkId.NG_NERDC,
    school: clampStr(input.school, BLUEPRINT_LIMITS.student.schoolMax),
    guardianName: clampStr(parentUser.displayName, BLUEPRINT_LIMITS.student.guardianNameMax),
    learningGoals: clampStr(input.learningGoals, BLUEPRINT_LIMITS.student.learningGoalsMax),
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(studentRef, childPayload);
    const updatedLinked = Array.from(
      new Set([studentRef.id, ...(parentUser.linkedStudentIds || [])])
    ).slice(0, BLUEPRINT_LIMITS.platformUser.maxLinkedStudents);
    await updateDoc(doc(db, 'platformUsers', parentUser.uid), {
      linkedStudentIds: updatedLinked,
      updatedAt: serverTimestamp(),
    });
    await createStaffNotificationBestEffort({
      actorUid: parentUser.uid,
      actorEmail: parentUser.email,
      actorName: parentUser.displayName,
      actorRole: parentUser.role,
      category: 'child_profile_created',
      severity: 'info',
      actionStatus: 'info',
      title: `New child profile added: ${fullName}`,
      message: `${parentUser.displayName} (${parentUser.email}) created a prospective child profile for ${fullName} (${childPayload.grade}).`,
      targetType: 'student',
      targetId: studentRef.id,
    });
    return studentRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'students');
  }
}

// --- Admin Pricing & Gateway Management ---

export interface SaveProgrammePricingInput {
  courseTitle: string;
  currency: PaymentCurrency;
  oneTimeAmount: number | null;
  monthlyAmount: number | null;
  registrationFee: number | null;
  paymentArrangement: PaymentArrangementType;
  monthlyMode: MonthlyPaymentMode;
  instalmentCount: number | null;
  durationLabel: string;
  billingStartRule: BillingStartRule;
  billingCycleDays: number;
  billingScheduleNotes: string;
  isOpenForEnrolment: boolean;
  oneTimeEnabled: boolean;
  monthlyEnabled: boolean;
  reason?: string;
}

function normalizeNullableMoney(v: number | null | undefined): number | null {
  if (v === null || v === undefined || v === 0) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

function summarizePricingSnapshot(p: Partial<ProgrammePricing> | null): string {
  if (!p) return JSON.stringify({ pricingStatus: 'unconfigured' });
  return JSON.stringify({
    currency: p.currency ?? 'NGN',
    oneTimeAmount: p.oneTimeAmount ?? null,
    monthlyAmount: p.monthlyAmount ?? null,
    registrationFee: p.registrationFee ?? null,
    paymentArrangement: p.paymentArrangement ?? 'both',
    monthlyMode: p.monthlyMode ?? 'fixed_instalments',
    instalmentCount: p.instalmentCount ?? null,
    durationLabel: p.durationLabel ?? '',
    billingStartRule: p.billingStartRule ?? 'immediate',
    billingCycleDays: p.billingCycleDays ?? 30,
    isOpenForEnrolment: Boolean(p.isOpenForEnrolment),
    oneTimeEnabled: Boolean(p.oneTimeEnabled),
    monthlyEnabled: Boolean(p.monthlyEnabled),
  }).slice(0, BLUEPRINT_LIMITS.pricingHistory.snapshotJsonMax);
}

export async function saveProgrammePricing(params: {
  owner: PlatformUser;
  course: CatalogCourse;
  existingPricing: ProgrammePricing | null;
  input: SaveProgrammePricingInput;
}): Promise<void> {
  const { owner, course, existingPricing, input } = params;
  const courseTitle =
    clampStr(input.courseTitle, BLUEPRINT_LIMITS.programmePricing.courseTitleMax) ||
    course.title;
  const oneTimeAmount = normalizeNullableMoney(input.oneTimeAmount);
  const monthlyAmount = normalizeNullableMoney(input.monthlyAmount);
  const registrationFee = normalizeNullableMoney(input.registrationFee);
  const effectiveMonthlyMode =
    input.paymentArrangement === 'fixed_instalments'
      ? 'fixed_instalments'
      : input.paymentArrangement === 'monthly_recurring'
        ? 'monthly_recurring'
        : input.monthlyMode;

  const instalmentCount =
    effectiveMonthlyMode === 'fixed_instalments' &&
    typeof input.instalmentCount === 'number' &&
    Number.isFinite(input.instalmentCount) &&
    input.instalmentCount >= 2
      ? Math.min(60, Math.round(input.instalmentCount))
      : null;

  const allowsOneTime =
    input.paymentArrangement === 'one_time' || input.paymentArrangement === 'both';
  const allowsMonthly =
    input.paymentArrangement === 'monthly_recurring' ||
    input.paymentArrangement === 'fixed_instalments' ||
    input.paymentArrangement === 'both';

  const hasValidOneTime = allowsOneTime && input.oneTimeEnabled && isFeeConfigured(oneTimeAmount);
  const hasValidMonthly =
    allowsMonthly &&
    input.monthlyEnabled &&
    isFeeConfigured(monthlyAmount) &&
    (effectiveMonthlyMode !== 'fixed_instalments' || instalmentCount !== null);

  const pricingStatus: 'configured' | 'unconfigured' =
    hasValidOneTime || hasValidMonthly ? 'configured' : 'unconfigured';

  const pricingRef = doc(db, 'programmePricing', course.id);
  const historyRef = doc(collection(db, 'pricingHistory'));
  const previousSnapshotJson = summarizePricingSnapshot(existingPricing);

  const nextData: Record<string, unknown> = {
    courseId: course.id,
    courseTitle,
    currency: input.currency,
    oneTimeAmount,
    monthlyAmount,
    registrationFee,
    paymentArrangement: input.paymentArrangement,
    monthlyMode: effectiveMonthlyMode,
    instalmentCount,
    durationLabel:
      clampStr(input.durationLabel, BLUEPRINT_LIMITS.programmePricing.durationLabelMax) ||
      `${course.defaultDurationWeeks} Weeks`,
    billingStartRule: input.billingStartRule,
    billingCycleDays: Math.max(1, Math.min(365, Math.round(input.billingCycleDays || 30))),
    billingScheduleNotes: clampStr(
      input.billingScheduleNotes,
      BLUEPRINT_LIMITS.programmePricing.scheduleNotesMax
    ),
    isOpenForEnrolment: Boolean(input.isOpenForEnrolment),
    oneTimeEnabled: Boolean(input.oneTimeEnabled),
    monthlyEnabled: Boolean(input.monthlyEnabled),
    pricingStatus,
    visibility: 'catalog',
    updatedByUid: owner.uid,
    updatedByEmail: clampStr(owner.email, BLUEPRINT_LIMITS.programmePricing.emailMax),
    updatedAt: serverTimestamp(),
  };

  if (!existingPricing) {
    nextData.createdAt = serverTimestamp();
  } else {
    nextData.createdAt = existingPricing.createdAt ?? serverTimestamp();
  }

  const newSnapshotJson = summarizePricingSnapshot(nextData as unknown as ProgrammePricing);

  const changeParts: string[] = [];
  if ((existingPricing?.oneTimeAmount ?? null) !== oneTimeAmount) {
    changeParts.push(
      `One-time: ${existingPricing?.oneTimeAmount ?? 'TBA'} -> ${oneTimeAmount ?? 'TBA'}`
    );
  }
  if ((existingPricing?.monthlyAmount ?? null) !== monthlyAmount) {
    changeParts.push(
      `Monthly: ${existingPricing?.monthlyAmount ?? 'TBA'} -> ${monthlyAmount ?? 'TBA'}`
    );
  }
  if ((existingPricing?.registrationFee ?? null) !== registrationFee) {
    changeParts.push(
      `Reg fee: ${existingPricing?.registrationFee ?? 'None'} -> ${registrationFee ?? 'None'}`
    );
  }
  if ((existingPricing?.isOpenForEnrolment ?? false) !== Boolean(input.isOpenForEnrolment)) {
    changeParts.push(
      `Enrolment: ${input.isOpenForEnrolment ? 'Opened' : 'Closed'}`
    );
  }
  const changeSummary =
    clampStr(
      changeParts.join('; ') || `Updated pricing & payment rules (${input.currency})`,
      BLUEPRINT_LIMITS.pricingHistory.changeSummaryMax
    ) || 'Updated programme pricing rules';

  const adminAccessUids = await fetchActiveAdminUidsBestEffort();

  try {
    const batch = writeBatch(db);
    batch.set(pricingRef, nextData);
    if (courseTitle !== course.title) {
      batch.update(doc(db, 'courseCatalogue', course.id), {
        title: courseTitle,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(historyRef, {
      courseId: course.id,
      courseTitle,
      currency: input.currency,
      previousSnapshotJson,
      newSnapshotJson,
      changeSummary,
      reason:
        clampStr(input.reason, BLUEPRINT_LIMITS.pricingHistory.reasonMax) ||
        'Administrator pricing rule update (existing agreements remain grandfathered)',
      changedByUid: owner.uid,
      changedByEmail: clampStr(owner.email, BLUEPRINT_LIMITS.programmePricing.emailMax),
      ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    await recordAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email,
      actorRole: owner.role,
      action: 'programme_pricing_updated',
      targetType: 'programmePricing',
      targetId: course.id,
      summary: `${courseTitle}: ${changeSummary}. Existing enrolments retained their original agreed pricing.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `programmePricing/${course.id}`);
  }
}

export async function amendPaymentAgreementAdmin(params: {
  owner: PlatformUser;
  agreement: PaymentAgreement;
  agreedMonthlyAmount?: number | null;
  nextPaymentDateIso?: string;
  status?: PaymentAgreement['status'];
  overrideReason: string;
}): Promise<void> {
  const reason = clampStr(params.overrideReason, BLUEPRINT_LIMITS.paymentAgreement.reasonMax);
  if (reason.length < 5) {
    throw new Error(
      'An explicit administrative reason (minimum 5 characters) is required to amend an existing payment agreement.'
    );
  }

  const { owner, agreement } = params;
  const nextMonthly =
    params.agreedMonthlyAmount !== undefined
      ? normalizeNullableMoney(params.agreedMonthlyAmount)
      : agreement.agreedMonthlyAmount;

  let nextTotal = agreement.agreedTotalAmount;
  let nextOutstanding = agreement.outstandingBalance;
  if (
    agreement.selectedPlanType === 'fixed_instalments' &&
    nextMonthly !== null &&
    agreement.totalInstalments !== null
  ) {
    nextTotal =
      Math.round(
        (nextMonthly * agreement.totalInstalments + (agreement.agreedRegistrationFee ?? 0)) *
          100
      ) / 100;
    nextOutstanding = Math.max(
      0,
      Math.round((nextTotal - agreement.amountPaidTotal) * 100) / 100
    );
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'paymentAgreements', agreement.id), {
      agreedMonthlyAmount: nextMonthly,
      agreedTotalAmount: nextTotal,
      outstandingBalance: nextOutstanding,
      nextPaymentDateIso:
        params.nextPaymentDateIso !== undefined
          ? params.nextPaymentDateIso
          : agreement.nextPaymentDateIso,
      status: params.status ?? agreement.status,
      overrideReason: reason,
      overrideByUid: owner.uid,
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'paymentNotifications'));
    batch.set(notifRef, {
      parentUid: agreement.parentUid,
      studentId: agreement.studentId,
      studentName: agreement.studentName,
      courseTitle: agreement.courseTitle,
      transactionId: '',
      enrolmentId: agreement.enrolmentId,
      type: 'agreement_updated',
      title: `Payment Arrangement Updated · ${agreement.courseTitle}`,
      message: `An administrator updated the payment agreement for ${agreement.studentName}. Reason: ${reason}`,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await recordAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email,
      actorRole: owner.role,
      action: 'payment_agreement_amended',
      targetType: 'paymentAgreement',
      targetId: agreement.id,
      summary: `Amended agreement for ${agreement.studentName} (${agreement.courseTitle}). Reason: ${reason}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `paymentAgreements/${agreement.id}`);
  }
}

// --- Gateway Status & Admin Configuration API Calls ---

export interface SafeGatewayStatusResponse {
  activeProvider: PaymentGatewayProvider;
  mode: 'test' | 'live';
  livePaymentsEnabled: boolean;
  paystack: {
    configured: boolean;
    maskedSecret: string;
    publicKeyConfigured: boolean;
    webhookSecretConfigured: boolean;
    detectedMode: 'test' | 'live' | 'unconfigured';
  };
  flutterwave: {
    configured: boolean;
    maskedSecret: string;
    publicKeyConfigured: boolean;
    webhookHashConfigured: boolean;
    detectedMode: 'test' | 'live' | 'unconfigured';
  };
  webhookEndpoints: {
    paystack: string;
    flutterwave: string;
  };
  lastVerifiedAtIso: string;
  lastVerifySummary: string;
}

export async function fetchGatewayStatus(user: User): Promise<SafeGatewayStatusResponse> {
  const token = await getIdTokenOrThrow(user);
  const resp = await fetch('/api/payments/gateway-status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await resp.json().catch(() => ({}))) as SafeGatewayStatusResponse & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to load payment gateway status.');
  }
  return data;
}

export async function adminUpdateGatewayConfig(
  user: User,
  owner: PlatformUser,
  payload: {
    activeProvider?: PaymentGatewayProvider;
    mode?: 'test' | 'live';
    livePaymentsEnabled?: boolean;
    paystackSecretKey?: string;
    paystackPublicKey?: string;
    paystackWebhookSecret?: string;
    flutterwaveSecretKey?: string;
    flutterwavePublicKey?: string;
    flutterwaveWebhookHash?: string;
    defaultCurrency?: PaymentCurrency;
    testProviderConnection?: boolean;
  }
): Promise<{ status: SafeGatewayStatusResponse; connectionCheckMessage?: string }> {
  const token = await getIdTokenOrThrow(user);
  const resp = await fetch('/api/payments/admin/gateway-config', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    status: SafeGatewayStatusResponse;
    connectionCheckMessage?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to save payment gateway configuration.');
  }

  // Mirror ONLY non-secret status indicators to paymentGatewayConfig/active
  try {
    const existingCfg = await getDocFromServer(doc(db, 'paymentGatewayConfig', 'active'));
    await setDoc(doc(db, 'paymentGatewayConfig', 'active'), {
      activeProvider: data.status.activeProvider,
      mode: data.status.mode,
      livePaymentsEnabled: data.status.livePaymentsEnabled,
      paystackReady: data.status.paystack.configured,
      flutterwaveReady: data.status.flutterwave.configured,
      defaultCurrency:
        payload.defaultCurrency ||
        (existingCfg.exists() ? existingCfg.data().defaultCurrency : 'NGN') ||
        'NGN',
      webhookEndpointPath:
        data.status.activeProvider === 'paystack'
          ? '/api/payments/webhook/paystack'
          : '/api/payments/webhook/flutterwave',
      lastVerifiedAtIso: data.status.lastVerifiedAtIso || '',
      updatedByUid: owner.uid,
      createdAt: existingCfg.exists() ? existingCfg.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email,
      actorRole: owner.role,
      action: 'payment_gateway_configured',
      targetType: 'paymentGatewayConfig',
      targetId: 'active',
      summary: `Updated gateway config: provider=${data.status.activeProvider}, mode=${data.status.mode}, liveEnabled=${data.status.livePaymentsEnabled}.`,
    });
  } catch {
    // Non-fatal if metadata mirror cannot update
  }

  return data;
}

// --- Parent Checkout Initialization & Server-Verified Enrolment Automation ---

export interface InitiatedCheckoutResult {
  reference: string;
  provider: PaymentGatewayProvider;
  authorizationUrl: string;
  currency: PaymentCurrency;
  amount: number;
  mode: 'test' | 'live';
}

const CHECKOUT_CURRICULUM_PREFS_PREFIX = 'zetahub_checkout_cur_prefs_';

export interface CheckoutCurriculumPreferences {
  durationMonths?: number;
  startDateIso?: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
}

function saveCheckoutCurriculumPrefs(
  reference: string,
  prefs: CheckoutCurriculumPreferences
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        `${CHECKOUT_CURRICULUM_PREFS_PREFIX}${reference}`,
        JSON.stringify(prefs)
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

function readCheckoutCurriculumPrefs(
  reference: string
): CheckoutCurriculumPreferences | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(
        `${CHECKOUT_CURRICULUM_PREFS_PREFIX}${reference}`
      );
      if (!raw) return null;
      return JSON.parse(raw) as CheckoutCurriculumPreferences;
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}

function clearCheckoutCurriculumPrefs(reference: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(
        `${CHECKOUT_CURRICULUM_PREFS_PREFIX}${reference}`
      );
    }
  } catch {
    // Ignore
  }
}

export async function initiateParentCheckout(params: {
  firebaseUser: User;
  parentUser: PlatformUser;
  student: Student;
  course: CatalogCourse;
  pricing: ProgrammePricing;
  selectedPlanType: SelectedCheckoutPlanType;
  kind: PaymentTransactionKind;
  existingAgreement?: PaymentAgreement;
  gradeOrLevel?: string;
  frameworkId?: CurriculumFrameworkId;
  durationMonths?: number;
  startDateIso?: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
}): Promise<InitiatedCheckoutResult> {
  const {
    firebaseUser,
    parentUser,
    student,
    course,
    selectedPlanType,
    kind,
    existingAgreement,
    gradeOrLevel,
    frameworkId,
    durationMonths,
    startDateIso,
    sessionsPerWeek,
    hoursPerWeek,
  } = params;

  const token = await getIdTokenOrThrow(firebaseUser);
  const cfg = getCourseDurationConfig(course);
  const resolvedDuration = durationMonths ?? cfg.defaultDurationMonths;
  const resolvedStart = isValidIsoDate(startDateIso) ? startDateIso : todayIsoDate();
  const resolvedSessions = sessionsPerWeek ?? cfg.recommendedSessionsPerWeek;
  const resolvedHours = hoursPerWeek ?? cfg.expectedHoursPerWeek;

  const callbackUrl = `${window.location.origin}/?payment_verify=1&studentId=${encodeURIComponent(
    student.id
  )}&courseId=${encodeURIComponent(course.id)}&grade=${encodeURIComponent(
    gradeOrLevel || student.grade || 'Primary 5'
  )}&fw=${encodeURIComponent(
    frameworkId || student.curriculumFrameworkId || CurriculumFrameworkId.NG_NERDC
  )}&dur=${encodeURIComponent(String(resolvedDuration))}&start=${encodeURIComponent(
    resolvedStart
  )}&spw=${encodeURIComponent(String(resolvedSessions))}&hpw=${encodeURIComponent(
    String(resolvedHours)
  )}`;

  const initResp = await fetch('/api/payments/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      studentId: student.id,
      courseId: course.id,
      selectedPlanType,
      kind,
      agreementId: existingAgreement?.id,
      callbackUrl,
    }),
  });

  const initData = (await initResp.json().catch(() => ({}))) as {
    reference: string;
    provider: PaymentGatewayProvider;
    authorizationUrl: string;
    currency: PaymentCurrency;
    amount: number;
    registrationFeeComponent: number;
    instalmentNumber: number;
    mode: 'test' | 'live';
    error?: string;
  };

  if (!initResp.ok || !initData.reference || !initData.authorizationUrl) {
    throw new Error(initData.error || 'Unable to start payment checkout.');
  }

  const adminAccessUids = await fetchActiveAdminUidsBestEffort();

  // Create immutable-key PaymentTransaction record with 'initialized' status BEFORE leaving page
  try {
    await setDoc(doc(db, 'paymentTransactions', initData.reference), {
      reference: initData.reference,
      receiptNumber: '',
      parentUid: parentUser.uid,
      parentEmail: clampStr(parentUser.email, BLUEPRINT_LIMITS.paymentAgreement.emailMax),
      parentName: clampStr(parentUser.displayName, BLUEPRINT_LIMITS.paymentAgreement.nameMax),
      studentId: student.id,
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
      courseId: course.id,
      courseTitle: clampStr(course.title, BLUEPRINT_LIMITS.programmePricing.courseTitleMax),
      enrolmentId: existingAgreement?.enrolmentId || '',
      paymentAgreementId: existingAgreement?.id || '',
      provider: initData.provider,
      providerTransactionId: '',
      kind,
      selectedPlanType,
      currency: initData.currency,
      amount: initData.amount,
      registrationFeeComponent: initData.registrationFeeComponent,
      instalmentNumber: initData.instalmentNumber,
      status: 'initialized',
      gatewayStatusDetail: 'Checkout session initialized; awaiting gateway confirmation',
      paidAtIso: '',
      refundedAmount: 0,
      refundedAtIso: '',
      refundReason: '',
      refundedByUid: '',
      webhookVerified: false,
      serverVerifiedAtIso: '',
      verificationAttestation: '',
      ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `paymentTransactions/${initData.reference}`);
  }

  saveCheckoutCurriculumPrefs(initData.reference, {
    durationMonths: resolvedDuration,
    startDateIso: resolvedStart,
    sessionsPerWeek: resolvedSessions,
    hoursPerWeek: resolvedHours,
  });

  return {
    reference: initData.reference,
    provider: initData.provider,
    authorizationUrl: initData.authorizationUrl,
    currency: initData.currency,
    amount: initData.amount,
    mode: initData.mode,
  };
}

export interface VerifyCheckoutOutcome {
  reference: string;
  status: PaymentTransactionStatus;
  verified: boolean;
  message: string;
  enrolmentId?: string;
  curriculumId?: string;
  agreementId?: string;
  alreadyProcessed?: boolean;
}

export async function verifyAndFinalizeCheckout(params: {
  firebaseUser: User;
  parentUser: PlatformUser;
  reference: string;
  students: Student[];
  courses: CatalogCourse[];
  pricingList: ProgrammePricing[];
  templates: CurriculumTemplate[];
  existingEnrollments: StudentEnrollment[];
  requestedGradeOrLevel?: string;
  requestedFrameworkId?: CurriculumFrameworkId;
  requestedDurationMonths?: number;
  requestedStartDateIso?: string;
  requestedSessionsPerWeek?: number;
  requestedHoursPerWeek?: number;
}): Promise<VerifyCheckoutOutcome> {
  const {
    firebaseUser,
    parentUser,
    reference,
    students,
    courses,
    pricingList,
    templates,
    existingEnrollments,
    requestedGradeOrLevel,
    requestedFrameworkId,
    requestedDurationMonths,
    requestedStartDateIso,
    requestedSessionsPerWeek,
    requestedHoursPerWeek,
  } = params;

  const token = await getIdTokenOrThrow(firebaseUser);
  const txSnap = await getDocFromServer(doc(db, 'paymentTransactions', reference));
  if (!txSnap.exists()) {
    throw new Error('Transaction reference not found in your account.');
  }
  const txData = txSnap.data() as PaymentTransaction;

  // Idempotency guard: never double-enrol if already succeeded & linked
  if (txData.status === 'succeeded' && txData.paymentAgreementId) {
    return {
      reference,
      status: 'succeeded',
      verified: true,
      alreadyProcessed: true,
      agreementId: txData.paymentAgreementId,
      enrolmentId: txData.enrolmentId,
      message: 'Payment already verified and enrolment confirmed.',
    };
  }

  const verifyResp = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reference }),
  });

  const v = (await verifyResp.json().catch(() => ({}))) as {
    reference: string;
    provider: PaymentGatewayProvider;
    status: PaymentTransactionStatus;
    verified: boolean;
    receiptNumber: string;
    providerTransactionId: string;
    paidAmount: number;
    currency: PaymentCurrency;
    paidAtIso: string;
    serverVerifiedAtIso: string;
    verificationAttestation: string;
    webhookVerified: boolean;
    gatewayStatusDetail: string;
    gatewayCustomerCode: string;
    gatewaySubscriptionCode: string;
    error?: string;
  };

  if (!verifyResp.ok) {
    throw new Error(v.error || 'Server payment verification failed.');
  }

  // Non-success outcome: record accurate status + notification, DO NOT enrol child
  if (!v.verified || v.status !== 'succeeded') {
    const batch = writeBatch(db);
    batch.update(doc(db, 'paymentTransactions', reference), {
      providerTransactionId: v.providerTransactionId || '',
      status: v.status,
      gatewayStatusDetail: clampStr(v.gatewayStatusDetail, BLUEPRINT_LIMITS.paymentTransaction.detailMax),
      webhookVerified: Boolean(v.webhookVerified),
      serverVerifiedAtIso: v.serverVerifiedAtIso || '',
      updatedAt: serverTimestamp(),
    });

    if (txData.paymentAgreementId && (v.status === 'failed' || v.status === 'abandoned')) {
      batch.update(doc(db, 'paymentAgreements', txData.paymentAgreementId), {
        status: 'past_due',
        updatedAt: serverTimestamp(),
      });
    }

    if (v.status === 'failed' || v.status === 'abandoned' || v.status === 'cancelled') {
      const notifRef = doc(collection(db, 'paymentNotifications'));
      batch.set(notifRef, {
        parentUid: txData.parentUid,
        studentId: txData.studentId,
        studentName: txData.studentName,
        courseTitle: txData.courseTitle,
        transactionId: reference,
        enrolmentId: txData.enrolmentId || '',
        type: 'payment_failed',
        title: `Payment ${v.status === 'cancelled' ? 'Cancelled' : 'Not Completed'} · ${txData.courseTitle}`,
        message: `Payment ${reference} for ${txData.studentName} returned status "${v.status}". ${v.gatewayStatusDetail || 'You can safely retry from your Payments tab.'}`,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    if (v.status === 'failed' || v.status === 'abandoned' || v.status === 'cancelled') {
      await createStaffNotificationBestEffort({
        actorUid: parentUser.uid,
        actorEmail: parentUser.email,
        actorName: parentUser.displayName,
        actorRole: parentUser.role,
        category: 'payment_event',
        severity: 'warning',
        actionStatus: 'info',
        title: `Payment ${v.status}: ${txData.courseTitle}`,
        message: `${parentUser.displayName}'s checkout ${reference} for ${txData.studentName} ended with status "${v.status}".`,
        targetType: 'paymentTransaction',
        targetId: reference,
      });
    }
    return {
      reference,
      status: v.status,
      verified: false,
      message:
        v.status === 'pending'
          ? 'Your payment is still pending confirmation from the gateway. Check back shortly.'
          : `Payment was not completed (${v.status}). ${v.gatewayStatusDetail || 'No enrolment was created.'}`,
    };
  }

  // --- Verified Success! ---
  const student =
    students.find((s) => s.id === txData.studentId) ||
    ({
      id: txData.studentId,
      teacherId: 'platform_owner',
      fullName: txData.studentName,
      subjects: [Subject.TECHNOLOGY],
      learnerAccessUids: [parentUser.uid],
      grade: 'Primary 5',
      curriculumFrameworkId: CurriculumFrameworkId.NG_NERDC,
      status: 'active',
    } as Student);

  const course = courses.find((c) => c.id === txData.courseId);
  const pricing = pricingList.find((p) => p.courseId === txData.courseId);

  // Branch A: Subsequent monthly instalment / renewal / retry on existing PaymentAgreement
  if (
    txData.paymentAgreementId &&
    (txData.kind === 'monthly_instalment' ||
      txData.kind === 'recurring_renewal' ||
      txData.kind === 'retry')
  ) {
    const agrSnap = await getDocFromServer(
      doc(db, 'paymentAgreements', txData.paymentAgreementId)
    );
    if (!agrSnap.exists()) {
      throw new Error('Linked payment agreement could not be found.');
    }
    const agr = agrSnap.data() as PaymentAgreement;
    const nextPaidCount = agr.paidInstalmentsCount + 1;
    const nextPaidTotal = Math.round((agr.amountPaidTotal + txData.amount) * 100) / 100;
    const nextOutstanding =
      agr.agreedTotalAmount !== null
        ? Math.max(0, Math.round((agr.agreedTotalAmount - nextPaidTotal) * 100) / 100)
        : null;
    const isCompleted =
      (agr.totalInstalments !== null && nextPaidCount >= agr.totalInstalments) ||
      nextOutstanding === 0;
    const nextDue = isCompleted
      ? ''
      : computeNextBillingDateIso(agr.billingStartRule, agr.billingCycleDays);

    const batch = writeBatch(db);
    batch.update(doc(db, 'paymentAgreements', agrSnap.id), {
      paidInstalmentsCount: nextPaidCount,
      amountPaidTotal: nextPaidTotal,
      outstandingBalance: nextOutstanding,
      nextPaymentDateIso: nextDue,
      status: isCompleted ? 'completed' : 'active',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'paymentTransactions', reference), {
      providerTransactionId: v.providerTransactionId || '',
      receiptNumber: v.receiptNumber,
      status: 'succeeded',
      gatewayStatusDetail: clampStr(v.gatewayStatusDetail, BLUEPRINT_LIMITS.paymentTransaction.detailMax),
      paidAtIso: v.paidAtIso,
      webhookVerified: Boolean(v.webhookVerified),
      serverVerifiedAtIso: v.serverVerifiedAtIso,
      verificationAttestation: v.verificationAttestation,
      updatedAt: serverTimestamp(),
    });
    const notifRef = doc(collection(db, 'paymentNotifications'));
    batch.set(notifRef, {
      parentUid: parentUser.uid,
      studentId: student.id,
      studentName: student.fullName,
      courseTitle: txData.courseTitle,
      transactionId: reference,
      enrolmentId: agr.enrolmentId,
      type: 'payment_succeeded',
      title: `Payment Receipt Ready · ${txData.courseTitle}`,
      message: isCompleted
        ? `Final instalment received for ${student.fullName}. Programme balance is now paid in full. Receipt #${v.receiptNumber}.`
        : `Monthly payment #${nextPaidCount} received for ${student.fullName}. Next due date: ${nextDue}. Receipt #${v.receiptNumber}.`,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await createStaffNotificationBestEffort({
      actorUid: parentUser.uid,
      actorEmail: parentUser.email,
      actorName: parentUser.displayName,
      actorRole: parentUser.role,
      category: 'payment_event',
      severity: 'info',
      actionStatus: 'info',
      title: `Payment verified: ${txData.courseTitle}`,
      message: `${parentUser.displayName} completed instalment #${nextPaidCount} for ${student.fullName} (Receipt #${v.receiptNumber}).`,
      targetType: 'paymentTransaction',
      targetId: reference,
    });

    return {
      reference,
      status: 'succeeded',
      verified: true,
      agreementId: agrSnap.id,
      enrolmentId: agr.enrolmentId,
      message: `Payment verified! Receipt #${v.receiptNumber} generated.`,
    };
  }

  // Branch B: Initial verified payment -> create grandfathered agreement FIRST (for rules validation), then enrolment + curriculum + receipt
  const agrId = `agr_${reference}`;
  const billingStartRule = pricing?.billingStartRule || 'immediate';
  const billingCycleDays = pricing?.billingCycleDays || 30;
  const isOneTime = txData.selectedPlanType === 'one_time';
  const totalInstalments = isOneTime
    ? 1
    : txData.selectedPlanType === 'fixed_instalments'
      ? pricing?.instalmentCount ?? 3
      : null;

  const agreedOneTimeAmount = isOneTime ? pricing?.oneTimeAmount ?? txData.amount : null;
  const agreedMonthlyAmount = !isOneTime ? pricing?.monthlyAmount ?? txData.amount : null;
  const agreedRegistrationFee =
    txData.registrationFeeComponent > 0 ? txData.registrationFeeComponent : null;
  const agreedTotalAmount = isOneTime
    ? txData.amount
    : totalInstalments !== null && agreedMonthlyAmount !== null
      ? Math.round(
          (agreedMonthlyAmount * totalInstalments + (agreedRegistrationFee ?? 0)) * 100
        ) / 100
      : null;
  const outstandingBalance =
    agreedTotalAmount !== null
      ? Math.max(0, Math.round((agreedTotalAmount - txData.amount) * 100) / 100)
      : null;
  const agreementCompleted = isOneTime || outstandingBalance === 0;
  const nextPaymentDateIso = agreementCompleted
    ? ''
    : computeNextBillingDateIso(billingStartRule, billingCycleDays);

  // Check for existing enrolment in this student+course to prevent duplicate enrolments
  let existingEnrolment = existingEnrollments.find(
    (e) =>
      e.studentId === student.id &&
      e.courseId === txData.courseId &&
      (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
  );
  if (!existingEnrolment) {
    const existingEnrSnap = await getDocs(
      query(
        collection(db, 'studentEnrollments'),
        where('learnerAccessUids', 'array-contains', parentUser.uid),
        where('studentId', '==', student.id)
      )
    );
    const matchDoc = existingEnrSnap.docs.find(
      (d) =>
        d.data().courseId === txData.courseId &&
        (d.data().status === 'active' || d.data().status === 'paused')
    );
    if (matchDoc) {
      existingEnrolment = {
        id: matchDoc.id,
        ...(matchDoc.data() as Omit<StudentEnrollment, 'id'>),
      };
    }
  }

  const enrollmentId = existingEnrolment ? existingEnrolment.id : `enr_${reference}`;

  const adminAccessUids = await fetchActiveAdminUidsBestEffort();

  // Step 1: Write grandfathered PaymentAgreement FIRST so Firestore rules can validate paymentAgreements/{agrId} on studentEnrollments create
  await setDoc(doc(db, 'paymentAgreements', agrId), {
    parentUid: parentUser.uid,
    parentEmail: clampStr(parentUser.email, BLUEPRINT_LIMITS.paymentAgreement.emailMax),
    parentName: clampStr(parentUser.displayName, BLUEPRINT_LIMITS.paymentAgreement.nameMax),
    studentId: student.id,
    studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
    courseId: txData.courseId,
    courseTitle: clampStr(txData.courseTitle, BLUEPRINT_LIMITS.programmePricing.courseTitleMax),
    enrolmentId: enrollmentId,
    provider: v.provider,
    selectedPlanType: txData.selectedPlanType,
    currency: txData.currency,
    agreedOneTimeAmount,
    agreedMonthlyAmount,
    agreedRegistrationFee,
    agreedTotalAmount,
    totalInstalments,
    paidInstalmentsCount: 1,
    amountPaidTotal: txData.amount,
    outstandingBalance,
    nextPaymentDateIso,
    billingStartRule,
    billingCycleDays,
    gatewayCustomerCode: v.gatewayCustomerCode || '',
    gatewayPlanCode: '',
    gatewaySubscriptionCode: v.gatewaySubscriptionCode || '',
    status: agreementCompleted ? 'completed' : 'active',
    priceLockedAtIso: v.serverVerifiedAtIso || new Date().toISOString(),
    overrideReason: '',
    overrideByUid: '',
    ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Step 2: Create Enrolment + Auto-Assigned Curriculum Scheme of Work (if not duplicate) + Finalize Transaction + Notifications
  const gradeOrLevel =
    requestedGradeOrLevel ||
    student.grade ||
    course?.applicableLevels?.[0] ||
    'Primary 5';
  const frameworkId =
    requestedFrameworkId ||
    student.curriculumFrameworkId ||
    CurriculumFrameworkId.NG_NERDC;

  const { template, matchReason } = findMatchingCurriculumTemplate(
    templates,
    txData.courseId,
    gradeOrLevel,
    frameworkId
  );

  const curriculumId = template && !existingEnrolment ? `cur_${reference}` : existingEnrolment?.curriculumId;
  const savedPrefs = readCheckoutCurriculumPrefs(reference);
  const cfg = getCourseDurationConfig(course);
  const resolvedDurationMonths = Math.max(
    1,
    Math.min(
      36,
      Math.round(
        requestedDurationMonths ??
          savedPrefs?.durationMonths ??
          template?.defaultDurationMonths ??
          cfg.defaultDurationMonths
      )
    )
  );
  const resolvedStartDateIso = isValidIsoDate(requestedStartDateIso)
    ? requestedStartDateIso
    : isValidIsoDate(savedPrefs?.startDateIso)
    ? savedPrefs!.startDateIso!
    : todayIsoDate();
  const resolvedSessionsPerWeek = Math.max(
    1,
    Math.min(
      14,
      Math.round(
        requestedSessionsPerWeek ??
          savedPrefs?.sessionsPerWeek ??
          template?.recommendedSessionsPerWeek ??
          cfg.recommendedSessionsPerWeek
      )
    )
  );
  const resolvedHoursPerWeek = Number(
    Math.max(
      1,
      Math.min(
        40,
        requestedHoursPerWeek ??
          savedPrefs?.hoursPerWeek ??
          template?.expectedHoursPerWeek ??
          cfg.expectedHoursPerWeek
      )
    ).toFixed(1)
  );

  const generatedPlan = template
    ? generateIndividualizedCurriculumPlan({
        course,
        template,
        durationMonths: resolvedDurationMonths,
        startDateIso: resolvedStartDateIso,
        sessionsPerWeek: resolvedSessionsPerWeek,
        hoursPerWeek: resolvedHoursPerWeek,
      })
    : null;

  const studentTopics = generatedPlan ? generatedPlan.topics : [];
  const stats = generatedPlan
    ? {
        completedTopicsCount: generatedPlan.completedTopicsCount,
        totalTopicsCount: generatedPlan.totalTopicsCount,
        progressPercent: generatedPlan.progressPercent,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
      }
    : {
        completedTopicsCount: 0,
        totalTopicsCount: 0,
        progressPercent: 0,
        plannedProgressPercent: 0,
      };
  const ownerTeacherId = student.teacherId || 'platform_owner';
  const learnerAccessUids = Array.from(
    new Set([parentUser.uid, ...(student.learnerAccessUids || [])])
  ).slice(0, BLUEPRINT_LIMITS.student.maxLearnerAccessUids);

  const batch = writeBatch(db);

  const assignedTeachers = (student.assignedTeacherIds ?? []).filter(Boolean);

  if (!existingEnrolment) {
    const enrollmentPayload: Record<string, unknown> = {
      teacherId: ownerTeacherId,
      ...(assignedTeachers.length > 0 ? { assignedTeacherIds: assignedTeachers } : {}),
      studentId: student.id,
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
      courseId: txData.courseId,
      courseTitle: clampStr(txData.courseTitle, BLUEPRINT_LIMITS.studentEnrollment.courseTitleMax),
      division: course?.division || 'technology',
      category: clampStr(course?.category || 'General Programme', BLUEPRINT_LIMITS.studentEnrollment.categoryMax),
      gradeOrLevel: clampStr(gradeOrLevel, BLUEPRINT_LIMITS.studentEnrollment.gradeOrLevelMax),
      frameworkId,
      hasMatchingTemplate: Boolean(template),
      needsTemplateAttention: !template,
      templateMatchNote: clampStr(matchReason, BLUEPRINT_LIMITS.studentEnrollment.templateMatchNoteMax),
      status: EnrollmentStatus.ACTIVE,
      enrolledDateIso: resolvedStartDateIso,
      durationMonths: resolvedDurationMonths,
      startDateIso: resolvedStartDateIso,
      ...(generatedPlan
        ? { expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso }
        : {}),
      sessionsPerWeek: resolvedSessionsPerWeek,
      hoursPerWeek: resolvedHoursPerWeek,
      plannedProgressPercent: stats.plannedProgressPercent,
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      customizedManually: false,
      reviewPendingGradeChange: false,
      paymentAgreementId: agrId,
      paymentStatus: isOneTime ? 'paid' : 'active_subscription',
      enrolmentSource: 'parent_checkout',
      learnerAccessUids,
      ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (curriculumId) enrollmentPayload.curriculumId = curriculumId;
    batch.set(doc(db, 'studentEnrollments', enrollmentId), enrollmentPayload);
  }

  batch.update(doc(db, 'paymentTransactions', reference), {
    providerTransactionId: v.providerTransactionId || '',
    receiptNumber: v.receiptNumber,
    enrolmentId: enrollmentId,
    paymentAgreementId: agrId,
    status: 'succeeded',
    gatewayStatusDetail: clampStr(v.gatewayStatusDetail, BLUEPRINT_LIMITS.paymentTransaction.detailMax),
    paidAtIso: v.paidAtIso,
    webhookVerified: Boolean(v.webhookVerified),
    serverVerifiedAtIso: v.serverVerifiedAtIso,
    verificationAttestation: v.verificationAttestation,
    updatedAt: serverTimestamp(),
  });

  const payNotifRef = doc(collection(db, 'paymentNotifications'));
  batch.set(payNotifRef, {
    parentUid: parentUser.uid,
    studentId: student.id,
    studentName: student.fullName,
    courseTitle: txData.courseTitle,
    transactionId: reference,
    enrolmentId: enrollmentId,
    type: 'enrolment_confirmed',
    title: `Enrolment Confirmed · ${txData.courseTitle}`,
    message: `Payment #${v.receiptNumber} succeeded and ${student.fullName} is now enrolled in ${txData.courseTitle} (${resolvedDurationMonths}-month curriculum starting ${resolvedStartDateIso}).${
      nextPaymentDateIso ? ` Next monthly payment date: ${nextPaymentDateIso}.` : ''
    }`,
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  await createStaffNotificationBestEffort({
    actorUid: parentUser.uid,
    actorEmail: parentUser.email,
    actorName: parentUser.displayName,
    actorRole: parentUser.role,
    category: 'enrolment_created',
    severity: 'info',
    actionStatus: 'info',
    title: `New programme enrolment: ${txData.courseTitle}`,
    message: `${parentUser.displayName} enrolled ${student.fullName} in ${txData.courseTitle} (${resolvedDurationMonths}m · ${txData.currency} ${txData.amount.toLocaleString()}, Receipt #${v.receiptNumber}).`,
    targetType: 'studentEnrollment',
    targetId: enrollmentId,
  });

  // Step 3: Create StudentCurriculum AFTER studentEnrollment exists so firestore rules validate exists(studentEnrollments/{enrollmentId})
  if (template && curriculumId && generatedPlan && !existingEnrolment) {
    await setDoc(doc(db, 'studentCurricula', curriculumId), {
      teacherId: ownerTeacherId,
      ...(assignedTeachers.length > 0 ? { assignedTeacherIds: assignedTeachers } : {}),
      studentId: student.id,
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
      enrollmentId,
      courseId: txData.courseId,
      courseTitle: clampStr(txData.courseTitle, BLUEPRINT_LIMITS.studentCurriculum.courseTitleMax),
      division: course?.division || 'technology',
      category: clampStr(course?.category || 'Core', BLUEPRINT_LIMITS.studentCurriculum.categoryMax),
      gradeOrLevel: clampStr(gradeOrLevel, BLUEPRINT_LIMITS.studentCurriculum.gradeOrLevelMax),
      frameworkId,
      templateId: template.id,
      templateVersion: template.version,
      termOrDuration: generatedPlan.termOrDuration,
      durationMonths: generatedPlan.durationMonths,
      startDateIso: generatedPlan.startDateIso,
      expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso,
      sessionsPerWeek: generatedPlan.sessionsPerWeek,
      hoursPerWeek: generatedPlan.hoursPerWeek,
      plannedProgressPercent: generatedPlan.plannedProgressPercent,
      scheduleVersion: 1,
      learningObjectives: clampStr(template.learningObjectives, BLUEPRINT_LIMITS.studentCurriculum.learningObjectivesMax),
      expectedOutcomes: clampStr(template.expectedOutcomes, BLUEPRINT_LIMITS.studentCurriculum.expectedOutcomesMax),
      paceStatus: 'on_track',
      paceAdjustmentNotes: '',
      customizedManually: false,
      reviewPendingGradeChange: false,
      status: 'active',
      modules: generatedPlan.modules.slice(0, BLUEPRINT_LIMITS.curriculumTemplate.maxModules),
      topics: studentTopics.slice(0, BLUEPRINT_LIMITS.studentCurriculum.maxTopics),
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      learnerAccessUids,
      ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  clearCheckoutCurriculumPrefs(reference);

  return {
    reference,
    status: 'succeeded',
    verified: true,
    agreementId: agrId,
    enrolmentId: enrollmentId,
    curriculumId,
    message: `Payment verified! Receipt #${v.receiptNumber} issued and ${student.fullName}'s ${resolvedDurationMonths}-month individualized curriculum is ready.`,
  };
}

export async function markPaymentNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'paymentNotifications', notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `paymentNotifications/${notifId}`);
  }
}

export async function adminIssueOrRecordRefund(params: {
  firebaseUser: User;
  owner: PlatformUser;
  tx: PaymentTransaction;
  agreement?: PaymentAgreement;
  amount?: number;
  reason: string;
}): Promise<void> {
  const { firebaseUser, owner, tx, agreement, amount, reason } = params;
  const cleanReason = clampStr(reason, BLUEPRINT_LIMITS.paymentTransaction.reasonMax);
  if (cleanReason.length < 3) {
    throw new Error('Provide a clear refund reason.');
  }

  const token = await getIdTokenOrThrow(firebaseUser);
  const resp = await fetch('/api/payments/refund', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reference: tx.reference,
      amount,
      reason: cleanReason,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    refunded: boolean;
    providerStatus: string;
    refundedAmount: number;
    refundedAtIso: string;
    error?: string;
  };
  if (!resp.ok || !data.refunded) {
    throw new Error(data.error || 'Refund processing failed.');
  }

  const isFullRefund = data.refundedAmount >= tx.amount - 0.01;
  const batch = writeBatch(db);
  batch.update(doc(db, 'paymentTransactions', tx.reference), {
    status: isFullRefund ? 'refunded' : 'partially_refunded',
    refundedAmount: data.refundedAmount,
    refundedAtIso: data.refundedAtIso,
    refundReason: cleanReason,
    refundedByUid: owner.uid,
    gatewayStatusDetail: clampStr(data.providerStatus, BLUEPRINT_LIMITS.paymentTransaction.detailMax),
    updatedAt: serverTimestamp(),
  });

  if (agreement && isFullRefund) {
    batch.update(doc(db, 'paymentAgreements', agreement.id), {
      status: 'refunded',
      updatedAt: serverTimestamp(),
    });
  }

  const notifRef = doc(collection(db, 'paymentNotifications'));
  batch.set(notifRef, {
    parentUid: tx.parentUid,
    studentId: tx.studentId,
    studentName: tx.studentName,
    courseTitle: tx.courseTitle,
    transactionId: tx.reference,
    enrolmentId: tx.enrolmentId || '',
    type: 'refund_processed',
    title: `Refund Processed · ${tx.courseTitle}`,
    message: `A refund of ${tx.currency} ${data.refundedAmount.toLocaleString()} for ${tx.studentName} (${tx.reference}) has been processed. Reason: ${cleanReason}`,
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await recordAuditLog({
    actorUid: owner.uid,
    actorEmail: owner.email,
    actorRole: owner.role,
    action: 'payment_refunded',
    targetType: 'paymentTransaction',
    targetId: tx.reference,
    summary: `Refunded ${tx.currency} ${data.refundedAmount} on ${tx.reference} (${tx.studentName}). Reason: ${cleanReason}`,
  });
}

export interface DirectEnrolmentResult {
  enrolmentId: string;
  curriculumId?: string;
  message: string;
}

export async function enrolParentChildDirect(params: {
  parentUser: PlatformUser;
  student: Student;
  course: CatalogCourse;
  pricing: ProgrammePricing | null;
  templates: CurriculumTemplate[];
  existingEnrollments: StudentEnrollment[];
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkId;
  durationMonths: number;
  startDateIso: string;
  sessionsPerWeek: number;
  hoursPerWeek: number;
}): Promise<DirectEnrolmentResult> {
  const {
    parentUser,
    student,
    course,
    pricing,
    templates,
    existingEnrollments,
    gradeOrLevel,
    frameworkId,
    durationMonths,
    startDateIso,
    sessionsPerWeek,
    hoursPerWeek,
  } = params;

  if (pricing && pricing.isOpenForEnrolment === false) {
    throw new Error('Enrolment is currently closed for this programme.');
  }
  if (pricing && pricing.pricingStatus === 'configured') {
    throw new Error('This programme has configured fees. Please complete payment checkout.');
  }

  const dupInMem = existingEnrollments.find(
    (e) =>
      e.studentId === student.id &&
      e.courseId === course.id &&
      (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
  );
  if (dupInMem) {
    return {
      enrolmentId: dupInMem.id,
      curriculumId: dupInMem.curriculumId,
      message: `${student.fullName} is already enrolled in ${course.title}.`,
    };
  }

  try {
    const liveDupSnap = await getDocs(
      query(
        collection(db, 'studentEnrollments'),
        where('learnerAccessUids', 'array-contains', parentUser.uid)
      )
    );
    const liveDup = liveDupSnap.docs.find((d) => {
      const data = d.data();
      return (
        data.studentId === student.id &&
        data.courseId === course.id &&
        (data.status === EnrollmentStatus.ACTIVE || data.status === EnrollmentStatus.PAUSED)
      );
    });
    if (liveDup) {
      return {
        enrolmentId: liveDup.id,
        curriculumId: liveDup.data().curriculumId as string | undefined,
        message: `${student.fullName} is already enrolled in ${course.title}.`,
      };
    }
  } catch {
    // Fallback to in-memory duplicate check if query cannot run
  }

  const exactMatch = findMatchingCurriculumTemplate(
    templates,
    course.id,
    gradeOrLevel,
    frameworkId
  );
  const fallbackTemplate =
    exactMatch.template ??
    templates.find(
      (t) =>
        t.status === 'active' &&
        t.courseId === course.id &&
        (t.frameworkId === frameworkId || t.frameworkId === 'universal')
    ) ??
    templates.find((t) => t.status === 'active' && t.courseId === course.id) ??
    null;

  const matchReason = exactMatch.template
    ? exactMatch.matchReason
    : fallbackTemplate
      ? `Matched ${course.title} (${fallbackTemplate.gradeOrLevel}) syllabus adapted for ${gradeOrLevel}.`
      : exactMatch.matchReason;

  const cfg = getCourseDurationConfig(course);
  const resolvedDurationMonths = Math.max(
    1,
    Math.min(
      36,
      Math.round(durationMonths || fallbackTemplate?.defaultDurationMonths || cfg.defaultDurationMonths)
    )
  );
  const resolvedStartDateIso = isValidIsoDate(startDateIso) ? startDateIso : todayIsoDate();
  const resolvedSessionsPerWeek = Math.max(
    1,
    Math.min(
      14,
      Math.round(
        sessionsPerWeek || fallbackTemplate?.recommendedSessionsPerWeek || cfg.recommendedSessionsPerWeek
      )
    )
  );
  const resolvedHoursPerWeek = Number(
    Math.max(
      1,
      Math.min(40, hoursPerWeek || fallbackTemplate?.expectedHoursPerWeek || cfg.expectedHoursPerWeek)
    ).toFixed(1)
  );

  const generatedPlan = fallbackTemplate
    ? generateIndividualizedCurriculumPlan({
        course,
        template: fallbackTemplate,
        durationMonths: resolvedDurationMonths,
        startDateIso: resolvedStartDateIso,
        sessionsPerWeek: resolvedSessionsPerWeek,
        hoursPerWeek: resolvedHoursPerWeek,
      })
    : null;

  const studentTopics = generatedPlan ? generatedPlan.topics : [];
  const stats = generatedPlan
    ? {
        completedTopicsCount: generatedPlan.completedTopicsCount,
        totalTopicsCount: generatedPlan.totalTopicsCount,
        progressPercent: generatedPlan.progressPercent,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
      }
    : {
        completedTopicsCount: 0,
        totalTopicsCount: 0,
        progressPercent: 0,
        plannedProgressPercent: 0,
      };

  const enrolmentRef = doc(collection(db, 'studentEnrollments'));
  const enrollmentId = enrolmentRef.id;
  const curriculumId = fallbackTemplate ? `cur_${enrollmentId}` : undefined;
  const ownerTeacherId = student.teacherId || 'platform_owner';
  const assignedTeachers = (student.assignedTeacherIds ?? []).filter(Boolean);
  const learnerAccessUids = Array.from(
    new Set([parentUser.uid, ...(student.learnerAccessUids || [])])
  ).slice(0, BLUEPRINT_LIMITS.student.maxLearnerAccessUids);
  const adminAccessUids = await fetchActiveAdminUidsBestEffort();

  const enrollmentPayload: Record<string, unknown> = {
    teacherId: ownerTeacherId,
    ...(assignedTeachers.length > 0 ? { assignedTeacherIds: assignedTeachers } : {}),
    studentId: student.id,
    studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
    courseId: course.id,
    courseTitle: clampStr(course.title, BLUEPRINT_LIMITS.studentEnrollment.courseTitleMax),
    division: course.division,
    category: clampStr(course.category || 'General Programme', BLUEPRINT_LIMITS.studentEnrollment.categoryMax),
    gradeOrLevel: clampStr(gradeOrLevel, BLUEPRINT_LIMITS.studentEnrollment.gradeOrLevelMax),
    frameworkId,
    hasMatchingTemplate: Boolean(fallbackTemplate),
    needsTemplateAttention: !fallbackTemplate,
    templateMatchNote: clampStr(matchReason, BLUEPRINT_LIMITS.studentEnrollment.templateMatchNoteMax),
    status: EnrollmentStatus.ACTIVE,
    enrolledDateIso: resolvedStartDateIso,
    durationMonths: resolvedDurationMonths,
    startDateIso: resolvedStartDateIso,
    ...(generatedPlan ? { expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso } : {}),
    sessionsPerWeek: resolvedSessionsPerWeek,
    hoursPerWeek: resolvedHoursPerWeek,
    plannedProgressPercent: stats.plannedProgressPercent,
    completedTopicsCount: stats.completedTopicsCount,
    totalTopicsCount: stats.totalTopicsCount,
    progressPercent: stats.progressPercent,
    customizedManually: false,
    reviewPendingGradeChange: false,
    paymentStatus: 'pending_pricing',
    enrolmentSource: 'parent_direct',
    learnerAccessUids,
    ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (curriculumId) enrollmentPayload.curriculumId = curriculumId;

  // Step 1: Write studentEnrollment first so firestore rules validate exists(studentEnrollments/{enrollmentId})
  try {
    await setDoc(enrolmentRef, enrollmentPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `studentEnrollments/${enrollmentId}`);
  }

  // Step 2: Write individualized studentCurriculum scheme of work
  if (fallbackTemplate && curriculumId && generatedPlan) {
    try {
      await setDoc(doc(db, 'studentCurricula', curriculumId), {
        teacherId: ownerTeacherId,
        ...(assignedTeachers.length > 0 ? { assignedTeacherIds: assignedTeachers } : {}),
        studentId: student.id,
        studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
        enrollmentId,
        courseId: course.id,
        courseTitle: clampStr(course.title, BLUEPRINT_LIMITS.studentCurriculum.courseTitleMax),
        division: course.division,
        category: clampStr(course.category || 'Core', BLUEPRINT_LIMITS.studentCurriculum.categoryMax),
        gradeOrLevel: clampStr(gradeOrLevel, BLUEPRINT_LIMITS.studentCurriculum.gradeOrLevelMax),
        frameworkId,
        templateId: fallbackTemplate.id,
        templateVersion: fallbackTemplate.version,
        termOrDuration: generatedPlan.termOrDuration,
        durationMonths: generatedPlan.durationMonths,
        startDateIso: generatedPlan.startDateIso,
        expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso,
        sessionsPerWeek: generatedPlan.sessionsPerWeek,
        hoursPerWeek: generatedPlan.hoursPerWeek,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
        scheduleVersion: 1,
        learningObjectives: clampStr(
          fallbackTemplate.learningObjectives,
          BLUEPRINT_LIMITS.studentCurriculum.learningObjectivesMax
        ),
        expectedOutcomes: clampStr(
          fallbackTemplate.expectedOutcomes,
          BLUEPRINT_LIMITS.studentCurriculum.expectedOutcomesMax
        ),
        paceStatus: 'on_track',
        paceAdjustmentNotes: '',
        customizedManually: false,
        reviewPendingGradeChange: false,
        status: 'active',
        modules: generatedPlan.modules.slice(0, BLUEPRINT_LIMITS.curriculumTemplate.maxModules),
        topics: studentTopics.slice(0, BLUEPRINT_LIMITS.studentCurriculum.maxTopics),
        completedTopicsCount: stats.completedTopicsCount,
        totalTopicsCount: stats.totalTopicsCount,
        progressPercent: stats.progressPercent,
        learnerAccessUids,
        ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studentCurricula/${curriculumId}`);
    }
  }

  await createStaffNotificationBestEffort({
    actorUid: parentUser.uid,
    actorEmail: parentUser.email,
    actorName: parentUser.displayName,
    actorRole: parentUser.role,
    category: 'enrolment_created',
    severity: 'info',
    actionStatus: 'info',
    title: `New programme enrolment: ${course.title}`,
    message: `${parentUser.displayName} enrolled ${student.fullName} in ${course.title} (${resolvedDurationMonths}m · Direct enrolment).`,
    targetType: 'studentEnrollment',
    targetId: enrollmentId,
  });

  return {
    enrolmentId: enrollmentId,
    curriculumId,
    message: `${student.fullName} is now enrolled in ${course.title} with a personalized ${resolvedDurationMonths}-month scheme of work!`,
  };
}
