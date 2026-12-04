import crypto from 'crypto';
import {
  HttpAuthError,
  verifyFirebaseBearerToken,
  type TeacherPermissionsPayload,
  type VerifiedUserContext,
} from './firebaseAuth.ts';
import {
  appendAuditLogBestEffort,
  commitRestWrites,
  createStaffNotificationBestEffort,
  encodeFields,
  fetchRestDocument,
  getDocPath,
} from './accessCodeService.ts';

function sanitizeTeacherPermissions(
  raw: Partial<TeacherPermissionsPayload> | undefined
): TeacherPermissionsPayload {
  return {
    canManageStudents: raw?.canManageStudents !== false,
    canManageLessonPlans: raw?.canManageLessonPlans !== false,
    canManageClassReports: raw?.canManageClassReports !== false,
    canUseAiReports: raw?.canUseAiReports !== false,
    canManageHomework: raw?.canManageHomework !== false,
    canManageMonthlyReports: raw?.canManageMonthlyReports !== false,
    canManageIntegrations: raw?.canManageIntegrations !== false,
  };
}

export interface ReviewTeacherApplicationResult {
  applicationId: string;
  status: 'approved' | 'rejected';
  inviteId?: string;
  applicantEmail: string;
  applicantName: string;
  reviewedAtIso: string;
}

export async function reviewTeacherApplicationServer(params: {
  caller: VerifiedUserContext;
  applicationId: string;
  action: 'approved' | 'rejected';
  permissions?: Partial<TeacherPermissionsPayload>;
  reviewNote?: string;
}): Promise<ReviewTeacherApplicationResult> {
  const { caller, applicationId, action } = params;
  if (
    caller.role !== 'owner' &&
    !(caller.role === 'admin' && caller.adminScopes.canManageTeachers)
  ) {
    throw new HttpAuthError(
      403,
      'You do not have permission to review teacher applications.'
    );
  }

  if (!/^[a-zA-Z0-9_\-]+$/.test(applicationId) || applicationId.length > 128) {
    throw new HttpAuthError(400, 'Invalid teacher application identifier.');
  }

  const appRes = await fetchRestDocument('teacherApplications', applicationId, caller.rawToken);
  if (!appRes.exists) {
    throw new HttpAuthError(404, 'Teacher application was not found.');
  }

  const currentStatus = String(appRes.data.status || '');
  if (currentStatus !== 'pending') {
    throw new HttpAuthError(
      409,
      `This application has already been ${currentStatus}.`
    );
  }

  const applicantEmail = String(appRes.data.email || '').trim().toLowerCase().slice(0, 160);
  const applicantName = String(appRes.data.displayName || applicantEmail || 'Applicant').slice(0, 120);
  const reviewedAtIso = new Date().toISOString();
  const cleanNote =
    typeof params.reviewNote === 'string' && params.reviewNote.trim()
      ? params.reviewNote.trim().slice(0, 500)
      : action === 'approved'
        ? 'Approved for ZetaHub Acad Teacher Portal access.'
        : 'Application declined after review.';

  let inviteId: string | undefined;
  const writes: Parameters<typeof commitRestWrites>[0] = [];

  if (action === 'approved') {
    inviteId = `tinv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const grantedPerms = sanitizeTeacherPermissions(params.permissions);
    // Strict security invariant: teacher application approval ALWAYS grants inviteRole='teacher' only
    writes.push({
      update: {
        name: getDocPath('teacherInvites', inviteId),
        fields: encodeFields({
          email: applicantEmail,
          displayName: applicantName,
          status: 'pending',
          inviteRole: 'teacher',
          permissions: grantedPerms,
          invitedByUid: caller.uid,
        }),
      },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: { exists: false },
    });
  }

  writes.push({
    update: {
      name: getDocPath('teacherApplications', applicationId),
      fields: encodeFields({
        status: action,
        ...(inviteId ? { approvedInviteId: inviteId } : {}),
        reviewedByUid: caller.uid,
        reviewedByEmail: (caller.email || '').toLowerCase().slice(0, 160),
        reviewNote: cleanNote,
        reviewedAtIso,
      }),
    },
    updateMask: {
      fieldPaths: [
        'status',
        ...(inviteId ? ['approvedInviteId'] : []),
        'reviewedByUid',
        'reviewedByEmail',
        'reviewNote',
        'reviewedAtIso',
      ],
    },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
    currentDocument: appRes.updateTime
      ? { updateTime: appRes.updateTime }
      : { exists: true },
  });

  await commitRestWrites(writes, caller.rawToken);

  await appendAuditLogBestEffort({
    caller,
    action: action === 'approved' ? 'teacher_application_approved' : 'teacher_application_rejected',
    targetType: 'teacherApplication',
    targetId: applicationId,
    summary: `${action === 'approved' ? 'Approved' : 'Declined'} teacher application for ${applicantName} (${applicantEmail}).`,
  });

  await createStaffNotificationBestEffort({
    caller,
    category: 'teacher_application',
    severity: action === 'approved' ? 'info' : 'warning',
    actionStatus: 'info',
    title: `Teacher application ${action}: ${applicantName}`,
    message: `${caller.displayName || caller.email || 'Reviewer'} ${action} teacher application for ${applicantEmail}.`,
    targetType: 'teacherApplication',
    targetId: applicationId,
  });

  return {
    applicationId,
    status: action,
    ...(inviteId ? { inviteId } : {}),
    applicantEmail,
    applicantName,
    reviewedAtIso,
  };
}

export async function reportSecurityEventServer(params: {
  authorizationHeader?: string;
  ip?: string;
  eventType: string;
  attemptedPath?: string;
  details: string;
}): Promise<{ logged: boolean; persistedToStaffFeed: boolean }> {
  const cleanEvent = String(params.eventType || 'unauthorized_access_attempt')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 60);
  const cleanPath = String(params.attemptedPath || '').slice(0, 120);
  const cleanDetails = String(params.details || 'Restricted route or privilege guard triggered.')
    .trim()
    .slice(0, 400);

  let verifiedUid = 'anonymous';
  let verifiedEmail = '';
  let rawToken = '';
  let role: VerifiedUserContext['role'] = 'student';

  if (params.authorizationHeader?.startsWith('Bearer ')) {
    try {
      const token = await verifyFirebaseBearerToken(params.authorizationHeader);
      verifiedUid = token.uid;
      verifiedEmail = token.email || '';
      rawToken = token.rawToken;
      const userDoc = await fetchRestDocument('platformUsers', token.uid, token.rawToken, {
        allowForbidden: true,
      });
      if (userDoc.exists && typeof userDoc.data.role === 'string') {
        const r = userDoc.data.role;
        if (r === 'owner' || r === 'admin' || r === 'teacher' || r === 'student' || r === 'parent') {
          role = r;
        }
      }
    } catch {
      // Fall back to server log only if token is missing/unverified
    }
  }

  console.warn('[SECURITY_ALERT]', {
    timestamp: new Date().toISOString(),
    eventType: cleanEvent,
    uid: verifiedUid,
    email: verifiedEmail || undefined,
    ip: params.ip || 'unknown',
    attemptedPath: cleanPath || undefined,
    details: cleanDetails,
  });

  if (rawToken && verifiedUid !== 'anonymous') {
    const callerCtx: VerifiedUserContext = {
      uid: verifiedUid,
      email: verifiedEmail,
      displayName: verifiedEmail || verifiedUid,
      role,
      status: 'active',
      adminScopes: {
        canManageAccessCodes: false,
        canManageStudents: false,
        canManageCourses: false,
        canManageLinkRequests: false,
        canManagePricing: false,
        canManagePayments: false,
        canManageTeachers: false,
      },
      rawToken,
    };
    await createStaffNotificationBestEffort({
      caller: callerCtx,
      category: 'security_alert',
      severity: 'alert',
      actionStatus: 'pending',
      title: `Security alert: ${cleanEvent.replace(/_/g, ' ')}`,
      message: `${verifiedEmail || verifiedUid} (${role}) triggered ${cleanEvent}${
        cleanPath ? ` on ${cleanPath}` : ''
      }. ${cleanDetails}`.slice(0, 950),
      targetType: 'security',
      targetId: cleanEvent,
    });
    await appendAuditLogBestEffort({
      caller: callerCtx,
      action: `security_${cleanEvent}`.slice(0, 80),
      targetType: 'security',
      targetId: cleanPath || cleanEvent,
      summary: cleanDetails.slice(0, 500),
    });
    return { logged: true, persistedToStaffFeed: true };
  }

  return { logged: true, persistedToStaffFeed: false };
}
