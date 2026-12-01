"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  Loader2,
  PauseCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";
import { resolveIntegrationUiPermissions } from "@/lib/utils/integrationPermissions";
import {
  getIntegrationsApi,
  getMetaAdsStatusApi,
  reconnectIntegrationApi,
} from "@/lib/api/integrationsApi";
import {
  authorizeMetaAdsManagementApi,
  deleteMetaAdsDraftApi,
  getMetaAdsAccountInsightsApi,
  getMetaAdsAdSetsApi,
  getMetaAdsCampaignsApi,
  getMetaAdsDraftsApi,
  getMetaAdsPermissionsApi,
} from "@/lib/api/metaAdsApi";
import { normalizeMetaAdsError } from "@/lib/utils/metaAdsFormatters";
import type {
  Connector,
  IntegrationInstance,
  MetaAdsConnectionStatus,
} from "@/types/integrations";
import type {
  CreateMetaAdsAdSetResponse,
  CreateMetaAdsCampaignResponse,
  MetaAccountInsightsResponse,
  MetaAdAccountReadiness,
  MetaAdSet,
  MetaAdSetListResponse,
  MetaAdSetMutationResponse,
  MetaAdSetParentCampaignSummary,
  MetaAdsDraft,
  MetaCampaign,
  MetaCampaignListResponse,
  MetaCampaignMutationResponse,
  MetaInsightsDatePreset,
  NormalizedMetaAdsError,
} from "@/types/metaAds";
import { MetaAdsAccountModal } from "@/components/integrations/MetaAdsAccountModal";
import {
  MetaAdsConnectionBanner,
  MetaAdsReadinessBanners,
} from "./MetaAdsStatusBanners";
import {
  MetaAdsPermissionPanel,
  type MetaAdsUpgradeFeedbackType,
} from "./MetaAdsPermissionPanel";
import { MetaAdsInsightsPanel } from "./MetaAdsInsightsPanel";
import { MetaAdsCampaignTable } from "./MetaAdsCampaignTable";
import { MetaAdsCampaignDetailsDrawer } from "./MetaAdsCampaignDetailsDrawer";
import { MetaAdsDraftsPanel } from "./MetaAdsDraftsPanel";
import {
  MetaAdsCampaignFormModal,
  type MetaAdsCampaignFormMode,
} from "./MetaAdsCampaignFormModal";
import {
  MetaAdsCampaignMutationModal,
  type MetaCampaignMutationAction,
} from "./MetaAdsCampaignMutationModal";
import { MetaAdsAdSetsPanel } from "./MetaAdsAdSetsPanel";
import { MetaAdsAdSetDetailsDrawer } from "./MetaAdsAdSetDetailsDrawer";
import {
  MetaAdsAdSetFormModal,
  type MetaAdsAdSetFormMode,
} from "./MetaAdsAdSetFormModal";
import { MetaAdsAdSetPauseModal } from "./MetaAdsAdSetPauseModal";

const PAGE_LIMIT = 25;

export function MetaAdsManagerTab() {
  const searchParams = useSearchParams();
  const { user, userPermissions } = useAuth();
  const { hasPermission, hasAnyPermission } = useRBAC();

  const integrationPerms = useMemo(
    () =>
      resolveIntegrationUiPermissions({
        role: user?.role,
        userPermissions,
        hasPermission,
      }),
    [user?.role, userPermissions, hasPermission]
  );

  const canViewMetaAds = hasAnyPermission([
    "integrations.view",
    "campaigns.view",
    "marketing.view",
  ]);
  const canViewCampaigns = hasPermission("campaigns.view");
  const canCreateCampaigns = hasPermission("campaigns.create");
  const canUpdateCampaigns = hasPermission("campaigns.update");
  const canDeleteDrafts = hasPermission("campaigns.delete");

  // Integration & Connection State
  const [initLoading, setInitLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [metaIntegration, setMetaIntegration] =
    useState<IntegrationInstance | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<MetaAdsConnectionStatus | null>(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isReauthorizing, setIsReauthorizing] = useState(false);
  const [isAuthorizingManagement, setIsAuthorizingManagement] = useState(false);
  const [isVerifyingLive, setIsVerifyingLive] = useState(false);
  const [upgradeFeedback, setUpgradeFeedback] =
    useState<MetaAdsUpgradeFeedbackType | null>(null);

  // Filters & Cursor State
  const [datePreset, setDatePreset] = useState<MetaInsightsDatePreset>("last_30d");
  const [customRange, setCustomRange] = useState<{
    since: string;
    until: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [cursorParam, setCursorParam] = useState<{
    after?: string;
    before?: string;
  }>({});

  // Data States
  const [campaignsData, setCampaignsData] =
    useState<MetaCampaignListResponse | null>(null);
  const [campaignsLoading, setCampaignsLoading] = useState(false);
  const [campaignsError, setCampaignsError] =
    useState<NormalizedMetaAdsError | null>(null);

  const [insightsData, setInsightsData] =
    useState<MetaAccountInsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] =
    useState<NormalizedMetaAdsError | null>(null);

  // Campaign Details Drawer
  const [selectedCampaign, setSelectedCampaign] = useState<MetaCampaign | null>(
    null
  );
  const [drawerRefreshNonce, setDrawerRefreshNonce] = useState(0);

  // Local Drafts & Campaign Write Modals
  const [drafts, setDrafts] = useState<MetaAdsDraft[]>([]);
  const [maxDrafts, setMaxDrafts] = useState<number>(25);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const [formModal, setFormModal] = useState<{
    isOpen: boolean;
    mode: MetaAdsCampaignFormMode;
    draft: MetaAdsDraft | null;
  }>({ isOpen: false, mode: "create_draft", draft: null });
  const [mutationModal, setMutationModal] = useState<{
    isOpen: boolean;
    action: MetaCampaignMutationAction | null;
    campaign: MetaCampaign | null;
  }>({ isOpen: false, action: null, campaign: null });

  // Stage G: Ad Sets View, Drawer & Write Modals
  const [adSetViewCampaign, setAdSetViewCampaign] = useState<MetaCampaign | null>(null);
  const [adSetSearchQuery, setAdSetSearchQuery] = useState("");
  const [adSetAppliedSearch, setAdSetAppliedSearch] = useState("");
  const [adSetStatusFilter, setAdSetStatusFilter] = useState<string>("ALL");
  const [adSetCursorParam, setAdSetCursorParam] = useState<{
    after?: string;
    before?: string;
  }>({});
  const [adSetsData, setAdSetsData] = useState<MetaAdSetListResponse | null>(null);
  const [adSetsLoading, setAdSetsLoading] = useState(false);
  const [adSetsError, setAdSetsError] = useState<NormalizedMetaAdsError | null>(null);
  const [selectedAdSet, setSelectedAdSet] = useState<MetaAdSet | null>(null);
  const [adSetDrawerRefreshNonce, setAdSetDrawerRefreshNonce] = useState(0);
  const [adSetFormModal, setAdSetFormModal] = useState<{
    isOpen: boolean;
    mode: MetaAdsAdSetFormMode;
    adSet: MetaAdSet | null;
  }>({ isOpen: false, mode: "create", adSet: null });
  const [pauseAdSetTarget, setPauseAdSetTarget] = useState<MetaAdSet | null>(null);

  const loadIntegrationContext = useCallback(async (live = false) => {
    setInitLoading(true);
    setInitError(null);
    try {
      const list = await getIntegrationsApi();
      const found =
        list.find(
          (item) =>
            String(item.provider || "").toUpperCase() === "META_ADS" &&
            String(item.status || "").toUpperCase() !== "DISCONNECTED"
        ) || null;

      setMetaIntegration(found);
      if (!found) {
        setConnectionStatus(null);
        return;
      }

      const status = live
        ? await getMetaAdsPermissionsApi(found.id, { live: true })
        : await getMetaAdsStatusApi(found.id, { live: false });
      setConnectionStatus(status);
    } catch (err: any) {
      const normalized = normalizeMetaAdsError(err);
      setInitError(normalized.message);
    } finally {
      setInitLoading(false);
    }
  }, []);

  useEffect(() => {
    const rawMetaUpgrade = searchParams?.get("metaUpgrade");
    const validOutcomes = new Set<MetaAdsUpgradeFeedbackType>([
      "granted",
      "cancelled",
      "declined",
      "expired",
      "missing_permission",
      "error",
    ]);
    const hasUpgradeOutcome =
      rawMetaUpgrade &&
      validOutcomes.has(rawMetaUpgrade as MetaAdsUpgradeFeedbackType);

    if (hasUpgradeOutcome) {
      setUpgradeFeedback(rawMetaUpgrade as MetaAdsUpgradeFeedbackType);
      if (typeof window !== "undefined" && window.history?.replaceState) {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete("metaUpgrade");
        window.history.replaceState({}, document.title, nextUrl.pathname + nextUrl.search);
      }
    }

    if (canViewMetaAds) {
      // Never trust URL params for permissions — verify live against backend after OAuth callback
      loadIntegrationContext(Boolean(hasUpgradeOutcome));
    } else {
      setInitLoading(false);
    }
  }, [canViewMetaAds, loadIntegrationContext, searchParams]);

  const integrationId = metaIntegration?.id || "";
  const selectedAccountId = connectionStatus?.selectedAdAccount?.id || "";
  const isAuthBlocked =
    connectionStatus?.healthState === "expired" ||
    connectionStatus?.healthState === "reauth_required" ||
    connectionStatus?.healthState === "missing_permissions" ||
    connectionStatus?.reauthRequired === true;

  const loadCampaigns = useCallback(async () => {
    if (!integrationId || !selectedAccountId || isAuthBlocked) return;
    setCampaignsLoading(true);
    setCampaignsError(null);
    try {
      const res = await getMetaAdsCampaignsApi(integrationId, {
        limit: PAGE_LIMIT,
        ...(cursorParam.after ? { after: cursorParam.after } : {}),
        ...(cursorParam.before ? { before: cursorParam.before } : {}),
        ...(statusFilter !== "ALL" ? { effectiveStatus: statusFilter } : {}),
        ...(appliedSearch.trim() ? { search: appliedSearch.trim() } : {}),
        ...(customRange
          ? { since: customRange.since, until: customRange.until }
          : { datePreset }),
      });
      setCampaignsData(res);
    } catch (err) {
      setCampaignsError(normalizeMetaAdsError(err));
    } finally {
      setCampaignsLoading(false);
    }
  }, [
    integrationId,
    selectedAccountId,
    isAuthBlocked,
    cursorParam,
    statusFilter,
    appliedSearch,
    customRange,
    datePreset,
  ]);

  const loadInsights = useCallback(async () => {
    if (!integrationId || !selectedAccountId || isAuthBlocked) return;
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      const res = await getMetaAdsAccountInsightsApi(
        integrationId,
        customRange
          ? { since: customRange.since, until: customRange.until, timeIncrement: "1" }
          : { datePreset, timeIncrement: "1" }
      );
      setInsightsData(res);
    } catch (err) {
      setInsightsError(normalizeMetaAdsError(err));
    } finally {
      setInsightsLoading(false);
    }
  }, [integrationId, selectedAccountId, isAuthBlocked, customRange, datePreset]);

  const loadDrafts = useCallback(async () => {
    if (!integrationId || !canViewCampaigns) return;
    setDraftsLoading(true);
    setDraftsError(null);
    try {
      const res = await getMetaAdsDraftsApi(integrationId);
      setDrafts(res.drafts || []);
      if (typeof res.maxDrafts === "number") {
        setMaxDrafts(res.maxDrafts);
      }
    } catch (err) {
      setDraftsError(normalizeMetaAdsError(err).message);
    } finally {
      setDraftsLoading(false);
    }
  }, [integrationId, canViewCampaigns]);

  const loadAdSets = useCallback(async () => {
    if (
      !integrationId ||
      !selectedAccountId ||
      isAuthBlocked ||
      !adSetViewCampaign ||
      !canViewCampaigns
    ) {
      return;
    }
    setAdSetsLoading(true);
    setAdSetsError(null);
    try {
      const res = await getMetaAdsAdSetsApi(integrationId, adSetViewCampaign.id, {
        limit: PAGE_LIMIT,
        ...(adSetCursorParam.after ? { after: adSetCursorParam.after } : {}),
        ...(adSetCursorParam.before ? { before: adSetCursorParam.before } : {}),
        ...(adSetStatusFilter !== "ALL" ? { effectiveStatus: adSetStatusFilter } : {}),
        ...(adSetAppliedSearch.trim() ? { search: adSetAppliedSearch.trim() } : {}),
        ...(customRange
          ? { since: customRange.since, until: customRange.until }
          : { datePreset }),
      });
      setAdSetsData(res);
    } catch (err) {
      setAdSetsError(normalizeMetaAdsError(err));
    } finally {
      setAdSetsLoading(false);
    }
  }, [
    integrationId,
    selectedAccountId,
    isAuthBlocked,
    adSetViewCampaign,
    canViewCampaigns,
    adSetCursorParam,
    adSetStatusFilter,
    adSetAppliedSearch,
    customRange,
    datePreset,
  ]);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  useEffect(() => {
    loadDrafts();
  }, [loadDrafts]);

  useEffect(() => {
    loadAdSets();
  }, [loadAdSets]);

  const handleOpenCampaignAdSets = (campaign: MetaCampaign) => {
    setSelectedCampaign(null);
    setAdSetViewCampaign(campaign);
    setAdSetSearchQuery("");
    setAdSetAppliedSearch("");
    setAdSetStatusFilter("ALL");
    setAdSetCursorParam({});
    setAdSetsData(null);
    setAdSetsError(null);
    setSelectedAdSet(null);
  };

  const handleAdSetCreated = (result: CreateMetaAdsAdSetResponse) => {
    toast.success(
      `Created PAUSED Meta Ad Set "${result.adSet.name}" (${result.adSet.id}).`
    );
    loadAdSets();
  };

  const handleAdSetUpdated = (result: MetaAdSetMutationResponse) => {
    toast.success(`Updated Meta Ad Set "${result.adSet.name}".`);
    setSelectedAdSet((prev) =>
      prev && prev.id === result.adSet.id ? result.adSet : prev
    );
    setAdSetDrawerRefreshNonce((n) => n + 1);
    loadAdSets();
  };

  const handleAdSetPaused = (result: MetaAdSetMutationResponse) => {
    toast.success(
      `Paused Meta Ad Set "${result.adSet.name}" (${result.adSet.effectiveStatus}).`
    );
    setSelectedAdSet((prev) =>
      prev && prev.id === result.adSet.id ? result.adSet : prev
    );
    setAdSetDrawerRefreshNonce((n) => n + 1);
    loadAdSets();
  };

  const handleDeleteDraft = async (draft: MetaAdsDraft) => {
    if (!integrationId || !canDeleteDrafts) return;
    setDeletingDraftId(draft.id);
    try {
      await deleteMetaAdsDraftApi(integrationId, draft.id);
      setDrafts((prev) => prev.filter((item) => item.id !== draft.id));
      toast.success(`Deleted local draft "${draft.name}".`);
    } catch (err) {
      toast.error(normalizeMetaAdsError(err).message);
    } finally {
      setDeletingDraftId(null);
    }
  };

  const handleDraftSaved = (saved: MetaAdsDraft) => {
    toast.success(`Saved local draft "${saved.name}".`);
    loadDrafts();
  };

  const handleCampaignCreated = (result: CreateMetaAdsCampaignResponse) => {
    toast.success(
      `Created PAUSED Meta campaign "${result.campaign.name || result.campaign.id}".`
    );
    loadCampaigns();
    loadInsights();
    if (canViewCampaigns) {
      loadDrafts();
    }
  };

  const handleMutationSuccess = (result: MetaCampaignMutationResponse) => {
    toast.success(
      `Updated Meta campaign ${result.campaign.id} (${result.campaign.status}).`
    );
    setSelectedCampaign((prev) =>
      prev && prev.id === result.campaign.id
        ? {
          ...prev,
          status: result.campaign.status,
          effectiveStatus: result.campaign.effectiveStatus,
          dailyBudget: result.campaign.dailyBudget,
          lifetimeBudget: result.campaign.lifetimeBudget,
        }
        : prev
    );
    setDrawerRefreshNonce((n) => n + 1);
    loadCampaigns();
    loadInsights();
  };

  const handleReauthorize = async () => {
    if (!integrationId || !integrationPerms.canUpdate || isReauthorizing) return;
    setIsReauthorizing(true);
    try {
      const res = await reconnectIntegrationApi(integrationId, {
        config: { reauthorize: true, returnTo: "/marketing?tab=meta-ads" },
      });
      const authUrl =
        res?.authorizationUrl ||
        (res as any)?.data?.authorizationUrl ||
        (res as any)?.url;
      if (!authUrl) {
        throw new Error("No Meta Ads reauthorization URL was returned.");
      }
      toast.info("Redirecting to Meta for authorization...");
      window.location.href = authUrl;
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to initiate Meta Ads reauthorization."
      );
      setIsReauthorizing(false);
    }
  };

  const handleAuthorizeManagement = async () => {
    if (!integrationId || !integrationPerms.canUpdate || isAuthorizingManagement) return;
    setIsAuthorizingManagement(true);
    try {
      const res = await authorizeMetaAdsManagementApi(integrationId, {
        returnTo: "/marketing?tab=meta-ads",
      });
      if (!res?.authorizationUrl) {
        throw new Error("No Meta Ads Campaign Management authorization URL was returned.");
      }
      toast.info("Redirecting to Meta to authorize Campaign Management (ads_management)...");
      window.location.href = res.authorizationUrl;
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to start Campaign Management permission upgrade."
      );
      setIsAuthorizingManagement(false);
    }
  };

  const handleVerifyLivePermissions = async () => {
    if (!integrationId || isVerifyingLive) return;
    setIsVerifyingLive(true);
    try {
      const updated = await getMetaAdsPermissionsApi(integrationId, { live: true });
      setConnectionStatus(updated);
      if (updated.permissions?.canManageCampaigns) {
        toast.success("Verified with Meta: ads_read and ads_management are active.");
      } else if (updated.permissions?.readStatus === "granted") {
        toast.info(
          "Verified with Meta: ads_read is active; ads_management is not enabled."
        );
      } else {
        toast.warning("Meta Ads permissions require reauthorization.");
      }
    } catch (err: any) {
      const normalized = normalizeMetaAdsError(err);
      toast.error(normalized.message);
    } finally {
      setIsVerifyingLive(false);
    }
  };

  const connectorForModal: Connector | null = useMemo(() => {
    if (!metaIntegration) return null;
    return {
      id: "meta_ads",
      provider: "META_ADS",
      name: metaIntegration.name || "Meta Ads",
      description: "Meta Ads Manager",
      category: "MARKETING",
      connectionId: metaIntegration.id,
      connectionState: {
        id: metaIntegration.id,
        status: metaIntegration.status,
        config: metaIntegration.config || connectionStatus || null,
      },
    };
  }, [metaIntegration, connectionStatus]);

  const handleAccountSwitched = async () => {
    setCursorParam({});
    setCampaignsData(null);
    setInsightsData(null);
    setSelectedCampaign(null);
    setAdSetViewCampaign(null);
    setAdSetsData(null);
    setSelectedAdSet(null);
    setAdSetFormModal((prev) => ({ ...prev, isOpen: false }));
    setPauseAdSetTarget(null);
    await loadIntegrationContext();
  };

  if (!canViewMetaAds) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-xs text-amber-900">
        You do not have permission (`campaigns.view`, `marketing.view`, or `integrations.view`) to view Meta Ads Manager.
      </div>
    );
  }

  if (initLoading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-500 text-xs">
        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
        <span>Checking Meta Ads connection and ad account status...</span>
      </div>
    );
  }

  if (initError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center space-y-3">
        <AlertCircle className="w-7 h-7 text-red-600 mx-auto" />
        <p className="text-sm font-semibold text-gray-900">
          Failed to Check Meta Ads Integration
        </p>
        <p className="text-xs text-red-700">{initError}</p>
        <button
          type="button"
          onClick={() => loadIntegrationContext(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!metaIntegration) {
    return (
      <MetaAdsConnectionBanner
        type="disconnected"
        canUpdateIntegration={integrationPerms.canUpdate}
      />
    );
  }

  const effectiveError = campaignsError || insightsError;
  const showMissingPermBanner =
    connectionStatus?.healthState === "missing_permissions" ||
    Boolean(effectiveError?.missingPermissions?.length);
  const showExpiredBanner =
    !showMissingPermBanner &&
    (connectionStatus?.healthState === "expired" ||
      connectionStatus?.healthState === "reauth_required" ||
      connectionStatus?.reauthRequired ||
      effectiveError?.reconnectRequired);
  const showNoAccountBanner =
    !selectedAccountId || effectiveError?.adAccountNotSelected;

  const activeAdAccount =
    campaignsData?.adAccount || insightsData?.adAccount || null;

  const canManageMetaAds = Boolean(connectionStatus?.permissions?.canManageCampaigns);

  const selectedAccountReadiness: MetaAdAccountReadiness | null =
    activeAdAccount ||
    (connectionStatus?.selectedAdAccount
      ? {
        id: connectionStatus.selectedAdAccount.id,
        accountId: connectionStatus.selectedAdAccount.accountId || "",
        name: connectionStatus.selectedAdAccount.name,
        currency: connectionStatus.selectedAdAccount.currency,
        timezoneName: connectionStatus.selectedAdAccount.timezoneName,
        accountStatus: connectionStatus.selectedAdAccount.accountStatus,
        accountStatusLabel:
          connectionStatus.selectedAdAccount.accountStatusLabel || "Unknown",
        disableReasonCode: null,
        disableReasonLabel: null,
        spendCap: null,
        amountSpent: null,
        billingStatus: "unknown",
        billingStatusReason:
          "Billing readiness will be verified on Meta during campaign mutation.",
        billingCheckedViaApi: false,
      }
      : null);

  return (
    <div className="space-y-6">
      {/* Account Bar & Account Switcher */}
      <div className="rounded-2xl border border-gray-200/80 bg-white p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 flex-shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-gray-900">
                {activeAdAccount?.name ||
                  connectionStatus?.selectedAdAccount?.name ||
                  "Meta Ads Manager"}
              </h2>
              {connectionStatus?.selectedAdAccount && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-gray-100 text-gray-700">
                  {connectionStatus.selectedAdAccount.id}
                </span>
              )}
              {(activeAdAccount?.accountStatusLabel ||
                connectionStatus?.selectedAdAccount?.accountStatusLabel) && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                    {activeAdAccount?.accountStatusLabel ||
                      connectionStatus?.selectedAdAccount?.accountStatusLabel}
                  </span>
                )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Connected as{" "}
              <strong className="text-gray-700">
                {connectionStatus?.metaUserName ||
                  connectionStatus?.metaUserId ||
                  "Meta User"}
              </strong>
              {" • "}
              Permission:{" "}
              <span className="font-mono text-gray-700">
                {connectionStatus?.grantedScopes?.join(", ") || "ads_read"}
              </span>
              {(activeAdAccount?.currency ||
                connectionStatus?.selectedAdAccount?.currency) && (
                  <>
                    {" • "}
                    <span>
                      Currency:{" "}
                      {activeAdAccount?.currency ||
                        connectionStatus?.selectedAdAccount?.currency}
                    </span>
                  </>
                )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canCreateCampaigns && (
            <button
              type="button"
              onClick={() =>
                setFormModal({
                  isOpen: true,
                  mode: "create_campaign",
                  draft: null,
                })
              }
              disabled={!selectedAccountId}
              title={
                selectedAccountId
                  ? "Create a new PAUSED Meta campaign"
                  : "Select an Ad Account first"
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-xs font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Meta Campaign</span>
            </button>
          )}
          {integrationPerms.canUpdate && (
            <button
              type="button"
              onClick={() => setIsAccountModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5 text-purple-600" />
              <span>
                {selectedAccountId ? "Switch Ad Account" : "Select Ad Account"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              loadIntegrationContext();
              loadCampaigns();
              loadInsights();
              loadDrafts();
              loadAdSets();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync View</span>
          </button>
        </div>
      </div>

      {/* Separate Read (ads_read) & Campaign Management (ads_management) Permission Panel */}
      {connectionStatus && (
        <MetaAdsPermissionPanel
          connectionStatus={connectionStatus}
          canUpdateIntegration={integrationPerms.canUpdate}
          isAuthBlocked={Boolean(showMissingPermBanner || showExpiredBanner)}
          isAuthorizingManagement={isAuthorizingManagement}
          isVerifyingLive={isVerifyingLive}
          upgradeFeedback={upgradeFeedback}
          onDismissFeedback={() => setUpgradeFeedback(null)}
          onAuthorizeManagement={handleAuthorizeManagement}
          onVerifyLivePermissions={handleVerifyLivePermissions}
        />
      )}

      {/* Local Campaign Drafts Panel (available independently of ads_management) */}
      {(canViewCampaigns || canCreateCampaigns) && (
        <MetaAdsDraftsPanel
          drafts={drafts}
          maxDrafts={maxDrafts}
          loading={draftsLoading}
          errorMessage={draftsError}
          deletingDraftId={deletingDraftId}
          canCreateDraft={canCreateCampaigns}
          canUpdateDraft={canUpdateCampaigns}
          canDeleteDraft={canDeleteDrafts}
          canCreateCampaign={canCreateCampaigns}
          canManageMetaAds={canManageMetaAds}
          hasSelectedAccount={Boolean(selectedAccountId)}
          onRefresh={loadDrafts}
          onNewDraft={() =>
            setFormModal({ isOpen: true, mode: "create_draft", draft: null })
          }
          onEditDraft={(draft) =>
            setFormModal({ isOpen: true, mode: "edit_draft", draft })
          }
          onCreateCampaignFromDraft={(draft) =>
            setFormModal({ isOpen: true, mode: "create_campaign", draft })
          }
          onDeleteDraft={handleDeleteDraft}
        />
      )}

      {/* Reauthorization / Missing Permission / Unselected Account States */}
      {showMissingPermBanner ? (
        <MetaAdsConnectionBanner
          type="missing_permission"
          message={effectiveError?.message || connectionStatus?.reauthReason || undefined}
          canUpdateIntegration={integrationPerms.canUpdate}
          isReauthorizing={isReauthorizing}
          onReauthorize={handleReauthorize}
        />
      ) : showExpiredBanner ? (
        <MetaAdsConnectionBanner
          type="expired"
          message={effectiveError?.message || connectionStatus?.reauthReason || undefined}
          canUpdateIntegration={integrationPerms.canUpdate}
          isReauthorizing={isReauthorizing}
          onReauthorize={handleReauthorize}
        />
      ) : showNoAccountBanner ? (
        <MetaAdsConnectionBanner
          type="no_account"
          message={effectiveError?.message}
          canUpdateIntegration={integrationPerms.canUpdate}
          onSelectAdAccount={() => setIsAccountModalOpen(true)}
        />
      ) : (
        <>
          {/* Token Expiry, Ad Account Restrictions & Conservative Billing Readiness */}
          <MetaAdsReadinessBanners
            connectionStatus={connectionStatus}
            adAccount={activeAdAccount}
          />

          {/* Campaign Status Overview Cards */}
          {campaignsData && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-gray-200/70 bg-white p-4 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-500">
                    Page Campaigns
                  </p>
                  <p className="text-xl font-bold text-gray-900 mt-1">
                    {campaignsData.summary.returnedCount}
                  </p>
                </div>
                <Activity className="w-5 h-5 text-purple-600" />
              </div>
              <div className="rounded-2xl border border-gray-200/70 bg-white p-4 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-500">
                    Active
                  </p>
                  <p className="text-xl font-bold text-emerald-700 mt-1">
                    {campaignsData.summary.activeCount}
                  </p>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="rounded-2xl border border-gray-200/70 bg-white p-4 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-500">
                    Paused
                  </p>
                  <p className="text-xl font-bold text-amber-700 mt-1">
                    {campaignsData.summary.pausedCount}
                  </p>
                </div>
                <PauseCircle className="w-5 h-5 text-amber-600" />
              </div>
              <div className="rounded-2xl border border-gray-200/70 bg-white p-4 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-500">
                    Needs Attention
                  </p>
                  <p className="text-xl font-bold text-red-700 mt-1">
                    {campaignsData.summary.attentionCount}
                  </p>
                </div>
                <AlertCircle className="w-5 h-5 text-red-600" />
              </div>
            </div>
          )}

          {/* Account Insights & Daily Chart */}
          <MetaAdsInsightsPanel
            insights={insightsData}
            loading={insightsLoading}
            error={insightsError?.message || null}
            currency={activeAdAccount?.currency || connectionStatus?.selectedAdAccount?.currency}
            datePreset={datePreset}
            customRange={customRange}
            onSelectPreset={(preset) => {
              setCustomRange(null);
              setDatePreset(preset);
              setCursorParam({});
            }}
            onApplyCustomRange={(since, until) => {
              setCustomRange({ since, until });
              setCursorParam({});
            }}
          />

          {/* Campaign Table or Drilled-In Ad Sets Panel */}
          {adSetViewCampaign && canViewCampaigns ? (
            <MetaAdsAdSetsPanel
              campaign={adSetViewCampaign}
              parentCampaignMeta={adSetsData?.campaign || null}
              adSets={adSetsData?.adSets || []}
              currency={
                adSetsData?.adAccount?.currency ||
                activeAdAccount?.currency ||
                connectionStatus?.selectedAdAccount?.currency
              }
              loading={adSetsLoading}
              error={adSetsError?.message || null}
              errorStatusCode={adSetsError?.statusCode}
              insightsAvailable={adSetsData?.insightsAvailable ?? true}
              insightsError={adSetsData?.insightsError || null}
              searchQuery={adSetSearchQuery}
              statusFilter={adSetStatusFilter}
              pagination={
                adSetsData?.pagination || {
                  after: null,
                  before: null,
                  hasNextPage: false,
                  hasPreviousPage: false,
                }
              }
              summary={adSetsData?.summary || null}
              canCreateAdSets={canCreateCampaigns}
              canUpdateAdSets={canUpdateCampaigns}
              canManageMetaAds={canManageMetaAds}
              canAuthorizeManagement={integrationPerms.canUpdate}
              onUpgradePermissions={handleAuthorizeManagement}
              onBackToCampaigns={() => {
                setAdSetViewCampaign(null);
                setAdSetsData(null);
                setSelectedAdSet(null);
              }}
              onSearchChange={setAdSetSearchQuery}
              onSearchSubmit={() => {
                setAdSetCursorParam({});
                setAdSetAppliedSearch(adSetSearchQuery);
              }}
              onStatusChange={(nextStatus) => {
                setAdSetCursorParam({});
                setAdSetStatusFilter(nextStatus);
              }}
              onClearFilters={() => {
                setAdSetSearchQuery("");
                setAdSetAppliedSearch("");
                setAdSetStatusFilter("ALL");
                setAdSetCursorParam({});
              }}
              onRefresh={loadAdSets}
              onNextPage={() => {
                if (adSetsData?.pagination?.after) {
                  setAdSetCursorParam({ after: adSetsData.pagination.after });
                }
              }}
              onPrevPage={() => {
                if (adSetsData?.pagination?.before) {
                  setAdSetCursorParam({ before: adSetsData.pagination.before });
                }
              }}
              onCreateAdSet={() =>
                setAdSetFormModal({ isOpen: true, mode: "create", adSet: null })
              }
              onViewAdSetDetails={(adSet) => setSelectedAdSet(adSet)}
              onEditAdSet={(adSet) =>
                setAdSetFormModal({ isOpen: true, mode: "edit", adSet })
              }
              onPauseAdSet={(adSet) => setPauseAdSetTarget(adSet)}
            />
          ) : (
            <MetaAdsCampaignTable
              campaigns={campaignsData?.campaigns || []}
              loading={campaignsLoading}
              error={campaignsError?.message || null}
              insightsAvailable={campaignsData?.insightsAvailable ?? true}
              insightsError={campaignsData?.insightsError || null}
              searchQuery={searchQuery}
              statusFilter={statusFilter}
              pagination={
                campaignsData?.pagination || {
                  after: null,
                  before: null,
                  hasNextPage: false,
                  hasPreviousPage: false,
                }
              }
              onSearchChange={setSearchQuery}
              onSearchSubmit={() => {
                setCursorParam({});
                setAppliedSearch(searchQuery);
              }}
              onStatusChange={(nextStatus) => {
                setCursorParam({});
                setStatusFilter(nextStatus);
              }}
              onClearFilters={() => {
                setSearchQuery("");
                setAppliedSearch("");
                setStatusFilter("ALL");
                setCursorParam({});
              }}
              onRefresh={loadCampaigns}
              onNextPage={() => {
                if (campaignsData?.pagination?.after) {
                  setCursorParam({ after: campaignsData.pagination.after });
                }
              }}
              onPrevPage={() => {
                if (campaignsData?.pagination?.before) {
                  setCursorParam({ before: campaignsData.pagination.before });
                }
              }}
              onViewDetails={(campaign) => setSelectedCampaign(campaign)}
              onViewAdSets={
                canViewCampaigns ? handleOpenCampaignAdSets : undefined
              }
              canUpdateCampaigns={canUpdateCampaigns}
              canManageMetaAds={canManageMetaAds}
              onPublishCampaign={(campaign) =>
                setMutationModal({ isOpen: true, action: "publish", campaign })
              }
              onPauseCampaign={(campaign) =>
                setMutationModal({ isOpen: true, action: "pause", campaign })
              }
              onEditBudget={(campaign) =>
                setMutationModal({ isOpen: true, action: "budget", campaign })
              }
            />
          )}
        </>
      )}

      {/* Existing Part 1 Ad Account Selector Modal */}
      <MetaAdsAccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        connector={connectorForModal}
        canUpdate={integrationPerms.canUpdate}
        onAccountSelected={handleAccountSwitched}
      />

      {/* Campaign Details & Insights Drawer */}
      <MetaAdsCampaignDetailsDrawer
        isOpen={Boolean(selectedCampaign)}
        integrationId={integrationId}
        campaignId={selectedCampaign?.id || null}
        campaignName={selectedCampaign?.name}
        datePreset={datePreset}
        customRange={customRange}
        refreshNonce={drawerRefreshNonce}
        canUpdateCampaigns={canUpdateCampaigns}
        canManageMetaAds={canManageMetaAds}
        onViewAdSets={
          selectedCampaign && canViewCampaigns
            ? () => handleOpenCampaignAdSets(selectedCampaign)
            : undefined
        }
        onPublishCampaign={() => {
          if (selectedCampaign) {
            setMutationModal({
              isOpen: true,
              action: "publish",
              campaign: selectedCampaign,
            });
          }
        }}
        onPauseCampaign={() => {
          if (selectedCampaign) {
            setMutationModal({
              isOpen: true,
              action: "pause",
              campaign: selectedCampaign,
            });
          }
        }}
        onEditBudget={() => {
          if (selectedCampaign) {
            setMutationModal({
              isOpen: true,
              action: "budget",
              campaign: selectedCampaign,
            });
          }
        }}
        onClose={() => setSelectedCampaign(null)}
      />

      {/* Local Draft & PAUSED Meta Campaign Create Modal */}
      <MetaAdsCampaignFormModal
        isOpen={formModal.isOpen}
        mode={formModal.mode}
        integrationId={integrationId}
        selectedAccount={selectedAccountReadiness}
        draft={formModal.draft}
        canManageMetaAds={canManageMetaAds}
        canAuthorizeManagement={integrationPerms.canUpdate}
        onUpgradePermissions={handleAuthorizeManagement}
        onClose={() =>
          setFormModal((prev) => ({ ...prev, isOpen: false }))
        }
        onDraftSaved={handleDraftSaved}
        onCampaignCreated={handleCampaignCreated}
      />

      {/* Explicit Publish / Pause / Budget Mutation Modal */}
      <MetaAdsCampaignMutationModal
        isOpen={mutationModal.isOpen}
        action={mutationModal.action}
        integrationId={integrationId}
        campaign={mutationModal.campaign}
        selectedAccount={selectedAccountReadiness}
        canManageMetaAds={canManageMetaAds}
        canAuthorizeManagement={integrationPerms.canUpdate}
        onUpgradePermissions={handleAuthorizeManagement}
        onClose={() =>
          setMutationModal((prev) => ({ ...prev, isOpen: false }))
        }
        onMutationSuccess={handleMutationSuccess}
      />

      {/* Stage G: Ad Set Details & Insights Drawer */}
      <MetaAdsAdSetDetailsDrawer
        isOpen={Boolean(selectedAdSet)}
        integrationId={integrationId}
        adSetId={selectedAdSet?.id || null}
        adSetName={selectedAdSet?.name}
        campaignId={adSetViewCampaign?.id || selectedAdSet?.campaignId || null}
        datePreset={datePreset}
        customRange={customRange}
        refreshNonce={adSetDrawerRefreshNonce}
        canUpdateAdSets={canUpdateCampaigns}
        canManageMetaAds={canManageMetaAds}
        onEditAdSet={(adSet) =>
          setAdSetFormModal({ isOpen: true, mode: "edit", adSet })
        }
        onPauseAdSet={(adSet) => setPauseAdSetTarget(adSet)}
        onClose={() => setSelectedAdSet(null)}
      />

      {/* Stage G: Guided PAUSED Ad Set Create & Edit Wizard */}
      {adSetViewCampaign && (
        <MetaAdsAdSetFormModal
          isOpen={adSetFormModal.isOpen}
          mode={adSetFormModal.mode}
          integrationId={integrationId}
          campaign={
            (adSetsData?.campaign as MetaAdSetParentCampaignSummary | undefined) || {
              id: adSetViewCampaign.id,
              name: adSetViewCampaign.name,
              objective: adSetViewCampaign.objective,
              status: adSetViewCampaign.status,
              effectiveStatus: adSetViewCampaign.effectiveStatus,
              usesCampaignBudget: Boolean(
                adSetViewCampaign.dailyBudget !== null ||
                adSetViewCampaign.lifetimeBudget !== null
              ),
              specialAdCategories: adSetViewCampaign.specialAdCategories || [],
            }
          }
          selectedAccount={adSetsData?.adAccount || selectedAccountReadiness}
          adSet={adSetFormModal.adSet}
          canManageMetaAds={canManageMetaAds}
          canAuthorizeManagement={integrationPerms.canUpdate}
          onUpgradePermissions={handleAuthorizeManagement}
          onClose={() =>
            setAdSetFormModal((prev) => ({ ...prev, isOpen: false }))
          }
          onCreated={handleAdSetCreated}
          onUpdated={handleAdSetUpdated}
        />
      )}

      {/* Stage G: Explicit Ad Set Pause Confirmation Modal */}
      <MetaAdsAdSetPauseModal
        isOpen={Boolean(pauseAdSetTarget)}
        integrationId={integrationId}
        adSet={pauseAdSetTarget}
        canManageMetaAds={canManageMetaAds}
        canAuthorizeManagement={integrationPerms.canUpdate}
        onUpgradePermissions={handleAuthorizeManagement}
        onClose={() => setPauseAdSetTarget(null)}
        onPauseSuccess={handleAdSetPaused}
      />
    </div>
  );
}

