"use client";
import { PermissionGuard } from "@/components/auth/PermissionGuard";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Plus,
  Megaphone,
  X,
  Sparkles,
  Wand2,
  FileEdit,
  Layers,
  BarChart3,
<<<<<<< Updated upstream
  TrendingUp,
  ShieldCheck,
=======
>>>>>>> Stashed changes
  LayoutDashboard,
  Share2,
} from "lucide-react";
import {
  Campaign,
  CampaignStatus,
  CampaignChannel,
  MarketingContextData,
  getCampaigns,
  deleteCampaign,
  getMarketingContext,
<<<<<<< Updated upstream
=======
  MarketingContextData,
>>>>>>> Stashed changes
} from "@/lib/api/marketingApi";
import {
  NormalizedMarketingError,
  normalizeMarketingApiError,
} from "@/lib/utils/marketingOverview";
import {
  getMarketingAiUsage,
  getSocialPostDrafts,
} from "@/lib/api/marketingAiApi";
import {
  AiUsageLimit,
  MARKETING_PLATFORMS,
  MarketingPlatform,
  SocialPostDraft,
} from "@/lib/schemas/marketingAiSchemas";
import {
  normalizeMarketingAiError,
  NormalizedMarketingAiError,
} from "@/lib/utils/marketingAiErrors";
import CampaignStatsCards from "@/components/marketing/campaigns/CampaignStatsCards";
import CampaignTable from "@/components/marketing/campaigns/CampaignTable";
import CampaignModals from "@/components/marketing/campaigns/CampaignModals";
import { AiUsageBanner } from "@/components/marketing/ai/AiUsageBanner";
import { AiMarketingAssistantPanel } from "@/components/marketing/ai/AiMarketingAssistantPanel";
import {
  ContentStudioPanel,
  ContentStudioSeed,
} from "@/components/marketing/ai/ContentStudioPanel";
import { SocialDraftsQueuePanel } from "@/components/marketing/ai/SocialDraftsQueuePanel";
import { MetaAdsManagerTab } from "@/components/marketing/meta-ads/MetaAdsManagerTab";
<<<<<<< Updated upstream
import { MarketingAnalyticsTab } from "@/components/marketing/analytics/MarketingAnalyticsTab";
import { MarketingFoundationPanel } from "@/components/marketing/MarketingFoundationPanel";
=======
>>>>>>> Stashed changes
import { MarketingOverviewPanel } from "@/components/marketing/overview/MarketingOverviewPanel";
import { SocialMediaWorkspacePanel } from "@/components/marketing/social/SocialMediaWorkspacePanel";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { useConfirm } from "@/components/common/ConfirmProvider";
import {
  TOUR_ROUTE_EVENT,
  TourRouteEventDetail,
  splitTourRoute,
} from "@/components/tour/tourNavigation";

// ── Toast ─────────────────────────────────────────────────
interface ToastMessage {
  type: "success" | "error";
  message: string;
}

const Toast: React.FC<{ toast: ToastMessage; onClose: () => void }> = ({
  toast,
  onClose,
}) => (
  <div
    className={`fixed top-6 right-6 z-[9999] px-5 py-3.5 rounded-xl shadow-lg text-sm font-semibold flex items-center gap-3 animate-slide-in ${
      toast.type === "success"
        ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
        : "bg-red-50 border border-red-200 text-red-800"
    }`}
  >
    <span>{toast.type === "success" ? "✓" : "✕"}</span>
    {toast.message}
    <button onClick={onClose} className="ml-2 hover:opacity-70">
      <X size={16} />
    </button>
  </div>
);

type MarketingTab =
  | "overview"
  | "campaigns"
<<<<<<< Updated upstream
  | "analytics"
=======
>>>>>>> Stashed changes
  | "social"
  | "meta-ads"
  | "assistant"
  | "studio"
<<<<<<< Updated upstream
  | "drafts"
  | "settings";
=======
  | "drafts";
>>>>>>> Stashed changes

const VALID_TABS: MarketingTab[] = [
  "overview",
  "campaigns",
<<<<<<< Updated upstream
  "analytics",
=======
>>>>>>> Stashed changes
  "social",
  "meta-ads",
  "assistant",
  "studio",
  "drafts",
  "settings",
];

// ── Main Page ────────────────────────────────────────────
const PAGE_SIZE = 10;

export default function CampaignsPage() {
  const requestConfirmation = useConfirm();
  const [activeTab, setActiveTab] = useState<MarketingTab>("overview");

  const [allCampaigns, setAllCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Filters (client‑side)
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | "ALL">(
    "ALL"
  );
  const [channelFilter, setChannelFilter] = useState<CampaignChannel | "ALL">(
    "ALL"
  );
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [showCreate, setShowCreate] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [viewingCampaign, setViewingCampaign] = useState<Campaign | null>(null);
  const [performanceCampaignId, setPerformanceCampaignId] = useState<
    string | null
  >(null);

  // AI Marketing Assistant & Content Studio State
  const [usage, setUsage] = useState<AiUsageLimit | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageUnavailable, setUsageUnavailable] = useState(false);
  const [studioSeed, setStudioSeed] = useState<ContentStudioSeed | null>(null);

  // Marketing Context (fetched once on page load)
  const [marketingContext, setMarketingContext] =
    useState<MarketingContextData | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [contextError, setContextError] =
    useState<NormalizedMarketingError | null>(null);

  // Social Drafts Queue State
  const [socialDrafts, setSocialDrafts] = useState<SocialPostDraft[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftsError, setDraftsError] =
    useState<NormalizedMarketingAiError | null>(null);

  const showToast = useCallback(
    (type: "success" | "error", message: string) => {
      setToast({ type, message });
    },
    []
  );

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Read ?tab=... safely on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab") as MarketingTab | null;
    if (t && VALID_TABS.includes(t)) {
      setActiveTab(t);
    }
  }, []);

  // Platform tour steps open "/marketing?tab=..." while already on this page;
  // that does not remount the page, so pick up the requested tab here.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleTourRoute = (event: Event) => {
      const route = (event as CustomEvent<TourRouteEventDetail>).detail?.route;
      if (!route) return;
      const { path, query } = splitTourRoute(route);
      if (path !== "/marketing") return;
      const t = new URLSearchParams(query).get("tab") as MarketingTab | null;
      setActiveTab(t && VALID_TABS.includes(t) ? t : "overview");
    };
    window.addEventListener(TOUR_ROUTE_EVENT, handleTourRoute);
    return () => window.removeEventListener(TOUR_ROUTE_EVENT, handleTourRoute);
  }, []);

  const switchTab = useCallback((tab: MarketingTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "overview") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", tab);
      }
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  // Fetch all campaigns
  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCampaigns(); // no filters passed
      setAllCampaigns(data);
    } catch (err: any) {
      setError(err.message || "Failed to load campaigns");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAiUsage = useCallback(async () => {
    setUsageLoading(true);
    setUsageUnavailable(false);
    try {
      const data = await getMarketingAiUsage();
      setUsage(data);
    } catch {
      setUsageUnavailable(true);
    } finally {
      setUsageLoading(false);
    }
  }, []);

  const loadSocialDrafts = useCallback(async () => {
    setDraftsLoading(true);
    setDraftsError(null);
    try {
      const list = await getSocialPostDrafts();
      setSocialDrafts(list);
    } catch (err) {
      setDraftsError(normalizeMarketingAiError(err));
    } finally {
      setDraftsLoading(false);
    }
  }, []);

  const loadMarketingContext = useCallback(async () => {
    setContextLoading(true);
    setContextError(null);
    try {
      const ctx = await getMarketingContext();
      setMarketingContext(ctx);
    } catch (err) {
      setContextError(normalizeMarketingApiError(err));
    } finally {
      setContextLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarketingContext();
    loadCampaigns();
  }, [loadMarketingContext, loadCampaigns]);

  useEffect(() => {
    if (activeTab === "assistant" || activeTab === "studio") {
      loadAiUsage();
    }
    if (activeTab === "drafts") {
      loadSocialDrafts();
    }
  }, [activeTab, loadAiUsage, loadSocialDrafts]);

  // Client‑side filtering
  const filteredCampaigns = useMemo(() => {
    let result = allCampaigns;

    if (statusFilter !== "ALL") {
      result = result.filter((c) => c.status === statusFilter);
    }
    if (channelFilter !== "ALL") {
      result = result.filter((c) => c.channel === channelFilter);
    }
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.channel.toLowerCase().includes(q)
      );
    }
    return result;
  }, [allCampaigns, statusFilter, channelFilter, searchQuery]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / PAGE_SIZE));
  const paginatedCampaigns = filteredCampaigns.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [filteredCampaigns.length]);

  // Handlers
  const handleDelete = async (id: string) => {
    const ok = await requestConfirmation({
      title: "Delete Campaign",
      message: "Are you sure you want to delete this campaign?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await deleteCampaign(id);
      setAllCampaigns((prev) => prev.filter((c) => c.id !== id));
      showToast("success", "Campaign deleted");
    } catch (err: any) {
      showToast("error", err.message || "Delete failed");
    }
  };

  const handleFormSuccess = (campaign: Campaign) => {
    if (editingCampaign) {
      setAllCampaigns((prev) =>
        prev.map((c) => (c.id === campaign.id ? campaign : c))
      );
    } else {
      setAllCampaigns((prev) => [campaign, ...prev]);
    }
    showToast("success", "Campaign saved successfully");
  };

  const handleCampaignCreatedFromAi = (campaign: Campaign) => {
    setAllCampaigns((prev) => [campaign, ...prev]);
  };

  const handleOpenInStudioFromCampaign = (campaign: Campaign) => {
    const matchedPlatform = MARKETING_PLATFORMS.includes(
      campaign.channel as MarketingPlatform
    )
      ? (campaign.channel as MarketingPlatform)
      : "Instagram";
    setStudioSeed({
      platform: matchedPlatform,
      objective: "LEAD_GENERATION",
      topicOrBrief: `Create promotional copy for campaign "${campaign.name}" on ${campaign.channel}.`,
      campaignId: campaign.id,
      tone: "FRIENDLY",
      seedKey: Date.now(),
    });
    switchTab("studio");
  };

  const clearFilters = () => {
    setStatusFilter("ALL");
    setChannelFilter("ALL");
    setSearchQuery("");
  };

  const tabs: Array<{
    id: MarketingTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "campaigns", label: "Campaigns", icon: Layers },
<<<<<<< Updated upstream
    { id: "analytics", label: "Analytics & Attribution", icon: TrendingUp },
=======
>>>>>>> Stashed changes
    { id: "social", label: "Social Media", icon: Share2 },
    { id: "meta-ads", label: "Meta Ads", icon: BarChart3 },
    { id: "assistant", label: "AI Marketing Assistant", icon: Wand2 },
    { id: "studio", label: "AI Content Studio", icon: Sparkles },
    {
      id: "drafts",
      label: "Social Drafts",
      icon: FileEdit,
      badge: socialDrafts.length > 0 ? socialDrafts.length : undefined,
    },
    { id: "settings", label: "Guardrails & Spend", icon: ShieldCheck },
  ];

  if (!contextLoading && contextError?.kind === "FORBIDDEN") {
    return (
      <AccessDenied
        title="Marketing Access Restricted"
        description={contextError.message}
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 sm:px-6 py-6 max-w-[1440px] mx-auto space-y-5">
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}

      {/* Modals */}
      <CampaignModals
        showCreate={showCreate}
        editingCampaign={editingCampaign}
        viewingCampaign={viewingCampaign}
        performanceCampaignId={performanceCampaignId}
        campaigns={allCampaigns}
        onCloseCreate={() => setShowCreate(false)}
        onCloseEdit={() => setEditingCampaign(null)}
        onCloseView={() => setViewingCampaign(null)}
        onClosePerformance={() => setPerformanceCampaignId(null)}
        onFormSuccess={handleFormSuccess}
      />

      {/* Page Header (matching Zyoris Leads/CRM header) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Marketing
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Track campaigns, plan goals with AI Marketing Assistant, and craft editable drafts in Content Studio
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === "campaigns" && (
            <>
              <button
                type="button"
                onClick={() => switchTab("assistant")}
                className="flex items-center gap-2 h-9 px-4 rounded-lg border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-700 hover:bg-blue-100 transition-colors shadow-sm"
              >
                <Sparkles size={15} /> AI Assistant
              </button>
              <PermissionGuard permission="campaigns.create">
                <button
                  onClick={() => setShowCreate(true)}
                  className="flex items-center gap-2 h-9 px-4 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-all shadow-sm"
                >
                  <Plus size={16} /> New Campaign
                </button>
              </PermissionGuard>
            </>
          )}
        </div>
      </div>

      {/* Connected Marketing Workspace Tabs (matching Zyoris TabBar) */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <nav
          className="flex items-center gap-0 border-b border-gray-200 bg-white px-4 pt-1 flex-wrap"
          aria-label="Marketing sections"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-tour={`marketing-tab-${tab.id}`}
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
                  isActive
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={15} />
                {tab.label}
                {tab.badge !== undefined && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold leading-none ${
                      isActive
                        ? "bg-blue-600 text-white"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {activeTab === "overview" && (
        <MarketingOverviewPanel
          campaigns={allCampaigns}
          campaignsLoading={loading}
          campaignsError={error}
          marketingContext={marketingContext}
          contextLoading={contextLoading}
          contextError={contextError}
          onSwitchToCampaigns={() => switchTab("campaigns")}
          onSwitchToMetaAds={() => switchTab("meta-ads")}
        />
      )}

      {activeTab === "social" && (
        <SocialMediaWorkspacePanel
          marketingContext={marketingContext}
          contextLoading={contextLoading}
          contextError={contextError}
<<<<<<< Updated upstream
          campaigns={allCampaigns}
          onSwitchToMetaAds={() => switchTab("meta-ads")}
          onNotify={showToast}
=======
          onSwitchToMetaAds={() => switchTab("meta-ads")}
>>>>>>> Stashed changes
        />
      )}

      {activeTab === "campaigns" && (
        <>
          {/* Stats Cards */}
          {!loading && !error && <CampaignStatsCards campaigns={allCampaigns} />}

          {/* Table with Filters */}
          <CampaignTable
            campaigns={filteredCampaigns}
            loading={loading}
            error={error}
            searchQuery={searchQuery}
            statusFilter={statusFilter}
            channelFilter={channelFilter}
            currentPage={currentPage}
            totalPages={totalPages}
            paginatedCampaigns={paginatedCampaigns}
            onSearchChange={setSearchQuery}
            onStatusChange={setStatusFilter}
            onChannelChange={setChannelFilter}
            onClearFilters={clearFilters}
            onRefresh={loadCampaigns}
            onView={setViewingCampaign}
            onEdit={setEditingCampaign}
            onDelete={handleDelete}
            onPerformance={setPerformanceCampaignId}
            onAiCopy={handleOpenInStudioFromCampaign}
            onPageChange={setCurrentPage}
          />
        </>
      )}

      {activeTab === "analytics" && <MarketingAnalyticsTab campaigns={allCampaigns} />}

      {activeTab === "meta-ads" && <MetaAdsManagerTab />}

      {activeTab === "assistant" && (
        <>
          <AiUsageBanner
            usage={usage}
            usageLoading={usageLoading}
            usageUnavailable={usageUnavailable}
            onRefreshUsage={loadAiUsage}
          />
          <AiMarketingAssistantPanel
            campaigns={allCampaigns}
            usage={usage}
            onUsageUpdated={setUsage}
            onCampaignCreated={handleCampaignCreatedFromAi}
            onOpenInContentStudio={(seed) => {
              setStudioSeed({ ...seed, seedKey: Date.now() });
              switchTab("studio");
            }}
            onNotify={showToast}
          />
        </>
      )}

      {activeTab === "studio" && (
        <>
          <AiUsageBanner
            usage={usage}
            usageLoading={usageLoading}
            usageUnavailable={usageUnavailable}
            onRefreshUsage={loadAiUsage}
          />
          <ContentStudioPanel
            campaigns={allCampaigns}
            usage={usage}
            seed={studioSeed}
            onUsageUpdated={setUsage}
            onDraftCreated={(draft) => {
              setSocialDrafts((prev) => [draft, ...prev]);
            }}
            onNotify={showToast}
          />
        </>
      )}

      {activeTab === "drafts" && (
        <>
          <AiUsageBanner
            usage={usage}
            usageLoading={usageLoading}
            usageUnavailable={usageUnavailable}
          />
          <SocialDraftsQueuePanel
            drafts={socialDrafts}
            loading={draftsLoading}
            error={draftsError}
            onRefresh={loadSocialDrafts}
            onDraftUpdated={(updated) =>
              setSocialDrafts((prev) =>
                prev.map((d) => (d.id === updated.id ? updated : d))
              )
            }
            onDraftDeleted={(id) =>
              setSocialDrafts((prev) => prev.filter((d) => d.id !== id))
            }
            onGoToStudio={() => switchTab("studio")}
            onNotify={showToast}
          />
        </>
      )}

      {activeTab === "settings" && (
        <MarketingFoundationPanel
          campaigns={allCampaigns}
          contextData={marketingContext}
          onSettingsUpdated={(updatedSettings) =>
            setMarketingContext((prev) =>
              prev ? { ...prev, settings: updatedSettings } : prev
            )
          }
          onNotify={showToast}
        />
      )}

      {/* Animation styles */}
      <style jsx>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        .animate-slide-in { animation: slideIn 0.3s ease-out; }
        .animate-scale-in { animation: scaleIn 0.2s ease-out; }
      `}</style>
    </div>
  );
}
