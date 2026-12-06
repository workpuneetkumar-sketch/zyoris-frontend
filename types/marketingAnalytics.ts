// types/marketingAnalytics.ts

export type MetricAvailability = "available" | "partial" | "unavailable";

export type MarketingMetricKey =
  | "spend"
  | "impressions"
  | "clicks"
  | "leads"
  | "qualifiedLeads"
  | "conversions"
  | "revenue"
  | "cpl"
  | "cpa"
  | "roas";

export interface MetricGlossaryItem {
  key: MarketingMetricKey;
  label: string;
  shortLabel: string;
  formula: string;
  source: string;
  description: string;
}

/**
 * MVP Metric Glossary — single source of truth for definitions & formulas.
 * Unavailable metrics are always surfaced explicitly rather than invented.
 */
export const MARKETING_METRIC_GLOSSARY: MetricGlossaryItem[] = [
  {
    key: "spend",
    label: "Ad / Campaign Spend",
    shortLabel: "Spend",
    formula: "Sum of ad platform spend (Meta Ads) or recorded campaign spend",
    source: "Meta Ads Insights / Marketing Campaigns",
    description: "Actual recorded expenditure across active/completed campaigns.",
  },
  {
    key: "impressions",
    label: "Impressions",
    shortLabel: "Impressions",
    formula: "Sum of ad impressions reported by connected ad platforms",
    source: "Meta Ads Insights (requires ads_read)",
    description: "Total times ads were displayed. Unavailable if no ad platform is connected.",
  },
  {
    key: "clicks",
    label: "Clicks",
    shortLabel: "Clicks",
    formula: "Sum of ad clicks reported by connected ad platforms",
    source: "Meta Ads Insights (requires ads_read)",
    description: "Total clicks on tracked ads. Unavailable if no ad platform is connected.",
  },
  {
    key: "leads",
    label: "Leads",
    shortLabel: "Leads",
    formula: "Count of unique deduplicated CRM leads matched by campaign/source",
    source: "CRM Leads (/leads/get-leads)",
    description: "Deduplicated by email, phone, or externalId to avoid double counting.",
  },
  {
    key: "qualifiedLeads",
    label: "Qualified Leads",
    shortLabel: "Qualified",
    formula: "Attributed leads in QUALIFIED, PROPOSAL, NEGOTIATION, HOT, or CLOSED stage",
    source: "CRM Leads (/leads/get-leads)",
    description: "Subset of unique leads that passed qualification criteria.",
  },
  {
    key: "conversions",
    label: "Conversions",
    shortLabel: "Conversions",
    formula: "Attributed WON deals or CLOSED leads converted to customers",
    source: "CRM Deals (/api/deals/get-deals) & Leads",
    description: "Confirmed sales conversions linked to a valid CRM deal or closed lead.",
  },
  {
    key: "revenue",
    label: "Attributed Revenue",
    shortLabel: "Revenue",
    formula: "Sum of valid linked WON CRM deal amounts / paid Finance invoices",
    source: "CRM Deals & Finance (/analytics/revenue/drivers, Invoices)",
    description: "Counted only from valid linked CRM/Finance records; never invented.",
  },
  {
    key: "cpl",
    label: "Cost Per Lead (CPL)",
    shortLabel: "CPL",
    formula: "Spend ÷ Leads",
    source: "Calculated (requires Spend > 0 and Leads > 0)",
    description: "Average marketing cost to acquire one unique CRM lead.",
  },
  {
    key: "cpa",
    label: "Cost Per Acquisition (CPA)",
    shortLabel: "CPA",
    formula: "Spend ÷ Conversions",
    source: "Calculated (requires Spend > 0 and Conversions > 0)",
    description: "Average marketing cost per won conversion.",
  },
  {
    key: "roas",
    label: "Return on Ad Spend (ROAS)",
    shortLabel: "ROAS",
    formula: "Attributed Revenue ÷ Spend",
    source: "Calculated (requires Revenue and Spend > 0)",
    description: "Revenue generated per unit of marketing spend (e.g. 3.20x).",
  },
];

export type DateRangePreset = "7d" | "30d" | "90d" | "all" | "custom";

export interface MarketingAnalyticsFilters {
  datePreset: DateRangePreset;
  since?: string; // YYYY-MM-DD
  until?: string; // YYYY-MM-DD
  channel: string; // "ALL" or channel name
  campaignId: string; // "ALL" or campaign id
  platform?: string; // optional platform filter
}

export interface LeadAttribution {
  source: string;
  medium: string;
  campaign: string;
  platform: string;
  campaignId: string | null;
  isUnattributed: boolean;
}

export interface MetricSummaryValue {
  value: number | null;
  availability: MetricAvailability;
  reason?: string;
}

export interface MarketingOverviewMetrics {
  spend: MetricSummaryValue;
  impressions: MetricSummaryValue;
  clicks: MetricSummaryValue;
  leads: MetricSummaryValue;
  qualifiedLeads: MetricSummaryValue;
  conversions: MetricSummaryValue;
  revenue: MetricSummaryValue;
  cpl: MetricSummaryValue;
  cpa: MetricSummaryValue;
  roas: MetricSummaryValue;
}

export interface ChannelReportRow {
  channel: string;
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  leads: number;
  qualifiedLeads: number;
  conversions: number;
  revenue: number | null;
  cpl: number | null;
  cpa: number | null;
  roas: number | null;
  campaignCount: number;
}

export interface CampaignReportRow {
  campaignId: string;
  campaignName: string;
  channel: string;
  platform: string;
  status: string;
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  leads: number;
  qualifiedLeads: number;
  conversions: number;
  revenue: number | null;
  cpl: number | null;
  cpa: number | null;
  roas: number | null;
  isUnlinked: boolean;
}

export interface DataFreshnessSource {
  id: "campaigns" | "meta-ads" | "leads" | "deals" | "finance";
  label: string;
  status: "live" | "partial" | "unavailable";
  lastSyncedAt: string | null;
  recordCount: number;
  note?: string;
}

export interface AttributionEdgeCaseSummary {
  missingUtmCount: number;
  duplicateLeadsRemoved: number;
  offlineConversionsCount: number;
  delayedRevenueCount: number;
  unlinkedCampaignsCount: number;
}

export interface ReconciliationRecord {
  id: string;
  leadId: string;
  leadName: string;
  dealId?: string;
  dealName?: string;
  campaignId: string | null;
  campaignName: string;
  channel: string;
  source: string;
  medium: string;
  platform: string;
  leadStatus: string;
  dealStage?: string;
  revenue: number;
  currency: string;
  createdAt?: string;
  closeDate?: string | null;
  isUnattributed: boolean;
  isOfflineConversion: boolean;
  isDelayedRevenue: boolean;
}

export interface MarketingAnalyticsSnapshot {
  overview: MarketingOverviewMetrics;
  channels: ChannelReportRow[];
  campaigns: CampaignReportRow[];
  freshness: DataFreshnessSource[];
  edgeCases: AttributionEdgeCaseSummary;
  reconciliation: ReconciliationRecord[];
  currency: string;
  generatedAt: string;
  platformLimitations: string[];
  revenueBreakdown?: {
    invoicedPaidRevenue: number;
    wonDealRevenue: number;
  };
  backendFreshnessStatus?: "FRESH" | "STALE" | "NO_DATA";
}
