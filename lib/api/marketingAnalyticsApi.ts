// lib/api/marketingAnalyticsApi.ts

import api from "@/lib/api/api";
import {
  getCampaigns,
  getMarketingCampaignAnalytics,
  Campaign,
} from "@/lib/api/marketingApi";
import { fetchLeads } from "@/lib/api/leadsApi";
import { fetchDeals } from "@/lib/api/dealsApi";
import { getIntegrationsApi } from "@/lib/api/integrationsApi";
import { getMetaAdsAccountInsightsApi } from "@/lib/api/metaAdsApi";
import { fetchDrivers } from "@/lib/api/analyticsApi";
import { DEFAULT_FILTERS, Lead } from "@/types/leads";
import { Deal } from "@/types/deals";
import {
  buildMarketingAnalyticsSnapshot,
  mergeBackendOverviewWithSnapshot,
  resolveDateBounds,
  validateCustomDateRange,
} from "@/lib/utils/marketingAttribution";
import type {
  DataFreshnessSource,
  MarketingAnalyticsFilters,
  MarketingAnalyticsSnapshot,
} from "@/types/marketingAnalytics";
import type { MetaInsightsDatePreset } from "@/types/metaAds";

function mapToMetaDatePreset(preset: MarketingAnalyticsFilters["datePreset"]): MetaInsightsDatePreset {
  if (preset === "7d") return "last_7d";
  if (preset === "90d") return "last_90d";
  return "last_30d";
}

function getHttpStatus(reason: unknown): number | undefined {
  return (reason as any)?.response?.status;
}

/**
 * Fetches and reconciles live Marketing Analytics from the backend `/marketing/analytics/overview`
 * endpoint (and falls back cleanly to client-side aggregation if unavailable).
 * Also loads CRM Leads, Deals, Campaigns, and Meta Ads Insights for Source Reconciliation & Freshness.
 */
export async function fetchMarketingAnalyticsSnapshot(
  filters: MarketingAnalyticsFilters
): Promise<MarketingAnalyticsSnapshot> {
  if (filters.datePreset === "custom") {
    const validationErr = validateCustomDateRange(filters.since, filters.until);
    if (validationErr) {
      throw new Error(validationErr);
    }
  }

  const nowIso = new Date().toISOString();
  const platformLimitations: string[] = [];

  const { startMs, endMs } = resolveDateBounds(filters.datePreset, filters.since, filters.until);
  const queryParams: Record<string, string> = {};
  if (startMs !== null) queryParams.startDate = new Date(startMs).toISOString();
  if (endMs !== null) queryParams.endDate = new Date(endMs).toISOString();
  if (filters.channel !== "ALL") queryParams.channel = filters.channel;
  if (filters.campaignId !== "ALL") queryParams.campaignId = filters.campaignId;
  if (filters.platform && filters.platform !== "ALL") queryParams.platform = filters.platform;

  const [backendOverviewRes, backendCampaignsRes, campaignsRes, leadsRes, dealsRes, integrationsRes, driversRes] =
    await Promise.allSettled([
      api.get("/marketing/analytics/overview", { params: queryParams }),
      getMarketingCampaignAnalytics(queryParams),
      getCampaigns(),
      fetchLeads(1, DEFAULT_FILTERS, 200),
      fetchDeals(),
      getIntegrationsApi(),
      fetchDrivers(),
    ]);

  const freshness: DataFreshnessSource[] = [];

  // 1. Campaigns
  let campaigns: Campaign[] = [];
  if (campaignsRes.status === "fulfilled") {
    campaigns = campaignsRes.value;
    freshness.push({
      id: "campaigns",
      label: "Marketing Campaigns",
      status: "live",
      lastSyncedAt: nowIso,
      recordCount: campaigns.length,
    });
  } else {
    freshness.push({
      id: "campaigns",
      label: "Marketing Campaigns",
      status: "unavailable",
      lastSyncedAt: null,
      recordCount: 0,
      note: "Campaigns endpoint unavailable or restricted.",
    });
    platformLimitations.push("Marketing Campaigns endpoint could not be loaded.");
  }

  // 2. CRM Leads
  let leads: Lead[] = [];
  if (leadsRes.status === "fulfilled") {
    leads = leadsRes.value.leads;
    freshness.push({
      id: "leads",
      label: "CRM Leads",
      status: "live",
      lastSyncedAt: nowIso,
      recordCount: leads.length,
    });
  } else {
    freshness.push({
      id: "leads",
      label: "CRM Leads",
      status: "unavailable",
      lastSyncedAt: null,
      recordCount: 0,
      note: "CRM Leads permission or endpoint unavailable.",
    });
    platformLimitations.push("CRM Leads could not be loaded for attribution.");
  }

  // 3. CRM Deals
  let deals: Deal[] = [];
  if (dealsRes.status === "fulfilled") {
    deals = dealsRes.value;
    freshness.push({
      id: "deals",
      label: "CRM Deals",
      status: "live",
      lastSyncedAt: nowIso,
      recordCount: deals.length,
    });
  } else {
    freshness.push({
      id: "deals",
      label: "CRM Deals",
      status: "unavailable",
      lastSyncedAt: null,
      recordCount: 0,
      note: "CRM Deals permission or endpoint unavailable.",
    });
    platformLimitations.push("CRM Deals could not be loaded for conversion/revenue attribution.");
  }

  // 4. Meta Ads Insights (optional — only if connected)
  let metaAccountInsights: {
    spend?: number;
    impressions?: number;
    clicks?: number;
    currency?: string;
  } | null = null;

  if (integrationsRes.status === "fulfilled") {
    const metaIntegration = integrationsRes.value.find(
      (i) =>
        (i.provider?.toLowerCase().includes("meta") ||
          i.name?.toLowerCase().includes("meta")) &&
        (i.status === "ACTIVE" || i.status === "CONNECTED" || i.isEnabled === true)
    );

    if (metaIntegration?.id) {
      try {
        const insights = await getMetaAdsAccountInsightsApi(metaIntegration.id, {
          datePreset:
            filters.datePreset === "custom"
              ? undefined
              : mapToMetaDatePreset(filters.datePreset),
          since: filters.datePreset === "custom" ? filters.since : undefined,
          until: filters.datePreset === "custom" ? filters.until : undefined,
        });
        const summary = insights?.summary;
        if (summary) {
          metaAccountInsights = {
            spend: typeof summary.spend === "number" ? summary.spend : undefined,
            impressions:
              typeof summary.impressions === "number" ? summary.impressions : undefined,
            clicks: typeof summary.clicks === "number" ? summary.clicks : undefined,
            currency: insights.adAccount?.currency || undefined,
          };
        }
        freshness.push({
          id: "meta-ads",
          label: "Meta Ads Insights",
          status: summary ? "live" : "partial",
          lastSyncedAt: (insights as any)?.meta?.fetchedAt || nowIso,
          recordCount: insights?.dailySeries?.length ?? 0,
        });
      } catch {
        freshness.push({
          id: "meta-ads",
          label: "Meta Ads Insights",
          status: "unavailable",
          lastSyncedAt: null,
          recordCount: 0,
          note: "Meta Ads connected but insights fetch failed or lacks ads_read.",
        });
        platformLimitations.push(
          "Meta Ads Insights unavailable (check ads_read permission or ad account selection)."
        );
      }
    } else {
      freshness.push({
        id: "meta-ads",
        label: "Meta Ads Insights",
        status: "unavailable",
        lastSyncedAt: null,
        recordCount: 0,
        note: "No active Meta Ads integration connected.",
      });
      platformLimitations.push(
        "Impressions & Clicks are unavailable until an Ad Platform (Meta Ads) is connected."
      );
    }
  } else {
    freshness.push({
      id: "meta-ads",
      label: "Meta Ads Insights",
      status: "unavailable",
      lastSyncedAt: null,
      recordCount: 0,
      note: "Integrations status could not be checked.",
    });
  }

  // 5. Finance / Revenue Drivers
  if (driversRes.status === "fulfilled" && driversRes.value) {
    freshness.push({
      id: "finance",
      label: "Revenue Drivers",
      status: "live",
      lastSyncedAt: nowIso,
      recordCount: driversRes.value.channels?.length ?? 0,
    });
  } else {
    freshness.push({
      id: "finance",
      label: "Revenue Drivers",
      status: "partial",
      lastSyncedAt: null,
      recordCount: 0,
      note: "Using linked WON CRM Deals for revenue attribution.",
    });
  }

  const fallbackSnapshot = buildMarketingAnalyticsSnapshot({
    campaigns,
    leads,
    deals,
    metaAccountInsights,
    filters,
    freshness,
    platformLimitations,
  });

  if (
    backendOverviewRes.status === "rejected" &&
    getHttpStatus(backendOverviewRes.reason) === 403 &&
    campaignsRes.status === "rejected"
  ) {
    throw new Error(
      "You do not have permission (campaigns.view / marketing.view) to view Marketing Analytics."
    );
  }

  // Prefer authoritative server-side aggregation from GET /marketing/analytics/overview when available
  if (backendOverviewRes.status === "fulfilled" && backendOverviewRes.value?.data) {
    const raw = backendOverviewRes.value.data?.data ?? backendOverviewRes.value.data;
    if (
      (!Array.isArray(raw?.byCampaign) || raw.byCampaign.length === 0) &&
      backendCampaignsRes.status === "fulfilled" &&
      backendCampaignsRes.value.length > 0
    ) {
      raw.byCampaign = backendCampaignsRes.value;
    }
    return mergeBackendOverviewWithSnapshot(raw, fallbackSnapshot);
  }

  return fallbackSnapshot;
}
