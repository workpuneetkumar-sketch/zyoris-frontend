import type {
  Campaign,
  MarketingConnection,
  MarketingContextData,
  MarketingSpendCurrencyTotal,
  MarketingSpendResponse,
} from "../api/marketingApi";
import type { SocialDraftStatus, SocialPostDraft } from "../schemas/marketingAiSchemas";

export type MarketingApiErrorKind =
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "INTEGRATION_NOT_CONNECTED"
  | "INTEGRATION_REAUTH_REQUIRED"
  | "VALIDATION_ERROR"
  | "UNAVAILABLE"
  | "UNKNOWN";

export interface NormalizedMarketingError {
  kind: MarketingApiErrorKind;
  code: string;
  statusCode?: number;
  message: string;
}

/**
 * Normalizes Marketing backend errors using the documented `{ success: false, error, message, details }` envelope.
 */
export function normalizeMarketingApiError(err: unknown): NormalizedMarketingError {
  const anyErr = err as {
    response?: {
      status?: number;
      data?: {
        error?: string;
        message?: string;
      };
    };
    message?: string;
  };

  const status = anyErr?.response?.status;
  const code = anyErr?.response?.data?.error || "";
  const serverMsg = anyErr?.response?.data?.message;

  if (code === "INTEGRATION_NOT_CONNECTED") {
    return {
      kind: "INTEGRATION_NOT_CONNECTED",
      code,
      statusCode: status,
      message: serverMsg || "Marketing integration is not connected.",
    };
  }

  if (code === "INTEGRATION_REAUTH_REQUIRED" || code === "INTEGRATION_AUTH_FAILED") {
    return {
      kind: "INTEGRATION_REAUTH_REQUIRED",
      code,
      statusCode: status,
      message: serverMsg || "Marketing integration requires reauthentication.",
    };
  }

  if (status === 401 || code === "UNAUTHORIZED" || code === "TOKEN_EXPIRED" || code === "INVALID_TOKEN") {
    return {
      kind: "UNAUTHORIZED",
      code: code || "UNAUTHORIZED",
      statusCode: status ?? 401,
      message: serverMsg || "Your session has expired. Please sign in again.",
    };
  }

  if (status === 403 || code === "FORBIDDEN") {
    return {
      kind: "FORBIDDEN",
      code: code || "FORBIDDEN",
      statusCode: status ?? 403,
      message: serverMsg || "You do not have permission to view this marketing data.",
    };
  }

  if (status === 400 || status === 422 || code === "VALIDATION_ERROR" || code === "BAD_REQUEST") {
    return {
      kind: "VALIDATION_ERROR",
      code: code || "VALIDATION_ERROR",
      statusCode: status,
      message: serverMsg || "Invalid marketing query parameters.",
    };
  }

  if (status === 404 || status === 501 || status === 502 || status === 503) {
    return {
      kind: "UNAVAILABLE",
      code: code || `HTTP_${status}`,
      statusCode: status,
      message: serverMsg || "This marketing endpoint is currently unavailable.",
    };
  }

  return {
    kind: "UNKNOWN",
    code: code || "UNKNOWN_ERROR",
    statusCode: status,
    message: serverMsg || anyErr?.message || "Unable to load marketing data.",
  };
}

/**
 * Formats a monetary amount for a specific ISO currency code without converting or summing across currencies.
 */
export function formatCurrencyAmount(amount: number, currency: string): string {
  const safeCurrency = (currency || "INR").toUpperCase();
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: safeCurrency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${safeCurrency} ${amount.toLocaleString()}`;
  }
}

/**
 * Formats per-currency spend totals returned by GET /marketing/spend (`summary.totals` or `summary.totalsByCurrency`).
 * Never adds spend across distinct currencies.
 */
export function formatPerCurrencySpendTotals(
  totals: MarketingSpendCurrencyTotal[] | undefined | null
): Array<{ currency: string; formatted: string; entries: number; amount: number }> {
  if (!Array.isArray(totals) || totals.length === 0) return [];
  return totals.map((t) => ({
    currency: (t.currency || "UNKNOWN").toUpperCase(),
    formatted: formatCurrencyAmount(t.amount ?? 0, t.currency || "INR"),
    entries: t.entries ?? 0,
    amount: t.amount ?? 0,
  }));
}

export function formatSpendResponseTotals(
  summary: MarketingSpendResponse["summary"] | undefined | null
): Array<{ currency: string; formatted: string; entries: number | null; amount: number }> {
  if (!summary) return [];
  if (Array.isArray(summary.totals) && summary.totals.length > 0) {
    return formatPerCurrencySpendTotals(summary.totals);
  }
  if (summary.totalsByCurrency && typeof summary.totalsByCurrency === "object") {
    return Object.entries(summary.totalsByCurrency).map(([currency, amount]) => ({
      currency: currency.toUpperCase(),
      formatted: formatCurrencyAmount(amount ?? 0, currency),
      entries: null,
      amount: amount ?? 0,
    }));
  }
  return [];
}

export interface CampaignOverviewSummary {
  total: number;
  active: number;
  draft: number;
  paused: number;
  completed: number;
  cancelled: number;
  byChannel: Array<{ channel: string; count: number }>;
}

/**
 * Computes campaign status and channel counts from verified GET /marketing/campaigns records.
 */
export function summarizeCampaignsForOverview(campaigns: Campaign[]): CampaignOverviewSummary {
  const byChannelMap = new Map<string, number>();
  let active = 0;
  let draft = 0;
  let paused = 0;
  let completed = 0;
  let cancelled = 0;

  for (const c of campaigns) {
    if (c.status === "ACTIVE") active += 1;
    else if (c.status === "DRAFT") draft += 1;
    else if (c.status === "PAUSED") paused += 1;
    else if (c.status === "COMPLETED") completed += 1;
    else if (c.status === "CANCELLED") cancelled += 1;

    const ch = c.channel || "Other";
    byChannelMap.set(ch, (byChannelMap.get(ch) ?? 0) + 1);
  }

  const byChannel = Array.from(byChannelMap.entries())
    .map(([channel, count]) => ({ channel, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: campaigns.length,
    active,
    draft,
    paused,
    completed,
    cancelled,
    byChannel,
  };
}

/**
 * Evaluates whether a list response with `{ meta: { state } }` represents an empty-but-valid result.
 */
export function isMarketingEmptyState(meta?: { state?: string } | null): boolean {
  return meta?.state === "EMPTY";
}

/**
 * Extracts actionable connection alerts (REAUTH_REQUIRED, EXPIRING_SOON, ERROR, NOT_CONNECTED)
 * from GET /marketing/context `connections`.
 */
export function getConnectionAttentionItems(
  connections: MarketingConnection[] | undefined | null
): MarketingConnection[] {
  if (!Array.isArray(connections)) return [];
  return connections.filter(
    (c) =>
      c.state === "REAUTH_REQUIRED" ||
      c.state === "EXPIRING_SOON" ||
      c.state === "ERROR" ||
      c.state === "DISCONNECTED" ||
      c.state === "NOT_CONNECTED"
  );
}

/**
 * Extracts normalized connections from GET /marketing/context (`connections`, `platforms`, or `integrations`).
 */
export function extractMarketingConnections(
  ctx: MarketingContextData | null | undefined
): MarketingConnection[] {
  if (!ctx) return [];
  if (Array.isArray(ctx.connections) && ctx.connections.length > 0) {
    return ctx.connections;
  }
  const fallback = ctx.platforms ?? ctx.integrations ?? [];
  return fallback.map((item) => ({
    provider: item.provider,
    integrationId: item.integrationId ?? null,
    name: item.adAccountName ?? item.provider,
    state: (item.state as MarketingConnection["state"]) || "NOT_CONNECTED",
    integrationStatus: null,
    enabled: item.state === "CONNECTED",
    canRead: item.state === "CONNECTED",
    canManage: Boolean(item.canManage),
    grantedScopes: [],
    missingScopes: [],
    tokenExpiresAt: null,
    daysRemaining: null,
    reauthReason: item.errorMessage ?? null,
    lastError: item.errorMessage ?? null,
    lastSyncedAt: null,
  }));
}

/**
 * Social Media contract readiness status verified against live backend Swagger.
 */
export const SOCIAL_MEDIA_CONTRACT_STATUS = {
  accounts: { method: "GET", path: "/marketing/social/accounts", status: "VERIFIED" as const },
  draftsList: { method: "GET", path: "/marketing/social/drafts", status: "VERIFIED" as const },
  draftCreate: { method: "POST", path: "/marketing/social/drafts", status: "VERIFIED" as const },
  draftDetail: { method: "GET", path: "/marketing/social/drafts/:id", status: "VERIFIED" as const },
  draftUpdate: { method: "PATCH", path: "/marketing/social/drafts/:id", status: "VERIFIED" as const },
  draftDelete: { method: "DELETE", path: "/marketing/social/drafts/:id", status: "VERIFIED" as const },
  calendar: { method: "GET", path: "/marketing/social/calendar", status: "VERIFIED" as const },
  schedule: { method: "POST", path: "/marketing/social/drafts/:id/schedule", status: "VERIFIED" as const },
  unschedule: { method: "POST", path: "/marketing/social/drafts/:id/unschedule", status: "VERIFIED" as const },
  publish: { method: "POST", path: "/marketing/social/drafts/:id/publish", status: "VERIFIED" as const },
} as const;

// ── Social Media Safety & Timezone Helpers ────────────────

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Formats a Date as ISO 8601 with explicit local UTC offset (e.g., 2026-12-10T10:00:00+05:30).
 */
export function formatIsoWithLocalOffset(date: Date): string {
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  const tzOffsetMin = -date.getTimezoneOffset();
  const sign = tzOffsetMin >= 0 ? "+" : "-";
  const absMin = Math.abs(tzOffsetMin);
  const offsetHours = pad(absMin / 60);
  const offsetMins = pad(absMin % 60);

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${offsetHours}:${offsetMins}`
  );
}

export function canEditSocialDraft(status: SocialDraftStatus): boolean {
  return status === "DRAFT";
}

export function canDeleteSocialDraft(draft: Pick<SocialPostDraft, "status" | "lastErrorCode">): boolean {
  if (
    draft.status === "SCHEDULED" ||
    draft.status === "PUBLISHING" ||
    draft.status === "PUBLISHED"
  ) {
    return false;
  }
  if (draft.status === "FAILED" && draft.lastErrorCode === "PUBLISH_RESULT_UNKNOWN") {
    return false;
  }
  return true;
}

export function canScheduleSocialDraft(status: SocialDraftStatus): boolean {
  return status === "DRAFT" || status === "FAILED";
}

export function canUnscheduleSocialDraft(status: SocialDraftStatus): boolean {
  return status === "SCHEDULED";
}

export function canPublishSocialDraft(status: SocialDraftStatus): boolean {
  return status === "DRAFT" || status === "SCHEDULED" || status === "FAILED";
}

export function createIdempotencyKey(prefix = "social"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
