import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../lib/pwa';

interface PWAInstallButtonProps {
  variant?: 'header' | 'mobile-menu' | 'sidebar';
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'header', onAction }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, showIOSGuide, setShowIOSGuide, install } =
    usePWAInstall();

  if (isInstalled || !isInstallable) {
    return null;
  }

  const handleClick = () => {
    onAction?.();
    void install();
  };

  const buttonNode =
    variant === 'sidebar' ? (
      <button
        type="button"
        onClick={handleClick}
        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] text-xs font-semibold text-[#DDD6FE] hover:text-white bg-[#6D28D9]/25 hover:bg-[#6D28D9]/40 rounded-xl border border-[#A78BFA]/25 transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 text-[#FDBA74] shrink-0" />
        <span>Install ZetaHub App</span>
      </button>
    ) : variant === 'mobile-menu' ? (
      <button
        type="button"
        onClick={handleClick}
        className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold text-[#4C1D95] dark:text-[#DDD6FE] bg-[#F3E8FF]/80 dark:bg-[#6D28D9]/20 border border-[#6D28D9]/20 dark:border-[#A78BFA]/25 rounded-xl transition-colors"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install ZetaHub App</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={handleClick}
        title={isIOS ? 'Add ZetaHub Acad to Home Screen' : 'Install ZetaHub Acad app'}
        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE] bg-[#F3E8FF]/80 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] dark:hover:bg-[#6D28D9]/35 border border-[#6D28D9]/20 dark:border-[#A78BFA]/25 rounded-xl transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );

  return (
    <>
      {buttonNode}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-install-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111629] border border-[#6D28D9]/20 dark:border-white/15 rounded-2xl shadow-2xl overflow-hidden text-[#172033] dark:text-slate-100">
            <div className="px-6 py-4 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <Smartphone className="w-4 h-4 text-[#FDBA74]" />
                </div>
                <div>
                  <h2 id="ios-pwa-install-title" className="text-sm font-bold">
                    Install ZetaHub Acad on iPhone / iPad
                  </h2>
                  <p className="text-[11px] text-[#DDD6FE]">Add to Home Screen via Safari</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <ol className="space-y-3 text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#DDD6FE] text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-[#172033] dark:text-white">Share</strong> button{' '}
                    <Share className="inline w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] mx-0.5" /> in
                    the Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#DDD6FE] text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and select{' '}
                    <strong className="text-[#172033] dark:text-white">Add to Home Screen</strong>{' '}
                    <PlusSquare className="inline w-4 h-4 text-[#F97316] mx-0.5" />.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#DDD6FE] text-xs font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-[#172033] dark:text-white">Add</strong> to launch
                    ZetaHub Acad as a standalone app.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
