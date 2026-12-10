export interface MetaAdsSpendWidgetData {
  metaConnected: boolean;
  adAccountName: string | null;
  activeCampaigns: number;
  activeAdSets: number;
  draftCampaigns: number;
  metaSpend: number;
  currency: string;
  monthlySpendCap: number | null;
  monthlySpendUsed: number;
  dailySpendCap: number | null;
  guardrailStatus: "OK" | "NEAR_LIMIT" | "EXCEEDED" | "NOT_CONFIGURED";
  requiresApprovalAbove: number | null;
  lastSyncedAt: string | null;
}

export interface AiStudioSocialDraftPreview {
  id: string;
  title: string;
  platform: string;
  status: string;
  updatedAt?: string | null;
}

export interface AiStudioSocialWidgetData {
  aiCreditsUsed: number;
  aiCreditsLimit: number;
  aiCreditsRemaining: number;
  assistantBriefsCount: number;
  studioVariationsCount: number;
  socialDraftsCount: number;
  socialScheduledCount: number;
  socialPublishedCount: number;
  connectedSocialAccounts: number;
  recentDrafts: AiStudioSocialDraftPreview[];
}

export interface AttributionChannelMetric {
  channel: string;
  spend: number;
  revenue: number;
  leads: number;
  roi: number | null;
}

export interface MarketingAttributionWidgetData {
  attributedRevenue: number;
  totalMarketingSpend: number;
  blendedRoi: number | null;
  roas: number | null;
  attributedLeads: number;
  convertedDeals: number;
  currency: string;
  periodLabel: string;
  freshnessStatus: "LIVE" | "PARTIAL" | "STALE";
  topChannels: AttributionChannelMetric[];
}

export type WidgetFetchErrorKind =
  | "ENDPOINT_UNREACHABLE"
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "UNKNOWN";

export interface NormalizedWidgetError {
  kind: WidgetFetchErrorKind;
  endpoint: string;
  statusCode?: number;
  title: string;
  message: string;
}

function unwrap(raw: unknown): Record<string, any> {
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, any>;
    if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
      return obj.data;
    }
    return obj;
  }
  return {};
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizeMetaAdsSpendWidget(raw: unknown): MetaAdsSpendWidgetData {
  const d = unwrap(raw);
  const rawStatus = String(d.guardrailStatus ?? "NOT_CONFIGURED").toUpperCase();
  const guardrailStatus =
    rawStatus === "OK" ||
    rawStatus === "NEAR_LIMIT" ||
    rawStatus === "EXCEEDED" ||
    rawStatus === "NOT_CONFIGURED"
      ? rawStatus
      : "NOT_CONFIGURED";

  return {
    metaConnected: Boolean(d.metaConnected),
    adAccountName: typeof d.adAccountName === "string" ? d.adAccountName : null,
    activeCampaigns: num(d.activeCampaigns),
    activeAdSets: num(d.activeAdSets),
    draftCampaigns: num(d.draftCampaigns),
    metaSpend: num(d.metaSpend),
    currency: typeof d.currency === "string" && d.currency ? d.currency : "USD",
    monthlySpendCap: nullableNum(d.monthlySpendCap),
    monthlySpendUsed: num(d.monthlySpendUsed),
    dailySpendCap: nullableNum(d.dailySpendCap),
    guardrailStatus,
    requiresApprovalAbove: nullableNum(d.requiresApprovalAbove),
    lastSyncedAt: typeof d.lastSyncedAt === "string" ? d.lastSyncedAt : null,
  };
}

export function normalizeAiStudioSocialWidget(raw: unknown): AiStudioSocialWidgetData {
  const d = unwrap(raw);
  const drafts = Array.isArray(d.recentDrafts)
    ? d.recentDrafts.slice(0, 4).map((item: any, idx: number) => ({
        id: String(item?.id ?? `draft-${idx}`),
        title: String(item?.title ?? "Untitled Draft"),
        platform: String(item?.platform ?? "Social"),
        status: String(item?.status ?? "DRAFT"),
        updatedAt: typeof item?.updatedAt === "string" ? item.updatedAt : null,
      }))
    : [];

  return {
    aiCreditsUsed: num(d.aiCreditsUsed),
    aiCreditsLimit: num(d.aiCreditsLimit),
    aiCreditsRemaining: num(d.aiCreditsRemaining),
    assistantBriefsCount: num(d.assistantBriefsCount),
    studioVariationsCount: num(d.studioVariationsCount),
    socialDraftsCount: num(d.socialDraftsCount),
    socialScheduledCount: num(d.socialScheduledCount),
    socialPublishedCount: num(d.socialPublishedCount),
    connectedSocialAccounts: num(d.connectedSocialAccounts),
    recentDrafts: drafts,
  };
}

export function normalizeMarketingAttributionWidget(
  raw: unknown
): MarketingAttributionWidgetData {
  const d = unwrap(raw);
  const rawFreshness = String(d.freshnessStatus ?? "LIVE").toUpperCase();
  const freshnessStatus =
    rawFreshness === "LIVE" || rawFreshness === "PARTIAL" || rawFreshness === "STALE"
      ? rawFreshness
      : "LIVE";

  const topChannels = Array.isArray(d.topChannels)
    ? d.topChannels.slice(0, 4).map((ch: any) => ({
        channel: String(ch?.channel ?? ch?.name ?? "Other"),
        spend: num(ch?.spend),
        revenue: num(ch?.revenue),
        leads: num(ch?.leads),
        roi: nullableNum(ch?.roi),
      }))
    : [];

  return {
    attributedRevenue: num(d.attributedRevenue),
    totalMarketingSpend: num(d.totalMarketingSpend),
    blendedRoi: nullableNum(d.blendedRoi),
    roas: nullableNum(d.roas),
    attributedLeads: num(d.attributedLeads),
    convertedDeals: num(d.convertedDeals),
    currency: typeof d.currency === "string" && d.currency ? d.currency : "USD",
    periodLabel:
      typeof d.periodLabel === "string" && d.periodLabel
        ? d.periodLabel
        : "Last 30 days",
    freshnessStatus,
    topChannels,
  };
}

export function normalizeWidgetFetchError(
  err: unknown,
  endpoint: string
): NormalizedWidgetError {
  const anyErr = err as {
    response?: { status?: number; data?: { message?: string; error?: string } };
    code?: string;
    message?: string;
  };
  const status = anyErr?.response?.status;
  const serverMsg = anyErr?.response?.data?.message || anyErr?.response?.data?.error;

  if (status === 403) {
    return {
      kind: "FORBIDDEN",
      endpoint,
      statusCode: 403,
      title: "Access restricted",
      message: serverMsg || "You do not have permission to view this widget.",
    };
  }

  if (status === 401) {
    return {
      kind: "UNAUTHORIZED",
      endpoint,
      statusCode: 401,
      title: "Session expired",
      message: "Please sign in again to load widget data.",
    };
  }

  if (
    status === 404 ||
    status === 501 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    anyErr?.code === "ERR_NETWORK" ||
    anyErr?.code === "ECONNABORTED" ||
    !status
  ) {
    return {
      kind: "ENDPOINT_UNREACHABLE",
      endpoint,
      statusCode: status,
      title: "Backend endpoint not reachable",
      message: `Waiting on backend endpoint ${endpoint}${status ? ` (HTTP ${status})` : ""}.`,
    };
  }

  return {
    kind: "UNKNOWN",
    endpoint,
    statusCode: status,
    title: "Failed to load widget",
    message: serverMsg || anyErr?.message || "Unable to load marketing widget data.",
  };
}
