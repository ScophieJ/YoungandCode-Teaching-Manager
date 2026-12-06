import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Edit3,
  History,
  KeyRound,
  Lock,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import {
  formatProgrammeFee,
  isFeeConfigured,
  SUPPORTED_PAYMENT_CURRENCIES,
  type BillingStartRule,
  type CatalogCourse,
  type MonthlyPaymentMode,
  type PaymentArrangementType,
  type PaymentCurrency,
  type PaymentGatewayConfig,
  type PaymentGatewayProvider,
  type PlatformUser,
  type PricingHistoryRecord,
  type ProgrammePricing,
} from '../../types/teaching';
import {
  adminUpdateGatewayConfig,
  fetchGatewayStatus,
  saveProgrammePricing,
  type SafeGatewayStatusResponse,
} from '../../lib/paymentService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../../lib/uiTokens';

interface AdminPricingManagementViewProps {
  firebaseUser: User;
  owner: PlatformUser;
  courses: CatalogCourse[];
  pricingList: ProgrammePricing[];
  pricingHistory: PricingHistoryRecord[];
  gatewayConfigDoc: PaymentGatewayConfig | null;
  hideGatewayConfig?: boolean;
}

export function AdminPricingManagementView({
  firebaseUser,
  owner,
  courses,
  pricingList,
  pricingHistory,
  hideGatewayConfig = false,
}: AdminPricingManagementViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'configured' | 'unconfigured' | 'open' | 'closed'
  >('all');
  const [divisionFilter, setDivisionFilter] = useState<'all' | 'technology' | 'academic'>('all');

  const [gatewayStatus, setGatewayStatus] = useState<SafeGatewayStatusResponse | null>(null);
  const [gatewayLoading, setGatewayLoading] = useState(false);
  const [gatewayProvider, setGatewayProvider] = useState<PaymentGatewayProvider>('paystack');
  const [gatewayMode, setGatewayMode] = useState<'test' | 'live'>('test');
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [paystackSecretInput, setPaystackSecretInput] = useState('');
  const [paystackPublicInput, setPaystackPublicInput] = useState('');
  const [paystackWebhookInput, setPaystackWebhookInput] = useState('');
  const [flutterwaveSecretInput, setFlutterwaveSecretInput] = useState('');
  const [flutterwavePublicInput, setFlutterwavePublicInput] = useState('');
  const [flutterwaveHashInput, setFlutterwaveHashInput] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState<PaymentCurrency>('NGN');
  const [gatewayFeedback, setGatewayFeedback] = useState<string | null>(null);
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState<string | null>(null);

  // Editing modal state
  const [editingCourse, setEditingCourse] = useState<CatalogCourse | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCurrency, setEditCurrency] = useState<PaymentCurrency>('NGN');
  const [editOneTimeStr, setEditOneTimeStr] = useState('');
  const [editMonthlyStr, setEditMonthlyStr] = useState('');
  const [editRegFeeStr, setEditRegFeeStr] = useState('');
  const [editArrangement, setEditArrangement] = useState<PaymentArrangementType>('both');
  const [editMonthlyMode, setEditMonthlyMode] = useState<MonthlyPaymentMode>('fixed_instalments');
  const [editInstalmentCountStr, setEditInstalmentCountStr] = useState('3');
  const [editDurationLabel, setEditDurationLabel] = useState('');
  const [editBillingRule, setEditBillingRule] = useState<BillingStartRule>('immediate');
  const [editCycleDaysStr, setEditCycleDaysStr] = useState('30');
  const [editScheduleNotes, setEditScheduleNotes] = useState('');
  const [editOpenForEnrolment, setEditOpenForEnrolment] = useState(true);
  const [editOneTimeEnabled, setEditOneTimeEnabled] = useState(true);
  const [editMonthlyEnabled, setEditMonthlyEnabled] = useState(true);
  const [editReason, setEditReason] = useState('');
  const [savingPricing, setSavingPricing] = useState(false);
  const [pricingBanner, setPricingBanner] = useState<string | null>(null);
  const [pricingError, setPricingError] = useState<string | null>(null);

  const pricingByCourseId = useMemo(
    () => new Map(pricingList.map((p) => [p.courseId, p])),
    [pricingList]
  );

  useEffect(() => {
    if (hideGatewayConfig) return;
    let active = true;
    fetchGatewayStatus(firebaseUser)
      .then((res) => {
        if (!active) return;
        setGatewayStatus(res);
        setGatewayProvider(res.activeProvider);
        setGatewayMode(res.mode);
        setLiveEnabled(res.livePaymentsEnabled);
      })
      .catch(() => {
        // Non-fatal initial check
      });
    return () => {
      active = false;
    };
  }, [firebaseUser, hideGatewayConfig]);

  const openEditor = (course: CatalogCourse) => {
    const existing = pricingByCourseId.get(course.id);
    setEditingCourse(course);
    setEditTitle(existing?.courseTitle || course.title);
    setEditCurrency(existing?.currency || defaultCurrency || 'NGN');
    setEditOneTimeStr(
      existing?.oneTimeAmount && existing.oneTimeAmount > 0
        ? String(existing.oneTimeAmount)
        : ''
    );
    setEditMonthlyStr(
      existing?.monthlyAmount && existing.monthlyAmount > 0
        ? String(existing.monthlyAmount)
        : ''
    );
    setEditRegFeeStr(
      existing?.registrationFee && existing.registrationFee > 0
        ? String(existing.registrationFee)
        : ''
    );
    setEditArrangement(existing?.paymentArrangement || 'both');
    setEditMonthlyMode(existing?.monthlyMode || 'fixed_instalments');
    setEditInstalmentCountStr(
      existing?.instalmentCount ? String(existing.instalmentCount) : '3'
    );
    setEditDurationLabel(
      existing?.durationLabel || `${course.defaultDurationWeeks} Weeks`
    );
    setEditBillingRule(existing?.billingStartRule || 'immediate');
    setEditCycleDaysStr(String(existing?.billingCycleDays || 30));
    setEditScheduleNotes(
      existing?.billingScheduleNotes ||
        'Monthly payments are due on the scheduled billing cycle date.'
    );
    setEditOpenForEnrolment(existing?.isOpenForEnrolment ?? true);
    setEditOneTimeEnabled(existing?.oneTimeEnabled ?? true);
    setEditMonthlyEnabled(existing?.monthlyEnabled ?? true);
    setEditReason('');
    setPricingError(null);
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;
    setSavingPricing(true);
    setPricingError(null);
    setPricingBanner(null);

    try {
      const parseOptAmount = (raw: string): number | null => {
        const clean = raw.trim();
        if (!clean) return null;
        const num = Number(clean);
        if (!Number.isFinite(num) || num <= 0) return null;
        return num;
      };
      const existing = pricingByCourseId.get(editingCourse.id) || null;
      await saveProgrammePricing({
        owner,
        course: editingCourse,
        existingPricing: existing,
        input: {
          courseTitle: editTitle.trim() || editingCourse.title,
          currency: editCurrency,
          oneTimeAmount: parseOptAmount(editOneTimeStr),
          monthlyAmount: parseOptAmount(editMonthlyStr),
          registrationFee: parseOptAmount(editRegFeeStr),
          paymentArrangement: editArrangement,
          monthlyMode: editMonthlyMode,
          instalmentCount:
            editInstalmentCountStr.trim() ? Number(editInstalmentCountStr) : null,
          durationLabel: editDurationLabel.trim(),
          billingStartRule: editBillingRule,
          billingCycleDays: Number(editCycleDaysStr) || 30,
          billingScheduleNotes: editScheduleNotes.trim(),
          isOpenForEnrolment: editOpenForEnrolment,
          oneTimeEnabled: editOneTimeEnabled,
          monthlyEnabled: editMonthlyEnabled,
          reason: editReason.trim(),
        },
      });
      setPricingBanner(
        `Saved pricing configuration for "${editTitle.trim() || editingCourse.title}". Existing parent agreements remain unchanged at their original agreed fee.`
      );
      setEditingCourse(null);
    } catch (err) {
      setPricingError(
        err instanceof Error ? err.message : 'Unable to save programme pricing.'
      );
    } finally {
      setSavingPricing(false);
    }
  };

  const handleSaveGateway = async (testConnection: boolean) => {
    setGatewayLoading(true);
    setGatewayFeedback(null);
    setGatewayError(null);
    try {
      const res = await adminUpdateGatewayConfig(firebaseUser, owner, {
        activeProvider: gatewayProvider,
        mode: gatewayMode,
        livePaymentsEnabled: liveEnabled,
        defaultCurrency,
        paystackSecretKey: paystackSecretInput || undefined,
        paystackPublicKey: paystackPublicInput || undefined,
        paystackWebhookSecret: paystackWebhookInput || undefined,
        flutterwaveSecretKey: flutterwaveSecretInput || undefined,
        flutterwavePublicKey: flutterwavePublicInput || undefined,
        flutterwaveWebhookHash: flutterwaveHashInput || undefined,
        testProviderConnection: testConnection,
      });
      setGatewayStatus(res.status);
      setLiveEnabled(res.status.livePaymentsEnabled);
      setPaystackSecretInput('');
      setPaystackWebhookInput('');
      setFlutterwaveSecretInput('');
      setFlutterwaveHashInput('');
      setGatewayFeedback(
        res.connectionCheckMessage ||
          `Gateway settings saved (${res.status.activeProvider.toUpperCase()} · ${res.status.mode.toUpperCase()} mode).`
      );
    } catch (err) {
      setGatewayError(
        err instanceof Error ? err.message : 'Unable to update payment gateway configuration.'
      );
    } finally {
      setGatewayLoading(false);
    }
  };

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      if (divisionFilter !== 'all' && course.division !== divisionFilter) return false;
      const pricing = pricingByCourseId.get(course.id);
      const configured = pricing?.pricingStatus === 'configured';
      const isOpen = Boolean(pricing?.isOpenForEnrolment);
      if (statusFilter === 'configured' && !configured) return false;
      if (statusFilter === 'unconfigured' && configured) return false;
      if (statusFilter === 'open' && !isOpen) return false;
      if (statusFilter === 'closed' && isOpen) return false;
      if (!q) return true;
      return (
        course.title.toLowerCase().includes(q) ||
        course.code.toLowerCase().includes(q) ||
        course.category.toLowerCase().includes(q)
      );
    });
  }, [courses, divisionFilter, pricingByCourseId, searchQuery, statusFilter]);

  const configuredCount = courses.filter(
    (c) => pricingByCourseId.get(c.id)?.pricingStatus === 'configured'
  ).length;
  const openCount = courses.filter(
    (c) => pricingByCourseId.get(c.id)?.isOpenForEnrolment
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div className="min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#C4B5FD]">
            Admin Financial Controls
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-[#172033] dark:text-white mt-0.5">
            Payment &amp; Pricing Management
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
            Configure editable fees, currencies, billing schedules, and gateway readiness without code changes. Unpriced programmes safely display <strong>&ldquo;Price to be announced&rdquo;</strong> and block checkout.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3 w-full sm:w-auto text-xs">
          <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#171E35] border border-[#6D28D9]/15">
            <span className="text-slate-500 dark:text-slate-400">Configured Fees</span>
            <p className="text-base font-bold text-[#172033] dark:text-white">
              {configuredCount} / {courses.length}
            </p>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#171E35] border border-[#6D28D9]/15">
            <span className="text-slate-500 dark:text-slate-400">Open for Enrolment</span>
            <p className="text-base font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
              {openCount}
            </p>
          </div>
        </div>
      </div>

      {/* Grandfathering Rule Reminder */}
      <div className={`${SUBTLE_SURFACE_CLASS} p-3.5 sm:p-4 flex items-start gap-3`}>
        <Lock className="w-5 h-5 text-[#6D28D9] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 min-w-0">
          <strong className="text-[#172033] dark:text-white">
            Price Grandfathering Protection Active:
          </strong>{' '}
          Updating any programme fee here affects <strong>new enrolments only</strong>. Existing confirmed enrolments retain their original locked <code className="font-mono text-xs">PaymentAgreement</code> price and schedule unless explicitly amended with an audit reason in Payments &amp; Agreements.
        </div>
      </div>

      {/* Payment Gateway Configuration Card (Owner-only) */}
      {!hideGatewayConfig && (
      <div className={`${ELEVATED_CARD_CLASS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#F97316]" />
              <h3 className="text-base font-bold text-[#172033] dark:text-white">
                Payment Gateway Integration (Paystack &amp; Flutterwave)
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
              Paystack is recommended as primary gateway for Nigeria (NGN &amp; international cards, direct subscription plans, and HMAC-SHA512 webhook verification). Flutterwave is also available as a switchable provider. Secret keys are stored strictly server-side and never written to frontend code or browser storage.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                gatewayStatus?.paystack.configured || gatewayStatus?.flutterwave.configured
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {gatewayStatus?.paystack.configured || gatewayStatus?.flutterwave.configured
                ? `${gatewayStatus.activeProvider.toUpperCase()} · ${gatewayStatus.mode.toUpperCase()} READY`
                : 'Awaiting Gateway Credentials'}
            </span>
          </div>
        </div>

        {gatewayFeedback && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{gatewayFeedback}</span>
          </div>
        )}
        {gatewayError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{gatewayError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Active Provider
            </label>
            <select
              value={gatewayProvider}
              onChange={(e) => setGatewayProvider(e.target.value as PaymentGatewayProvider)}
              className={INPUT_CLASS}
            >
              <option value="paystack">Paystack (Recommended Primary)</option>
              <option value="flutterwave">Flutterwave (Secondary Option)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Gateway Mode
            </label>
            <select
              value={gatewayMode}
              onChange={(e) => setGatewayMode(e.target.value as 'test' | 'live')}
              className={INPUT_CLASS}
            >
              <option value="test">Test / Sandbox Mode</option>
              <option value="live">Live Production Mode</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Default Currency
            </label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value as PaymentCurrency)}
              className={INPUT_CLASS}
            >
              {SUPPORTED_PAYMENT_CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2.5 px-3.5 py-2.5 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#171E35] cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={liveEnabled}
                onChange={(e) => setLiveEnabled(e.target.checked)}
                className="rounded border-slate-300 text-[#6D28D9]"
              />
              <span>Enable Verified Checkouts</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-white/10 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#172033] dark:text-white">
                Paystack Credentials (Server-Side Only)
              </h4>
              <span className="text-[11px] font-mono text-slate-500">
                {gatewayStatus?.paystack.configured
                  ? `Active: ${gatewayStatus.paystack.maskedSecret}`
                  : 'Not configured'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={paystackSecretInput}
                onChange={(e) => setPaystackSecretInput(e.target.value)}
                placeholder="PAYSTACK_SECRET_KEY (sk_test_... / sk_live_...)"
                className={INPUT_CLASS}
              />
              <input
                type="password"
                value={paystackWebhookInput}
                onChange={(e) => setPaystackWebhookInput(e.target.value)}
                placeholder="PAYSTACK_WEBHOOK_SECRET (optional override)"
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 dark:bg-[#0B0F1C] px-3 py-2 rounded-lg min-w-0 overflow-hidden">
              <span className="min-w-0 truncate font-mono text-slate-600 dark:text-slate-300">
                Webhook: {gatewayStatus?.webhookEndpoints.paystack || '/api/payments/webhook/paystack'}
              </span>
              <button
                type="button"
                onClick={() => {
                  const val =
                    gatewayStatus?.webhookEndpoints.paystack ||
                    `${window.location.origin}/api/payments/webhook/paystack`;
                  void navigator.clipboard?.writeText(val);
                  setCopiedWebhook('paystack');
                  setTimeout(() => setCopiedWebhook(null), 2000);
                }}
                className="text-[#6D28D9] font-semibold inline-flex items-center gap-1 shrink-0 min-h-[36px] sm:min-h-0 px-2 py-1 rounded-md hover:bg-[#6D28D9]/10"
              >
                <Copy className="w-3 h-3" />
                {copiedWebhook === 'paystack' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-white/10 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#172033] dark:text-white">
                Flutterwave Credentials (Server-Side Only)
              </h4>
              <span className="text-[11px] font-mono text-slate-500">
                {gatewayStatus?.flutterwave.configured
                  ? `Active: ${gatewayStatus.flutterwave.maskedSecret}`
                  : 'Not configured'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={flutterwaveSecretInput}
                onChange={(e) => setFlutterwaveSecretInput(e.target.value)}
                placeholder="FLUTTERWAVE_SECRET_KEY (FLWSECK_TEST-...)"
                className={INPUT_CLASS}
              />
              <input
                type="password"
                value={flutterwaveHashInput}
                onChange={(e) => setFlutterwaveHashInput(e.target.value)}
                placeholder="FLUTTERWAVE_WEBHOOK_HASH (verif-hash)"
                className={INPUT_CLASS}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 dark:bg-[#0B0F1C] px-3 py-2 rounded-lg min-w-0 overflow-hidden">
              <span className="min-w-0 truncate font-mono text-slate-600 dark:text-slate-300">
                Webhook: {gatewayStatus?.webhookEndpoints.flutterwave || '/api/payments/webhook/flutterwave'}
              </span>
              <button
                type="button"
                onClick={() => {
                  const val =
                    gatewayStatus?.webhookEndpoints.flutterwave ||
                    `${window.location.origin}/api/payments/webhook/flutterwave`;
                  void navigator.clipboard?.writeText(val);
                  setCopiedWebhook('flutterwave');
                  setTimeout(() => setCopiedWebhook(null), 2000);
                }}
                className="text-[#6D28D9] font-semibold inline-flex items-center gap-1 shrink-0 min-h-[36px] sm:min-h-0 px-2 py-1 rounded-md hover:bg-[#6D28D9]/10"
              >
                <Copy className="w-3 h-3" />
                {copiedWebhook === 'flutterwave' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            For permanent deployment persistence across restarts, also set <code className="font-mono break-all">PAYSTACK_SECRET_KEY</code> / <code className="font-mono break-all">FLUTTERWAVE_SECRET_KEY</code> in your server environment variables.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <button
              type="button"
              disabled={gatewayLoading}
              onClick={() => void handleSaveGateway(false)}
              className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <Save className="w-4 h-4" />
              Save Gateway Settings
            </button>
            <button
              type="button"
              disabled={gatewayLoading}
              onClick={() => void handleSaveGateway(true)}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              <ShieldCheck className="w-4 h-4" />
              {gatewayLoading ? 'Testing...' : 'Save & Verify Credentials'}
            </button>
          </div>
        </div>
      </div>
      )}

      {pricingBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{pricingBanner}</span>
        </div>
      )}

      {/* Programme Pricing Catalogue Table */}
      <div className={`${CARD_CLASS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#6D28D9] shrink-0" />
            <h3 className="text-base font-bold text-[#172033] dark:text-white">
              Programme Fees &amp; Billing Rules ({filteredCourses.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2 w-full lg:w-auto">
            <div className="relative sm:col-span-3 lg:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search programme or code..."
                className={`${FILTER_INPUT_CLASS} pl-9 w-full`}
              />
            </div>
            <select
              value={divisionFilter}
              onChange={(e) =>
                setDivisionFilter(e.target.value as 'all' | 'technology' | 'academic')
              }
              className={FILTER_INPUT_CLASS}
            >
              <option value="all">All Divisions</option>
              <option value="technology">Technology &amp; Digital</option>
              <option value="academic">Academic Subjects</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'all'
                    | 'configured'
                    | 'unconfigured'
                    | 'open'
                    | 'closed'
                )
              }
              className={FILTER_INPUT_CLASS}
            >
              <option value="all">All Fee Statuses</option>
              <option value="configured">Fee Configured</option>
              <option value="unconfigured">Price to be announced</option>
              <option value="open">Open for Enrolment</option>
              <option value="closed">Enrolment Closed</option>
            </select>
          </div>
        </div>

        {/* Mobile card list (< md) */}
        <div className="md:hidden space-y-3">
          {filteredCourses.map((course) => {
            const p = pricingByCourseId.get(course.id);
            const cur = p?.currency || defaultCurrency || 'NGN';
            const hasOneTime = Boolean(p?.oneTimeEnabled && isFeeConfigured(p?.oneTimeAmount));
            const hasMonthly = Boolean(p?.monthlyEnabled && isFeeConfigured(p?.monthlyAmount));

            return (
              <div
                key={course.id}
                className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-[#F8F7FC]/70 dark:bg-[#101628] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172033] dark:text-white leading-snug">
                      {p?.courseTitle || course.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {course.code} · {course.category} ·{' '}
                      {p?.durationLabel || `${course.defaultDurationWeeks} Weeks`}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                      p && !p.isOpenForEnrolment
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        : p?.pricingStatus === 'configured'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200'
                    }`}
                  >
                    {p && !p.isOpenForEnrolment
                      ? 'Closed'
                      : p?.pricingStatus === 'configured'
                        ? 'Open'
                        : p
                          ? 'Open (TBA)'
                          : 'Open (Direct)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#171E35] border border-slate-200/70 dark:border-white/10 text-xs">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      One-Time Fee
                    </p>
                    {hasOneTime ? (
                      <p className="font-bold text-[#172033] dark:text-white mt-0.5">
                        {formatProgrammeFee(p?.oneTimeAmount, cur)}
                      </p>
                    ) : (
                      <p className="text-amber-700 dark:text-amber-300 font-medium mt-0.5">
                        {p && !p.oneTimeEnabled ? 'Disabled' : 'Price TBA'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Monthly Fee
                    </p>
                    {hasMonthly ? (
                      <div className="mt-0.5">
                        <p className="font-bold text-[#172033] dark:text-white">
                          {formatProgrammeFee(p?.monthlyAmount, cur)}/mo
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p?.monthlyMode === 'fixed_instalments' && p.instalmentCount
                            ? `${p.instalmentCount} instalments`
                            : 'Recurring'}
                        </p>
                      </div>
                    ) : (
                      <p className="text-amber-700 dark:text-amber-300 font-medium mt-0.5">
                        {p && !p.monthlyEnabled ? 'Disabled' : 'Price TBA'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="capitalize">
                    Plan: {p ? p.paymentArrangement.replace('_', ' ') : 'Not configured'}
                    {p?.registrationFee ? ` · Reg: ${formatProgrammeFee(p.registrationFee, cur)}` : ''}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openEditor(course)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE] hover:bg-[#6D28D9] hover:text-white transition-colors"
                >
                  <Edit3 className="w-4 h-4" />
                  Configure Pricing
                </button>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">Programme</th>
                <th className="py-2.5 px-3 font-semibold">Arrangement</th>
                <th className="py-2.5 px-3 font-semibold">One-Time Fee</th>
                <th className="py-2.5 px-3 font-semibold">Monthly Fee</th>
                <th className="py-2.5 px-3 font-semibold">Enrolment</th>
                <th className="py-2.5 pl-3 text-right font-semibold">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {filteredCourses.map((course) => {
                const p = pricingByCourseId.get(course.id);
                const cur = p?.currency || defaultCurrency || 'NGN';
                const hasOneTime = Boolean(p?.oneTimeEnabled && isFeeConfigured(p?.oneTimeAmount));
                const hasMonthly = Boolean(p?.monthlyEnabled && isFeeConfigured(p?.monthlyAmount));

                return (
                  <tr key={course.id} className="hover:bg-[#F8F7FC] dark:hover:bg-white/5">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#172033] dark:text-white">
                        {p?.courseTitle || course.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {course.code} · {course.category} ·{' '}
                        {p?.durationLabel || `${course.defaultDurationWeeks} Weeks`}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300 capitalize">
                        {p ? p.paymentArrangement.replace('_', ' ') : 'Not configured'}
                      </span>
                      {p?.registrationFee ? (
                        <p className="text-[11px] text-slate-500">
                          Reg: {formatProgrammeFee(p.registrationFee, cur)}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 font-medium">
                      {hasOneTime ? (
                        <span className="text-[#172033] dark:text-white">
                          {formatProgrammeFee(p?.oneTimeAmount, cur)}
                        </span>
                      ) : (
                        <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                          {p && !p.oneTimeEnabled ? 'Disabled' : 'Price to be announced'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-medium">
                      {hasMonthly ? (
                        <div>
                          <span className="text-[#172033] dark:text-white">
                            {formatProgrammeFee(p?.monthlyAmount, cur)}/mo
                          </span>
                          <p className="text-[11px] text-slate-500">
                            {p?.monthlyMode === 'fixed_instalments' && p.instalmentCount
                              ? `${p.instalmentCount} instalments`
                              : 'Recurring subscription'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                          {p && !p.monthlyEnabled ? 'Disabled' : 'Price to be announced'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          p && !p.isOpenForEnrolment
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : p?.pricingStatus === 'configured'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200'
                        }`}
                      >
                        {p && !p.isOpenForEnrolment
                          ? 'Closed'
                          : p?.pricingStatus === 'configured'
                            ? 'Open'
                            : p
                              ? 'Open (TBA)'
                              : 'Open (Direct)'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditor(course)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE] hover:bg-[#6D28D9] hover:text-white transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Configure Pricing
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pricing History Log */}
      <div className={`${CARD_CLASS} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#6D28D9] shrink-0" />
          <h3 className="text-base font-bold text-[#172033] dark:text-white">
            Immutable Pricing History ({pricingHistory.length})
          </h3>
        </div>
        {pricingHistory.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No pricing changes recorded yet. Every fee update automatically logs an immutable history snapshot here.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {pricingHistory.slice(0, 30).map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F8F7FC] dark:bg-[#171E35] text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#172033] dark:text-white">
                    {item.courseTitle} ({item.currency})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    {item.changeSummary}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Reason: {item.reason}
                  </p>
                </div>
                <div className="text-left sm:text-right text-[11px] text-slate-500 shrink-0">
                  <p className="break-all">{item.changedByEmail}</p>
                  <p>
                    {item.createdAt?.toDate
                      ? item.createdAt.toDate().toLocaleString()
                      : 'Just now'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pricing Editor Modal */}
      {editingCourse && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSavePricing}
            className={`${MODAL_PANEL_CLASS} max-w-2xl`}
          >
            <div className="bg-[#172033] text-white px-4 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold">
                  Configure Pricing &amp; Payment Rules
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {editingCourse.code} · Leave amounts blank if fee is still &ldquo;Price to be announced&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCourse(null)}
                className={`${ICON_BTN_MOBILE_CLASS} bg-white/10 hover:bg-white/20 text-white shrink-0`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-sm">
              {pricingError && (
                <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pricingError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Programme Name</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Currency</label>
                  <select
                    value={editCurrency}
                    onChange={(e) => setEditCurrency(e.target.value as PaymentCurrency)}
                    className={INPUT_CLASS}
                  >
                    {SUPPORTED_PAYMENT_CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    One-Time Fee ({editCurrency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editOneTimeStr}
                    onChange={(e) => setEditOneTimeStr(e.target.value)}
                    placeholder="Blank = Price to be announced"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Monthly Fee ({editCurrency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editMonthlyStr}
                    onChange={(e) => setEditMonthlyStr(e.target.value)}
                    placeholder="Blank = Price to be announced"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Optional Registration Fee
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editRegFeeStr}
                    onChange={(e) => setEditRegFeeStr(e.target.value)}
                    placeholder="0 / Optional"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Payment Arrangement
                  </label>
                  <select
                    value={editArrangement}
                    onChange={(e) =>
                      setEditArrangement(e.target.value as PaymentArrangementType)
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="both">Both One-Time &amp; Monthly</option>
                    <option value="one_time">One-Time Only</option>
                    <option value="monthly_recurring">Monthly Recurring Subscription</option>
                    <option value="fixed_instalments">Fixed Monthly Instalments</option>
                  </select>
                </div>
                {(editArrangement === 'both' ||
                  editArrangement === 'fixed_instalments' ||
                  editArrangement === 'monthly_recurring') && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Monthly Type</label>
                    <select
                      value={
                        editArrangement === 'fixed_instalments'
                          ? 'fixed_instalments'
                          : editArrangement === 'monthly_recurring'
                            ? 'monthly_recurring'
                            : editMonthlyMode
                      }
                      disabled={editArrangement !== 'both'}
                      onChange={(e) =>
                        setEditMonthlyMode(e.target.value as MonthlyPaymentMode)
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="fixed_instalments">Fixed Instalments</option>
                      <option value="monthly_recurring">Ongoing Monthly Subscription</option>
                    </select>
                  </div>
                )}
                {(editArrangement === 'fixed_instalments' ||
                  (editArrangement === 'both' && editMonthlyMode === 'fixed_instalments')) && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Number of Instalments
                    </label>
                    <input
                      type="number"
                      min="2"
                      max="60"
                      value={editInstalmentCountStr}
                      onChange={(e) => setEditInstalmentCountStr(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Programme Duration
                  </label>
                  <input
                    type="text"
                    value={editDurationLabel}
                    onChange={(e) => setEditDurationLabel(e.target.value)}
                    placeholder="e.g. 12 Weeks · 1 Term"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Billing Start Rule
                  </label>
                  <select
                    value={editBillingRule}
                    onChange={(e) =>
                      setEditBillingRule(e.target.value as BillingStartRule)
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="immediate">Immediate (cycle from checkout)</option>
                    <option value="first_of_next_month">1st of Next Month</option>
                    <option value="custom_days">Custom Cycle Interval</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Cycle Interval (Days)
                  </label>
                  <input
                    type="number"
                    min="7"
                    max="365"
                    value={editCycleDaysStr}
                    onChange={(e) => setEditCycleDaysStr(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Billing Schedule / Due Date Notes
                </label>
                <input
                  type="text"
                  value={editScheduleNotes}
                  onChange={(e) => setEditScheduleNotes(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editOpenForEnrolment}
                    onChange={(e) => setEditOpenForEnrolment(e.target.checked)}
                  />
                  <span>Open for Enrolment</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editOneTimeEnabled}
                    onChange={(e) => setEditOneTimeEnabled(e.target.checked)}
                  />
                  <span>Enable One-Time Option</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editMonthlyEnabled}
                    onChange={(e) => setEditMonthlyEnabled(e.target.checked)}
                  />
                  <span>Enable Monthly Option</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Pricing Update Note (recorded in Pricing History)
                </label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Optional reason e.g. Q2 tuition schedule update"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingCourse(null)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPricing}
                  className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
                >
                  <Save className="w-4 h-4" />
                  {savingPricing ? 'Saving...' : 'Save Programme Pricing'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
