import type { User } from 'firebase/auth';
import {
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  Crown,
  FileBarChart2,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Plug,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  PlatformRole,
  type AdminScopes,
  type NavTab,
  type PlatformSettings,
  type PlatformUser,
  type TeacherPermissions,
} from '../types/teaching';
import { getStudentInitials } from '../lib/uiTokens';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeToggle } from './ThemeToggle';
import { ZetaHubLogo } from './ZetaHubLogo';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: User;
  platformUser?: PlatformUser;
  platformSettings?: PlatformSettings;
  pendingLinkRequestsCount?: number;
  onSignOut: () => Promise<void>;
  hasLiveClass?: boolean;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof LayoutDashboard;
  requiredPermission?: keyof TeacherPermissions;
  requiredAnyPermission?: Array<keyof TeacherPermissions>;
  requiredAdminScope?: keyof AdminScopes;
  ownerOnly?: boolean;
  adminOrOwnerOnly?: boolean;
  accessCodesOnly?: boolean;
  teacherModuleOnly?: boolean;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'admin-console',
    label: 'Admin Console',
    icon: ShieldCheck,
    adminOrOwnerOnly: true,
  },
  {
    id: 'access-codes',
    label: 'Access Codes',
    icon: KeyRound,
    accessCodesOnly: true,
  },
  {
    id: 'students',
    label: 'Students',
    icon: Users,
    requiredPermission: 'canManageStudents',
    requiredAdminScope: 'canManageStudents',
  },
  {
    id: 'courses',
    label: 'Courses & Curriculum',
    icon: Layers,
    requiredAnyPermission: ['canManageStudents', 'canManageLessonPlans'],
    requiredAdminScope: 'canManageCourses',
  },
  {
    id: 'lesson-plans',
    label: 'Lesson Plans',
    icon: CalendarClock,
    requiredPermission: 'canManageLessonPlans',
    teacherModuleOnly: true,
  },
  {
    id: 'class-sessions',
    label: 'Class Documentation',
    icon: ClipboardCheck,
    requiredPermission: 'canManageClassReports',
    teacherModuleOnly: true,
  },
  {
    id: 'homework',
    label: 'Homework',
    icon: CheckSquare,
    requiredPermission: 'canManageHomework',
    teacherModuleOnly: true,
  },
  {
    id: 'monthly-reports',
    label: 'Reports & Analytics',
    icon: FileBarChart2,
    requiredPermission: 'canManageMonthlyReports',
    teacherModuleOnly: true,
  },
  {
    id: 'integrations',
    label: 'Integrations',
    icon: Plug,
    requiredPermission: 'canManageIntegrations',
    teacherModuleOnly: true,
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: Megaphone,
  },
  {
    id: 'profile',
    label: 'Profile & Settings',
    icon: UserIcon,
  },
  {
    id: 'owner-admin',
    label: 'Owner Console',
    icon: Crown,
    ownerOnly: true,
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  user,
  platformUser,
  platformSettings,
  pendingLinkRequestsCount = 0,
  onSignOut,
  hasLiveClass = false,
}: SidebarProps) {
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

  const isOwner = platformUser?.role === PlatformRole.OWNER;
  const isAdmin = platformUser?.role === PlatformRole.ADMIN;
  const canManageAccessCodes =
    isOwner || (isAdmin && Boolean(platformUser?.adminScopes?.canManageAccessCodes));
  const displayName =
    platformUser?.displayName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    (isAdmin ? 'Admin' : 'Teacher');
  const email = platformUser?.email || user.email || '';
  const initials = getStudentInitials(displayName);
  const brandName = platformSettings?.platformName;

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!platformUser) return false;
    if (isOwner) return true;
    if (item.ownerOnly) return false;
    if (item.adminOrOwnerOnly) return isAdmin;
    if (item.accessCodesOnly) return canManageAccessCodes;

    if (isAdmin) {
      if (item.teacherModuleOnly) return false;
      if (item.requiredAdminScope) {
        return Boolean(platformUser.adminScopes?.[item.requiredAdminScope]);
      }
      return true;
    }

    if (platformUser.role !== PlatformRole.TEACHER) return false;
    if (item.requiredPermission && !platformUser.permissions[item.requiredPermission]) {
      return false;
    }
    if (
      item.requiredAnyPermission &&
      !item.requiredAnyPermission.some((perm) => Boolean(platformUser.permissions[perm]))
    ) {
      return false;
    }
    return true;
  });

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#172033] dark:bg-[#0D1322] text-slate-100 border-r border-white/10 transition-colors">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          aria-label="Go to Dashboard"
          className="min-w-0 text-left rounded-xl transition-opacity hover:opacity-90"
        >
          <ZetaHubLogo
            size="md"
            variant="inverse"
            subtitle={
              isOwner
                ? 'Owner & Super Admin'
                : isAdmin
                  ? 'Admin Portal'
                  : 'Teacher Admin Portal'
            }
            customBrandName={brandName}
          />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden min-w-[44px] min-h-[44px] p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl flex items-center justify-center"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
                active
                  ? item.id === 'owner-admin'
                    ? 'bg-[#F97316] text-white shadow-md shadow-[#F97316]/25 font-semibold'
                    : 'bg-[#6D28D9] text-white shadow-md shadow-[#6D28D9]/30 font-semibold'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active ? 'text-white' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'class-sessions' && hasLiveClass && (
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-[#F97316] text-white shrink-0">
                  Live
                </span>
              )}
              {(item.id === 'owner-admin' || item.id === 'admin-console') &&
                pendingLinkRequestsCount > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold font-mono tabular-nums rounded-md bg-white text-[#172033] shrink-0">
                    {pendingLinkRequestsCount}
                  </span>
                )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3 bg-[#131B2C]/80 dark:bg-[#0A0F1C]/80">
        <PWAInstallButton variant="sidebar" onAction={() => setMobileOpen(false)} />
        <ThemeToggle variant="full" />

        <div className="flex items-center gap-3 px-2.5 py-2 rounded-xl bg-white/5 border border-white/8">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#6D28D9] to-[#F97316] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">
              {displayName}
            </p>
            {email && (
              <p className="text-xs text-slate-400 truncate">{email}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 rounded-xl border border-white/12 transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <LogOut className="w-4 h-4 text-slate-400 shrink-0" />
          <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Compact mobile top bar */}
      <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-[#172033] dark:bg-[#0D1322] border-b border-white/10 px-3 sm:px-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          aria-label="Go to Dashboard"
          className="min-w-0 text-left rounded-xl transition-opacity hover:opacity-90"
        >
          <ZetaHubLogo size="sm" variant="inverse" customBrandName={brandName} />
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle variant="compact" />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="min-w-[44px] min-h-[44px] p-2 text-white hover:bg-white/10 rounded-xl border border-white/15 flex items-center justify-center"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="no-print lg:hidden fixed inset-0 z-40 flex"
        >
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-[min(18.5rem,85vw)] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}

      {/* Desktop fixed sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>
    </>
  );
}
