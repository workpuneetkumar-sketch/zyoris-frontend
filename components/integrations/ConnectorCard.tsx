import React, { useState, useRef, useEffect } from "react";
import {
  Connector,
  ConnectorCategory,
  IntegrationStatus,
  NormalizedConnectionTestResult,
} from "@/types/integrations";
import { AsyncRequestError, useAsyncRequest } from "@/hooks/useAsyncRequest";
import { normalizeConnectionError } from "@/lib/api/connectionTest";
import { ConnectionTestResult } from "./ConnectionTestResult";
import {
  CheckCircle2,
  AlertCircle,
  PauseCircle,
  RefreshCw,
  Settings,
  MoreVertical,
  Key,
  KeyRound,
  ShieldCheck,
  ExternalLink,
  Zap,
  Layers,
  Database,
  Unlink,
  Play,
  Pause,
  Activity,
  BarChart3,
  Loader2,
  Calendar,
  Mail,
  ChevronDown,
  Building2,
  Clock,
} from "lucide-react";

interface ConnectorCardProps {
  connector: Connector;
  isConnecting?: boolean;
  onConnect: (connector: Connector) => void;
  onConfigure: (connector: Connector) => void;
  onManageMetaAdsAccount?: (connector: Connector) => void;
  onRotateCredentials?: (connector: Connector) => void;
  onSyncNow?: (connector: Connector, options?: { entityType?: string }) => Promise<void>;
  onTestConnection?: (connector: Connector) => Promise<NormalizedConnectionTestResult>;
  onViewSchema?: (connector: Connector) => void;
  onViewSyncRuns?: (connector: Connector) => void;
  onViewDashboard?: (connector: Connector) => void;
  onTogglePause?: (connector: Connector) => Promise<void>;
  onReconnect?: (connector: Connector) => void | Promise<void>;
  onDisconnect?: (connector: Connector) => void;
  canManage?: boolean;
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
}

export function ConnectorCard({
  connector,
  isConnecting = false,
  onConnect,
  onConfigure,
  onManageMetaAdsAccount,
  onRotateCredentials,
  onSyncNow,
  onTestConnection,
  onViewSchema,
  onViewSyncRuns,
  onViewDashboard,
  onTogglePause,
  onReconnect,
  onDisconnect,
  canManage = true,
  canCreate,
  canUpdate,
  canDelete,
}: ConnectorCardProps) {
  const allowCreate = canCreate ?? canManage;
  const allowUpdate = canUpdate ?? canManage;
  const allowDelete = canDelete ?? canManage;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSyncDropdownOpen, setIsSyncDropdownOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const connectionTest = useAsyncRequest<NormalizedConnectionTestResult>();
  const menuRef = useRef<HTMLDivElement>(null);
  const syncDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
      if (syncDropdownRef.current && !syncDropdownRef.current.contains(event.target as Node)) {
        setIsSyncDropdownOpen(false);
      }
    }
    if (isMenuOpen || isSyncDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isMenuOpen, isSyncDropdownOpen]);

  const isConnected = !!connector.isConnected;
  const isGoogleWorkspace =
    connector.provider === "GOOGLE_WORKSPACE" ||
    connector.id === "google_workspace" ||
    (connector.name || "").toLowerCase().includes("google workspace");
  const isMetaAds =
    (connector.provider || "").toUpperCase() === "META_ADS" ||
    (connector.id || "").toLowerCase() === "meta_ads";
  const metaConfig = (
    connector.connectionState?.config ||
    connector.integration?.config ||
    {}
  ) as Record<string, any>;
  const metaTokenExpiresMs =
    typeof metaConfig.tokenExpiresAt === "string"
      ? new Date(metaConfig.tokenExpiresAt).getTime()
      : NaN;
  const isMetaTokenExpired =
    Number.isFinite(metaTokenExpiresMs) && metaTokenExpiresMs <= Date.now();
  const metaDaysRemaining = Number.isFinite(metaTokenExpiresMs)
    ? Math.max(0, Math.ceil((metaTokenExpiresMs - Date.now()) / (24 * 60 * 60 * 1000)))
    : null;
  const metaReauthRequired =
    Boolean(metaConfig.reauthRequired) || isMetaTokenExpired;
  const status = (connector.status || (isConnected ? "CONNECTED" : "NOT_CONNECTED")).toUpperCase();
  const isPaused = status === "PAUSED";
  const isCardSyncing =
    isSyncing ||
    status === "SYNCING" ||
    Boolean((connector.connectionState as any)?.isSyncing) ||
    (connector.connectionState as any)?.status === "SYNCING" ||
    (connector.connectionState as any)?.lastSyncStatus === "RUNNING";
  const isAuthAttention =
    status === "AUTH_ATTENTION" ||
    status === "PENDING_AUTH" ||
    status === "AUTHENTICATION_REQUIRED";
  const isRequiresAction = status === "REQUIRES_ACTION";
  const isError =
    status === "ERROR" ||
    status === "FAILED" ||
    !!(connector.connectionState?.errorCount && connector.connectionState.errorCount > 0);

  // Category badge styling helper using semantic CSS tokens
  const getCategoryClasses = (category?: string) => {
    const cat = (category || "CUSTOM").toUpperCase();
    switch (cat) {
      case "CRM":
        return "bg-cat-crm-bg text-cat-crm border-cat-crm/20";
      case "FINANCE":
        return "bg-cat-finance-bg text-cat-finance border-cat-finance/20";
      case "MARKETING":
        return "bg-cat-marketing-bg text-cat-marketing border-cat-marketing/20";
      case "COMMUNICATIONS":
        return "bg-cat-comm-bg text-cat-comm border-cat-comm/20";
      case "HR":
        return "bg-cat-hr-bg text-cat-hr border-cat-hr/20";
      case "PROJECTS":
        return "bg-cat-projects-bg text-cat-projects border-cat-projects/20";
      default:
        return "bg-surface-secondary text-text-secondary border-border";
    }
  };

  const handleTestClick = (isRetry = false) => {
    if (!onTestConnection) return;
    const targetId = connector.connectionId || connector.connectionState?.id || connector.id;
    if (!targetId) return;

    if (isRetry) {
      connectionTest.retry();
    } else {
      connectionTest.execute(() => onTestConnection(connector));
    }
  };

  const handleSyncClick = async (entityType?: string) => {
    if (!onSyncNow || isCardSyncing) return;
    setIsSyncing(true);
    setIsSyncDropdownOpen(false);
    try {
      await onSyncNow(connector, entityType ? { entityType } : undefined);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="bg-surface rounded-2xl border border-border p-5 shadow-sm hover:shadow-md hover:border-border-hover transition-all duration-200 flex flex-col justify-between group">
      <div>
        {/* Header: Icon, Name & Status */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border p-2 flex items-center justify-center text-primary font-bold overflow-hidden flex-shrink-0 group-hover:scale-105 transition-transform">
              {connector.iconUrl || connector.logoUrl ? (
                <img
                  src={connector.iconUrl || connector.logoUrl}
                  alt={connector.name}
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <span>{(connector.name || "CO").substring(0, 2).toUpperCase()}</span>
              )}
            </div>

            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-base font-semibold text-text leading-snug">
                  {connector.name}
                </h3>
                {connector.popular && (
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                    Popular
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${getCategoryClasses(
                    connector.category
                  )}`}
                >
                  {connector.category || "Custom"}
                </span>
                {connector.version && (
                  <span className="text-[11px] text-text-muted">
                    v{connector.version}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Connection Status Badge */}
          <div>
            {isConnected ? (
              isAuthAttention ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-error/10 text-error border border-error/20" title="Authentication / Credentials required">
                  <KeyRound className="w-3.5 h-3.5" />
                  Auth Attention
                </span>
              ) : isRequiresAction ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-warning/10 text-warning border border-warning/20" title="User action required">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Requires Action
                </span>
              ) : isError ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-error/10 text-error border border-error/20" title="Errors detected">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Attention
                </span>
              ) : isPaused ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-warning/10 text-warning border border-warning/20" title="Synchronization paused">
                  <PauseCircle className="w-3.5 h-3.5" />
                  Paused
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-success/10 text-success border border-success/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  Connected
                </span>
              )
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-surface-secondary text-text-muted border border-border">
                Available
              </span>
            )}
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-text-secondary mt-3 line-clamp-2 leading-relaxed">
          {connector.description || "Seamless integration connector for Zyoris platform."}
        </p>

        {/* Capabilities Tags */}
        {connector.capabilities && connector.capabilities.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {connector.capabilities.slice(0, 3).map((cap, idx) => (
              <span
                key={idx}
                className="text-[10px] font-medium px-2 py-0.5 rounded bg-surface-secondary text-text-secondary border border-border"
              >
                {cap}
              </span>
            ))}
            {connector.capabilities.length > 3 && (
              <span className="text-[10px] text-text-muted self-center">
                +{connector.capabilities.length - 3} more
              </span>
            )}
          </div>
        )}

        {/* Metadata Details */}
        <div className="mt-4 pt-3 border-t border-border-light grid grid-cols-2 gap-2 text-xs text-text-muted">
          <div>
            <span className="block text-[10px] uppercase font-semibold text-text-muted">
              Auth Method
            </span>
            <span className="font-medium text-text-secondary">
              {connector.authType || "OAuth 2.0 / API Key"}
            </span>
          </div>
          <div>
            <span className="block text-[10px] uppercase font-semibold text-text-muted">
              Sync Mode
            </span>
            <span className="font-medium text-text-secondary">
              {connector.supportedSyncDirections?.join(", ") || "Bidirectional"}
            </span>
          </div>
        </div>

        {/* Last sync / error status banner if connected */}
        {isConnected && connector.connectionState?.lastSyncAt && (
          <div className="mt-3 p-2 rounded-lg bg-surface-secondary text-[11px] text-text-secondary flex items-center justify-between">
            <span>Last synced:</span>
            <span className="font-medium text-text">
              {new Date(connector.connectionState.lastSyncAt).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        )}

        {/* Google Workspace Connected Services Badges */}
        {isGoogleWorkspace && isConnected && (
          <div className="mt-3 p-2.5 rounded-xl bg-surface-secondary/70 border border-border-light space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block">
              Connected Services
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-surface border border-border text-[11px] font-medium text-text">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span>Google Calendar</span>
                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-surface border border-border text-[11px] font-medium text-text">
                <Mail className="w-3.5 h-3.5 text-primary" />
                <span>Gmail Messages</span>
                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
              </div>
            </div>
          </div>
        )}

        {/* Meta Ads Connected Account & Token Lifecycle Panel */}
        {isMetaAds && isConnected && (
          <div className="mt-3 p-2.5 rounded-xl bg-surface-secondary/70 border border-border-light space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Meta Ads Account
              </span>
              {metaDaysRemaining !== null && !isMetaTokenExpired && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full border ${metaDaysRemaining <= 7
                      ? "bg-warning/10 text-warning border-warning/20"
                      : "bg-surface text-text-secondary border-border"
                    }`}
                >
                  <Clock className="w-2.5 h-2.5" />
                  <span>{metaDaysRemaining}d left</span>
                </span>
              )}
            </div>

            {metaReauthRequired || isError || isAuthAttention ? (
              <div className="p-2 rounded-lg bg-error/10 border border-error/20 space-y-1.5">
                <p className="text-[11px] text-error font-medium">
                  {metaConfig.reauthReason ||
                    (isMetaTokenExpired
                      ? "Meta Ads token expired. Reauthorize Meta Ads to continue."
                      : connector.connectionState?.lastError ||
                      "Meta Ads authorization needs attention.")}
                </p>
                {onReconnect && (
                  <button
                    type="button"
                    onClick={() => onReconnect(connector)}
                    disabled={!allowUpdate}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-[11px] font-semibold hover:bg-primary-dark transition-colors disabled:opacity-50"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Reauthorize Meta Ads</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {metaConfig.metaUserName && (
                  <div className="text-text-secondary flex items-center justify-between gap-2">
                    <span className="truncate">User: {metaConfig.metaUserName}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface border border-border text-text-secondary">
                      ads_read
                    </span>
                  </div>
                )}

                {metaConfig.selectedAdAccountId ? (
                  <div className="p-2 rounded-lg bg-surface border border-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-text truncate">
                        {metaConfig.selectedAdAccountName || metaConfig.selectedAdAccountId}
                      </p>
                      <p className="text-[10px] text-text-muted font-mono truncate">
                        {metaConfig.selectedAdAccountId}
                        {metaConfig.selectedAdAccountCurrency
                          ? ` • ${metaConfig.selectedAdAccountCurrency}`
                          : ""}
                      </p>
                    </div>
                    {onManageMetaAdsAccount && (
                      <button
                        type="button"
                        onClick={() => onManageMetaAdsAccount(connector)}
                        className="px-2 py-1 rounded-md border border-border bg-surface-secondary hover:bg-surface-hover text-[10px] font-semibold text-text flex-shrink-0"
                      >
                        Switch
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-warning/10 border border-warning/20 flex items-center justify-between gap-2">
                    <span className="text-warning font-medium">No Ad Account selected</span>
                    {onManageMetaAdsAccount && (
                      <button
                        type="button"
                        onClick={() => onManageMetaAdsAccount(connector)}
                        className="px-2 py-1 rounded-md bg-primary text-primary-foreground text-[10px] font-semibold hover:bg-primary-dark flex-shrink-0"
                      >
                        Select
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isConnected && isError && connector.connectionState?.lastError && (
          <div className="mt-2 p-2 rounded-lg bg-error/10 text-[11px] text-error flex items-start gap-1.5 border border-error/20">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span className="line-clamp-1">
              {connector.connectionState.lastError}
            </span>
          </div>
        )}

        {onTestConnection && connectionTest.status !== "idle" && (
          <div className="mt-3">
            <ConnectionTestResult
              status={connectionTest.status}
              result={connectionTest.data || (connectionTest.error instanceof AsyncRequestError ? connectionTest.error.data : null)}
              isRetrying={connectionTest.isRetrying}
              onRetry={() => handleTestClick(true)}
              compact
            />
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="pt-4 mt-4 border-t border-border flex items-center justify-between gap-2">
        {isConnected ? (
          <>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onConfigure(connector)}
                disabled={!allowUpdate}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface text-text hover:bg-surface-hover text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title={allowUpdate ? "Configure Integration" : "Permission required (integrations.update)"}
              >
                <Settings className="w-3.5 h-3.5 text-text-muted" />
                <span>Configure</span>
              </button>

              {isMetaAds && onManageMetaAdsAccount ? (
                <button
                  type="button"
                  onClick={() => onManageMetaAdsAccount(connector)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text-secondary hover:text-text hover:bg-surface-hover text-xs font-medium transition-colors"
                  title="Discover and select a Meta Ad Account"
                >
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  <span>Ad Accounts</span>
                </button>
              ) : onSyncNow ? (
                isGoogleWorkspace ? (
                  <div className="relative inline-flex rounded-lg shadow-sm" ref={syncDropdownRef}>
                    <button
                      type="button"
                      onClick={() => handleSyncClick()}
                      disabled={!allowUpdate || isCardSyncing || isPaused}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-l-lg border border-border bg-surface text-text-secondary hover:text-text hover:bg-surface-hover text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Sync all Google Workspace data"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isCardSyncing ? "animate-spin text-primary" : ""}`}
                      />
                      <span>{isCardSyncing ? "Syncing..." : "Sync"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSyncDropdownOpen(!isSyncDropdownOpen)}
                      disabled={!allowUpdate || isCardSyncing || isPaused}
                      className="px-1.5 py-1.5 rounded-r-lg border border-l-0 border-border bg-surface text-text-secondary hover:text-text hover:bg-surface-hover text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Select service to sync"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>

                    {isSyncDropdownOpen && (
                      <div className="absolute left-0 bottom-full mb-1 w-48 rounded-xl border border-border bg-surface shadow-xl py-1 z-30 text-xs">
                        <button
                          onClick={() => handleSyncClick()}
                          className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-primary" />
                          <span>Sync All</span>
                        </button>
                        <button
                          onClick={() => handleSyncClick("calendar_events")}
                          className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                        >
                          <Calendar className="w-3.5 h-3.5 text-primary" />
                          <span>Sync Calendar Only</span>
                        </button>
                        <button
                          onClick={() => handleSyncClick("gmail_messages")}
                          className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5 text-primary" />
                          <span>Sync Gmail Only</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => handleSyncClick()}
                    disabled={!allowUpdate || isCardSyncing || isPaused}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text-secondary hover:text-text hover:bg-surface-hover text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Trigger Manual Sync"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isCardSyncing ? "animate-spin text-primary" : ""}`}
                    />
                    <span>{isCardSyncing ? "Syncing..." : "Sync"}</span>
                  </button>
                )
              ) : null}
            </div>

            {/* Overflow Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover border border-transparent hover:border-border transition-colors"
                aria-label="More actions"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isMenuOpen && (
                <div className="absolute right-0 bottom-full mb-1 w-52 rounded-xl border border-border bg-surface shadow-xl py-1.5 z-20 text-xs">
                  {isGoogleWorkspace && onSyncNow && (
                    <>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          handleSyncClick("calendar_events");
                        }}
                        disabled={!allowUpdate || isCardSyncing || isPaused}
                        className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        <span>Sync Calendar Only</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          handleSyncClick("gmail_messages");
                        }}
                        disabled={!allowUpdate || isCardSyncing || isPaused}
                        className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <Mail className="w-3.5 h-3.5 text-primary" />
                        <span>Sync Gmail Only</span>
                      </button>
                      <div className="my-1 border-t border-border" />
                    </>
                  )}

                  {onRotateCredentials && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        onRotateCredentials(connector);
                      }}
                      disabled={!allowUpdate}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-warning" />
                      <span>Rotate Credentials</span>
                    </button>
                  )}

                  {onReconnect && (
                    <button
                      onClick={async () => {
                        setIsMenuOpen(false);
                        await onReconnect(connector);
                      }}
                      disabled={!allowUpdate}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-primary" />
                      <span>Reconnect</span>
                    </button>
                  )}

                  {onTogglePause && (
                    <button
                      onClick={async () => {
                        setIsMenuOpen(false);
                        await onTogglePause(connector);
                      }}
                      disabled={!allowUpdate}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                      {isPaused ? (
                        <>
                          <Play className="w-3.5 h-3.5 text-success" />
                          <span>Resume Sync</span>
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5 text-warning" />
                          <span>Pause Sync</span>
                        </>
                      )}
                    </button>
                  )}

                  {onTestConnection && (
                    <button
                      onClick={() => handleTestClick()}
                      disabled={connectionTest.status === "loading" || !allowUpdate}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                      <Zap className="w-3.5 h-3.5 text-primary" />
                      <span>{connectionTest.status === "loading" ? "Testing..." : "Test Connection"}</span>
                    </button>
                  )}

                  {onViewSchema && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        onViewSchema(connector);
                      }}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                    >
                      <Database className="w-3.5 h-3.5 text-info" />
                      <span>View Schema</span>
                    </button>
                  )}

                  {onViewDashboard && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        onViewDashboard(connector);
                      }}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-primary" />
                      <span>Live Dashboard</span>
                    </button>
                  )}

                  {onViewSyncRuns && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        onViewSyncRuns(connector);
                      }}
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                    >
                      <Activity className="w-3.5 h-3.5 text-primary" />
                      <span>Sync Runs & Errors</span>
                    </button>
                  )}

                  {connector.docsUrl && (
                    <a
                      href={connector.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full text-left px-3 py-2 text-text hover:bg-surface-hover flex items-center gap-2 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-text-muted" />
                      <span>Documentation</span>
                    </a>
                  )}

                  {onDisconnect && (
                    <div className="pt-1 mt-1 border-t border-border">
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          onDisconnect(connector);
                        }}
                        disabled={!allowDelete}
                        className="w-full text-left px-3 py-2 text-error hover:bg-error/10 flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        <span>Disconnect</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="w-full flex items-center justify-between">
            {connector.docsUrl ? (
              <a
                href={connector.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-text-muted hover:text-text flex items-center gap-1 transition-colors"
              >
                <span>Docs</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <div />
            )}

            <button
              onClick={() => onConnect(connector)}
              disabled={!allowCreate || isConnecting}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-primary-foreground text-xs font-semibold shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              title={
                !allowCreate
                  ? "Permission required (integrations.create)"
                  : isConnecting
                    ? "Initiating connection..."
                    : "Connect to service"
              }
            >
              {isConnecting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5" />
                  <span>Connect</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
