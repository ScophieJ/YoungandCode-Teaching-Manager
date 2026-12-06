import { Component, useEffect, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { cleanupDevServiceWorkers } from '../lib/pwa';
import { ZetaHubLogo } from './ZetaHubLogo';

interface SwErrorBoundaryState {
  hasError: boolean;
}

class SwErrorBoundary extends Component<{ children: ReactNode }, SwErrorBoundaryState> {
  state: SwErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SwErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function SwUpdatePromptInner() {
  useEffect(() => {
    if (import.meta.env.DEV) {
      void cleanupDevServiceWorkers();
    }
  }, []);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration || import.meta.env.DEV) return;
      const checkUpdate = () => {
        void registration.update().catch(() => undefined);
      };
      checkUpdate();
      window.addEventListener('focus', checkUpdate);
      window.addEventListener('online', checkUpdate);
    },
  });

  if (import.meta.env.DEV || !needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 right-4 z-50 max-w-sm w-[calc(100vw-2rem)] bg-[#172033] text-white border border-[#A78BFA]/30 rounded-2xl shadow-2xl p-4 flex items-start gap-3"
    >
      <div className="w-9 h-9 rounded-xl bg-[#6D28D9] text-white flex items-center justify-center shrink-0">
        <RefreshCw className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <p className="text-sm font-bold leading-snug">Update Ready</p>
          <p className="text-xs text-slate-300 leading-relaxed mt-0.5">
            A newer version of ZetaHub Acad is ready. Reload when you finish your current task.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="min-h-[38px] sm:min-h-[32px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white transition-colors"
          >
            Reload App
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            className="min-h-[38px] sm:min-h-[32px] px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            Later
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        aria-label="Dismiss update notice"
        className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-white rounded-lg"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

interface PWAStatusBannerProps {
  isOnline: boolean;
  onRecheckConnection: () => Promise<boolean>;
  checkingConnection: boolean;
}

export function PWAStatusBanner({
  isOnline,
  onRecheckConnection,
  checkingConnection,
}: PWAStatusBannerProps) {
  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="no-print bg-[#172033] text-white border-b border-[#F97316]/40 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <WifiOff className="w-4 h-4 text-[#FB923C] shrink-0 mt-0.5 sm:mt-0" />
              <span className="leading-snug">
                You are offline. Public branding is available, while sign-in, enrolments, payments,
                and private student records require an internet connection.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onRecheckConnection()}
              disabled={checkingConnection}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold text-white transition-colors shrink-0 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingConnection ? 'animate-spin' : ''}`} />
              {checkingConnection ? 'Checking...' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      <SwErrorBoundary>
        <SwUpdatePromptInner />
      </SwErrorBoundary>
    </>
  );
}

interface OfflineProtectedGateProps {
  brandName?: string;
  checking: boolean;
  onRetry: () => Promise<boolean>;
  onGoPublicOffline: () => void;
}

export function OfflineProtectedGate({
  brandName,
  checking,
  onRetry,
  onGoPublicOffline,
}: OfflineProtectedGateProps) {
  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] text-[#172033] dark:text-slate-100 flex items-center justify-center p-3.5 sm:p-6">
      <div className="w-full max-w-lg bg-white dark:bg-[#111629] border border-[#6D28D9]/15 dark:border-white/12 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 sm:px-7 sm:py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between gap-3">
          <ZetaHubLogo
            size="md"
            variant="inverse"
            subtitle="Offline Privacy & Connection Guard"
            customBrandName={brandName}
          />
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <WifiOff className="w-5 h-5 text-[#FDBA74]" />
          </div>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight">
              Internet connection required for portals
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Authentication, live student and parent records, curriculum assignments, online
              enrolments, and payment sessions require an active connection.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/15 border border-[#6D28D9]/15 dark:border-[#A78BFA]/25 flex items-start gap-3 text-xs text-[#4C1D95] dark:text-[#DDD6FE]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#6D28D9] dark:text-[#C4B5FD]" />
            <p className="leading-relaxed">
              To protect student privacy and account security, private dashboards and previously
              viewed records are hidden while offline and never stored in browser caches.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => void onRetry()}
              disabled={checking}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking connection...' : 'Retry Connection'}
            </button>
            <button
              type="button"
              onClick={onGoPublicOffline}
              className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 text-sm font-semibold text-[#172033] dark:text-slate-200 border border-[#6D28D9]/20 dark:border-white/15 hover:bg-[#F8F7FC] dark:hover:bg-white/5 rounded-xl transition-colors"
            >
              View Public Overview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
