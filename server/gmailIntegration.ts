import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { getFirebaseConfigForServer } from './firebaseAuth.ts';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
].join(' ');

type GmailTokenBundle = {
  teacherUid: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  scopes: string[];
  connectedAtIso: string;
};

type PendingState = {
  teacherUid: string;
  teacherEmail: string;
  firebaseToken: string;
  redirectUri: string;
  openerOrigin: string;
  expiresAtMs: number;
};

const pending = new Map<string, PendingState>();
const TOKEN_DOC = 'teacherPrivateIntegrations';
const TOKEN_FIELD = 'gmailOAuthBundle';

function credentials() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || '';
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

function encryptionKey(): Buffer {
  const raw = process.env.INTEGRATION_TOKEN_SECRET?.trim() || '';
  if (raw.length < 32) throw new Error('INTEGRATION_TOKEN_SECRET must contain at least 32 characters.');
  return crypto.createHash('sha256').update(raw).digest();
}

function encrypt(value: GmailTokenBundle): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function decrypt(value: string): GmailTokenBundle | null {
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(plain) as GmailTokenBundle;
    return parsed && typeof parsed.teacherUid === 'string' && typeof parsed.refreshToken === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export function gmailRedirectUri(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  let origin = '';
  if (configured) {
    try { origin = new URL(configured).origin; } catch { /* use request origin */ }
  }
  if (!origin) {
    const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    origin = host ? `${proto}://${host}` : 'http://localhost:3000';
  }
  return `${origin}/api/integrations/gmail/callback`;
}

export function createGmailAuthUrl(input: {
  teacherUid: string; teacherEmail: string; firebaseToken: string; req: Request;
}) {
  const creds = credentials();
  if (!creds.configured) return { ok: false as const, status: 503, message: 'Google OAuth client credentials are not configured.' };
  if (!process.env.INTEGRATION_TOKEN_SECRET || process.env.INTEGRATION_TOKEN_SECRET.trim().length < 32) {
    return { ok: false as const, status: 503, message: 'Secure integration token encryption is not configured.' };
  }
  const nonce = crypto.randomBytes(24).toString('base64url');
  const signature = crypto.createHmac('sha256', encryptionKey()).update(`${nonce}:${input.teacherUid}`).digest('base64url');
  const state = `${nonce}.${signature}`;
  const redirectUri = gmailRedirectUri(input.req);
  const origin = new URL(redirectUri).origin;
  pending.set(state, {
    teacherUid: input.teacherUid,
    teacherEmail: input.teacherEmail,
    firebaseToken: input.firebaseToken,
    redirectUri,
    openerOrigin: origin,
    expiresAtMs: Date.now() + 10 * 60 * 1000,
  });
  const url = new URL(GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
    state,
  }).toString();
  return { ok: true as const, authUrl: url.toString(), redirectUri };
}

function callbackHtml(ok: boolean, message: string, origin: string) {
  const safeMessage = message.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c));
  const payload = JSON.stringify({ type: 'zetahub-gmail-oauth', ok, message }).replace(/</g, '\\u003c');
  const target = JSON.stringify(origin);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gmail connection</title></head><body style="font-family:Arial,sans-serif;background:#f8fafc;padding:32px;color:#0f172a"><main style="max-width:440px;margin:10vh auto;background:white;border:1px solid #e2e8f0;border-radius:16px;padding:24px"><h2>${ok ? 'Gmail connected' : 'Gmail connection not completed'}</h2><p>${safeMessage}</p><button onclick="window.close()" style="padding:10px 16px;border:0;border-radius:8px;background:#2563eb;color:white">Close window</button></main><script>try{if(window.opener&&!window.opener.closed){window.opener.postMessage(${payload},${target});setTimeout(()=>window.close(),500)}}catch(e){}</script></body></html>`;
}

async function firestoreRequest(uid: string, firebaseToken: string, method: string, body?: unknown) {
  const { projectId, firestoreDatabaseId } = getFirebaseConfigForServer();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${TOKEN_DOC}/${encodeURIComponent(uid)}`;
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${firebaseToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return response;
}

function firestoreString(value: string) { return { stringValue: value }; }

async function saveBundle(bundle: GmailTokenBundle, firebaseToken: string) {
  const encrypted = encrypt(bundle);
  const response = await firestoreRequest(bundle.teacherUid, firebaseToken, 'PATCH', {
    fields: {
      teacherUid: firestoreString(bundle.teacherUid),
      provider: firestoreString('gmail'),
      encryptedBundle: firestoreString(encrypted),
      connectedEmail: firestoreString(bundle.email),
      connectedAtIso: firestoreString(bundle.connectedAtIso),
      updatedAtIso: firestoreString(new Date().toISOString()),
    },
  });
  if (!response.ok) throw new Error(`Unable to securely save this teacher's Gmail connection (Firestore ${response.status}).`);
}

async function loadBundle(uid: string, firebaseToken: string): Promise<GmailTokenBundle | null> {
  const response = await firestoreRequest(uid, firebaseToken, 'GET');
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to read this teacher Gmail connection.');
  const json = await response.json() as { fields?: Record<string, { stringValue?: string }> };
  const encrypted = json.fields?.encryptedBundle?.stringValue || '';
  const bundle = decrypt(encrypted);
  return bundle?.teacherUid === uid ? bundle : null;
}

async function refreshBundle(bundle: GmailTokenBundle, firebaseToken: string): Promise<GmailTokenBundle> {
  if (bundle.expiresAtMs > Date.now() + 60_000) return bundle;
  const creds = credentials();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: creds.clientId, client_secret: creds.clientSecret,
      grant_type: 'refresh_token', refresh_token: bundle.refreshToken,
    }),
  });
  if (!response.ok) throw new Error('Gmail authorization expired. Please reconnect your Google account.');
  const json = await response.json() as { access_token?: string; expires_in?: number; refresh_token?: string };
  if (!json.access_token) throw new Error('Google did not return a refreshed access token.');
  const updated = { ...bundle, accessToken: json.access_token, refreshToken: json.refresh_token || bundle.refreshToken, expiresAtMs: Date.now() + (json.expires_in || 3600) * 1000 };
  await saveBundle(updated, firebaseToken);
  return updated;
}

export async function handleGmailOAuthCallback(req: Request, res: Response) {
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const error = typeof req.query.error === 'string' ? req.query.error : '';
  const entry = pending.get(state);
  if (!entry || entry.expiresAtMs < Date.now()) {
    res.status(400).type('html').send(callbackHtml(false, 'This connection request expired. Start again from your ZetaHub account.', 'https://zetahub-qy72.onrender.com'));
    return;
  }
  pending.delete(state);
  const [nonce, signature] = state.split('.');
  const expected = crypto.createHmac('sha256', encryptionKey()).update(`${nonce}:${entry.teacherUid}`).digest('base64url');
  if (!signature || signature !== expected || error || !code) {
    res.status(400).type('html').send(callbackHtml(false, error ? 'Google authorization was cancelled.' : 'Google authorization could not be verified.', entry.openerOrigin));
    return;
  }
  try {
    const creds = credentials();
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: creds.clientId, client_secret: creds.clientSecret, redirect_uri: entry.redirectUri, grant_type: 'authorization_code' }),
    });
    if (!tokenResponse.ok) throw new Error('Google token exchange failed.');
    const token = await tokenResponse.json() as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
    if (!token.access_token || !token.refresh_token) throw new Error('Google did not issue offline access. Remove ZetaHub access from your Google Account and reconnect.');
    const profileResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` } });
    if (!profileResponse.ok) throw new Error('Unable to verify the connected Google account.');
    const profile = await profileResponse.json() as { email?: string; verified_email?: boolean };
    if (!profile.email || profile.verified_email !== true) throw new Error('The connected Google account does not have a verified email address.');
    const bundle: GmailTokenBundle = {
      teacherUid: entry.teacherUid, email: profile.email,
      accessToken: token.access_token, refreshToken: token.refresh_token,
      expiresAtMs: Date.now() + (token.expires_in || 3600) * 1000,
      scopes: (token.scope || '').split(' ').filter(Boolean), connectedAtIso: new Date().toISOString(),
    };
    await saveBundle(bundle, entry.firebaseToken);
    res.status(200).type('html').send(callbackHtml(true, `Connected ${profile.email} to this teacher account.`, entry.openerOrigin));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to complete Gmail connection.';
    res.status(500).type('html').send(callbackHtml(false, message, entry.openerOrigin));
  }
}

export async function getGmailConnectionStatus(uid: string, firebaseToken: string) {
  const bundle = await loadBundle(uid, firebaseToken);
  return { configured: credentials().configured && Boolean(process.env.INTEGRATION_TOKEN_SECRET?.trim() && process.env.INTEGRATION_TOKEN_SECRET.trim().length >= 32), connected: Boolean(bundle), email: bundle?.email || '', connectedAtIso: bundle?.connectedAtIso || '', requiredEnvVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'INTEGRATION_TOKEN_SECRET'], scopes: ['gmail.readonly', 'gmail.send'] };
}

export async function disconnectGmail(uid: string, firebaseToken: string) {
  const bundle = await loadBundle(uid, firebaseToken);
  if (bundle?.accessToken) {
    try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: bundle.refreshToken }) }); } catch { /* local disconnect still proceeds */ }
  }
  const response = await firestoreRequest(uid, firebaseToken, 'DELETE');
  if (!response.ok && response.status !== 404) throw new Error('Unable to remove this teacher Gmail connection.');
  return { disconnected: true };
}

async function gmailFetch(bundle: GmailTokenBundle, path: string, init?: RequestInit) {
  const response = await fetch(`${GMAIL_API}${path}`, { ...init, headers: { Authorization: `Bearer ${bundle.accessToken}`, ...(init?.headers || {}) } });
  if (!response.ok) throw new Error(`Gmail API request failed (${response.status}).`);
  return response.json();
}

export async function listGeminiDocumentationEmails(uid: string, firebaseToken: string) {
  let bundle = await loadBundle(uid, firebaseToken);
  if (!bundle) throw new Error('Connect your Gmail account first.');
  bundle = await refreshBundle(bundle, firebaseToken);
  const query = 'newer_than:30d {Gemini Meet} {notes documentation summary}';
  const result = await gmailFetch(bundle, `/messages?q=${encodeURIComponent(query)}&maxResults=30`) as { messages?: Array<{ id: string; threadId: string }> };
  const messages = [];
  for (const item of result.messages || []) {
    const msg = await gmailFetch(bundle, `/messages/${encodeURIComponent(item.id)}?format=full`) as { id: string; threadId: string; snippet?: string; internalDate?: string; payload?: { headers?: Array<{ name: string; value: string }>; mimeType?: string; body?: { data?: string }; parts?: Array<{ mimeType?: string; body?: { data?: string }; parts?: unknown[] }> } };
    const headers = msg.payload?.headers || [];
    const header = (name: string) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';
    type GmailMimePart = { mimeType?: string; body?: { data?: string }; parts?: GmailMimePart[] };
    const decodeData = (data: string) => Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const collectMime = (part?: GmailMimePart, wanted = 'text/plain'): string[] => {
      if (!part) return [];
      const own = part.body?.data && part.mimeType === wanted ? [decodeData(part.body.data)] : [];
      return own.concat((part.parts || []).flatMap(child => collectMime(child, wanted)));
    };
    const plainText = collectMime(msg.payload as GmailMimePart).join('\n').trim();
    const htmlText = collectMime(msg.payload as GmailMimePart, 'text/html').join('\n');
    const body = plainText || htmlText
      .replace(/<style[\\s\\S]*?<\\/style>/gi, ' ')
      .replace(/<script[\\s\\S]*?<\\/script>/gi, ' ')
      .replace(/<\\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<br\\s*\\/?\\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/[ \\t]+/g, ' ')
      .replace(/\\n{3,}/g, '\n\n')
      .trim();
    messages.push({ id: msg.id, threadId: msg.threadId, subject: header('Subject'), from: header('From'), date: header('Date'), receivedAt: msg.internalDate || '', snippet: msg.snippet || '', body });
  }
  return { email: bundle.email, messages };
}

export async function sendGmailMessage(uid: string, firebaseToken: string, subject: string, bodyText: string) {
  let bundle = await loadBundle(uid, firebaseToken);
  if (!bundle) throw new Error('Connect your Gmail account first.');
  bundle = await refreshBundle(bundle, firebaseToken);
  const raw = [
    `To: ${bundle.email}`,
    `Subject: ${subject.replace(/[\\r\\n]/g, ' ')}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    bodyText,
  ].join('\r\n');
  const encoded = Buffer.from(raw, 'utf8').toString('base64url');
  await gmailFetch(bundle, '/messages/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: encoded }) });
  return { sent: true, email: bundle.email };
}
