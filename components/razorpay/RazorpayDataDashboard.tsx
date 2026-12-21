"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  History,
  Link2,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";
import { useIntegrations } from "@/hooks/useIntegrations";
import { resolveIntegrationUiPermissions } from "@/lib/utils/integrationPermissions";
import { loadRazorpayScript } from "@/utils/razorpay";
import {
  getIntegrationDashboardByIdApi,
  getIntegrationSyncedRecordsApi,
  getRazorpayCheckoutConfigApi,
  verifyRazorpayCheckoutApi,
  type SyncedIntegrationRecord,
} from "@/lib/api/integrationsApi";
import type { IntegrationDashboardResponse } from "@/types/integrations";
import {
  formatRazorpayDate,
  formatRazorpayMinorAmount,
  getRazorpayCurrencyDecimals,
  isRazorpayOrderEligibleForPayment,
  mapRazorpayCustomerRow,
  mapRazorpayOrderRow,
  mapRazorpayPaymentLinkRow,
  mapRazorpayPaymentRow,
  mapRazorpayRefundRow,
  mapRazorpaySyncRunRow,
  type RazorpayOrderRow,
  type RazorpayPaymentRow,
  type RazorpayTabKey,
} from "@/lib/razorpay/razorpayDashboardHelpers";
import {
  CollectOrderPaymentModal,
  CreateRazorpayCustomerModal,
  CreateRazorpayOrderModal,
  CreateRazorpayPaymentLinkModal,
  IssueRazorpayRefundModal,
  type PaymentLinkPrefill,
} from "@/components/razorpay/RazorpayActionModals";
import { RazorpayStatusBadge } from "@/components/razorpay/RazorpayStatusBadge";
import { RazorpayOverviewStrip } from "@/components/razorpay/RazorpayOverviewStrip";
import { RazorpaySyncHistoryPanel } from "@/components/razorpay/RazorpaySyncHistoryPanel";
import { RazorpayRecordDetailModal } from "@/components/razorpay/RazorpayRecordDetailModal";

const TABS: Array<{ key: RazorpayTabKey; label: string; icon: React.ComponentType<any> }> = [
  { key: "payments", label: "Payments", icon: CreditCard },
  { key: "orders", label: "Orders", icon: Package },
  { key: "payment_links", label: "Payment Links", icon: Link2 },
  { key: "customers", label: "Customers", icon: Users },
  { key: "refunds", label: "Refunds", icon: RotateCcw },
];

export interface RazorpayDataDashboardProps {
  /** "integrations" renders standalone admin header + back link; "finance" embeds cleanly inside /finance */
  variant?: "integrations" | "finance";
}

export function RazorpayDataDashboard({
  variant = "integrations",
}: RazorpayDataDashboardProps) {
  const { user, userPermissions } = useAuth();
  const { hasPermission, permissionsLoaded } = useRBAC();
  const {
    canView: canViewIntegrations,
    canUpdate: canSyncIntegrations,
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
    refresh: refreshIntegrations,
  } = useIntegrations();

  const razorpayIntegration = integrations.find(
    (i) => i.provider?.toUpperCase() === "RAZORPAY",
  );
  const integrationId = razorpayIntegration?.id || null;

  const [dashboard, setDashboard] = useState<IntegrationDashboardResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<RazorpayTabKey>("payments");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<"externalUpdatedAt" | "externalId">(
    "externalUpdatedAt",
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const limit = 20;

  const [records, setRecords] = useState<SyncedIntegrationRecord[]>([]);
  const [countsByEntity, setCountsByEntity] = useState<Record<string, number>>({
    customers: 0,
    orders: 0,
    payments: 0,
    refunds: 0,
    payment_links: 0,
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
  const [showSyncHistory, setShowSyncHistory] = useState(true);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isPaymentLinkModalOpen, setIsPaymentLinkModalOpen] = useState(false);
  const [refundTargetPayment, setRefundTargetPayment] = useState<RazorpayPaymentRow | null>(null);
  const [collectPaymentOrder, setCollectPaymentOrder] = useState<RazorpayOrderRow | null>(null);
  const [paymentLinkPrefill, setPaymentLinkPrefill] = useState<PaymentLinkPrefill | null>(null);
  const [detailRecord, setDetailRecord] = useState<SyncedIntegrationRecord | null>(null);
  const [lastPaymentLinkUrl, setLastPaymentLinkUrl] = useState<string | null>(null);
  const [checkingOutOrderId, setCheckingOutOrderId] = useState<string | null>(null);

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
          "Failed to load Razorpay integration overview.",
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
          `Failed to load synchronized Razorpay ${activeTab.replace("_", " ")}.`,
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

  const mappedRuns = useMemo(
    () => (dashboard?.recentRuns || []).map((r: any) => mapRazorpaySyncRunRow(r)),
    [dashboard?.recentRuns],
  );

  const handleSyncNow = async () => {
    if (!integrationId || isSyncing || !canSyncIntegrations) return;
    setIsSyncing(true);
    try {
      const result: any = await triggerSync(integrationId, {
        entities: ["customers", "orders", "payments", "refunds", "payment_links"],
      });
      toast.success(result?.message || "Razorpay synchronization completed.");
      setSyncRefreshKey((k) => k + 1);
      await Promise.all([refreshIntegrations(), loadDashboard(), loadRecords()]);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Razorpay synchronization failed.",
      );
      setSyncRefreshKey((k) => k + 1);
      await loadDashboard().catch(() => {});
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePayOrder = async (syncedOrderRecordId: string) => {
    if (!integrationId || !canSyncIntegrations || checkingOutOrderId) return;
    setCheckingOutOrderId(syncedOrderRecordId);
    try {
      const cfg = await getRazorpayCheckoutConfigApi(integrationId, syncedOrderRecordId);
      await loadRazorpayScript();
      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout SDK unavailable.");
      }

      setCollectPaymentOrder(null);

      await new Promise<void>((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: cfg.keyId,
          amount: cfg.amountDue && cfg.amountDue > 0 ? cfg.amountDue : cfg.amount,
          currency: cfg.currency,
          order_id: cfg.orderId,
          name: razorpayIntegration?.name || "Zyoris Razorpay",
          description: cfg.receipt ? `Order ${cfg.receipt}` : `Order ${cfg.orderId}`,
          ...(cfg.customerPrefill ? { prefill: cfg.customerPrefill } : {}),
          handler: async (resp: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await verifyRazorpayCheckoutApi(integrationId, {
                syncedOrderRecordId: cfg.syncedOrderRecordId,
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
              });
              const state = String(verified?.paymentState || "VERIFIED").toUpperCase();
              if (state === "CAPTURED") {
                toast.success(`Payment captured and verified for order ${cfg.orderId}.`);
              } else if (state === "AUTHORIZED") {
                toast.info(
                  `Payment is AUTHORIZED (not yet captured). Order status remains ${verified?.orderStatus || cfg.status} until capture completes.`,
                );
              } else {
                toast.info(
                  `Payment is ${state} (not yet captured). Order status remains ${verified?.orderStatus || cfg.status}.`,
                );
              }
              await Promise.all([loadDashboard(), loadRecords()]);
              resolve();
            } catch (verifyErr) {
              reject(verifyErr);
            }
          },
          modal: {
            ondismiss: () => {
              toast.info("Razorpay Checkout dismissed. Payment was not completed.");
              resolve();
            },
          },
        });
        rzp.on("payment.failed", (failEvt: any) => {
          reject(
            new Error(
              failEvt?.error?.description || "Razorpay checkout payment failed.",
            ),
          );
        });
        rzp.open();
      });
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to complete Razorpay checkout.",
      );
    } finally {
      setCheckingOutOrderId(null);
    }
  };

  const handleCopyId = (label: string, value: string) => {
    if (!value || value === "—") return;
    navigator.clipboard?.writeText(value);
    toast.success(`${label} copied.`);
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
          You need <code className="font-mono text-xs">integrations.view</code> permission to view synchronized Razorpay data.
        </p>
      </div>
    );
  }

  if (integrationsLoading && !razorpayIntegration) {
    return (
      <div className="p-10 flex items-center justify-center min-h-[35vh]">
        <div className="flex items-center gap-2.5 text-sm text-text-secondary">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          Loading Razorpay integration...
        </div>
      </div>
    );
  }

  if (!razorpayIntegration) {
    return (
      <div className="space-y-4">
        {variant === "integrations" && (
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-text"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Integrations
          </Link>
        )}
        <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center mx-auto">
            <CreditCard className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-text">Razorpay Is Not Connected</h2>
          <p className="text-xs sm:text-sm text-text-secondary max-w-md mx-auto">
            Connect your Razorpay account in Integrations using OAuth or Test/Live API keys to synchronize payments, orders, payment links, customers, and refunds.
          </p>
          {canConfigureIntegrations ? (
            <div className="pt-2">
              <Link
                href="/integrations"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90"
              >
                Connect Razorpay
              </Link>
            </div>
          ) : (
            <p className="text-xs text-text-muted pt-1">
              Ask an administrator to connect Razorpay from Integrations.
            </p>
          )}
        </div>
      </div>
    );
  }

  const latestRun = mappedRuns[0];
  const currentSyncStatus = isSyncing
    ? "RUNNING"
    : latestRun?.status || razorpayIntegration.status || "IDLE";
  const lastSuccessfulSync =
    dashboard?.integration?.lastSuccessfulSync ||
    dashboard?.integration?.lastSyncedAt ||
    razorpayIntegration.lastSyncedAt;

  const isDisconnected = razorpayIntegration.status === "DISCONNECTED";
  const rangeStart = pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(page * pagination.limit, pagination.total);

  return (
    <div className="space-y-5">
      {/* Header Command Bar */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {variant === "integrations" && (
            <Link
              href="/integrations"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Integrations
            </Link>
          )}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-semibold text-text truncate">
                  {razorpayIntegration.name || "Razorpay"}
                </h2>
                <RazorpayStatusBadge status={razorpayIntegration.status} />
                {dashboard?.integration?.health && (
                  <RazorpayStatusBadge status={dashboard.integration.health} />
                )}
              </div>
              <p className="text-xs text-text-muted mt-0.5 truncate">
                Synced payments, orders, payment links, customers, and refunds
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canConfigureIntegrations && (
            <Link
              href="/integrations"
              className="px-3 py-2 rounded-lg border border-border bg-surface text-xs font-medium text-text-secondary hover:text-text hover:bg-surface-secondary transition-colors inline-flex items-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </Link>
          )}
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
              <div className="hidden sm:block h-5 w-px bg-border mx-0.5" />
              <button
                type="button"
                onClick={() => setIsCustomerModalOpen(true)}
                disabled={isDisconnected}
                className="px-3 py-2 rounded-lg border border-border bg-surface text-xs font-medium text-text hover:bg-surface-secondary transition-colors inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Customer
              </button>
              <button
                type="button"
                onClick={() => setIsOrderModalOpen(true)}
                disabled={isDisconnected}
                className="px-3 py-2 rounded-lg border border-border bg-surface text-xs font-medium text-text hover:bg-surface-secondary transition-colors inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Order
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentLinkPrefill(null);
                  setIsPaymentLinkModalOpen(true);
                }}
                disabled={isDisconnected}
                className="px-3 py-2 rounded-lg border border-border bg-surface text-xs font-medium text-text hover:bg-surface-secondary transition-colors inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Payment Link
              </button>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncing || isDisconnected}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                {isSyncing ? "Synchronizing..." : "Sync Now"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Dashboard Error Alert */}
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

      {/* Generated Payment Link Copy Banner */}
      {lastPaymentLinkUrl && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 shrink-0" />
            <span className="font-semibold">Payment Link Created:</span>
            <a
              href={lastPaymentLinkUrl}
              target="_blank"
              rel="noreferrer"
              className="font-mono underline truncate"
            >
              {lastPaymentLinkUrl}
            </a>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyId("Payment link", lastPaymentLinkUrl)}
              className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 inline-flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              Copy URL
            </button>
            <button
              type="button"
              onClick={() => setLastPaymentLinkUrl(null)}
              className="px-2 py-1 text-emerald-700 dark:text-emerald-300 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Overview KPI Strip */}
      <RazorpayOverviewStrip
        gridClassName="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
        countsByEntity={countsByEntity}
        currentSyncStatus={currentSyncStatus}
        lastSuccessfulSync={lastSuccessfulSync}
        dashboard={dashboard}
        activeTab={activeTab}
        records={records}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setPage(1);
        }}
      />

      {/* Synchronization History Panel */}
      {showSyncHistory && integrationId && (
        <RazorpaySyncHistoryPanel
          integrationId={integrationId}
          syncRefreshKey={syncRefreshKey}
          aggregateCounters={dashboard?.metrics?.aggregateCounters}
          recentFailures={dashboard?.recentFailures}
          canSyncIntegrations={canSyncIntegrations}
        />
      )}

      {/* Data Explorer: Tabs + Search + Tables + Pagination */}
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
              placeholder={`Search ${activeTab.replace("_", " ")}...`}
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

        {/* Table Content */}
        {recordsLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-text-secondary">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            Loading synchronized {activeTab.replace("_", " ")}...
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
            <p className="text-sm font-semibold text-text">
              No {activeTab.replace("_", " ")} found
            </p>
            <p className="text-xs text-text-muted">
              {debouncedSearch
                ? "Try clearing your search filter."
                : "Click Sync Now above to import records from Razorpay."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {activeTab === "payments" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalId")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Payment ID
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Order ID</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold">Method</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalUpdatedAt")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Date
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapRazorpayPaymentRow(rec);
                    const canRefund =
                      canSyncIntegrations &&
                      row.status === "CAPTURED" &&
                      row.remainingRefundable > 0;
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">
                          <span className="inline-flex items-center gap-1.5">
                            {row.paymentId}
                            <button
                              type="button"
                              onClick={() => handleCopyId("Payment ID", row.paymentId)}
                              className="text-text-muted hover:text-text"
                              aria-label="Copy payment ID"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-text-secondary">{row.orderId}</td>
                        <td className="py-3 px-4 font-semibold text-text text-right tabular-nums whitespace-nowrap">
                          {formatRazorpayMinorAmount(row.amount, row.currency)}
                        </td>
                        <td className="py-3 px-4 text-text-secondary">{row.method}</td>
                        <td className="py-3 px-4">
                          <RazorpayStatusBadge status={row.status} />
                        </td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">
                          {formatRazorpayDate(row.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canRefund && (
                              <button
                                type="button"
                                onClick={() => setRefundTargetPayment(row)}
                                className="px-2.5 py-1 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold hover:bg-rose-500/20"
                              >
                                Refund
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailRecord(rec)}
                              className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary"
                              title="View details"
                              aria-label="View payment details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "orders" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalId")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Order ID
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold">Customer</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalUpdatedAt")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Date
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapRazorpayOrderRow(rec);
                    const canPay =
                      canSyncIntegrations && isRazorpayOrderEligibleForPayment(row);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">
                          <span className="inline-flex items-center gap-1.5">
                            {row.orderId}
                            <button
                              type="button"
                              onClick={() => handleCopyId("Order ID", row.orderId)}
                              className="text-text-muted hover:text-text"
                              aria-label="Copy order ID"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-text text-right tabular-nums whitespace-nowrap">
                          {formatRazorpayMinorAmount(row.amount, row.currency)}
                        </td>
                        <td className="py-3 px-4 text-text-secondary">
                          {row.customerName || row.customerEmail || row.customerId || "—"}
                        </td>
                        <td className="py-3 px-4">
                          <RazorpayStatusBadge status={row.status} />
                        </td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">
                          {formatRazorpayDate(row.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canPay && (
                              <button
                                type="button"
                                onClick={() => setCollectPaymentOrder(row)}
                                disabled={checkingOutOrderId === row.id}
                                className="px-2.5 py-1 rounded-md bg-primary text-white text-[11px] font-semibold hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-1"
                              >
                                {checkingOutOrderId === row.id && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                Collect Payment
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailRecord(rec)}
                              className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary"
                              title="View details"
                              aria-label="View order details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "payment_links" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">Link ID</th>
                    <th className="py-3 px-4 font-semibold">Short URL</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapRazorpayPaymentLinkRow(rec);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.paymentLinkId}</td>
                        <td className="py-3 px-4">
                          {row.shortUrl ? (
                            <div className="inline-flex items-center gap-2">
                              <a
                                href={row.shortUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="font-mono text-primary hover:underline inline-flex items-center gap-1"
                              >
                                {row.shortUrl}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyId("Payment link", row.shortUrl)}
                                className="p-1 rounded hover:bg-surface-secondary text-text-muted hover:text-text"
                                title="Copy short URL"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3 px-4 font-semibold text-text text-right tabular-nums whitespace-nowrap">
                          {formatRazorpayMinorAmount(row.amount, row.currency)}
                        </td>
                        <td className="py-3 px-4">
                          <RazorpayStatusBadge status={row.status} />
                        </td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">
                          {formatRazorpayDate(row.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailRecord(rec)}
                            className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary"
                            title="View details"
                            aria-label="View payment link details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "customers" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalId")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Customer ID
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Name</th>
                    <th className="py-3 px-4 font-semibold">Email</th>
                    <th className="py-3 px-4 font-semibold">Contact</th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalUpdatedAt")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Created
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapRazorpayCustomerRow(rec);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.customerId}</td>
                        <td className="py-3 px-4 font-medium text-text">{row.name}</td>
                        <td className="py-3 px-4 text-text-secondary">{row.email}</td>
                        <td className="py-3 px-4 font-mono text-text-secondary">{row.contact}</td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">
                          {formatRazorpayDate(row.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailRecord(rec)}
                            className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary"
                            title="View details"
                            aria-label="View customer details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === "refunds" && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary/40 text-text-muted uppercase text-[11px] tracking-wider">
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalId")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Refund ID
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">Payment ID</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort("externalUpdatedAt")}
                        className="inline-flex items-center gap-1 hover:text-text"
                      >
                        Date
                        <ArrowDownUp className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((rec) => {
                    const row = mapRazorpayRefundRow(rec);
                    return (
                      <tr key={row.id} className="hover:bg-surface-secondary/25 transition-colors">
                        <td className="py-3 px-4 font-mono text-text">{row.refundId}</td>
                        <td className="py-3 px-4 font-mono text-text-secondary">{row.paymentId}</td>
                        <td className="py-3 px-4 font-semibold text-text text-right tabular-nums whitespace-nowrap">
                          {formatRazorpayMinorAmount(row.amount, row.currency)}
                        </td>
                        <td className="py-3 px-4">
                          <RazorpayStatusBadge status={row.status} />
                        </td>
                        <td className="py-3 px-4 text-text-muted whitespace-nowrap">
                          {formatRazorpayDate(row.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailRecord(rec)}
                            className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-secondary"
                            title="View details"
                            aria-label="View refund details"
                          >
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
      <RazorpayRecordDetailModal
        record={detailRecord}
        entityType={activeTab}
        canSyncIntegrations={canSyncIntegrations}
        onClose={() => setDetailRecord(null)}
        onCollectOrderPayment={(order) => setCollectPaymentOrder(order)}
        onRefundPayment={(payment) => setRefundTargetPayment(payment)}
      />

      {/* Action Modals */}
      {integrationId && (
        <>
          <CreateRazorpayCustomerModal
            isOpen={isCustomerModalOpen}
            onClose={() => setIsCustomerModalOpen(false)}
            integrationId={integrationId}
            onSuccess={async () => {
              setActiveTab("customers");
              await loadRecords();
            }}
          />
          <CreateRazorpayOrderModal
            isOpen={isOrderModalOpen}
            onClose={() => setIsOrderModalOpen(false)}
            integrationId={integrationId}
            onSuccess={async () => {
              setActiveTab("orders");
              await loadRecords();
            }}
          />
          <CreateRazorpayPaymentLinkModal
            isOpen={isPaymentLinkModalOpen}
            onClose={() => {
              setIsPaymentLinkModalOpen(false);
              setPaymentLinkPrefill(null);
            }}
            integrationId={integrationId}
            initialPrefill={paymentLinkPrefill}
            onCreated={async (shortUrl) => {
              if (shortUrl) setLastPaymentLinkUrl(shortUrl);
              setPaymentLinkPrefill(null);
              setActiveTab("payment_links");
              await loadRecords();
            }}
          />
          <CollectOrderPaymentModal
            order={collectPaymentOrder}
            onClose={() => setCollectPaymentOrder(null)}
            checkoutLoading={checkingOutOrderId === collectPaymentOrder?.id}
            onStartCheckout={(order) => handlePayOrder(order.id)}
            onCreatePaymentLinkForOrder={(order) => {
              const due = order.amountDue > 0 ? order.amountDue : order.amount;
              const dec = getRazorpayCurrencyDecimals(order.currency);
              const majorStr = (due / Math.pow(10, dec)).toFixed(dec);
              setCollectPaymentOrder(null);
              setPaymentLinkPrefill({
                amount: majorStr,
                currency: order.currency,
                description: order.receipt
                  ? `Payment for order ${order.receipt}`
                  : `Payment for order ${order.orderId}`,
                customerName: order.customerName || undefined,
                customerEmail: order.customerEmail || undefined,
                customerContact: order.customerContact || undefined,
                referenceId: order.orderId,
              });
              setIsPaymentLinkModalOpen(true);
            }}
          />
          <IssueRazorpayRefundModal
            payment={refundTargetPayment}
            onClose={() => setRefundTargetPayment(null)}
            integrationId={integrationId}
            onSuccess={async () => {
              setActiveTab("refunds");
              await Promise.all([loadDashboard(), loadRecords()]);
            }}
          />
        </>
      )}
    </div>
  );
}
