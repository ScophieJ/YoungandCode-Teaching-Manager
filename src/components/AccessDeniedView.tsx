import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import {
  ELEVATED_CARD_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
} from '../lib/uiTokens';
import { ZetaHubLogo } from './ZetaHubLogo';

interface AccessDeniedViewProps {
  title?: string;
  reason: string;
  requestedArea?: string;
  userEmail?: string | null;
  userRoleLabel?: string;
  brandName?: string;
  returnLabel?: string;
  onReturnToPortal: () => void;
  onSignOut?: () => Promise<void>;
}

export function AccessDeniedView({
  title = 'Access Denied',
  reason,
  requestedArea,
  userEmail,
  userRoleLabel,
  brandName = 'ZetaHub Acad',
  returnLabel = 'Return to My Portal',
  onReturnToPortal,
  onSignOut,
}: AccessDeniedViewProps) {
  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-3.5 sm:p-6">
      <div className={`${ELEVATED_CARD_CLASS} max-w-lg w-full overflow-hidden`}>
        <div className="px-4 py-4 sm:px-6 sm:py-5 bg-gradient-to-r from-[#172033] via-[#31175F] to-[#4C1D95] text-white flex flex-wrap items-center justify-between gap-2.5">
          <ZetaHubLogo size="sm" variant="inverse" customBrandName={brandName} />
          <span className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider rounded-md bg-rose-500/20 text-rose-200 border border-rose-400/30">
            Restricted Route
          </span>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h1 className="text-xl font-bold text-[#172033] dark:text-white tracking-tight">
                {title}
              </h1>
              {requestedArea && (
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 break-all">
                  Requested area: <span className="font-mono">{requestedArea}</span>
                </p>
              )}
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {reason}
          </p>

          {(userEmail || userRoleLabel) && (
            <div className="p-3.5 rounded-xl bg-[#F8F7FC] dark:bg-[#0F1526] border border-[#6D28D9]/12 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              {userEmail && (
                <p>
                  Signed-in account:{' '}
                  <span className="font-semibold text-[#172033] dark:text-white break-all">
                    {userEmail}
                  </span>
                </p>
              )}
              {userRoleLabel && (
                <p>
                  Active role:{' '}
                  <span className="font-semibold capitalize text-[#6D28D9] dark:text-[#C4B5FD]">
                    {userRoleLabel}
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onReturnToPortal}
              className={`flex-1 ${PRIMARY_BTN_CLASS}`}
            >
              <ArrowLeft className="w-4 h-4" />
              {returnLabel}
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className={SECONDARY_BTN_CLASS}
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
