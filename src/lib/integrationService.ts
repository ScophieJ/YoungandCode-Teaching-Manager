import { auth } from './firebase';
import type {
  CapturedActivity,
  GeneratedLessonDraftFromCapture,
  Subject,
} from '../types/teaching';

export type CaptureCapabilityType =
  | 'oauth'
  | 'rest_api'
  | 'webhooks'
  | 'board_items'
  | 'file_retrieval'
  | 'transcript_retrieval'
  | 'scheduled_sync';

export interface ServerIntegrationCapability {
  key: string;
  label: string;
  categoryLabel: string;
  authMode:
    | 'firebase_independent'
    | 'api_key'
    | 'oauth'
    | 'webhook'
    | 'oauth_and_webhook';
  optional: boolean;
  configured: boolean;
  webhookConfigured: boolean;
  requiredEnvVars: string[];
  webhookPath: string | null;
  redirectPath: string | null;
  redirectUriHint: string | null;
  captureCapabilities: CaptureCapabilityType[];
  setupInstructions: string[];
  notes: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchServerIntegrationCapabilities(): Promise<
  ServerIntegrationCapability[]
> {
  const user = auth.currentUser;
  if (!user) return [];

  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/capabilities', {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    throw new Error('Unable to inspect backend integration capabilities.');
  }

  const data = (await res.json()) as {
    capabilities?: ServerIntegrationCapability[];
  };
  return Array.isArray(data.capabilities) ? data.capabilities : [];
}

// --- Miro Official OAuth & Boards API v2 Client Helpers ---

export type MiroConnectionState =
  | 'awaiting_credentials'
  | 'not_connected'
  | 'connected'
  | 'permission_required';

export interface MiroStatusPayload {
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

export interface MiroBoardSnapshotResult {
  board: MiroBoardSummary;
  items: NormalizedMiroItem[];
  countsByType: Record<string, number>;
  formattedText: string;
  diffFormattedText: string;
  diff: {
    hasBaseline: boolean;
    addedItems: NormalizedMiroItem[];
    modifiedItems: NormalizedMiroItem[];
    removedCount: number;
    unchangedCount: number;
  };
  limitations: string[];
  syncedAtIso: string;
  recentWebhookEventsCount: number;
}

export async function fetchMiroStatus(): Promise<MiroStatusPayload> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/miro/status', {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  const data = (await res.json()) as MiroStatusPayload & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to inspect Miro connection status.');
  }
  return data;
}

export async function connectMiroViaPopup(): Promise<{
  ok: boolean;
  message: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/miro/auth-url', {
    method: 'POST',
    headers,
    credentials: 'include',
  });
  const data = (await res.json()) as {
    authUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.authUrl) {
    throw new Error(data.error || 'Unable to start Miro OAuth flow.');
  }

  return new Promise((resolve, reject) => {
    const width = 620;
    const height = 720;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

    const popup = window.open(
      data.authUrl,
      'youngandcode_miro_oauth',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      reject(
        new Error(
          'Popup was blocked by your browser. Please allow popups for this workspace and try again.'
        )
      );
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollClosed);
      window.clearTimeout(timeoutId);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as {
        type?: string;
        ok?: boolean;
        message?: string;
      } | null;
      if (!msg || msg.type !== 'YC_MIRO_OAUTH_RESULT') return;
      settled = true;
      cleanup();
      resolve({
        ok: Boolean(msg.ok),
        message:
          msg.message ||
          (msg.ok ? 'Connected to Miro.' : 'Miro authorization did not complete.'),
      });
    };

    const pollClosed = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        resolve({
          ok: false,
          message: 'Miro authorization window was closed.',
        });
      }
    }, 500);

    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({
          ok: false,
          message: 'Miro authorization timed out.',
        });
      }
    }, 180_000);

    window.addEventListener('message', onMessage);
  });
}

export async function disconnectMiroAccount(): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/miro/disconnect', {
    method: 'POST',
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to disconnect Miro.');
  }
}

export async function fetchMiroBoards(queryStr = ''): Promise<MiroBoardSummary[]> {
  const headers = await getAuthHeaders();
  const url = new URL('/api/integrations/miro/boards', window.location.origin);
  if (queryStr.trim()) url.searchParams.set('query', queryStr.trim());
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as {
    boards?: MiroBoardSummary[];
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const err = new Error(data.error || 'Unable to load Miro boards.');
    (err as Error & { code?: string }).code = data.code;
    throw err;
  }
  return Array.isArray(data.boards) ? data.boards : [];
}

export async function fetchMiroBoardSnapshot(
  boardId: string,
  previousItems?: Array<{ id: string; hash: string }>
): Promise<MiroBoardSnapshotResult> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `/api/integrations/miro/boards/${encodeURIComponent(boardId)}/snapshot`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ previousItems }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    snapshot?: MiroBoardSnapshotResult;
    error?: string;
    code?: string;
  };
  if (!res.ok || !data.snapshot) {
    const err = new Error(data.error || 'Unable to retrieve Miro board content.');
    (err as Error & { code?: string }).code = data.code;
    throw err;
  }
  return data.snapshot;
}

// --- Teacher-owned Gmail documentation connection ---

export interface GmailConnectionStatus {
  configured: boolean;
  connected: boolean;
  email: string;
  connectedAtIso: string;
  requiredEnvVars: string[];
  scopes: string[];
}

export interface GeminiDocumentationEmail {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  receivedAt: string;
  snippet: string;
  body: string;
}

export async function fetchGmailConnectionStatus(): Promise<GmailConnectionStatus> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/gmail/status', { headers });
  const data = await res.json() as GmailConnectionStatus & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Unable to check Gmail connection.');
  return data;
}

export async function connectGmailViaPopup(): Promise<{ ok: boolean; message: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/gmail/auth-url', { method: 'POST', headers });
  const data = await res.json() as { authUrl?: string; error?: string };
  if (!res.ok || !data.authUrl) throw new Error(data.error || 'Unable to start Google authorization.');
  return new Promise((resolve) => {
    const popup = window.open(data.authUrl, 'zetahub_gmail_oauth', 'width=620,height=720,resizable=yes,scrollbars=yes');
    if (!popup) {
      resolve({ ok: false, message: 'Your browser blocked the Google sign-in popup. Allow popups and try again.' });
      return;
    }
    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollClosed);
      window.clearTimeout(timeoutId);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as { type?: string; ok?: boolean; message?: string } | null;
      if (!msg || msg.type !== 'zetahub-gmail-oauth') return;
      settled = true;
      cleanup();
      resolve({ ok: Boolean(msg.ok), message: msg.message || (msg.ok ? 'Gmail connected.' : 'Gmail connection failed.') });
    };
    const pollClosed = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        resolve({ ok: false, message: 'Google authorization window was closed.' });
      }
    }, 500);
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({ ok: false, message: 'Google authorization timed out.' });
      }
    }, 180_000);
    window.addEventListener('message', onMessage);
  });
}

export async function disconnectGmailAccount(): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/gmail/disconnect', { method: 'POST', headers });
  const data = await res.json().catch(() => ({})) as { error?: string };
  if (!res.ok) throw new Error(data.error || 'Unable to disconnect Gmail.');
}

export async function fetchGeminiDocumentationEmails(): Promise<{ email: string; messages: GeminiDocumentationEmail[] }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/gmail/documentation', { headers });
  const data = await res.json() as { email?: string; messages?: GeminiDocumentationEmail[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'Unable to retrieve Gemini documentation emails.');
  return { email: data.email || '', messages: Array.isArray(data.messages) ? data.messages : [] };
}

export async function sendGmailReportEmail(subject: string, bodyText: string): Promise<{ sent: boolean; email: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/gmail/send', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject, bodyText }),
  });
  const data = await res.json() as { sent?: boolean; email?: string; error?: string };
  if (!res.ok) throw new Error(data.error || 'Unable to email this daily report.');
  return { sent: Boolean(data.sent), email: data.email || '' };
}

export async function sendGmailConnectionTest(): Promise<{ sent: boolean; email: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/integrations/gmail/send-test', { method: 'POST', headers });
  const data = await res.json() as { sent?: boolean; email?: string; error?: string };
  if (!res.ok) throw new Error(data.error || 'Unable to send Gmail test email.');
  return { sent: Boolean(data.sent), email: data.email || '' };
}

// --- Gemini AI Analysis of Captured Teaching Activities ---

export async function analyzeCapturedActivitiesWithGemini(input: {
  studentName: string;
  subject: Subject;
  topic: string;
  sessionDate: string;
  durationMinutes?: number;
  activities: CapturedActivity[];
}): Promise<GeneratedLessonDraftFromCapture> {
  const headers = await getAuthHeaders();
  const included = input.activities.filter((a) => a.includedInDraft);

  const res = await fetch('/api/ai/analyze-captured-activity', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      studentName: input.studentName,
      subject: input.subject,
      topic: input.topic,
      sessionDate: input.sessionDate,
      durationMinutes: input.durationMinutes ?? 45,
      activities: included.map((a) => ({
        providerId: a.providerId,
        sourceType: a.sourceType,
        capturePhase: a.capturePhase,
        sourceTitle: a.sourceTitle,
        capturedAtIso: a.capturedAtIso,
        metadataSummary: a.metadataSummary ?? '',
        content: a.content,
      })),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    draft?: GeneratedLessonDraftFromCapture;
    error?: string;
  };
  if (!res.ok || !data.draft) {
    throw new Error(
      data.error || 'Unable to analyze collected teaching activities right now.'
    );
  }
  return data.draft;
}
