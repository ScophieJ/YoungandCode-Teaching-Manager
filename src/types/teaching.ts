import type { Timestamp } from 'firebase/firestore';

export enum Subject {
  MATHEMATICS = 'Mathematics',
  TECHNOLOGY = 'Technology',
}

export enum StudentStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum LessonPlanStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  UPCOMING = 'upcoming',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export function isScheduledLessonStatus(status: LessonPlanStatus): boolean {
  return status === LessonPlanStatus.SCHEDULED || status === LessonPlanStatus.UPCOMING;
}

export function formatLessonStatusLabel(status: LessonPlanStatus): string {
  switch (status) {
    case LessonPlanStatus.DRAFT:
      return 'Draft';
    case LessonPlanStatus.SCHEDULED:
    case LessonPlanStatus.UPCOMING:
      return 'Scheduled';
    case LessonPlanStatus.COMPLETED:
      return 'Completed';
    case LessonPlanStatus.CANCELLED:
      return 'Cancelled';
    default:
      return status;
  }
}

export enum ClassReportStatus {
  IN_PROGRESS = 'in_progress',
  DRAFT = 'draft',
  COMPLETED = 'completed',
}

export function formatClassStatusLabel(status: ClassReportStatus): string {
  switch (status) {
    case ClassReportStatus.IN_PROGRESS:
      return 'In Progress';
    case ClassReportStatus.DRAFT:
      return 'Draft';
    case ClassReportStatus.COMPLETED:
      return 'Completed';
    default:
      return status;
  }
}

export enum UnderstandingLevel {
  DEVELOPING = 'developing',
  STEADY = 'steady',
  STRONG = 'strong',
  MASTERED = 'mastered',
}

export enum HomeworkStatus {
  ASSIGNED = 'assigned',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
  // Legacy values preserved for backwards compatibility with existing Firestore records
  PENDING = 'pending',
  REVIEWED = 'reviewed',
}

export type CanonicalHomeworkStatus =
  | 'assigned'
  | 'submitted'
  | 'under_review'
  | 'completed'
  | 'overdue';

export enum HomeworkLinkKind {
  GOOGLE_DOC = 'google_doc',
  MIRO = 'miro',
  YOUTUBE = 'youtube',
  WORKSHEET = 'worksheet',
  OTHER = 'other',
}

export interface HomeworkLink {
  title: string;
  url: string;
  kind: HomeworkLinkKind;
}

export function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getEffectiveHomeworkStatus(
  item: { status: HomeworkStatus | string; dueDate?: string },
  referenceDate: string = localTodayIso()
): CanonicalHomeworkStatus {
  switch (item.status) {
    case HomeworkStatus.COMPLETED:
    case HomeworkStatus.REVIEWED:
      return 'completed';
    case HomeworkStatus.UNDER_REVIEW:
      return 'under_review';
    case HomeworkStatus.SUBMITTED:
      return 'submitted';
    case HomeworkStatus.OVERDUE:
      return 'overdue';
    case HomeworkStatus.ASSIGNED:
    case HomeworkStatus.PENDING:
    default:
      if (item.dueDate && item.dueDate < referenceDate) {
        return 'overdue';
      }
      return 'assigned';
  }
}

export function isHomeworkCompleted(item: {
  status: HomeworkStatus | string;
}): boolean {
  return (
    item.status === HomeworkStatus.COMPLETED ||
    item.status === HomeworkStatus.REVIEWED
  );
}

export function formatHomeworkStatusLabel(
  status: CanonicalHomeworkStatus | HomeworkStatus | string
): string {
  switch (status) {
    case HomeworkStatus.ASSIGNED:
    case HomeworkStatus.PENDING:
      return 'Assigned';
    case HomeworkStatus.SUBMITTED:
      return 'Submitted';
    case HomeworkStatus.UNDER_REVIEW:
      return 'Under Review';
    case HomeworkStatus.COMPLETED:
    case HomeworkStatus.REVIEWED:
      return 'Completed';
    case HomeworkStatus.OVERDUE:
      return 'Overdue';
    default:
      return String(status);
  }
}

export function detectHomeworkLinkKind(url: string): HomeworkLinkKind {
  const lower = url.trim().toLowerCase();
  if (lower.includes('docs.google.com') || lower.includes('drive.google.com')) {
    return HomeworkLinkKind.GOOGLE_DOC;
  }
  if (lower.includes('miro.com')) {
    return HomeworkLinkKind.MIRO;
  }
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
    return HomeworkLinkKind.YOUTUBE;
  }
  return HomeworkLinkKind.OTHER;
}

export function formatHomeworkLinkKindLabel(kind: HomeworkLinkKind | string): string {
  switch (kind) {
    case HomeworkLinkKind.GOOGLE_DOC:
      return 'Google Doc';
    case HomeworkLinkKind.MIRO:
      return 'Miro Board';
    case HomeworkLinkKind.YOUTUBE:
      return 'YouTube Video';
    case HomeworkLinkKind.WORKSHEET:
      return 'Worksheet';
    case HomeworkLinkKind.OTHER:
    default:
      return 'External Link';
  }
}

export enum ResourceType {
  WORKSHEET = 'worksheet',
  LINK = 'link',
  GUIDE = 'guide',
  EXERCISE = 'exercise',
}

export enum MonthlyReportStatus {
  DRAFT = 'draft',
  APPROVED = 'approved',
}

export enum IntegrationCategory {
  VIDEO_CONFERENCING = 'video_conferencing',
  LMS = 'lms',
  AI_TOOLS = 'ai_tools',
  DOCUMENTS_STORAGE = 'documents_storage',
  MATH_WHITEBOARDS = 'math_whiteboards',
  CODING_TOOLS = 'coding_tools',
  DESIGN_CREATIVITY = 'design_creativity',
  COMMUNICATION = 'communication',
  ASSESSMENT_QUIZZES = 'assessment_quizzes',
  FILE_SHARING = 'file_sharing',
  PRODUCTIVITY_SCHEDULING = 'productivity_scheduling',
  OTHER = 'other',
}

export enum IntegrationMethod {
  DIRECT_LINK = 'direct_link',
  OAUTH = 'oauth',
  API = 'api',
  WEBHOOK = 'webhook',
  CUSTOM = 'custom',
}

export enum IntegrationConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  CONFIGURATION_REQUIRED = 'configuration_required',
}

export type IntegrationAccentColor =
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'teal'
  | 'emerald'
  | 'orange'
  | 'amber'
  | 'rose'
  | 'slate';

export enum IntegrationResourceKind {
  BOARD = 'board',
  DOCUMENT = 'document',
  MEETING = 'meeting',
  ASSIGNMENT = 'assignment',
  REPOSITORY = 'repository',
  OTHER = 'other',
}

export enum ResourceSyncStatus {
  NOT_SYNCED = 'not_synced',
  SYNC_SUCCESSFUL = 'sync_successful',
  SYNC_FAILED = 'sync_failed',
  PERMISSION_REQUIRED = 'permission_required',
  AWAITING_CREDENTIALS = 'awaiting_credentials',
}

export enum CaptureSessionStatus {
  ACTIVE = 'active',
  STOPPED = 'stopped',
  DRAFT_GENERATED = 'draft_generated',
  APPROVED = 'approved',
}

export enum CapturedSourceType {
  BOARD_SNAPSHOT = 'board_snapshot',
  BOARD_DIFF = 'board_diff',
  TRANSCRIPT = 'transcript',
  DOCUMENT = 'document',
  ASSIGNMENT = 'assignment',
  WEBHOOK_EVENT = 'webhook_event',
  TEACHER_EVIDENCE = 'teacher_evidence',
}

export enum CapturePhase {
  LESSON_START = 'lesson_start',
  DURING_LESSON = 'during_lesson',
  LESSON_END = 'lesson_end',
  POST_LESSON = 'post_lesson',
}

export type NavTab =
  | 'dashboard'
  | 'students'
  | 'courses'
  | 'lesson-plans'
  | 'class-sessions'
  | 'homework'
  | 'monthly-reports'
  | 'integrations'
  | 'announcements'
  | 'access-codes'
  | 'admin-console'
  | 'profile'
  | 'owner-admin';

export type LearnerNavTab =
  | 'dashboard'
  | 'enrol'
  | 'curriculum'
  | 'payments'
  | 'schedule'
  | 'homework'
  | 'resources'
  | 'reports'
  | 'achievements'
  | 'notifications'
  | 'profile';

export type PortalExperience = 'public' | 'learner' | 'teacher';

export enum PlatformRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  TEACHER = 'teacher',
  STUDENT = 'student',
  PARENT = 'parent',
}

export enum PlatformAccountStatus {
  ACTIVE = 'active',
  PENDING = 'pending',
  SUSPENDED = 'suspended',
}

export interface TeacherPermissions {
  canManageStudents: boolean;
  canManageLessonPlans: boolean;
  canManageClassReports: boolean;
  canUseAiReports: boolean;
  canManageHomework: boolean;
  canManageMonthlyReports: boolean;
  canManageIntegrations: boolean;
}

export interface AdminScopes {
  canManageAccessCodes: boolean;
  canManageStudents: boolean;
  canManageCourses: boolean;
  canManageLinkRequests: boolean;
  canManagePricing: boolean;
  canManagePayments: boolean;
  canManageTeachers: boolean;
}

export const DEFAULT_ADMIN_SCOPES: AdminScopes = {
  canManageAccessCodes: true,
  canManageStudents: true,
  canManageCourses: true,
  canManageLinkRequests: true,
  canManagePricing: false,
  canManagePayments: false,
  canManageTeachers: false,
};

export const OWNER_ADMIN_SCOPES: AdminScopes = {
  canManageAccessCodes: true,
  canManageStudents: true,
  canManageCourses: true,
  canManageLinkRequests: true,
  canManagePricing: true,
  canManagePayments: true,
  canManageTeachers: true,
};

export const NONE_ADMIN_SCOPES: AdminScopes = {
  canManageAccessCodes: false,
  canManageStudents: false,
  canManageCourses: false,
  canManageLinkRequests: false,
  canManagePricing: false,
  canManagePayments: false,
  canManageTeachers: false,
};

export const DEFAULT_TEACHER_PERMISSIONS: TeacherPermissions = {
  canManageStudents: true,
  canManageLessonPlans: true,
  canManageClassReports: true,
  canUseAiReports: true,
  canManageHomework: true,
  canManageMonthlyReports: true,
  canManageIntegrations: true,
};

export const LEARNER_NO_TEACHER_PERMISSIONS: TeacherPermissions = {
  canManageStudents: false,
  canManageLessonPlans: false,
  canManageClassReports: false,
  canUseAiReports: false,
  canManageHomework: false,
  canManageMonthlyReports: false,
  canManageIntegrations: false,
};

export interface NotificationPrefs {
  homeworkAlerts: boolean;
  reportAlerts: boolean;
  announcementAlerts: boolean;
}

export interface PlatformUser {
  uid: string;
  email: string;
  displayName: string;
  role: PlatformRole;
  status: PlatformAccountStatus;
  permissions: TeacherPermissions;
  adminScopes?: AdminScopes;
  linkedStudentIds: string[];
  inviteId?: string;
  phone?: string;
  bio?: string;
  gradeOrTitle?: string;
  timezone?: string;
  notificationPrefs?: NotificationPrefs;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export enum TeacherInviteStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REVOKED = 'revoked',
}

export interface TeacherInvite {
  id: string;
  email: string;
  displayName: string;
  status: TeacherInviteStatus;
  inviteRole?: 'teacher' | 'admin';
  permissions: TeacherPermissions;
  adminScopes?: AdminScopes;
  invitedByUid: string;
  acceptedByUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LearnerAccessCodeStatus = 'unused' | 'used' | 'revoked';
export type EffectiveAccessCodeStatus = 'unused' | 'used' | 'expired' | 'revoked';

export interface LearnerAccessCode {
  id: string; // 64-char SHA-256/HMAC hex hash
  maskedCode: string; // e.g. ZHA-••••-••••-W2VN
  encryptedCode?: string; // Server-side AES-256-GCM ciphertext (never decrypted on client)
  studentId: string;
  studentName: string;
  teacherId: string;
  adminAccessUids?: string[];
  allowedRole: 'student' | 'parent' | 'any';
  status: LearnerAccessCodeStatus;
  generatedByUid: string;
  generatedByEmail: string;
  generatedByName: string;
  generatedByRole: 'owner' | 'admin' | 'parent';
  generatedAtIso: string;
  expiresAtIso: string;
  expiresAt?: Timestamp;
  usedAtIso?: string;
  usedByUid?: string;
  usedByEmail?: string;
  revokedAtIso?: string;
  revokedByUid?: string;
  revokedByEmail?: string;
  revokeReason?: string;
  notes?: string;
  replacedByCodeHash?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TeacherApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface TeacherApplication {
  id: string;
  applicantUid: string;
  email: string;
  displayName: string;
  phone?: string;
  subjects: Subject[];
  qualifications: string;
  experienceSummary: string;
  preferredGrades?: string;
  status: TeacherApplicationStatus;
  requestedPermissions?: TeacherPermissions;
  approvedInviteId?: string;
  reviewedByUid?: string;
  reviewedByEmail?: string;
  reviewNote?: string;
  reviewedAtIso?: string;
  adminAccessUids?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type StaffNotificationCategory =
  | 'parent_registered'
  | 'child_profile_created'
  | 'teacher_application'
  | 'link_request'
  | 'enrolment_created'
  | 'payment_event'
  | 'security_alert';

export type StaffNotificationSeverity = 'info' | 'warning' | 'alert';
export type StaffNotificationActionStatus = 'info' | 'pending' | 'resolved' | 'dismissed';

export interface StaffNotification {
  id: string;
  category: StaffNotificationCategory;
  severity: StaffNotificationSeverity;
  actionStatus: StaffNotificationActionStatus;
  title: string;
  message: string;
  actorUid: string;
  actorEmail?: string;
  actorName?: string;
  actorRole?: PlatformRole;
  targetType?: string;
  targetId?: string;
  readByUids: string[];
  adminAccessUids?: string[];
  resolvedByUid?: string;
  resolvedAtIso?: string;
  createdAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function getEffectiveAccessCodeStatus(
  code: Pick<LearnerAccessCode, 'status' | 'expiresAtIso'>,
  nowMs: number = Date.now()
): EffectiveAccessCodeStatus {
  if (code.status === 'used') return 'used';
  if (code.status === 'revoked') return 'revoked';
  const expMs = Date.parse(code.expiresAtIso);
  if (Number.isFinite(expMs) && expMs <= nowMs) {
    return 'expired';
  }
  return 'unused';
}

export interface StudentInvite {
  id: string; // Uppercase alphanumeric invite code, e.g., YC-TAHIR-4829
  studentId: string;
  studentName: string;
  teacherId: string;
  allowedRole: 'student' | 'parent' | 'any';
  active: boolean;
  expiresAtIso?: string;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export enum LearnerLinkRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export interface LearnerLinkRequest {
  id: string;
  requesterUid: string;
  requesterEmail: string;
  requesterName: string;
  requesterRole: 'student' | 'parent';
  requestedStudentName: string;
  inviteCode?: string;
  studentId?: string;
  teacherId?: string;
  status: LearnerLinkRequestStatus;
  reviewNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AnnouncementCategory =
  | 'general'
  | 'schedule'
  | 'homework'
  | 'achievement'
  | 'system';

export type AnnouncementAudience = 'all' | 'learners' | 'teachers' | 'student';

export interface PlatformAnnouncement {
  id: string;
  teacherId: string;
  authorName: string;
  authorRole: 'owner' | 'teacher';
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  studentId?: string;
  studentName?: string;
  learnerAccessUids: string[];
  staffAccessUids?: string[];
  publishedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlatformSettings {
  id: string;
  platformName: string;
  tagline: string;
  supportEmail: string;
  registrationMode: 'open_learner_signup' | 'invite_only';
  globalBanner: string;
  defaultSubjects: Subject[];
  defaultCountry?: string;
  defaultCurriculumFrameworkId?: CurriculumFrameworkId;
  updatedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActivityAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: PlatformRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface TeacherProfile {
  uid: string;
  displayName: string;
  email: string;
  seededDefaults: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Student {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  studentEmail?: string;
  guardianEmails?: string[];
  authorizedEmails?: string[];
  learnerAccessUids?: string[];
  lastClaimedInviteCode?: string;
  fullName: string;
  subjects: Subject[];
  age?: string;
  grade?: string;
  educationLevel?: string;
  curriculumFrameworkId?: CurriculumFrameworkId;
  school?: string;
  ageGroup?: string;
  guardianName?: string;
  teachingNotes?: string;
  learningGoals?: string;
  progressSummary?: string;
  mathLevel?: string;
  techLevel?: string;
  status: StudentStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LessonPlan {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  studentId: string;
  studentName: string;
  subject: Subject;
  topic: string;
  scheduledDate: string;
  scheduledTime?: string;
  durationMinutes?: number;
  learningObjectives: string;
  previousKnowledge?: string;
  lessonIntroduction?: string;
  teachingMaterials?: string;
  activities: string;
  practicalExercises?: string;
  classwork?: string;
  homework?: string;
  expectedOutcomes?: string;
  status: LessonPlanStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClassReport {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  studentId: string;
  studentName: string;
  subject: Subject;
  lessonPlanId?: string;
  topic: string;
  sessionDate: string;
  durationMinutes: number;
  startedAtIso?: string;
  objectivesCovered?: string;
  conceptsTaught?: string;
  activitiesCompleted?: string;
  practicalExercisesPerformed?: string;
  classworkGiven?: string;
  studentParticipation?: string;
  understoodWell?: string;
  struggledWith?: string;
  challengesEncountered?: string;
  homeworkAssigned?: string;
  teacherObservations?: string;
  recommendationsNextFocus?: string;
  notes?: string;
  progressNotes?: string;
  understandingLevel: UnderstandingLevel;
  status: ClassReportStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiReportDraft {
  studentName: string;
  subject: Subject;
  lessonTopic: string;
  dateAndDuration: string;
  learningObjectivesCovered: string;
  conceptsTaught: string;
  activitiesAndExercisesCompleted: string;
  studentParticipation: string;
  demonstratedUnderstanding: string;
  areasRequiringImprovement: string;
  challengesEncountered: string;
  homeworkAssigned: string;
  teacherObservations: string;
  recommendedNextSteps: string;
}

export interface ApprovedAiReport extends AiReportDraft {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  studentId: string;
  classReportId: string;
  sessionDate: string;
  status: 'approved';
  approvedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Homework {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  studentId: string;
  studentName: string;
  subject: Subject;
  title: string;
  instructions?: string;
  questionsOrTasks?: string;
  assignedDate?: string;
  dueDate: string;
  status: HomeworkStatus;
  supportingLinks?: HomeworkLink[];
  lessonPlanId?: string;
  classReportId?: string;
  submittedDate?: string;
  studentWorkSummary?: string;
  submissionLinks?: HomeworkLink[];
  score?: string;
  feedback?: string;
  areasForImprovement?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentResource {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  studentId: string;
  subject: Subject;
  title: string;
  resourceType: ResourceType;
  url?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MonthlySubjectAssessment {
  subject: Subject;
  classesCompletedCount: number;
  criteriaFocus: string;
  coverageSummary: string;
  performanceAssessment: string;
  nextSubjectFocus: string;
}

export interface MonthlyReportDraft {
  studentName: string;
  gradeAndAge: string;
  monthKey: string;
  reportYear: number;
  reportMonth: number;
  reportingMonthLabel: string;
  subjectsCovered: string;
  completedClassesCount: number;
  approvedAiReportsCount: number;
  totalInstructionMinutes: number;
  homeworkAssignedCount: number;
  homeworkCompletedCount: number;
  homeworkOutstandingCount: number;
  topicsCovered: string;
  skillsAndConceptsIntroduced: string;
  practicalActivitiesAndProjects: string;
  learningObjectivesAchieved: string;
  conceptUnderstanding: string;
  applicationOfLearning: string;
  participationAndEngagement: string;
  areasOfStrength: string;
  areasRequiringDevelopment: string;
  subjectAssessments: MonthlySubjectAssessment[];
  homeworkAssignedSummary: string;
  homeworkCompletionStatus: string;
  assessmentResultsAndFeedback: string;
  specificDifficultiesObserved: string;
  conceptsNeedingRevision: string;
  skillsRequiringPractice: string;
  overallMonthlyAssessment: string;
  progressMadeDuringMonth: string;
  recommendedTeachingApproachAndTargets: string;
  conclusion: string;
  curriculumComparisonSummary?: string;
}

export interface MonthlyReport extends MonthlyReportDraft {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  studentId: string;
  status: MonthlyReportStatus;
  approvedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeacherIntegration {
  id: string;
  teacherId: string;
  catalogId: string;
  isCustom: boolean;
  name: string;
  description?: string;
  category: IntegrationCategory;
  iconKey: string;
  accentColor: IntegrationAccentColor;
  websiteUrl?: string;
  loginUrl?: string;
  apiDocsUrl?: string;
  integrationMethod: IntegrationMethod;
  supportedMethods: IntegrationMethod[];
  status: IntegrationConnectionStatus;
  usageNotes?: string;
  permissionsSummary?: string;
  connectedAtIso?: string;
  lastSyncedAtIso?: string;
  pinnedToQuickLaunch?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IntegrationResource {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  providerId: string;
  integrationId?: string;
  externalId?: string;
  resourceKind: IntegrationResourceKind;
  title: string;
  description?: string;
  externalUrl: string;
  studentId: string;
  studentName: string;
  lessonPlanId?: string;
  subject?: Subject;
  syncStatus: ResourceSyncStatus;
  syncError?: string;
  lastSyncedAtIso?: string;
  itemCount: number;
  snapshotSummary?: string;
  snapshotStateJson?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CaptureSession {
  id: string;
  teacherId: string;
  classReportId?: string;
  lessonPlanId?: string;
  studentId: string;
  studentName: string;
  subject: Subject;
  topic: string;
  status: CaptureSessionStatus;
  selectedProviders: string[];
  associationConfirmed: boolean;
  startedAtIso: string;
  stoppedAtIso?: string;
  latestDraftJson?: string;
  approvedAtIso?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CapturedActivity {
  id: string;
  teacherId: string;
  captureSessionId: string;
  classReportId?: string;
  lessonPlanId?: string;
  studentId: string;
  providerId: string;
  sourceType: CapturedSourceType;
  capturePhase: CapturePhase;
  sourceTitle: string;
  sourceUrl?: string;
  externalItemId?: string;
  content: string;
  metadataSummary?: string;
  includedInDraft: boolean;
  excludedReason?: string;
  capturedAtIso: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GeneratedLessonDraftFromCapture {
  topicsCovered: string;
  conceptsExplained: string;
  activitiesPerformed: string;
  examplesAndExercisesCompleted: string;
  studentContributionsAndResponses: string;
  evidenceOfUnderstanding: string;
  areasRequiringFurtherAttention: string;
  homeworkAndNextSteps: string;
  evidenceLimitationsNote: string;
  suggestedUnderstandingLevel:
    | 'developing'
    | 'steady'
    | 'strong'
    | 'mastered'
    | 'undetermined';
}

// --- Course Catalogue & Automatic Curriculum Assignment System ---

export type CourseDivision = 'technology' | 'academic';

export enum TechCategory {
  PROGRAMMING_SOFTWARE = 'Programming and Software Development',
  CYBERSECURITY = 'Cybersecurity',
  NETWORKING_IT_SUPPORT = 'Networking and IT Support',
  GRAPHICS_DIGITAL_MEDIA = 'Graphics Design and Digital Media',
  DATA_AI = 'Data and Artificial Intelligence',
  EMERGING_TECH = 'Emerging Technologies',
}

export enum CurriculumFrameworkId {
  NG_NERDC = 'ng_nerdc',
  UK_CAMBRIDGE = 'uk_cambridge',
  US_K12 = 'us_k12',
  INTERNATIONAL_STEM = 'international_stem',
}

export type AcademicGradeLevel =
  | 'Primary 1'
  | 'Primary 2'
  | 'Primary 3'
  | 'Primary 4'
  | 'Primary 5'
  | 'Primary 6'
  | 'JSS 1'
  | 'JSS 2'
  | 'JSS 3'
  | 'SS 1'
  | 'SS 2'
  | 'SS 3';

export type TechSkillLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type CurriculumFrameworkScope = CurriculumFrameworkId | 'universal';

export interface CurriculumFrameworkConfig {
  id: CurriculumFrameworkId;
  country: string;
  name: string;
  shortLabel: string;
  description: string;
  gradeAliases: Record<string, string>;
}

export type CurriculumTopicKind = 'lesson' | 'project' | 'revision' | 'assessment';

export type TopicComplexity = 'foundational' | 'standard' | 'intensive';

export type TopicProgressStatus = 'pending' | 'in_progress' | 'completed' | 'needs_revision';

export interface CatalogCourse {
  id: string;
  code: string;
  title: string;
  division: CourseDivision;
  category: string;
  description: string;
  applicableLevels: string[];
  applicableFrameworks: string[];
  defaultDurationWeeks: number;
  availableDurationMonths?: number[];
  defaultDurationMonths?: number;
  recommendedSessionsPerWeek?: number;
  expectedHoursPerWeek?: number;
  legacySubject: Subject;
  isActive: boolean;
  isSystemCourse: boolean;
  visibility: 'catalog';
  sortOrder: number;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CurriculumModuleSummary {
  moduleId: string;
  title: string;
  termLabel: string;
  summary: string;
}

export interface CurriculumTopic {
  topicId: string;
  moduleTitle: string;
  weekNumber: number;
  termLabel: string;
  title: string;
  subtopics: string[];
  learningObjectives: string;
  practicalActivities: string;
  projects: string;
  classwork: string;
  homework: string;
  assessmentTasks: string;
  expectedOutcomes: string;
  topicKind?: CurriculumTopicKind;
  complexity?: TopicComplexity;
  estimatedHours?: number;
  prerequisiteTopicIds?: string[];
}

export interface CurriculumTemplate {
  id: string;
  courseId: string;
  courseTitle: string;
  division: CourseDivision;
  category: string;
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkScope;
  termOrDuration: string;
  availableDurationMonths?: number[];
  defaultDurationMonths?: number;
  recommendedSessionsPerWeek?: number;
  expectedHoursPerWeek?: number;
  learningObjectives: string;
  expectedOutcomes: string;
  modules: CurriculumModuleSummary[];
  topics: CurriculumTopic[];
  status: 'active' | 'archived';
  version: number;
  visibility: 'catalog';
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export enum EnrollmentStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
}

export interface StudentEnrollment {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  adminAccessUids?: string[];
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  division: CourseDivision;
  category: string;
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkId;
  curriculumId?: string;
  hasMatchingTemplate: boolean;
  needsTemplateAttention: boolean;
  templateMatchNote?: string;
  status: EnrollmentStatus;
  enrolledDateIso: string;
  durationMonths?: number;
  startDateIso?: string;
  expectedCompletionDateIso?: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
  plannedProgressPercent?: number;
  completedTopicsCount: number;
  totalTopicsCount: number;
  progressPercent: number;
  customizedManually: boolean;
  reviewPendingGradeChange?: boolean;
  previousGradeOrLevel?: string;
  paymentAgreementId?: string;
  paymentStatus?: 'paid' | 'active_subscription' | 'past_due' | 'staff_assigned' | 'pending_pricing' | 'refunded';
  enrolmentSource?: 'staff' | 'parent_checkout' | 'parent_direct';
  migratedAtIso?: string;
  migrationSource?: string;
  migrationNeedsConfirmation?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// --- Parent Enrolment, Payment & Pricing Management System ---

export type PaymentGatewayProvider = 'paystack' | 'flutterwave';

export type PaymentCurrency = 'NGN' | 'USD' | 'GBP' | 'GHS' | 'KES' | 'EUR';

export type PaymentArrangementType =
  | 'one_time'
  | 'monthly_recurring'
  | 'fixed_instalments'
  | 'both';

export type MonthlyPaymentMode = 'monthly_recurring' | 'fixed_instalments';

export type SelectedCheckoutPlanType =
  | 'one_time'
  | 'monthly_recurring'
  | 'fixed_instalments';

export type BillingStartRule = 'immediate' | 'first_of_next_month' | 'custom_days';

export type PaymentTransactionStatus =
  | 'initialized'
  | 'pending'
  | 'abandoned'
  | 'failed'
  | 'cancelled'
  | 'succeeded'
  | 'refunded'
  | 'partially_refunded';

export type PaymentAgreementStatus =
  | 'active'
  | 'completed'
  | 'past_due'
  | 'paused'
  | 'cancelled'
  | 'refunded';

export type PaymentTransactionKind =
  | 'one_time'
  | 'initial_monthly'
  | 'monthly_instalment'
  | 'recurring_renewal'
  | 'retry';

export type PaymentNotificationType =
  | 'payment_succeeded'
  | 'enrolment_confirmed'
  | 'upcoming_monthly'
  | 'payment_failed'
  | 'payment_overdue'
  | 'retry_prompt'
  | 'refund_processed'
  | 'agreement_updated';

export interface ProgrammePricing {
  id: string; // matches courseId
  courseId: string;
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
  pricingStatus: 'configured' | 'unconfigured';
  visibility: 'catalog';
  updatedByUid: string;
  updatedByEmail: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PricingHistoryRecord {
  id: string;
  courseId: string;
  courseTitle: string;
  currency: PaymentCurrency;
  previousSnapshotJson: string;
  newSnapshotJson: string;
  changeSummary: string;
  reason: string;
  changedByUid: string;
  changedByEmail: string;
  createdAt?: Timestamp;
}

export interface PaymentAgreement {
  id: string;
  parentUid: string;
  parentEmail: string;
  parentName: string;
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  enrolmentId: string;
  provider: PaymentGatewayProvider;
  selectedPlanType: SelectedCheckoutPlanType;
  currency: PaymentCurrency;
  agreedOneTimeAmount: number | null;
  agreedMonthlyAmount: number | null;
  agreedRegistrationFee: number | null;
  agreedTotalAmount: number | null;
  totalInstalments: number | null;
  paidInstalmentsCount: number;
  amountPaidTotal: number;
  outstandingBalance: number | null;
  nextPaymentDateIso: string;
  billingStartRule: BillingStartRule;
  billingCycleDays: number;
  gatewayCustomerCode: string;
  gatewayPlanCode: string;
  gatewaySubscriptionCode: string;
  status: PaymentAgreementStatus;
  priceLockedAtIso: string;
  overrideReason: string;
  overrideByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentTransaction {
  id: string; // matches reference
  reference: string;
  receiptNumber: string;
  parentUid: string;
  parentEmail: string;
  parentName: string;
  studentId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  enrolmentId: string;
  paymentAgreementId: string;
  provider: PaymentGatewayProvider;
  providerTransactionId: string;
  kind: PaymentTransactionKind;
  selectedPlanType: SelectedCheckoutPlanType;
  currency: PaymentCurrency;
  amount: number;
  registrationFeeComponent: number;
  instalmentNumber: number;
  status: PaymentTransactionStatus;
  gatewayStatusDetail: string;
  paidAtIso: string;
  refundedAmount: number;
  refundedAtIso: string;
  refundReason: string;
  refundedByUid: string;
  webhookVerified: boolean;
  serverVerifiedAtIso: string;
  verificationAttestation: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentNotification {
  id: string;
  parentUid: string;
  studentId: string;
  studentName: string;
  courseTitle: string;
  transactionId: string;
  enrolmentId: string;
  type: PaymentNotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentGatewayConfig {
  id: string; // 'active'
  activeProvider: PaymentGatewayProvider;
  mode: 'test' | 'live';
  livePaymentsEnabled: boolean;
  paystackReady: boolean;
  flutterwaveReady: boolean;
  defaultCurrency: PaymentCurrency;
  webhookEndpointPath: string;
  lastVerifiedAtIso: string;
  updatedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const SUPPORTED_PAYMENT_CURRENCIES: PaymentCurrency[] = [
  'NGN',
  'USD',
  'GBP',
  'GHS',
  'KES',
  'EUR',
];

export function isFeeConfigured(amount: number | null | undefined): amount is number {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
}

export function formatProgrammeFee(
  amount: number | null | undefined,
  currency: string = 'NGN'
): string {
  if (!isFeeConfigured(amount)) {
    return 'Price to be announced';
  }
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export function isPricingOptionCheckoutReady(
  pricing: ProgrammePricing | null | undefined,
  planType: SelectedCheckoutPlanType
): boolean {
  if (!pricing || !pricing.isOpenForEnrolment) return false;
  if (planType === 'one_time') {
    const allowsOneTime =
      pricing.paymentArrangement === 'one_time' || pricing.paymentArrangement === 'both';
    return allowsOneTime && pricing.oneTimeEnabled && isFeeConfigured(pricing.oneTimeAmount);
  }
  const allowsMonthly =
    pricing.paymentArrangement === 'monthly_recurring' ||
    pricing.paymentArrangement === 'fixed_instalments' ||
    pricing.paymentArrangement === 'both';
  if (!allowsMonthly || !pricing.monthlyEnabled || !isFeeConfigured(pricing.monthlyAmount)) {
    return false;
  }
  if (planType === 'fixed_instalments') {
    return (
      typeof pricing.instalmentCount === 'number' &&
      Number.isFinite(pricing.instalmentCount) &&
      pricing.instalmentCount >= 2
    );
  }
  return true;
}

export type CurriculumPaceStatus = 'on_track' | 'accelerated' | 'needs_reinforcement';

export interface StudentTopicProgress extends CurriculumTopic {
  completed: boolean;
  status?: TopicProgressStatus;
  targetDateIso?: string;
  targetEndDateIso?: string;
  isSupplementary?: boolean;
  assessmentScore?: string;
  assessmentOutcome?: string;
  taughtDateIso?: string;
  lessonNotes?: string;
  understandingLevel?: UnderstandingLevel | '';
  customActivities?: string;
  paceAdjustedWeeks?: number;
}

export interface StudentCurriculum {
  id: string;
  teacherId: string;
  assignedTeacherIds?: string[];
  learnerAccessUids?: string[];
  adminAccessUids?: string[];
  studentId: string;
  studentName: string;
  enrollmentId: string;
  courseId: string;
  courseTitle: string;
  division: CourseDivision;
  category: string;
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkId;
  templateId: string;
  templateVersion: number;
  termOrDuration: string;
  durationMonths?: number;
  startDateIso?: string;
  expectedCompletionDateIso?: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
  plannedProgressPercent?: number;
  scheduleVersion?: number;
  migratedAtIso?: string;
  learningObjectives: string;
  expectedOutcomes: string;
  paceStatus: CurriculumPaceStatus;
  paceAdjustmentNotes?: string;
  customizedManually: boolean;
  reviewPendingGradeChange?: boolean;
  status: 'active' | 'completed' | 'archived';
  modules: CurriculumModuleSummary[];
  topics: StudentTopicProgress[];
  completedTopicsCount: number;
  totalTopicsCount: number;
  progressPercent: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  student: {
    fullNameMax: 120,
    ageMax: 20,
    gradeMax: 60,
    schoolMax: 160,
    ageGroupMax: 60,
    guardianNameMax: 120,
    teachingNotesMax: 2000,
    learningGoalsMax: 1500,
    progressSummaryMax: 2000,
    levelMax: 120,
    emailMax: 160,
    maxAssignedTeachers: 5,
    maxLearnerAccessUids: 6,
    maxAuthorizedEmails: 6,
    maxAdminAccessUids: 20,
    lastClaimedInviteCodeMax: 80,
  },
  platformUser: {
    displayNameMax: 120,
    emailMax: 160,
    phoneMax: 40,
    bioMax: 1000,
    gradeOrTitleMax: 120,
    timezoneMax: 80,
    maxLinkedStudents: 20,
  },
  learnerAccessCode: {
    maskedCodeMax: 40,
    notesMax: 200,
    revokeReasonMax: 240,
    isoTimestampMax: 40,
    maxAdminAccessUids: 20,
  },
  announcement: {
    titleMax: 180,
    bodyMax: 4000,
    authorNameMax: 120,
    isoTimestampMax: 40,
    maxLearnerAccessUids: 30,
  },
  platformSettings: {
    platformNameMax: 120,
    taglineMax: 240,
    supportEmailMax: 160,
    globalBannerMax: 500,
  },
  auditLog: {
    actionMax: 80,
    targetTypeMax: 60,
    targetIdMax: 128,
    summaryMax: 500,
  },
  learnerLinkRequest: {
    requestedStudentNameMax: 120,
    inviteCodeMax: 80,
    reviewNoteMax: 500,
  },
  lessonPlan: {
    topicMax: 200,
    scheduledTimeMax: 20,
    durationMin: 5,
    durationMax: 480,
    learningObjectivesMax: 2000,
    previousKnowledgeMax: 2000,
    lessonIntroductionMax: 2500,
    teachingMaterialsMax: 2000,
    activitiesMax: 4000,
    practicalExercisesMax: 2500,
    classworkMax: 2000,
    homeworkMax: 2000,
    expectedOutcomesMax: 2000,
  },
  classReport: {
    topicMax: 200,
    durationMax: 480,
    objectivesCoveredMax: 2500,
    conceptsTaughtMax: 3000,
    activitiesCompletedMax: 3500,
    practicalExercisesPerformedMax: 2500,
    classworkGivenMax: 2500,
    studentParticipationMax: 2500,
    understoodWellMax: 2500,
    struggledWithMax: 2500,
    challengesEncounteredMax: 2500,
    homeworkAssignedMax: 2500,
    teacherObservationsMax: 3000,
    recommendationsNextFocusMax: 2500,
    notesMax: 5000,
    progressNotesMax: 2000,
  },
  aiReport: {
    studentNameMax: 120,
    lessonTopicMax: 200,
    dateAndDurationMax: 120,
    learningObjectivesCoveredMax: 3000,
    conceptsTaughtMax: 3500,
    activitiesAndExercisesCompletedMax: 4500,
    studentParticipationMax: 3000,
    demonstratedUnderstandingMax: 3000,
    areasRequiringImprovementMax: 3000,
    challengesEncounteredMax: 3000,
    homeworkAssignedMax: 3000,
    teacherObservationsMax: 3500,
    recommendedNextStepsMax: 3000,
  },
  homework: {
    titleMax: 200,
    instructionsMax: 3000,
    questionsOrTasksMax: 4000,
    maxLinks: 10,
    linkTitleMax: 160,
    linkUrlMax: 500,
    studentWorkSummaryMax: 4000,
    scoreMax: 80,
    feedbackMax: 2500,
    areasForImprovementMax: 2000,
  },
  resource: {
    titleMax: 200,
    urlMax: 500,
    notesMax: 1000,
  },
  monthlyReport: {
    studentNameMax: 120,
    gradeAndAgeMax: 160,
    monthKeyPattern: /^[0-9]{4}-[0-9]{2}$/,
    reportingMonthLabelMax: 40,
    subjectsCoveredMax: 120,
    topicsCoveredMax: 3500,
    skillsAndConceptsIntroducedMax: 3500,
    practicalActivitiesAndProjectsMax: 4000,
    learningObjectivesAchievedMax: 3500,
    conceptUnderstandingMax: 3500,
    applicationOfLearningMax: 3500,
    participationAndEngagementMax: 3000,
    areasOfStrengthMax: 3500,
    areasRequiringDevelopmentMax: 3500,
    maxSubjectAssessments: 2,
    subjectCriteriaFocusMax: 500,
    subjectCoverageSummaryMax: 2500,
    subjectPerformanceAssessmentMax: 2500,
    subjectNextFocusMax: 2000,
    homeworkAssignedSummaryMax: 3500,
    homeworkCompletionStatusMax: 3500,
    assessmentResultsAndFeedbackMax: 3500,
    specificDifficultiesObservedMax: 3500,
    conceptsNeedingRevisionMax: 3000,
    skillsRequiringPracticeMax: 3000,
    overallMonthlyAssessmentMax: 3500,
    progressMadeDuringMonthMax: 3500,
    recommendedTeachingApproachAndTargetsMax: 3500,
    conclusionMax: 3000,
    curriculumComparisonSummaryMax: 3500,
  },
  integration: {
    catalogIdMax: 80,
    catalogIdPattern: /^[a-zA-Z0-9_\-]+$/,
    nameMax: 120,
    descriptionMax: 600,
    iconKeyMax: 40,
    iconKeyPattern: /^[a-z0-9_\-]+$/,
    urlMax: 500,
    usageNotesMax: 1500,
    permissionsSummaryMax: 500,
    isoTimestampMax: 40,
    maxSupportedMethods: 5,
  },
  integrationResource: {
    providerIdMax: 80,
    externalIdMax: 160,
    titleMax: 200,
    descriptionMax: 1000,
    urlMax: 500,
    studentNameMax: 120,
    syncErrorMax: 500,
    isoTimestampMax: 40,
    itemCountMax: 10000,
    snapshotSummaryMax: 2500,
    snapshotStateJsonMax: 30000,
  },
  captureSession: {
    studentNameMax: 120,
    topicMax: 200,
    maxSelectedProviders: 15,
    isoTimestampMax: 40,
    latestDraftJsonMax: 30000,
  },
  capturedActivity: {
    providerIdMax: 80,
    sourceTitleMax: 200,
    urlMax: 500,
    externalItemIdMax: 160,
    contentMax: 12000,
    metadataSummaryMax: 1000,
    excludedReasonMax: 300,
    isoTimestampMax: 40,
  },
  courseCatalogue: {
    codeMax: 40,
    titleMax: 140,
    categoryMax: 100,
    descriptionMax: 1000,
    maxLevels: 16,
    maxFrameworks: 10,
    maxDurationOptions: 8,
  },
  curriculumTemplate: {
    courseTitleMax: 140,
    categoryMax: 100,
    gradeOrLevelMax: 60,
    termOrDurationMax: 120,
    learningObjectivesMax: 3000,
    expectedOutcomesMax: 3000,
    maxModules: 20,
    maxTopics: 60,
  },
  studentEnrollment: {
    courseTitleMax: 140,
    categoryMax: 100,
    gradeOrLevelMax: 60,
    templateMatchNoteMax: 500,
    migrationSourceMax: 60,
    isoTimestampMax: 40,
  },
  studentCurriculum: {
    courseTitleMax: 140,
    categoryMax: 100,
    gradeOrLevelMax: 60,
    termOrDurationMax: 120,
    learningObjectivesMax: 3000,
    expectedOutcomesMax: 3000,
    paceNotesMax: 1500,
    maxModules: 20,
    maxTopics: 60,
    isoTimestampMax: 40,
  },
  programmePricing: {
    courseTitleMax: 140,
    durationLabelMax: 120,
    scheduleNotesMax: 500,
    emailMax: 160,
  },
  pricingHistory: {
    courseTitleMax: 140,
    snapshotJsonMax: 3000,
    changeSummaryMax: 500,
    reasonMax: 500,
  },
  paymentAgreement: {
    emailMax: 160,
    nameMax: 120,
    courseTitleMax: 140,
    codeMax: 160,
    isoMax: 40,
    reasonMax: 500,
  },
  paymentTransaction: {
    referenceMax: 128,
    receiptMax: 80,
    detailMax: 500,
    reasonMax: 500,
    attestationMax: 256,
  },
  paymentNotification: {
    titleMax: 180,
    messageMax: 1000,
  },
  teacherApplication: {
    displayNameMax: 120,
    emailMax: 160,
    phoneMax: 40,
    qualificationsMax: 600,
    experienceSummaryMax: 1500,
    preferredGradesMax: 160,
    reviewNoteMax: 500,
    isoTimestampMax: 40,
    maxSubjects: 4,
    maxAdminAccessUids: 20,
  },
  staffNotification: {
    titleMax: 180,
    messageMax: 1000,
    actorNameMax: 120,
    actorEmailMax: 160,
    targetTypeMax: 60,
    targetIdMax: 128,
    isoTimestampMax: 40,
    maxReadByUids: 30,
    maxAdminAccessUids: 20,
  },
} as const;
