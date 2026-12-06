import { useEffect, useState, type ReactNode } from 'react';
import {
  Award,
  Bell,
  CalendarClock,
  CheckSquare,
  FileBarChart2,
  FolderOpen,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  Wallet,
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
import { PWAInstallButton } from '../PWAInstallButton';
import { ThemeToggle } from '../ThemeToggle';
import { ZetaHubLogo } from '../ZetaHubLogo';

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
  unreadPaymentCount?: number;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}

const LEARNER_NAV: Array<{
  id: LearnerNavTab;
  label: string;
  icon: typeof LayoutDashboard;
  parentOnly?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'enrol', label: 'Programmes & Enrol', icon: GraduationCap, parentOnly: true },
  { id: 'payments', label: 'Payments & Receipts', icon: Wallet, parentOnly: true },
  { id: 'curriculum', label: 'Courses & Schemes', icon: Layers },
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
  unreadPaymentCount = 0,
  onSignOut,
  children,
}: LearnerPortalShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const isParent = platformUser.role === PlatformRole.PARENT;
  const visibleNav = LEARNER_NAV.filter((item) => !item.parentOnly || isParent);

  const initials = getStudentInitials(platformUser.displayName || 'Learner');
  const roleLabel =
    isParent ? 'Parent / Guardian' : 'Student Account';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] text-[#172033] dark:text-slate-100 flex flex-col transition-colors duration-150">
      {platformSettings.globalBanner?.trim() && (
        <div className="no-print bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#F97316] text-white text-xs sm:text-sm font-medium px-4 py-2 text-center">
          {platformSettings.globalBanner}
        </div>
      )}

      {/* Top Portal Header */}
      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-[#111629]/95 backdrop-blur-md border-b border-[#6D28D9]/10 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => {
                onSelectTab('dashboard');
                setMobileOpen(false);
              }}
              aria-label="Go to Learner Dashboard"
              className="min-w-0 text-left rounded-xl transition-opacity hover:opacity-90"
            >
              <ZetaHubLogo
                size="sm"
                subtitle={`Learner Portal · ${roleLabel}`}
                customBrandName={platformSettings.platformName}
              />
            </button>

            <div className="flex items-center gap-2 shrink-0">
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
                    className="px-3 py-1.5 text-xs font-semibold bg-[#F3E8FF]/60 dark:bg-[#171E35] border border-[#6D28D9]/20 dark:border-white/15 rounded-xl text-[#172033] dark:text-slate-100 focus:outline-none focus:border-[#6D28D9]"
                  >
                    {linkedStudents.length > 1 && (
                      <option value="all">All Linked Students</option>
                    )}
                    {linkedStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <span className="hidden sm:inline-flex">
                <PWAInstallButton variant="header" />
              </span>
              <ThemeToggle variant="compact" />

              <div className="hidden md:flex items-center gap-2 pl-2.5 border-l border-[#6D28D9]/12 dark:border-white/10">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#6D28D9] to-[#F97316] text-white text-xs font-bold flex items-center justify-center">
                  {initials}
                </div>
                <span className="text-xs font-semibold text-[#172033] dark:text-slate-200 max-w-32 truncate">
                  {platformUser.displayName}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#172033] dark:hover:text-white bg-[#F8F7FC] dark:bg-[#171E35] hover:bg-[#F3E8FF] dark:hover:bg-[#6D28D9]/25 rounded-xl border border-[#6D28D9]/12 dark:border-white/10 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>

              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden relative min-w-[44px] min-h-[44px] p-2 text-[#172033] dark:text-slate-200 hover:bg-[#F3E8FF]/60 dark:hover:bg-white/10 rounded-xl border border-[#6D28D9]/15 dark:border-white/15 flex items-center justify-center"
                aria-label="Toggle navigation"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                {!mobileOpen && alertCount + pendingHomeworkCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F97316]"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Desktop Horizontal Sub-Nav */}
          <nav
            className="hidden lg:flex items-center gap-1.5 pb-3 overflow-x-auto no-scrollbar"
            aria-label="Learner portal navigation"
          >
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm shadow-[#6D28D9]/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/70 dark:hover:bg-white/8 hover:text-[#4C1D95] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'homework' && pendingHomeworkCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-md ${
                        active
                          ? 'bg-[#F97316] text-white'
                          : 'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#EA580C] dark:text-[#FDBA74]'
                      }`}
                    >
                      {pendingHomeworkCount}
                    </span>
                  )}
                  {item.id === 'payments' && unreadPaymentCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-md ${
                        active
                          ? 'bg-[#F97316] text-white'
                          : 'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#EA580C] dark:text-[#FDBA74]'
                      }`}
                    >
                      {unreadPaymentCount}
                    </span>
                  )}
                  {item.id === 'notifications' && alertCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-md ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#DDD6FE]'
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
          <div className="lg:hidden max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-[#6D28D9]/10 dark:border-white/10 px-3.5 py-3.5 space-y-3 bg-white dark:bg-[#111629] shadow-xl">
            {linkedStudents.length > 0 && (
              <div>
                <label
                  htmlFor="learner-mobile-student-switcher"
                  className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  Viewing Student
                </label>
                <select
                  id="learner-mobile-student-switcher"
                  value={selectedStudentId}
                  onChange={(e) => onSelectStudentId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-semibold bg-[#F8F7FC] dark:bg-[#171E35] border border-[#6D28D9]/20 dark:border-white/15 rounded-xl"
                >
                  {linkedStudents.length > 1 && (
                    <option value="all">All Linked Students</option>
                  )}
                  {linkedStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
              {visibleNav.map((item) => {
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
                    className={`min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold rounded-xl text-left ${
                      active
                        ? 'bg-[#6D28D9] text-white'
                        : 'text-[#172033] dark:text-slate-200 bg-[#F8F7FC] dark:bg-[#171E35]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'homework' && pendingHomeworkCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded bg-[#F97316] text-white shrink-0">
                        {pendingHomeworkCount}
                      </span>
                    )}
                    {item.id === 'payments' && unreadPaymentCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded bg-[#F97316] text-white shrink-0">
                        {unreadPaymentCount}
                      </span>
                    )}
                    {item.id === 'notifications' && alertCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded shrink-0 ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#DDD6FE]'
                        }`}
                      >
                        {alertCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <PWAInstallButton
              variant="mobile-menu"
              onAction={() => setMobileOpen(false)}
            />
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-[#6D28D9]/15 dark:border-white/15 rounded-xl"
            >
              <LogOut className="w-3.5 h-3.5" />
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-8 print:p-0">
        {children}
      </main>
    </div>
  );
}
