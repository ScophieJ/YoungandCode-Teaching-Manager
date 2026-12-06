import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  NONE_ADMIN_SCOPES,
  PlatformRole,
  type AdminScopes,
  type PlatformUser,
  type TeacherPermissions,
} from '../types/teaching';
import { COMMON_TIMEZONES, getDetectedTimeZone } from '../lib/greeting';
import { updateOwnPlatformProfile } from '../lib/platformService';
import { CARD_CLASS, INPUT_CLASS, PRIMARY_BTN_CLASS } from '../lib/uiTokens';

interface TeacherProfileViewProps {
  platformUser: PlatformUser;
  studentsCount: number;
  onOpenOwnerConsole?: () => void;
  onOpenAdminConsole?: () => void;
}

const PERMISSION_LABELS: Array<{ key: keyof TeacherPermissions; label: string }> = [
  { key: 'canManageStudents', label: 'Manage Students & Learner Access' },
  { key: 'canManageLessonPlans', label: 'Create & Edit Lesson Plans' },
  { key: 'canManageClassReports', label: 'Document Class Sessions' },
  { key: 'canUseAiReports', label: 'Generate AI Class Reports' },
  { key: 'canManageHomework', label: 'Assign & Grade Homework' },
  { key: 'canManageMonthlyReports', label: 'Generate Monthly Progress Reports' },
  { key: 'canManageIntegrations', label: 'Manage Integrations & Miro Boards' },
];

const ADMIN_SCOPE_LABELS: Array<{ key: keyof AdminScopes; label: string }> = [
  { key: 'canManageAccessCodes', label: 'Manage Learner Access Codes' },
  { key: 'canManageStudents', label: 'Manage Students & Profiles' },
  { key: 'canManageCourses', label: 'Manage Course Catalogue & Schemes' },
  { key: 'canManageLinkRequests', label: 'Review Parent/Learner Link Requests' },
  { key: 'canManagePricing', label: 'Manage Programme Pricing' },
  { key: 'canManagePayments', label: 'View Payments & Balances' },
  { key: 'canManageTeachers', label: 'View Staff Directory' },
];

export function TeacherProfileView({
  platformUser,
  studentsCount,
  onOpenOwnerConsole,
  onOpenAdminConsole,
}: TeacherProfileViewProps) {
  const [displayName, setDisplayName] = useState(platformUser.displayName);
  const [gradeOrTitle, setGradeOrTitle] = useState(platformUser.gradeOrTitle ?? '');
  const [phone, setPhone] = useState(platformUser.phone ?? '');
  const [bio, setBio] = useState(platformUser.bio ?? '');
  const [timezone, setTimezone] = useState(platformUser.timezone ?? '');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(platformUser.displayName);
    setGradeOrTitle(platformUser.gradeOrTitle ?? '');
    setPhone(platformUser.phone ?? '');
    setBio(platformUser.bio ?? '');
    setTimezone(platformUser.timezone ?? '');
  }, [platformUser]);

  const detectedTz = getDetectedTimeZone();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg(null);
    setSaveErr(null);
    setSaving(true);
    try {
      await updateOwnPlatformProfile(platformUser.uid, {
        displayName,
        gradeOrTitle,
        phone,
        bio,
        timezone,
      });
      setSaveMsg('Profile settings saved.');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const isOwner = platformUser.role === PlatformRole.OWNER;
  const isAdmin = platformUser.role === PlatformRole.ADMIN;
  const adminScopes = platformUser.adminScopes ?? NONE_ADMIN_SCOPES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {isAdmin ? 'Administrator Profile & Settings' : 'Teacher Profile & Settings'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Manage your account details, time zone preference, and review your active permissions.
          </p>
        </div>

        <div className="flex flex-col min-[380px]:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          {(isAdmin || isOwner) && onOpenAdminConsole && (
            <button
              type="button"
              onClick={onOpenAdminConsole}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[38px] text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 border border-[#6D28D9]/25 hover:bg-[#EDE9FE] dark:hover:bg-[#6D28D9]/30 rounded-xl transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Admin Console
            </button>
          )}
          {isOwner && onOpenOwnerConsole && (
            <button
              type="button"
              onClick={onOpenOwnerConsole}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[38px] text-sm font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/25 rounded-xl transition-colors"
            >
              <Crown className="w-4 h-4" />
              Open Owner Console
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className={`lg:col-span-7 ${CARD_CLASS} p-4 sm:p-6 space-y-4`}
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
              <UserIcon className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[#172033] dark:text-white">
              Account Details
            </h2>
          </div>

          {saveErr && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              {saveErr}
            </div>
          )}
          {saveMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{saveMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Display Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="text"
                disabled
                value={platformUser.email}
                className={`${INPUT_CLASS} opacity-70 cursor-not-allowed`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Role Title
              </label>
              <input
                type="text"
                value={gradeOrTitle}
                onChange={(e) => setGradeOrTitle(e.target.value)}
                placeholder={
                  isAdmin ? 'e.g., Academic Operations Admin' : 'e.g., Mathematics & Python Instructor'
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Phone / Contact (optional)
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Time Zone (Dashboard Greeting)
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Browser / Device Default ({detectedTz})</option>
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {isAdmin ? 'Administrative Role Notes' : 'Instructor Bio'}
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={
                isAdmin
                  ? 'Department focus and operational notes...'
                  : 'Teaching focus, experience, and subject specialties...'
              }
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        <div className={`lg:col-span-5 ${CARD_CLASS} p-4 sm:p-6 space-y-5`}>
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] dark:bg-[#F97316]/18 text-[#EA580C] dark:text-[#FDBA74] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172033] dark:text-white">
                Access &amp; Capabilities
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Role:{' '}
                {isOwner
                  ? 'Platform Owner / Super Admin'
                  : isAdmin
                    ? 'Platform Administrator'
                    : 'Teacher'}{' '}
                · {studentsCount} accessible {studentsCount === 1 ? 'student' : 'students'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {isAdmin
              ? ADMIN_SCOPE_LABELS.map((item) => {
                  const allowed = Boolean(adminScopes[item.key]);
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                    >
                      <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                        {item.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${
                          allowed
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {allowed ? 'Granted' : 'Restricted'}
                      </span>
                    </div>
                  );
                })
              : PERMISSION_LABELS.map((item) => {
                  const allowed = isOwner || Boolean(platformUser.permissions[item.key]);
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                    >
                      <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                        {item.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${
                          allowed
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {allowed ? 'Allowed' : 'Restricted'}
                      </span>
                    </div>
                  );
                })}
          </div>
        </div>
      </div>
    </div>
  );
}
