import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const MIRO_AUTH_URL = 'https://miro.com/oauth/authorize';
const MIRO_TOKEN_URL = 'https://api.miro.com/v1/oauth/token';
const MIRO_REVOKE_URL = 'https://api.miro.com/v1/oauth/revoke';
const MIRO_TOKEN_INFO_URL = 'https://api.miro.com/v1/oauth-token';
const MIRO_API_BASE = 'https://api.miro.com/v2';

const COOKIE_NAME = 'yc_miro_oauth';

// Ephemeral fallback key if INTEGRATION_TOKEN_SECRET is not provided in env
const EPHEMERAL_KEY = crypto.randomBytes(32);

function getTokenKey(): Buffer {
  const raw = process.env.INTEGRATION_TOKEN_SECRET?.trim();
  if (raw && raw.length >= 16) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  return EPHEMERAL_KEY;
}

export function getMiroCredentials(): {
  configured: boolean;
  clientId: string;
  clientSecret: string;
} {
  const clientId = process.env.MIRO_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.MIRO_CLIENT_SECRET?.trim() ?? '';
  return {
    configured: clientId.length > 0 && clientSecret.length > 0,
    clientId,
    clientSecret,
  };
}

export function resolveRequestOrigin(req: Request): string {
  const configuredAppUrl = process.env.APP_URL?.trim();
  if (
    configuredAppUrl &&
    /^https?:\/\//i.test(configuredAppUrl) &&
    !configuredAppUrl.includes('MY_APP_URL')
  ) {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // fallback to request headers
    }
  }

  const xfHost = req.get('x-forwarded-host');
  const host = (xfHost || req.get('host') || '').split(',')[0].trim();
  const xfProto = req.get('x-forwarded-proto');
  const proto = (xfProto || req.protocol || 'https').split(',')[0].trim();

  if (host) {
    return `${proto}://${host}`;
  }
  return 'http://localhost:3000';
}

export function getMiroRedirectUri(req: Request): string {
  return `${resolveRequestOrigin(req)}/api/integrations/miro/callback`;
}

export type MiroConnectionState =
  | 'awaiting_credentials'
  | 'not_connected'
  | 'connected'
  | 'permission_required';

export interface MiroTokenBundle {
  teacherUid: string;
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
  scopes: string[];
  miroUserId: string;
  miroUserName: string;
  miroTeamId: string;
  miroTeamName: string;
  connectedAtIso: string;
}

export interface SafeMiroStatusPayload {
  configured: boolean;
  status: MiroConnectionState;
  connected: boolean;
  needsReconnect: boolean;
  redirectUri: string;
  requiredEnvVars: string[];
  scopes: string[];
  miroUserId: string;
  miroUserName: string;
  miroTeamId: string;
  miroTeamName: string;
  connectedAtIso: string;
  expiresAtIso: string;
  limitations: string[];
  message: string;
}

const miroTokenStore = new Map<string, MiroTokenBundle>();

interface PendingOAuthState {
  teacherUid: string;
  redirectUri: string;
  openerOrigin: string;
  expiresAtMs: number;
}
const pendingOAuthStates = new Map<string, PendingOAuthState>();

function encryptBundle(bundle: MiroTokenBundle): string {
  const key = getTokenKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(bundle), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decryptBundle(token: string): MiroTokenBundle | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', getTokenKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as MiroTokenBundle;
    if (!parsed || typeof parsed.teacherUid !== 'string' || typeof parsed.accessToken !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function setEncryptedTokenCookie(res: Response, bundle: MiroTokenBundle): void {
  const value = encodeURIComponent(encryptBundle(bundle));
  const maxAgeSec = 60 * 60 * 24 * 14;
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`
  );
}

function clearTokenCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

function getStoredTokenForTeacher(teacherUid: string, req: Request): MiroTokenBundle | null {
  const fromMem = miroTokenStore.get(teacherUid);
  if (fromMem) return fromMem;

  const cookies = parseCookies(req.headers.cookie);
  const rawCookie = cookies[COOKIE_NAME];
  if (!rawCookie) return null;

  const decoded = decryptBundle(rawCookie);
  if (!decoded || decoded.teacherUid !== teacherUid) {
    return null;
  }
  miroTokenStore.set(teacherUid, decoded);
  return decoded;
}

const MIRO_API_LIMITATIONS = [
  'Miro REST API v2 exposes sticky notes, text, shapes, cards, frames, documents, images, embeds, and item timestamps.',
  'Freehand pen drawings/ink strokes, live cursors, and voice/chat inside Miro are not exposed as readable math work by Miro REST API v2.',
  'Opening a Miro board link does not monitor browser activity; snapshots occur only when you sync or receive an authorized webhook.',
];

export async function refreshMiroAccessToken(
  bundle: MiroTokenBundle,
  res?: Response
): Promise<MiroTokenBundle | null> {
  const creds = getMiroCredentials();
  if (!creds.configured || !bundle.refreshToken) {
    return null;
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: bundle.refreshToken,
    });
    const tokenRes = await fetch(MIRO_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!tokenRes.ok) {
      return null;
    }
    const json = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!json.access_token) return null;

    const updated: MiroTokenBundle = {
      ...bundle,
      accessToken: json.access_token,
      refreshToken: json.refresh_token || bundle.refreshToken,
      expiresAtMs: Date.now() + (Number(json.expires_in) || 3600) * 1000,
      scopes: json.scope ? json.scope.split(/\s+/).filter(Boolean) : bundle.scopes,
    };
    miroTokenStore.set(bundle.teacherUid, updated);
    if (res) setEncryptedTokenCookie(res, updated);
    return updated;
  } catch {
    return null;
  }
}

async function ensureFreshToken(
  teacherUid: string,
  req: Request,
  res: Response
): Promise<{
  ok: true;
  bundle: MiroTokenBundle;
} | {
  ok: false;
  httpStatus: number;
  code: 'AWAITING_CREDENTIALS' | 'NOT_CONNECTED' | 'TOKEN_EXPIRED' | 'PERMISSION_REQUIRED';
  message: string;
}> {
  const creds = getMiroCredentials();
  if (!creds.configured) {
    return {
      ok: false,
      httpStatus: 503,
      code: 'AWAITING_CREDENTIALS',
      message:
        'Miro OAuth credentials (MIRO_CLIENT_ID and MIRO_CLIENT_SECRET) are not configured on the server yet.',
    };
  }

  const stored = getStoredTokenForTeacher(teacherUid, req);
  if (!stored) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'NOT_CONNECTED',
      message: 'Miro is not connected for your account. Connect Miro using OAuth first.',
    };
  }

  // Refresh proactively if within 60 seconds of expiry
  if (stored.expiresAtMs > 0 && Date.now() >= stored.expiresAtMs - 60_000) {
    const refreshed = await refreshMiroAccessToken(stored, res);
    if (!refreshed) {
      return {
        ok: false,
        httpStatus: 401,
        code: 'TOKEN_EXPIRED',
        message: 'Your Miro authorization has expired. Please reconnect your Miro account.',
      };
    }
    return { ok: true, bundle: refreshed };
  }

  return { ok: true, bundle: stored };
}

export async function buildSafeMiroStatus(
  teacherUid: string,
  req: Request,
  res: Response
): Promise<SafeMiroStatusPayload> {
  const redirectUri = getMiroRedirectUri(req);
  const creds = getMiroCredentials();
  if (!creds.configured) {
    return {
      configured: false,
      status: 'awaiting_credentials',
      connected: false,
      needsReconnect: false,
      redirectUri,
      requiredEnvVars: ['MIRO_CLIENT_ID', 'MIRO_CLIENT_SECRET'],
      scopes: [],
      miroUserId: '',
      miroUserName: '',
      miroTeamId: '',
      miroTeamName: '',
      connectedAtIso: '',
      expiresAtIso: '',
      limitations: MIRO_API_LIMITATIONS,
      message:
        'Miro is awaiting MIRO_CLIENT_ID and MIRO_CLIENT_SECRET on the backend. Direct board links continue to work normally without credentials.',
    };
  }

  const stored = getStoredTokenForTeacher(teacherUid, req);
  if (!stored) {
    return {
      configured: true,
      status: 'not_connected',
      connected: false,
      needsReconnect: false,
      redirectUri,
      requiredEnvVars: ['MIRO_CLIENT_ID', 'MIRO_CLIENT_SECRET'],
      scopes: [],
      miroUserId: '',
      miroUserName: '',
      miroTeamId: '',
      miroTeamName: '',
      connectedAtIso: '',
      expiresAtIso: '',
      limitations: MIRO_API_LIMITATIONS,
      message: 'Miro OAuth is configured on the server and ready to connect.',
    };
  }

  let activeBundle = stored;
  if (stored.expiresAtMs > 0 && Date.now() >= stored.expiresAtMs - 60_000) {
    const refreshed = await refreshMiroAccessToken(stored, res);
    if (!refreshed) {
      return {
        configured: true,
        status: 'permission_required',
        connected: false,
        needsReconnect: true,
        redirectUri,
        requiredEnvVars: ['MIRO_CLIENT_ID', 'MIRO_CLIENT_SECRET'],
        scopes: stored.scopes,
        miroUserId: stored.miroUserId,
        miroUserName: stored.miroUserName,
        miroTeamId: stored.miroTeamId,
        miroTeamName: stored.miroTeamName,
        connectedAtIso: stored.connectedAtIso,
        expiresAtIso: stored.expiresAtMs ? new Date(stored.expiresAtMs).toISOString() : '',
        limitations: MIRO_API_LIMITATIONS,
        message: 'Miro authorization expired or was revoked. Please reconnect Miro.',
      };
    }
    activeBundle = refreshed;
  }

  return {
    configured: true,
    status: 'connected',
    connected: true,
    needsReconnect: false,
    redirectUri,
    requiredEnvVars: ['MIRO_CLIENT_ID', 'MIRO_CLIENT_SECRET'],
    scopes: activeBundle.scopes,
    miroUserId: activeBundle.miroUserId,
    miroUserName: activeBundle.miroUserName,
    miroTeamId: activeBundle.miroTeamId,
    miroTeamName: activeBundle.miroTeamName,
    connectedAtIso: activeBundle.connectedAtIso,
    expiresAtIso: activeBundle.expiresAtMs
      ? new Date(activeBundle.expiresAtMs).toISOString()
      : '',
    limitations: MIRO_API_LIMITATIONS,
    message: activeBundle.miroTeamName
      ? `Connected to Miro (${activeBundle.miroTeamName}).`
      : 'Connected to Miro.',
  };
}

export function createMiroAuthorizeUrl(teacherUid: string, req: Request): {
  ok: true;
  authUrl: string;
  redirectUri: string;
} | {
  ok: false;
  status: number;
  message: string;
} {
  const creds = getMiroCredentials();
  if (!creds.configured) {
    return {
      ok: false,
      status: 503,
      message:
        'Miro OAuth credentials (MIRO_CLIENT_ID and MIRO_CLIENT_SECRET) are not configured on the backend yet.',
    };
  }

  // Clean expired pending states
  const now = Date.now();
  for (const [key, val] of pendingOAuthStates.entries()) {
    if (val.expiresAtMs <= now) pendingOAuthStates.delete(key);
  }

  const nonce = crypto.randomBytes(24).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenKey())
    .update(`${nonce}:${teacherUid}`)
    .digest('base64url');
  const state = `${nonce}.${sig}`;
  const redirectUri = getMiroRedirectUri(req);
  const openerOrigin = resolveRequestOrigin(req);

  pendingOAuthStates.set(state, {
    teacherUid,
    redirectUri,
    openerOrigin,
    expiresAtMs: now + 10 * 60_000,
  });

  const url = new URL(MIRO_AUTH_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', creds.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);

  return {
    ok: true,
    authUrl: url.toString(),
    redirectUri,
  };
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderOAuthCallbackPage(opts: {
  ok: boolean;
  message: string;
  openerOrigin: string;
}): string {
  const payloadJson = JSON.stringify({
    type: 'YC_MIRO_OAUTH_RESULT',
    ok: opts.ok,
    message: opts.message,
  });
  const originJson = JSON.stringify(opts.openerOrigin);
  const safeMsg = escapeHtmlText(opts.message);
  const heading = opts.ok ? 'Miro Connected' : 'Miro Authorization Notice';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${heading} — YoungAndCode</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 24px; text-align: center; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #cbd5e1; margin: 0 0 18px; line-height: 1.5; }
    button { background: #2563eb; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${heading}</h1>
    <p>${safeMsg}</p>
    <button type="button" onclick="window.close()">Close Window</button>
  </div>
  <script>
    (function () {
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(${payloadJson}, ${originJson});
          setTimeout(function () { window.close(); }, 600);
        }
      } catch (e) {}
    })();
  </script>
</body>
</html>`;
}

export async function handleMiroOAuthCallback(req: Request, res: Response): Promise<void> {
  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
  const fallbackOrigin = resolveRequestOrigin(req);

  if (!state || !pendingOAuthStates.has(state)) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: 'OAuth state is invalid or expired. Please try connecting Miro again.',
          openerOrigin: fallbackOrigin,
        })
      );
    return;
  }

  const pending = pendingOAuthStates.get(state)!;
  pendingOAuthStates.delete(state);

  if (Date.now() > pending.expiresAtMs) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: 'Authorization request timed out. Please retry connecting Miro.',
          openerOrigin: pending.openerOrigin,
        })
      );
    return;
  }

  const [nonce, suppliedSig] = state.split('.');
  const expectedSig = crypto
    .createHmac('sha256', getTokenKey())
    .update(`${nonce}:${pending.teacherUid}`)
    .digest('base64url');
  if (
    !suppliedSig ||
    suppliedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(Buffer.from(suppliedSig), Buffer.from(expectedSig))
  ) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: 'OAuth signature verification failed.',
          openerOrigin: pending.openerOrigin,
        })
      );
    return;
  }

  if (oauthError) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: `Miro authorization was cancelled or denied (${oauthError}).`,
          openerOrigin: pending.openerOrigin,
        })
      );
    return;
  }

  if (!code) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: 'Miro did not return an authorization code.',
          openerOrigin: pending.openerOrigin,
        })
      );
    return;
  }

  const creds = getMiroCredentials();
  if (!creds.configured) {
    res
      .status(503)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: 'Miro client credentials are not configured on the server.',
          openerOrigin: pending.openerOrigin,
        })
      );
    return;
  }

  try {
    const formBody = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      redirect_uri: pending.redirectUri,
    });

    const tokenResponse = await fetch(MIRO_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
    });

    const tokenJson = (await tokenResponse.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      user_id?: string | number;
      team_id?: string | number;
      error_description?: string;
      message?: string;
    };

    if (!tokenResponse.ok || !tokenJson.access_token) {
      const detail =
        tokenJson.error_description || tokenJson.message || 'Token exchange failed.';
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackPage({
            ok: false,
            message: `Could not complete Miro authorization: ${detail}`,
            openerOrigin: pending.openerOrigin,
          })
        );
      return;
    }

    let miroUserId = tokenJson.user_id ? String(tokenJson.user_id) : '';
    let miroUserName = '';
    let miroTeamId = tokenJson.team_id ? String(tokenJson.team_id) : '';
    let miroTeamName = '';
    let scopes = tokenJson.scope
      ? tokenJson.scope.split(/\s+/).filter(Boolean)
      : ['boards:read'];

    // Fetch official token context from Miro
    try {
      const ctxRes = await fetch(MIRO_TOKEN_INFO_URL, {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (ctxRes.ok) {
        const ctx = (await ctxRes.json()) as {
          scopes?: string[];
          team?: { id?: string | number; name?: string };
          user?: { id?: string | number; name?: string };
        };
        if (Array.isArray(ctx.scopes) && ctx.scopes.length > 0) {
          scopes = ctx.scopes;
        }
        if (ctx.user?.id) miroUserId = String(ctx.user.id);
        if (ctx.user?.name) miroUserName = ctx.user.name;
        if (ctx.team?.id) miroTeamId = String(ctx.team.id);
        if (ctx.team?.name) miroTeamName = ctx.team.name;
      }
    } catch {
      // Non-fatal; basic token metadata still succeeds
    }

    const bundle: MiroTokenBundle = {
      teacherUid: pending.teacherUid,
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token || '',
      expiresAtMs: Date.now() + (Number(tokenJson.expires_in) || 3600) * 1000,
      scopes,
      miroUserId,
      miroUserName,
      miroTeamId,
      miroTeamName,
      connectedAtIso: new Date().toISOString(),
    };

    miroTokenStore.set(pending.teacherUid, bundle);
    setEncryptedTokenCookie(res, bundle);

    res
      .status(200)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: true,
          message: miroTeamName
            ? `Connected to Miro team "${miroTeamName}". Returning to YoungAndCode...`
            : 'Connected to Miro. Returning to YoungAndCode...',
          openerOrigin: pending.openerOrigin,
        })
      );
  } catch {
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackPage({
          ok: false,
          message: 'Network error while completing Miro authorization.',
          openerOrigin: pending.openerOrigin,
        })
      );
  }
}

export async function disconnectMiroTeacher(
  teacherUid: string,
  req: Request,
  res: Response
): Promise<void> {
  const existing = getStoredTokenForTeacher(teacherUid, req);
  if (existing?.accessToken) {
    try {
      await fetch(`${MIRO_REVOKE_URL}?access_token=${encodeURIComponent(existing.accessToken)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${existing.accessToken}` },
      });
    } catch {
      // Best-effort revocation
    }
  }
  miroTokenStore.delete(teacherUid);
  clearTokenCookie(res);
}

export interface MiroBoardSummary {
  id: string;
  name: string;
  description: string;
  viewLink: string;
  createdAt: string;
  modifiedAt: string;
  ownerName: string;
  teamName: string;
  pictureUrl: string;
}

export async function fetchMiroBoards(
  teacherUid: string,
  queryStr: string,
  req: Request,
  res: Response
): Promise<
  | { ok: true; boards: MiroBoardSummary[] }
  | { ok: false; status: number; code: string; message: string }
> {
  const tokenCheck = await ensureFreshToken(teacherUid, req, res);
  if (!tokenCheck.ok) {
    return {
      ok: false,
      status: tokenCheck.httpStatus,
      code: tokenCheck.code,
      message: tokenCheck.message,
    };
  }

  const execute = async (accessToken: string) => {
    const url = new URL(`${MIRO_API_BASE}/boards`);
    url.searchParams.set('limit', '50');
    url.searchParams.set('sort', 'last_modified');
    if (queryStr.trim()) {
      url.searchParams.set('query', queryStr.trim().slice(0, 120));
    }
    return fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  };

  let apiRes = await execute(tokenCheck.bundle.accessToken);
  if (apiRes.status === 401) {
    const refreshed = await refreshMiroAccessToken(tokenCheck.bundle, res);
    if (refreshed) {
      apiRes = await execute(refreshed.accessToken);
    }
  }

  if (apiRes.status === 401 || apiRes.status === 403) {
    return {
      ok: false,
      status: apiRes.status,
      code: apiRes.status === 403 ? 'PERMISSION_REQUIRED' : 'TOKEN_EXPIRED',
      message:
        apiRes.status === 403
          ? 'Miro denied board access (boards:read permission required). Please reconnect and approve board access.'
          : 'Your Miro authorization expired. Please reconnect your Miro account.',
    };
  }

  if (!apiRes.ok) {
    return {
      ok: false,
      status: 502,
      code: 'SYNC_FAILED',
      message: `Miro API returned HTTP ${apiRes.status} while listing boards.`,
    };
  }

  const data = (await apiRes.json()) as {
    data?: Array<{
      id?: string;
      name?: string;
      description?: string;
      viewLink?: string;
      createdAt?: string;
      modifiedAt?: string;
      owner?: { name?: string };
      team?: { name?: string };
      picture?: { imageURL?: string };
    }>;
  };

  const boards: MiroBoardSummary[] = (data.data ?? [])
    .filter((b) => typeof b.id === 'string' && typeof b.name === 'string')
    .map((b) => ({
      id: String(b.id),
      name: String(b.name || 'Untitled Miro Board'),
      description: typeof b.description === 'string' ? b.description : '',
      viewLink:
        typeof b.viewLink === 'string' && /^https?:\/\//i.test(b.viewLink)
          ? b.viewLink
          : `https://miro.com/app/board/${encodeURIComponent(String(b.id))}/`,
      createdAt: typeof b.createdAt === 'string' ? b.createdAt : '',
      modifiedAt: typeof b.modifiedAt === 'string' ? b.modifiedAt : '',
      ownerName: typeof b.owner?.name === 'string' ? b.owner.name : '',
      teamName: typeof b.team?.name === 'string' ? b.team.name : '',
      pictureUrl:
        typeof b.picture?.imageURL === 'string' && /^https?:\/\//i.test(b.picture.imageURL)
          ? b.picture.imageURL
          : '',
    }));

  return { ok: true, boards };
}

function stripHtmlTags(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export interface NormalizedMiroItem {
  id: string;
  type: string;
  label: string;
  textContent: string;
  url: string;
  modifiedAt: string;
  createdAt: string;
  modifiedById: string;
  hash: string;
}

export interface MiroSnapshotDiff {
  hasBaseline: boolean;
  addedItems: NormalizedMiroItem[];
  modifiedItems: NormalizedMiroItem[];
  removedCount: number;
  unchangedCount: number;
}

export interface MiroBoardSnapshotResult {
  board: MiroBoardSummary;
  items: NormalizedMiroItem[];
  countsByType: Record<string, number>;
  formattedText: string;
  diffFormattedText: string;
  diff: MiroSnapshotDiff;
  limitations: string[];
  syncedAtIso: string;
  recentWebhookEventsCount: number;
}

const VALID_BOARD_ID_RE = /^[a-zA-Z0-9_=\-]{1,128}$/;

interface MiroWebhookEventRecord {
  boardId: string;
  eventType: string;
  receivedAtIso: string;
  summary: string;
}
const miroWebhookEvents: MiroWebhookEventRecord[] = [];

export function recordVerifiedMiroWebhookPayload(body: unknown): void {
  if (!body || typeof body !== 'object') return;
  const obj = body as {
    event?: { boardId?: string; type?: string; item?: { id?: string; type?: string } };
    boardId?: string;
    type?: string;
  };
  const boardId = String(obj.event?.boardId || obj.boardId || '').trim();
  const eventType = String(obj.event?.type || obj.type || 'board_event').trim();
  if (!boardId) return;

  miroWebhookEvents.unshift({
    boardId,
    eventType,
    receivedAtIso: new Date().toISOString(),
    summary: obj.event?.item?.type
      ? `${eventType} (${obj.event.item.type})`
      : eventType,
  });
  if (miroWebhookEvents.length > 100) {
    miroWebhookEvents.length = 100;
  }
}

export function getRecentMiroWebhookEvents(boardId: string): MiroWebhookEventRecord[] {
  return miroWebhookEvents.filter((e) => e.boardId === boardId).slice(0, 10);
}

export async function fetchMiroBoardSnapshot(
  teacherUid: string,
  boardId: string,
  previousItems: Array<{ id: string; hash: string }> | undefined,
  req: Request,
  res: Response
): Promise<
  | { ok: true; snapshot: MiroBoardSnapshotResult }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!VALID_BOARD_ID_RE.test(boardId)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_BOARD_ID',
      message: 'Invalid Miro board ID format.',
    };
  }

  const tokenCheck = await ensureFreshToken(teacherUid, req, res);
  if (!tokenCheck.ok) {
    return {
      ok: false,
      status: tokenCheck.httpStatus,
      code: tokenCheck.code,
      message: tokenCheck.message,
    };
  }

  let accessToken = tokenCheck.bundle.accessToken;
  const encodedId = encodeURIComponent(boardId);

  let boardRes = await fetch(`${MIRO_API_BASE}/boards/${encodedId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (boardRes.status === 401) {
    const refreshed = await refreshMiroAccessToken(tokenCheck.bundle, res);
    if (refreshed) {
      accessToken = refreshed.accessToken;
      boardRes = await fetch(`${MIRO_API_BASE}/boards/${encodedId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    }
  }

  if (boardRes.status === 401 || boardRes.status === 403) {
    return {
      ok: false,
      status: boardRes.status,
      code: boardRes.status === 403 ? 'PERMISSION_REQUIRED' : 'TOKEN_EXPIRED',
      message:
        boardRes.status === 403
          ? 'You do not have permission to read this Miro board (boards:read required).'
          : 'Miro authorization expired. Please reconnect your Miro account.',
    };
  }
  if (!boardRes.ok) {
    return {
      ok: false,
      status: 502,
      code: 'SYNC_FAILED',
      message: `Unable to retrieve Miro board metadata (HTTP ${boardRes.status}).`,
    };
  }

  const boardRaw = (await boardRes.json()) as {
    id?: string;
    name?: string;
    description?: string;
    viewLink?: string;
    createdAt?: string;
    modifiedAt?: string;
    owner?: { name?: string };
    team?: { name?: string };
    picture?: { imageURL?: string };
  };

  const board: MiroBoardSummary = {
    id: String(boardRaw.id || boardId),
    name: String(boardRaw.name || 'Untitled Miro Board'),
    description: typeof boardRaw.description === 'string' ? boardRaw.description : '',
    viewLink:
      typeof boardRaw.viewLink === 'string' && /^https?:\/\//i.test(boardRaw.viewLink)
        ? boardRaw.viewLink
        : `https://miro.com/app/board/${encodedId}/`,
    createdAt: typeof boardRaw.createdAt === 'string' ? boardRaw.createdAt : '',
    modifiedAt: typeof boardRaw.modifiedAt === 'string' ? boardRaw.modifiedAt : '',
    ownerName: typeof boardRaw.owner?.name === 'string' ? boardRaw.owner.name : '',
    teamName: typeof boardRaw.team?.name === 'string' ? boardRaw.team.name : '',
    pictureUrl:
      typeof boardRaw.picture?.imageURL === 'string' &&
      /^https?:\/\//i.test(boardRaw.picture.imageURL)
        ? boardRaw.picture.imageURL
        : '',
  };

  // Paginate up to 4 pages (200 items) via official Miro v2 items endpoint
  const rawItems: Array<Record<string, unknown>> = [];
  let cursor: string | undefined;
  for (let page = 0; page < 4; page++) {
    const itemsUrl = new URL(`${MIRO_API_BASE}/boards/${encodedId}/items`);
    itemsUrl.searchParams.set('limit', '50');
    if (cursor) itemsUrl.searchParams.set('cursor', cursor);

    const itemsRes = await fetch(itemsUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!itemsRes.ok) {
      return {
        ok: false,
        status: itemsRes.status === 403 ? 403 : 502,
        code: itemsRes.status === 403 ? 'PERMISSION_REQUIRED' : 'SYNC_FAILED',
        message: `Failed while retrieving board items from Miro (HTTP ${itemsRes.status}).`,
      };
    }

    const pageData = (await itemsRes.json()) as {
      data?: Array<Record<string, unknown>>;
      cursor?: string;
    };
    if (Array.isArray(pageData.data)) {
      rawItems.push(...pageData.data);
    }
    if (typeof pageData.cursor === 'string' && pageData.cursor.length > 0) {
      cursor = pageData.cursor;
    } else {
      break;
    }
  }

  const countsByType: Record<string, number> = {};
  const normalizedItems: NormalizedMiroItem[] = [];
  let nonTextUnsupportedCount = 0;

  for (const item of rawItems) {
    const id = String(item.id || '');
    const type = String(item.type || 'unknown');
    countsByType[type] = (countsByType[type] ?? 0) + 1;

    const dataObj =
      item.data && typeof item.data === 'object'
        ? (item.data as Record<string, unknown>)
        : {};
    const modifiedAt = typeof item.modifiedAt === 'string' ? item.modifiedAt : '';
    const createdAt = typeof item.createdAt === 'string' ? item.createdAt : '';
    const modifiedBy =
      item.modifiedBy && typeof item.modifiedBy === 'object'
        ? String((item.modifiedBy as Record<string, unknown>).id ?? '')
        : '';

    const rawContent =
      typeof dataObj.content === 'string' ? stripHtmlTags(dataObj.content) : '';
    const title = typeof dataObj.title === 'string' ? stripHtmlTags(dataObj.title) : '';
    const desc =
      typeof dataObj.description === 'string' ? stripHtmlTags(dataObj.description) : '';
    const urlField =
      typeof dataObj.url === 'string' && /^https?:\/\//i.test(dataObj.url)
        ? dataObj.url
        : typeof dataObj.documentUrl === 'string' &&
            /^https?:\/\//i.test(dataObj.documentUrl)
          ? dataObj.documentUrl
          : typeof dataObj.imageUrl === 'string' &&
              /^https?:\/\//i.test(dataObj.imageUrl)
            ? dataObj.imageUrl
            : '';

    const textParts = [title, rawContent, desc].filter((s) => s.length > 0);
    const textContent = textParts.join(' — ');

    if (!textContent && !urlField && (type === 'unsupported' || type === 'connector')) {
      nonTextUnsupportedCount++;
    }

    const shapeLabel =
      typeof dataObj.shape === 'string' ? `${type} (${dataObj.shape})` : type;
    const hash = crypto
      .createHash('sha1')
      .update(`${id}|${type}|${textContent}|${urlField}|${modifiedAt}`)
      .digest('hex')
      .slice(0, 12);

    normalizedItems.push({
      id,
      type,
      label: shapeLabel,
      textContent,
      url: urlField,
      modifiedAt,
      createdAt,
      modifiedById: modifiedBy,
      hash,
    });
  }

  // Diff against previous snapshot when provided
  const hasBaseline = Array.isArray(previousItems) && previousItems.length > 0;
  const prevMap = new Map((previousItems ?? []).map((p) => [p.id, p.hash]));
  const addedItems: NormalizedMiroItem[] = [];
  const modifiedItems: NormalizedMiroItem[] = [];
  let unchangedCount = 0;
  const currentIds = new Set<string>();

  for (const it of normalizedItems) {
    currentIds.add(it.id);
    if (!hasBaseline) continue;
    const prevHash = prevMap.get(it.id);
    if (!prevHash) {
      addedItems.push(it);
    } else if (prevHash !== it.hash) {
      modifiedItems.push(it);
    } else {
      unchangedCount++;
    }
  }
  const removedCount = hasBaseline
    ? (previousItems ?? []).filter((p) => !currentIds.has(p.id)).length
    : 0;

  const lines: string[] = [
    `Miro Board: ${board.name}`,
    board.description ? `Description: ${board.description}` : '',
    `Board URL: ${board.viewLink}`,
    `Total retrieved items: ${normalizedItems.length}`,
    '',
  ].filter(Boolean);

  for (const item of normalizedItems) {
    if (!item.textContent && !item.url) continue;
    const ts = item.modifiedAt ? ` [modified ${item.modifiedAt}]` : '';
    const ref = item.url ? ` (${item.url})` : '';
    lines.push(`- [${item.label}] ${item.textContent || 'Resource link'}${ref}${ts}`);
  }

  if (nonTextUnsupportedCount > 0) {
    lines.push(
      '',
      `Note: ${nonTextUnsupportedCount} non-text/drawing/connector item(s) exist on the board whose visual strokes are not transcribed by Miro API v2.`
    );
  }

  const diffLines: string[] = [];
  if (hasBaseline) {
    diffLines.push(
      `Changes since previous snapshot: +${addedItems.length} added, ~${modifiedItems.length} modified, -${removedCount} removed (${unchangedCount} unchanged).`
    );
    for (const a of addedItems) {
      if (a.textContent || a.url) {
        diffLines.push(`+ Added [${a.label}]: ${a.textContent || a.url}`);
      }
    }
    for (const m of modifiedItems) {
      if (m.textContent || m.url) {
        diffLines.push(`~ Updated [${m.label}]: ${m.textContent || m.url}`);
      }
    }
  }

  const recentWebhookEvents = getRecentMiroWebhookEvents(board.id);

  return {
    ok: true,
    snapshot: {
      board,
      items: normalizedItems,
      countsByType,
      formattedText: lines.join('\n').slice(0, 11500),
      diffFormattedText: diffLines.join('\n').slice(0, 11500),
      diff: {
        hasBaseline,
        addedItems,
        modifiedItems,
        removedCount,
        unchangedCount,
      },
      limitations: MIRO_API_LIMITATIONS,
      syncedAtIso: new Date().toISOString(),
      recentWebhookEventsCount: recentWebhookEvents.length,
    },
  };
}
