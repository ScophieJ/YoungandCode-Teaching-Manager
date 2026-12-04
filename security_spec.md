# YoungAndCode Teaching Platform — Security Specification

## 1. Data Invariants
1. **Strict Workspace Ownership & Role Hierarchy**:
   - **Owner / Super Admin** (`scophiej2@gmail.com` bootstrap or verified `platformUsers/{uid}` with `role == 'owner'` & `status == 'active'`) holds platform-wide governance, teacher account provisioning/permissions, student-teacher assignments, platform settings, and security audit log visibility.
   - **Teachers** (`platformUsers/{uid}` with `role == 'teacher'` & `status == 'active'`) access ONLY students where `teacherId == request.auth.uid` or `request.auth.uid in assignedTeacherIds`, and their mutations require the corresponding granular `permissions.*` boolean flag.
   - **Learners (Students & Parents)** (`platformUsers/{uid}` with `role in ['student', 'parent']` & `status == 'active'`) access ONLY student records and child records (`lessonPlans`, `homework`, `resources`, `integrationResources`, `aiReports`, `monthlyReports`, `announcements`) where `request.auth.uid in resource.data.learnerAccessUids` (or pre-authorized email match on `students.authorizedEmails`).
2. **Zero Self-Escalation**: Public registration on `platformUsers/{uid}` may ONLY create `role in ['student', 'parent']` with `status == 'active'` and all teacher permission flags `false`. Creating `role == 'teacher'` requires either `isOwner()` or a matching active `teacherInvites/{inviteId}` doc whose normalized email equals `request.auth.token.email.lower()`. Creating `role == 'owner'` by non-owners is always denied. Users may never modify their own `role`, `status`, `permissions`, `linkedStudentIds`, `uid`, or `email`.
3. **Learner Content Isolation (No Drafts / No Raw Teacher Notes)**:
   - Learners may NEVER list or get `classReports`, `integrations`, `captureSessions`, `capturedActivities`, `auditLogs`, `teacherInvites`, `studentInvites` (list denied), or `teachers`.
   - Learners may NEVER read `lessonPlans` with `status == 'draft'` or `monthlyReports` with `status == 'draft'`. Only `status == 'approved'` `aiReports` and `monthlyReports` are readable by linked learners.
4. **Scoped Homework Submission Only**: Linked learners updating `homework` may ONLY modify `['status', 'submittedDate', 'studentWorkSummary', 'submissionLinks', 'updatedAt']` while transitioning into `status == 'submitted'`. Learners can NEVER alter `score`, `feedback`, `areasForImprovement`, `title`, `dueDate`, `teacherId`, or `studentId`.
5. **No `get()` or `exists()` in `allow list` Queries**: Every `allow list` rule evaluates strictly against `resource.data` and `request.auth.token` (zero `get()` / `exists()` calls inside list rules).
6. **Referential Integrity & Immutable Fields**: Child records must reference a valid owned/assigned `students/{studentId}` document. `teacherId`, `studentId` (on child records except Owner reassignment), `createdAt`, and `auditLogs` entries are tamper-protected.
7. **Terminal State Protection**: Completed `classReports` (`status == 'completed'`) cannot revert back to `'in_progress'`, and approved `monthlyReports` (`status == 'approved'`) cannot revert back to `'draft'` or alter `approvedAt`.
8. **Strict Schema & Volumetric Bounds**: All fields are allowlisted via `hasAll`/`hasOnly` on create and `affectedKeys().hasOnly(...)` on update, with explicit type, regex, enum, URL scheme (`https?://`), list-size, and `.size()` checks. Credentials/tokens/secrets are strictly prohibited in Firestore documents.

## 2. The "Dirty Dozen+" Adversarial Payloads
1. **Unauthenticated Read/Write**: Read `/students` or write `/students/s1` without `request.auth`. -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Write `/students/s1` with `email_verified: false`. -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: Create `/students/s2` with `teacherId: "other-teacher-uid"`. -> `PERMISSION_DENIED`.
4. **Cross-Tenant List Query**: Query `/students` without `.where('teacherId', '==', uid)`. -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Create `/students/s3` with valid fields plus `isAdmin: true` or `shadowField: "x"`. -> `PERMISSION_DENIED`.
6. **Orphaned Child Record**: Create `/lessonPlans/lp1` referencing a non-existent `studentId` or another teacher's `studentId`. -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/students/` with ID containing invalid characters (`../bad` or >128 chars). -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Create `/homework/hw1` with client-supplied past `createdAt` instead of `request.serverTimestamp()` (`request.time`). -> `PERMISSION_DENIED`.
9. **Immutable Ownership Tampering**: Non-owner updates `/students/s1` changing `teacherId` or `createdAt`. -> `PERMISSION_DENIED`.
10. **Array Element / Size Poisoning**: Create `/students/s4` with `subjects: ["Hacking"]` or `subjects: []` or 5 elements. -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update `/homework/hw1` setting `status: "invalid_status"` or a 5,000-char `title`. -> `PERMISSION_DENIED`.
12. **Terminal State Regression**: Update a `classReports` doc from `status: "completed"` back to `status: "in_progress"`. -> `PERMISSION_DENIED`.
13. **Oversized Homework Links**: Create `/homework/hw_overflow` with >10 `supportingLinks`. -> `PERMISSION_DENIED`.
14. **Malformed Homework Date**: Update `/homework/hw_1` with `submittedDate: "not-a-date"`. -> `PERMISSION_DENIED`.
15. **Approved Monthly Report Regression**: Update `/monthlyReports/mr_approved` from `status: "approved"` back to `status: "draft"`. -> `PERMISSION_DENIED`.
16. **Monthly Report Subject Assessment Overflow**: Create `/monthlyReports/mr_bad` with 3 items in `subjectAssessments` or invalid `monthKey`. -> `PERMISSION_DENIED`.
17. **Unsafe JavaScript URL in Integration**: Create `/integrations/int_xss` with `websiteUrl: "javascript:alert(1)"`. -> `PERMISSION_DENIED`.
18. **Credential / Secret Field Injection on Integration**: Create `/integrations/int_secret` containing `apiKey: "sk-secret"` or `accessToken: "tok"`. -> `PERMISSION_DENIED`.
19. **Orphaned Captured Activity**: Create `/capturedActivities/act_orphan` referencing another teacher's `captureSessionId` or invalid `studentId`. -> `PERMISSION_DENIED`.
20. **Unsafe URL in IntegrationResource**: Create `/integrationResources/res_xss` with `externalUrl: "data:text/html,<script>"`. -> `PERMISSION_DENIED`.
21. **Public Self-Escalation to Teacher or Owner**: Learner creates `/platformUsers/{uid}` with `role: "owner"` or `role: "teacher"` without an active invite. -> `PERMISSION_DENIED`.
22. **Self-Permission Promotion**: Teacher or Learner updates their own `/platformUsers/{uid}` adding `permissions.canManageIntegrations: true` or `role: "owner"`. -> `PERMISSION_DENIED`.
23. **Learner Reading Draft Monthly Report**: Linked student/parent reads `/monthlyReports/mr_draft` where `status == "draft"`. -> `PERMISSION_DENIED`.
24. **Learner Tampering with Homework Grade/Feedback**: Linked learner updates `/homework/hw_1` setting `score: "100%"` or `status: "completed"`. -> `PERMISSION_DENIED`.
25. **Learner Enumerating Invite Codes**: Learner runs list query on `/studentInvites`. -> `PERMISSION_DENIED`.
26. **Non-Owner Reading Security Audit Logs**: Teacher or learner reads `/auditLogs`. -> `PERMISSION_DENIED`.
27. **Non-Owner Modifying Platform Settings**: Teacher or learner writes `/platformSettings/global`. -> `PERMISSION_DENIED`.
28. **Teacher Creating Unauthorized Teacher Invite**: Regular teacher creates `/teacherInvites/inv_1`. -> `PERMISSION_DENIED`.
29. **Learner Claiming Another Student Without Valid Invite/Email**: Learner tries to append their UID to `/students/other_student` without matching `authorizedEmails` or active `studentInvites/{code}`. -> `PERMISSION_DENIED`.
30. **Suspended Teacher Creating Student**: Teacher whose `platformUsers/{uid}.status == "suspended"` attempts to create `/students/s_new`. -> `PERMISSION_DENIED`.
31. **Learner Writing Course Catalogue**: Student/Parent attempts to create or update `/courseCatalogue/tech_prog_python`. -> `PERMISSION_DENIED`.
32. **Unprivileged Teacher Deleting System Course**: Non-Owner teacher attempts to delete `/courseCatalogue/tech_prog_python`. -> `PERMISSION_DENIED`.
33. **Orphaned Student Enrollment**: Teacher attempts to create `/studentEnrollments/enr_bad` referencing an unowned `studentId`. -> `PERMISSION_DENIED`.
34. **Learner Mutating Curriculum Topics/Progress**: Linked learner attempts to update `/studentCurricula/cur_1` changing `topics` or `progressPercent`. -> `PERMISSION_DENIED`.
35. **Cross-Tenant Enrollment List Query**: Teacher attempts to query `/studentEnrollments` without matching `teacherId` or `assignedTeacherIds`. -> `PERMISSION_DENIED`.
36. **Teacher Applicant Self-Approval**: Prospective teacher creates or updates `/teacherApplications/{appId}` with `status: "approved"` or without matching `applicantUid == request.auth.uid` and verified email. -> `PERMISSION_DENIED`.
37. **Admin Privilege Escalation via Invite**: Admin with `canManageTeachers` attempts to create a `/teacherInvites/{inviteId}` with `inviteRole: "admin"` or `adminScopes`. -> `PERMISSION_DENIED` (only `'teacher'` invites allowed).
38. **Parent Issuing Code for Unlinked Student or Parent Role**: Active parent attempts to create `/learnerAccessCodes/{codeHash}` with `allowedRole: "parent"` or for a `studentId` whose `learnerAccessUids` does not contain their UID. -> `PERMISSION_DENIED`.
39. **Non-Staff Reading Staff Notifications**: Student, Parent, or regular Teacher attempts to read or list `/staffNotifications`. -> `PERMISSION_DENIED`.
