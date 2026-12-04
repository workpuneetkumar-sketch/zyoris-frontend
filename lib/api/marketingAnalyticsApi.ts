// lib/api/marketingAnalyticsApi.ts

import api from "@/lib/api/api";
import { getCampaigns, Campaign } from "@/lib/api/marketingApi";
import { fetchLeads } from "@/lib/api/leadsApi";
import { fetchDeals } from "@/lib/api/dealsApi";
import { getIntegrationsApi } from "@/lib/api/integrationsApi";
import { getMetaAdsAccountInsightsApi } from "@/lib/api/metaAdsApi";
import { fetchDrivers } from "@/lib/api/analyticsApi";
import { DEFAULT_FILTERS, Lead } from "@/types/leads";
import { Deal } from "@/types/deals";
import { buildMarketingAnalyticsSnapshot, resolveDateBounds } from "@/lib/utils/marketingAttribution";
import type {
  DataFreshnessSource,
  MarketingAnalyticsFilters,
  MarketingAnalyticsSnapshot,
  MetricAvailability,
} from "@/types/marketingAnalytics";
import type { MetaInsightsDatePreset } from "@/types/metaAds";

function mapToMetaDatePreset(preset: MarketingAnalyticsFilters["datePreset"]): MetaInsightsDatePreset {
  if (preset === "7d") return "last_7d";
  if (preset === "90d") return "last_90d";
  return "last_30d";
}

function mapAvailability(raw?: string): MetricAvailability {
  if (raw === "AVAILABLE") return "available";
  if (raw === "PARTIAL") return "partial";
  return "unavailable";
}

/**
 * Fetches and reconciles live Marketing Analytics from the backend `/marketing/analytics/overview`
 * endpoint (and falls back cleanly to client-side aggregation if unavailable).
 * Also loads CRM Leads, Deals, Campaigns, and Meta Ads Insights for Source Reconciliation & Freshness.
 */
export async function fetchMarketingAnalyticsSnapshot(
  filters: MarketingAnalyticsFilters
): Promise<MarketingAnalyticsSnapshot> {
  const nowIso = new Date().toISOString();
  const platformLimitations: string[] = [];

  const { startMs, endMs } = resolveDateBounds(filters.datePreset, filters.since, filters.until);
  const queryParams: Record<string, string> = {};
  if (startMs !== null) queryParams.startDate = new Date(startMs).toISOString();
  if (endMs !== null) queryParams.endDate = new Date(endMs).toISOString();
  if (filters.channel !== "ALL") queryParams.channel = filters.channel;
  if (filters.campaignId !== "ALL") queryParams.campaignId = filters.campaignId;

  const [backendOverviewRes, campaignsRes, leadsRes, dealsRes, integrationsRes, driversRes] =
    await Promise.allSettled([
      api.get("/marketing/analytics/overview", { params: queryParams }),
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

  // Prefer authoritative server-side aggregation from GET /marketing/analytics/overview when available
  if (backendOverviewRes.status === "fulfilled" && backendOverviewRes.value?.data) {
    const raw = backendOverviewRes.value.data?.data ?? backendOverviewRes.value.data;
    const s = raw?.summary;
    const avail = raw?.availability || {};
    const metricAvail = avail?.metricAvailability || {};
    if (s) {
      const spendVal = typeof s.spend === "number" ? s.spend : fallbackSnapshot.overview.spend.value;
      const impressionsVal =
        typeof s.impressions === "number"
          ? s.impressions
          : fallbackSnapshot.overview.impressions.value;
      const clicksVal =
        typeof s.clicks === "number" ? s.clicks : fallbackSnapshot.overview.clicks.value;
      const leadsVal = typeof s.leads === "number" ? s.leads : fallbackSnapshot.overview.leads.value;
      const qualifiedVal =
        typeof s.qualifiedLeads === "number"
          ? s.qualifiedLeads
          : fallbackSnapshot.overview.qualifiedLeads.value;
      const conversionsVal =
        typeof s.conversions === "number"
          ? s.conversions
          : fallbackSnapshot.overview.conversions.value;
      const revenueVal =
        typeof s.revenue === "number" ? s.revenue : fallbackSnapshot.overview.revenue.value;

      const spendAvail = metricAvail.spend ?? avail.spend;
      const impressionsAvail = metricAvail.impressions ?? avail.impressions;
      const clicksAvail = metricAvail.clicks ?? avail.clicks;
      const conversionsAvail = metricAvail.conversions ?? avail.conversions;
      const revenueAvail = metricAvail.revenue ?? avail.revenue;

      return {
        ...fallbackSnapshot,
        overview: {
          spend: {
            value: spendVal,
            availability: spendAvail ? mapAvailability(spendAvail) : fallbackSnapshot.overview.spend.availability,
          },
          impressions: {
            value: impressionsVal,
            availability: impressionsVal !== null ? "available" : mapAvailability(impressionsAvail),
            reason:
              impressionsVal === null
                ? "Requires connected Ad Platform (e.g. Meta Ads with ads_read)."
                : undefined,
          },
          clicks: {
            value: clicksVal,
            availability: clicksVal !== null ? "available" : mapAvailability(clicksAvail),
            reason:
              clicksVal === null
                ? "Requires connected Ad Platform (e.g. Meta Ads with ads_read)."
                : undefined,
          },
          leads: { value: leadsVal, availability: "available" },
          qualifiedLeads: { value: qualifiedVal, availability: "available" },
          conversions: {
            value: conversionsVal,
            availability: conversionsAvail ? mapAvailability(conversionsAvail) : "available",
          },
          revenue: {
            value: revenueVal,
            availability: revenueAvail ? mapAvailability(revenueAvail) : "available",
          },
          cpl: {
            value: typeof s.cpl === "number" ? s.cpl : fallbackSnapshot.overview.cpl.value,
            availability: s.cpl !== null && s.cpl !== undefined ? "available" : "unavailable",
          },
          cpa: {
            value: typeof s.cpa === "number" ? s.cpa : fallbackSnapshot.overview.cpa.value,
            availability: s.cpa !== null && s.cpa !== undefined ? "available" : "unavailable",
          },
          roas: {
            value: typeof s.roas === "number" ? s.roas : fallbackSnapshot.overview.roas.value,
            availability: s.roas !== null && s.roas !== undefined ? "available" : "unavailable",
          },
        },
        channels: Array.isArray(raw.byChannel)
          ? raw.byChannel.map((ch: any) => ({
              channel: ch.channel || "Other",
              spend: ch.spend ?? null,
              impressions: ch.impressions ?? null,
              clicks: ch.clicks ?? null,
              leads: ch.leads ?? 0,
              qualifiedLeads: ch.qualifiedLeads ?? 0,
              conversions: ch.conversions ?? 0,
              revenue: ch.revenue ?? 0,
              cpl: ch.cpl ?? null,
              cpa: ch.cpa ?? null,
              roas: ch.roas ?? null,
              campaignCount: Array.isArray(ch.platforms) ? ch.platforms.length : 1,
            }))
          : fallbackSnapshot.channels,
        campaigns: Array.isArray(raw.byCampaign)
          ? raw.byCampaign.map((c: any) => ({
              campaignId: c.campaignId ?? `unlinked:${c.channel}:${c.campaignName}`,
              campaignName: c.campaignName || "Unlinked Campaign",
              channel: c.channel || "Other",
              platform: c.channel || "Other",
              status: c.status || (c.linked ? "ACTIVE" : "UNLINKED"),
              spend: c.spend ?? null,
              impressions: c.impressions ?? null,
              clicks: c.clicks ?? null,
              leads: c.leads ?? 0,
              qualifiedLeads: c.qualifiedLeads ?? 0,
              conversions: c.conversions ?? 0,
              revenue: c.revenue ?? 0,
              cpl: c.cpl ?? null,
              cpa: c.cpa ?? null,
              roas: c.roas ?? null,
              isUnlinked: c.linked === false || !c.campaignId,
            }))
          : fallbackSnapshot.campaigns,
      };
    }
  }

  return fallbackSnapshot;
}
