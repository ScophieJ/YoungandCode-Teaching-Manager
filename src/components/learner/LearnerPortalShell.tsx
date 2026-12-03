import { useState, type ReactNode } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  CheckSquare,
  FileBarChart2,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  PlatformRole,
  type LearnerNavTab,
  type PlatformSettings,
  type PlatformUser,
  type Student,
} from '../../types/teaching';
import { getStudentInitials } from '../../lib/uiTokens';
import { ThemeToggle } from '../ThemeToggle';

interface LearnerPortalShellProps {
  activeTab: LearnerNavTab;
  onSelectTab: (tab: LearnerNavTab) => void;
  platformUser: PlatformUser;
  platformSettings: PlatformSettings;
  linkedStudents: Student[];
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  pendingHomeworkCount: number;
  alertCount: number;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}

const LEARNER_NAV: Array<{
  id: LearnerNavTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'schedule', label: 'Schedule', icon: CalendarClock },
  { id: 'homework', label: 'Homework', icon: CheckSquare },
  { id: 'resources', label: 'Resources', icon: FolderOpen },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'notifications', label: 'Updates', icon: Bell },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

export function LearnerPortalShell({
  activeTab,
  onSelectTab,
  platformUser,
  platformSettings,
  linkedStudents,
  selectedStudentId,
  onSelectStudentId,
  pendingHomeworkCount,
  alertCount,
  onSignOut,
  children,
}: LearnerPortalShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const initials = getStudentInitials(platformUser.displayName || 'Learner');
  const roleLabel =
    platformUser.role === PlatformRole.PARENT ? 'Parent / Guardian' : 'Student Account';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F8FB] dark:bg-[#09111E] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-150">
      {platformSettings.globalBanner?.trim() && (
        <div className="no-print bg-gradient-to-r from-sky-600 to-emerald-600 text-white text-xs sm:text-sm font-medium px-4 py-2 text-center">
          {platformSettings.globalBanner}
        </div>
      )}

      {/* Top Portal Header */}
      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-[#0E1829]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between gap-4">
            {/* Brand */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 via-blue-600 to-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {platformSettings.platformName}
                </span>
                <span className="block text-[11px] font-medium text-sky-600 dark:text-sky-400 truncate">
                  Learner Portal · {roleLabel}
                </span>
              </div>
            </div>

            {/* Child / Student Context Switcher when linked to multiple */}
            <div className="flex items-center gap-2.5 shrink-0">
              {linkedStudents.length > 0 && (
                <div className="hidden sm:flex items-center gap-2">
                  <label
                    htmlFor="learner-student-switcher"
                    className="text-xs font-medium text-slate-500 dark:text-slate-400"
                  >
                    Student:
                  </label>
                  <select
                    id="learner-student-switcher"
                    value={selectedStudentId}
                    onChange={(e) => onSelectStudentId(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-[#131F36] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  >
                    {linkedStudents.length > 1 && (
                      <option value="all">All Linked Students ({linkedStudents.length})</option>
                    )}
                    {linkedStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <ThemeToggle variant="compact" />

              <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-600 to-emerald-600 text-white text-xs font-bold flex items-center justify-center">
                  {initials}
                </div>
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 max-w-32 truncate">
                  {platformUser.displayName}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>

              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
                aria-label="Toggle navigation"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Desktop Horizontal Sub-Nav */}
          <nav
            className="hidden lg:flex items-center gap-1 pb-2.5 overflow-x-auto"
            aria-label="Learner portal navigation"
          >
            {LEARNER_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-sky-600 to-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'homework' && pendingHomeworkCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300'
                      }`}
                    >
                      {pendingHomeworkCount}
                    </span>
                  )}
                  {item.id === 'notifications' && alertCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                      }`}
                    >
                      {alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 px-4 py-3 space-y-2 bg-white dark:bg-[#0E1829]">
            {linkedStudents.length > 0 && (
              <div className="pb-2">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Viewing Student
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => onSelectStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-[#131F36] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {linkedStudents.length > 1 && (
                    <option value="all">All Linked Students ({linkedStudents.length})</option>
                  )}
                  {linkedStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              {LEARNER_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileOpen(false);
                    }}
                    className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl text-left ${
                      active
                        ? 'bg-gradient-to-r from-sky-600 to-emerald-600 text-white'
                        : 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 print:p-0">
        {children}
      </main>
    </div>
  );
}
