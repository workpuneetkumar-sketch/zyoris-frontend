"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useRBAC } from "@/hooks/useRBAC";
import { useAuth } from "@/context/AuthContext";
import { resolveIntegrationUiPermissions } from "@/lib/utils/integrationPermissions";
import { Connector, CreateIntegrationPayload, NormalizedConnectionTestResult, UpdateIntegrationPayload } from "@/types/integrations";
import { AsyncRequestError } from "@/hooks/useAsyncRequest";
import { normalizeConnectionError, normalizeConnectionSuccess } from "@/lib/api/connectionTest";
import { MarketplaceStats } from "@/components/integrations/MarketplaceStats";
import { ConnectorFilters } from "@/components/integrations/ConnectorFilters";
import { ConnectorCard } from "@/components/integrations/ConnectorCard";
import { IntegrationSkeleton } from "@/components/integrations/IntegrationSkeleton";
import { IntegrationWizardModal } from "@/components/integrations/IntegrationWizardModal";
import { SchemaViewerModal } from "@/components/integrations/SchemaViewerModal";
import { DisconnectConfirmationModal } from "@/components/integrations/DisconnectConfirmationModal";
import { EditIntegrationModal } from "@/components/integrations/EditIntegrationModal";
import { RotateCredentialsModal } from "@/components/integrations/RotateCredentialsModal";
import { ReconnectModal } from "@/components/integrations/ReconnectModal";
import { IntegrationMonitoringDashboard } from "@/components/integrations/IntegrationMonitoringDashboard";
import { SyncRunsModal } from "@/components/integrations/SyncRunsModal";
import { IntegrationDashboardModal } from "@/components/integrations/IntegrationDashboardModal";
import { OAuthPreConnectModal } from "@/components/integrations/OAuthPreConnectModal";
import { MetaAdsAccountModal } from "@/components/integrations/MetaAdsAccountModal";
import { WhatsAppConnectModal } from "@/components/integrations/WhatsAppConnectModal";
import { RazorpayConnectModal } from "@/components/integrations/RazorpayConnectModal";
import { isProviderManagedOAuth, getOAuthPreAuthFields } from "@/lib/utils/integrationContracts";
import { isMetaWhatsAppConnector } from "@/lib/whatsapp/whatsappConnectHelpers";
import { isRazorpayConnector } from "@/lib/razorpay/razorpayConnectHelpers";
import {
  Layers,
  Plus,
  RefreshCw,
  AlertCircle,
  SearchX,
  ShieldAlert,
  FolderPlus,
  Activity,
} from "lucide-react";
import { toast } from "sonner";
import {
  RotateCredentialsPayload,
  RotateCredentialsResponse,
  ReconnectPayload,
} from "@/types/integrations";
import classNames from "classnames";

export default function IntegrationsPage() {
  const router = useRouter();
  const { user, userPermissions } = useAuth();
  const { hasPermission } = useRBAC();

  const {
    canCreate: canCreateIntegrations,
    canUpdate: canConfigureIntegrations,
    canDelete: canDeleteIntegrations,
    canManage: canManageIntegrations,
  } = resolveIntegrationUiPermissions({
    role: user?.role,
    userPermissions,
    hasPermission,
  });

  const {
    connectors,
    integrations,
    filteredConnectors,
    stats,
    isLoading,
    isError,
    error,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedStatus,
    setSelectedStatus,
    refresh,
    createIntegration,
    updateIntegration,
    deleteIntegration,
    reconnectIntegration,
    rotateCredentials,
    triggerSync,
    pauseIntegration,
    resumeIntegration,
    testConnection,
    testPreflightConnection,
    fetchSchema,
    discoverSchema,
    getSchemaMapping,
    saveSchemaMapping,
    initiateOAuth,
  } = useIntegrations();

  // Modal States
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [selectedConnectorForWizard, setSelectedConnectorForWizard] =
    useState<Connector | null>(null);

  const [isSchemaOpen, setIsSchemaOpen] = useState(false);
  const [selectedConnectorForSchema, setSelectedConnectorForSchema] =
    useState<Connector | null>(null);

  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false);
  const [selectedConnectorForDisconnect, setSelectedConnectorForDisconnect] =
    useState<Connector | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedConnectorForEdit, setSelectedConnectorForEdit] =
    useState<Connector | null>(null);

  const [isRotateOpen, setIsRotateOpen] = useState(false);
  const [selectedConnectorForRotate, setSelectedConnectorForRotate] =
    useState<Connector | null>(null);

  const [isReconnectOpen, setIsReconnectOpen] = useState(false);
  const [selectedConnectorForReconnect, setSelectedConnectorForReconnect] =
    useState<Connector | null>(null);

  const [isWhatsAppConnectOpen, setIsWhatsAppConnectOpen] = useState(false);
  const [selectedConnectorForWhatsApp, setSelectedConnectorForWhatsApp] =
    useState<Connector | null>(null);

  // Top Page View Tab (Marketplace vs Production Monitoring)
  const [pageTab, setPageTab] = useState<"CATALOG" | "MONITORING">("CATALOG");

  const [isSyncRunsOpen, setIsSyncRunsOpen] = useState(false);
  const [selectedConnectorForSyncRuns, setSelectedConnectorForSyncRuns] =
    useState<Connector | null>(null);

  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [selectedConnectorForDashboard, setSelectedConnectorForDashboard] =
    useState<Connector | null>(null);
  const [selectedIntegrationIdForDashboard, setSelectedIntegrationIdForDashboard] =
    useState<string | null>(null);

  // OAuth Pre-Connect and loading states
  const [isOAuthPreConnectOpen, setIsOAuthPreConnectOpen] = useState(false);
  const [selectedConnectorForPreConnect, setSelectedConnectorForPreConnect] =
    useState<Connector | null>(null);
  const [isMetaAdsModalOpen, setIsMetaAdsModalOpen] = useState(false);
  const [selectedConnectorForMetaAds, setSelectedConnectorForMetaAds] =
    useState<Connector | null>(null);
  const [isRazorpayConnectOpen, setIsRazorpayConnectOpen] = useState(false);
  const [selectedConnectorForRazorpay, setSelectedConnectorForRazorpay] =
    useState<Connector | null>(null);
  const [connectingConnectorId, setConnectingConnectorId] = useState<string | null>(null);

  // Actions Handlers
  const handleDirectOAuthConnect = async (connector: Connector) => {
    const connectorKey = connector.id || connector.provider;
    if (connectingConnectorId) return;

    setConnectingConnectorId(connectorKey);
    try {
      toast.info(`Preparing OAuth connection for ${connector.name}...`);
      const res = await initiateOAuth(connector.provider);
      const authUrl =
        res?.authorizationUrl ||
        res?.authUrl ||
        res?.url ||
        (res as any)?.redirectUrl ||
        (res as any)?.data?.authorizationUrl;

      if (!authUrl) {
        throw new Error(`No authorization URL returned from ${connector.name} connector.`);
      }

      toast.info(`Redirecting to ${connector.name} for authorization...`);
      window.location.href = authUrl;
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        `Failed to initiate OAuth authorization for ${connector.name}.`;
      toast.error(msg);
      setConnectingConnectorId(null);
    }
  };

  const handleOpenConnect = (connector: Connector) => {
    if (connectingConnectorId) return;

    if (
      connector.provider?.toUpperCase() === "META_WHATSAPP" ||
      isMetaWhatsAppConnector(connector)
    ) {
      setSelectedConnectorForWhatsApp(connector);
      setIsWhatsAppConnectOpen(true);
      return;
    }

    if (
      connector.provider?.toUpperCase() === "RAZORPAY" ||
      isRazorpayConnector(connector)
    ) {
      setSelectedConnectorForRazorpay(connector);
      setIsRazorpayConnectOpen(true);
      return;
    }

    if (isProviderManagedOAuth(connector)) {
      const preAuthFields = getOAuthPreAuthFields(connector);
      if (preAuthFields.length > 0) {
        setSelectedConnectorForPreConnect(connector);
        setIsOAuthPreConnectOpen(true);
      } else {
        handleDirectOAuthConnect(connector);
      }
      return;
    }

    setSelectedConnectorForWizard(connector);
    setIsWizardOpen(true);
  };

  const handleOpenConfigure = (connector: Connector) => {
    setSelectedConnectorForEdit(connector);
    setIsEditOpen(true);
  };

  const handleOpenRotate = (connector: Connector) => {
    setSelectedConnectorForRotate(connector);
    setIsRotateOpen(true);
  };

  const handleOpenReconnectModal = (connector: Connector) => {
    setSelectedConnectorForReconnect(connector);
    setIsReconnectOpen(true);
  };

  const handleViewSchema = (connector: Connector) => {
    setSelectedConnectorForSchema(connector);
    setIsSchemaOpen(true);
  };

  const handleOpenSyncRuns = (connector: Connector) => {
    setSelectedConnectorForSyncRuns(connector);
    setIsSyncRunsOpen(true);
  };

  const handleOpenDashboard = (connector: Connector, integrationId?: string) => {
    if (connector.provider?.toUpperCase() === "SLACK") {
      router.push(
        integrationId
          ? `/integrations/slack?integrationId=${encodeURIComponent(integrationId)}`
          : "/integrations/slack"
      );
      return;
    }
    if (
      connector.provider?.toUpperCase() === "RAZORPAY" ||
      isRazorpayConnector(connector)
    ) {
      router.push("/integrations/razorpay");
      return;
    }
    if (connector.provider?.toUpperCase() === "ZOHO") {
      router.push("/integrations/zoho");
      return;
    }
    if (connector.provider?.toUpperCase() === "SHOPIFY") {
      router.push(
        integrationId
          ? `/integrations/shopify?integrationId=${encodeURIComponent(integrationId)}`
          : "/integrations/shopify"
      );
      return;
    }
    setSelectedConnectorForDashboard(connector);
    setSelectedIntegrationIdForDashboard(integrationId || null);
    setIsDashboardOpen(true);
  };

  const handleOpenDisconnect = (connector: Connector) => {
    setSelectedConnectorForDisconnect(connector);
    setIsDisconnectOpen(true);
  };

  const handleOpenMetaAdsAccount = (connector: Connector) => {
    setSelectedConnectorForMetaAds(connector);
    setIsMetaAdsModalOpen(true);
  };

  const handleSyncNow = async (connector: Connector, options?: { entityType?: string }) => {
    const targetId =
      connector.connectionId ||
      connector.connectionState?.id;

    if (!targetId) {
      toast.info(`Please connect ${connector.name} via OAuth before syncing.`);
      return;
    }

    const entityLabel = options?.entityType === "calendar_events"
      ? "Calendar"
      : options?.entityType === "gmail_messages"
        ? "Gmail"
        : "";
    const label = entityLabel ? `${connector.name} (${entityLabel})` : connector.name;

    try {
      const res = await triggerSync(targetId, options);
      if (res?.alreadyRunning || res?.status === "RUNNING") {
        toast.info(
          res?.message || `A synchronization job is already running for ${label}.`
        );
      } else {
        toast.success(
          res?.message || `Sync completed successfully for ${label}.`
        );
      }
      refresh();
    } catch (err: any) {
      if (err?.response?.status === 409) {
        toast.info(
          err?.response?.data?.message ||
          `A synchronization job is already running for ${label}.`
        );
        refresh();
      } else {
        toast.error(
          err?.response?.data?.message ||
          err?.message ||
          `Failed to sync ${label}.`
        );
      }
    }
  };

  const handleTestConnection = async (connector: Connector): Promise<NormalizedConnectionTestResult> => {
    const targetId =
      connector.connectionId || connector.connectionState?.id || connector.id;
    if (!targetId) {
      throw new AsyncRequestError(normalizeConnectionError(new Error("Missing integration id")), "Missing integration id");
    }
    try {
      const res = await testConnection(targetId);
      const normalized = res.success
        ? normalizeConnectionSuccess(res, res.latencyMs || 0)
        : normalizeConnectionError({
          response: {
            status: res.statusCode && res.statusCode >= 400 ? res.statusCode : undefined,
            data: res,
          },
        });
      if (res?.success) {
        toast.success(
          `Connection verified for ${connector.name}${res.latencyMs ? ` (${res.latencyMs}ms)` : ""
          }`
        );
        return normalized;
      }
      throw new AsyncRequestError(normalized, normalized.message || "Connection test failed");
    } catch (err) {
      const normalized = err instanceof AsyncRequestError ? err.data : normalizeConnectionError(err);
      toast.error(normalized.message || `Failed to test connection for ${connector.name}`);
      throw err instanceof AsyncRequestError ? err : new AsyncRequestError(normalized, normalized.message || "Connection test failed");
    }
  };

  const handleTogglePause = async (connector: Connector) => {
    const targetId =
      connector.connectionId || connector.connectionState?.id || connector.id;
    if (!targetId) return;
    const isPaused = (connector.status || "").toUpperCase() === "PAUSED";
    try {
      if (isPaused) {
        await resumeIntegration(targetId);
        toast.success(`Resumed synchronization for ${connector.name}.`);
      } else {
        await pauseIntegration(targetId);
        toast.info(`Paused synchronization for ${connector.name}.`);
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
        err?.message ||
        `Failed to update sync status for ${connector.name}.`
      );
    }
  };

  const handleReconnect = async (connector: Connector) => {
    const targetId =
      connector.connectionId || connector.connectionState?.id || connector.id;
    if (!targetId) return;
    try {
      const res = await reconnectIntegration(targetId);
      const authUrl =
        res?.authorizationUrl ||
        (res as any)?.authUrl ||
        (res as any)?.url ||
        (res as any)?.data?.authorizationUrl;
      if (authUrl) {
        toast.info(`Redirecting to ${connector.name} to complete reconnection...`);
        window.location.href = authUrl;
        return;
      }
      toast.success(`Reconnected ${connector.name} successfully.`);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
        err?.message ||
        `Failed to reconnect ${connector.name}.`
      );
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("ALL");
    setSelectedStatus("ALL");
  };

  return (
    <div className="min-h-screen bg-surface p-6 md:p-8 space-y-6 max-w-7xl mx-auto pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-text tracking-tight">
              Integration Marketplace
            </h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              Live Catalog
            </span>
          </div>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Connect, synchronize, and configure third-party services and data pipelines for your organization.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => refresh()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-surface text-text hover:bg-surface-hover text-xs font-medium transition-colors shadow-sm"
            title="Refresh connectors catalog"
          >
            <RefreshCw className="w-3.5 h-3.5 text-text-muted" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            data-tour="integrations-add"
            onClick={() => {
              setSelectedConnectorForWizard(null);
              setIsWizardOpen(true);
            }}
            disabled={!canCreateIntegrations}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-primary-foreground text-xs font-semibold shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>Add Integration</span>
          </button>
        </div>
      </div>

      {/* Page Tabs: Catalog vs Audit Logs & Monitoring */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          type="button"
          data-tour="integrations-tab-catalog"
          onClick={() => setPageTab("CATALOG")}
          className={classNames(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2",
            pageTab === "CATALOG"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-text-muted hover:text-text hover:bg-surface-secondary"
          )}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Marketplace Catalog</span>
        </button>

        <button
          type="button"
          data-tour="integrations-tab-monitoring"
          onClick={() => setPageTab("MONITORING")}
          className={classNames(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2",
            pageTab === "MONITORING"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-text-muted hover:text-text hover:bg-surface-secondary"
          )}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Audit Logs & Production Monitoring</span>
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        </button>
      </div>

      {/* Render Monitoring Dashboard if tab is selected */}
      {pageTab === "MONITORING" ? (
        <IntegrationMonitoringDashboard
          integrations={integrations}
          onTriggerSync={async (id: string) => {
            await triggerSync(id);
          }}
          onNavigateToMapping={(integrationId: string, entityType?: string) => {
            const connector =
              connectors.find(
                (c) =>
                  c.id === integrationId ||
                  c.connectionId === integrationId ||
                  c.connectionState?.id === integrationId ||
                  (c.provider && c.provider.toLowerCase() === integrationId.toLowerCase())
              ) || connectors[0];
            if (connector) {
              setSelectedConnectorForWizard(connector);
              setIsWizardOpen(true);
            }
          }}
        />
      ) : (
        <>
          {/* Permission banner for restricted roles */}
          {!canManageIntegrations && (
            <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/20 text-warning text-xs flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <span>
                You have read-only access to the Integration Marketplace. Connector configurations and actions require administrator privileges.
              </span>
            </div>
          )}

          {/* Content Rendering based on State */}
          {isLoading ? (
            <IntegrationSkeleton />
          ) : isError ? (
            <div className="p-10 rounded-2xl border border-error/30 bg-error/5 text-center space-y-4 max-w-xl mx-auto my-8">
              <div className="w-12 h-12 rounded-2xl bg-error/10 border border-error/20 flex items-center justify-center text-error mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-text">
                  Failed to Load Connectors
                </h3>
                <p className="text-xs text-text-secondary mt-1">{error}</p>
              </div>
              <button
                onClick={() => refresh()}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold shadow-sm hover:bg-primary-dark transition-all inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Marketplace Stats */}
              <MarketplaceStats stats={stats} />

              {/* Filters & Search Bar */}
              <div
                className="p-4 rounded-2xl border border-border bg-surface shadow-sm"
                data-tour="integrations-filters"
              >
                <ConnectorFilters
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  selectedStatus={selectedStatus}
                  onStatusChange={setSelectedStatus}
                  totalCount={connectors.length}
                  filteredCount={filteredConnectors.length}
                  onResetFilters={handleResetFilters}
                />
              </div>

              {/* Connectors Grid / Empty States */}
              {connectors.length === 0 ? (
                <div className="p-12 rounded-2xl border border-border bg-surface text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-surface-secondary border border-border flex items-center justify-center text-text-muted mx-auto">
                    <Layers className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-text">
                    No Connectors Available
                  </h3>
                  <p className="text-xs text-text-secondary max-w-sm mx-auto">
                    There are currently no integration connectors available in the catalog.
                  </p>
                </div>
              ) : filteredConnectors.length === 0 ? (
                <div className="p-12 rounded-2xl border border-border bg-surface text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-surface-secondary border border-border flex items-center justify-center text-text-muted mx-auto">
                    <SearchX className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-text">
                    No Matching Connectors Found
                  </h3>
                  <p className="text-xs text-text-secondary max-w-sm mx-auto">
                    No connectors match your active search and filter criteria.
                  </p>
                  <button
                    onClick={handleResetFilters}
                    className="px-4 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-xs font-semibold text-text transition-colors"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : (
                <div
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start"
                  data-tour="integrations-connectors"
                >
                  {filteredConnectors.map((connector) => (
                    <ConnectorCard
                      key={connector.id || connector.provider}
                      connector={connector}
                      isConnecting={connectingConnectorId === (connector.id || connector.provider)}
                      onConnect={handleOpenConnect}
                      onConfigure={handleOpenConfigure}
                      onManageMetaAdsAccount={handleOpenMetaAdsAccount}
                      onRotateCredentials={handleOpenRotate}
                      onSyncNow={handleSyncNow}
                      onTestConnection={handleTestConnection}
                      onViewSchema={handleViewSchema}
                      onViewSyncRuns={handleOpenSyncRuns}
                      onViewDashboard={handleOpenDashboard}
                      onTogglePause={handleTogglePause}
                      onReconnect={handleOpenReconnectModal}
                      onDisconnect={handleOpenDisconnect}
                      canManage={canManageIntegrations}
                      canCreate={canCreateIntegrations}
                      canUpdate={canConfigureIntegrations}
                      canDelete={canDeleteIntegrations}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODALS */}
      {/* Wizard Modal */}
      <IntegrationWizardModal
        isOpen={isWizardOpen}
        onClose={() => {
          setIsWizardOpen(false);
          setSelectedConnectorForWizard(null);
        }}
        connector={selectedConnectorForWizard}
        availableConnectors={connectors}
        onSubmit={async (payload: CreateIntegrationPayload) => {
          return await createIntegration(payload);
        }}
        onOAuthConnect={async (provider: string, payload?: Record<string, any>) => {
          return await initiateOAuth(provider, payload);
        }}
        onTestConnection={async (id: string, payload?: Record<string, any>) => {
          return await testConnection(id, payload);
        }}
        onUpdateIntegration={async (id: string, payload: UpdateIntegrationPayload) => {
          return await updateIntegration(id, payload);
        }}
        onFetchSchema={async (id: string) => {
          return await fetchSchema(id);
        }}
        onDiscoverSchema={async (id: string, payload?: any) => {
          return await discoverSchema(id, payload);
        }}
        onGetMapping={async (id: string) => {
          return await getSchemaMapping(id);
        }}
        onSaveMapping={async (id: string, payload: any) => {
          return await saveSchemaMapping(id, payload);
        }}
        onViewSchema={(connector: Connector) => {
          handleViewSchema(connector);
        }}
        onOpenDashboard={(connector: Connector, integrationId?: string) => {
          handleOpenDashboard(connector, integrationId);
        }}
      />

      {/* Edit Integration Modal */}
      <EditIntegrationModal
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setSelectedConnectorForEdit(null);
        }}
        connector={selectedConnectorForEdit}
        onUpdate={async (id: string, payload: UpdateIntegrationPayload) => {
          await updateIntegration(id, payload);
        }}
        canConfigure={canConfigureIntegrations}
      />

      {/* Rotate Credentials Modal */}
      <RotateCredentialsModal
        isOpen={isRotateOpen}
        onClose={() => {
          setIsRotateOpen(false);
          setSelectedConnectorForRotate(null);
        }}
        connector={selectedConnectorForRotate}
        onRotate={async (id: string, payload: RotateCredentialsPayload) => {
          return await rotateCredentials(id, payload);
        }}
        canConfigure={canConfigureIntegrations}
      />

      {/* Reconnect Modal */}
      <ReconnectModal
        isOpen={isReconnectOpen}
        onClose={() => {
          setIsReconnectOpen(false);
          setSelectedConnectorForReconnect(null);
        }}
        connector={selectedConnectorForReconnect}
        onReconnect={async (id: string, payload?: ReconnectPayload | Record<string, any>) => {
          return await reconnectIntegration(id, payload);
        }}
        canManage={canManageIntegrations}
      />

      {/* Dedicated WhatsApp Cloud API Connect Modal */}
      <WhatsAppConnectModal
        isOpen={isWhatsAppConnectOpen}
        onClose={() => {
          setIsWhatsAppConnectOpen(false);
          setSelectedConnectorForWhatsApp(null);
        }}
        connector={selectedConnectorForWhatsApp}
        existingIntegrations={integrations}
        onTestConnection={testPreflightConnection}
        onConnect={async (payload) => {
          const res = await initiateOAuth("META_WHATSAPP", payload);
          await refresh();
          return res;
        }}
        onReconnectExisting={async (id, payload) => {
          return await reconnectIntegration(id, payload);
        }}
        canManage={canCreateIntegrations || canManageIntegrations}
      />

      <RazorpayConnectModal
        isOpen={isRazorpayConnectOpen}
        onClose={() => {
          setIsRazorpayConnectOpen(false);
          setSelectedConnectorForRazorpay(null);
        }}
        connector={selectedConnectorForRazorpay}
        existingIntegrations={integrations}
        onTestConnection={testPreflightConnection}
        onConnect={async (payload) => {
          const res = await initiateOAuth("RAZORPAY", payload);
          await refresh();
          return res;
        }}
        onReconnectExisting={async (id, payload) => {
          const res = await reconnectIntegration(id, payload);
          await refresh();
          return res;
        }}
        canManage={canCreateIntegrations || canManageIntegrations}
      />

      {/* Schema Viewer Modal */}
      <SchemaViewerModal
        isOpen={isSchemaOpen}
        onClose={() => {
          setIsSchemaOpen(false);
          setSelectedConnectorForSchema(null);
        }}
        connector={selectedConnectorForSchema}
        onFetchSchema={async (id: string) => {
          return await fetchSchema(id);
        }}
        onDiscoverSchema={async (id: string, payload?: any) => {
          return await discoverSchema(id, payload);
        }}
        onGetMapping={async (id: string) => {
          return await getSchemaMapping(id);
        }}
        onSaveMapping={async (id: string, payload: any) => {
          return await saveSchemaMapping(id, payload);
        }}
      />

      {/* Disconnect Confirmation Modal */}
      <DisconnectConfirmationModal
        isOpen={isDisconnectOpen}
        onClose={() => {
          setIsDisconnectOpen(false);
          setSelectedConnectorForDisconnect(null);
        }}
        connector={selectedConnectorForDisconnect}
        onConfirmDisconnect={async (id: string) => {
          await deleteIntegration(id);
        }}
      />

      {/* Sync Runs & Errors Modal */}
      <SyncRunsModal
        isOpen={isSyncRunsOpen}
        onClose={() => {
          setIsSyncRunsOpen(false);
          setSelectedConnectorForSyncRuns(null);
        }}
        connector={selectedConnectorForSyncRuns}
      />

      {/* Integration Live Dashboard Modal */}
      <IntegrationDashboardModal
        isOpen={isDashboardOpen}
        onClose={() => {
          setIsDashboardOpen(false);
          setSelectedConnectorForDashboard(null);
          setSelectedIntegrationIdForDashboard(null);
        }}
        connector={selectedConnectorForDashboard}
        integrationId={selectedIntegrationIdForDashboard}
        canManage={canManageIntegrations}
        onSyncNow={async (c: Connector) => {
          const targetId = c.connectionId || c.connectionState?.id || c.id;
          if (targetId) await triggerSync(targetId);
        }}
        onTogglePause={async (c: Connector) => {
          const targetId = c.connectionId || c.connectionState?.id || c.id;
          if (!targetId) return;
          const statusUpper = (c.status || "").toUpperCase();
          if (statusUpper === "PAUSED") {
            await resumeIntegration(targetId);
          } else {
            await pauseIntegration(targetId);
          }
        }}
        onReconnect={async (c: Connector) => {
          setSelectedConnectorForReconnect(c);
          setIsReconnectOpen(true);
        }}
        onDelete={(c: Connector) => {
          setSelectedConnectorForDisconnect(c);
          setIsDisconnectOpen(true);
        }}
      />

      {/* OAuth Pre-Connect Modal */}
      <OAuthPreConnectModal
        isOpen={isOAuthPreConnectOpen}
        onClose={() => {
          setIsOAuthPreConnectOpen(false);
          setSelectedConnectorForPreConnect(null);
        }}
        connector={selectedConnectorForPreConnect}
        onInitiateOAuth={initiateOAuth}
      />

      {/* Meta Ads Account Discovery & Selection Modal */}
      <MetaAdsAccountModal
        isOpen={isMetaAdsModalOpen}
        onClose={() => {
          setIsMetaAdsModalOpen(false);
          setSelectedConnectorForMetaAds(null);
        }}
        connector={selectedConnectorForMetaAds}
        canUpdate={canConfigureIntegrations}
        onAccountSelected={refresh}
      />
    </div>
  );
}
