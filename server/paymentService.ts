import crypto from 'crypto';
import {
  getFirebaseConfigForServer,
  HttpAuthError,
  type VerifiedUserContext,
} from './firebaseAuth.ts';

export type PaymentGatewayProvider = 'paystack' | 'flutterwave';
export type PaymentCurrency = 'NGN' | 'USD' | 'GBP' | 'GHS' | 'KES' | 'EUR';
export type SelectedCheckoutPlanType =
  | 'one_time'
  | 'monthly_recurring'
  | 'fixed_instalments';
export type PaymentTransactionKind =
  | 'one_time'
  | 'initial_monthly'
  | 'monthly_instalment'
  | 'recurring_renewal'
  | 'retry';
export type PaymentTransactionStatus =
  | 'initialized'
  | 'pending'
  | 'abandoned'
  | 'failed'
  | 'cancelled'
  | 'succeeded'
  | 'refunded'
  | 'partially_refunded';

interface RuntimeSecretVault {
  paystackSecretKey?: string;
  paystackPublicKey?: string;
  paystackWebhookSecret?: string;
  flutterwaveSecretKey?: string;
  flutterwavePublicKey?: string;
  flutterwaveWebhookHash?: string;
  activeProvider?: PaymentGatewayProvider;
  mode?: 'test' | 'live';
  livePaymentsEnabled?: boolean;
  lastVerifiedAtIso?: string;
  lastVerifySummary?: string;
}

const RUNTIME_SEAL_KEY = crypto
  .createHash('sha256')
  .update(
    process.env.PAYMENT_ATTESTATION_SECRET ||
      process.env.GEMINI_API_KEY ||
      `${process.pid}-${Date.now()}-zetahub-acad`
  )
  .digest();

let sealedVaultPayload: { iv: string; tag: string; data: string } | null = null;

function readVault(): RuntimeSecretVault {
  if (!sealedVaultPayload) return {};
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      RUNTIME_SEAL_KEY,
      Buffer.from(sealedVaultPayload.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(sealedVaultPayload.tag, 'base64'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(sealedVaultPayload.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(dec) as RuntimeSecretVault;
  } catch {
    return {};
  }
}

function writeVault(next: RuntimeSecretVault): void {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', RUNTIME_SEAL_KEY, iv);
  const enc = Buffer.concat([
    cipher.update(JSON.stringify(next), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  sealedVaultPayload = {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  };
}

function maskKey(val: string | undefined): string {
  const clean = (val || '').trim();
  if (!clean) return '';
  if (clean.length <= 10) return '••••••';
  return `${clean.slice(0, 8)}••••${clean.slice(-4)}`;
}

function getEffectiveSecrets(): {
  activeProvider: PaymentGatewayProvider;
  mode: 'test' | 'live';
  livePaymentsEnabled: boolean;
  paystackSecretKey: string;
  paystackPublicKey: string;
  paystackWebhookSecret: string;
  flutterwaveSecretKey: string;
  flutterwavePublicKey: string;
  flutterwaveWebhookHash: string;
  lastVerifiedAtIso: string;
  lastVerifySummary: string;
} {
  const vault = readVault();
  const paystackSecretKey = (
    vault.paystackSecretKey ||
    process.env.PAYSTACK_SECRET_KEY ||
    ''
  ).trim();
  const paystackPublicKey = (
    vault.paystackPublicKey ||
    process.env.PAYSTACK_PUBLIC_KEY ||
    ''
  ).trim();
  const paystackWebhookSecret = (
    vault.paystackWebhookSecret ||
    process.env.PAYSTACK_WEBHOOK_SECRET ||
    paystackSecretKey
  ).trim();

  const flutterwaveSecretKey = (
    vault.flutterwaveSecretKey ||
    process.env.FLUTTERWAVE_SECRET_KEY ||
    ''
  ).trim();
  const flutterwavePublicKey = (
    vault.flutterwavePublicKey ||
    process.env.FLUTTERWAVE_PUBLIC_KEY ||
    ''
  ).trim();
  const flutterwaveWebhookHash = (
    vault.flutterwaveWebhookHash ||
    process.env.FLUTTERWAVE_WEBHOOK_HASH ||
    ''
  ).trim();

  const envDefault =
    process.env.PAYMENT_DEFAULT_PROVIDER?.trim().toLowerCase() === 'flutterwave'
      ? 'flutterwave'
      : 'paystack';
  const activeProvider: PaymentGatewayProvider = vault.activeProvider || envDefault;

  const activeSecret =
    activeProvider === 'paystack' ? paystackSecretKey : flutterwaveSecretKey;
  const inferredLive =
    activeProvider === 'paystack'
      ? activeSecret.startsWith('sk_live_')
      : activeSecret.startsWith('FLWSECK-') && !activeSecret.includes('TEST');

  const mode: 'test' | 'live' =
    vault.mode || (inferredLive ? 'live' : 'test');

  const activeConfigured = Boolean(activeSecret);
  const livePaymentsEnabled =
    mode === 'live'
      ? Boolean(vault.livePaymentsEnabled && activeConfigured && inferredLive)
      : activeConfigured;

  return {
    activeProvider,
    mode,
    livePaymentsEnabled,
    paystackSecretKey,
    paystackPublicKey,
    paystackWebhookSecret,
    flutterwaveSecretKey,
    flutterwavePublicKey,
    flutterwaveWebhookHash,
    lastVerifiedAtIso: vault.lastVerifiedAtIso || '',
    lastVerifySummary: vault.lastVerifySummary || '',
  };
}

export interface SafeGatewayStatus {
  activeProvider: PaymentGatewayProvider;
  mode: 'test' | 'live';
  livePaymentsEnabled: boolean;
  paystack: {
    configured: boolean;
    maskedSecret: string;
    publicKeyConfigured: boolean;
    webhookSecretConfigured: boolean;
    detectedMode: 'test' | 'live' | 'unconfigured';
  };
  flutterwave: {
    configured: boolean;
    maskedSecret: string;
    publicKeyConfigured: boolean;
    webhookHashConfigured: boolean;
    detectedMode: 'test' | 'live' | 'unconfigured';
  };
  webhookEndpoints: {
    paystack: string;
    flutterwave: string;
  };
  lastVerifiedAtIso: string;
  lastVerifySummary: string;
}

export function getSafeGatewayStatus(originBase?: string): SafeGatewayStatus {
  const s = getEffectiveSecrets();
  const base = (originBase || process.env.APP_URL || '').replace(/\/+$/, '');
  return {
    activeProvider: s.activeProvider,
    mode: s.mode,
    livePaymentsEnabled: s.livePaymentsEnabled,
    paystack: {
      configured: Boolean(s.paystackSecretKey),
      maskedSecret: maskKey(s.paystackSecretKey),
      publicKeyConfigured: Boolean(s.paystackPublicKey),
      webhookSecretConfigured: Boolean(s.paystackWebhookSecret),
      detectedMode: !s.paystackSecretKey
        ? 'unconfigured'
        : s.paystackSecretKey.startsWith('sk_live_')
          ? 'live'
          : 'test',
    },
    flutterwave: {
      configured: Boolean(s.flutterwaveSecretKey),
      maskedSecret: maskKey(s.flutterwaveSecretKey),
      publicKeyConfigured: Boolean(s.flutterwavePublicKey),
      webhookHashConfigured: Boolean(s.flutterwaveWebhookHash),
      detectedMode: !s.flutterwaveSecretKey
        ? 'unconfigured'
        : s.flutterwaveSecretKey.startsWith('FLWSECK-') &&
            !s.flutterwaveSecretKey.includes('TEST')
          ? 'live'
          : 'test',
    },
    webhookEndpoints: {
      paystack: `${base}/api/payments/webhook/paystack`,
      flutterwave: `${base}/api/payments/webhook/flutterwave`,
    },
    lastVerifiedAtIso: s.lastVerifiedAtIso,
    lastVerifySummary: s.lastVerifySummary,
  };
}

export async function updateAndTestGatewaySettings(params: {
  activeProvider?: PaymentGatewayProvider;
  mode?: 'test' | 'live';
  livePaymentsEnabled?: boolean;
  paystackSecretKey?: string;
  paystackPublicKey?: string;
  paystackWebhookSecret?: string;
  flutterwaveSecretKey?: string;
  flutterwavePublicKey?: string;
  flutterwaveWebhookHash?: string;
  testProviderConnection?: boolean;
  originBase?: string;
}): Promise<{ status: SafeGatewayStatus; connectionCheckMessage?: string }> {
  const current = readVault();
  const next: RuntimeSecretVault = { ...current };

  if (params.activeProvider === 'paystack' || params.activeProvider === 'flutterwave') {
    next.activeProvider = params.activeProvider;
  }
  if (params.mode === 'test' || params.mode === 'live') {
    next.mode = params.mode;
  }
  if (typeof params.livePaymentsEnabled === 'boolean') {
    next.livePaymentsEnabled = params.livePaymentsEnabled;
  }
  if (typeof params.paystackSecretKey === 'string' && params.paystackSecretKey.trim()) {
    next.paystackSecretKey = params.paystackSecretKey.trim();
  }
  if (typeof params.paystackPublicKey === 'string' && params.paystackPublicKey.trim()) {
    next.paystackPublicKey = params.paystackPublicKey.trim();
  }
  if (typeof params.paystackWebhookSecret === 'string' && params.paystackWebhookSecret.trim()) {
    next.paystackWebhookSecret = params.paystackWebhookSecret.trim();
  }
  if (typeof params.flutterwaveSecretKey === 'string' && params.flutterwaveSecretKey.trim()) {
    next.flutterwaveSecretKey = params.flutterwaveSecretKey.trim();
  }
  if (typeof params.flutterwavePublicKey === 'string' && params.flutterwavePublicKey.trim()) {
    next.flutterwavePublicKey = params.flutterwavePublicKey.trim();
  }
  if (typeof params.flutterwaveWebhookHash === 'string' && params.flutterwaveWebhookHash.trim()) {
    next.flutterwaveWebhookHash = params.flutterwaveWebhookHash.trim();
  }

  writeVault(next);

  let connectionCheckMessage: string | undefined;
  if (params.testProviderConnection) {
    const eff = getEffectiveSecrets();
    if (eff.activeProvider === 'paystack') {
      if (!eff.paystackSecretKey) {
        throw new HttpAuthError(
          400,
          'Paystack secret key is not configured yet. Set PAYSTACK_SECRET_KEY in environment or enter a test/live secret key.'
        );
      }
      const resp = await fetch('https://api.paystack.co/bank?currency=NGN&perPage=1', {
        headers: {
          Authorization: `Bearer ${eff.paystackSecretKey}`,
        },
      });
      const json = (await resp.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
      };
      if (!resp.ok || json.status !== true) {
        const detail = json.message || `HTTP ${resp.status}`;
        next.lastVerifySummary = `Paystack verification failed: ${detail}`;
        writeVault(next);
        throw new HttpAuthError(400, `Paystack credential check failed: ${detail}`);
      }
      const modeTag = eff.paystackSecretKey.startsWith('sk_live_') ? 'LIVE' : 'TEST';
      next.lastVerifiedAtIso = new Date().toISOString();
      next.lastVerifySummary = `Paystack ${modeTag} credentials verified successfully.`;
      writeVault(next);
      connectionCheckMessage = next.lastVerifySummary;
    } else {
      if (!eff.flutterwaveSecretKey) {
        throw new HttpAuthError(
          400,
          'Flutterwave secret key is not configured yet. Set FLUTTERWAVE_SECRET_KEY in environment or enter a test/live secret key.'
        );
      }
      const resp = await fetch('https://api.flutterwave.com/v3/balances', {
        headers: {
          Authorization: `Bearer ${eff.flutterwaveSecretKey}`,
        },
      });
      const json = (await resp.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
      };
      if (!resp.ok || json.status !== 'success') {
        const detail = json.message || `HTTP ${resp.status}`;
        next.lastVerifySummary = `Flutterwave verification failed: ${detail}`;
        writeVault(next);
        throw new HttpAuthError(400, `Flutterwave credential check failed: ${detail}`);
      }
      const modeTag =
        eff.flutterwaveSecretKey.startsWith('FLWSECK-') &&
        !eff.flutterwaveSecretKey.includes('TEST')
          ? 'LIVE'
          : 'TEST';
      next.lastVerifiedAtIso = new Date().toISOString();
      next.lastVerifySummary = `Flutterwave ${modeTag} credentials verified successfully.`;
      writeVault(next);
      connectionCheckMessage = next.lastVerifySummary;
    }
  }

  return {
    status: getSafeGatewayStatus(params.originBase),
    connectionCheckMessage,
  };
}

// --- Firestore REST Readers (using caller's verified Firebase Bearer ID token, zero IAM needed) ---

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((v) => decodeFirestoreValue(v));
  }
  if (val.mapValue) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

async function fetchFirestoreDocument(
  collectionName: string,
  docId: string,
  rawToken: string
): Promise<Record<string, unknown> | null> {
  if (!/^[a-zA-Z0-9_\-]+$/.test(docId) || docId.length > 128) {
    throw new HttpAuthError(400, `Invalid document identifier for ${collectionName}.`);
  }
  const { projectId, firestoreDatabaseId } = getFirebaseConfigForServer();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(
    firestoreDatabaseId
  )}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;

  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${rawToken}`,
    },
  });

  if (resp.status === 404) return null;
  if (resp.status === 403) {
    throw new HttpAuthError(
      403,
      `Access denied reading ${collectionName}/${docId}.`
    );
  }
  if (!resp.ok) {
    throw new HttpAuthError(
      503,
      `Unable to fetch ${collectionName} record from Firestore.`
    );
  }

  const json = (await resp.json()) as { fields?: Record<string, FirestoreValue> };
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields || {})) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
}

// --- Verified Webhook & Deduplication Store ---

export interface RecordedWebhookEvent {
  provider: PaymentGatewayProvider;
  eventType: string;
  reference: string;
  providerTransactionId: string;
  canonicalStatus: PaymentTransactionStatus;
  amount: number | null;
  currency: string;
  paidAtIso: string;
  subscriptionCode: string;
  customerCode: string;
  rawDetail: string;
  receivedAtIso: string;
}

const verifiedWebhookEvents = new Map<string, RecordedWebhookEvent>();
const webhookEventIdempotencyKeys = new Set<string>();

function mapGatewayStatus(raw: string | undefined): PaymentTransactionStatus {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'success' || s === 'successful' || s === 'completed' || s === 'charge.success') {
    return 'succeeded';
  }
  if (s === 'abandoned') return 'abandoned';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  if (s === 'failed' || s === 'charge.failed' || s === 'invoice.payment_failed') {
    return 'failed';
  }
  if (s === 'refunded' || s === 'refund.processed') return 'refunded';
  return 'pending';
}

export function verifyAndProcessGatewayWebhook(params: {
  provider: string;
  rawBody: Buffer;
  headers: Record<string, string | string[] | undefined>;
}): { ok: boolean; status: number; message: string; duplicate?: boolean; event?: RecordedWebhookEvent } {
  const provider = params.provider.toLowerCase();
  if (provider !== 'paystack' && provider !== 'flutterwave') {
    return { ok: false, status: 400, message: 'Unsupported payment webhook provider.' };
  }

  const eff = getEffectiveSecrets();

  if (provider === 'paystack') {
    const secret = eff.paystackWebhookSecret;
    if (!secret) {
      return {
        ok: false,
        status: 503,
        message: 'Paystack webhook secret is not configured on the server.',
      };
    }
    const sigRaw = params.headers['x-paystack-signature'];
    const signature = Array.isArray(sigRaw) ? sigRaw[0] : sigRaw || '';
    if (!signature) {
      return { ok: false, status: 401, message: 'Missing x-paystack-signature header.' };
    }
    const expectedHmac = crypto
      .createHmac('sha512', secret)
      .update(params.rawBody)
      .digest('hex');
    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expectedHmac, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, status: 401, message: 'Invalid Paystack webhook signature.' };
    }
  } else {
    const hashSecret = eff.flutterwaveWebhookHash;
    if (!hashSecret) {
      return {
        ok: false,
        status: 503,
        message: 'Flutterwave webhook verification hash is not configured on the server.',
      };
    }
    const sigRaw = params.headers['verif-hash'];
    const signature = Array.isArray(sigRaw) ? sigRaw[0] : sigRaw || '';
    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(hashSecret, 'utf8');
    if (!signature || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, status: 401, message: 'Invalid Flutterwave verif-hash header.' };
    }
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(params.rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    return { ok: false, status: 400, message: 'Malformed JSON webhook body.' };
  }

  const eventType = String(parsed.event || 'unknown');
  const data = (parsed.data && typeof parsed.data === 'object'
    ? parsed.data
    : {}) as Record<string, unknown>;

  const reference = String(
    data.reference || data.tx_ref || ''
  ).trim();
  const providerTxId = String(data.id || '');
  const dedupKey = `${provider}:${eventType}:${reference || providerTxId}`;

  if (reference && webhookEventIdempotencyKeys.has(dedupKey)) {
    return {
      ok: true,
      status: 200,
      duplicate: true,
      message: 'Duplicate webhook delivery safely ignored (idempotent).',
      event: verifiedWebhookEvents.get(reference),
    };
  }

  const rawAmount = Number(data.amount);
  const normalizedAmount = Number.isFinite(rawAmount)
    ? provider === 'paystack'
      ? Math.round((rawAmount / 100) * 100) / 100
      : rawAmount
    : null;

  const customerObj =
    data.customer && typeof data.customer === 'object'
      ? (data.customer as Record<string, unknown>)
      : {};
  const planObj =
    data.plan && typeof data.plan === 'object'
      ? (data.plan as Record<string, unknown>)
      : {};
  const subObj =
    data.subscription && typeof data.subscription === 'object'
      ? (data.subscription as Record<string, unknown>)
      : {};

  const event: RecordedWebhookEvent = {
    provider: provider as PaymentGatewayProvider,
    eventType,
    reference,
    providerTransactionId: providerTxId,
    canonicalStatus: mapGatewayStatus(
      String(data.status || eventType)
    ),
    amount: normalizedAmount,
    currency: String(data.currency || '').toUpperCase(),
    paidAtIso: String(data.paid_at || data.created_at || new Date().toISOString()),
    subscriptionCode: String(subObj.subscription_code || data.subscription_code || ''),
    customerCode: String(customerObj.customer_code || ''),
    rawDetail: String(data.gateway_response || data.processor_response || eventType).slice(0, 400),
    receivedAtIso: new Date().toISOString(),
  };

  if (planObj.plan_code && !event.subscriptionCode) {
    event.subscriptionCode = String(planObj.plan_code);
  }

  if (reference) {
    if (verifiedWebhookEvents.size >= 1000) {
      const oldest = verifiedWebhookEvents.keys().next().value;
      if (oldest) verifiedWebhookEvents.delete(oldest);
    }
    verifiedWebhookEvents.set(reference, event);
    if (webhookEventIdempotencyKeys.size >= 2000) {
      webhookEventIdempotencyKeys.clear();
    }
    webhookEventIdempotencyKeys.add(dedupKey);
  }

  return {
    ok: true,
    status: 200,
    duplicate: false,
    message: 'Webhook verified and recorded.',
    event,
  };
}

export function getRecordedWebhookEvent(reference: string): RecordedWebhookEvent | null {
  return verifiedWebhookEvents.get(reference) || null;
}

// --- Server-Side Amount Calculation & Checkout Initialization ---

function signVerificationAttestation(payload: {
  reference: string;
  parentUid: string;
  studentId: string;
  courseId: string;
  currency: string;
  amount: number;
  serverVerifiedAtIso: string;
}): string {
  const canonical = [
    payload.reference,
    payload.parentUid,
    payload.studentId,
    payload.courseId,
    payload.currency,
    payload.amount.toFixed(2),
    payload.serverVerifiedAtIso,
  ].join('|');
  return crypto
    .createHmac('sha256', RUNTIME_SEAL_KEY)
    .update(canonical)
    .digest('hex');
}

function generateReceiptNumber(reference: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const tail = reference.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  return `ZHA-RCP-${datePart}-${tail}`;
}

function computeServerExpectedInitialCharge(params: {
  pricing: Record<string, unknown>;
  selectedPlanType: SelectedCheckoutPlanType;
}): {
  amountDueNow: number;
  registrationFeeComponent: number;
  currency: PaymentCurrency;
  agreedOneTimeAmount: number | null;
  agreedMonthlyAmount: number | null;
  agreedRegistrationFee: number | null;
  agreedTotalAmount: number | null;
  totalInstalments: number | null;
} {
  const { pricing, selectedPlanType } = params;
  if (pricing.isOpenForEnrolment !== true) {
    throw new HttpAuthError(
      400,
      'This programme is not currently open for online enrolment.'
    );
  }
  if (pricing.pricingStatus !== 'configured') {
    throw new HttpAuthError(
      400,
      'Fee pricing for this programme is still "Price to be announced". Online checkout is disabled until the administrator configures a valid fee.'
    );
  }

  const currency = (String(pricing.currency || 'NGN').toUpperCase()) as PaymentCurrency;
  const regFeeRaw =
    typeof pricing.registrationFee === 'number' && pricing.registrationFee > 0
      ? pricing.registrationFee
      : 0;
  const arrangement = String(pricing.paymentArrangement || '');

  if (selectedPlanType === 'one_time') {
    if (arrangement !== 'one_time' && arrangement !== 'both') {
      throw new HttpAuthError(400, 'One-time payment is not enabled for this programme.');
    }
    if (pricing.oneTimeEnabled !== true) {
      throw new HttpAuthError(400, 'One-time payment option is currently disabled.');
    }
    const baseFee = Number(pricing.oneTimeAmount);
    if (!Number.isFinite(baseFee) || baseFee <= 0) {
      throw new HttpAuthError(
        400,
        'One-time fee is still "Price to be announced" and cannot be checked out yet.'
      );
    }
    const amountDueNow = Math.round((baseFee + regFeeRaw) * 100) / 100;
    return {
      amountDueNow,
      registrationFeeComponent: regFeeRaw,
      currency,
      agreedOneTimeAmount: baseFee,
      agreedMonthlyAmount: null,
      agreedRegistrationFee: regFeeRaw > 0 ? regFeeRaw : null,
      agreedTotalAmount: amountDueNow,
      totalInstalments: 1,
    };
  }

  // Monthly arrangement: monthly_recurring or fixed_instalments
  if (
    arrangement !== 'monthly_recurring' &&
    arrangement !== 'fixed_instalments' &&
    arrangement !== 'both'
  ) {
    throw new HttpAuthError(400, 'Monthly payment is not enabled for this programme.');
  }
  if (pricing.monthlyEnabled !== true) {
    throw new HttpAuthError(400, 'Monthly payment option is currently disabled.');
  }
  const monthlyFee = Number(pricing.monthlyAmount);
  if (!Number.isFinite(monthlyFee) || monthlyFee <= 0) {
    throw new HttpAuthError(
      400,
      'Monthly fee is still "Price to be announced" and cannot be checked out yet.'
    );
  }

  if (selectedPlanType === 'fixed_instalments') {
    const count = Number(pricing.instalmentCount);
    if (!Number.isFinite(count) || count < 2) {
      throw new HttpAuthError(
        400,
        'Fixed monthly instalments require a valid instalment count configured by the administrator.'
      );
    }
    const amountDueNow = Math.round((monthlyFee + regFeeRaw) * 100) / 100;
    const total = Math.round((monthlyFee * count + regFeeRaw) * 100) / 100;
    return {
      amountDueNow,
      registrationFeeComponent: regFeeRaw,
      currency,
      agreedOneTimeAmount: null,
      agreedMonthlyAmount: monthlyFee,
      agreedRegistrationFee: regFeeRaw > 0 ? regFeeRaw : null,
      agreedTotalAmount: total,
      totalInstalments: count,
    };
  }

  // monthly_recurring
  const amountDueNow = Math.round((monthlyFee + regFeeRaw) * 100) / 100;
  return {
    amountDueNow,
    registrationFeeComponent: regFeeRaw,
    currency,
    agreedOneTimeAmount: null,
    agreedMonthlyAmount: monthlyFee,
    agreedRegistrationFee: regFeeRaw > 0 ? regFeeRaw : null,
    agreedTotalAmount: null,
    totalInstalments: null,
  };
}

export async function initializeCheckoutSession(params: {
  caller: VerifiedUserContext;
  studentId: string;
  courseId: string;
  selectedPlanType: SelectedCheckoutPlanType;
  kind: PaymentTransactionKind;
  agreementId?: string;
  callbackUrl: string;
}): Promise<{
  reference: string;
  provider: PaymentGatewayProvider;
  authorizationUrl: string;
  accessCode?: string;
  currency: PaymentCurrency;
  amount: number;
  registrationFeeComponent: number;
  instalmentNumber: number;
  agreedTermsSnapshot: {
    agreedOneTimeAmount: number | null;
    agreedMonthlyAmount: number | null;
    agreedRegistrationFee: number | null;
    agreedTotalAmount: number | null;
    totalInstalments: number | null;
  };
  gatewayPlanCode: string;
  mode: 'test' | 'live';
}> {
  const { caller, studentId, courseId, selectedPlanType, kind, agreementId, callbackUrl } =
    params;

  if (!caller.email) {
    throw new HttpAuthError(400, 'A verified parent email address is required for checkout.');
  }

  // Verify child ownership from Firestore REST API using caller Bearer token
  const studentDoc = await fetchFirestoreDocument('students', studentId, caller.rawToken);
  if (!studentDoc) {
    throw new HttpAuthError(404, 'Selected child profile was not found.');
  }
  const learnerUids = Array.isArray(studentDoc.learnerAccessUids)
    ? studentDoc.learnerAccessUids
    : [];
  if (caller.role !== 'owner' && !learnerUids.includes(caller.uid)) {
    throw new HttpAuthError(
      403,
      'You can only enrol and pay for children linked to your own parent account.'
    );
  }

  let amount = 0;
  let registrationFeeComponent = 0;
  let currency: PaymentCurrency = 'NGN';
  let instalmentNumber = 1;
  let agreedTermsSnapshot = {
    agreedOneTimeAmount: null as number | null,
    agreedMonthlyAmount: null as number | null,
    agreedRegistrationFee: null as number | null,
    agreedTotalAmount: null as number | null,
    totalInstalments: null as number | null,
  };

  if (kind === 'one_time' || kind === 'initial_monthly') {
    const pricingDoc = await fetchFirestoreDocument(
      'programmePricing',
      courseId,
      caller.rawToken
    );
    if (!pricingDoc) {
      throw new HttpAuthError(
        400,
        'Fee pricing for this programme has not been announced yet.'
      );
    }
    const calc = computeServerExpectedInitialCharge({
      pricing: pricingDoc,
      selectedPlanType,
    });
    amount = calc.amountDueNow;
    registrationFeeComponent = calc.registrationFeeComponent;
    currency = calc.currency;
    agreedTermsSnapshot = {
      agreedOneTimeAmount: calc.agreedOneTimeAmount,
      agreedMonthlyAmount: calc.agreedMonthlyAmount,
      agreedRegistrationFee: calc.agreedRegistrationFee,
      agreedTotalAmount: calc.agreedTotalAmount,
      totalInstalments: calc.totalInstalments,
    };
  } else {
    // Subsequent monthly instalment, recurring renewal, or retry uses GRANDFATHERED PaymentAgreement terms
    if (!agreementId) {
      throw new HttpAuthError(400, 'Payment agreement identifier is required for instalment/retry payment.');
    }
    const agrDoc = await fetchFirestoreDocument(
      'paymentAgreements',
      agreementId,
      caller.rawToken
    );
    if (!agrDoc) {
      throw new HttpAuthError(404, 'Payment agreement not found.');
    }
    if (caller.role !== 'owner' && agrDoc.parentUid !== caller.uid) {
      throw new HttpAuthError(403, 'You are not authorized to pay on this agreement.');
    }
    const agreedMonthly = Number(agrDoc.agreedMonthlyAmount);
    if (!Number.isFinite(agreedMonthly) || agreedMonthly <= 0) {
      throw new HttpAuthError(400, 'Agreement has no valid monthly fee.');
    }
    amount = agreedMonthly;
    currency = String(agrDoc.currency || 'NGN').toUpperCase() as PaymentCurrency;
    const paidCount = Number(agrDoc.paidInstalmentsCount || 0);
    instalmentNumber = kind === 'retry' ? Math.max(1, paidCount) : paidCount + 1;
    agreedTermsSnapshot = {
      agreedOneTimeAmount:
        typeof agrDoc.agreedOneTimeAmount === 'number' ? agrDoc.agreedOneTimeAmount : null,
      agreedMonthlyAmount: agreedMonthly,
      agreedRegistrationFee:
        typeof agrDoc.agreedRegistrationFee === 'number' ? agrDoc.agreedRegistrationFee : null,
      agreedTotalAmount:
        typeof agrDoc.agreedTotalAmount === 'number' ? agrDoc.agreedTotalAmount : null,
      totalInstalments:
        typeof agrDoc.totalInstalments === 'number' ? agrDoc.totalInstalments : null,
    };
  }

  const eff = getEffectiveSecrets();
  const provider = eff.activeProvider;
  const reference = `ZHA_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const safeCallback = callbackUrl.includes('?')
    ? `${callbackUrl}&payment_provider=${provider}`
    : `${callbackUrl}?payment_provider=${provider}`;

  let gatewayPlanCode = '';

  if (provider === 'paystack') {
    if (!eff.paystackSecretKey) {
      throw new HttpAuthError(
        503,
        'Paystack credentials are not configured yet. Please configure PAYSTACK_SECRET_KEY in Admin > Payment & Pricing Management before initiating live or test checkouts.'
      );
    }

    // Create Paystack recurring plan automatically when monthly_recurring without separate reg fee override
    if (
      selectedPlanType === 'monthly_recurring' &&
      kind === 'initial_monthly' &&
      registrationFeeComponent === 0
    ) {
      try {
        const planResp = await fetch('https://api.paystack.co/plan', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${eff.paystackSecretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: `ZetaHub Acad · ${courseId} (${currency})`,
            amount: Math.round(amount * 100),
            interval: 'monthly',
            currency,
          }),
        });
        const planJson = (await planResp.json().catch(() => ({}))) as {
          status?: boolean;
          data?: { plan_code?: string };
        };
        if (planResp.ok && planJson.status && planJson.data?.plan_code) {
          gatewayPlanCode = planJson.data.plan_code;
        }
      } catch {
        // Fallback cleanly to standard Paystack checkout while maintaining ZetaHub agreement ledger
      }
    }

    const initResp = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${eff.paystackSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: caller.email,
        amount: Math.round(amount * 100),
        currency,
        reference,
        callback_url: safeCallback,
        ...(gatewayPlanCode ? { plan: gatewayPlanCode } : {}),
        metadata: {
          parentUid: caller.uid,
          studentId,
          courseId,
          selectedPlanType,
          kind,
          agreementId: agreementId || '',
        },
      }),
    });

    const initJson = (await initResp.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    };

    if (!initResp.ok || !initJson.status || !initJson.data?.authorization_url) {
      throw new HttpAuthError(
        502,
        `Paystack checkout initialization failed: ${initJson.message || `HTTP ${initResp.status}`}`
      );
    }

    return {
      reference,
      provider,
      authorizationUrl: initJson.data.authorization_url,
      accessCode: initJson.data.access_code,
      currency,
      amount,
      registrationFeeComponent,
      instalmentNumber,
      agreedTermsSnapshot,
      gatewayPlanCode,
      mode: eff.mode,
    };
  }

  // Flutterwave initialization
  if (!eff.flutterwaveSecretKey) {
    throw new HttpAuthError(
      503,
      'Flutterwave credentials are not configured yet. Please configure FLUTTERWAVE_SECRET_KEY in Admin > Payment & Pricing Management before initiating checkouts.'
    );
  }

  const flwResp = await fetch('https://api.flutterwave.com/v3/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${eff.flutterwaveSecretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tx_ref: reference,
      amount,
      currency,
      redirect_url: safeCallback,
      customer: {
        email: caller.email,
        name: String(studentDoc.guardianName || caller.email),
      },
      customizations: {
        title: 'ZetaHub Acad Programme Enrolment',
        description: `Enrolment checkout (${selectedPlanType.replace('_', ' ')})`,
      },
      meta: {
        parentUid: caller.uid,
        studentId,
        courseId,
        selectedPlanType,
        kind,
        agreementId: agreementId || '',
      },
    }),
  });

  const flwJson = (await flwResp.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    data?: { link?: string };
  };

  if (!flwResp.ok || flwJson.status !== 'success' || !flwJson.data?.link) {
    throw new HttpAuthError(
      502,
      `Flutterwave checkout initialization failed: ${flwJson.message || `HTTP ${flwResp.status}`}`
    );
  }

  return {
    reference,
    provider,
    authorizationUrl: flwJson.data.link,
    currency,
    amount,
    registrationFeeComponent,
    instalmentNumber,
    agreedTermsSnapshot,
    gatewayPlanCode,
    mode: eff.mode,
  };
}

export async function verifyCheckoutTransaction(params: {
  caller: VerifiedUserContext;
  reference: string;
}): Promise<{
  reference: string;
  provider: PaymentGatewayProvider;
  status: PaymentTransactionStatus;
  verified: boolean;
  receiptNumber: string;
  providerTransactionId: string;
  paidAmount: number;
  currency: string;
  paidAtIso: string;
  serverVerifiedAtIso: string;
  verificationAttestation: string;
  webhookVerified: boolean;
  gatewayStatusDetail: string;
  gatewayCustomerCode: string;
  gatewaySubscriptionCode: string;
}> {
  const { caller, reference } = params;
  if (!/^[a-zA-Z0-9_\-]+$/.test(reference) || reference.length < 4 || reference.length > 128) {
    throw new HttpAuthError(400, 'Invalid transaction reference.');
  }

  // Fetch existing transaction doc from Firestore REST API using caller Bearer token
  const txDoc = await fetchFirestoreDocument(
    'paymentTransactions',
    reference,
    caller.rawToken
  );
  if (!txDoc) {
    throw new HttpAuthError(404, 'Transaction record not found.');
  }
  if (caller.role !== 'owner' && txDoc.parentUid !== caller.uid) {
    throw new HttpAuthError(403, 'You are not authorized to verify this transaction.');
  }

  const expectedAmount = Number(txDoc.amount);
  const expectedCurrency = String(txDoc.currency || 'NGN').toUpperCase();
  const provider = (txDoc.provider === 'flutterwave' ? 'flutterwave' : 'paystack') as PaymentGatewayProvider;
  const studentId = String(txDoc.studentId || '');
  const courseId = String(txDoc.courseId || '');
  const parentUid = String(txDoc.parentUid || '');

  // If already succeeded and already has attestation, return idempotently
  if (txDoc.status === 'succeeded' && txDoc.verificationAttestation) {
    return {
      reference,
      provider,
      status: 'succeeded',
      verified: true,
      receiptNumber: String(txDoc.receiptNumber || generateReceiptNumber(reference)),
      providerTransactionId: String(txDoc.providerTransactionId || ''),
      paidAmount: expectedAmount,
      currency: expectedCurrency,
      paidAtIso: String(txDoc.paidAtIso || new Date().toISOString()),
      serverVerifiedAtIso: String(txDoc.serverVerifiedAtIso || new Date().toISOString()),
      verificationAttestation: String(txDoc.verificationAttestation),
      webhookVerified: Boolean(txDoc.webhookVerified),
      gatewayStatusDetail: String(txDoc.gatewayStatusDetail || 'Already verified'),
      gatewayCustomerCode: '',
      gatewaySubscriptionCode: '',
    };
  }

  const webhookMatch = getRecordedWebhookEvent(reference);
  const eff = getEffectiveSecrets();

  let gatewayStatus: PaymentTransactionStatus = 'pending';
  let paidAmount = 0;
  let verifiedCurrency = expectedCurrency;
  let providerTransactionId = '';
  let paidAtIso = '';
  let gatewayStatusDetail = '';
  let gatewayCustomerCode = '';
  let gatewaySubscriptionCode = '';

  if (provider === 'paystack') {
    if (eff.paystackSecretKey) {
      const resp = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: {
            Authorization: `Bearer ${eff.paystackSecretKey}`,
          },
        }
      );
      const json = (await resp.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: {
          id?: number | string;
          status?: string;
          amount?: number;
          currency?: string;
          paid_at?: string;
          gateway_response?: string;
          customer?: { customer_code?: string };
          subscription?: { subscription_code?: string };
        };
      };

      if (!resp.ok || !json.status || !json.data) {
        throw new HttpAuthError(
          502,
          `Unable to verify Paystack transaction: ${json.message || `HTTP ${resp.status}`}`
        );
      }
      gatewayStatus = mapGatewayStatus(json.data.status);
      paidAmount = Math.round(((Number(json.data.amount) || 0) / 100) * 100) / 100;
      verifiedCurrency = String(json.data.currency || expectedCurrency).toUpperCase();
      providerTransactionId = String(json.data.id || '');
      paidAtIso = String(json.data.paid_at || '');
      gatewayStatusDetail = String(
        json.data.gateway_response || json.data.status || 'Verified with Paystack'
      );
      gatewayCustomerCode = String(json.data.customer?.customer_code || '');
      gatewaySubscriptionCode = String(json.data.subscription?.subscription_code || '');
    } else if (webhookMatch) {
      gatewayStatus = webhookMatch.canonicalStatus;
      paidAmount = webhookMatch.amount ?? 0;
      verifiedCurrency = webhookMatch.currency || expectedCurrency;
      providerTransactionId = webhookMatch.providerTransactionId;
      paidAtIso = webhookMatch.paidAtIso;
      gatewayStatusDetail = webhookMatch.rawDetail;
      gatewayCustomerCode = webhookMatch.customerCode;
      gatewaySubscriptionCode = webhookMatch.subscriptionCode;
    } else {
      throw new HttpAuthError(
        503,
        'Paystack secret key is not configured to verify this transaction.'
      );
    }
  } else {
    if (eff.flutterwaveSecretKey) {
      const resp = await fetch(
        `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(
          reference
        )}`,
        {
          headers: {
            Authorization: `Bearer ${eff.flutterwaveSecretKey}`,
          },
        }
      );
      const json = (await resp.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: {
          id?: number | string;
          status?: string;
          amount?: number;
          currency?: string;
          created_at?: string;
          processor_response?: string;
        };
      };
      if (!resp.ok || json.status !== 'success' || !json.data) {
        throw new HttpAuthError(
          502,
          `Unable to verify Flutterwave transaction: ${json.message || `HTTP ${resp.status}`}`
        );
      }
      gatewayStatus = mapGatewayStatus(json.data.status);
      paidAmount = Number(json.data.amount) || 0;
      verifiedCurrency = String(json.data.currency || expectedCurrency).toUpperCase();
      providerTransactionId = String(json.data.id || '');
      paidAtIso = String(json.data.created_at || '');
      gatewayStatusDetail = String(
        json.data.processor_response || json.data.status || 'Verified with Flutterwave'
      );
    } else if (webhookMatch) {
      gatewayStatus = webhookMatch.canonicalStatus;
      paidAmount = webhookMatch.amount ?? 0;
      verifiedCurrency = webhookMatch.currency || expectedCurrency;
      providerTransactionId = webhookMatch.providerTransactionId;
      paidAtIso = webhookMatch.paidAtIso;
      gatewayStatusDetail = webhookMatch.rawDetail;
    } else {
      throw new HttpAuthError(
        503,
        'Flutterwave secret key is not configured to verify this transaction.'
      );
    }
  }

  // Strictly validate amount & currency before confirming succeeded
  let verifiedSuccess = false;
  if (gatewayStatus === 'succeeded') {
    if (verifiedCurrency !== expectedCurrency) {
      gatewayStatus = 'failed';
      gatewayStatusDetail = `Currency mismatch: expected ${expectedCurrency}, received ${verifiedCurrency}.`;
    } else if (paidAmount + 0.01 < expectedAmount) {
      gatewayStatus = 'failed';
      gatewayStatusDetail = `Amount mismatch: expected ${expectedAmount}, gateway reported ${paidAmount}.`;
    } else {
      verifiedSuccess = true;
    }
  }

  const serverVerifiedAtIso = new Date().toISOString();
  const verificationAttestation = verifiedSuccess
    ? signVerificationAttestation({
        reference,
        parentUid,
        studentId,
        courseId,
        currency: expectedCurrency,
        amount: expectedAmount,
        serverVerifiedAtIso,
      })
    : '';

  return {
    reference,
    provider,
    status: gatewayStatus,
    verified: verifiedSuccess,
    receiptNumber: verifiedSuccess ? generateReceiptNumber(reference) : '',
    providerTransactionId,
    paidAmount: verifiedSuccess ? paidAmount : 0,
    currency: verifiedCurrency,
    paidAtIso: verifiedSuccess ? paidAtIso || serverVerifiedAtIso : '',
    serverVerifiedAtIso,
    verificationAttestation,
    webhookVerified: Boolean(webhookMatch && webhookMatch.canonicalStatus === gatewayStatus),
    gatewayStatusDetail: gatewayStatusDetail.slice(0, 480),
    gatewayCustomerCode,
    gatewaySubscriptionCode,
  };
}

export async function processProviderRefund(params: {
  caller: VerifiedUserContext;
  reference: string;
  amount?: number;
  reason: string;
}): Promise<{
  refunded: boolean;
  providerStatus: string;
  refundedAmount: number;
  refundedAtIso: string;
}> {
  if (params.caller.role !== 'owner') {
    throw new HttpAuthError(403, 'Only authorized administrators may issue refunds.');
  }

  const txDoc = await fetchFirestoreDocument(
    'paymentTransactions',
    params.reference,
    params.caller.rawToken
  );
  if (!txDoc) {
    throw new HttpAuthError(404, 'Transaction not found.');
  }
  if (txDoc.status !== 'succeeded' && txDoc.status !== 'partially_refunded') {
    throw new HttpAuthError(400, 'Only succeeded transactions can be refunded.');
  }

  const txAmount = Number(txDoc.amount);
  const targetAmount =
    typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0
      ? Math.min(txAmount, params.amount)
      : txAmount;

  const provider = txDoc.provider === 'flutterwave' ? 'flutterwave' : 'paystack';
  const eff = getEffectiveSecrets();
  const providerTxId = String(txDoc.providerTransactionId || '');

  if (provider === 'paystack' && eff.paystackSecretKey) {
    const resp = await fetch('https://api.paystack.co/refund', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${eff.paystackSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        transaction: providerTxId || params.reference,
        amount: Math.round(targetAmount * 100),
        merchant_note: params.reason.slice(0, 250),
      }),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
    };
    if (!resp.ok || !json.status) {
      throw new HttpAuthError(
        502,
        `Paystack refund request failed: ${json.message || `HTTP ${resp.status}`}`
      );
    }
    return {
      refunded: true,
      providerStatus: json.message || 'Paystack refund queued/processed',
      refundedAmount: targetAmount,
      refundedAtIso: new Date().toISOString(),
    };
  }

  if (provider === 'flutterwave' && eff.flutterwaveSecretKey && providerTxId) {
    const resp = await fetch(
      `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(providerTxId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${eff.flutterwaveSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: targetAmount,
          comments: params.reason.slice(0, 250),
        }),
      }
    );
    const json = (await resp.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
    };
    if (!resp.ok || json.status !== 'success') {
      throw new HttpAuthError(
        502,
        `Flutterwave refund request failed: ${json.message || `HTTP ${resp.status}`}`
      );
    }
    return {
      refunded: true,
      providerStatus: json.message || 'Flutterwave refund queued/processed',
      refundedAmount: targetAmount,
      refundedAtIso: new Date().toISOString(),
    };
  }

  return {
    refunded: true,
    providerStatus: 'Recorded administrative refund ledger entry (gateway keys inactive for remote call)',
    refundedAmount: targetAmount,
    refundedAtIso: new Date().toISOString(),
  };
}
