// lib/utils/marketingAttribution.ts

import type { Campaign } from "../api/marketingApi.ts";
import type { Deal } from "../../types/deals.ts";
import type { Lead } from "../../types/leads.ts";
import type {
  AttributionEdgeCaseSummary,
  CampaignReportRow,
  ChannelReportRow,
  DataFreshnessSource,
  DateRangePreset,
  LeadAttribution,
  MarketingAnalyticsFilters,
  MarketingAnalyticsSnapshot,
  MarketingOverviewMetrics,
  MetricAvailability,
  MetricSummaryValue,
  ReconciliationRecord,
} from "../../types/marketingAnalytics.ts";

const QUALIFIED_LEAD_STATUSES = new Set([
  "WARM",
  "HOT",
  "WON",
  "QUALIFIED",
  "PROPOSAL",
  "NEGOTIATION",
  "CLOSED",
]);

const WON_DEAL_STAGES = new Set(["WON", "CLOSED_WON", "CLOSED"]);

const OFFLINE_SOURCES = new Set([
  "cold call",
  "cold outreach",
  "referral",
  "event",
  "offline",
  "direct",
]);

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeKey(value: unknown): string {
  return normalizeText(value).toLowerCase();
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates custom date filter inputs so invalid ranges (e.g. start > end)
 * are caught before making API requests. Returns null when valid.
 */
export function validateCustomDateRange(
  since?: string,
  until?: string
): string | null {
  const s = (since || "").trim();
  const u = (until || "").trim();

  if (!s && !u) {
    return "Select at least a start date or end date.";
  }
  if (s && (!DATE_REGEX.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00.000Z`)))) {
    return "Invalid start date format. Use YYYY-MM-DD.";
  }
  if (u && (!DATE_REGEX.test(u) || Number.isNaN(Date.parse(`${u}T23:59:59.999Z`)))) {
    return "Invalid end date format. Use YYYY-MM-DD.";
  }
  if (s && u && s > u) {
    return "Start date must be on or before end date.";
  }
  return null;
}

export function resolveDateBounds(
  preset: DateRangePreset,
  since?: string,
  until?: string,
  now: Date = new Date()
): { startMs: number | null; endMs: number | null } {
  if (preset === "all") return { startMs: null, endMs: null };

  if (preset === "custom") {
    const startMs = since ? Date.parse(`${since}T00:00:00.000Z`) : null;
    const endMs = until ? Date.parse(`${until}T23:59:59.999Z`) : null;
    return {
      startMs: startMs !== null && !Number.isNaN(startMs) ? startMs : null,
      endMs: endMs !== null && !Number.isNaN(endMs) ? endMs : null,
    };
  }

  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  const endMs = now.getTime();
  const startMs = endMs - days * 24 * 60 * 60 * 1000;
  return { startMs, endMs };
}

export function isWithinDateBounds(
  dateInput: string | null | undefined,
  startMs: number | null,
  endMs: number | null
): boolean {
  if (startMs === null && endMs === null) return true;
  if (!dateInput) return true;
  const ts = Date.parse(dateInput);
  if (Number.isNaN(ts)) return true;
  if (startMs !== null && ts < startMs) return false;
  if (endMs !== null && ts > endMs) return false;
  return true;
}

/**
 * Extracts normalized campaign/source attribution from a CRM lead without
 * inventing missing fields. Checks top-level fields and customFields.
 */
export function extractLeadAttribution(
  lead: Lead,
  campaigns: Campaign[] = []
): LeadAttribution {
  const cf = lead.customFields || {};
  const nestedAttr =
    cf && typeof (cf as any).attribution === "object" && (cf as any).attribution !== null
      ? ((cf as any).attribution as Record<string, unknown>)
      : {};

  const rawSource =
    normalizeText(lead.utmSource) ||
    normalizeText(lead.utm_source) ||
    normalizeText(nestedAttr.source) ||
    normalizeText(cf.utm_source) ||
    normalizeText(cf.utmSource) ||
    normalizeText(lead.source);

  const rawMedium =
    normalizeText(lead.utmMedium) ||
    normalizeText(lead.utm_medium) ||
    normalizeText(nestedAttr.medium) ||
    normalizeText(cf.utm_medium) ||
    normalizeText(cf.utmMedium);

  const rawCampaign =
    normalizeText(lead.utmCampaign) ||
    normalizeText(lead.utm_campaign) ||
    normalizeText(nestedAttr.campaign) ||
    normalizeText(cf.utm_campaign) ||
    normalizeText(cf.utmCampaign);

  const rawPlatform =
    normalizeText(lead.platform) ||
    normalizeText(nestedAttr.platform) ||
    normalizeText(cf.platform) ||
    inferPlatformFromSource(rawSource, rawMedium);

  const rawCampaignId =
    normalizeText(lead.campaignId) ||
    normalizeText(nestedAttr.campaignId) ||
    normalizeText(cf.campaignId) ||
    null;

  // Try matching by explicit campaignId or exact case-insensitive campaign name
  let matchedCampaign: Campaign | undefined;
  if (rawCampaignId) {
    matchedCampaign = campaigns.find((c) => c.id === rawCampaignId);
  }
  if (!matchedCampaign && rawCampaign) {
    const target = normalizeKey(rawCampaign);
    matchedCampaign = campaigns.find((c) => normalizeKey(c.name) === target);
  }

  const hasUtmOrCampaign = Boolean(
    rawCampaignId ||
      rawCampaign ||
      lead.utmSource ||
      lead.utm_source ||
      nestedAttr.source ||
      nestedAttr.campaign ||
      nestedAttr.campaignId ||
      cf.utm_source ||
      cf.utmSource
  );

  const source = rawSource || "Direct / Unattributed";
  const medium = rawMedium || (hasUtmOrCampaign ? "campaign" : "none");
  const campaign = matchedCampaign?.name || rawCampaign || "Unlinked Campaign";
  const platform =
    rawPlatform || matchedCampaign?.channel || inferPlatformFromSource(source, medium);

  return {
    source,
    medium,
    campaign,
    platform,
    campaignId: matchedCampaign?.id ?? rawCampaignId,
    isUnattributed: !hasUtmOrCampaign && !matchedCampaign,
  };
}

function inferPlatformFromSource(source: string, medium: string): string {
  const combined = `${source} ${medium}`.toLowerCase();
  if (combined.includes("facebook") || combined.includes("meta") || combined.includes("instagram")) {
    return "Facebook";
  }
  if (combined.includes("google") || combined.includes("adwords") || combined.includes("cpc")) {
    return "Google Ads";
  }
  if (combined.includes("linkedin")) return "LinkedIn";
  if (combined.includes("twitter") || combined.includes("x.com")) return "Twitter";
  if (combined.includes("email") || combined.includes("newsletter")) return "Email";
  if (combined.includes("whatsapp")) return "WhatsApp";
  if (combined.includes("website") || combined.includes("organic")) return "Website";
  if (combined.includes("referral")) return "Referral";
  if (combined.includes("cold") || combined.includes("call")) return "Cold Outreach";
  return source || "Other";
}

/**
 * Deduplicates CRM leads by email, phone, or externalId (preserving earliest/richest record).
 */
export function deduplicateLeads(leads: Lead[]): {
  uniqueLeads: Lead[];
  duplicatesRemoved: number;
} {
  const seen = new Set<string>();
  const uniqueLeads: Lead[] = [];
  let duplicatesRemoved = 0;

  for (const lead of leads) {
    const emailKey = normalizeKey(lead.email);
    const phoneKey = normalizeText(lead.phone).replace(/\D/g, "");
    const extKey = normalizeKey(lead.externalId);

    const keys: string[] = [];
    if (emailKey) keys.push(`email:${emailKey}`);
    if (phoneKey && phoneKey.length >= 6) keys.push(`phone:${phoneKey}`);
    if (extKey) keys.push(`ext:${extKey}`);

    const isDup = keys.some((k) => seen.has(k));
    if (isDup) {
      duplicatesRemoved += 1;
      continue;
    }

    keys.forEach((k) => seen.add(k));
    uniqueLeads.push(lead);
  }

  return { uniqueLeads, duplicatesRemoved };
}

export function safeDivide(
  numerator: number | null,
  denominator: number | null
): number | null {
  if (
    numerator === null ||
    denominator === null ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator <= 0
  ) {
    return null;
  }
  return numerator / denominator;
}

export interface BuildSnapshotInput {
  campaigns: Campaign[];
  leads: Lead[];
  deals: Deal[];
  metaAccountInsights?: {
    spend?: number;
    impressions?: number;
    clicks?: number;
    currency?: string;
  } | null;
  metaCampaignMetrics?: Record<
    string,
    { spend?: number; impressions?: number; clicks?: number }
  >;
  filters: MarketingAnalyticsFilters;
  freshness: DataFreshnessSource[];
  platformLimitations?: string[];
  now?: Date;
}

export function buildMarketingAnalyticsSnapshot(
  input: BuildSnapshotInput
): MarketingAnalyticsSnapshot {
  const now = input.now ?? new Date();
  const { startMs, endMs } = resolveDateBounds(
    input.filters.datePreset,
    input.filters.since,
    input.filters.until,
    now
  );

  // 1. Deduplicate all CRM leads first
  const { uniqueLeads, duplicatesRemoved } = deduplicateLeads(input.leads);

  // 2. Map deals by leadId so we can connect conversions & delayed revenue
  const dealsByLeadId = new Map<string, Deal[]>();
  for (const deal of input.deals) {
    if (deal.leadId) {
      const list = dealsByLeadId.get(deal.leadId) ?? [];
      list.push(deal);
      dealsByLeadId.set(deal.leadId, list);
    }
  }

  const edgeCases: AttributionEdgeCaseSummary = {
    missingUtmCount: 0,
    duplicateLeadsRemoved: duplicatesRemoved,
    offlineConversionsCount: 0,
    delayedRevenueCount: 0,
    unlinkedCampaignsCount: 0,
  };

  const reconciliation: ReconciliationRecord[] = [];
  const channelMap = new Map<string, ChannelReportRow>();
  const campaignMap = new Map<string, CampaignReportRow>();

  // Seed campaign rows from Marketing Campaigns
  for (const camp of input.campaigns) {
    if (
      input.filters.channel !== "ALL" &&
      normalizeKey(camp.channel) !== normalizeKey(input.filters.channel)
    ) {
      continue;
    }
    if (
      input.filters.campaignId !== "ALL" &&
      camp.id !== input.filters.campaignId
    ) {
      continue;
    }

    const metaMetrics = input.metaCampaignMetrics?.[camp.id];
    const spend =
      typeof metaMetrics?.spend === "number"
        ? metaMetrics.spend
        : typeof camp.spent === "number"
          ? camp.spent
          : null;
    const impressions =
      typeof metaMetrics?.impressions === "number" ? metaMetrics.impressions : null;
    const clicks =
      typeof metaMetrics?.clicks === "number" ? metaMetrics.clicks : null;

    campaignMap.set(camp.id, {
      campaignId: camp.id,
      campaignName: camp.name,
      channel: camp.channel || "Other",
      platform: camp.channel || "Other",
      status: camp.status,
      spend,
      impressions,
      clicks,
      leads: 0,
      qualifiedLeads: 0,
      conversions: 0,
      revenue: 0,
      cpl: null,
      cpa: null,
      roas: null,
      isUnlinked: false,
    });

    const existingChannel = channelMap.get(camp.channel || "Other");
    if (!existingChannel) {
      channelMap.set(camp.channel || "Other", {
        channel: camp.channel || "Other",
        spend,
        impressions,
        clicks,
        leads: 0,
        qualifiedLeads: 0,
        conversions: 0,
        revenue: 0,
        cpl: null,
        cpa: null,
        roas: null,
        campaignCount: 1,
      });
    } else {
      existingChannel.campaignCount += 1;
      if (spend !== null) {
        existingChannel.spend = (existingChannel.spend ?? 0) + spend;
      }
      if (impressions !== null) {
        existingChannel.impressions = (existingChannel.impressions ?? 0) + impressions;
      }
      if (clicks !== null) {
        existingChannel.clicks = (existingChannel.clicks ?? 0) + clicks;
      }
    }
  }

  // 3. Process unique leads + linked deals
  const attributedDealIds = new Set<string>();
  let totalLeads = 0;
  let totalQualified = 0;
  let totalConversions = 0;
  let totalRevenue = 0;
  let primaryCurrency = input.metaAccountInsights?.currency || "USD";

  for (const lead of uniqueLeads) {
    const attr = extractLeadAttribution(lead, input.campaigns);
    const linkedDeals = dealsByLeadId.get(lead.id) ?? [];
    const wonDeals = linkedDeals.filter((d) =>
      WON_DEAL_STAGES.has(normalizeText(d.stage).toUpperCase())
    );

    const leadInRange = isWithinDateBounds(lead.createdAt, startMs, endMs);
    const wonDealInRange = wonDeals.some((d) =>
      isWithinDateBounds(d.closeDate || d.updatedAt || d.createdAt, startMs, endMs)
    );

    // Delayed revenue: lead created BEFORE startMs, but deal closed WITHIN range
    const isDelayedRevenue = !leadInRange && wonDealInRange;
    if (!leadInRange && !wonDealInRange) {
      continue;
    }

    if (
      input.filters.channel !== "ALL" &&
      normalizeKey(attr.platform) !== normalizeKey(input.filters.channel)
    ) {
      continue;
    }
    if (
      input.filters.campaignId !== "ALL" &&
      attr.campaignId !== input.filters.campaignId
    ) {
      continue;
    }

    if (attr.isUnattributed) {
      edgeCases.missingUtmCount += 1;
    }
    if (!attr.campaignId) {
      edgeCases.unlinkedCampaignsCount += 1;
    }
    if (isDelayedRevenue) {
      edgeCases.delayedRevenueCount += 1;
    }

    const leadStatusUpper = normalizeText(lead.status).toUpperCase();
    const isQualified = QUALIFIED_LEAD_STATUSES.has(leadStatusUpper);
    const isLeadClosed = leadStatusUpper === "CLOSED" || leadStatusUpper === "WON";
    const hasConversion = wonDeals.length > 0 || isLeadClosed;

    const dealRevenue = wonDeals.reduce((sum, d) => {
      attributedDealIds.add(d.dealId);
      if (d.currency) primaryCurrency = d.currency;
      return sum + (typeof d.amount === "number" && d.amount > 0 ? d.amount : 0);
    }, 0);

    const isOfflineConversion =
      hasConversion &&
      (OFFLINE_SOURCES.has(normalizeKey(attr.source)) || attr.isUnattributed);
    if (isOfflineConversion) {
      edgeCases.offlineConversionsCount += 1;
    }

    if (leadInRange) {
      totalLeads += 1;
      if (isQualified) totalQualified += 1;
    }
    if (hasConversion) totalConversions += 1;
    totalRevenue += dealRevenue;

    // Update channel bucket
    const chKey = attr.platform || "Other";
    const chRow = channelMap.get(chKey) ?? {
      channel: chKey,
      spend: null,
      impressions: null,
      clicks: null,
      leads: 0,
      qualifiedLeads: 0,
      conversions: 0,
      revenue: 0,
      cpl: null,
      cpa: null,
      roas: null,
      campaignCount: 0,
    };
    if (leadInRange) {
      chRow.leads += 1;
      if (isQualified) chRow.qualifiedLeads += 1;
    }
    if (hasConversion) chRow.conversions += 1;
    chRow.revenue = (chRow.revenue ?? 0) + dealRevenue;
    channelMap.set(chKey, chRow);

    // Update campaign bucket (or unlinked bucket)
    const campKey = attr.campaignId ?? `unlinked:${chKey}:${attr.campaign}`;
    const campRow = campaignMap.get(campKey) ?? {
      campaignId: campKey,
      campaignName: attr.campaign,
      channel: chKey,
      platform: attr.platform,
      status: attr.campaignId ? "ACTIVE" : "UNLINKED",
      spend: null,
      impressions: null,
      clicks: null,
      leads: 0,
      qualifiedLeads: 0,
      conversions: 0,
      revenue: 0,
      cpl: null,
      cpa: null,
      roas: null,
      isUnlinked: !attr.campaignId,
    };
    if (leadInRange) {
      campRow.leads += 1;
      if (isQualified) campRow.qualifiedLeads += 1;
    }
    if (hasConversion) campRow.conversions += 1;
    campRow.revenue = (campRow.revenue ?? 0) + dealRevenue;
    campaignMap.set(campKey, campRow);

    reconciliation.push({
      id: `lead:${lead.id}`,
      leadId: lead.id,
      leadName: lead.name,
      dealId: wonDeals[0]?.dealId,
      dealName: wonDeals[0]?.name,
      campaignId: attr.campaignId,
      campaignName: attr.campaign,
      channel: chKey,
      source: attr.source,
      medium: attr.medium,
      platform: attr.platform,
      leadStatus: lead.status || "NEW",
      dealStage: wonDeals[0]?.stage,
      revenue: dealRevenue,
      currency: wonDeals[0]?.currency || primaryCurrency,
      createdAt: lead.createdAt,
      closeDate: wonDeals[0]?.closeDate,
      isUnattributed: attr.isUnattributed,
      isOfflineConversion,
      isDelayedRevenue,
    });
  }

  // 4. Include valid WON deals that have channel/sourceSystem attribution but no leadId
  for (const deal of input.deals) {
    if (attributedDealIds.has(deal.dealId)) continue;
    if (!WON_DEAL_STAGES.has(normalizeText(deal.stage).toUpperCase())) continue;
    if (!isWithinDateBounds(deal.closeDate || deal.updatedAt || deal.createdAt, startMs, endMs)) {
      continue;
    }

    const dealChannel =
      normalizeText((deal as any).channel) ||
      normalizeText((deal as any).sourceSystem) ||
      "Direct / Unattributed";

    if (
      input.filters.channel !== "ALL" &&
      normalizeKey(dealChannel) !== normalizeKey(input.filters.channel)
    ) {
      continue;
    }
    if (input.filters.campaignId !== "ALL") continue;

    const dealAmt = typeof deal.amount === "number" && deal.amount > 0 ? deal.amount : 0;
    totalConversions += 1;
    totalRevenue += dealAmt;
    edgeCases.offlineConversionsCount += 1;
    if (deal.currency) primaryCurrency = deal.currency;

    const chRow = channelMap.get(dealChannel) ?? {
      channel: dealChannel,
      spend: null,
      impressions: null,
      clicks: null,
      leads: 0,
      qualifiedLeads: 0,
      conversions: 0,
      revenue: 0,
      cpl: null,
      cpa: null,
      roas: null,
      campaignCount: 0,
    };
    chRow.conversions += 1;
    chRow.revenue = (chRow.revenue ?? 0) + dealAmt;
    channelMap.set(dealChannel, chRow);

    reconciliation.push({
      id: `deal:${deal.dealId}`,
      leadId: "—",
      leadName: deal.companyName || "Direct Deal (No Lead)",
      dealId: deal.dealId,
      dealName: deal.name,
      campaignId: null,
      campaignName: "Unlinked Campaign",
      channel: dealChannel,
      source: dealChannel,
      medium: "offline",
      platform: dealChannel,
      leadStatus: "CONVERTED",
      dealStage: deal.stage,
      revenue: dealAmt,
      currency: deal.currency || primaryCurrency,
      createdAt: deal.createdAt,
      closeDate: deal.closeDate,
      isUnattributed: dealChannel === "Direct / Unattributed",
      isOfflineConversion: true,
      isDelayedRevenue: false,
    });
  }

  // 5. Finalize derived ratios (CPL, CPA, ROAS) for channels and campaigns
  const channels = Array.from(channelMap.values())
    .map((row) => ({
      ...row,
      cpl: safeDivide(row.spend, row.leads),
      cpa: safeDivide(row.spend, row.conversions),
      roas: safeDivide(row.revenue, row.spend),
    }))
    .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0) || b.leads - a.leads);

  const campaigns = Array.from(campaignMap.values())
    .map((row) => ({
      ...row,
      cpl: safeDivide(row.spend, row.leads),
      cpa: safeDivide(row.spend, row.conversions),
      roas: safeDivide(row.revenue, row.spend),
    }))
    .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0) || b.leads - a.leads);

  // 6. Compute honest overview metrics (never invent unavailable spend/impressions/clicks)
  const campaignSpendSum = campaigns.reduce<number | null>((acc, c) => {
    if (c.spend === null) return acc;
    return (acc ?? 0) + c.spend;
  }, null);

  const totalSpend =
    typeof input.metaAccountInsights?.spend === "number" && input.filters.channel === "ALL" && input.filters.campaignId === "ALL"
      ? input.metaAccountInsights.spend
      : campaignSpendSum;

  const totalImpressions =
    typeof input.metaAccountInsights?.impressions === "number" && input.filters.channel === "ALL" && input.filters.campaignId === "ALL"
      ? input.metaAccountInsights.impressions
      : campaigns.reduce<number | null>((acc, c) => (c.impressions === null ? acc : (acc ?? 0) + c.impressions), null);

  const totalClicks =
    typeof input.metaAccountInsights?.clicks === "number" && input.filters.channel === "ALL" && input.filters.campaignId === "ALL"
      ? input.metaAccountInsights.clicks
      : campaigns.reduce<number | null>((acc, c) => (c.clicks === null ? acc : (acc ?? 0) + c.clicks), null);

  const cplVal = safeDivide(totalSpend, totalLeads);
  const cpaVal = safeDivide(totalSpend, totalConversions);
  const roasVal = safeDivide(totalRevenue > 0 ? totalRevenue : null, totalSpend);

  const makeMetric = (
    value: number | null,
    unavailableReason: string
  ): MetricSummaryValue => ({
    value,
    availability: value === null ? "unavailable" : "available",
    reason: value === null ? unavailableReason : undefined,
  });

  const overview: MarketingOverviewMetrics = {
    spend: makeMetric(
      totalSpend,
      "No campaign spend or Meta Ads insights recorded for this filter."
    ),
    impressions: makeMetric(
      totalImpressions,
      "Requires connected Ad Platform (e.g. Meta Ads with ads_read)."
    ),
    clicks: makeMetric(
      totalClicks,
      "Requires connected Ad Platform (e.g. Meta Ads with ads_read)."
    ),
    leads: { value: totalLeads, availability: "available" },
    qualifiedLeads: { value: totalQualified, availability: "available" },
    conversions: { value: totalConversions, availability: "available" },
    revenue: {
      value: totalRevenue,
      availability: input.deals.length > 0 ? "available" : "partial",
      reason:
        input.deals.length === 0
          ? "No linked CRM deals found; showing $0 from valid records."
          : undefined,
    },
    cpl: makeMetric(
      cplVal,
      totalSpend === null ? "Requires Spend data" : "Requires at least 1 attributed lead"
    ),
    cpa: makeMetric(
      cpaVal,
      totalSpend === null ? "Requires Spend data" : "Requires at least 1 won conversion"
    ),
    roas: makeMetric(
      roasVal,
      totalSpend === null || totalSpend <= 0
        ? "Requires Spend > 0"
        : "Requires linked WON revenue > 0"
    ),
  };

  return {
    overview,
    channels,
    campaigns,
    freshness: input.freshness,
    edgeCases,
    reconciliation,
    currency: primaryCurrency,
    generatedAt: now.toISOString(),
    platformLimitations: input.platformLimitations ?? [],
  };
}

function mapBackendAvailability(raw?: string): MetricAvailability {
  if (raw === "AVAILABLE") return "available";
  if (raw === "PARTIAL") return "partial";
  return "unavailable";
}

/**
 * Merges the authoritative server-side `/marketing/analytics/overview` response
 * with the client-side snapshot (preserving reconciliation records & edge-case telemetry).
 */
export function mergeBackendOverviewWithSnapshot(
  raw: any,
  fallbackSnapshot: MarketingAnalyticsSnapshot
): MarketingAnalyticsSnapshot {
  const s = raw?.summary;
  if (!s || typeof s !== "object") {
    return fallbackSnapshot;
  }

  const avail = raw?.availability || {};
  const metricAvail = avail?.metricAvailability || {};

  const spendVal =
    typeof s.spend === "number" ? s.spend : fallbackSnapshot.overview.spend.value;
  const impressionsVal =
    typeof s.impressions === "number"
      ? s.impressions
      : fallbackSnapshot.overview.impressions.value;
  const clicksVal =
    typeof s.clicks === "number" ? s.clicks : fallbackSnapshot.overview.clicks.value;
  const leadsVal =
    typeof s.leads === "number" ? s.leads : fallbackSnapshot.overview.leads.value;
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

  const backendFreshness = raw?.dataFreshness;
  const updatedFreshness = fallbackSnapshot.freshness.map((src) => {
    if (!backendFreshness) return src;
    if (src.id === "campaigns" && backendFreshness.spendLastUpdatedAt) {
      return { ...src, lastSyncedAt: backendFreshness.spendLastUpdatedAt };
    }
    if (src.id === "leads" && backendFreshness.crmLastUpdatedAt) {
      return { ...src, lastSyncedAt: backendFreshness.crmLastUpdatedAt };
    }
    if (src.id === "finance" && backendFreshness.financeLastUpdatedAt) {
      return {
        ...src,
        status: "live" as const,
        lastSyncedAt: backendFreshness.financeLastUpdatedAt,
      };
    }
    if (src.id === "meta-ads" && backendFreshness.adPlatformLastSyncedAt) {
      return { ...src, lastSyncedAt: backendFreshness.adPlatformLastSyncedAt };
    }
    return src;
  });

  const backendNotes: string[] = Array.isArray(avail.notes)
    ? avail.notes.filter((n: unknown): n is string => typeof n === "string" && n.trim().length > 0)
    : [];
  const mergedLimitations = Array.from(
    new Set([...fallbackSnapshot.platformLimitations, ...backendNotes])
  );

  const mergedEdgeCases: AttributionEdgeCaseSummary = {
    ...fallbackSnapshot.edgeCases,
    missingUtmCount:
      typeof raw?.unattributed?.leads === "number"
        ? Math.max(fallbackSnapshot.edgeCases.missingUtmCount, raw.unattributed.leads)
        : fallbackSnapshot.edgeCases.missingUtmCount,
  };

  const invoicedPaidRevenue =
    typeof s.invoicedPaidRevenue === "number" ? s.invoicedPaidRevenue : 0;
  const wonDealRevenue =
    typeof s.wonDealRevenue === "number" ? s.wonDealRevenue : 0;

  return {
    ...fallbackSnapshot,
    overview: {
      spend: {
        value: spendVal,
        availability: spendAvail
          ? mapBackendAvailability(spendAvail)
          : fallbackSnapshot.overview.spend.availability,
      },
      impressions: {
        value: impressionsVal,
        availability:
          impressionsVal !== null ? "available" : mapBackendAvailability(impressionsAvail),
        reason:
          impressionsVal === null
            ? "Requires connected Ad Platform (e.g. Meta Ads with ads_read)."
            : undefined,
      },
      clicks: {
        value: clicksVal,
        availability:
          clicksVal !== null ? "available" : mapBackendAvailability(clicksAvail),
        reason:
          clicksVal === null
            ? "Requires connected Ad Platform (e.g. Meta Ads with ads_read)."
            : undefined,
      },
      leads: { value: leadsVal, availability: "available" },
      qualifiedLeads: { value: qualifiedVal, availability: "available" },
      conversions: {
        value: conversionsVal,
        availability: conversionsAvail ? mapBackendAvailability(conversionsAvail) : "available",
      },
      revenue: {
        value: revenueVal,
        availability: revenueAvail ? mapBackendAvailability(revenueAvail) : "available",
      },
      cpl: {
        value: typeof s.cpl === "number" ? s.cpl : fallbackSnapshot.overview.cpl.value,
        availability: s.cpl !== null && s.cpl !== undefined ? "available" : "unavailable",
        reason:
          s.cpl === null || s.cpl === undefined
            ? "Requires Spend and at least 1 attributed lead"
            : undefined,
      },
      cpa: {
        value: typeof s.cpa === "number" ? s.cpa : fallbackSnapshot.overview.cpa.value,
        availability: s.cpa !== null && s.cpa !== undefined ? "available" : "unavailable",
        reason:
          s.cpa === null || s.cpa === undefined
            ? "Requires Spend and at least 1 conversion"
            : undefined,
      },
      roas: {
        value: typeof s.roas === "number" ? s.roas : fallbackSnapshot.overview.roas.value,
        availability: s.roas !== null && s.roas !== undefined ? "available" : "unavailable",
        reason:
          s.roas === null || s.roas === undefined
            ? "Requires Revenue and Spend > 0"
            : undefined,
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
    freshness: updatedFreshness,
    edgeCases: mergedEdgeCases,
    platformLimitations: mergedLimitations,
    revenueBreakdown:
      typeof s.invoicedPaidRevenue === "number" || typeof s.wonDealRevenue === "number"
        ? { invoicedPaidRevenue, wonDealRevenue }
        : undefined,
    backendFreshnessStatus: backendFreshness?.status,
  };
}
