import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { PlatformRole, type PlatformUser, type TeacherPermissions } from '../types/teaching';
import { updateOwnPlatformProfile } from '../lib/platformService';
import { CARD_CLASS, INPUT_CLASS } from '../lib/uiTokens';

interface TeacherProfileViewProps {
  platformUser: PlatformUser;
  studentsCount: number;
  onOpenOwnerConsole?: () => void;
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

export function TeacherProfileView({
  platformUser,
  studentsCount,
  onOpenOwnerConsole,
}: TeacherProfileViewProps) {
  const [displayName, setDisplayName] = useState(platformUser.displayName);
  const [gradeOrTitle, setGradeOrTitle] = useState(platformUser.gradeOrTitle ?? '');
  const [phone, setPhone] = useState(platformUser.phone ?? '');
  const [bio, setBio] = useState(platformUser.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(platformUser.displayName);
    setGradeOrTitle(platformUser.gradeOrTitle ?? '');
    setPhone(platformUser.phone ?? '');
    setBio(platformUser.bio ?? '');
  }, [platformUser]);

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
      });
      setSaveMsg('Profile settings saved.');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const isOwner = platformUser.role === PlatformRole.OWNER;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Teacher Profile &amp; Settings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Manage your instructor details and review your active workspace permissions.
          </p>
        </div>

        {isOwner && onOpenOwnerConsole && (
          <button
            type="button"
            onClick={onOpenOwnerConsole}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/25 rounded-xl transition-colors self-start sm:self-auto"
          >
            <Crown className="w-4 h-4" />
            Open Owner Console
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className={`lg:col-span-7 ${CARD_CLASS} p-6 space-y-4`}
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <UserIcon className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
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
                placeholder="e.g., Mathematics & Python Instructor"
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
              Instructor Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Teaching focus, experience, and subject specialties..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-60 transition-all"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        <div className={`lg:col-span-5 ${CARD_CLASS} p-6 space-y-5`}>
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Access &amp; Capabilities
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Role: {isOwner ? 'Platform Owner / Super Admin' : 'Teacher'} ·{' '}
                {studentsCount} accessible {studentsCount === 1 ? 'student' : 'students'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {PERMISSION_LABELS.map((item) => {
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
