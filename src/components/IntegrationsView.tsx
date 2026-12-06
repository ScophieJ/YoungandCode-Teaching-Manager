import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Pin,
  PinOff,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings2,
  ShieldCheck,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  IntegrationCategory,
  IntegrationConnectionStatus,
  IntegrationMethod,
  type IntegrationAccentColor,
  type IntegrationResource,
  type LessonPlan,
  type Student,
  type Subject,
  type TeacherIntegration,
} from '../types/teaching';
import {
  createIntegration,
  deleteIntegration,
  sanitizeHttpUrl,
  updateIntegration,
} from '../lib/firestoreService';
import {
  ACCENT_COLOR_OPTIONS,
  CUSTOM_ICON_OPTIONS,
  formatIntegrationMethodLabel,
  formatIntegrationStatusLabel,
  getIntegrationCategoryMeta,
  INTEGRATION_CATALOG,
  INTEGRATION_CATEGORIES,
  INTEGRATION_METHOD_META,
  type IntegrationProviderDefinition,
} from '../lib/integrationCatalog';
import {
  fetchMiroStatus,
  fetchServerIntegrationCapabilities,
  type MiroStatusPayload,
  type ServerIntegrationCapability,
} from '../lib/integrationService';
import {
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  getIntegrationMethodBadgeClass,
  getIntegrationStatusClass,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  TAB_STRIP_CLASS,
} from '../lib/uiTokens';
import { ConfirmDialog } from './ConfirmDialog';
import { IntegrationIcon } from './IntegrationIcon';
import { MiroWorkspacePanel } from './MiroWorkspacePanel';

type IntegrationsSubTab = 'catalog' | 'miro' | 'config';

interface IntegrationsViewProps {
  teacherId: string;
  students: Student[];
  lessonPlans: LessonPlan[];
  integrations: TeacherIntegration[];
  integrationResources: IntegrationResource[];
  loading: boolean;
  initialSubTab?: IntegrationsSubTab | null;
  onClearInitialSubTab?: () => void;
  onStartClassWithBoard?: (opts: {
    studentId: string;
    subject: Subject;
    topic?: string;
    lessonPlanId?: string;
  }) => void;
}

interface CustomAppFormState {
  id: string | null;
  name: string;
  description: string;
  category: IntegrationCategory;
  iconKey: string;
  accentColor: IntegrationAccentColor;
  websiteUrl: string;
  loginUrl: string;
  apiDocsUrl: string;
  integrationMethod: IntegrationMethod;
  usageNotes: string;
  permissionsSummary: string;
  pinnedToQuickLaunch: boolean;
}

const DEFAULT_CUSTOM_FORM: CustomAppFormState = {
  id: null,
  name: '',
  description: '',
  category: IntegrationCategory.OTHER,
  iconKey: 'globe',
  accentColor: 'blue',
  websiteUrl: '',
  loginUrl: '',
  apiDocsUrl: '',
  integrationMethod: IntegrationMethod.DIRECT_LINK,
  usageNotes: '',
  permissionsSummary: '',
  pinnedToQuickLaunch: true,
};

function formatCaptureCapLabel(cap: string): string {
  switch (cap) {
    case 'oauth':
      return 'OAuth 2.0';
    case 'rest_api':
      return 'REST API';
    case 'webhooks':
      return 'Webhooks';
    case 'board_items':
      return 'Board Items';
    case 'file_retrieval':
      return 'File Retrieval';
    case 'transcript_retrieval':
      return 'Transcripts';
    case 'scheduled_sync':
      return 'Scheduled Sync';
    default:
      return cap;
  }
}

export function IntegrationsView({
  teacherId,
  students,
  lessonPlans,
  integrations,
  integrationResources,
  loading,
  initialSubTab,
  onClearInitialSubTab,
  onStartClassWithBoard,
}: IntegrationsViewProps) {
  const [subTab, setSubTab] = useState<IntegrationsSubTab>('catalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IntegrationCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'connected' | 'available'>('all');

  const [capabilities, setCapabilities] = useState<ServerIntegrationCapability[]>([]);
  const [loadingCaps, setLoadingCaps] = useState(true);
  const [capsError, setCapsError] = useState<string | null>(null);
  const [miroStatus, setMiroStatus] = useState<MiroStatusPayload | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Connect / Manage Catalog Provider modal
  const [configTarget, setConfigTarget] = useState<{
    def: IntegrationProviderDefinition;
    existing: TeacherIntegration | null;
  } | null>(null);
  const [cfgMethod, setCfgMethod] = useState<IntegrationMethod>(IntegrationMethod.DIRECT_LINK);
  const [cfgWebsiteUrl, setCfgWebsiteUrl] = useState('');
  const [cfgLoginUrl, setCfgLoginUrl] = useState('');
  const [cfgUsageNotes, setCfgUsageNotes] = useState('');
  const [cfgPinned, setCfgPinned] = useState(true);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgError, setCfgError] = useState<string | null>(null);

  // Custom Integration Add / Edit Modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customForm, setCustomForm] = useState<CustomAppFormState>(DEFAULT_CUSTOM_FORM);
  const [savingCustom, setSavingCustom] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  // Confirm delete custom integration
  const [deleteTarget, setDeleteTarget] = useState<TeacherIntegration | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onClearInitialSubTab?.();
    }
  }, [initialSubTab, onClearInitialSubTab]);

  const loadCapabilities = useCallback(async () => {
    setLoadingCaps(true);
    setCapsError(null);
    try {
      const [caps, miro] = await Promise.all([
        fetchServerIntegrationCapabilities(),
        fetchMiroStatus().catch(() => null),
      ]);
      setCapabilities(caps);
      setMiroStatus(miro);
    } catch (err) {
      setCapsError(
        err instanceof Error
          ? err.message
          : 'Unable to load backend integration capabilities.'
      );
    } finally {
      setLoadingCaps(false);
    }
  }, []);

  useEffect(() => {
    void loadCapabilities();
  }, [loadCapabilities]);

  const capabilityByKey = useMemo(() => {
    const map = new Map<string, ServerIntegrationCapability>();
    for (const c of capabilities) {
      map.set(c.key, c);
    }
    return map;
  }, [capabilities]);

  const integrationByCatalogId = useMemo(() => {
    const map = new Map<string, TeacherIntegration>();
    for (const item of integrations) {
      if (!item.isCustom) {
        map.set(item.catalogId, item);
      }
    }
    return map;
  }, [integrations]);

  const customIntegrations = useMemo(
    () =>
      integrations
        .filter((i) => i.isCustom)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [integrations]
  );

  // Summary metrics
  const connectedCount = useMemo(() => {
    let count = integrations.filter(
      (i) => i.status === IntegrationConnectionStatus.CONNECTED
    ).length;
    if (
      miroStatus?.connected &&
      integrationByCatalogId.get('miro')?.status !== IntegrationConnectionStatus.CONNECTED
    ) {
      count += 1;
    }
    return count;
  }, [integrations, miroStatus?.connected, integrationByCatalogId]);

  const pinnedCount = useMemo(
    () =>
      integrations.filter(
        (i) =>
          i.status === IntegrationConnectionStatus.CONNECTED &&
          i.pinnedToQuickLaunch
      ).length,
    [integrations]
  );

  const normalizedSearch = search.trim().toLowerCase();

  const filteredCatalog = useMemo(() => {
    return INTEGRATION_CATALOG.filter((def) => {
      if (categoryFilter !== 'all' && def.category !== categoryFilter) return false;
      const existing = integrationByCatalogId.get(def.catalogId) ?? null;
      const isLiveOAuthMiro = def.catalogId === 'miro' && Boolean(miroStatus?.connected);
      const isConnected =
        existing?.status === IntegrationConnectionStatus.CONNECTED || isLiveOAuthMiro;

      if (statusFilter === 'connected' && !isConnected) return false;
      if (statusFilter === 'available' && isConnected) return false;

      if (normalizedSearch) {
        const haystack = [
          def.name,
          def.providerVendor,
          def.shortTagline,
          def.description,
          getIntegrationCategoryMeta(def.category).label,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [
    categoryFilter,
    statusFilter,
    normalizedSearch,
    integrationByCatalogId,
    miroStatus?.connected,
  ]);

  const filteredCustom = useMemo(() => {
    return customIntegrations.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      const isConnected = item.status === IntegrationConnectionStatus.CONNECTED;
      if (statusFilter === 'connected' && !isConnected) return false;
      if (statusFilter === 'available' && isConnected) return false;

      if (normalizedSearch) {
        const haystack = [
          item.name,
          item.description ?? '',
          item.usageNotes ?? '',
          getIntegrationCategoryMeta(item.category).label,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [customIntegrations, categoryFilter, statusFilter, normalizedSearch]);

  const openCatalogConfig = (def: IntegrationProviderDefinition) => {
    const existing = integrationByCatalogId.get(def.catalogId) ?? null;
    setConfigTarget({ def, existing });
    setCfgMethod(existing?.integrationMethod ?? def.defaultMethod);
    setCfgWebsiteUrl(existing?.websiteUrl ?? def.defaultWebsiteUrl);
    setCfgLoginUrl(existing?.loginUrl ?? def.defaultLoginUrl);
    setCfgUsageNotes(existing?.usageNotes ?? '');
    setCfgPinned(existing?.pinnedToQuickLaunch ?? true);
    setCfgError(null);
  };

  const handleSaveCatalogConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configTarget) return;
    setCfgError(null);

    const { def, existing } = configTarget;
    const serverCap = def.serverCapabilityKey
      ? capabilityByKey.get(def.serverCapabilityKey)
      : undefined;

    if (cfgWebsiteUrl.trim() && !sanitizeHttpUrl(cfgWebsiteUrl)) {
      setCfgError('Website URL must start with https:// or http://');
      return;
    }
    if (cfgLoginUrl.trim() && !sanitizeHttpUrl(cfgLoginUrl)) {
      setCfgError('Login or launch URL must start with https:// or http://');
      return;
    }

    if (
      cfgMethod === IntegrationMethod.DIRECT_LINK &&
      !cfgWebsiteUrl.trim() &&
      !cfgLoginUrl.trim()
    ) {
      setCfgError('Provide a Website or Workspace URL for Direct Link access.');
      return;
    }

    // Honest status check: never mark OAuth/API as Connected unless backend credentials exist
    let targetStatus = IntegrationConnectionStatus.CONNECTED;
    if (
      (cfgMethod === IntegrationMethod.OAUTH ||
        cfgMethod === IntegrationMethod.API ||
        cfgMethod === IntegrationMethod.WEBHOOK) &&
      serverCap &&
      !serverCap.configured &&
      !serverCap.webhookConfigured
    ) {
      targetStatus = IntegrationConnectionStatus.CONFIGURATION_REQUIRED;
    }

    setSavingCfg(true);
    try {
      if (existing) {
        await updateIntegration(existing.id, {
          websiteUrl: cfgWebsiteUrl.trim(),
          loginUrl: cfgLoginUrl.trim(),
          integrationMethod: cfgMethod,
          usageNotes: cfgUsageNotes.trim(),
          pinnedToQuickLaunch: cfgPinned,
          status: targetStatus,
          ...(targetStatus === IntegrationConnectionStatus.CONNECTED &&
          !existing.connectedAtIso
            ? { connectedAtIso: new Date().toISOString() }
            : {}),
        });
      } else {
        await createIntegration(teacherId, {
          catalogId: def.catalogId,
          isCustom: false,
          name: def.name,
          description: def.description,
          category: def.category,
          iconKey: def.iconKey,
          accentColor: def.accentColor,
          websiteUrl: cfgWebsiteUrl.trim(),
          loginUrl: cfgLoginUrl.trim(),
          apiDocsUrl: def.apiDocsUrl,
          integrationMethod: cfgMethod,
          supportedMethods: def.supportedMethods,
          status: targetStatus,
          usageNotes: cfgUsageNotes.trim(),
          permissionsSummary: def.requestedPermissions.join(' · '),
          pinnedToQuickLaunch: cfgPinned,
        });
      }

      setNotice(
        targetStatus === IntegrationConnectionStatus.CONNECTED
          ? `${def.name} connected via ${formatIntegrationMethodLabel(cfgMethod)}.`
          : `${def.name} saved as Config Required until server credentials (${serverCap?.requiredEnvVars.join(', ') || 'backend keys'}) are added.`
      );
      setConfigTarget(null);
    } catch (err) {
      setCfgError(
        err instanceof Error ? err.message : 'Unable to save integration configuration.'
      );
    } finally {
      setSavingCfg(false);
    }
  };

  const handleDisconnect = async (integration: TeacherIntegration) => {
    setActionError(null);
    setNotice(null);
    try {
      await updateIntegration(integration.id, {
        status: IntegrationConnectionStatus.DISCONNECTED,
      });
      setNotice(`Disconnected ${integration.name}. Your saved notes and URL remain stored.`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to disconnect integration.'
      );
    }
  };

  const handleTogglePin = async (integration: TeacherIntegration) => {
    setActionError(null);
    try {
      await updateIntegration(integration.id, {
        pinnedToQuickLaunch: !integration.pinnedToQuickLaunch,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update Quick Launch pin.'
      );
    }
  };

  const openAddCustom = () => {
    setCustomForm(DEFAULT_CUSTOM_FORM);
    setCustomError(null);
    setCustomModalOpen(true);
  };

  const openEditCustom = (item: TeacherIntegration) => {
    setCustomForm({
      id: item.id,
      name: item.name,
      description: item.description ?? '',
      category: item.category,
      iconKey: item.iconKey || 'globe',
      accentColor: item.accentColor || 'blue',
      websiteUrl: item.websiteUrl ?? '',
      loginUrl: item.loginUrl ?? '',
      apiDocsUrl: item.apiDocsUrl ?? '',
      integrationMethod: item.integrationMethod,
      usageNotes: item.usageNotes ?? '',
      permissionsSummary: item.permissionsSummary ?? '',
      pinnedToQuickLaunch: Boolean(item.pinnedToQuickLaunch),
    });
    setCustomError(null);
    setCustomModalOpen(true);
  };

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);

    if (!customForm.name.trim()) {
      setCustomError('Application name is required.');
      return;
    }
    if (customForm.websiteUrl.trim() && !sanitizeHttpUrl(customForm.websiteUrl)) {
      setCustomError('Website URL must start with https:// or http://');
      return;
    }
    if (customForm.loginUrl.trim() && !sanitizeHttpUrl(customForm.loginUrl)) {
      setCustomError('Login URL must start with https:// or http://');
      return;
    }
    if (customForm.apiDocsUrl.trim() && !sanitizeHttpUrl(customForm.apiDocsUrl)) {
      setCustomError('API documentation URL must start with https:// or http://');
      return;
    }

    setSavingCustom(true);
    try {
      if (customForm.id) {
        await updateIntegration(customForm.id, {
          name: customForm.name.trim(),
          description: customForm.description.trim(),
          category: customForm.category,
          iconKey: customForm.iconKey,
          accentColor: customForm.accentColor,
          websiteUrl: customForm.websiteUrl.trim(),
          loginUrl: customForm.loginUrl.trim(),
          apiDocsUrl: customForm.apiDocsUrl.trim(),
          integrationMethod: customForm.integrationMethod,
          supportedMethods: [customForm.integrationMethod],
          usageNotes: customForm.usageNotes.trim(),
          permissionsSummary: customForm.permissionsSummary.trim(),
          pinnedToQuickLaunch: customForm.pinnedToQuickLaunch,
          status: IntegrationConnectionStatus.CONNECTED,
        });
        setNotice(`Updated custom integration "${customForm.name.trim()}".`);
      } else {
        await createIntegration(teacherId, {
          catalogId: `custom_${Date.now()}`,
          isCustom: true,
          name: customForm.name.trim(),
          description: customForm.description.trim(),
          category: customForm.category,
          iconKey: customForm.iconKey,
          accentColor: customForm.accentColor,
          websiteUrl: customForm.websiteUrl.trim(),
          loginUrl: customForm.loginUrl.trim(),
          apiDocsUrl: customForm.apiDocsUrl.trim(),
          integrationMethod: customForm.integrationMethod,
          supportedMethods: [customForm.integrationMethod],
          status: IntegrationConnectionStatus.CONNECTED,
          usageNotes: customForm.usageNotes.trim(),
          permissionsSummary:
            customForm.permissionsSummary.trim() ||
            'Custom teacher-managed tool link',
          pinnedToQuickLaunch: customForm.pinnedToQuickLaunch,
        });
        setNotice(`Added custom application "${customForm.name.trim()}".`);
      }
      setCustomModalOpen(false);
    } catch (err) {
      setCustomError(
        err instanceof Error ? err.message : 'Unable to save custom integration.'
      );
    } finally {
      setSavingCustom(false);
    }
  };

  const handleConfirmDeleteCustom = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      const removedName = deleteTarget.name;
      await deleteIntegration(deleteTarget.id);
      setDeleteTarget(null);
      setNotice(`Removed custom integration "${removedName}".`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete custom integration.'
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard limitations
    }
  };

  const coreAuthCapability = capabilities.find(
    (c) => c.authMode === 'firebase_independent'
  );
  const optionalCapabilities = capabilities.filter(
    (c) => c.authMode !== 'firebase_independent'
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#4C1D95] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#6D28D9]/25">
            <Plug className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Integrations Hub
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Connect teaching apps, configure Miro OAuth &amp; board sync, add custom tools, and inspect optional backend APIs.
            </p>
          </div>
        </div>

        <div className="flex flex-col min-[380px]:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('miro')}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[44px] sm:min-h-[40px] text-sm font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border border-amber-200/90 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/25 rounded-xl transition-colors whitespace-nowrap"
          >
            <Layers className="w-4 h-4" />
            Miro Integration
          </button>
          <button
            type="button"
            onClick={openAddCustom}
            className={`${PRIMARY_BTN_CLASS}`}
          >
            <Plus className="w-4 h-4" />
            Add Custom App
          </button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className={`${TAB_STRIP_CLASS} max-w-full`}>
        {(
          [
            {
              id: 'catalog' as const,
              label: `Catalog & Connected (${connectedCount})`,
              icon: Plug,
            },
            {
              id: 'miro' as const,
              label: `Miro Whiteboard${miroStatus?.connected ? ' · Connected' : ''}`,
              icon: Layers,
            },
            {
              id: 'config' as const,
              label: 'Configuration & Architecture',
              icon: Server,
            },
          ]
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] sm:min-h-[36px] text-xs sm:text-sm font-medium rounded-xl transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#6D28D9] text-white shadow-xs shadow-[#6D28D9]/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className={`${ICON_BTN_MOBILE_CLASS} text-emerald-700 dark:text-emerald-300 hover:opacity-80 shrink-0`}
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* SUB-TAB 1: CATALOG & CONNECTED APPS */}
      {subTab === 'catalog' && (
        <div className="space-y-6">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className={`${ELEVATED_CARD_CLASS} p-4`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Connected Tools
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {connectedCount}
              </p>
            </div>
            <div className={`${ELEVATED_CARD_CLASS} p-4`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pinned Quick Launch
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD] mt-1">
                {pinnedCount}
              </p>
            </div>
            <div className={`${ELEVATED_CARD_CLASS} p-4`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Custom Applications
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400 mt-1">
                {customIntegrations.length}
              </p>
            </div>
            <div className={`${ELEVATED_CARD_CLASS} p-4`}>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Linked Student Boards
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#F97316] dark:text-[#FDBA74] mt-1">
                {integrationResources.length}
              </p>
            </div>
          </div>

          {/* Search & Category Filters */}
          <div className={`${CARD_CLASS} p-4 space-y-3`}>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Miro, Google Docs, Zoom, Notion, custom tools..."
                  aria-label="Search integrations"
                  className={`${FILTER_INPUT_CLASS} pl-9`}
                />
              </div>

              <div className="md:col-span-4">
                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'all' | IntegrationCategory)
                  }
                  aria-label="Filter integrations by category"
                  className={FILTER_INPUT_CLASS}
                >
                  <option value="all">All Categories ({INTEGRATION_CATEGORIES.length})</option>
                  {INTEGRATION_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0E1629] rounded-xl border border-slate-200/60 dark:border-slate-800 overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'connected', label: 'Connected' },
                    { id: 'available', label: 'Available' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`flex-1 min-h-[40px] sm:min-h-[32px] px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === st.id
                        ? 'bg-white dark:bg-[#1B2847] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Custom Integrations Section (when any exist matching filter) */}
          {filteredCustom.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Your Custom Applications ({filteredCustom.length})
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCustom.map((item) => {
                  const catMeta = getIntegrationCategoryMeta(item.category);
                  const launchUrl = item.loginUrl || item.websiteUrl;
                  return (
                    <div
                      key={item.id}
                      className={`${ELEVATED_CARD_CLASS} p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#6D28D9]/40 dark:hover:border-[#A78BFA]/40 transition-all`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <IntegrationIcon
                              iconKey={item.iconKey}
                              accentColor={item.accentColor}
                            />
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {item.name}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {catMeta.shortLabel} · Custom App
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${getIntegrationStatusClass(
                              item.status
                            )}`}
                          >
                            {formatIntegrationStatusLabel(item.status)}
                          </span>
                        </div>

                        {item.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {item.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getIntegrationMethodBadgeClass(
                              item.integrationMethod
                            )}`}
                          >
                            {formatIntegrationMethodLabel(item.integrationMethod)}
                          </span>
                          {item.pinnedToQuickLaunch && (
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#DDD6FE] border border-[#6D28D9]/25 dark:border-[#A78BFA]/30">
                              Quick Launch
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        {launchUrl && (
                          <a
                            href={launchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors"
                          >
                            Open
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(item)}
                          className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 dark:text-slate-400 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] border border-slate-200 dark:border-slate-700`}
                          title={
                            item.pinnedToQuickLaunch
                              ? 'Unpin from Quick Launch'
                              : 'Pin to Quick Launch'
                          }
                          aria-label={
                            item.pinnedToQuickLaunch
                              ? 'Unpin from Quick Launch'
                              : 'Pin to Quick Launch'
                          }
                        >
                          {item.pinnedToQuickLaunch ? (
                            <PinOff className="w-3.5 h-3.5" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCustom(item)}
                          className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700`}
                          aria-label={`Edit ${item.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700`}
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Built-In Extensible Catalog */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Teaching Applications Catalog ({filteredCatalog.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct Link tools connect immediately. OAuth &amp; API apps initialize only when server credentials exist.
              </p>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="h-44 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
                <div className="h-44 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
                <div className="h-44 bg-slate-100 dark:bg-slate-800 rounded-2xl animate-pulse" />
              </div>
            ) : filteredCatalog.length === 0 ? (
              <div className={`${CARD_CLASS} p-10 text-center`}>
                <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">
                  No integrations match your current search or category filter.
                </p>
                <button
                  type="button"
                  onClick={openAddCustom}
                  className={`${PRIMARY_BTN_CLASS} inline-flex items-center gap-2 px-4 py-2 text-sm`}
                >
                  <Plus className="w-4 h-4" />
                  Add Custom Application
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCatalog.map((def) => {
                  const existing = integrationByCatalogId.get(def.catalogId) ?? null;
                  const serverCap = def.serverCapabilityKey
                    ? capabilityByKey.get(def.serverCapabilityKey)
                    : undefined;
                  const catMeta = getIntegrationCategoryMeta(def.category);

                  const isMiro = def.catalogId === 'miro';
                  const isGemini = def.catalogId === 'gemini_ai';
                  const isLiveConnected =
                    (isMiro && Boolean(miroStatus?.connected)) ||
                    (isGemini && Boolean(serverCap?.configured)) ||
                    existing?.status === IntegrationConnectionStatus.CONNECTED;

                  const badgeInfo = (() => {
                    if (isMiro && miroStatus?.connected) {
                      return {
                        label: 'OAuth Connected',
                        className:
                          'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
                      };
                    }
                    if (isGemini) {
                      return serverCap?.configured
                        ? {
                            label: 'Server API Ready',
                            className:
                              'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
                          }
                        : {
                            label: 'Awaiting Credentials',
                            className:
                              'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
                          };
                    }
                    if (existing) {
                      return {
                        label: formatIntegrationStatusLabel(existing.status),
                        className: getIntegrationStatusClass(existing.status),
                      };
                    }
                    return {
                      label: 'Not Connected',
                      className:
                        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                    };
                  })();

                  const launchUrl =
                    existing?.loginUrl || existing?.websiteUrl || def.defaultWebsiteUrl;

                  return (
                    <div
                      key={def.catalogId}
                      className={`${ELEVATED_CARD_CLASS} p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#6D28D9]/40 dark:hover:border-[#A78BFA]/40 transition-all`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <IntegrationIcon
                              iconKey={def.iconKey}
                              accentColor={def.accentColor}
                            />
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {def.name}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {catMeta.shortLabel}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${badgeInfo.className}`}
                          >
                            {badgeInfo.label}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                          {def.shortTagline} — {def.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getIntegrationMethodBadgeClass(
                              existing?.integrationMethod ?? def.defaultMethod
                            )}`}
                          >
                            {formatIntegrationMethodLabel(
                              existing?.integrationMethod ?? def.defaultMethod
                            )}
                          </span>
                          {serverCap && !serverCap.configured && !isGemini && (
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/25">
                              API Keys Optional
                            </span>
                          )}
                          {existing?.pinnedToQuickLaunch &&
                            existing.status === IntegrationConnectionStatus.CONNECTED && (
                              <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#DDD6FE] border border-[#6D28D9]/25 dark:border-[#A78BFA]/30">
                                Quick Launch
                              </span>
                            )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        {isMiro ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setSubTab('miro')}
                              className="flex-1 min-h-[40px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 rounded-lg transition-colors"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              {miroStatus?.connected
                                ? 'Manage Boards & Sync'
                                : 'Open Miro Setup'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openCatalogConfig(def)}
                              className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700`}
                              title="Direct Link settings"
                              aria-label="Direct Link settings"
                            >
                              <Settings2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : isGemini ? (
                          <button
                            type="button"
                            onClick={() => setSubTab('config')}
                            className="flex-1 min-h-[40px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-500/15 hover:bg-violet-100 dark:hover:bg-violet-500/25 border border-violet-200 dark:border-violet-500/30 rounded-lg transition-colors"
                          >
                            <Server className="w-3.5 h-3.5" />
                            View Server Config
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openCatalogConfig(def)}
                              className={`flex-1 min-h-[40px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                                isLiveConnected
                                  ? 'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                                  : 'text-white bg-[#6D28D9] hover:bg-[#5B21B6]'
                              }`}
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              {isLiveConnected ? 'Manage' : 'Connect'}
                            </button>

                            {isLiveConnected && launchUrl && (
                              <a
                                href={launchUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[40px] sm:min-h-[34px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#6D28D9] dark:text-[#DDD6FE] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 hover:bg-[#EDE9FE] dark:hover:bg-[#6D28D9]/30 rounded-lg"
                              >
                                Open
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}

                            {existing &&
                              existing.status === IntegrationConnectionStatus.CONNECTED && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePin(existing)}
                                    className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 dark:text-slate-400 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] border border-slate-200 dark:border-slate-700`}
                                    title={
                                      existing.pinnedToQuickLaunch
                                        ? 'Unpin from Quick Launch'
                                        : 'Pin to Quick Launch'
                                    }
                                    aria-label={
                                      existing.pinnedToQuickLaunch
                                        ? 'Unpin from Quick Launch'
                                        : 'Pin to Quick Launch'
                                    }
                                  >
                                    {existing.pinnedToQuickLaunch ? (
                                      <PinOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Pin className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDisconnect(existing)}
                                    className={`${ICON_BTN_MOBILE_CLASS} text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700`}
                                    title={`Disconnect ${def.name}`}
                                    aria-label={`Disconnect ${def.name}`}
                                  >
                                    <Unplug className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: MIRO INTEGRATION */}
      {subTab === 'miro' && (
        <MiroWorkspacePanel
          teacherId={teacherId}
          students={students}
          lessonPlans={lessonPlans}
          integrationResources={integrationResources}
          onStartClassWithBoard={onStartClassWithBoard}
        />
      )}

      {/* SUB-TAB 3: CONFIGURATION & OPTIONAL ENVIRONMENT ARCHITECTURE */}
      {subTab === 'config' && (
        <div className="space-y-6">
          <div className={`${CARD_CLASS} p-4 sm:p-6 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Modular, Credential-Safe Integration Architecture
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    Every third-party integration is optional and independent. Missing Zoom, Microsoft, Canva, Notion, GitHub, Padlet, YouTube, Google Workspace OAuth, or Miro credentials never block your core workspace. Secrets stay strictly on the backend server.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void loadCapabilities()}
                disabled={loadingCaps}
                className="w-full sm:w-auto min-h-[40px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingCaps ? 'animate-spin' : ''}`}
                />
                Refresh Environment Status
              </button>
            </div>

            {capsError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                {capsError}
              </div>
            )}

            {/* Independent Core Auth Banner */}
            {coreAuthCapability && (
              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {coreAuthCapability.label}
                    </span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-600 text-white">
                      Active &amp; Independent
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {coreAuthCapability.notes}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  Isolated from GOOGLE_OAUTH_CLIENT_ID
                </div>
              </div>
            )}
          </div>

          {/* Per-service optional configuration cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {optionalCapabilities.map((cap) => {
              const isConfigured = cap.configured || cap.webhookConfigured;
              return (
                <div
                  key={cap.key}
                  className={`${CARD_CLASS} p-5 flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {cap.label}
                          </h3>
                          <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {cap.categoryLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                          {cap.notes}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${
                          isConfigured
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                        }`}
                      >
                        {isConfigured ? 'Configured' : 'Not Configured'}
                      </span>
                    </div>

                    {cap.captureCapabilities.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cap.captureCapabilities.map((c) => (
                          <span
                            key={c}
                            className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-[#F3E8FF] dark:bg-[#6D28D9]/15 text-[#6D28D9] dark:text-[#DDD6FE] border border-[#6D28D9]/20 dark:border-[#A78BFA]/25"
                          >
                            {formatCaptureCapLabel(c)}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Required Backend Env Vars:
                        </span>
                        {cap.requiredEnvVars.map((envName) => (
                          <code
                            key={envName}
                            className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200"
                          >
                            {envName}
                          </code>
                        ))}
                      </div>

                      {cap.redirectUriHint && (
                        <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-1.5 min-[380px]:gap-2 pt-1">
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">
                            Callback:
                          </span>
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <code className="flex-1 min-w-0 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                              {cap.redirectUriHint}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(`cb_${cap.key}`, cap.redirectUriHint!)
                              }
                              aria-label="Copy callback URI"
                              className="inline-flex items-center justify-center gap-1 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-2 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[11px] shrink-0"
                            >
                              {copiedKey === `cb_${cap.key}` ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {cap.webhookPath && (
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">
                            Webhook:
                          </span>
                          <code className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                            {cap.webhookPath}
                          </code>
                        </div>
                      )}

                      {cap.setupInstructions.length > 0 && (
                        <ul className="list-disc list-inside space-y-0.5 text-slate-600 dark:text-slate-300 pt-1">
                          {cap.setupInstructions.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {cap.key === 'miro' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSubTab('miro')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6D28D9] dark:text-[#DDD6FE] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 hover:bg-[#EDE9FE] dark:hover:bg-[#6D28D9]/30 rounded-lg"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Open Miro Connection Page
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL 1: Connect / Manage Catalog Provider */}
      {configTarget && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
        >
          <div className={`${MODAL_PANEL_CLASS} max-w-lg overflow-hidden`}>
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <IntegrationIcon
                  iconKey={configTarget.def.iconKey}
                  accentColor={configTarget.def.accentColor}
                  size="sm"
                />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {configTarget.existing
                      ? `Manage ${configTarget.def.name}`
                      : `Connect ${configTarget.def.name}`}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {getIntegrationCategoryMeta(configTarget.def.category).label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfigTarget(null)}
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0`}
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCatalogConfig} className="p-4 sm:p-6 space-y-4">
              {cfgError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                  {cfgError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Connection Method
                </label>
                <select
                  value={cfgMethod}
                  onChange={(e) => setCfgMethod(e.target.value as IntegrationMethod)}
                  className={INPUT_CLASS}
                >
                  {configTarget.def.supportedMethods.map((m) => (
                    <option key={m} value={m}>
                      {INTEGRATION_METHOD_META[m].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {INTEGRATION_METHOD_META[cfgMethod].honestNote}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Workspace / Course / Board URL
                </label>
                <input
                  type="url"
                  maxLength={BLUEPRINT_LIMITS.integration.urlMax}
                  value={cfgWebsiteUrl}
                  onChange={(e) => setCfgWebsiteUrl(e.target.value)}
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Direct Launch / Sign-In URL (optional)
                </label>
                <input
                  type="url"
                  maxLength={BLUEPRINT_LIMITS.integration.urlMax}
                  value={cfgLoginUrl}
                  onChange={(e) => setCfgLoginUrl(e.target.value)}
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Teaching Usage Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.integration.usageNotesMax}
                  value={cfgUsageNotes}
                  onChange={(e) => setCfgUsageNotes(e.target.value)}
                  placeholder="How you use this tool with Math or Tech students..."
                  className={INPUT_CLASS}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgPinned}
                  onChange={(e) => setCfgPinned(e.target.checked)}
                  className="accent-[#6D28D9]"
                />
                Pin to Quick Launch bar in Lesson Planning &amp; Homework
              </label>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Permissions &amp; Requirements:{' '}
                </span>
                {configTarget.def.setupRequirements}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfigTarget(null)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto px-4 py-2 text-xs`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCfg}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto px-4 py-2 text-xs disabled:opacity-60`}
                >
                  {savingCfg ? 'Saving...' : 'Save Connection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add / Edit Custom Application */}
      {customModalOpen && (
        <div
          className={MODAL_BACKDROP_CLASS}
          role="dialog"
          aria-modal="true"
        >
          <div className={`${MODAL_PANEL_CLASS} max-w-xl overflow-hidden flex flex-col`}>
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {customForm.id ? 'Edit Custom Application' : 'Add Custom Integration'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Connect any educational website, simulator, coding sandbox, or assessment tool.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0`}
                aria-label="Close custom integration modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCustom}
              className="p-4 sm:p-6 overflow-y-auto space-y-4"
            >
              {customError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                  {customError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Application Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.integration.nameMax}
                    value={customForm.name}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, name: e.target.value })
                    }
                    placeholder="e.g., Brilliant.org, PhET Simulations"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={customForm.category}
                    onChange={(e) =>
                      setCustomForm({
                        ...customForm,
                        category: e.target.value as IntegrationCategory,
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    {INTEGRATION_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.integration.descriptionMax}
                  value={customForm.description}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, description: e.target.value })
                  }
                  placeholder="Short description of how this tool supports your teaching"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Website / App URL
                  </label>
                  <input
                    type="url"
                    maxLength={BLUEPRINT_LIMITS.integration.urlMax}
                    value={customForm.websiteUrl}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, websiteUrl: e.target.value })
                    }
                    placeholder="https://..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Direct Launch / Login URL
                  </label>
                  <input
                    type="url"
                    maxLength={BLUEPRINT_LIMITS.integration.urlMax}
                    value={customForm.loginUrl}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, loginUrl: e.target.value })
                    }
                    placeholder="https://..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Method
                  </label>
                  <select
                    value={customForm.integrationMethod}
                    onChange={(e) =>
                      setCustomForm({
                        ...customForm,
                        integrationMethod: e.target.value as IntegrationMethod,
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    <option value={IntegrationMethod.DIRECT_LINK}>Direct Link</option>
                    <option value={IntegrationMethod.CUSTOM}>Custom Integration</option>
                    <option value={IntegrationMethod.API}>API (Planned)</option>
                    <option value={IntegrationMethod.OAUTH}>OAuth (Planned)</option>
                    <option value={IntegrationMethod.WEBHOOK}>Webhook (Planned)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Icon
                  </label>
                  <select
                    value={customForm.iconKey}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, iconKey: e.target.value })
                    }
                    className={INPUT_CLASS}
                  >
                    {CUSTOM_ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Accent Color
                  </label>
                  <select
                    value={customForm.accentColor}
                    onChange={(e) =>
                      setCustomForm({
                        ...customForm,
                        accentColor: e.target.value as IntegrationAccentColor,
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    {ACCENT_COLOR_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Usage Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.integration.usageNotesMax}
                  value={customForm.usageNotes}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, usageNotes: e.target.value })
                  }
                  placeholder="Optional notes on student access or lesson usage..."
                  className={INPUT_CLASS}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customForm.pinnedToQuickLaunch}
                  onChange={(e) =>
                    setCustomForm({
                      ...customForm,
                      pinnedToQuickLaunch: e.target.checked,
                    })
                  }
                  className="accent-[#6D28D9]"
                />
                Pin to Quick Launch bar
              </label>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto px-4 py-2 text-xs`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustom}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto px-4 py-2 text-xs disabled:opacity-60`}
                >
                  {savingCustom
                    ? 'Saving...'
                    : customForm.id
                      ? 'Save Changes'
                      : 'Add Integration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove custom integration?"
        description={`Remove "${deleteTarget?.name ?? ''}" from your Integrations Hub?`}
        confirmLabel="Remove Integration"
        busy={deleting}
        onConfirm={() => void handleConfirmDeleteCustom()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
