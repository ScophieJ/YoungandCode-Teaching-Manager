import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatProgrammeFee,
  type PaymentAgreement,
  type PaymentTransaction,
  type PlatformUser,
} from '../../types/teaching';
import {
  adminIssueOrRecordRefund,
  amendPaymentAgreementAdmin,
} from '../../lib/paymentService';
import {
  CARD_CLASS,
  FILTER_INPUT_CLASS,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  TAB_STRIP_CLASS,
} from '../../lib/uiTokens';
import { PaymentReceiptModal } from './PaymentReceiptModal';

interface AdminPaymentsDashboardViewProps {
  firebaseUser: User;
  owner: PlatformUser;
  transactions: PaymentTransaction[];
  agreements: PaymentAgreement[];
  platformName?: string;
  allowRefunds?: boolean;
}

export function AdminPaymentsDashboardView({
  firebaseUser,
  owner,
  transactions,
  agreements,
  platformName = 'ZetaHub Acad',
  allowRefunds = true,
}: AdminPaymentsDashboardViewProps) {
  const [subTab, setSubTab] = useState<'transactions' | 'agreements'>('transactions');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [planFilter, setPlanFilter] = useState<'all' | 'one_time' | 'monthly'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [receiptTx, setReceiptTx] = useState<PaymentTransaction | null>(null);
  const [refundTx, setRefundTx] = useState<PaymentTransaction | null>(null);
  const [refundAmountStr, setRefundAmountStr] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  const [amendingAgreement, setAmendingAgreement] = useState<PaymentAgreement | null>(null);
  const [amendMonthlyStr, setAmendMonthlyStr] = useState('');
  const [amendNextDate, setAmendNextDate] = useState('');
  const [amendStatus, setAmendStatus] = useState<PaymentAgreement['status']>('active');
  const [amendReason, setAmendReason] = useState('');
  const [amending, setAmending] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const agreementById = useMemo(
    () => new Map(agreements.map((a) => [a.id, a])),
    [agreements]
  );

  // Financial summaries restricted strictly inside this Admin Management section
  const collectedByCurrency = useMemo(() => {
    const totals: Record<string, number> = {};
    transactions
      .filter((t) => t.status === 'succeeded' || t.status === 'partially_refunded')
      .forEach((t) => {
        const net = Math.max(0, t.amount - (t.refundedAmount || 0));
        totals[t.currency] = (totals[t.currency] || 0) + net;
      });
    return totals;
  }, [transactions]);

  const outstandingByCurrency = useMemo(() => {
    const totals: Record<string, number> = {};
    agreements
      .filter((a) => a.status === 'active' || a.status === 'past_due')
      .forEach((a) => {
        if (typeof a.outstandingBalance === 'number' && a.outstandingBalance > 0) {
          totals[a.currency] = (totals[a.currency] || 0) + a.outstandingBalance;
        }
      });
    return totals;
  }, [agreements]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const overdueAgreementsCount = agreements.filter(
    (a) =>
      a.status === 'past_due' ||
      (a.status === 'active' && Boolean(a.nextPaymentDateIso) && a.nextPaymentDateIso < todayIso)
  ).length;
  const failedTxCount = transactions.filter(
    (t) => t.status === 'failed' || t.status === 'abandoned'
  ).length;

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (planFilter === 'one_time' && tx.selectedPlanType !== 'one_time') return false;
      if (planFilter === 'monthly' && tx.selectedPlanType === 'one_time') return false;
      const dateStr = (tx.paidAtIso || tx.serverVerifiedAtIso || '').slice(0, 10);
      if (dateFrom && dateStr && dateStr < dateFrom) return false;
      if (dateTo && dateStr && dateStr > dateTo) return false;
      if (!q) return true;
      return (
        tx.reference.toLowerCase().includes(q) ||
        tx.receiptNumber.toLowerCase().includes(q) ||
        tx.parentName.toLowerCase().includes(q) ||
        tx.parentEmail.toLowerCase().includes(q) ||
        tx.studentName.toLowerCase().includes(q) ||
        tx.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [dateFrom, dateTo, planFilter, searchQuery, statusFilter, transactions]);

  const filteredAgreements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return agreements.filter((a) => {
      if (planFilter === 'one_time' && a.selectedPlanType !== 'one_time') return false;
      if (planFilter === 'monthly' && a.selectedPlanType === 'one_time') return false;
      if (!q) return true;
      return (
        a.parentName.toLowerCase().includes(q) ||
        a.parentEmail.toLowerCase().includes(q) ||
        a.studentName.toLowerCase().includes(q) ||
        a.courseTitle.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [agreements, planFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      'Reference',
      'ReceiptNumber',
      'ParentName',
      'ParentEmail',
      'StudentName',
      'Programme',
      'Arrangement',
      'Currency',
      'Amount',
      'Status',
      'Provider',
      'PaidAt',
      'RefundedAmount',
    ];
    const rows = filteredTransactions.map((tx) => [
      tx.reference,
      tx.receiptNumber,
      tx.parentName,
      tx.parentEmail,
      tx.studentName,
      tx.courseTitle,
      tx.selectedPlanType,
      tx.currency,
      String(tx.amount),
      tx.status,
      tx.provider,
      tx.paidAtIso || '',
      String(tx.refundedAmount || 0),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zetahub-payments-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleIssueRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTx) return;
    setRefunding(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const agr = refundTx.paymentAgreementId
        ? agreementById.get(refundTx.paymentAgreementId)
        : undefined;
      await adminIssueOrRecordRefund({
        firebaseUser,
        owner,
        tx: refundTx,
        agreement: agr,
        amount: refundAmountStr.trim() ? Number(refundAmountStr) : undefined,
        reason: refundReason,
      });
      setFeedback(`Refund recorded for transaction ${refundTx.reference}.`);
      setRefundTx(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process refund.');
    } finally {
      setRefunding(false);
    }
  };

  const handleAmendAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendingAgreement) return;
    setAmending(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await amendPaymentAgreementAdmin({
        owner,
        agreement: amendingAgreement,
        agreedMonthlyAmount:
          amendMonthlyStr.trim() ? Number(amendMonthlyStr) : undefined,
        nextPaymentDateIso: amendNextDate.trim(),
        status: amendStatus,
        overrideReason: amendReason,
      });
      setFeedback(
        `Authorized amendment saved for ${amendingAgreement.studentName} (${amendingAgreement.courseTitle}).`
      );
      setAmendingAgreement(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to amend agreement.');
    } finally {
      setAmending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}>
        <div className="min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
            Financial Ledger &amp; Balances
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-[#172033] dark:text-white mt-0.5">
            Admin Payment Management
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            Inspect transactions, recurring/instalment agreements, overdue alerts, refunds, and exports. Teachers do not have access to this data.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
        >
          <Download className="w-4 h-4" />
          Export CSV ({filteredTransactions.length})
        </button>
      </div>

      {/* Dedicated Financial Summary Cards */}
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`${CARD_CLASS} p-4`}>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Net Verified Collected
          </p>
          <div className="mt-1 space-y-0.5">
            {Object.keys(collectedByCurrency).length === 0 ? (
              <p className="text-lg font-bold text-[#172033] dark:text-white">No collections yet</p>
            ) : (
              Object.entries(collectedByCurrency).map(([cur, amt]) => (
                <p key={cur} className="text-lg font-bold text-[#172033] dark:text-white">
                  {formatProgrammeFee(amt, cur)}
                </p>
              ))
            )}
          </div>
        </div>

        <div className={`${CARD_CLASS} p-4`}>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Outstanding Instalment Balances
          </p>
          <div className="mt-1 space-y-0.5">
            {Object.keys(outstandingByCurrency).length === 0 ? (
              <p className="text-lg font-bold text-[#172033] dark:text-white">None pending</p>
            ) : (
              Object.entries(outstandingByCurrency).map(([cur, amt]) => (
                <p key={cur} className="text-lg font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                  {formatProgrammeFee(amt, cur)}
                </p>
              ))
            )}
          </div>
        </div>

        <div className={`${CARD_CLASS} p-4`}>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Active Monthly Plans
          </p>
          <p className="text-2xl font-bold text-[#172033] dark:text-white mt-1">
            {
              agreements.filter(
                (a) => a.selectedPlanType !== 'one_time' && a.status === 'active'
              ).length
            }
          </p>
        </div>

        <div className={`${CARD_CLASS} p-4`}>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Overdue / Failed Attention
          </p>
          <p className="text-2xl font-bold text-[#F97316] mt-1">
            {overdueAgreementsCount + failedTxCount}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Sub-navigation & Filters */}
      <div className={`${CARD_CLASS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col gap-3">
          <div className={TAB_STRIP_CLASS}>
            <button
              type="button"
              onClick={() => setSubTab('transactions')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                subTab === 'transactions'
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#F8F7FC] dark:bg-[#171E35] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Transactions ({filteredTransactions.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('agreements')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                subTab === 'agreements'
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#F8F7FC] dark:bg-[#171E35] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              Payment Agreements &amp; Balances ({filteredAgreements.length})
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2 w-full">
            <div className="relative sm:col-span-2 lg:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Parent, child, programme, ref..."
                className={`${FILTER_INPUT_CLASS} pl-9 w-full`}
              />
            </div>
            <select
              value={planFilter}
              onChange={(e) =>
                setPlanFilter(e.target.value as 'all' | 'one_time' | 'monthly')
              }
              className={`${FILTER_INPUT_CLASS} lg:w-auto`}
            >
              <option value="all">All Arrangements</option>
              <option value="one_time">One-Time Only</option>
              <option value="monthly">Monthly Plans</option>
            </select>
            {subTab === 'transactions' && (
              <>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={`${FILTER_INPUT_CLASS} lg:w-auto`}
                >
                  <option value="all">All Statuses</option>
                  <option value="succeeded">Succeeded</option>
                  <option value="pending">Pending</option>
                  <option value="initialized">Initialized</option>
                  <option value="failed">Failed</option>
                  <option value="abandoned">Abandoned</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="refunded">Refunded</option>
                </select>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={`${FILTER_INPUT_CLASS} lg:w-auto`}
                  aria-label="From date"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={`${FILTER_INPUT_CLASS} lg:w-auto`}
                  aria-label="To date"
                />
              </>
            )}
          </div>
        </div>

        {subTab === 'transactions' ? (
          filteredTransactions.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">
              <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 opacity-40" />
              No payment transactions match your current filters.
            </div>
          ) : (
            <>
              {/* Mobile Transaction Card List (< md) */}
              <div className="md:hidden space-y-3">
                {filteredTransactions.map((tx) => {
                  const canRefund =
                    allowRefunds &&
                    (tx.status === 'succeeded' || tx.status === 'partially_refunded');
                  return (
                    <div
                      key={tx.reference}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F8F7FC]/70 dark:bg-[#101628] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-[#172033] dark:text-white break-all">
                            {tx.reference}
                          </p>
                          {tx.receiptNumber && (
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {tx.receiptNumber}
                            </p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 inline-flex px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            tx.status === 'succeeded'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : tx.status === 'failed' || tx.status === 'abandoned'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                : tx.status === 'refunded' ||
                                    tx.status === 'partially_refunded'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {tx.status.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 p-2.5 rounded-xl bg-white dark:bg-[#171E35] border border-slate-200/70 dark:border-white/10 text-xs">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Parent &amp; Child
                          </p>
                          <p className="font-semibold text-[#172033] dark:text-white mt-0.5">
                            {tx.parentName}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            Child: {tx.studentName}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Amount
                          </p>
                          <p className="font-bold text-[#172033] dark:text-white mt-0.5">
                            {formatProgrammeFee(tx.amount, tx.currency)}
                          </p>
                          {tx.refundedAmount > 0 && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-300">
                              Refunded {formatProgrammeFee(tx.refundedAmount, tx.currency)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <p className="font-semibold text-[#172033] dark:text-white">
                          {tx.courseTitle}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 capitalize">
                          {tx.selectedPlanType.replace('_', ' ')} ({tx.provider})
                        </p>
                      </div>

                      <div className={`grid gap-2 pt-1 ${canRefund ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <button
                          type="button"
                          onClick={() => setReceiptTx(tx)}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE]"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                        {canRefund && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTx(tx);
                              setRefundAmountStr(String(tx.amount - (tx.refundedAmount || 0)));
                              setRefundReason('');
                            }}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Refund
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-3">Reference</th>
                      <th className="py-2.5 px-3">Parent &amp; Child</th>
                      <th className="py-2.5 px-3">Programme &amp; Plan</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.reference} className="hover:bg-[#F8F7FC] dark:hover:bg-white/5">
                        <td className="py-3 pr-3 font-mono text-xs">
                          <p className="font-semibold text-[#172033] dark:text-white">
                            {tx.reference}
                          </p>
                          {tx.receiptNumber && (
                            <p className="text-[11px] text-slate-500">{tx.receiptNumber}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs">
                          <p className="font-semibold text-[#172033] dark:text-white">
                            {tx.parentName}
                          </p>
                          <p className="text-slate-500">Child: {tx.studentName}</p>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          <p className="font-semibold text-[#172033] dark:text-white">
                            {tx.courseTitle}
                          </p>
                          <p className="text-slate-500 capitalize">
                            {tx.selectedPlanType.replace('_', ' ')} ({tx.provider})
                          </p>
                        </td>
                        <td className="py-3 px-3 font-semibold text-xs">
                          {formatProgrammeFee(tx.amount, tx.currency)}
                          {tx.refundedAmount > 0 && (
                            <p className="text-[11px] text-amber-600">
                              Refunded {formatProgrammeFee(tx.refundedAmount, tx.currency)}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                              tx.status === 'succeeded'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : tx.status === 'failed' || tx.status === 'abandoned'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  : tx.status === 'refunded' ||
                                      tx.status === 'partially_refunded'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {tx.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => setReceiptTx(tx)}
                            className="text-xs font-semibold text-[#6D28D9] hover:underline"
                          >
                            Receipt
                          </button>
                          {allowRefunds &&
                            (tx.status === 'succeeded' ||
                              tx.status === 'partially_refunded') && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundTx(tx);
                                setRefundAmountStr(String(tx.amount - (tx.refundedAmount || 0)));
                                setRefundReason('');
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : filteredAgreements.length === 0 ? (
          <div className="text-center py-10 text-sm text-slate-500">
            No parent payment agreements recorded yet.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAgreements.map((agr) => {
              const isOverdue =
                agr.status === 'past_due' ||
                (agr.status === 'active' &&
                  Boolean(agr.nextPaymentDateIso) &&
                  agr.nextPaymentDateIso < todayIso);
              return (
                <div
                  key={agr.id}
                  className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4"
                >
                  <div className="space-y-1 text-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#172033] dark:text-white">
                        {agr.studentName} · {agr.courseTitle}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase text-[11px] ${
                          isOverdue
                            ? 'bg-rose-100 text-rose-800'
                            : agr.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-purple-100 text-[#4C1D95]'
                        }`}
                      >
                        {isOverdue ? 'OVERDUE / PAST DUE' : agr.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 break-words">
                      Parent: {agr.parentName} (<span className="break-all">{agr.parentEmail}</span>) · Plan:{' '}
                      <strong className="capitalize">
                        {agr.selectedPlanType.replace('_', ' ')}
                      </strong>{' '}
                      · Price locked {agr.priceLockedAtIso.slice(0, 10)}
                    </p>
                    <p className="text-slate-500">
                      Paid: {formatProgrammeFee(agr.amountPaidTotal, agr.currency)} (
                      {agr.paidInstalmentsCount}
                      {agr.totalInstalments ? ` / ${agr.totalInstalments}` : ''} payments)
                      {agr.outstandingBalance !== null
                        ? ` · Outstanding: ${formatProgrammeFee(
                            agr.outstandingBalance,
                            agr.currency
                          )}`
                        : ' · Ongoing subscription'}
                      {agr.nextPaymentDateIso ? ` · Next due: ${agr.nextPaymentDateIso}` : ''}
                    </p>
                    {agr.overrideReason && (
                      <p className="text-[11px] text-amber-700">
                        Admin amendment note: {agr.overrideReason}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAmendingAgreement(agr);
                      setAmendMonthlyStr(
                        agr.agreedMonthlyAmount ? String(agr.agreedMonthlyAmount) : ''
                      );
                      setAmendNextDate(agr.nextPaymentDateIso || '');
                      setAmendStatus(agr.status);
                      setAmendReason('');
                    }}
                    className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Amend Terms
                  </button>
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

      {/* Refund Modal */}
      {allowRefunds && refundTx && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleIssueRefund}
            className={`${MODAL_PANEL_CLASS} max-w-md p-4 sm:p-6 space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#172033] dark:text-white">
                Issue / Record Refund
              </h3>
              <button
                type="button"
                onClick={() => setRefundTx(null)}
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10`}
                aria-label="Close refund dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
              Transaction <span className="font-mono break-all">{refundTx.reference}</span> ·{' '}
              {refundTx.studentName} ({formatProgrammeFee(refundTx.amount, refundTx.currency)})
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Refund Amount ({refundTx.currency})
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                max={refundTx.amount}
                value={refundAmountStr}
                onChange={(e) => setRefundAmountStr(e.target.value)}
                required
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Administrative Reason (Required)
              </label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                required
                placeholder="e.g. Programme withdrawal prior to start"
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTx(null)}
                className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={refunding}
                className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
              >
                <RefreshCw className="w-4 h-4" />
                {refunding ? 'Processing...' : 'Confirm Refund'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Agreement Amendment Modal */}
      {amendingAgreement && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAmendAgreement}
            className={`${MODAL_PANEL_CLASS} max-w-md p-4 sm:p-6 space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#172033] dark:text-white">
                Authorized Agreement Amendment
              </h3>
              <button
                type="button"
                onClick={() => setAmendingAgreement(null)}
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10`}
                aria-label="Close amendment dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Amending grandfathered terms for <strong>{amendingAgreement.studentName}</strong> ({amendingAgreement.courseTitle}). Every change requires an explicit audit reason and notifies the parent.
            </p>
            {amendingAgreement.selectedPlanType !== 'one_time' && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Agreed Monthly Fee ({amendingAgreement.currency})
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={amendMonthlyStr}
                  onChange={(e) => setAmendMonthlyStr(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Next Payment Date</label>
              <input
                type="date"
                value={amendNextDate}
                onChange={(e) => setAmendNextDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Agreement Status</label>
              <select
                value={amendStatus}
                onChange={(e) =>
                  setAmendStatus(e.target.value as PaymentAgreement['status'])
                }
                className={INPUT_CLASS}
              >
                <option value="active">Active</option>
                <option value="past_due">Past Due</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Mandatory Audit Reason
              </label>
              <input
                type="text"
                value={amendReason}
                onChange={(e) => setAmendReason(e.target.value)}
                required
                minLength={5}
                placeholder="e.g. Approved sibling discount or due date extension"
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setAmendingAgreement(null)}
                className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
              >
                Cancel
              </button>
              <button type="submit" disabled={amending} className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}>
                {amending ? 'Saving...' : 'Apply Authorized Override'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
