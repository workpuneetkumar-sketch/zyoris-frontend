"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Eye,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Tag,
  Truck,
  Unlink,
  Users,
  Warehouse,
  Webhook,
  X,
  Zap,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";
import { useIntegrations } from "@/hooks/useIntegrations";
import { resolveIntegrationUiPermissions } from "@/lib/utils/integrationPermissions";
import {
  getShopifyFinanceApi,
  getShopifyOrderDetailApi,
  getShopifyOverviewApi,
  getShopifyRecordsApi,
  getShopifyWarehousesApi,
  triggerShopifySyncApi,
} from "@/lib/api/shopifyApi";
import {
  cancelSyncRunApi,
  getIntegrationSyncErrorsApi,
  getSyncRunsApi,
  retrySyncErrorApi,
  testIntegrationConnectionApi,
} from "@/lib/api/integrationsApi";
import type {
  ShopifyCustomerRecord,
  ShopifyFinanceResponse,
  ShopifyOrderDetailResponse,
  ShopifyOrderRecord,
  ShopifyOverviewResponse,
  ShopifyProductRecord,
  ShopifyRecordsPage,
  ShopifyTabKey,
  ShopifyWarehouseMapping,
} from "@/types/shopify";
import type { SyncErrorItem, SyncRun } from "@/types/integrations";
import { ShopifyWebhooksPanel } from "./ShopifyWebhooksPanel";

const TABS: Array<{ key: ShopifyTabKey; label: string; icon: React.ComponentType<any> }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "products", label: "Products", icon: Package },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "customers", label: "Customers", icon: Users },
  { key: "inventory", label: "Inventory", icon: Warehouse },
  { key: "finance", label: "Finance", icon: CreditCard },
  { key: "fulfillments", label: "Fulfillments", icon: Truck },
  { key: "collections", label: "Collections", icon: FolderOpen },
  { key: "discounts", label: "Discounts", icon: Tag },
  { key: "sync", label: "Sync", icon: RefreshCw },
  { key: "webhooks", label: "Webhooks", icon: Webhook },
  { key: "settings", label: "Settings", icon: Settings },
];

const SYNC_ENTITIES = [
  { key: "shop", label: "Store Metadata" },
  { key: "locations", label: "Locations / Warehouses" },
  { key: "products", label: "Products & Variants" },
  { key: "inventory_items", label: "Inventory Items" },
  { key: "inventory_levels", label: "Inventory Levels" },
  { key: "customers", label: "Customers" },
  { key: "orders", label: "Orders & Finance" },
  { key: "fulfillment_orders", label: "Fulfillment Orders" },
  { key: "collections", label: "Collections" },
  { key: "discounts", label: "Discounts" },
];

function fmtMoney(amount: unknown, currency = "USD"): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${currency} 0.00`;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

function StatusBadge({ value }: { value?: string | null }) {
  const s = String(value || "UNKNOWN").toUpperCase();
  const cls =
    s.includes("ACTIVE") ||
    s.includes("PAID") ||
    s.includes("FULFILLED") ||
    s.includes("SUCCESS") ||
    s.includes("CONNECTED") ||
    s.includes("OPTED_IN") ||
    s.includes("SUBSCRIBED")
      ? "bg-success/10 text-success border-success/20"
      : s.includes("CANCEL") ||
          s.includes("FAIL") ||
          s.includes("ERROR") ||
          s.includes("REFUND") ||
          s.includes("DISCONNECT") ||
          s.includes("ARCHIV")
        ? "bg-error/10 text-error border-error/20"
        : "bg-warning/10 text-warning border-warning/20";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

export function ShopifyDashboard() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, userPermissions } = useAuth();
  const { hasPermission } = useRBAC();
  const {
    canUpdate: canManage,
    canDelete,
  } = resolveIntegrationUiPermissions({
    role: user?.role,
    userPermissions,
    hasPermission,
  });

  const {
    integrations,
    isLoading: integrationsLoading,
    reconnectIntegration,
    deleteIntegration,
    refresh: refreshIntegrations,
  } = useIntegrations();

  const shopifyIntegrations = useMemo(
    () => integrations.filter((i) => i.provider?.toUpperCase() === "SHOPIFY"),
    [integrations]
  );

  const requestedId = searchParams?.get("integrationId");
  const activeIntegration = useMemo(() => {
    if (requestedId) {
      return shopifyIntegrations.find((i) => i.id === requestedId) ?? shopifyIntegrations[0] ?? null;
    }
    return shopifyIntegrations[0] ?? null;
  }, [requestedId, shopifyIntegrations]);

  const integrationId = activeIntegration?.id ?? null;

  const [activeTab, setActiveTab] = useState<ShopifyTabKey>("overview");
  const [overview, setOverview] = useState<ShopifyOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Records tabs
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [productsPage, setProductsPage] = useState<ShopifyRecordsPage<ShopifyProductRecord> | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [ordersPage, setOrdersPage] = useState<ShopifyRecordsPage<ShopifyOrderRecord> | null>(null);
  const [customersPage, setCustomersPage] = useState<ShopifyRecordsPage<ShopifyCustomerRecord> | null>(null);
  const [inventoryPage, setInventoryPage] = useState<ShopifyRecordsPage<Record<string, any>> | null>(null);
  const [warehouses, setWarehouses] = useState<ShopifyWarehouseMapping[]>([]);
  const [financeData, setFinanceData] = useState<ShopifyFinanceResponse | null>(null);
  const [fulfillmentsPage, setFulfillmentsPage] = useState<ShopifyRecordsPage<Record<string, any>> | null>(null);
  const [fulfillmentOrdersPage, setFulfillmentOrdersPage] = useState<ShopifyRecordsPage<Record<string, any>> | null>(null);
  const [collectionsPage, setCollectionsPage] = useState<ShopifyRecordsPage<Record<string, any>> | null>(null);
  const [discountsPage, setDiscountsPage] = useState<ShopifyRecordsPage<Record<string, any>> | null>(null);

  // Order Detail Modal
  const [orderDetail, setOrderDetail] = useState<ShopifyOrderDetailResponse | null>(null);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);

  // Sync Tab
  const [syncRuns, setSyncRuns] = useState<SyncRun[]>([]);
  const [syncRunsTotal, setSyncRunsTotal] = useState(0);
  const [syncErrors, setSyncErrors] = useState<SyncErrorItem[]>([]);
  const [syncErrorsPage, setSyncErrorsPage] = useState(1);
  const [syncErrorsTotal, setSyncErrorsTotal] = useState(0);
  const [syncLoading, setSyncLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState<string | null>(null);

  // Settings Tab
  const [testResult, setTestResult] = useState<Record<string, any> | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!integrationId) return;
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const res = await getShopifyOverviewApi(integrationId);
      setOverview(res);
    } catch (err: any) {
      setOverviewError(
        err?.response?.data?.message || err?.message || "Failed to load Shopify store overview."
      );
    } finally {
      setOverviewLoading(false);
    }
  }, [integrationId]);

  const loadActiveTab = useCallback(async () => {
    if (!integrationId) return;
    setRecordsLoading(true);
    setRecordsError(null);
    try {
      if (activeTab === "overview") {
        await loadOverview();
      } else if (activeTab === "products") {
        setProductsPage(
          await getShopifyRecordsApi<ShopifyProductRecord>(integrationId, "products", {
            page,
            limit: 20,
            search: search || undefined,
          })
        );
      } else if (activeTab === "orders") {
        setOrdersPage(
          await getShopifyRecordsApi<ShopifyOrderRecord>(integrationId, "orders", {
            page,
            limit: 20,
            search: search || undefined,
          })
        );
      } else if (activeTab === "customers") {
        setCustomersPage(
          await getShopifyRecordsApi<ShopifyCustomerRecord>(integrationId, "customers", {
            page,
            limit: 20,
            search: search || undefined,
          })
        );
      } else if (activeTab === "inventory") {
        const [wh, inv] = await Promise.all([
          getShopifyWarehousesApi(integrationId),
          getShopifyRecordsApi(integrationId, "inventory_levels", {
            page,
            limit: 20,
            search: search || undefined,
          }),
        ]);
        setWarehouses(wh.locations);
        setInventoryPage(inv);
      } else if (activeTab === "finance") {
        setFinanceData(await getShopifyFinanceApi(integrationId, { page, limit: 20 }));
      } else if (activeTab === "fulfillments") {
        const [ful, fo] = await Promise.all([
          getShopifyRecordsApi(integrationId, "fulfillments", { page, limit: 20, search: search || undefined }),
          getShopifyRecordsApi(integrationId, "fulfillment_orders", { page, limit: 20, search: search || undefined }),
        ]);
        setFulfillmentsPage(ful);
        setFulfillmentOrdersPage(fo);
      } else if (activeTab === "collections") {
        setCollectionsPage(
          await getShopifyRecordsApi(integrationId, "collections", {
            page,
            limit: 20,
            search: search || undefined,
          })
        );
      } else if (activeTab === "discounts") {
        setDiscountsPage(
          await getShopifyRecordsApi(integrationId, "discounts", {
            page,
            limit: 20,
            search: search || undefined,
          })
        );
      } else if (activeTab === "sync") {
        setSyncLoading(true);
        const [runsRes, errsRes] = await Promise.all([
          getSyncRunsApi(integrationId, { page, limit: 15 }),
          getIntegrationSyncErrorsApi(integrationId, { page: syncErrorsPage, limit: 20 }),
        ]);
        setSyncRuns(runsRes.data || []);
        setSyncRunsTotal(runsRes.total ?? runsRes.data?.length ?? 0);
        setSyncErrors(errsRes.data || []);
        setSyncErrorsTotal(errsRes.total ?? errsRes.data?.length ?? 0);
        setSyncLoading(false);
      }
    } catch (err: any) {
      setRecordsError(
        err?.response?.data?.message || err?.message || `Failed to load Shopify ${activeTab}.`
      );
    } finally {
      setRecordsLoading(false);
      setSyncLoading(false);
    }
  }, [integrationId, activeTab, page, syncErrorsPage, search, loadOverview]);

  useEffect(() => {
    void loadActiveTab();
  }, [loadActiveTab]);

  useEffect(() => {
    if (integrationId && !overview && activeTab !== "overview") {
      void loadOverview();
    }
  }, [integrationId, overview, activeTab, loadOverview]);

  const handleTabChange = (tab: ShopifyTabKey) => {
    setActiveTab(tab);
    setPage(1);
    setSyncErrorsPage(1);
    setSearch("");
  };

  const handleSync = async (opts: { label: string; entityType?: string; fullSync?: boolean; async?: boolean }) => {
    if (!integrationId || isSyncing) return;
    setIsSyncing(opts.label);
    try {
      const res = await triggerShopifySyncApi(integrationId, {
        entityType: opts.entityType,
        fullSync: opts.fullSync,
        async: opts.async,
      });
      toast.success(
        res?.message ||
          (opts.async
            ? `Queued ${opts.label} sync job.`
            : `${opts.label} sync completed.`)
      );
      await Promise.all([loadOverview(), loadActiveTab()]);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || err?.message || `Failed to trigger ${opts.label} sync.`
      );
    } finally {
      setIsSyncing(null);
    }
  };

  const handleOpenOrderDetail = async (externalOrderId: string) => {
    if (!integrationId) return;
    setOrderDetailLoading(true);
    setOrderDetail(null);
    try {
      const res = await getShopifyOrderDetailApi(integrationId, externalOrderId);
      setOrderDetail(res);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load order details.");
    } finally {
      setOrderDetailLoading(false);
    }
  };

  const handleTestHealth = async () => {
    if (!integrationId) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testIntegrationConnectionApi(integrationId);
      setTestResult(res);
      if (res.success) {
        toast.success(`Shopify connection healthy (${res.latencyMs ?? res.responseTimeMs ?? 0}ms).`);
      } else {
        toast.error(res.error?.message || "Connection test failed.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Connection test failed.");
    } finally {
      setIsTesting(false);
    }
  };

  const handleReconnect = async () => {
    if (!integrationId) return;
    setIsReconnecting(true);
    try {
      const res = await reconnectIntegration(integrationId);
      const authUrl =
        res?.authorizationUrl || (res as any)?.authUrl || (res as any)?.url;
      if (authUrl) {
        toast.info("Redirecting to Shopify to complete authorization...");
        window.location.href = authUrl;
        return;
      }
      toast.info("No OAuth redirect URL returned.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to start Shopify reconnect.");
    } finally {
      setIsReconnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!integrationId) return;
    setIsDisconnecting(true);
    try {
      await deleteIntegration(integrationId);
      toast.success("Shopify store disconnected and webhook cleanup attempted.");
      await refreshIntegrations();
      router.push("/integrations");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to disconnect Shopify.");
    } finally {
      setIsDisconnecting(false);
      setConfirmDisconnect(false);
    }
  };

  if (integrationsLoading && !activeIntegration) {
    return (
      <div className="p-12 text-center text-xs text-text-muted">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
        Loading Shopify connection...
      </div>
    );
  }

  if (!activeIntegration || !integrationId) {
    return (
      <div className="max-w-xl mx-auto p-10 rounded-2xl border border-border bg-surface text-center space-y-4">
        <ShoppingBag className="w-10 h-10 text-primary mx-auto" />
        <h1 className="text-lg font-bold text-text">No Shopify Store Connected</h1>
        <p className="text-xs text-text-muted">
          Connect your Shopify store from the Integration Marketplace to sync products, variants,
          inventory, warehouses, customers, orders, refunds, and fulfillments.
        </p>
        <Link
          href="/integrations"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-dark"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Go to Integration Marketplace
        </Link>
      </div>
    );
  }

  const counts = overview?.counts;
  const store = overview?.store;
  const integMeta = overview?.integration;
  const primaryCurrency = store?.currency || "USD";

  const renderPagination = (total: number, limit = 20) => {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    if (totalPages <= 1) return null;
    return (
      <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs text-text-muted">
        <span>
          Page {page} of {totalPages} ({total} total)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-border hover:bg-surface-secondary disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="p-1.5 rounded-lg border border-border hover:bg-surface-secondary disabled:opacity-40"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Integration Marketplace
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-text">
              {store?.name || activeIntegration.name || "Shopify Store"}
            </h1>
            <StatusBadge value={integMeta?.status || activeIntegration.status} />
            {integMeta?.expiringOfflineToken && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">
                Expiring Offline Token
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted font-mono">
            {integMeta?.shopDomain || store?.myshopifyDomain || "Connected store"} • API{" "}
            {integMeta?.apiVersion || "2026-10"}
            {integMeta?.lastSyncedAt
              ? ` • Last sync ${new Date(integMeta.lastSyncedAt).toLocaleString()}`
              : " • Not synced yet"}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {shopifyIntegrations.length > 1 && (
            <select
              value={integrationId}
              onChange={(e) =>
                router.push(`/integrations/shopify?integrationId=${encodeURIComponent(e.target.value)}`)
              }
              className="px-3 py-2 rounded-xl border border-border bg-surface text-xs text-text"
            >
              {shopifyIntegrations.map((si) => (
                <option key={si.id} value={si.id}>
                  {si.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadActiveTab()}
            className="px-3 py-2 rounded-xl border border-border bg-surface text-text text-xs font-medium hover:bg-surface-hover flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => void handleSync({ label: "Incremental", fullSync: false, async: false })}
              disabled={Boolean(isSyncing)}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-dark flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {isSyncing ? `Syncing ${isSyncing}...` : "Sync Now"}
            </button>
          )}
        </div>
      </div>

      {!canManage && (
        <div className="p-3 rounded-xl bg-warning/10 border border-warning/20 text-warning text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          Read-only view. Sync, webhook registration, reconnect, and disconnect require integration management permissions.
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border pb-1">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => handleTabChange(key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
              activeTab === key
                ? "bg-primary text-primary-foreground"
                : "text-text-muted hover:text-text hover:bg-surface-secondary"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Search bar for data tabs */}
      {["products", "orders", "customers", "inventory", "fulfillments", "collections", "discounts"].includes(activeTab) && (
        <div className="flex items-center gap-2 max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${activeTab}...`}
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-border bg-surface text-xs text-text focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      )}

      {recordsError && activeTab !== "overview" && (
        <div className="p-4 rounded-xl border border-error/30 bg-error/5 text-error text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{recordsError}</span>
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {overviewLoading && !overview ? (
            <div className="p-10 rounded-2xl border border-border bg-surface text-center text-xs text-text-muted">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
              Loading store metrics...
            </div>
          ) : overviewError ? (
            <div className="p-5 rounded-2xl border border-error/30 bg-error/5 text-error text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{overviewError}</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: "Products", val: counts?.products ?? 0 },
                  { label: "Variants", val: counts?.variants ?? 0 },
                  { label: "Customers", val: counts?.customers ?? 0 },
                  { label: "Orders", val: counts?.orders ?? 0 },
                  { label: "Locations", val: counts?.locations ?? 0 },
                  { label: "Stock Lines", val: counts?.inventoryLevels ?? 0 },
                ].map((k) => (
                  <div key={k.label} className="p-4 rounded-2xl border border-border bg-surface">
                    <span className="text-[11px] text-text-muted block">{k.label}</span>
                    <span className="text-xl font-bold text-text mt-1 block">{k.val}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Revenue by Currency */}
                <div className="p-5 rounded-2xl border border-border bg-surface space-y-3">
                  <h3 className="text-sm font-bold text-text">Revenue Summary (Synced Orders)</h3>
                  {Object.keys(overview?.metrics.salesByCurrency ?? {}).length === 0 ? (
                    <p className="text-xs text-text-muted">No synced orders yet. Run a sync to populate revenue metrics.</p>
                  ) : (
                    <div className="space-y-2">
                      {Object.entries(overview!.metrics.salesByCurrency).map(([cur, s]) => (
                        <div key={cur} className="grid grid-cols-4 gap-2 p-3 rounded-xl bg-surface-secondary border border-border text-xs">
                          <div>
                            <span className="text-text-muted text-[10px] block">{cur} Orders</span>
                            <span className="font-bold text-text">{s.orderCount}</span>
                          </div>
                          <div>
                            <span className="text-text-muted text-[10px] block">Gross</span>
                            <span className="font-bold text-text">{fmtMoney(s.grossSales, cur)}</span>
                          </div>
                          <div>
                            <span className="text-text-muted text-[10px] block">Refunds</span>
                            <span className="font-bold text-error">{fmtMoney(s.refunds, cur)}</span>
                          </div>
                          <div>
                            <span className="text-text-muted text-[10px] block">Net</span>
                            <span className="font-bold text-success">{fmtMoney(s.netSales, cur)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Store Details & Webhook Health */}
                <div className="p-5 rounded-2xl border border-border bg-surface space-y-3">
                  <h3 className="text-sm font-bold text-text">Store & Webhook Health</h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-text-muted block text-[11px]">Primary Domain</span>
                      <span className="font-medium text-text font-mono">
                        {store?.primaryDomain || store?.myshopifyDomain || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-text-muted block text-[11px]">Plan / Currency</span>
                      <span className="font-medium text-text">
                        {store?.planName || "—"} • {primaryCurrency}
                      </span>
                    </div>
                    <div>
                      <span className="text-text-muted block text-[11px]">Timezone</span>
                      <span className="font-medium text-text">{store?.timezone || "—"}</span>
                    </div>
                    <div>
                      <span className="text-text-muted block text-[11px]">Webhooks Active / Failed</span>
                      <span className="font-medium text-text">
                        {overview?.metrics.webhooks.activeSubscriptions ?? 0} active •{" "}
                        <span className={(overview?.metrics.webhooks.failedEvents ?? 0) > 0 ? "text-error font-bold" : "text-success"}>
                          {overview?.metrics.webhooks.failedEvents ?? 0} failed
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-border text-[11px] text-text-muted">
                    Additional resources: {counts?.transactions ?? 0} transactions, {counts?.refunds ?? 0} refunds,{" "}
                    {counts?.fulfillments ?? 0} fulfillments, {counts?.collections ?? 0} collections, {counts?.discounts ?? 0} discounts.
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* PRODUCTS */}
      {activeTab === "products" && (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          {recordsLoading ? (
            <div className="p-10 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />Loading products...</div>
          ) : (productsPage?.data.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-xs text-text-muted">No synced Shopify products yet. Run a Products sync to import catalog and variants.</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Vendor / Type</th>
                      <th className="px-4 py-2.5">Variants</th>
                      <th className="px-4 py-2.5">Price Range</th>
                      <th className="px-4 py-2.5">Total Stock</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {productsPage?.data.map((prod) => {
                      const isExp = expandedProductId === prod.externalId;
                      return (
                        <React.Fragment key={prod.externalId}>
                          <tr className="hover:bg-surface-secondary/30">
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setExpandedProductId(isExp ? null : prod.externalId)}
                                className="flex items-center gap-2 text-left font-semibold text-text hover:text-primary"
                              >
                                {isExp ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                <span>{prod.title}</span>
                              </button>
                            </td>
                            <td className="px-4 py-3 text-text-secondary">
                              {prod.vendor || "—"} {prod.productType ? `• ${prod.productType}` : ""}
                            </td>
                            <td className="px-4 py-3 text-text">{prod.variantCount ?? prod.variants?.length ?? 0}</td>
                            <td className="px-4 py-3 text-text font-mono">
                              {prod.minPrice === prod.maxPrice
                                ? fmtMoney(prod.minPrice, primaryCurrency)
                                : `${fmtMoney(prod.minPrice, primaryCurrency)} – ${fmtMoney(prod.maxPrice, primaryCurrency)}`}
                            </td>
                            <td className="px-4 py-3 font-semibold text-text">{prod.totalInventory ?? 0}</td>
                            <td className="px-4 py-3"><StatusBadge value={prod.status} /></td>
                          </tr>
                          {isExp && (
                            <tr className="bg-surface-secondary/30">
                              <td colSpan={6} className="px-6 py-3">
                                <div className="text-[11px] font-bold text-text mb-2">Variants ({prod.variants?.length ?? 0})</div>
                                <table className="w-full text-[11px] border border-border rounded-lg overflow-hidden">
                                  <thead className="bg-surface text-text-muted text-left">
                                    <tr>
                                      <th className="px-3 py-1.5">Variant</th>
                                      <th className="px-3 py-1.5">SKU</th>
                                      <th className="px-3 py-1.5">Barcode</th>
                                      <th className="px-3 py-1.5">Price</th>
                                      <th className="px-3 py-1.5">Qty</th>
                                      <th className="px-3 py-1.5">ERP Product ID</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border bg-surface">
                                    {(prod.variants ?? []).map((v) => (
                                      <tr key={v.id}>
                                        <td className="px-3 py-1.5 text-text">{v.title}</td>
                                        <td className="px-3 py-1.5 font-mono text-text-secondary">{v.sku || "—"}</td>
                                        <td className="px-3 py-1.5 font-mono text-text-muted">
                                          {v.barcodes && v.barcodes.length > 0
                                            ? v.barcodes.map((b) => (b.type ? `${b.type}:${b.value}` : b.value)).join(", ")
                                            : v.barcode || "—"}
                                        </td>
                                        <td className="px-3 py-1.5 font-mono text-text">{fmtMoney(v.price, primaryCurrency)}</td>
                                        <td className="px-3 py-1.5 font-semibold text-text">{v.inventoryQuantity ?? 0}</td>
                                        <td className="px-3 py-1.5 font-mono text-text-muted">{v.erpProductId || "Synced"}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {renderPagination(productsPage?.total ?? 0)}
            </>
          )}
        </div>
      )}

      {/* ORDERS */}
      {activeTab === "orders" && (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          {recordsLoading ? (
            <div className="p-10 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />Loading orders...</div>
          ) : (ordersPage?.data.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-xs text-text-muted">No synced Shopify orders yet.</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Customer</th>
                      <th className="px-4 py-2.5">Items</th>
                      <th className="px-4 py-2.5">Total</th>
                      <th className="px-4 py-2.5">Payment</th>
                      <th className="px-4 py-2.5">Fulfillment</th>
                      <th className="px-4 py-2.5">ERP SalesOrder</th>
                      <th className="px-4 py-2.5 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ordersPage?.data.map((o) => (
                      <tr key={o.externalId} className="hover:bg-surface-secondary/30">
                        <td className="px-4 py-3 font-mono font-semibold text-text">{o.orderNumber}</td>
                        <td className="px-4 py-3 text-text-secondary">
                          <div className="font-medium text-text">{o.customerName || "Guest"}</div>
                          <div className="text-[11px] text-text-muted">{o.email || "—"}</div>
                        </td>
                        <td className="px-4 py-3 text-text">{o.lineItemCount ?? 0}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-text">{fmtMoney(o.totalPrice, o.currency)}</td>
                        <td className="px-4 py-3"><StatusBadge value={o.financialStatus} /></td>
                        <td className="px-4 py-3"><StatusBadge value={o.cancelledAt ? "CANCELLED" : o.fulfillmentStatus} /></td>
                        <td className="px-4 py-3 font-mono text-[11px] text-text-muted">
                          {o.erpOrderNumber || "—"} {o.erpStatus ? `(${o.erpStatus})` : ""}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleOpenOrderDetail(o.externalId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-surface-hover text-xs font-semibold text-text"
                          >
                            <Eye className="w-3 h-3" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {renderPagination(ordersPage?.total ?? 0)}
            </>
          )}
        </div>
      )}

      {/* CUSTOMERS */}
      {activeTab === "customers" && (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          {recordsLoading ? (
            <div className="p-10 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />Loading customers...</div>
          ) : (customersPage?.data.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-xs text-text-muted">No synced Shopify customers yet.</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Customer</th>
                      <th className="px-4 py-2.5">Email / Phone</th>
                      <th className="px-4 py-2.5">Orders</th>
                      <th className="px-4 py-2.5">Total Spent</th>
                      <th className="px-4 py-2.5">Marketing</th>
                      <th className="px-4 py-2.5">Tags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {customersPage?.data.map((c) => (
                      <tr key={c.externalId} className="hover:bg-surface-secondary/30">
                        <td className="px-4 py-3 font-semibold text-text">{c.name}</td>
                        <td className="px-4 py-3 text-text-secondary">
                          <div>{c.email || "—"}</div>
                          <div className="text-[11px] text-text-muted">{c.phone || ""}</div>
                        </td>
                        <td className="px-4 py-3 text-text">{c.ordersCount ?? 0}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-text">{fmtMoney(c.totalSpent, c.currency || primaryCurrency)}</td>
                        <td className="px-4 py-3">
                          <StatusBadge value={c.emailMarketingConsent?.marketingState || c.emailMarketingConsent?.state || "UNKNOWN"} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(c.tags ?? []).slice(0, 3).map((t) => (
                              <span key={t} className="px-1.5 py-0.5 rounded bg-surface-secondary border border-border text-[10px]">
                                {t}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {renderPagination(customersPage?.total ?? 0)}
            </>
          )}
        </div>
      )}

      {/* INVENTORY */}
      {activeTab === "inventory" && (
        <div className="space-y-5">
          {/* Warehouse Mapping */}
          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
              <h3 className="text-xs font-bold text-text">
                Shopify Locations → Zyoris Warehouses ({warehouses.length})
              </h3>
            </div>
            {warehouses.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">No locations synced yet. Run a Locations sync.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Shopify Location</th>
                      <th className="px-4 py-2.5">Zyoris Warehouse</th>
                      <th className="px-4 py-2.5">SKUs</th>
                      <th className="px-4 py-2.5">On Hand</th>
                      <th className="px-4 py-2.5">Reserved</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {warehouses.map((w) => (
                      <tr key={w.shopifyLocationId}>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-text">{w.name}</div>
                          <div className="text-[11px] text-text-muted">{[w.city, w.state, w.country].filter(Boolean).join(", ") || w.shopifyLocationId}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-text-secondary">
                          {w.warehouse ? `${w.warehouse.code} (${w.warehouse.name})` : "Pending"}
                        </td>
                        <td className="px-4 py-2.5 text-text">{w.stockSummary.skuCount}</td>
                        <td className="px-4 py-2.5 font-semibold text-text">{w.stockSummary.onHand}</td>
                        <td className="px-4 py-2.5 text-text-secondary">{w.stockSummary.reserved}</td>
                        <td className="px-4 py-2.5"><StatusBadge value={w.isActive ? "ACTIVE" : "INACTIVE"} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Inventory Levels */}
          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
              <h3 className="text-xs font-bold text-text">Stock Levels ({inventoryPage?.total ?? 0})</h3>
            </div>
            {(inventoryPage?.data.length ?? 0) === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">No inventory levels synced yet.</div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-secondary/50 text-text-muted text-left">
                      <tr>
                        <th className="px-4 py-2.5">SKU / Item</th>
                        <th className="px-4 py-2.5">Location</th>
                        <th className="px-4 py-2.5">Available</th>
                        <th className="px-4 py-2.5">On Hand</th>
                        <th className="px-4 py-2.5">Committed / Reserved</th>
                        <th className="px-4 py-2.5">Damaged</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {inventoryPage?.data.map((row) => (
                        <tr key={row.externalId}>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-text">{row.productTitle || row.variantTitle || row.sku || row.inventoryItemId}</div>
                            <div className="font-mono text-[11px] text-text-muted">{row.sku || "No SKU"}</div>
                          </td>
                          <td className="px-4 py-2.5 text-text-secondary">{row.locationName || row.locationId}</td>
                          <td className="px-4 py-2.5 font-semibold text-text">{row.available ?? 0}</td>
                          <td className="px-4 py-2.5 text-text">{row.onHand ?? 0}</td>
                          <td className="px-4 py-2.5 text-text-secondary">{row.committed ?? row.reserved ?? 0}</td>
                          <td className="px-4 py-2.5 text-text-secondary">{row.damaged ?? 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {renderPagination(inventoryPage?.total ?? 0)}
              </>
            )}
          </div>
        </div>
      )}

      {/* FINANCE */}
      {activeTab === "finance" && (
        <div className="space-y-5">
          {recordsLoading ? (
            <div className="p-10 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />Loading transactions & reconciliation...</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-border bg-surface space-y-2">
                  <h3 className="text-sm font-bold text-text">Payment Totals by Currency</h3>
                  {Object.keys(financeData?.totalsByCurrency ?? {}).length === 0 ? (
                    <p className="text-xs text-text-muted">No synced transactions yet.</p>
                  ) : (
                    Object.entries(financeData!.totalsByCurrency).map(([cur, t]) => (
                      <div key={cur} className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-surface-secondary border border-border text-xs">
                        <div><span className="text-[10px] text-text-muted block">{cur} Captured</span><span className="font-bold text-success">{fmtMoney(t.captured, cur)}</span></div>
                        <div><span className="text-[10px] text-text-muted block">Pending</span><span className="font-bold text-warning">{fmtMoney(t.pending, cur)}</span></div>
                        <div><span className="text-[10px] text-text-muted block">Refunded</span><span className="font-bold text-error">{fmtMoney(t.refunded, cur)}</span></div>
                        <div><span className="text-[10px] text-text-muted block">Net</span><span className="font-bold text-text">{fmtMoney(t.net, cur)}</span></div>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-5 rounded-2xl border border-border bg-surface space-y-2">
                  <h3 className="text-sm font-bold text-text">Order Payment Reconciliation</h3>
                  <p className="text-xs text-text-muted">
                    Checked {financeData?.reconciliation.checkedOrders ?? 0} order(s) •{" "}
                    <span className={(financeData?.reconciliation.mismatchCount ?? 0) > 0 ? "text-error font-bold" : "text-success font-bold"}>
                      {financeData?.reconciliation.mismatchCount ?? 0} variance(s)
                    </span>
                  </p>
                  {(financeData?.reconciliation.mismatches ?? []).slice(0, 5).map((m) => (
                    <div key={m.externalOrderId} className="flex justify-between text-xs p-2 rounded-lg bg-warning/10 border border-warning/20">
                      <span className="font-mono">{m.orderNumber}</span>
                      <span>Variance: {fmtMoney(m.variance, m.currency)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-surface overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
                  <h4 className="text-xs font-bold text-text">Transactions ({financeData?.transactions.total ?? 0})</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-secondary/50 text-text-muted text-left">
                      <tr>
                        <th className="px-4 py-2.5">Order</th>
                        <th className="px-4 py-2.5">Kind</th>
                        <th className="px-4 py-2.5">Gateway</th>
                        <th className="px-4 py-2.5">Amount</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(financeData?.transactions.data ?? []).map((tx: any) => (
                        <tr key={tx.externalId}>
                          <td className="px-4 py-2.5 font-mono text-text">{tx.orderName || tx.orderId}</td>
                          <td className="px-4 py-2.5 text-text-secondary">{tx.kind}</td>
                          <td className="px-4 py-2.5 text-text-secondary">{tx.gateway || "—"}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-text">{fmtMoney(tx.amount, tx.currency)}</td>
                          <td className="px-4 py-2.5"><StatusBadge value={tx.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {renderPagination(financeData?.transactions.total ?? 0)}
              </div>

              <div className="rounded-2xl border border-border bg-surface overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
                  <h4 className="text-xs font-bold text-text">Payments ({financeData?.payments.total ?? 0})</h4>
                </div>
                {(financeData?.payments.data.length ?? 0) === 0 ? (
                  <div className="p-6 text-center text-xs text-text-muted">No synced payments yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-surface-secondary/50 text-text-muted text-left">
                        <tr>
                          <th className="px-4 py-2.5">Order</th>
                          <th className="px-4 py-2.5">Kind</th>
                          <th className="px-4 py-2.5">Gateway</th>
                          <th className="px-4 py-2.5">Amount</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {(financeData?.payments.data ?? []).map((pay: any) => (
                          <tr key={pay.externalId}>
                            <td className="px-4 py-2.5 font-mono text-text">{pay.orderName || pay.orderId}</td>
                            <td className="px-4 py-2.5 text-text-secondary">{pay.kind}</td>
                            <td className="px-4 py-2.5 text-text-secondary">{pay.gateway || "—"}</td>
                            <td className="px-4 py-2.5 font-mono font-semibold text-text">{fmtMoney(pay.amount, pay.currency)}</td>
                            <td className="px-4 py-2.5"><StatusBadge value={pay.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {renderPagination(financeData?.payments.total ?? 0)}
              </div>

              <div className="rounded-2xl border border-border bg-surface overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
                  <h4 className="text-xs font-bold text-text">Refunds ({financeData?.refunds.total ?? 0})</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-secondary/50 text-text-muted text-left">
                      <tr>
                        <th className="px-4 py-2.5">Order</th>
                        <th className="px-4 py-2.5">Amount</th>
                        <th className="px-4 py-2.5">Note</th>
                        <th className="px-4 py-2.5">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(financeData?.refunds.data ?? []).map((r: any) => (
                        <tr key={r.externalId}>
                          <td className="px-4 py-2.5 font-mono text-text">{r.orderName || r.orderId}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-error">{fmtMoney(r.totalRefunded, r.currency)}</td>
                          <td className="px-4 py-2.5 text-text-secondary">{r.note || "—"}</td>
                          <td className="px-4 py-2.5 text-text-muted">{r.createdAt ? new Date(r.createdAt).toLocaleString() : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {renderPagination(financeData?.refunds.total ?? 0)}
              </div>
            </>
          )}
        </div>
      )}

      {/* FULFILLMENTS */}
      {activeTab === "fulfillments" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
              <h4 className="text-xs font-bold text-text">Shipments & Fulfillments ({fulfillmentsPage?.total ?? 0})</h4>
            </div>
            {(fulfillmentsPage?.data.length ?? 0) === 0 ? (
              <div className="p-8 text-center text-xs text-text-muted">No fulfillments synced yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Shipment</th>
                      <th className="px-4 py-2.5">Location</th>
                      <th className="px-4 py-2.5">Tracking</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {fulfillmentsPage?.data.map((f: any) => (
                      <tr key={f.externalId}>
                        <td className="px-4 py-2.5 font-mono text-text">{f.orderName || f.orderId}</td>
                        <td className="px-4 py-2.5 text-text-secondary">{f.name || f.externalId}</td>
                        <td className="px-4 py-2.5 text-text-secondary">{f.locationName || "—"}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">
                          {f.trackingUrl ? (
                            <a href={f.trackingUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                              {f.trackingNumber || "Track"}
                            </a>
                          ) : (
                            f.trackingNumber || "—"
                          )}
                        </td>
                        <td className="px-4 py-2.5"><StatusBadge value={f.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {renderPagination(fulfillmentsPage?.total ?? 0)}
          </div>

          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
              <h4 className="text-xs font-bold text-text">Fulfillment Orders ({fulfillmentOrdersPage?.total ?? 0})</h4>
            </div>
            {(fulfillmentOrdersPage?.data.length ?? 0) === 0 ? (
              <div className="p-8 text-center text-xs text-text-muted">No fulfillment orders synced yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Assigned Location</th>
                      <th className="px-4 py-2.5">Delivery Method</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {fulfillmentOrdersPage?.data.map((fo: any) => (
                      <tr key={fo.externalId}>
                        <td className="px-4 py-2.5 font-mono text-text">{fo.orderName || fo.orderId}</td>
                        <td className="px-4 py-2.5 text-text-secondary">{fo.assignedLocationName || "—"}</td>
                        <td className="px-4 py-2.5 text-text-secondary">{fo.deliveryMethod || "—"}</td>
                        <td className="px-4 py-2.5"><StatusBadge value={fo.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {renderPagination(fulfillmentOrdersPage?.total ?? 0)}
          </div>
        </div>
      )}

      {/* COLLECTIONS */}
      {activeTab === "collections" && (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          {recordsLoading ? (
            <div className="p-10 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />Loading collections...</div>
          ) : (collectionsPage?.data.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-xs text-text-muted">No synced Shopify collections yet. Run a Collections sync.</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Collection</th>
                      <th className="px-4 py-2.5">Handle</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Products</th>
                      <th className="px-4 py-2.5">Sort Order</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {collectionsPage?.data.map((col: any) => (
                      <tr key={col.externalId}>
                        <td className="px-4 py-3 font-semibold text-text">{col.title}</td>
                        <td className="px-4 py-3 font-mono text-text-secondary">{col.handle || "—"}</td>
                        <td className="px-4 py-3"><StatusBadge value={col.isSmartCollection ? "SMART" : "MANUAL"} /></td>
                        <td className="px-4 py-3 text-text">{col.productsCount ?? "—"}</td>
                        <td className="px-4 py-3 text-text-muted">{col.sortOrder || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {renderPagination(collectionsPage?.total ?? 0)}
            </>
          )}
        </div>
      )}

      {/* DISCOUNTS */}
      {activeTab === "discounts" && (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          {recordsLoading ? (
            <div className="p-10 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />Loading discounts...</div>
          ) : (discountsPage?.data.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-xs text-text-muted">No synced Shopify discounts yet. Run a Discounts sync.</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Title</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Codes</th>
                      <th className="px-4 py-2.5">Usage</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {discountsPage?.data.map((disc: any) => (
                      <tr key={disc.externalId}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-text">{disc.title}</div>
                          {disc.summary && <div className="text-[11px] text-text-muted">{disc.summary}</div>}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-text-secondary">{disc.type || "Discount"}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-text-secondary">
                          {Array.isArray(disc.codes) && disc.codes.length > 0
                            ? disc.codes.map((c: any) => c.code).filter(Boolean).join(", ")
                            : "Automatic"}
                        </td>
                        <td className="px-4 py-3 text-text">{disc.usageCount ?? 0}</td>
                        <td className="px-4 py-3"><StatusBadge value={disc.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {renderPagination(discountsPage?.total ?? 0)}
            </>
          )}
        </div>
      )}

      {/* SYNC */}
      {activeTab === "sync" && (
        <div className="space-y-5">
          {canManage && (
            <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-text">Synchronization Controls</h3>
                  <p className="text-xs text-text-muted">
                    Run incremental delta sync, full resync, or target individual Shopify resources.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={Boolean(isSyncing)}
                    onClick={() => void handleSync({ label: "Incremental", fullSync: false })}
                    className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-dark disabled:opacity-50"
                  >
                    Incremental Sync
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(isSyncing)}
                    onClick={() => void handleSync({ label: "Full Sync", fullSync: true, async: true })}
                    className="px-3.5 py-2 rounded-xl border border-border bg-surface text-text text-xs font-semibold hover:bg-surface-hover disabled:opacity-50"
                  >
                    Full Sync (Queued)
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {SYNC_ENTITIES.map((ent) => (
                  <button
                    key={ent.key}
                    type="button"
                    disabled={Boolean(isSyncing)}
                    onClick={() => void handleSync({ label: ent.label, entityType: ent.key })}
                    className="px-3 py-2 rounded-xl border border-border bg-surface-secondary hover:bg-surface-hover text-xs font-medium text-text text-left flex items-center justify-between disabled:opacity-50"
                  >
                    <span className="truncate">{ent.label}</span>
                    {isSyncing === ent.label ? (
                      <Loader2 className="w-3 h-3 animate-spin text-primary shrink-0" />
                    ) : (
                      <RefreshCw className="w-3 h-3 text-text-muted shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-surface-secondary/40">
              <h4 className="text-xs font-bold text-text">Sync History ({syncRunsTotal || syncRuns.length})</h4>
            </div>
            {syncLoading ? (
              <div className="p-8 text-center text-xs text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" /></div>
            ) : syncRuns.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-muted">No sync runs recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-secondary/50 text-text-muted text-left">
                    <tr>
                      <th className="px-4 py-2.5">Entities</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Processed / Failed</th>
                      <th className="px-4 py-2.5">Started</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {syncRuns.map((run) => {
                      const runAny = run as Record<string, any>;
                      const okCount = runAny.successfulRecords ?? run.recordsWritten ?? 0;
                      const failCount = runAny.failedRecords ?? run.recordsFailed ?? run.failed ?? 0;
                      return (
                        <tr key={run.id}>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-text">{runAny.entityType || run.direction || "ALL"}</td>
                          <td className="px-4 py-2.5"><StatusBadge value={run.status} /></td>
                          <td className="px-4 py-2.5 text-text-secondary">
                            {okCount} ok / {failCount} failed
                          </td>
                          <td className="px-4 py-2.5 text-text-muted">{run.startedAt ? new Date(run.startedAt).toLocaleString() : "—"}</td>
                          <td className="px-4 py-2.5 text-right">
                            {canManage && (run.status === "RUNNING" || run.status === "PENDING") && (
                              <button
                                type="button"
                                onClick={() =>
                                  void cancelSyncRunApi(integrationId, run.id).then(() => {
                                    toast.info("Cancel requested.");
                                    void loadActiveTab();
                                  })
                                }
                                className="px-2 py-1 rounded border border-error/30 text-error text-[11px] font-semibold"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {renderPagination(syncRunsTotal, 15)}
          </div>

          {syncErrors.length > 0 && (
            <div className="rounded-2xl border border-error/20 bg-surface overflow-hidden">
              <div className="px-5 py-3 border-b border-border bg-error/5">
                <h4 className="text-xs font-bold text-error">Failed Sync Records ({syncErrorsTotal || syncErrors.length})</h4>
              </div>
              <div className="divide-y divide-border">
                {syncErrors.map((err) => (
                  <div key={err.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-text-secondary">
                        {err.entityType || "record"} • {err.sourceRecordId || err.targetRecordId || "N/A"}
                      </div>
                      <div className="text-error truncate">{err.errorMessage}</div>
                    </div>
                    {canManage && err.retryable && (
                      <button
                        type="button"
                        onClick={() =>
                          void retrySyncErrorApi(integrationId, err.id).then(() => {
                            toast.success("Retry initiated.");
                            void loadActiveTab();
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-primary/30 text-primary hover:bg-primary/10 text-[11px] font-semibold shrink-0 flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Retry
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {syncErrorsTotal > 20 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs text-text-muted">
                  <span>
                    Page {syncErrorsPage} of {Math.max(1, Math.ceil(syncErrorsTotal / 20))} ({syncErrorsTotal} total)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={syncErrorsPage <= 1}
                      onClick={() => setSyncErrorsPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-border hover:bg-surface-secondary disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={syncErrorsPage >= Math.max(1, Math.ceil(syncErrorsTotal / 20))}
                      onClick={() => setSyncErrorsPage((p) => p + 1)}
                      className="p-1.5 rounded-lg border border-border hover:bg-surface-secondary disabled:opacity-40"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* WEBHOOKS */}
      {activeTab === "webhooks" && (
        <ShopifyWebhooksPanel integrationId={integrationId} canManage={canManage} />
      )}

      {/* SETTINGS */}
      {activeTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
            <h3 className="text-sm font-bold text-text">Connection Details & Health</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-text-muted block text-[11px]">Store Domain</span><span className="font-mono text-text">{integMeta?.shopDomain || "—"}</span></div>
              <div><span className="text-text-muted block text-[11px]">API Version</span><span className="font-mono text-text">{integMeta?.apiVersion || "2026-10"}</span></div>
              <div><span className="text-text-muted block text-[11px]">Access Mode</span><span className="text-text">{integMeta?.accessMode || "offline"}</span></div>
              <div><span className="text-text-muted block text-[11px]">Status</span><StatusBadge value={integMeta?.status || activeIntegration.status} /></div>
            </div>
            {(integMeta?.grantedScopes.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-text-secondary">Granted Scopes</span>
                <div className="flex flex-wrap gap-1.5">
                  {integMeta!.grantedScopes.map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded bg-surface-secondary border border-border font-mono text-[10px] text-text-secondary">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {testResult && (
              <div className={`p-3 rounded-xl border text-xs ${testResult.success ? "bg-success/10 border-success/20 text-success" : "bg-error/10 border-error/20 text-error"}`}>
                {testResult.success
                  ? `Connected (${testResult.responseTimeMs ?? testResult.latencyMs ?? 0}ms) — ${testResult.accountInfo?.shopName || "OK"}`
                  : testResult.error?.message || "Connection test failed."}
              </div>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => void handleTestHealth()}
                disabled={isTesting}
                className="px-4 py-2 rounded-xl border border-border bg-surface text-text text-xs font-semibold hover:bg-surface-hover flex items-center gap-1.5 disabled:opacity-50"
              >
                {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 text-primary" />}
                Test Connection Health
              </button>
            )}
          </div>

          <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
            <h3 className="text-sm font-bold text-text">Lifecycle Actions</h3>
            <p className="text-xs text-text-muted">
              Reconnect to rotate OAuth tokens or grant updated scopes. Disconnecting cleans up registered webhooks best-effort and removes the connection.
            </p>
            <div className="flex items-center gap-2.5 flex-wrap">
              {canManage && (
                <button
                  type="button"
                  onClick={() => void handleReconnect()}
                  disabled={isReconnecting}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-dark flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isReconnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  Reconnect via Shopify OAuth
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="px-4 py-2 rounded-xl border border-error/30 bg-error/5 text-error text-xs font-semibold hover:bg-error/10 flex items-center gap-1.5"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Disconnect Store
                </button>
              )}
            </div>
            {confirmDisconnect && (
              <div className="p-3.5 rounded-xl border border-error/30 bg-error/5 space-y-2 text-xs">
                <p className="text-error font-semibold">Confirm disconnecting {integMeta?.shopDomain}?</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    className="px-3 py-1 rounded-lg border border-border bg-surface text-text font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDisconnecting}
                    onClick={() => void handleDisconnect()}
                    className="px-3 py-1 rounded-lg bg-error text-white font-semibold disabled:opacity-50"
                  >
                    {isDisconnecting ? "Disconnecting..." : "Confirm Disconnect"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Order Detail Modal */}
      {(orderDetail || orderDetailLoading) && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[90vh] bg-surface rounded-2xl border border-border shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-bold text-text">
                {orderDetail ? `Order ${orderDetail.order.orderNumber}` : "Loading Order..."}
              </h3>
              <button
                type="button"
                onClick={() => setOrderDetail(null)}
                className="p-1.5 rounded-lg hover:bg-surface-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {orderDetailLoading ? (
                <div className="p-10 text-center text-text-muted"><Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" /></div>
              ) : orderDetail ? (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-surface-secondary border border-border"><span className="text-text-muted block text-[10px]">Total</span><span className="font-bold text-text">{fmtMoney(orderDetail.order.totalPrice, orderDetail.order.currency)}</span></div>
                    <div className="p-3 rounded-xl bg-surface-secondary border border-border"><span className="text-text-muted block text-[10px]">Tax</span><span className="font-bold text-text">{fmtMoney(orderDetail.order.totalTax, orderDetail.order.currency)}</span></div>
                    <div className="p-3 rounded-xl bg-surface-secondary border border-border"><span className="text-text-muted block text-[10px]">Discount</span><span className="font-bold text-text">{fmtMoney(orderDetail.order.totalDiscounts, orderDetail.order.currency)}</span></div>
                    <div className="p-3 rounded-xl bg-surface-secondary border border-border"><span className="text-text-muted block text-[10px]">ERP SalesOrder</span><span className="font-mono font-bold text-text">{orderDetail.erpSalesOrder?.orderNumber || "—"}</span></div>
                  </div>
                  <div>
                    <h4 className="font-bold text-text mb-2">Line Items ({orderDetail.order.lineItems?.length ?? 0})</h4>
                    <table className="w-full text-[11px] border border-border rounded-lg overflow-hidden">
                      <thead className="bg-surface-secondary text-text-muted text-left">
                        <tr>
                          <th className="px-3 py-1.5">Item</th>
                          <th className="px-3 py-1.5">SKU</th>
                          <th className="px-3 py-1.5">Qty</th>
                          <th className="px-3 py-1.5">Unit Price</th>
                          <th className="px-3 py-1.5">Tax</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {(orderDetail.order.lineItems ?? []).map((li: any, idx: number) => (
                          <tr key={li.id || idx}>
                            <td className="px-3 py-1.5 text-text">{li.title}</td>
                            <td className="px-3 py-1.5 font-mono text-text-secondary">{li.sku || "—"}</td>
                            <td className="px-3 py-1.5">{li.quantity}</td>
                            <td className="px-3 py-1.5 font-mono">{fmtMoney(li.unitPrice, orderDetail.order.currency)}</td>
                            <td className="px-3 py-1.5 font-mono">{fmtMoney(li.taxAmount, orderDetail.order.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-surface-secondary border border-border">
                      <div className="font-bold text-text mb-1">Transactions ({orderDetail.transactions.length})</div>
                      {orderDetail.transactions.length === 0 ? <span className="text-text-muted">None</span> : orderDetail.transactions.map((t: any) => (
                        <div key={t.externalId} className="flex justify-between py-0.5">
                          <span>{t.kind} ({t.status})</span>
                          <span className="font-mono">{fmtMoney(t.amount, t.currency)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="p-3 rounded-xl bg-surface-secondary border border-border">
                      <div className="font-bold text-text mb-1">Fulfillments ({orderDetail.fulfillments.length})</div>
                      {orderDetail.fulfillments.length === 0 ? <span className="text-text-muted">None</span> : orderDetail.fulfillments.map((f: any) => (
                        <div key={f.externalId} className="flex justify-between py-0.5">
                          <span>{f.name || f.externalId} ({f.status})</span>
                          <span className="font-mono">{f.trackingNumber || "—"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
