"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";
import { useIntegrations } from "@/hooks/useIntegrations";
import { resolveIntegrationUiPermissions } from "@/lib/utils/integrationPermissions";
import {
  getIntegrationDashboardByIdApi,
  getIntegrationSyncedRecordsApi,
  type SyncedIntegrationRecord,
} from "@/lib/api/integrationsApi";
import type { IntegrationDashboardResponse } from "@/types/integrations";
import {
  formatZohoAmount,
  formatZohoDate,
  mapZohoAccountRow,
  mapZohoContactRow,
  mapZohoDealRow,
  mapZohoLeadRow,
  ZOHO_SYNC_ENTITY_ORDER,
  type ZohoTabKey,
} from "@/lib/zoho/zohoDashboardHelpers";
import { RazorpayStatusBadge } from "@/components/razorpay/RazorpayStatusBadge";
import {
  getZohoBidirectionalSummaryApi,
  getZohoConflictsApi,
  resolveZohoConflictApi,
  retryZohoOutboundApi,
  type ZohoBidirectionalSummary,
  type ZohoSyncConflict,
} from "@/lib/api/integrationsApi";
import { RazorpaySyncHistoryPanel } from "@/components/razorpay/RazorpaySyncHistoryPanel";
import { ZohoRecordDetailModal } from "@/components/zoho/ZohoRecordDetailModal";

const TABS: Array<{ key: ZohoTabKey; label: string; icon: React.ComponentType<any> }> = [
  { key: "accounts", label: "Accounts", icon: Building2 },
  { key: "contacts", label: "Contacts", icon: Users },
  { key: "leads", label: "Leads", icon: UserPlus },
  { key: "deals", label: "Deals", icon: Briefcase },
];

export function ZohoDataDashboard() {
  const router = useRouter();
  const { user, userPermissions } = useAuth();
  const { hasPermission, permissionsLoaded } = useRBAC();
  const {
    canView: canViewIntegrations,
    canUpdate: canSyncIntegrations,
    canDelete: canDeleteIntegrations,
    canConfigure: canConfigureIntegrations,
  } = resolveIntegrationUiPermissions({
    role: user?.role,
    userPermissions,
    hasPermission,
  });

  const {
    integrations,
    isLoading: integrationsLoading,
    triggerSync,
    deleteIntegration,
    refresh: refreshIntegrations,
  } = useIntegrations();

  const zohoIntegration = integrations.find(
    (i) => i.provider?.toUpperCase() === "ZOHO",
  );
  const integrationId = zohoIntegration?.id || null;

  const [dashboard, setDashboard] = useState<IntegrationDashboardResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ZohoTabKey>("accounts");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<"externalUpdatedAt" | "externalId">("externalUpdatedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const limit = 20;

  const [records, setRecords] = useState<SyncedIntegrationRecord[]>([]);
  const [countsByEntity, setCountsByEntity] = useState<Record<string, number>>({
    accounts: 0,
    contacts: 0,
    leads: 0,
    deals: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncRefreshKey, setSyncRefreshKey] = useState(0);
  const [bidirectionalSummary, setBidirectionalSummary] =
    useState<ZohoBidirectionalSummary | null>(null);
  const [conflicts, setConflicts] = useState<ZohoSyncConflict[]>([]);
  const [retryingOutbound, setRetryingOutbound] = useState(false);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);

  const loadBidirectionalState = useCallback(async () => {
    if (!integrationId) return;
    try {
      const [summary, conflictList] = await Promise.all([
        getZohoBidirectionalSummaryApi(integrationId),
        getZohoConflictsApi(integrationId),
      ]);
      setBidirectionalSummary(summary);
      setConflicts(conflictList);
    } catch {
      // Non-fatal: dashboard still renders core Zoho records
    }
  }, [integrationId]);

  useEffect(() => {
    loadBidirectionalState();
  }, [loadBidirectionalState, syncRefreshKey]);

  const handleRetryOutbound = async () => {
    if (!integrationId || retryingOutbound) return;
    setRetryingOutbound(true);
    try {
      const res = await retryZohoOutboundApi(integrationId);
      toast.success(
        `Retried ${res.retried} outbound record(s): ${res.succeeded} succeeded, ${res.failed} failed.`,
      );
      await loadBidirectionalState();
      setSyncRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to retry outbound records.");
    } finally {
      setRetryingOutbound(false);
    }
  };

  const handleResolveConflict = async (
    errorId: string,
    resolution: "KEEP_ZYORIS" | "KEEP_ZOHO",
  ) => {
    if (!integrationId || resolvingConflictId) return;
    setResolvingConflictId(errorId);
    try {
      await resolveZohoConflictApi(integrationId, errorId, resolution);
      toast.success(`Conflict resolved (${resolution}).`);
      await loadBidirectionalState();
      setSyncRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to resolve conflict.");
    } finally {
      setResolvingConflictId(null);
    }
  };
  const [showSyncHistory, setShowSyncHistory] = useState(true);
  const [detailRecord, setDetailRecord] = useState<SyncedIntegrationRecord | null>(null);

  const [isDisconnectConfirmOpen, setIsDisconnectConfirmOpen] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadDashboard = useCallback(async () => {
    if (!integrationId || !canViewIntegrations) return;
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const data = await getIntegrationDashboardByIdApi(integrationId);
      setDashboard(data);
    } catch (err: any) {
      setDashboardError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load Zoho CRM integration overview.",
      );
    } finally {
      setDashboardLoading(false);
    }
  }, [integrationId, canViewIntegrations]);

  const loadRecords = useCallback(async () => {
    if (!integrationId || !canViewIntegrations) return;
    setRecordsLoading(true);
    setRecordsError(null);
    try {
      const data = await getIntegrationSyncedRecordsApi(integrationId, {
        entityType: activeTab,
        search: debouncedSearch || undefined,
        page,
        limit,
        sortBy,
        sortOrder,
      });
      setRecords(data.records || []);
      if (data.countsByEntity) {
        setCountsByEntity(data.countsByEntity);
      }
      if (data.pagination) {
        setPagination(data.pagination);
      }
    } catch (err: any) {
      setRecordsError(
        err?.response?.data?.message ||
          err?.message ||
          `Failed to load synchronized Zoho ${activeTab}.`,
      );
    } finally {
      setRecordsLoading(false);
    }
  }, [
    integrationId,
    canViewIntegrations,
    activeTab,
    debouncedSearch,
    page,
    limit,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    if (integrationId && canViewIntegrations) {
      loadDashboard();
    }
  }, [integrationId, canViewIntegrations, loadDashboard]);

  useEffect(() => {
    if (integrationId && canViewIntegrations) {
      loadRecords();
    }
  }, [integrationId, canViewIntegrations, loadRecords]);

  const handleSync = async (entities: readonly ZohoTabKey[]) => {
    if (!integrationId || isSyncing || !canSyncIntegrations) return;
    setIsSyncing(true);
    try {
      const result: any = await triggerSync(integrationId, {
        entities: [...entities],
      });
      const statusStr = String(result?.status || "").toUpperCase();
      if (statusStr === "FAILED") {
        toast.error(result?.errorMessage || "Zoho CRM synchronization failed.");
      } else if (statusStr === "PARTIAL_SUCCESS") {
        toast.warning(
          result?.message || "Zoho CRM sync finished with partial errors.",
        );
      } else {
        toast.success(
          result?.message ||
            (entities.length > 1
              ? "Zoho CRM full synchronization completed."
              : `Zoho ${entities[0]} synchronized.`),
        );
      }
      setSyncRefreshKey((k) => k + 1);
      await Promise.all([refreshIntegrations(), loadDashboard(), loadRecords()]);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Zoho CRM synchronization failed.",
      );
      setSyncRefreshKey((k) => k + 1);
      await loadDashboard().catch(() => {});
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmDisconnect = async () => {
    if (!integrationId || isDisconnecting || !canDeleteIntegrations) return;
    setIsDisconnecting(true);
    try {
      await deleteIntegration(integrationId);
      setIsDisconnectConfirmOpen(false);
      setDashboard(null);
      setRecords([]);
      toast.success("Zoho CRM disconnected successfully.");
      await refreshIntegrations();
      router.push("/integrations");
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to disconnect Zoho CRM.",
      );
    } finally {
      setIsDisconnecting(false);
    }
  };

  const toggleSort = (col: "externalUpdatedAt" | "externalId") => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortOrder("desc");
    }
    setPage(1);
  };

  if (permissionsLoaded && !canViewIntegrations) {
    return (
      <div className="rounded-2xl border border-amber-500/20 bg-surface p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-text">Integration Access Restricted</h2>
        <p className="text-xs sm:text-sm text-text-secondary max-w-md mx-auto">
          You need <code className="font-mono text-xs">integrations.view</code> permission to view Zoho CRM data.
        </p>
      </div>
    );
  }

  if (integrationsLoading && !zohoIntegration) {
    return (
      <div className="p-10 flex items-center justify-center min-h-[35vh]">
        <div className="flex items-center gap-2.5 text-sm text-text-secondary">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          Loading Zoho CRM integration...
        </div>
      </div>
    );
  }

  if (!zohoIntegration) {
    return (
      <div className="space-y-4">
        <Link
          href="/integrations"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Integrations
        </Link>
        <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-text">Zoho CRM Is Not Connected</h2>
          <p className="text-xs sm:text-sm text-text-secondary max-w-md mx-auto">
            Connect your Zoho CRM account via OAuth in Integrations to synchronize Accounts, Contacts, Leads, and Deals.
          </p>
          {canConfigureIntegrations ? (
            <div className="pt-2">
              <Link
                href="/integrations"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90"
              >
                Connect Zoho CRM
              </Link>
            </div>
          ) : (
            <p className="text-xs text-text-muted pt-1">
              Ask an administrator to connect Zoho CRM from Integrations.
            </p>
          )}
        </div>
      </div>
    );
  }

  const dataCenter = String((zohoIntegration.config as any)?.dataCenter || "com").toUpperCase();
  const isDisconnected = zohoIntegration.status === "DISCONNECTED";
  const latestRun = dashboard?.recentRuns?.[0];
  const currentSyncStatus = isSyncing
    ? "RUNNING"
    : latestRun?.status || zohoIntegration.status || "IDLE";
  const lastSuccessfulSync =
    dashboard?.integration?.lastSuccessfulSync ||
    dashboard?.integration?.lastSyncedAt ||
    zohoIntegration.lastSyncedAt;

  const rangeStart = pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(page * pagination.limit, pagination.total);

  return (
    <div className="space-y-5">
      {/* Header Command Bar */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Integrations
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-semibold text-text truncate">
                  {zohoIntegration.name || "Zoho CRM"}
                </h2>
                <RazorpayStatusBadge status={zohoIntegration.status} />
                {dashboard?.integration?.health && (
                  <RazorpayStatusBadge status={dashboard.integration.health} />
                )}
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full border border-border bg-surface-secondary text-text-secondary">
                  DC: .{dataCenter}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5 truncate">
                Synchronized Accounts, Contacts, Leads, and Deals with relationship mapping
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowSyncHistory((prev) => !prev)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
              showSyncHistory
                ? "border-primary/30 bg-primary/5 text-primary"
                : "border-border bg-surface text-text-secondary hover:text-text hover:bg-surface-secondary"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            {showSyncHistory ? "Hide History" : "Sync History"}
          </button>

          {canSyncIntegrations && (
            <>
              <button
                type="button"
                onClick={() => handleSync([activeTab])}
                disabled={isSyncing || isDisconnected}
                className="px-3 py-2 rounded-lg border border-border bg-surface text-xs font-medium text-text hover:bg-surface-secondary transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                Sync {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
              </button>
              <button
                type="button"
                onClick={() => handleSync(ZOHO_SYNC_ENTITY_ORDER)}
                disabled={isSyncing || isDisconnected}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                {isSyncing ? "Synchronizing..." : "Sync All"}
              </button>
            </>
          )}

          {canDeleteIntegrations && (
            <button
              type="button"
              onClick={() => setIsDisconnectConfirmOpen(true)}
              disabled={isDisconnecting}
              className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-500/20 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </div>

      {dashboardError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dashboardError}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-2.5 py-1 rounded-md border border-rose-500/30 font-semibold hover:bg-rose-500/15"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setActiveTab(t.key);
              setPage(1);
            }}
            className="text-left rounded-xl border border-border bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors"
          >
            <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
              {t.label}
            </p>
            <p className="text-2xl font-semibold text-text mt-1.5 tabular-nums">
              {countsByEntity[t.key] ?? 0}
            </p>
          </button>
        ))}

        <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
          <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
            Sync Health
          </p>
          <div className="mt-2">
            <RazorpayStatusBadge status={currentSyncStatus} />
          </div>
          <p className="text-[11px] text-text-muted mt-2 flex items-center gap-1 truncate">
            <Clock className="w-3 h-3 shrink-0" />
            <span className="truncate">{formatZohoDate(lastSuccessfulSync)}</span>
          </p>
        </div>
      </div>

      {/* Bidirectional Sync Summary & Conflicts */}
      {integrationId && bidirectionalSummary && (
        <div className="rounded-xl border border-border bg-surface p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-text-primary">
                Bidirectional Sync Status
              </h2>
              <p className="text-xs text-text-muted">
                Inbound: {bidirectionalSummary.inbound.totalSynced} synced
                {bidirectionalSummary.inbound.lastSuccessAt
                  ? ` (last ${formatZohoDate(bidirectionalSummary.inbound.lastSuccessAt)})`
                  : ""}
                {" · "}
                Outbound: {bidirectionalSummary.outbound.totalSynced} synced
                {bidirectionalSummary.outbound.lastSuccessAt
                  ? ` (last ${formatZohoDate(bidirectionalSummary.outbound.lastSuccessAt)})`
                  : ""}
                {` · Failed Outbound: ${bidirectionalSummary.outbound.failedCount}`}
                {` · Conflicts: ${bidirectionalSummary.outbound.conflictCount}`}
              </p>
            </div>
            {canSyncIntegrations && bidirectionalSummary.outbound.failedCount > 0 && (
              <button
                type="button"
                onClick={handleRetryOutbound}
                disabled={retryingOutbound}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
              >
                {retryingOutbound ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                Retry Failed Outbound
              </button>
            )}
          </div>

          {conflicts.length > 0 && (
            <div className="border-t border-border pt-3 space-y-2">
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Unresolved Sync Conflicts ({conflicts.length})
              </p>
              <div className="space-y-2">
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-text-primary">
                        {conflict.entityType ?? "record"} ·{" "}
                        {conflict.conflictingFields.join(", ") || "field conflict"}
                      </p>
                      <p className="text-text-muted truncate">{conflict.errorMessage}</p>
                    </div>
                    {canSyncIntegrations && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={resolvingConflictId === conflict.id}
                          onClick={() => handleResolveConflict(conflict.id, "KEEP_ZYORIS")}
                          className="rounded-md border border-border bg-surface px-2.5 py-1 text-[11px] font-medium hover:bg-surface-hover disabled:opacity-50"
                        >
                          Keep Zyoris
                        </button>
                        <button
                          type="button"
                          disabled={resolvingConflictId === conflict.id}
                          onClick={() => handleResolveConflict(conflict.id, "KEEP_ZOHO")}
                          className="rounded-md border border-border bg-surface px-2.5 py-1 text-[11px] font-medium hover:bg-surface-hover disabled:opacity-50"
                        >
                          Keep Zoho
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sync History (4 records per page, isolated DB pagination) */}
      {showSyncHistory && integrationId && (
        <RazorpaySyncHistoryPanel
          integrationId={integrationId}
          syncRefreshKey={syncRefreshKey}
          aggregateCounters={dashboard?.metrics?.aggregateCounters}
          recentFailures={dashboard?.recentFailures}
          canSyncIntegrations={canSyncIntegrations}
        />
      )}

      {/* Module Explorer */}
      <div className="rounded-xl border border-border bg-surface shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-surface-secondary/30">
          <div className="flex items-center gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.key);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    isActive
                      ? "bg-primary text-white shadow-xs"
                      : "text-text-secondary hover:text-text hover:bg-surface-secondary"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                      isActive ? "bg-white/20 text-white" : "bg-surface-secondary text-text-muted"
                    }`}
                  >
                    {countsByEntity[tab.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search Zoho ${activeTab}...`}
              className="w-full pl-8 pr-8 py-1.5 rounded-lg bg-surface text-text text-xs border border-border focus:border-primary focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {recordsLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-text-secondary">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            Loading synchronized Zoho {activeTab}...
          </div>
        ) : recordsError ? (
          <div className="p-10 text-center space-y-2.5">
            <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
            <p className="text-xs font-medium text-rose-600">{recordsError}</p>
            <button
              type="button"
              onClick={loadRecords}
              className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-surface-secondary"
            >
              Retry
            </button>
          </div>
        ) : records.length === 0 ? (
          <div className="p-12 text-center space-y-1.5">
            <p className="text-sm font-semibold text-text">No Zoho {activeTab} found</p>
            <p className="text-xs text-text-muted">
              {debouncedSearch
                ? "Try clearing your search filter."
                : "Click Sync All above to import Accounts, Contacts, Leads, and Deals from Zoho CRM."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {activeTab === "accounts" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalId")} className="inline-flex items-center gap-1 hover:text-text">
                        Account ID <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Name</th>
                    <th className="py-3 px-4 font-semibold">Industry</th>
                    <th className="py-3 px-4 font-semibold">Phone</th>
                    <th className="py-3 px-4 font-semibold">Location</th>
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalUpdatedAt")} className="inline-flex items-center gap-1 hover:text-text">
                        Modified <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapZohoAccountRow(rec);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.accountId}</td>
                        <td className="py-3 px-4 font-medium text-text">{row.name}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.industry}</td>
                        <td className="py-3 px-4 font-mono text-text-secondary">{row.phone}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.location}</td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">{formatZohoDate(row.modifiedAt)}</td>
                        <td className="py-3 px-4 text-right">
                          <button type="button" onClick={() => setDetailRecord(rec)} className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary" aria-label="View account details">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "contacts" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalId")} className="inline-flex items-center gap-1 hover:text-text">
                        Contact ID <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Name</th>
                    <th className="py-3 px-4 font-semibold">Email</th>
                    <th className="py-3 px-4 font-semibold">Linked Account</th>
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalUpdatedAt")} className="inline-flex items-center gap-1 hover:text-text">
                        Modified <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapZohoContactRow(rec);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.contactId}</td>
                        <td className="py-3 px-4 font-medium text-text">{row.name}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.email}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.companyName || row.companyExternalId || "—"}</td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">{formatZohoDate(row.modifiedAt)}</td>
                        <td className="py-3 px-4 text-right">
                          <button type="button" onClick={() => setDetailRecord(rec)} className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary" aria-label="View contact details">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "leads" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalId")} className="inline-flex items-center gap-1 hover:text-text">
                        Lead ID <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Name</th>
                    <th className="py-3 px-4 font-semibold">Email</th>
                    <th className="py-3 px-4 font-semibold">Company</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalUpdatedAt")} className="inline-flex items-center gap-1 hover:text-text">
                        Modified <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapZohoLeadRow(rec);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.leadId}</td>
                        <td className="py-3 px-4 font-medium text-text">{row.name}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.email}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.company}</td>
                        <td className="py-3 px-4"><RazorpayStatusBadge status={row.status} /></td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">{formatZohoDate(row.modifiedAt)}</td>
                        <td className="py-3 px-4 text-right">
                          <button type="button" onClick={() => setDetailRecord(rec)} className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary" aria-label="View lead details">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "deals" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalId")} className="inline-flex items-center gap-1 hover:text-text">
                        Deal ID <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Name</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold">Stage</th>
                    <th className="py-3 px-4 font-semibold">Linked Account / Contact</th>
                    <th className="py-3 px-4 font-semibold">
                      <button type="button" onClick={() => toggleSort("externalUpdatedAt")} className="inline-flex items-center gap-1 hover:text-text">
                        Modified <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapZohoDealRow(rec);
                    const linkedLabel = [
                      row.companyName || row.companyExternalId,
                      row.contactName || row.contactExternalId,
                    ]
                      .filter(Boolean)
                      .join(" • ") || "—";
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.dealId}</td>
                        <td className="py-3 px-4 font-medium text-text">{row.name}</td>
                        <td className="py-3 px-4 font-semibold text-text text-right tabular-nums whitespace-nowrap">
                          {formatZohoAmount(row.amount, row.currency)}
                        </td>
                        <td className="py-3 px-4"><RazorpayStatusBadge status={row.stage} /></td>
                        <td className="py-3 px-4 text-text-secondary">{linkedLabel}</td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">{formatZohoDate(row.modifiedAt)}</td>
                        <td className="py-3 px-4 text-right">
                          <button type="button" onClick={() => setDetailRecord(rec)} className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary" aria-label="View deal details">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 sm:px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-muted bg-surface-secondary/20">
          <span className="tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {pagination.total} • Page {pagination.page} of{" "}
            {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || recordsLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages || recordsLoading}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-secondary disabled:opacity-40 inline-flex items-center gap-1"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Record Detail Modal */}
      <ZohoRecordDetailModal
        record={detailRecord}
        entityType={activeTab}
        onClose={() => setDetailRecord(null)}
      />

      {/* Disconnect Confirmation Modal */}
      {isDisconnectConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text">Disconnect Zoho CRM?</h3>
              <button
                type="button"
                onClick={() => setIsDisconnectConfirmOpen(false)}
                disabled={isDisconnecting}
                className="text-text-muted hover:text-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-text-secondary">
              <p>
                Disconnecting revokes Zyoris&apos;s Zoho OAuth tokens and stops CRM synchronization. Already synchronized Zyoris CRM records will remain intact.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDisconnectConfirmOpen(false)}
                  disabled={isDisconnecting}
                  className="px-3.5 py-2 rounded-lg border border-border text-text-secondary hover:bg-surface-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDisconnect}
                  disabled={isDisconnecting}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isDisconnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Disconnect
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
