import crypto from 'node:crypto';

export type CaptureCapabilityType =
  | 'oauth'
  | 'rest_api'
  | 'webhooks'
  | 'board_items'
  | 'file_retrieval'
  | 'transcript_retrieval'
  | 'scheduled_sync';

export interface BackendProviderCapability {
  key: string;
  label: string;
  categoryLabel: string;
  authMode: 'firebase_independent' | 'api_key' | 'oauth' | 'webhook' | 'oauth_and_webhook';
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

function hasEnv(name: string): boolean {
  const val = process.env[name];
  return typeof val === 'string' && val.trim().length > 0;
}

export function getIntegrationCapabilitiesSnapshot(
  origin?: string
): BackendProviderCapability[] {
  const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
  const buildUrl = (p: string | null) =>
    p && normalizedOrigin ? `${normalizedOrigin}${p}` : p;

  return [
    {
      key: 'firebase_auth',
      label: 'Firebase Authentication & Cloud Firestore',
      categoryLabel: 'Core Workspace Auth (Independent)',
      authMode: 'firebase_independent',
      optional: false,
      configured: true,
      webhookConfigured: false,
      requiredEnvVars: [],
      webhookPath: null,
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: [],
      setupInstructions: [
        'Configured independently via firebase-applet-config.json.',
        'Google Sign-In for your private teacher account works without GOOGLE_OAUTH_CLIENT_ID or third-party secrets.',
      ],
      notes:
        'Core authentication and database persistence operate independently of all third-party OAuth integrations.',
    },
    {
      key: 'gemini_ai',
      label: 'Gemini AI Assistant Engine',
      categoryLabel: 'AI Analysis & Reports',
      authMode: 'api_key',
      optional: true,
      configured: hasEnv('GEMINI_API_KEY'),
      webhookConfigured: false,
      requiredEnvVars: ['GEMINI_API_KEY'],
      webhookPath: null,
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['rest_api'],
      setupInstructions: [
        'Set GEMINI_API_KEY in AI Studio Secrets or server environment.',
        'Used only on the server when you trigger Class Reports, Monthly Reports, or Activity Capture analysis.',
      ],
      notes:
        'Server-side Gemini API key used only when generating teacher-initiated reports and evidence-grounded lesson drafts.',
    },
    {
      key: 'miro',
      label: 'Miro (OAuth 2.0 & Boards API v2)',
      categoryLabel: 'Mathematics & Interactive Whiteboards',
      authMode: 'oauth_and_webhook',
      optional: true,
      configured: hasEnv('MIRO_CLIENT_ID') && hasEnv('MIRO_CLIENT_SECRET'),
      webhookConfigured:
        hasEnv('MIRO_WEBHOOK_SECRET') || hasEnv('MIRO_CLIENT_SECRET'),
      requiredEnvVars: ['MIRO_CLIENT_ID', 'MIRO_CLIENT_SECRET'],
      webhookPath: '/api/integrations/webhooks/miro',
      redirectPath: '/api/integrations/miro/callback',
      redirectUriHint: buildUrl('/api/integrations/miro/callback'),
      captureCapabilities: ['oauth', 'rest_api', 'board_items', 'webhooks', 'scheduled_sync'],
      setupInstructions: [
        'Create an app in the Miro Developer Portal (developers.miro.com).',
        'Enable the read-only scope: boards:read.',
        'Register the Redirect URI shown in the Miro setup panel.',
        'Add MIRO_CLIENT_ID and MIRO_CLIENT_SECRET to your server environment variables.',
      ],
      notes:
        'Direct board links work without credentials. Automated board listing, importing, and item snapshots activate once Miro OAuth credentials are configured.',
    },
    {
      key: 'google_workspace',
      label: 'Google Workspace & Teacher Gmail (Classroom, Docs, Meet, Drive)',
      categoryLabel: 'LMS, Docs & Video Conferencing',
      authMode: 'oauth',
      optional: true,
      configured:
        hasEnv('GOOGLE_OAUTH_CLIENT_ID') && hasEnv('GOOGLE_OAUTH_CLIENT_SECRET') && hasEnv('INTEGRATION_TOKEN_SECRET'),
      webhookConfigured: false,
      requiredEnvVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'INTEGRATION_TOKEN_SECRET'],
      webhookPath: null,
      redirectPath: '/api/integrations/google/callback',
      redirectUriHint: buildUrl('/api/integrations/google/callback'),
      captureCapabilities: [
        'oauth',
        'rest_api',
        'file_retrieval',
        'transcript_retrieval',
        'scheduled_sync',
      ],
      setupInstructions: [
        'Separate from Firebase teacher sign-in: Google Sign-In already works without these credentials.',
        'To enable teacher-owned Gmail documentation retrieval and sending, configure GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and INTEGRATION_TOKEN_SECRET on the server.',
        'Each teacher authorizes their own Google account. Gmail access is stored encrypted under that teacher UID; no shared mailbox is used.',
        'Gmail retrieval requires Gmail API enabled, OAuth consent configuration, and Google approval for restricted Gmail read scope where applicable.',
      ],
      notes:
        'Teacher-specific Gmail OAuth routes retrieve matching Gemini/Meet documentation emails and can send a connection test. Automatic report filing and scheduled polling are separate follow-on work.'
    },
    {
      key: 'youtube',
      label: 'YouTube Data API',
      categoryLabel: 'Instructional Video',
      authMode: 'api_key',
      optional: true,
      configured: hasEnv('YOUTUBE_API_KEY'),
      webhookConfigured: false,
      requiredEnvVars: ['YOUTUBE_API_KEY'],
      webhookPath: null,
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['rest_api'],
      setupInstructions: [
        'Optional: add YOUTUBE_API_KEY in your server environment to enable automated video metadata lookup.',
        'Direct video/playlist links already work without an API key.',
      ],
      notes:
        'Video links attach directly without an API key; metadata lookup requires a server-side YouTube API key.',
    },
    {
      key: 'zoom',
      label: 'Zoom Meetings & Webhooks',
      categoryLabel: 'Video Conferencing',
      authMode: 'oauth_and_webhook',
      optional: true,
      configured: hasEnv('ZOOM_CLIENT_ID') && hasEnv('ZOOM_CLIENT_SECRET'),
      webhookConfigured: hasEnv('ZOOM_WEBHOOK_SECRET_TOKEN'),
      requiredEnvVars: [
        'ZOOM_CLIENT_ID',
        'ZOOM_CLIENT_SECRET',
        'ZOOM_WEBHOOK_SECRET_TOKEN',
      ],
      webhookPath: '/api/integrations/webhooks/zoom',
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['oauth', 'rest_api', 'webhooks', 'transcript_retrieval'],
      setupInstructions: [
        'Optional: create a Zoom Marketplace OAuth / Webhook app.',
        'Set ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, and ZOOM_WEBHOOK_SECRET_TOKEN on the server.',
      ],
      notes:
        'Meeting links work immediately via Direct Link. Live meeting webhooks require Zoom credentials on the server.',
    },
    {
      key: 'microsoft',
      label: 'Microsoft Graph (Teams / OneNote)',
      categoryLabel: 'Video & Class Notebooks',
      authMode: 'oauth',
      optional: true,
      configured:
        hasEnv('MICROSOFT_CLIENT_ID') && hasEnv('MICROSOFT_CLIENT_SECRET'),
      webhookConfigured: false,
      requiredEnvVars: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
      webhookPath: null,
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['oauth', 'rest_api', 'file_retrieval'],
      setupInstructions: [
        'Optional: register an app in Microsoft Entra ID with Microsoft Graph read permissions.',
        'Set MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET on the server.',
      ],
      notes:
        'Meeting and notebook URLs work via Direct Link. Microsoft Graph API sync requires Entra ID client credentials.',
    },
    {
      key: 'canva',
      label: 'Canva Connect',
      categoryLabel: 'Design & Creativity',
      authMode: 'oauth',
      optional: true,
      configured: hasEnv('CANVA_CLIENT_ID') && hasEnv('CANVA_CLIENT_SECRET'),
      webhookConfigured: false,
      requiredEnvVars: ['CANVA_CLIENT_ID', 'CANVA_CLIENT_SECRET'],
      webhookPath: null,
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['oauth', 'rest_api', 'file_retrieval'],
      setupInstructions: [
        'Optional: register an integration in Canva Developers.',
        'Set CANVA_CLIENT_ID and CANVA_CLIENT_SECRET on the server.',
      ],
      notes:
        'Design folder links work immediately. Automated asset APIs require Canva Connect OAuth credentials.',
    },
    {
      key: 'notion',
      label: 'Notion API',
      categoryLabel: 'Curriculum & Wikis',
      authMode: 'oauth',
      optional: true,
      configured:
        hasEnv('NOTION_OAUTH_CLIENT_ID') && hasEnv('NOTION_OAUTH_CLIENT_SECRET'),
      webhookConfigured: false,
      requiredEnvVars: ['NOTION_OAUTH_CLIENT_ID', 'NOTION_OAUTH_CLIENT_SECRET'],
      webhookPath: null,
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['oauth', 'rest_api', 'file_retrieval'],
      setupInstructions: [
        'Optional: create a public integration in Notion Developers.',
        'Set NOTION_OAUTH_CLIENT_ID and NOTION_OAUTH_CLIENT_SECRET on the server.',
      ],
      notes:
        'Workspace links work immediately. Automated page reads require Notion OAuth credentials.',
    },
    {
      key: 'github',
      label: 'GitHub OAuth & Webhooks',
      categoryLabel: 'Coding & Programming',
      authMode: 'oauth_and_webhook',
      optional: true,
      configured: hasEnv('GITHUB_CLIENT_ID') && hasEnv('GITHUB_CLIENT_SECRET'),
      webhookConfigured: hasEnv('GITHUB_WEBHOOK_SECRET'),
      requiredEnvVars: [
        'GITHUB_CLIENT_ID',
        'GITHUB_CLIENT_SECRET',
        'GITHUB_WEBHOOK_SECRET',
      ],
      webhookPath: '/api/integrations/webhooks/github',
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['oauth', 'rest_api', 'webhooks'],
      setupInstructions: [
        'Optional: create a GitHub OAuth App and configure repository webhook secret.',
        'Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, and GITHUB_WEBHOOK_SECRET on the server.',
      ],
      notes:
        'Repository URLs work immediately via Direct Link. Signed push/assignment webhooks require GITHUB_WEBHOOK_SECRET.',
    },
    {
      key: 'padlet',
      label: 'Padlet Webhooks',
      categoryLabel: 'Collaboration',
      authMode: 'webhook',
      optional: true,
      configured: hasEnv('PADLET_WEBHOOK_SECRET'),
      webhookConfigured: hasEnv('PADLET_WEBHOOK_SECRET'),
      requiredEnvVars: ['PADLET_WEBHOOK_SECRET'],
      webhookPath: '/api/integrations/webhooks/padlet',
      redirectPath: null,
      redirectUriHint: null,
      captureCapabilities: ['webhooks'],
      setupInstructions: [
        'Optional: configure PADLET_WEBHOOK_SECRET on the server to verify Padlet webhook events.',
        'Padlet board links work immediately via Direct Link.',
      ],
      notes:
        'Padlet board URLs work immediately via Direct Link. Signed event delivery requires PADLET_WEBHOOK_SECRET.',
    },
  ];
}

const WEBHOOK_SECRET_ENV_MAP: Record<
  string,
  { envVar: string; fallbackEnvVar?: string; headerName: string }
> = {
  github: { envVar: 'GITHUB_WEBHOOK_SECRET', headerName: 'x-hub-signature-256' },
  zoom: { envVar: 'ZOOM_WEBHOOK_SECRET_TOKEN', headerName: 'x-zm-signature' },
  padlet: { envVar: 'PADLET_WEBHOOK_SECRET', headerName: 'x-padlet-signature' },
  miro: {
    envVar: 'MIRO_WEBHOOK_SECRET',
    fallbackEnvVar: 'MIRO_CLIENT_SECRET',
    headerName: 'x-miro-signature',
  },
};

export function isSupportedWebhookProvider(providerId: string): boolean {
  return Object.prototype.hasOwnProperty.call(WEBHOOK_SECRET_ENV_MAP, providerId);
}

export function verifyWebhookSignature(
  providerId: string,
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>
): { ok: boolean; status: number; message: string } {
  const config = WEBHOOK_SECRET_ENV_MAP[providerId];
  if (!config) {
    return {
      ok: false,
      status: 404,
      message: `No webhook handler is registered for provider "${providerId}".`,
    };
  }

  const secret =
    process.env[config.envVar]?.trim() ||
    (config.fallbackEnvVar ? process.env[config.fallbackEnvVar]?.trim() : '');

  if (!secret) {
    return {
      ok: false,
      status: 503,
      message: `Webhook receiver for ${providerId} is awaiting configuration. Set ${config.envVar} in your server environment to verify incoming events.`,
    };
  }

  const rawSigHeader = headers[config.headerName];
  const signature = Array.isArray(rawSigHeader) ? rawSigHeader[0] : rawSigHeader;
  if (!signature || typeof signature !== 'string') {
    return {
      ok: false,
      status: 401,
      message: `Missing required webhook signature header (${config.headerName}).`,
    };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
  const expectedBase64 = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('base64');
  const expectedPrefixed = `sha256=${expectedHex}`;

  const trimmedSig = signature.trim();
  const candidates = [expectedHex, expectedPrefixed, expectedBase64];
  const suppliedBuf = Buffer.from(trimmedSig);

  const matched = candidates.some((candidate) => {
    const candidateBuf = Buffer.from(candidate);
    return (
      suppliedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(suppliedBuf, candidateBuf)
    );
  });

  if (!matched) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid webhook signature.',
    };
  }

  return {
    ok: true,
    status: 200,
    message: `Verified ${providerId} webhook event.`,
  };
}
