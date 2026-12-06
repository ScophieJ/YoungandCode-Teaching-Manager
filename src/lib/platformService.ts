import type { User } from 'firebase/auth';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  fetchActiveAdminUidsBestEffort,
  sanitizeHttpUrl,
  todayIsoDate,
} from './firestoreService';
import {
  BLUEPRINT_LIMITS,
  CurriculumFrameworkId,
  DEFAULT_ADMIN_SCOPES,
  DEFAULT_TEACHER_PERMISSIONS,
  HomeworkLinkKind,
  HomeworkStatus,
  LEARNER_NO_TEACHER_PERMISSIONS,
  LearnerLinkRequestStatus,
  NONE_ADMIN_SCOPES,
  OWNER_ADMIN_SCOPES,
  PlatformAccountStatus,
  PlatformRole,
  Subject,
  TeacherInviteStatus,
  type ActivityAuditLog,
  type AdminScopes,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type ApprovedAiReport,
  type ClassReport,
  type Homework,
  type HomeworkLink,
  type IntegrationResource,
  type LearnerAccessCode,
  type LearnerLinkRequest,
  type LessonPlan,
  type MonthlyReport,
  type NotificationPrefs,
  type PlatformAnnouncement,
  type PlatformSettings,
  type PlatformUser,
  type StaffNotification,
  type StaffNotificationActionStatus,
  type StaffNotificationCategory,
  type StaffNotificationSeverity,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type StudentInvite,
  type StudentResource,
  type TeacherApplication,
  type TeacherInvite,
  type TeacherPermissions,
} from '../types/teaching';

export const BOOTSTRAP_OWNER_EMAIL = 'scophiej2@gmail.com';

export function isBootstrapOwnerEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === BOOTSTRAP_OWNER_EMAIL;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  id: 'global',
  platformName: 'ZetaHub Acad',
  tagline: 'Personalized Academic & Technology Mentorship for Curious Learners',
  supportEmail: 'scophiej2@gmail.com',
  registrationMode: 'open_learner_signup',
  globalBanner: '',
  defaultSubjects: [Subject.MATHEMATICS, Subject.TECHNOLOGY],
  defaultCountry: 'Nigeria',
  defaultCurriculumFrameworkId: CurriculumFrameworkId.NG_NERDC,
  updatedByUid: '',
};

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeUidList(list: string[] | undefined, max: number): string[] {
  return Array.from(
    new Set(
      (list ?? []).filter(
        (id) => typeof id === 'string' && id.length >= 1 && id.length <= 128 && BLUEPRINT_LIMITS.idPattern.test(id)
      )
    )
  ).slice(0, max);
}

function sanitizeEmailList(list: string[] | undefined, max: number): string[] {
  return Array.from(
    new Set(
      (list ?? [])
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.length >= 3 && e.length <= BLUEPRINT_LIMITS.student.emailMax && e.includes('@'))
    )
  ).slice(0, max);
}

export async function recordAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: PlatformRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorUid: params.actorUid,
      actorEmail: clampStr(params.actorEmail || 'unknown@youngandcode.local', 160),
      actorRole: params.actorRole,
      action: clampStr(params.action, BLUEPRINT_LIMITS.auditLog.actionMax) || 'action',
      targetType: clampStr(params.targetType, BLUEPRINT_LIMITS.auditLog.targetTypeMax) || 'platform',
      targetId: clampStr(params.targetId, BLUEPRINT_LIMITS.auditLog.targetIdMax) || 'system',
      summary: clampStr(params.summary, BLUEPRINT_LIMITS.auditLog.summaryMax) || 'Platform update',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging should not block primary user workflow if offline or restricted
  }
}

export async function createStaffNotificationBestEffort(params: {
  actorUid: string;
  actorEmail?: string;
  actorName?: string;
  actorRole?: PlatformRole;
  category: StaffNotificationCategory;
  severity: StaffNotificationSeverity;
  actionStatus: StaffNotificationActionStatus;
  title: string;
  message: string;
  targetType?: string;
  targetId?: string;
}): Promise<void> {
  try {
    const adminAccessUids = await fetchActiveAdminUidsBestEffort();
    const payload: Record<string, unknown> = {
      category: params.category,
      severity: params.severity,
      actionStatus: params.actionStatus === 'resolved' || params.actionStatus === 'dismissed' ? 'info' : params.actionStatus,
      title: clampStr(params.title, BLUEPRINT_LIMITS.staffNotification.titleMax) || 'Platform Notification',
      message: clampStr(params.message, BLUEPRINT_LIMITS.staffNotification.messageMax) || 'Activity recorded.',
      actorUid: params.actorUid,
      ...(params.actorEmail ? { actorEmail: clampStr(params.actorEmail, BLUEPRINT_LIMITS.staffNotification.actorEmailMax).toLowerCase() } : {}),
      ...(params.actorName ? { actorName: clampStr(params.actorName, BLUEPRINT_LIMITS.staffNotification.actorNameMax) } : {}),
      ...(params.actorRole ? { actorRole: params.actorRole } : {}),
      ...(params.targetType ? { targetType: clampStr(params.targetType, BLUEPRINT_LIMITS.staffNotification.targetTypeMax) } : {}),
      ...(params.targetId ? { targetId: clampStr(params.targetId, BLUEPRINT_LIMITS.staffNotification.targetIdMax) } : {}),
      readByUids: [],
      ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
      createdAtIso: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await addDoc(collection(db, 'staffNotifications'), payload);
  } catch {
    // Non-blocking notification
  }
}

export interface PlatformResolutionResult {
  profile: PlatformUser | null;
  pendingTeacherInvite: TeacherInvite | null;
  teacherApplication: TeacherApplication | null;
}

export async function resolvePlatformUser(user: User): Promise<PlatformResolutionResult> {
  const userRef = doc(db, 'platformUsers', user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const profile = snap.data() as PlatformUser;
    return { profile, pendingTeacherInvite: null, teacherApplication: null };
  }

  if (isBootstrapOwnerEmail(user.email)) {
    const displayName =
      clampStr(user.displayName || user.email?.split('@')[0] || 'Platform Owner', BLUEPRINT_LIMITS.platformUser.displayNameMax);
    const email = clampStr(user.email || BOOTSTRAP_OWNER_EMAIL, BLUEPRINT_LIMITS.platformUser.emailMax).toLowerCase();
    const ownerDoc: Record<string, unknown> = {
      uid: user.uid,
      email,
      displayName,
      role: PlatformRole.OWNER,
      status: PlatformAccountStatus.ACTIVE,
      permissions: { ...DEFAULT_TEACHER_PERMISSIONS },
      linkedStudentIds: [],
      gradeOrTitle: 'Platform Owner & Lead Instructor',
      notificationPrefs: {
        homeworkAlerts: true,
        reportAlerts: true,
        announcementAlerts: true,
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, ownerDoc);
    const createdSnap = await getDoc(userRef);
    return {
      profile: (createdSnap.exists() ? (createdSnap.data() as PlatformUser) : (ownerDoc as unknown as PlatformUser)),
      pendingTeacherInvite: null,
      teacherApplication: null,
    };
  }

  const emailLower = (user.email ?? '').trim().toLowerCase();
  let pendingTeacherInvite: TeacherInvite | null = null;
  if (emailLower) {
    try {
      const inviteSnap = await getDocs(
        query(collection(db, 'teacherInvites'), where('email', '==', emailLower))
      );
      const pending = inviteSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherInvite, 'id'>) }))
        .find((inv) => inv.status === TeacherInviteStatus.PENDING);
      if (pending) {
        pendingTeacherInvite = pending;
      }
    } catch {
      // Ignore if user cannot read invites
    }
  }

  let teacherApplication: TeacherApplication | null = null;
  try {
    const appSnap = await getDocs(
      query(collection(db, 'teacherApplications'), where('applicantUid', '==', user.uid))
    );
    const sorted = appSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherApplication, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    teacherApplication = sorted[0] ?? null;
  } catch {
    // Ignore if user cannot read applications
  }

  return { profile: null, pendingTeacherInvite, teacherApplication };
}

export async function acceptTeacherInviteAndCreateProfile(
  user: User,
  invite: TeacherInvite
): Promise<PlatformUser> {
  const userRef = doc(db, 'platformUsers', user.uid);
  const invitedRole =
    invite.inviteRole === PlatformRole.ADMIN ? PlatformRole.ADMIN : PlatformRole.TEACHER;
  const displayName = clampStr(
    user.displayName ||
      invite.displayName ||
      user.email?.split('@')[0] ||
      (invitedRole === PlatformRole.ADMIN ? 'Administrator' : 'Teacher'),
    BLUEPRINT_LIMITS.platformUser.displayNameMax
  );
  const email = clampStr(
    user.email || invite.email,
    BLUEPRINT_LIMITS.platformUser.emailMax
  ).toLowerCase();

  const userPayload: Record<string, unknown> = {
    uid: user.uid,
    email,
    displayName,
    role: invitedRole,
    status: PlatformAccountStatus.ACTIVE,
    permissions: invite.permissions,
    linkedStudentIds: [],
    inviteId: invite.id,
    gradeOrTitle: invitedRole === PlatformRole.ADMIN ? 'Platform Administrator' : 'Instructor',
    notificationPrefs: {
      homeworkAlerts: true,
      reportAlerts: true,
      announcementAlerts: true,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (invitedRole === PlatformRole.ADMIN) {
    userPayload.adminScopes = invite.adminScopes ?? { ...DEFAULT_ADMIN_SCOPES };
  }

  try {
    await setDoc(userRef, userPayload);

    await updateDoc(doc(db, 'teacherInvites', invite.id), {
      status: TeacherInviteStatus.ACCEPTED,
      acceptedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      actorUid: user.uid,
      actorEmail: email,
      actorRole: invitedRole,
      action:
        invitedRole === PlatformRole.ADMIN
          ? 'admin_invite_accepted'
          : 'teacher_invite_accepted',
      targetType: 'teacherInvite',
      targetId: invite.id,
      summary: `${displayName} (${email}) activated their ${invitedRole} account.`,
    });

    const snap = await getDoc(userRef);
    return snap.data() as PlatformUser;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `platformUsers/${user.uid}`);
  }
}

export async function registerLearnerAccount(
  user: User,
  role: PlatformRole.STUDENT | PlatformRole.PARENT,
  displayNameInput: string,
  gradeOrTitleInput?: string
): Promise<PlatformUser> {
  const userRef = doc(db, 'platformUsers', user.uid);
  const displayName =
    clampStr(displayNameInput || user.displayName || user.email?.split('@')[0] || 'Learner', BLUEPRINT_LIMITS.platformUser.displayNameMax);
  if (!displayName) throw new Error('Display name is required.');
  const email = clampStr(user.email || '', BLUEPRINT_LIMITS.platformUser.emailMax).toLowerCase();
  if (!email) throw new Error('A verified email address is required.');

  try {
    await setDoc(userRef, {
      uid: user.uid,
      email,
      displayName,
      role,
      status: PlatformAccountStatus.ACTIVE,
      permissions: { ...LEARNER_NO_TEACHER_PERMISSIONS },
      linkedStudentIds: [],
      gradeOrTitle: clampStr(
        gradeOrTitleInput || (role === PlatformRole.PARENT ? 'Parent / Guardian' : 'Student'),
        BLUEPRINT_LIMITS.platformUser.gradeOrTitleMax
      ),
      notificationPrefs: {
        homeworkAlerts: true,
        reportAlerts: true,
        announcementAlerts: true,
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      actorUid: user.uid,
      actorEmail: email,
      actorRole: role,
      action: 'learner_registered',
      targetType: 'platformUser',
      targetId: user.uid,
      summary: `${displayName} registered as a ${role} account.`,
    });

    if (role === PlatformRole.PARENT) {
      await createStaffNotificationBestEffort({
        actorUid: user.uid,
        actorEmail: email,
        actorName: displayName,
        actorRole: PlatformRole.PARENT,
        category: 'parent_registered',
        severity: 'info',
        actionStatus: 'info',
        title: `New parent registered: ${displayName}`,
        message: `${displayName} (${email}) completed self-registration and unlocked the Parent Dashboard.`,
        targetType: 'platformUser',
        targetId: user.uid,
      });
    }

    const snap = await getDoc(userRef);
    return snap.data() as PlatformUser;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `platformUsers/${user.uid}`);
  }
}

export async function updateOwnPlatformProfile(
  uid: string,
  updates: {
    displayName?: string;
    phone?: string;
    bio?: string;
    gradeOrTitle?: string;
    timezone?: string;
    notificationPrefs?: NotificationPrefs;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.displayName !== undefined) {
    const clean = clampStr(updates.displayName, BLUEPRINT_LIMITS.platformUser.displayNameMax);
    if (!clean) throw new Error('Display name cannot be empty.');
    payload.displayName = clean;
  }
  if (updates.phone !== undefined) {
    payload.phone = clampStr(updates.phone, BLUEPRINT_LIMITS.platformUser.phoneMax);
  }
  if (updates.bio !== undefined) {
    payload.bio = clampStr(updates.bio, BLUEPRINT_LIMITS.platformUser.bioMax);
  }
  if (updates.gradeOrTitle !== undefined) {
    payload.gradeOrTitle = clampStr(updates.gradeOrTitle, BLUEPRINT_LIMITS.platformUser.gradeOrTitleMax);
  }
  if (updates.timezone !== undefined) {
    payload.timezone = clampStr(updates.timezone, BLUEPRINT_LIMITS.platformUser.timezoneMax);
  }
  if (updates.notificationPrefs !== undefined) {
    payload.notificationPrefs = {
      homeworkAlerts: Boolean(updates.notificationPrefs.homeworkAlerts),
      reportAlerts: Boolean(updates.notificationPrefs.reportAlerts),
      announcementAlerts: Boolean(updates.notificationPrefs.announcementAlerts),
    };
  }

  try {
    await updateDoc(doc(db, 'platformUsers', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `platformUsers/${uid}`);
  }
}

export function subscribeOwnPlatformUser(
  uid: string,
  onData: (profile: PlatformUser | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'platformUsers', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as PlatformUser);
    },
    () => {
      // Handled by caller
    }
  );
}

// --- Platform Settings ---

export function subscribePlatformSettings(
  onData: (settings: PlatformSettings) => void
): () => void {
  return onSnapshot(
    doc(db, 'platformSettings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_PLATFORM_SETTINGS);
        return;
      }
      const data = snap.data() as Omit<PlatformSettings, 'id'>;
      onData({ id: 'global', ...data });
    },
    () => {
      onData(DEFAULT_PLATFORM_SETTINGS);
    }
  );
}

export async function savePlatformSettings(
  ownerUid: string,
  actorEmail: string,
  input: {
    platformName: string;
    tagline: string;
    supportEmail: string;
    registrationMode: 'open_learner_signup' | 'invite_only';
    globalBanner: string;
    defaultSubjects: Subject[];
    defaultCountry?: string;
    defaultCurriculumFrameworkId?: CurriculumFrameworkId;
  }
): Promise<void> {
  const platformName = clampStr(input.platformName, BLUEPRINT_LIMITS.platformSettings.platformNameMax);
  if (!platformName) throw new Error('Platform name is required.');
  const defaultSubjects = Array.from(new Set(input.defaultSubjects)).filter(
    (s) => s === Subject.MATHEMATICS || s === Subject.TECHNOLOGY
  );
  if (defaultSubjects.length === 0) throw new Error('Select at least one default subject.');

  const ref = doc(db, 'platformSettings', 'global');
  try {
    const existing = await getDoc(ref);
    const shared: Record<string, unknown> = {
      platformName,
      tagline: clampStr(input.tagline, BLUEPRINT_LIMITS.platformSettings.taglineMax),
      supportEmail: clampStr(input.supportEmail, BLUEPRINT_LIMITS.platformSettings.supportEmailMax),
      registrationMode: input.registrationMode,
      globalBanner: clampStr(input.globalBanner, BLUEPRINT_LIMITS.platformSettings.globalBannerMax),
      defaultSubjects,
      defaultCountry: clampStr(input.defaultCountry || 'Nigeria', 80),
      defaultCurriculumFrameworkId:
        input.defaultCurriculumFrameworkId || CurriculumFrameworkId.NG_NERDC,
      updatedByUid: ownerUid,
      updatedAt: serverTimestamp(),
    };
    if (!existing.exists()) {
      await setDoc(ref, {
        ...shared,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, shared);
    }

    await recordAuditLog({
      actorUid: ownerUid,
      actorEmail,
      actorRole: PlatformRole.OWNER,
      action: 'platform_settings_updated',
      targetType: 'platformSettings',
      targetId: 'global',
      summary: `Updated platform settings (${platformName}, framework: ${String(
        shared.defaultCurriculumFrameworkId
      )}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/global');
  }
}

// --- Student Invite Codes & Access Linking ---

function generateInviteCode(studentName: string): string {
  const slug = studentName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6) || 'STUDENT';
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `YC-${slug}-${rand}`;
}

export async function createStudentInvite(
  staffUid: string,
  student: Student,
  allowedRole: 'student' | 'parent' | 'any' = 'any'
): Promise<string> {
  const code = generateInviteCode(student.fullName);
  try {
    await setDoc(doc(db, 'studentInvites', code), {
      studentId: student.id,
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
      teacherId: student.teacherId,
      allowedRole,
      active: true,
      createdByUid: staffUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `studentInvites/${code}`);
  }
}

export async function toggleStudentInviteActive(code: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'studentInvites', code), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentInvites/${code}`);
  }
}

export async function deleteStudentInvite(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'studentInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `studentInvites/${code}`);
  }
}

export function subscribeStudentInvites(
  teacherId: string,
  isBootstrapOwner: boolean,
  onData: (invites: StudentInvite[]) => void
): () => void {
  const q = isBootstrapOwner
    ? query(collection(db, 'studentInvites'))
    : query(collection(db, 'studentInvites'), where('teacherId', '==', teacherId));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentInvite, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    () => {
      // Fallback safely
    }
  );
}

async function prependLinkedStudentIdToUser(uid: string, studentId: string): Promise<void> {
  const userRef = doc(db, 'platformUsers', uid);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) return;
  const userData = userSnap.data() as PlatformUser;
  if (userData.role !== PlatformRole.STUDENT && userData.role !== PlatformRole.PARENT) {
    return;
  }
  const existing = Array.isArray(userData.linkedStudentIds) ? userData.linkedStudentIds : [];
  const next = sanitizeUidList(
    [studentId, ...existing.filter((id) => id !== studentId)],
    BLUEPRINT_LIMITS.platformUser.maxLinkedStudents
  );
  await updateDoc(userRef, {
    linkedStudentIds: next,
    updatedAt: serverTimestamp(),
  });
}

export async function claimStudentInviteCode(
  user: User,
  rawCode: string,
  learnerRole: PlatformRole.STUDENT | PlatformRole.PARENT
): Promise<{ studentId: string; studentName: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code || !BLUEPRINT_LIMITS.idPattern.test(code)) {
    throw new Error('Enter a valid access code (letters, numbers, and hyphens only).');
  }

  const inviteRef = doc(db, 'studentInvites', code);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error('No active student invite code matches that code.');
  }
  const invite = inviteSnap.data() as Omit<StudentInvite, 'id'>;
  if (!invite.active) {
    throw new Error('This invite code has been deactivated by your teacher.');
  }
  if (
    invite.allowedRole !== 'any' &&
    invite.allowedRole !== learnerRole
  ) {
    throw new Error(
      `This invite code is reserved for a ${invite.allowedRole} account.`
    );
  }

  const studentRef = doc(db, 'students', invite.studentId);
  let alreadyLinked = false;
  try {
    const studentSnap = await getDoc(studentRef);
    if (studentSnap.exists()) {
      const data = studentSnap.data() as Student;
      alreadyLinked = (data.learnerAccessUids ?? []).includes(user.uid);
    }
  } catch {
    // Expected when learner does not yet have read access before claiming invite
  }

  if (!alreadyLinked) {
    try {
      await updateDoc(studentRef, {
        learnerAccessUids: arrayUnion(user.uid),
        lastClaimedInviteCode: code,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `students/${invite.studentId}`);
    }
  }

  await prependLinkedStudentIdToUser(user.uid, invite.studentId);

  await recordAuditLog({
    actorUid: user.uid,
    actorEmail: user.email || '',
    actorRole: learnerRole,
    action: 'student_invite_claimed',
    targetType: 'student',
    targetId: invite.studentId,
    summary: `${user.email || user.uid} claimed invite ${code} for ${invite.studentName}.`,
  });

  return { studentId: invite.studentId, studentName: invite.studentName };
}

export async function autoLinkPreAuthorizedStudents(user: User): Promise<string[]> {
  const emailLower = (user.email ?? '').trim().toLowerCase();
  if (!emailLower) return [];

  try {
    const snap = await getDocs(
      query(collection(db, 'students'), where('authorizedEmails', 'array-contains', emailLower))
    );
    const linkedIds: string[] = [];
    for (const d of snap.docs) {
      const student = d.data() as Student;
      const currentUids = student.learnerAccessUids ?? [];
      if (!currentUids.includes(user.uid)) {
        await updateDoc(d.ref, {
          learnerAccessUids: arrayUnion(user.uid),
          updatedAt: serverTimestamp(),
        });
      }
      await prependLinkedStudentIdToUser(user.uid, d.id);
      linkedIds.push(d.id);
    }
    return linkedIds;
  } catch {
    return [];
  }
}

// --- Server-Backed Learner Access Code API & Subscriptions ---

export interface GeneratedAccessCodeResponse {
  code: string;
  maskedCode: string;
  codeHash: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  allowedRole: 'student' | 'parent' | 'any';
  status: 'unused';
  expiresAtIso: string;
  generatedAtIso: string;
  generatedByUid: string;
  generatedByEmail: string;
  generatedByName: string;
  notes?: string;
}

export interface ValidateAccessCodeResponse {
  valid: boolean;
  canClaim: boolean;
  status: 'unused' | 'used' | 'expired' | 'revoked' | 'role_mismatch' | 'invalid';
  maskedCode: string;
  studentName?: string;
  allowedRole?: 'student' | 'parent' | 'any';
  expiresAtIso?: string;
  message: string;
}

export interface ClaimAccessCodeResponse {
  claimed: boolean;
  studentId: string;
  studentName: string;
  maskedCode: string;
  codeHash: string;
  usedAtIso: string;
}

export interface RetrievedAccessCodeResponse {
  code: string;
  maskedCode: string;
  codeHash: string;
  studentId: string;
  studentName: string;
  allowedRole: 'student' | 'parent' | 'any';
  expiresAtIso: string;
}

export async function generateLearnerAccessCodeApi(
  user: User,
  payload: {
    studentId: string;
    allowedRole?: 'student' | 'parent' | 'any';
    expiresInDays?: number;
    expiresAtIso?: string;
    replaceCodeHash?: string;
    notes?: string;
  }
): Promise<GeneratedAccessCodeResponse> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/generate', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as GeneratedAccessCodeResponse & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to generate learner access code.');
  }
  return data;
}

export async function bulkGenerateLearnerAccessCodesApi(
  user: User,
  payload: {
    studentIds: string[];
    allowedRole?: 'student' | 'parent' | 'any';
    expiresInDays?: number;
    expiresAtIso?: string;
    notes?: string;
  }
): Promise<{
  generated: GeneratedAccessCodeResponse[];
  errors: Array<{ studentId: string; message: string }>;
}> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/bulk-generate', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    generated: GeneratedAccessCodeResponse[];
    errors: Array<{ studentId: string; message: string }>;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to bulk-generate learner access codes.');
  }
  return {
    generated: data.generated || [],
    errors: data.errors || [],
  };
}

export async function revokeLearnerAccessCodeApi(
  user: User,
  codeHash: string,
  reason?: string
): Promise<{ revoked: boolean; codeHash: string; revokedAtIso: string }> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/revoke', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ codeHash, reason }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    revoked: boolean;
    codeHash: string;
    revokedAtIso: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to revoke learner access code.');
  }
  return data;
}

export async function retrieveLearnerAccessCodeApi(
  user: User,
  codeHash: string
): Promise<RetrievedAccessCodeResponse> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/retrieve', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ codeHash }),
  });
  const data = (await resp.json().catch(() => ({}))) as RetrievedAccessCodeResponse & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to retrieve active access code.');
  }
  return data;
}

export async function validateLearnerAccessCodeApi(
  user: User,
  code: string
): Promise<ValidateAccessCodeResponse> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/validate', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  const data = (await resp.json().catch(() => ({}))) as ValidateAccessCodeResponse & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to validate learner access code.');
  }
  return data;
}

export async function claimLearnerAccessCodeApi(
  user: User,
  code: string
): Promise<ClaimAccessCodeResponse> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/claim', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  const data = (await resp.json().catch(() => ({}))) as ClaimAccessCodeResponse & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to claim learner access code.');
  }
  return data;
}

export function subscribeLearnerAccessCodes(
  uid: string,
  isOwnerUser: boolean,
  canManageCodes: boolean,
  onData: (codes: LearnerAccessCode[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!isOwnerUser && !canManageCodes) {
    onData([]);
    return () => {};
  }

  if (isOwnerUser) {
    return onSnapshot(
      query(collection(db, 'learnerAccessCodes')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LearnerAccessCode, 'id'>) }))
          .sort((a, b) => (b.generatedAtIso || '').localeCompare(a.generatedAtIso || ''));
        onData(list);
      },
      (err) => {
        onError?.(
          err instanceof Error
            ? `Unable to load learner access codes: ${err.message}`
            : 'Unable to load learner access codes.'
        );
      }
    );
  }

  const adminMap = new Map<string, LearnerAccessCode>();
  const creatorMap = new Map<string, LearnerAccessCode>();
  const emit = () => {
    const merged = new Map<string, LearnerAccessCode>();
    adminMap.forEach((v, k) => merged.set(k, v));
    creatorMap.forEach((v, k) => merged.set(k, v));
    onData(
      Array.from(merged.values()).sort((a, b) =>
        (b.generatedAtIso || '').localeCompare(a.generatedAtIso || '')
      )
    );
  };

  const unsubAdmin = onSnapshot(
    query(collection(db, 'learnerAccessCodes'), where('adminAccessUids', 'array-contains', uid)),
    (snap) => {
      adminMap.clear();
      snap.docs.forEach((d) =>
        adminMap.set(d.id, { id: d.id, ...(d.data() as Omit<LearnerAccessCode, 'id'>) })
      );
      emit();
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load learner access codes: ${err.message}`
          : 'Unable to load learner access codes.'
      );
    }
  );

  const unsubCreated = onSnapshot(
    query(collection(db, 'learnerAccessCodes'), where('generatedByUid', '==', uid)),
    (snap) => {
      creatorMap.clear();
      snap.docs.forEach((d) =>
        creatorMap.set(d.id, { id: d.id, ...(d.data() as Omit<LearnerAccessCode, 'id'>) })
      );
      emit();
    },
    () => {
      // Secondary fallback listener
    }
  );

  return () => {
    unsubAdmin();
    unsubCreated();
  };
}

// --- Learner Link Requests ---

export async function submitLearnerLinkRequest(
  user: User,
  requesterRole: PlatformRole.STUDENT | PlatformRole.PARENT,
  requestedStudentName: string,
  inviteCode?: string
): Promise<string> {
  const cleanName = clampStr(
    requestedStudentName,
    BLUEPRINT_LIMITS.learnerLinkRequest.requestedStudentNameMax
  );
  if (!cleanName) throw new Error('Enter the student full name.');

  const adminAccessUids = await fetchActiveAdminUidsBestEffort();

  try {
    const payload: Record<string, unknown> = {
      requesterUid: user.uid,
      requesterEmail: clampStr(user.email || '', 160).toLowerCase(),
      requesterName: clampStr(user.displayName || user.email?.split('@')[0] || 'Learner', 120),
      requesterRole,
      requestedStudentName: cleanName,
      inviteCode: clampStr(inviteCode, BLUEPRINT_LIMITS.learnerLinkRequest.inviteCodeMax).toUpperCase(),
      status: LearnerLinkRequestStatus.PENDING,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (adminAccessUids.length > 0) payload.adminAccessUids = adminAccessUids;
    const ref = await addDoc(collection(db, 'learnerLinkRequests'), payload);
    await createStaffNotificationBestEffort({
      actorUid: user.uid,
      actorEmail: clampStr(user.email || '', 160).toLowerCase(),
      actorName: clampStr(user.displayName || user.email?.split('@')[0] || 'Learner', 120),
      actorRole: requesterRole,
      category: 'link_request',
      severity: 'info',
      actionStatus: 'pending',
      title: `New student link request for ${cleanName}`,
      message: `${user.displayName || user.email} (${requesterRole}) requested access to link with "${cleanName}".`,
      targetType: 'learnerLinkRequest',
      targetId: ref.id,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'learnerLinkRequests');
  }
}

export async function parentIssueStudentAccessCodeApi(
  user: User,
  payload: {
    studentId: string;
    expiresInDays?: number;
    notes?: string;
  }
): Promise<GeneratedAccessCodeResponse> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/access-codes/parent-issue-student', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as GeneratedAccessCodeResponse & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to generate student access code.');
  }
  return data;
}

export async function submitTeacherApplication(params: {
  user: User;
  displayName: string;
  phone?: string;
  subjects: Subject[];
  qualifications: string;
  experienceSummary: string;
  preferredGrades?: string;
}): Promise<TeacherApplication> {
  const { user } = params;
  const displayName = clampStr(
    params.displayName || user.displayName || user.email?.split('@')[0] || '',
    BLUEPRINT_LIMITS.teacherApplication.displayNameMax
  );
  if (!displayName) throw new Error('Your full name is required.');
  const email = clampStr(user.email || '', BLUEPRINT_LIMITS.teacherApplication.emailMax).toLowerCase();
  if (!email) throw new Error('A verified email address is required.');

  const qualifications = clampStr(
    params.qualifications,
    BLUEPRINT_LIMITS.teacherApplication.qualificationsMax
  );
  const experienceSummary = clampStr(
    params.experienceSummary,
    BLUEPRINT_LIMITS.teacherApplication.experienceSummaryMax
  );
  if (!qualifications) throw new Error('Please list your academic or technical qualifications.');
  if (!experienceSummary) throw new Error('Please share a brief summary of your teaching experience.');

  const subjects =
    params.subjects && params.subjects.length > 0
      ? params.subjects.slice(0, 2)
      : [Subject.TECHNOLOGY];
  const adminAccessUids = await fetchActiveAdminUidsBestEffort();
  const appRef = doc(collection(db, 'teacherApplications'));

  const docPayload: Record<string, unknown> = {
    applicantUid: user.uid,
    email,
    displayName,
    phone: clampStr(params.phone, BLUEPRINT_LIMITS.teacherApplication.phoneMax),
    subjects,
    qualifications,
    experienceSummary,
    preferredGrades: clampStr(
      params.preferredGrades,
      BLUEPRINT_LIMITS.teacherApplication.preferredGradesMax
    ),
    status: 'pending',
    ...(adminAccessUids.length > 0 ? { adminAccessUids } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(appRef, docPayload);
    await createStaffNotificationBestEffort({
      actorUid: user.uid,
      actorEmail: email,
      actorName: displayName,
      actorRole: PlatformRole.TEACHER,
      category: 'teacher_application',
      severity: 'info',
      actionStatus: 'pending',
      title: `New teacher application: ${displayName}`,
      message: `${displayName} (${email}) applied to teach ${subjects.join(', ')}. Review in Applications & Notifications.`,
      targetType: 'teacherApplication',
      targetId: appRef.id,
    });
    const snap = await getDoc(appRef);
    return {
      id: appRef.id,
      ...(snap.exists()
        ? (snap.data() as Omit<TeacherApplication, 'id'>)
        : (docPayload as unknown as Omit<TeacherApplication, 'id'>)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'teacherApplications');
  }
}

export function subscribeOwnTeacherApplication(
  uid: string,
  onData: (application: TeacherApplication | null) => void
): () => void {
  if (!uid) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'teacherApplications'), where('applicantUid', '==', uid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherApplication, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list[0] ?? null);
    },
    () => onData(null)
  );
}

export function subscribeTeacherApplications(
  uid: string,
  isOwnerUser: boolean,
  canManageTeachers: boolean,
  onData: (apps: TeacherApplication[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!isOwnerUser && !canManageTeachers) {
    onData([]);
    return () => {};
  }
  const q = isOwnerUser
    ? query(collection(db, 'teacherApplications'))
    : query(
        collection(db, 'teacherApplications'),
        where('adminAccessUids', 'array-contains', uid)
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherApplication, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load teacher applications: ${err.message}`
          : 'Unable to load teacher applications.'
      );
    }
  );
}

export async function reviewTeacherApplicationApi(
  user: User,
  payload: {
    applicationId: string;
    action: 'approved' | 'rejected';
    permissions?: TeacherPermissions;
    reviewNote?: string;
  }
): Promise<{
  applicationId: string;
  status: 'approved' | 'rejected';
  inviteId?: string;
  applicantEmail: string;
  applicantName: string;
  reviewedAtIso: string;
}> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/teacher-applications/review', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    applicationId: string;
    status: 'approved' | 'rejected';
    inviteId?: string;
    applicantEmail: string;
    applicantName: string;
    reviewedAtIso: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to review teacher application.');
  }
  return data;
}

export function subscribeStaffNotifications(
  uid: string,
  isOwnerUser: boolean,
  isAdminUser: boolean,
  onData: (notifications: StaffNotification[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!isOwnerUser && !isAdminUser) {
    onData([]);
    return () => {};
  }
  const q = isOwnerUser
    ? query(collection(db, 'staffNotifications'))
    : query(
        collection(db, 'staffNotifications'),
        where('adminAccessUids', 'array-contains', uid)
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffNotification, 'id'>) }))
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
      onData(list);
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load staff notifications: ${err.message}`
          : 'Unable to load staff notifications.'
      );
    }
  );
}

export async function markStaffNotificationRead(
  notifId: string,
  uid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffNotifications', notifId), {
      readByUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking UI ack
  }
}

export async function resolveStaffNotification(
  notifId: string,
  uid: string,
  actionStatus: 'resolved' | 'dismissed' = 'resolved'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffNotifications', notifId), {
      actionStatus,
      resolvedByUid: uid,
      resolvedAtIso: new Date().toISOString(),
      readByUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking UI ack
  }
}

export async function reportSecurityEventBestEffort(
  user: User | null,
  payload: {
    eventType: string;
    attemptedPath?: string;
    details: string;
  }
): Promise<void> {
  try {
    const token = user && user.emailVerified ? await user.getIdToken().catch(() => '') : '';
    await fetch('/api/security/report-event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Best-effort telemetry
  }
}

export function subscribeLearnerLinkRequests(
  uid: string,
  isStaff: boolean,
  isOwnerUser: boolean,
  onData: (requests: LearnerLinkRequest[]) => void,
  isAdminUser: boolean = false,
  onError?: (msg: string) => void
): () => void {
  const q = isStaff && isOwnerUser
    ? query(collection(db, 'learnerLinkRequests'))
    : isStaff && isAdminUser
    ? query(collection(db, 'learnerLinkRequests'), where('adminAccessUids', 'array-contains', uid))
    : isStaff
    ? query(collection(db, 'learnerLinkRequests'), where('teacherId', '==', uid))
    : query(collection(db, 'learnerLinkRequests'), where('requesterUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LearnerLinkRequest, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      onError?.(
        err instanceof Error
          ? `Unable to load link requests: ${err.message}`
          : 'Unable to load link requests.'
      );
    }
  );
}

const STUDENT_CHILD_COLLECTIONS = [
  'lessonPlans',
  'classReports',
  'aiReports',
  'homework',
  'resources',
  'monthlyReports',
  'integrationResources',
  'studentEnrollments',
  'studentCurricula',
] as const;

export async function syncStudentAccessAcrossCollections(
  studentId: string,
  updates: {
    teacherId?: string;
    assignedTeacherIds?: string[];
    learnerAccessUids?: string[];
    studentEmail?: string;
    guardianEmails?: string[];
    authorizedEmails?: string[];
  }
): Promise<void> {
  const studentPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.teacherId !== undefined) studentPayload.teacherId = updates.teacherId;
  if (updates.assignedTeacherIds !== undefined) {
    studentPayload.assignedTeacherIds = sanitizeUidList(
      updates.assignedTeacherIds,
      BLUEPRINT_LIMITS.student.maxAssignedTeachers
    );
  }
  if (updates.learnerAccessUids !== undefined) {
    studentPayload.learnerAccessUids = sanitizeUidList(
      updates.learnerAccessUids,
      BLUEPRINT_LIMITS.student.maxLearnerAccessUids
    );
  }
  if (updates.studentEmail !== undefined) {
    studentPayload.studentEmail = clampStr(updates.studentEmail, BLUEPRINT_LIMITS.student.emailMax).toLowerCase();
  }
  if (updates.guardianEmails !== undefined) {
    studentPayload.guardianEmails = sanitizeEmailList(updates.guardianEmails, 5);
  }
  if (updates.authorizedEmails !== undefined) {
    studentPayload.authorizedEmails = sanitizeEmailList(
      updates.authorizedEmails,
      BLUEPRINT_LIMITS.student.maxAuthorizedEmails
    );
  }

  await updateDoc(doc(db, 'students', studentId), studentPayload);

  // Build child payloads once
  const hasOwnershipChanges =
    updates.teacherId !== undefined || updates.assignedTeacherIds !== undefined;
  const hasLearnerChanges = updates.learnerAccessUids !== undefined;

  if (!hasOwnershipChanges && !hasLearnerChanges) return;

  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  for (const colName of STUDENT_CHILD_COLLECTIONS) {
    const snap = await getDocs(
      query(collection(db, colName), where('studentId', '==', studentId))
    );
    for (const d of snap.docs) {
      const childUpdate: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (updates.teacherId !== undefined) childUpdate.teacherId = updates.teacherId;
      if (updates.assignedTeacherIds !== undefined) {
        childUpdate.assignedTeacherIds = studentPayload.assignedTeacherIds;
      }
      // classReports are private to teachers/owner and must NOT receive learnerAccessUids
      if (hasLearnerChanges && colName !== 'classReports') {
        childUpdate.learnerAccessUids = studentPayload.learnerAccessUids;
      }
      if (Object.keys(childUpdate).length > 1) {
        ops.push({ ref: d.ref, data: childUpdate });
      }
    }
  }

  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      batch.update(op.ref, op.data);
    }
    await batch.commit();
  }
}

/**
 * Ensures any learnerAccessUids attached directly on Student docs (e.g., via invite code)
 * are propagated cleanly onto child collections when a teacher or owner loads the workspace.
 */
export async function reconcileStudentLearnerAccess(students: Student[]): Promise<void> {
  const candidates = students.filter(
    (s) => Array.isArray(s.learnerAccessUids) && s.learnerAccessUids.length > 0
  );
  if (candidates.length === 0) return;

  const childColsForLearners = [
    'lessonPlans',
    'aiReports',
    'homework',
    'resources',
    'monthlyReports',
    'integrationResources',
    'studentEnrollments',
    'studentCurricula',
  ] as const;

  const ops: Array<{ ref: ReturnType<typeof doc>; learnerAccessUids: string[] }> = [];

  for (const student of candidates) {
    const expected = sanitizeUidList(
      student.learnerAccessUids,
      BLUEPRINT_LIMITS.student.maxLearnerAccessUids
    );
    if (expected.length === 0) continue;

    for (const colName of childColsForLearners) {
      try {
        const snap = await getDocs(
          query(collection(db, colName), where('studentId', '==', student.id))
        );
        for (const d of snap.docs) {
          const data = d.data() as { learnerAccessUids?: string[] };
          const current = Array.isArray(data.learnerAccessUids) ? data.learnerAccessUids : [];
          const same =
            current.length === expected.length &&
            expected.every((uid) => current.includes(uid));
          if (!same) {
            ops.push({ ref: d.ref, learnerAccessUids: expected });
          }
        }
      } catch {
        // Ignore single-collection permission edge cases
      }
    }
  }

  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      batch.update(op.ref, {
        learnerAccessUids: op.learnerAccessUids,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

export async function reviewLearnerLinkRequest(params: {
  staffUser: PlatformUser;
  request: LearnerLinkRequest;
  action: 'approved' | 'rejected';
  student?: Student;
  reviewNote?: string;
}): Promise<void> {
  const { staffUser, request, action, student, reviewNote } = params;

  if (action === 'approved') {
    if (!student) {
      throw new Error('Select a student profile to approve this link request.');
    }
    const nextUids = sanitizeUidList(
      [...(student.learnerAccessUids ?? []), request.requesterUid],
      BLUEPRINT_LIMITS.student.maxLearnerAccessUids
    );
    const nextAuthEmails = sanitizeEmailList(
      [...(student.authorizedEmails ?? []), request.requesterEmail],
      BLUEPRINT_LIMITS.student.maxAuthorizedEmails
    );

    await syncStudentAccessAcrossCollections(student.id, {
      learnerAccessUids: nextUids,
      authorizedEmails: nextAuthEmails,
    });

    await updateDoc(doc(db, 'learnerLinkRequests', request.id), {
      status: LearnerLinkRequestStatus.APPROVED,
      studentId: student.id,
      teacherId: student.teacherId,
      reviewNote: clampStr(
        reviewNote || `Linked to ${student.fullName}`,
        BLUEPRINT_LIMITS.learnerLinkRequest.reviewNoteMax
      ),
      updatedAt: serverTimestamp(),
    });

    // If reviewer is owner, also mirror linkedStudentIds directly on requester's platformUser profile
    if (staffUser.role === PlatformRole.OWNER || isBootstrapOwnerEmail(staffUser.email)) {
      await prependLinkedStudentIdToUser(request.requesterUid, student.id);
    }

    await recordAuditLog({
      actorUid: staffUser.uid,
      actorEmail: staffUser.email,
      actorRole: staffUser.role,
      action: 'learner_link_approved',
      targetType: 'student',
      targetId: student.id,
      summary: `Approved ${request.requesterEmail} (${request.requesterRole}) access to ${student.fullName}.`,
    });
  } else {
    await updateDoc(doc(db, 'learnerLinkRequests', request.id), {
      status: LearnerLinkRequestStatus.REJECTED,
      reviewNote: clampStr(
        reviewNote || 'Link request declined.',
        BLUEPRINT_LIMITS.learnerLinkRequest.reviewNoteMax
      ),
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      actorUid: staffUser.uid,
      actorEmail: staffUser.email,
      actorRole: staffUser.role,
      action: 'learner_link_rejected',
      targetType: 'learnerLinkRequest',
      targetId: request.id,
      summary: `Declined link request from ${request.requesterEmail} for "${request.requestedStudentName}".`,
    });
  }
}

// --- Learner Workspace Subscriptions & Homework Submission ---

export interface LearnerWorkspaceCallbacks {
  onStudents: (students: Student[]) => void;
  onLessonPlans: (plans: LessonPlan[]) => void;
  onHomework: (items: Homework[]) => void;
  onResources: (resources: StudentResource[]) => void;
  onIntegrationResources: (resources: IntegrationResource[]) => void;
  onAiReports: (reports: ApprovedAiReport[]) => void;
  onMonthlyReports: (reports: MonthlyReport[]) => void;
  onAnnouncements: (announcements: PlatformAnnouncement[]) => void;
  onEnrollments?: (enrollments: StudentEnrollment[]) => void;
  onCurricula?: (curricula: StudentCurriculum[]) => void;
  onError: (msg: string) => void;
}

export function subscribeLearnerWorkspace(
  learnerUid: string,
  callbacks: LearnerWorkspaceCallbacks,
  linkedStudentIds?: string[]
): () => void {
  let disposed = false;
  let hasLoadedStudents = false;

  const sortStudents = (list: Student[]): Student[] =>
    list.sort((a, b) => a.fullName.localeCompare(b.fullName));

  const recoverStudentsOnce = async (): Promise<Student[] | null> => {
    try {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true).catch(() => undefined);
      }
      if (disposed) return null;
      const snap = await getDocs(
        query(collection(db, 'students'), where('learnerAccessUids', 'array-contains', learnerUid))
      );
      return sortStudents(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
      );
    } catch {
      if (disposed || !linkedStudentIds || linkedStudentIds.length === 0) {
        return null;
      }
      try {
        const docs = await Promise.allSettled(
          linkedStudentIds.map((sid) => getDoc(doc(db, 'students', sid)))
        );
        const recovered: Student[] = [];
        let anySucceeded = false;
        for (const res of docs) {
          if (res.status === 'fulfilled') {
            anySucceeded = true;
            if (res.value.exists()) {
              recovered.push({
                id: res.value.id,
                ...(res.value.data() as Omit<Student, 'id'>),
              });
            }
          }
        }
        return anySucceeded ? sortStudents(recovered) : null;
      } catch {
        return null;
      }
    }
  };

  const unsubStudents = onSnapshot(
    query(collection(db, 'students'), where('learnerAccessUids', 'array-contains', learnerUid)),
    (snap) => {
      hasLoadedStudents = true;
      const list = sortStudents(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
      );
      callbacks.onStudents(list);
    },
    (error) => {
      void (async () => {
        const recovered = await recoverStudentsOnce();
        if (disposed) return;
        if (recovered !== null) {
          hasLoadedStudents = true;
          callbacks.onStudents(recovered);
          return;
        }
        if (!hasLoadedStudents) {
          console.error('Learner students snapshot error:', error);
          callbacks.onError('Unable to load your student profile(s).');
        }
      })();
    }
  );

  // Exclude 'draft' plans directly in the query to match Firestore rule resource.data.status != 'draft'
  const unsubPlans = onSnapshot(
    query(
      collection(db, 'lessonPlans'),
      where('learnerAccessUids', 'array-contains', learnerUid),
      where('status', 'in', ['scheduled', 'upcoming', 'completed', 'cancelled'])
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LessonPlan, 'id'>) }))
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
      callbacks.onLessonPlans(list);
    },
    () => callbacks.onLessonPlans([])
  );

  const unsubHomework = onSnapshot(
    query(collection(db, 'homework'), where('learnerAccessUids', 'array-contains', learnerUid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Homework, 'id'>) }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      callbacks.onHomework(list);
    },
    () => callbacks.onHomework([])
  );

  const unsubResources = onSnapshot(
    query(collection(db, 'resources'), where('learnerAccessUids', 'array-contains', learnerUid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentResource, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      callbacks.onResources(list);
    },
    () => callbacks.onResources([])
  );

  const unsubIntRes = onSnapshot(
    query(
      collection(db, 'integrationResources'),
      where('learnerAccessUids', 'array-contains', learnerUid)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<IntegrationResource, 'id'>) }))
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      callbacks.onIntegrationResources(list);
    },
    () => callbacks.onIntegrationResources([])
  );

  const unsubAiReports = onSnapshot(
    query(
      collection(db, 'aiReports'),
      where('learnerAccessUids', 'array-contains', learnerUid),
      where('status', '==', 'approved')
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ApprovedAiReport, 'id'>) }))
        .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
      callbacks.onAiReports(list);
    },
    () => callbacks.onAiReports([])
  );

  const unsubMonthlyReports = onSnapshot(
    query(
      collection(db, 'monthlyReports'),
      where('learnerAccessUids', 'array-contains', learnerUid),
      where('status', '==', 'approved')
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyReport, 'id'>) }))
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
      callbacks.onMonthlyReports(list);
    },
    () => callbacks.onMonthlyReports([])
  );

  // Merge 'all' announcements + learner-targeted announcements
  const allMap = new Map<string, PlatformAnnouncement>();
  const targetedMap = new Map<string, PlatformAnnouncement>();
  const emitAnnouncements = () => {
    const merged = new Map<string, PlatformAnnouncement>();
    allMap.forEach((v, k) => merged.set(k, v));
    targetedMap.forEach((v, k) => merged.set(k, v));
    callbacks.onAnnouncements(
      Array.from(merged.values()).sort((a, b) => b.publishedAtIso.localeCompare(a.publishedAtIso))
    );
  };

  const unsubAnnAll = onSnapshot(
    query(collection(db, 'announcements'), where('audience', '==', 'all')),
    (snap) => {
      allMap.clear();
      snap.docs.forEach((d) => {
        allMap.set(d.id, { id: d.id, ...(d.data() as Omit<PlatformAnnouncement, 'id'>) });
      });
      emitAnnouncements();
    },
    () => emitAnnouncements()
  );

  const unsubAnnTargeted = onSnapshot(
    query(
      collection(db, 'announcements'),
      where('learnerAccessUids', 'array-contains', learnerUid),
      where('audience', 'in', ['learners', 'student'])
    ),
    (snap) => {
      targetedMap.clear();
      snap.docs.forEach((d) => {
        targetedMap.set(d.id, { id: d.id, ...(d.data() as Omit<PlatformAnnouncement, 'id'>) });
      });
      emitAnnouncements();
    },
    () => emitAnnouncements()
  );

  const unsubEnrollments = callbacks.onEnrollments
    ? onSnapshot(
        query(
          collection(db, 'studentEnrollments'),
          where('learnerAccessUids', 'array-contains', learnerUid)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentEnrollment, 'id'>) }))
            .sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
          callbacks.onEnrollments?.(list);
        },
        () => callbacks.onEnrollments?.([])
      )
    : undefined;

  const unsubCurricula = callbacks.onCurricula
    ? onSnapshot(
        query(
          collection(db, 'studentCurricula'),
          where('learnerAccessUids', 'array-contains', learnerUid)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentCurriculum, 'id'>) }))
            .sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
          callbacks.onCurricula?.(list);
        },
        () => callbacks.onCurricula?.([])
      )
    : undefined;

  return () => {
    disposed = true;
    unsubStudents();
    unsubPlans();
    unsubHomework();
    unsubResources();
    unsubIntRes();
    unsubAiReports();
    unsubMonthlyReports();
    unsubAnnAll();
    unsubAnnTargeted();
    unsubEnrollments?.();
    unsubCurricula?.();
  };
}

export async function submitLearnerHomework(
  homeworkId: string,
  input: {
    studentWorkSummary: string;
    submissionLinks: HomeworkLink[];
  }
): Promise<void> {
  const summary = clampStr(
    input.studentWorkSummary,
    BLUEPRINT_LIMITS.homework.studentWorkSummaryMax
  );
  const validKinds = new Set<string>(Object.values(HomeworkLinkKind));
  const cleanLinks = (input.submissionLinks ?? [])
    .slice(0, BLUEPRINT_LIMITS.homework.maxLinks)
    .map((link) => {
      const safeUrl = sanitizeHttpUrl(link.url);
      if (!safeUrl || safeUrl.length < 8) {
        throw new Error('Submission links must start with https:// or http://');
      }
      return {
        title: clampStr(link.title, BLUEPRINT_LIMITS.homework.linkTitleMax) || safeUrl.slice(0, 60),
        url: safeUrl,
        kind: validKinds.has(link.kind) ? link.kind : HomeworkLinkKind.OTHER,
      };
    });

  if (!summary && cleanLinks.length === 0) {
    throw new Error('Add a work summary or at least one submission link before submitting.');
  }

  try {
    await updateDoc(doc(db, 'homework', homeworkId), {
      status: HomeworkStatus.SUBMITTED,
      submittedDate: todayIsoDate(),
      studentWorkSummary: summary,
      submissionLinks: cleanLinks,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `homework/${homeworkId}`);
  }
}

// --- Announcements Management ---

export async function createAnnouncement(params: {
  author: PlatformUser;
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  student?: Student;
  allStudents?: Student[];
  staffUids?: string[];
}): Promise<string> {
  const { author, title, body, category, audience, student, allStudents = [], staffUids = [] } = params;
  const cleanTitle = clampStr(title, BLUEPRINT_LIMITS.announcement.titleMax);
  const cleanBody = clampStr(body, BLUEPRINT_LIMITS.announcement.bodyMax);
  if (!cleanTitle) throw new Error('Announcement title is required.');
  if (!cleanBody) throw new Error('Announcement message is required.');

  let learnerAccessUids: string[] = [];
  if (audience === 'student' && student) {
    learnerAccessUids = sanitizeUidList(
      student.learnerAccessUids,
      BLUEPRINT_LIMITS.announcement.maxLearnerAccessUids
    );
  } else if (audience === 'learners') {
    learnerAccessUids = sanitizeUidList(
      allStudents.flatMap((s) => s.learnerAccessUids ?? []),
      BLUEPRINT_LIMITS.announcement.maxLearnerAccessUids
    );
  }

  const payload: Record<string, unknown> = {
    teacherId: author.uid,
    authorName: clampStr(author.displayName, BLUEPRINT_LIMITS.announcement.authorNameMax) || 'Instructor',
    authorRole: author.role === PlatformRole.OWNER ? 'owner' : 'teacher',
    title: cleanTitle,
    body: cleanBody,
    category,
    audience,
    learnerAccessUids,
    publishedAtIso: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (audience === 'student' && student) {
    payload.studentId = student.id;
    payload.studentName = clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax);
  }
  if (audience === 'teachers') {
    payload.staffAccessUids = sanitizeUidList([author.uid, ...staffUids], 30);
  }

  try {
    const ref = await addDoc(collection(db, 'announcements'), payload);
    await recordAuditLog({
      actorUid: author.uid,
      actorEmail: author.email,
      actorRole: author.role,
      action: 'announcement_published',
      targetType: 'announcement',
      targetId: ref.id,
      summary: `Published "${cleanTitle}" to audience: ${audience}.`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'announcements');
  }
}

export async function deleteAnnouncement(announcementId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${announcementId}`);
  }
}

export function subscribeStaffAnnouncements(
  uid: string,
  isBootstrapOwner: boolean,
  onData: (announcements: PlatformAnnouncement[]) => void
): () => void {
  if (isBootstrapOwner) {
    return onSnapshot(
      query(collection(db, 'announcements')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformAnnouncement, 'id'>) }))
          .sort((a, b) => b.publishedAtIso.localeCompare(a.publishedAtIso));
        onData(list);
      },
      () => onData([])
    );
  }

  const ownMap = new Map<string, PlatformAnnouncement>();
  const allMap = new Map<string, PlatformAnnouncement>();
  const teachersMap = new Map<string, PlatformAnnouncement>();

  const emit = () => {
    const merged = new Map<string, PlatformAnnouncement>();
    ownMap.forEach((v, k) => merged.set(k, v));
    allMap.forEach((v, k) => merged.set(k, v));
    teachersMap.forEach((v, k) => merged.set(k, v));
    onData(
      Array.from(merged.values()).sort((a, b) => b.publishedAtIso.localeCompare(a.publishedAtIso))
    );
  };

  const u1 = onSnapshot(
    query(collection(db, 'announcements'), where('teacherId', '==', uid)),
    (snap) => {
      ownMap.clear();
      snap.docs.forEach((d) => ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<PlatformAnnouncement, 'id'>) }));
      emit();
    },
    () => emit()
  );
  const u2 = onSnapshot(
    query(collection(db, 'announcements'), where('audience', '==', 'all')),
    (snap) => {
      allMap.clear();
      snap.docs.forEach((d) => allMap.set(d.id, { id: d.id, ...(d.data() as Omit<PlatformAnnouncement, 'id'>) }));
      emit();
    },
    () => emit()
  );
  const u3 = onSnapshot(
    query(
      collection(db, 'announcements'),
      where('audience', '==', 'teachers'),
      where('staffAccessUids', 'array-contains', uid)
    ),
    (snap) => {
      teachersMap.clear();
      snap.docs.forEach((d) => teachersMap.set(d.id, { id: d.id, ...(d.data() as Omit<PlatformAnnouncement, 'id'>) }));
      emit();
    },
    () => emit()
  );

  return () => {
    u1();
    u2();
    u3();
  };
}

// --- Owner / Super Admin Governance & Admin Directory Sync ---

export interface OwnerGovernanceData {
  users: PlatformUser[];
  teacherInvites: TeacherInvite[];
  allStudents: Student[];
  allLessonPlans: LessonPlan[];
  allClassReports: ClassReport[];
  allHomework: Homework[];
  allAiReports: ApprovedAiReport[];
  allMonthlyReports: MonthlyReport[];
  allEnrollments: StudentEnrollment[];
  allCurricula: StudentCurriculum[];
  auditLogs: ActivityAuditLog[];
}

export function subscribeOwnerGovernance(
  isOwnerUser: boolean,
  callbacks: {
    onUsers: (users: PlatformUser[]) => void;
    onTeacherInvites: (invites: TeacherInvite[]) => void;
    onAllStudents: (students: Student[]) => void;
    onAllLessonPlans: (plans: LessonPlan[]) => void;
    onAllClassReports: (reports: ClassReport[]) => void;
    onAllHomework: (homework: Homework[]) => void;
    onAllAiReports: (aiReports: ApprovedAiReport[]) => void;
    onAllMonthlyReports: (reports: MonthlyReport[]) => void;
    onAllEnrollments?: (enrollments: StudentEnrollment[]) => void;
    onAllCurricula?: (curricula: StudentCurriculum[]) => void;
    onAuditLogs: (logs: ActivityAuditLog[]) => void;
    onError?: (msg: string) => void;
  }
): () => void {
  if (!isOwnerUser) {
    return () => {};
  }

  const reportErr = (label: string, err: unknown) => {
    callbacks.onError?.(
      err instanceof Error ? `Unable to load ${label}: ${err.message}` : `Unable to load ${label}.`
    );
  };

  const uUsers = onSnapshot(
    query(collection(db, 'platformUsers')),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as PlatformUser)
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      callbacks.onUsers(list);
    },
    (err) => reportErr('platform users', err)
  );

  const uInvites = onSnapshot(
    query(collection(db, 'teacherInvites')),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherInvite, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      callbacks.onTeacherInvites(list);
    },
    (err) => reportErr('staff invitations', err)
  );

  const uStudents = onSnapshot(
    query(collection(db, 'students')),
    (snap) => {
      callbacks.onAllStudents(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName))
      );
    },
    (err) => reportErr('students', err)
  );

  const uPlans = onSnapshot(
    query(collection(db, 'lessonPlans')),
    (snap) => {
      callbacks.onAllLessonPlans(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LessonPlan, 'id'>) }))
      );
    },
    (err) => reportErr('lesson plans', err)
  );

  const uReports = onSnapshot(
    query(collection(db, 'classReports')),
    (snap) => {
      callbacks.onAllClassReports(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassReport, 'id'>) }))
      );
    },
    (err) => reportErr('class reports', err)
  );

  const uHomework = onSnapshot(
    query(collection(db, 'homework')),
    (snap) => {
      callbacks.onAllHomework(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Homework, 'id'>) }))
      );
    },
    (err) => reportErr('homework', err)
  );

  const uAi = onSnapshot(
    query(collection(db, 'aiReports')),
    (snap) => {
      callbacks.onAllAiReports(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ApprovedAiReport, 'id'>) }))
      );
    },
    (err) => reportErr('AI reports', err)
  );

  const uMonthly = onSnapshot(
    query(collection(db, 'monthlyReports')),
    (snap) => {
      callbacks.onAllMonthlyReports(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyReport, 'id'>) }))
      );
    },
    (err) => reportErr('monthly reports', err)
  );

  const uLogs = onSnapshot(
    query(collection(db, 'auditLogs')),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityAuditLog, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      callbacks.onAuditLogs(list);
    },
    (err) => reportErr('audit logs', err)
  );

  const uEnrollments = callbacks.onAllEnrollments
    ? onSnapshot(
        query(collection(db, 'studentEnrollments')),
        (snap) => {
          callbacks.onAllEnrollments?.(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentEnrollment, 'id'>) }))
          );
        },
        (err) => reportErr('student enrolments', err)
      )
    : undefined;

  const uCurricula = callbacks.onAllCurricula
    ? onSnapshot(
        query(collection(db, 'studentCurricula')),
        (snap) => {
          callbacks.onAllCurricula?.(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentCurriculum, 'id'>) }))
          );
        },
        (err) => reportErr('student curricula', err)
      )
    : undefined;

  return () => {
    uUsers();
    uInvites();
    uStudents();
    uPlans();
    uReports();
    uHomework();
    uAi();
    uMonthly();
    uLogs();
    uEnrollments?.();
    uCurricula?.();
  };
}

const ADMIN_SCOPED_COLLECTIONS = [
  'students',
  'learnerAccessCodes',
  'learnerLinkRequests',
  'studentEnrollments',
  'studentCurricula',
  'paymentAgreements',
  'paymentTransactions',
  'pricingHistory',
  'teacherApplications',
  'staffNotifications',
] as const;

export async function syncAdminDirectoryAndAccess(
  ownerUid: string,
  activeAdminUids: string[]
): Promise<void> {
  const cleanAdminUids = sanitizeUidList(
    activeAdminUids,
    BLUEPRINT_LIMITS.student.maxAdminAccessUids
  );

  try {
    const dirRef = doc(db, 'adminDirectory', 'active');
    const existingDir = await getDoc(dirRef);
    if (!existingDir.exists()) {
      await setDoc(dirRef, {
        activeAdminUids: cleanAdminUids,
        updatedByUid: ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(dirRef, {
        activeAdminUids: cleanAdminUids,
        updatedByUid: ownerUid,
        updatedAt: serverTimestamp(),
      });
    }

    const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
    for (const colName of ADMIN_SCOPED_COLLECTIONS) {
      try {
        const snap = await getDocs(query(collection(db, colName)));
        for (const d of snap.docs) {
          const cur = Array.isArray((d.data() as { adminAccessUids?: unknown }).adminAccessUids)
            ? ((d.data() as { adminAccessUids: string[] }).adminAccessUids)
            : [];
          const same =
            cur.length === cleanAdminUids.length &&
            cleanAdminUids.every((id) => cur.includes(id));
          if (!same) {
            ops.push({
              ref: d.ref,
              data: {
                adminAccessUids: cleanAdminUids,
                ...(colName !== 'pricingHistory' ? { updatedAt: serverTimestamp() } : {}),
              },
            });
          }
        }
      } catch {
        // Ignore single-collection failure
      }
    }

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        batch.update(op.ref, op.data);
      }
      await batch.commit();
    }
  } catch {
    // Best-effort sync
  }
}

export async function ensureAdminDirectorySynced(
  ownerUid: string,
  users: PlatformUser[]
): Promise<void> {
  const activeAdminUids = sanitizeUidList(
    users
      .filter((u) => u.role === PlatformRole.ADMIN && u.status === PlatformAccountStatus.ACTIVE)
      .map((u) => u.uid),
    BLUEPRINT_LIMITS.student.maxAdminAccessUids
  ).sort();

  try {
    const dirSnap = await getDoc(doc(db, 'adminDirectory', 'active'));
    const existingRaw = dirSnap.exists()
      ? (dirSnap.data() as { activeAdminUids?: unknown }).activeAdminUids
      : null;
    const existingUids = Array.isArray(existingRaw)
      ? sanitizeUidList(
          existingRaw.filter((id): id is string => typeof id === 'string'),
          BLUEPRINT_LIMITS.student.maxAdminAccessUids
        ).sort()
      : [];

    const matches =
      dirSnap.exists() &&
      existingUids.length === activeAdminUids.length &&
      existingUids.every((id, idx) => id === activeAdminUids[idx]);

    if (!matches) {
      await syncAdminDirectoryAndAccess(ownerUid, activeAdminUids);
    }
  } catch {
    // Non-blocking auto-sync
  }
}

export function subscribeAdminWorkspace(
  adminUid: string,
  scopes: AdminScopes,
  callbacks: {
    onStudents: (students: Student[]) => void;
    onEnrollments: (enrollments: StudentEnrollment[]) => void;
    onCurricula: (curricula: StudentCurriculum[]) => void;
    onLinkRequests: (requests: LearnerLinkRequest[]) => void;
    onAccessCodes: (codes: LearnerAccessCode[]) => void;
    onError?: (msg: string) => void;
  }
): () => void {
  const reportErr = (label: string, err: unknown) => {
    callbacks.onError?.(
      err instanceof Error ? `Unable to load ${label}: ${err.message}` : `Unable to load ${label}.`
    );
  };

  let unsubStudents: (() => void) | undefined;
  if (scopes.canManageStudents || scopes.canManageAccessCodes || scopes.canManageLinkRequests) {
    const adminMap = new Map<string, Student>();
    const ownMap = new Map<string, Student>();
    const emitStudents = () => {
      const merged = new Map<string, Student>();
      adminMap.forEach((v, k) => merged.set(k, v));
      ownMap.forEach((v, k) => merged.set(k, v));
      callbacks.onStudents(
        Array.from(merged.values()).sort((a, b) => a.fullName.localeCompare(b.fullName))
      );
    };
    const u1 = onSnapshot(
      query(collection(db, 'students'), where('adminAccessUids', 'array-contains', adminUid)),
      (snap) => {
        adminMap.clear();
        snap.docs.forEach((d) =>
          adminMap.set(d.id, { id: d.id, ...(d.data() as Omit<Student, 'id'>) })
        );
        emitStudents();
      },
      (err) => {
        reportErr('admin students', err);
        emitStudents();
      }
    );
    const u2 = onSnapshot(
      query(collection(db, 'students'), where('teacherId', '==', adminUid)),
      (snap) => {
        ownMap.clear();
        snap.docs.forEach((d) =>
          ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<Student, 'id'>) })
        );
        emitStudents();
      },
      () => {
        // Secondary owned-by-admin listener
      }
    );
    unsubStudents = () => {
      u1();
      u2();
    };
  }

  let unsubEnrollments: (() => void) | undefined;
  if (scopes.canManageStudents || scopes.canManageCourses) {
    const adminMap = new Map<string, StudentEnrollment>();
    const ownMap = new Map<string, StudentEnrollment>();
    const emitEnrollments = () => {
      const merged = new Map<string, StudentEnrollment>();
      adminMap.forEach((v, k) => merged.set(k, v));
      ownMap.forEach((v, k) => merged.set(k, v));
      callbacks.onEnrollments(Array.from(merged.values()));
    };
    const u1 = onSnapshot(
      query(collection(db, 'studentEnrollments'), where('adminAccessUids', 'array-contains', adminUid)),
      (snap) => {
        adminMap.clear();
        snap.docs.forEach((d) =>
          adminMap.set(d.id, { id: d.id, ...(d.data() as Omit<StudentEnrollment, 'id'>) })
        );
        emitEnrollments();
      },
      (err) => reportErr('admin enrolments', err)
    );
    const u2 = onSnapshot(
      query(collection(db, 'studentEnrollments'), where('teacherId', '==', adminUid)),
      (snap) => {
        ownMap.clear();
        snap.docs.forEach((d) =>
          ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<StudentEnrollment, 'id'>) })
        );
        emitEnrollments();
      },
      () => {}
    );
    unsubEnrollments = () => {
      u1();
      u2();
    };
  }

  let unsubCurricula: (() => void) | undefined;
  if (scopes.canManageStudents || scopes.canManageCourses) {
    const adminMap = new Map<string, StudentCurriculum>();
    const ownMap = new Map<string, StudentCurriculum>();
    const emitCurricula = () => {
      const merged = new Map<string, StudentCurriculum>();
      adminMap.forEach((v, k) => merged.set(k, v));
      ownMap.forEach((v, k) => merged.set(k, v));
      callbacks.onCurricula(Array.from(merged.values()));
    };
    const u1 = onSnapshot(
      query(collection(db, 'studentCurricula'), where('adminAccessUids', 'array-contains', adminUid)),
      (snap) => {
        adminMap.clear();
        snap.docs.forEach((d) =>
          adminMap.set(d.id, { id: d.id, ...(d.data() as Omit<StudentCurriculum, 'id'>) })
        );
        emitCurricula();
      },
      (err) => reportErr('admin curricula', err)
    );
    const u2 = onSnapshot(
      query(collection(db, 'studentCurricula'), where('teacherId', '==', adminUid)),
      (snap) => {
        ownMap.clear();
        snap.docs.forEach((d) =>
          ownMap.set(d.id, { id: d.id, ...(d.data() as Omit<StudentCurriculum, 'id'>) })
        );
        emitCurricula();
      },
      () => {}
    );
    unsubCurricula = () => {
      u1();
      u2();
    };
  }

  const unsubRequests = scopes.canManageLinkRequests
    ? subscribeLearnerLinkRequests(
        adminUid,
        true,
        false,
        callbacks.onLinkRequests,
        true,
        callbacks.onError
      )
    : undefined;

  const unsubCodes = scopes.canManageAccessCodes
    ? subscribeLearnerAccessCodes(adminUid, false, true, callbacks.onAccessCodes, callbacks.onError)
    : undefined;

  return () => {
    unsubStudents?.();
    unsubEnrollments?.();
    unsubCurricula?.();
    unsubRequests?.();
    unsubCodes?.();
  };
}

export async function createTeacherInvite(params: {
  owner: PlatformUser;
  email: string;
  displayName: string;
  permissions: TeacherPermissions;
  inviteRole?: PlatformRole.TEACHER | PlatformRole.ADMIN;
  adminScopes?: AdminScopes;
}): Promise<string> {
  const email = params.email.trim().toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Enter a valid staff email address.');
  const displayName = clampStr(params.displayName, 120);
  if (!displayName) throw new Error('Staff member full name is required.');
  const inviteRole =
    params.inviteRole === PlatformRole.ADMIN ? PlatformRole.ADMIN : PlatformRole.TEACHER;

  try {
    const payload: Record<string, unknown> = {
      email,
      displayName,
      status: TeacherInviteStatus.PENDING,
      inviteRole,
      permissions: params.permissions,
      invitedByUid: params.owner.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (inviteRole === PlatformRole.ADMIN) {
      payload.adminScopes = params.adminScopes ?? { ...DEFAULT_ADMIN_SCOPES };
    }
    const ref = await addDoc(collection(db, 'teacherInvites'), payload);

    await recordAuditLog({
      actorUid: params.owner.uid,
      actorEmail: params.owner.email,
      actorRole: params.owner.role,
      action: inviteRole === PlatformRole.ADMIN ? 'admin_invited' : 'teacher_invited',
      targetType: 'teacherInvite',
      targetId: ref.id,
      summary: `Authorized ${inviteRole} invite for ${displayName} (${email}).`,
    });

    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'teacherInvites');
  }
}

export async function updateTeacherInvitePermissionsOrStatus(params: {
  owner: PlatformUser;
  invite: TeacherInvite;
  status?: TeacherInviteStatus;
  permissions?: TeacherPermissions;
  adminScopes?: AdminScopes;
}): Promise<void> {
  const { owner, invite, status, permissions, adminScopes } = params;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (status !== undefined) payload.status = status;
  if (permissions !== undefined) payload.permissions = permissions;
  if (adminScopes !== undefined) payload.adminScopes = adminScopes;

  try {
    await updateDoc(doc(db, 'teacherInvites', invite.id), payload);
    await recordAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email,
      actorRole: owner.role,
      action: 'teacher_invite_updated',
      targetType: 'teacherInvite',
      targetId: invite.id,
      summary: `Updated invite for ${invite.email} (status: ${status ?? invite.status}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teacherInvites/${invite.id}`);
  }
}

export async function updatePlatformUserAdmin(params: {
  owner: PlatformUser;
  targetUser: PlatformUser;
  role?: PlatformRole;
  status?: PlatformAccountStatus;
  permissions?: TeacherPermissions;
  adminScopes?: AdminScopes;
  allUsersSnapshot?: PlatformUser[];
}): Promise<void> {
  const { owner, targetUser, role, status, permissions, adminScopes, allUsersSnapshot } = params;
  if (owner.role !== PlatformRole.OWNER && !isBootstrapOwnerEmail(owner.email)) {
    throw new Error('Only the Platform Owner may modify user roles, permissions, or account status.');
  }
  if (
    isBootstrapOwnerEmail(targetUser.email) &&
    ((role && role !== PlatformRole.OWNER) || status === PlatformAccountStatus.SUSPENDED)
  ) {
    throw new Error('The primary platform owner account cannot be downgraded or suspended.');
  }

  const nextRole = role ?? targetUser.role;
  const nextStatus = status ?? targetUser.status;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (role !== undefined) payload.role = role;
  if (status !== undefined) payload.status = status;
  if (permissions !== undefined) payload.permissions = permissions;
  if (adminScopes !== undefined) {
    payload.adminScopes = adminScopes;
  } else if (role === PlatformRole.ADMIN && !targetUser.adminScopes) {
    payload.adminScopes = { ...DEFAULT_ADMIN_SCOPES };
  } else if (role === PlatformRole.OWNER) {
    payload.adminScopes = { ...OWNER_ADMIN_SCOPES };
  } else if (role && role !== PlatformRole.ADMIN) {
    payload.adminScopes = { ...NONE_ADMIN_SCOPES };
  }

  try {
    await updateDoc(doc(db, 'platformUsers', targetUser.uid), payload);

    // Sync active Admin UIDs directory whenever role/status involves admin
    const touchesAdmin =
      targetUser.role === PlatformRole.ADMIN || nextRole === PlatformRole.ADMIN;
    if (touchesAdmin) {
      const baseUsers = allUsersSnapshot ?? [];
      const activeAdmins = baseUsers
        .map((u) =>
          u.uid === targetUser.uid ? { ...u, role: nextRole, status: nextStatus } : u
        )
        .filter(
          (u) => u.role === PlatformRole.ADMIN && u.status === PlatformAccountStatus.ACTIVE
        )
        .map((u) => u.uid);
      if (
        nextRole === PlatformRole.ADMIN &&
        nextStatus === PlatformAccountStatus.ACTIVE &&
        !activeAdmins.includes(targetUser.uid)
      ) {
        activeAdmins.push(targetUser.uid);
      }
      await syncAdminDirectoryAndAccess(owner.uid, activeAdmins);
    }

    await recordAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email,
      actorRole: owner.role,
      action: 'user_permissions_updated',
      targetType: 'platformUser',
      targetId: targetUser.uid,
      summary: `Updated ${targetUser.email}: role=${nextRole}, status=${nextStatus}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `platformUsers/${targetUser.uid}`);
  }
}

export async function reassignStudentTeachers(params: {
  owner: PlatformUser;
  student: Student;
  primaryTeacherId: string;
  assignedTeacherIds: string[];
}): Promise<void> {
  const { owner, student, primaryTeacherId, assignedTeacherIds } = params;
  const cleanAssigned = sanitizeUidList(
    assignedTeacherIds.filter((id) => id !== primaryTeacherId),
    BLUEPRINT_LIMITS.student.maxAssignedTeachers
  );

  await syncStudentAccessAcrossCollections(student.id, {
    teacherId: primaryTeacherId,
    assignedTeacherIds: cleanAssigned,
  });

  await recordAuditLog({
    actorUid: owner.uid,
    actorEmail: owner.email,
    actorRole: owner.role,
    action: 'student_teacher_assigned',
    targetType: 'student',
    targetId: student.id,
    summary: `Assigned ${student.fullName} to primary teacher ${primaryTeacherId} (${cleanAssigned.length} co-teachers).`,
  });
}
