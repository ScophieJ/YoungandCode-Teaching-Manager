import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Layers,
  Receipt,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import {
  initiateParentCheckout,
  markPaymentNotificationRead,
  verifyAndFinalizeCheckout,
  type InitiatedCheckoutResult,
} from '../../lib/paymentService';
import {
  formatProgrammeFee,
  type CatalogCourse,
  type CurriculumTemplate,
  type PaymentAgreement,
  type PaymentNotification,
  type PaymentTransaction,
  type PlatformUser,
  type ProgrammePricing,
  type Student,
  type StudentEnrollment,
} from '../../types/teaching';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../../lib/uiTokens';
import { PaymentReceiptModal } from '../payments/PaymentReceiptModal';

interface ParentPaymentsViewProps {
  firebaseUser: User;
  platformUser: PlatformUser;
  platformName: string;
  students: Student[];
  courses: CatalogCourse[];
  pricingList: ProgrammePricing[];
  templates: CurriculumTemplate[];
  enrollments: StudentEnrollment[];
  agreements: PaymentAgreement[];
  transactions: PaymentTransaction[];
  notifications: PaymentNotification[];
  verificationBanner?: {
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null;
  onDismissBanner?: () => void;
  onGoToEnrol: () => void;
}

export function ParentPaymentsView({
  firebaseUser,
  platformUser,
  platformName,
  students,
  courses,
  pricingList,
  templates,
  enrollments,
  agreements,
  transactions,
  notifications,
  verificationBanner,
  onDismissBanner,
  onGoToEnrol,
}: ParentPaymentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [initiatingAgreementId, setInitiatingAgreementId] = useState<string | null>(null);
  const [activeFollowUpSession, setActiveFollowUpSession] =
    useState<InitiatedCheckoutResult | null>(null);
  const [receiptTx, setReceiptTx] = useState<PaymentTransaction | null>(null);
  const [localBanner, setLocalBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) =>
      statusFilter === 'all' ? true : t.status === statusFilter
    );
  }, [transactions, statusFilter]);

  const unreadNotifs = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  const handlePayInstalmentOrRetry = async (agreement: PaymentAgreement) => {
    setLocalBanner(null);
    setInitiatingAgreementId(agreement.id);
    try {
      const student =
        students.find((s) => s.id === agreement.studentId) ||
        ({
          id: agreement.studentId,
          fullName: agreement.studentName,
        } as Student);
      const course =
        courses.find((c) => c.id === agreement.courseId) ||
        ({
          id: agreement.courseId,
          title: agreement.courseTitle,
        } as CatalogCourse);
      const pricing =
        pricingList.find((p) => p.courseId === agreement.courseId) ||
        ({
          id: agreement.courseId,
          courseId: agreement.courseId,
          courseTitle: agreement.courseTitle,
          currency: agreement.currency,
        } as ProgrammePricing);

      const kind =
        agreement.status === 'past_due'
          ? 'retry'
          : agreement.selectedPlanType === 'fixed_instalments'
            ? 'monthly_instalment'
            : 'recurring_renewal';

      const res = await initiateParentCheckout({
        firebaseUser,
        parentUser: platformUser,
        student,
        course,
        pricing,
        selectedPlanType: agreement.selectedPlanType,
        kind,
        existingAgreement: agreement,
      });
      setActiveFollowUpSession(res);
    } catch (err) {
      setLocalBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to start instalment payment.',
      });
    } finally {
      setInitiatingAgreementId(null);
    }
  };

  const handleVerifyReference = async (reference: string) => {
    setLocalBanner(null);
    setVerifyingRef(reference);
    try {
      const outcome = await verifyAndFinalizeCheckout({
        firebaseUser,
        parentUser: platformUser,
        reference,
        students,
        courses,
        pricingList,
        templates,
        existingEnrollments: enrollments,
      });
      setLocalBanner({
        type: outcome.verified ? 'success' : 'warning',
        text: outcome.message,
      });
      if (outcome.verified && activeFollowUpSession?.reference === reference) {
        setActiveFollowUpSession(null);
      }
    } catch (err) {
      setLocalBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to verify payment status.',
      });
    } finally {
      setVerifyingRef(null);
    }
  };

  const activeBanner = localBanner || verificationBanner;

  return (
    <div className="space-y-6">
      <div className={`${NAVY_PANEL_CLASS} p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}>
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#FDBA74] inline-flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-[#F97316]" />
            Family Billing &amp; Enrolment Ledger
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Payments, Monthly Plans &amp; Receipts
          </h1>
          <p className="text-sm text-slate-300">
            Track locked programme arrangements, next monthly payment dates, remaining balances, and official receipts.
          </p>
        </div>

        <button type="button" onClick={onGoToEnrol} className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}>
          <Layers className="w-4 h-4" />
          Enrol Another Programme
        </button>
      </div>

      {activeBanner && (
        <div
          role={activeBanner.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 sm:p-4 rounded-xl border text-sm flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3 ${
            activeBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : activeBanner.type === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {activeBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{activeBanner.text}</span>
          </div>
          {onDismissBanner && (
            <button
              type="button"
              onClick={() => {
                setLocalBanner(null);
                onDismissBanner();
              }}
              className="text-xs font-semibold underline shrink-0 self-end sm:self-center min-h-[36px] px-1"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {activeFollowUpSession && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 space-y-2.5">
          <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
            Checkout Ready for Reference {activeFollowUpSession.reference} ·{' '}
            {formatProgrammeFee(
              activeFollowUpSession.amount,
              activeFollowUpSession.currency
            )}
          </p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
            <a
              href={activeFollowUpSession.authorizationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
            >
              <ExternalLink className="w-4 h-4" />
              Open Gateway Checkout
            </a>
            <button
              type="button"
              disabled={verifyingRef === activeFollowUpSession.reference}
              onClick={() => void handleVerifyReference(activeFollowUpSession.reference)}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  verifyingRef === activeFollowUpSession.reference ? 'animate-spin' : ''
                }`}
              />
              Verify Payment
            </button>
          </div>
        </div>
      )}

      {/* Payment & Enrolment Notifications */}
      {notifications.length > 0 && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#F97316]" />
              <h2 className="text-base font-bold text-[#172033] dark:text-white">
                Payment &amp; Billing Notifications
              </h2>
            </div>
            {unreadNotifs.length > 0 && (
              <span className="px-2 py-0.5 text-xs font-mono rounded bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#EA580C] dark:text-[#FDBA74]">
                {unreadNotifs.length} unread
              </span>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.slice(0, 8).map((n) => (
              <div
                key={n.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                  n.read ? 'opacity-75' : 'bg-[#F3E8FF]/25 dark:bg-[#6D28D9]/10'
                }`}
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#172033] dark:text-white">
                    {n.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void markPaymentNotificationRead(n.id)}
                    className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline shrink-0 self-start sm:self-center min-h-[36px] inline-flex items-center"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active & Past Payment Agreements */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
          Enrolment Payment Agreements
        </h2>

        {agreements.length === 0 ? (
          <div className={`${CARD_CLASS} p-8 text-center space-y-2`}>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No programme payment agreements yet.
            </p>
            <button type="button" onClick={onGoToEnrol} className={PRIMARY_BTN_CLASS}>
              Browse Open Programmes
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agreements.map((agr) => {
              const canMakeNextPayment =
                (agr.status === 'active' || agr.status === 'past_due') &&
                agr.selectedPlanType !== 'one_time' &&
                (agr.outstandingBalance === null || agr.outstandingBalance > 0);
              return (
                <div key={agr.id} className={`${ELEVATED_CARD_CLASS} p-4 sm:p-5 space-y-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#172033] dark:text-white">
                        {agr.courseTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Student: <strong>{agr.studentName}</strong> ·{' '}
                        {agr.selectedPlanType.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border shrink-0 ${
                        agr.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : agr.status === 'past_due'
                            ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300'
                            : 'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE]'
                      }`}
                    >
                      {agr.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className={`${SUBTLE_SURFACE_CLASS} p-3 grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 sm:gap-2 text-xs`}>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Locked Rate
                      </p>
                      <p className="font-mono font-bold text-[#172033] dark:text-white">
                        {agr.selectedPlanType === 'one_time'
                          ? formatProgrammeFee(agr.agreedOneTimeAmount, agr.currency)
                          : `${formatProgrammeFee(agr.agreedMonthlyAmount, agr.currency)} / mo`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Paid to Date
                      </p>
                      <p className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {formatProgrammeFee(agr.amountPaidTotal, agr.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Remaining Balance
                      </p>
                      <p className="font-mono font-semibold text-[#172033] dark:text-white">
                        {agr.outstandingBalance !== null
                          ? agr.outstandingBalance === 0
                            ? 'Paid in full'
                            : formatProgrammeFee(agr.outstandingBalance, agr.currency)
                          : 'Recurring monthly'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Next Payment Date
                      </p>
                      <p className="font-mono font-semibold text-[#6D28D9] dark:text-[#C4B5FD] flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                        {agr.nextPaymentDateIso || 'None due'}
                      </p>
                    </div>
                  </div>

                  {agr.overrideReason && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Admin note: {agr.overrideReason}
                    </p>
                  )}

                  {canMakeNextPayment && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={initiatingAgreementId === agr.id}
                        onClick={() => void handlePayInstalmentOrRetry(agr)}
                        className={`${agr.status === 'past_due' ? ACCENT_BTN_CLASS : PRIMARY_BTN_CLASS} w-full sm:w-auto`}
                      >
                        <CreditCard className="w-4 h-4" />
                        {initiatingAgreementId === agr.id
                          ? 'Preparing Payment...'
                          : agr.status === 'past_due'
                            ? 'Retry Overdue Payment'
                            : 'Pay Next Monthly Instalment'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Transaction History & Printable Receipts */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#6D28D9]" />
            <h2 className="text-base font-bold text-[#172033] dark:text-white">
              Transaction History &amp; Receipts
            </h2>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter transactions by status"
            className={`${FILTER_INPUT_CLASS} w-full sm:w-auto`}
          >
            <option value="all">All Statuses</option>
            <option value="succeeded">Succeeded</option>
            <option value="initialized">Initialized / Pending</option>
            <option value="failed">Failed</option>
            <option value="abandoned">Abandoned</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching transactions found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTransactions.map((tx) => {
              const pendingOrRetryable =
                tx.status === 'initialized' ||
                tx.status === 'pending' ||
                tx.status === 'failed' ||
                tx.status === 'abandoned';
              const receiptReady =
                tx.status === 'succeeded' ||
                tx.status === 'refunded' ||
                tx.status === 'partially_refunded';

              return (
                <div
                  key={tx.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#172033] dark:text-white">
                        {tx.courseTitle}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                          tx.status === 'succeeded'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : tx.status === 'failed' || tx.status === 'abandoned'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300'
                        }`}
                      >
                        {tx.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                      {tx.studentName} · Ref:{' '}
                      <span className="font-mono">{tx.reference}</span> ·{' '}
                      <span className="uppercase">{tx.provider}</span>
                      {tx.paidAtIso ? ` · ${tx.paidAtIso.slice(0, 10)}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-3 w-full lg:w-auto shrink-0">
                    <span className="text-sm font-bold font-mono text-[#172033] dark:text-white">
                      {formatProgrammeFee(tx.amount, tx.currency)}
                    </span>

                    {pendingOrRetryable && (
                      <button
                        type="button"
                        disabled={verifyingRef === tx.reference}
                        onClick={() => void handleVerifyReference(tx.reference)}
                        className={SECONDARY_BTN_CLASS}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            verifyingRef === tx.reference ? 'animate-spin' : ''
                          }`}
                        />
                        Verify Status
                      </button>
                    )}

                    {receiptReady && (
                      <button
                        type="button"
                        onClick={() => setReceiptTx(tx)}
                        className={PRIMARY_BTN_CLASS}
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        Receipt
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {receiptTx && (
        <PaymentReceiptModal
          transaction={receiptTx}
          platformName={platformName}
          onClose={() => setReceiptTx(null)}
        />
      )}
    </div>
  );
}
