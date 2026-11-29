import type {
  MetaBudgetMode,
  MetaBuyingType,
  MetaCampaign,
  MetaInsightsDatePreset,
  MetaOdaxObjective,
  MetaSpecialAdCategory,
  NormalizedMetaAdsError,
} from "../../types/metaAds";

const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "JPY",
  "KMF",
  "KRW",
  "MGA",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

const THREE_DECIMAL_CURRENCIES = new Set([
  "BHD",
  "IQD",
  "JOD",
  "KWD",
  "LYD",
  "OMR",
  "TND",
]);

export function getCurrencyMinorUnitFactor(currency?: string | null): number {
  const code = String(currency || "USD").trim().toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 1;
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 1000;
  return 100;
}

export function formatMetaDate(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const OBJECTIVE_LABELS: Record<string, string> = {
  OUTCOME_AWARENESS: "Awareness",
  OUTCOME_TRAFFIC: "Traffic",
  OUTCOME_ENGAGEMENT: "Engagement",
  OUTCOME_LEADS: "Leads",
  OUTCOME_APP_PROMOTION: "App Promotion",
  OUTCOME_SALES: "Sales",
  LINK_CLICKS: "Link Clicks",
  CONVERSIONS: "Conversions",
  LEAD_GENERATION: "Lead Generation",
  BRAND_AWARENESS: "Brand Awareness",
  REACH: "Reach",
  MESSAGES: "Messages",
  POST_ENGAGEMENT: "Post Engagement",
  VIDEO_VIEWS: "Video Views",
};

export const META_DATE_PRESET_OPTIONS: Array<{
  value: MetaInsightsDatePreset;
  label: string;
}> = [
    { value: "today", label: "Today" },
    { value: "yesterday", label: "Yesterday" },
    { value: "last_3d", label: "Last 3 Days" },
    { value: "last_7d", label: "Last 7 Days" },
    { value: "last_14d", label: "Last 14 Days" },
    { value: "last_30d", label: "Last 30 Days" },
    { value: "last_90d", label: "Last 90 Days" },
    { value: "this_month", label: "This Month" },
    { value: "last_month", label: "Last Month" },
    { value: "maximum", label: "Maximum (37m)" },
  ];

export const META_STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Delivery Statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "PAUSED", label: "Paused" },
  { value: "CAMPAIGN_PAUSED", label: "Campaign Paused" },
  { value: "IN_PROCESS", label: "In Process" },
  { value: "PENDING_REVIEW", label: "Pending Review" },
  { value: "PENDING_BILLING_INFO", label: "Pending Billing Info" },
  { value: "DISAPPROVED", label: "Disapproved" },
  { value: "WITH_ISSUES", label: "With Issues" },
  { value: "ARCHIVED", label: "Archived" },
];

/**
 * Format integer counts while strictly preserving null/undefined ("—") vs zero ("0").
 */
export function formatMetaMetricNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toLocaleString();
}

/**
 * Format currency values while strictly preserving null/undefined ("—") vs zero ("$0.00").
 */
export function formatMetaCurrency(
  amount: number | null | undefined,
  currency?: string | null
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "—";
  }
  const code = (currency || "USD").trim().toUpperCase();
  const fractionDigits = ZERO_DECIMAL_CURRENCIES.has(code) ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(fractionDigits)}`;
  }
}

/**
 * Format percentages while strictly preserving null/undefined ("—") vs zero ("0.00%").
 */
export function formatMetaPercentage(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(2)}%`;
}

export function formatMetaObjective(objective?: string | null): string {
  if (!objective) return "—";
  const key = objective.trim().toUpperCase();
  return OBJECTIVE_LABELS[key] || objective.replace(/_/g, " ");
}

export function formatMetaBudgetLabel(campaign: Pick<MetaCampaign, "dailyBudget" | "lifetimeBudget" | "currency">): {
  amount: string;
  cadence: string | null;
} {
  if (campaign.dailyBudget !== null && campaign.dailyBudget !== undefined) {
    return {
      amount: formatMetaCurrency(campaign.dailyBudget, campaign.currency),
      cadence: "Daily",
    };
  }
  if (campaign.lifetimeBudget !== null && campaign.lifetimeBudget !== undefined) {
    return {
      amount: formatMetaCurrency(campaign.lifetimeBudget, campaign.currency),
      cadence: "Lifetime",
    };
  }
  return { amount: "—", cadence: null };
}

export function getMetaStatusPresentation(rawStatus?: string | null): {
  label: string;
  badgeClass: string;
} {
  const status = (rawStatus || "UNKNOWN").toUpperCase();
  switch (status) {
    case "ACTIVE":
      return {
        label: "Active",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "PAUSED":
    case "CAMPAIGN_PAUSED":
    case "ADSET_PAUSED":
      return {
        label:
          status === "CAMPAIGN_PAUSED"
            ? "Campaign Paused"
            : status === "ADSET_PAUSED"
              ? "Ad Set Paused"
              : "Paused",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      };
    case "IN_PROCESS":
    case "PENDING_REVIEW":
    case "PREAPPROVED":
      return {
        label: status.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()),
        badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      };
    case "PENDING_BILLING_INFO":
      return {
        label: "Pending Billing",
        badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
      };
    case "DISAPPROVED":
    case "WITH_ISSUES":
      return {
        label: status === "DISAPPROVED" ? "Rejected" : "With Issues",
        badgeClass: "bg-red-50 text-red-700 border-red-200",
      };
    case "ARCHIVED":
    case "DELETED":
      return {
        label: status === "ARCHIVED" ? "Archived" : "Deleted",
        badgeClass: "bg-gray-100 text-gray-600 border-gray-200",
      };
    default:
      return {
        label: status.replace(/_/g, " "),
        badgeClass: "bg-gray-100 text-gray-700 border-gray-200",
      };
  }
}

export function validateCustomDateRange(since: string, until: string): string | null {
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!since || !until) {
    return "Please select both start and end dates.";
  }
  if (!isoRe.test(since) || !isoRe.test(until)) {
    return "Dates must use YYYY-MM-DD format.";
  }
  const s = new Date(`${since}T00:00:00Z`);
  const u = new Date(`${until}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(u.getTime())) {
    return "One or both selected dates are invalid.";
  }
  if (s.getTime() > u.getTime()) {
    return "Start date must be on or before end date.";
  }
  const maxLookback = new Date();
  maxLookback.setUTCMonth(maxLookback.getUTCMonth() - 37);
  if (s.getTime() < maxLookback.getTime()) {
    return "Meta Insights history cannot exceed 37 months.";
  }
  return null;
}

export function normalizeMetaAdsError(err: any): NormalizedMetaAdsError {
  const statusCode =
    typeof err?.response?.status === "number" ? err.response.status : null;
  const data = err?.response?.data;
  const details =
    data?.details && typeof data.details === "object" ? data.details : {};

  const code =
    (typeof details.code === "string" && details.code) ||
    (typeof data?.code === "string" && data.code) ||
    null;

  const rawIssues = Array.isArray(data?.issues)
    ? data.issues
    : Array.isArray(details?.issues)
      ? details.issues
      : [];
  const issuesList = rawIssues
    .map((i: any) => {
      const msg = typeof i?.message === "string" ? i.message.trim() : "";
      if (!msg) return "";
      const fieldPath = Array.isArray(i?.path)
        ? i.path.join(".")
        : typeof i?.path === "string"
          ? i.path
          : "";
      return fieldPath ? `${fieldPath}: ${msg}` : msg;
    })
    .filter(Boolean);

  const baseMessage =
    (typeof data?.message === "string" && data.message) ||
    (typeof err?.message === "string" && err.message) ||
    "Unable to complete Meta Ads request.";
  const message =
    issuesList.length > 0 && statusCode === 400
      ? `${baseMessage}: ${issuesList[0]}`
      : baseMessage;

  const missingPermissions = Array.isArray(details.missingPermissions)
    ? details.missingPermissions.map(String)
    : statusCode === 403 && /ads_management/i.test(message)
      ? ["ads_management"]
      : statusCode === 403 && /ads_read/i.test(message)
        ? ["ads_read"]
        : [];

  const upgradeRequired =
    details.upgradeRequired === true ||
    (statusCode === 403 && missingPermissions.includes("ads_management"));

  const billingIssue =
    code === "BILLING_ISSUE" ||
    details.code === "BILLING_ISSUE";

  const accountRestricted =
    code === "AD_ACCOUNT_RESTRICTED" ||
    details.code === "AD_ACCOUNT_RESTRICTED";

  const isConflict = statusCode === 409;

  const reconnectRequired = upgradeRequired
    ? false
    : details.reconnectRequired === true ||
    statusCode === 401 ||
    (!billingIssue &&
      !accountRestricted &&
      /reauthorize|expired|revoked/i.test(message));

  const adAccountNotSelected =
    details.code === "AD_ACCOUNT_NOT_SELECTED" ||
    code === "AD_ACCOUNT_NOT_SELECTED" ||
    /no meta ad account is selected/i.test(message);

  const retryable =
    details.retryable === true || statusCode === 429 || statusCode === 503 || statusCode === 504;

  return {
    statusCode,
    code,
    message,
    reconnectRequired,
    upgradeRequired,
    adAccountNotSelected,
    billingIssue,
    accountRestricted,
    isConflict,
    missingPermissions,
    retryable,
  };
}

export const META_ODAX_OBJECTIVE_OPTIONS: Array<{
  value: MetaOdaxObjective;
  label: string;
  description: string;
}> = [
    { value: "OUTCOME_AWARENESS", label: "Awareness", description: "Reach & brand awareness" },
    { value: "OUTCOME_TRAFFIC", label: "Traffic", description: "Link clicks & landing page visits" },
    { value: "OUTCOME_ENGAGEMENT", label: "Engagement", description: "Messages, video views & post engagement" },
    { value: "OUTCOME_LEADS", label: "Leads", description: "Instant forms, calls & lead conversions" },
    { value: "OUTCOME_APP_PROMOTION", label: "App Promotion", description: "App installs & in-app events" },
    { value: "OUTCOME_SALES", label: "Sales", description: "Purchases, catalog sales & conversions" },
  ];

export const META_SPECIAL_AD_CATEGORY_OPTIONS: Array<{
  value: MetaSpecialAdCategory;
  label: string;
}> = [
    { value: "NONE", label: "None (Standard Campaign)" },
    { value: "HOUSING", label: "Housing" },
    { value: "EMPLOYMENT", label: "Employment" },
    { value: "CREDIT", label: "Credit" },
    { value: "ISSUES_ELECTIONS_POLITICS", label: "Social Issues, Elections, or Politics" },
    { value: "FINANCIAL_PRODUCTS_SERVICES", label: "Financial Products & Services" },
    { value: "ONLINE_GAMBLING_AND_GAMING", label: "Online Gambling & Gaming" },
  ];

export const META_BUDGET_MODE_OPTIONS: Array<{
  value: MetaBudgetMode;
  label: string;
  description: string;
}> = [
    {
      value: "ADSET_LEVEL",
      label: "Ad-Set Level Budgets",
      description: "Budgets will be configured later on individual Ad Sets.",
    },
    {
      value: "CAMPAIGN_DAILY",
      label: "Campaign Daily Budget (CBO)",
      description: "Meta distributes daily budget across ad sets automatically.",
    },
    {
      value: "CAMPAIGN_LIFETIME",
      label: "Campaign Lifetime Budget (CBO)",
      description: "Meta distributes total campaign budget over its schedule.",
    },
  ];

export function validateBudgetPrecision(
  amount: number,
  currency?: string | null
): string | null {
  if (!Number.isFinite(amount) || amount <= 0) {
    return "Budget must be a positive number greater than zero.";
  }
  if (amount > 10_000_000_000) {
    return "Budget exceeds maximum supported limit.";
  }
  const factor = getCurrencyMinorUnitFactor(currency);
  const scaled = amount * factor;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
    const decimals = factor === 1 ? 0 : factor === 1000 ? 3 : 2;
    return `Currency ${(currency || "USD").toUpperCase()} supports at most ${decimals} decimal place(s).`;
  }
  return null;
}

export interface MetaCampaignFormInputState {
  name: string;
  objective: MetaOdaxObjective;
  buyingType: MetaBuyingType;
  specialAdCategories: MetaSpecialAdCategory[];
  budgetMode: MetaBudgetMode;
  dailyBudgetText: string;
  lifetimeBudgetText: string;
  isAdsetBudgetSharingEnabled: boolean;
  startTime: string;
  stopTime: string;
  notes?: string;
}

export function validateMetaCampaignForm(
  form: MetaCampaignFormInputState,
  currency?: string | null
): string | null {
  const trimmedName = form.name.trim();
  if (!trimmedName) return "Campaign or draft name is required.";
  if (trimmedName.length > 200) return "Name cannot exceed 200 characters.";

  const cats = form.specialAdCategories;
  if (cats.length > 1 && cats.includes("NONE")) {
    return "Cannot combine 'NONE' with another Special Ad Category.";
  }

  if (form.budgetMode === "CAMPAIGN_DAILY") {
    const val = Number(form.dailyBudgetText);
    if (!form.dailyBudgetText.trim() || !Number.isFinite(val)) {
      return "Daily budget is required for Campaign Daily Budget mode.";
    }
    const err = validateBudgetPrecision(val, currency);
    if (err) return err;
  } else if (form.budgetMode === "CAMPAIGN_LIFETIME") {
    const val = Number(form.lifetimeBudgetText);
    if (!form.lifetimeBudgetText.trim() || !Number.isFinite(val)) {
      return "Lifetime budget is required for Campaign Lifetime Budget mode.";
    }
    const err = validateBudgetPrecision(val, currency);
    if (err) return err;
  }

  if (form.startTime.trim() && Number.isNaN(Date.parse(form.startTime.trim()))) {
    return "Start time must be a valid date/time.";
  }
  if (form.stopTime.trim() && Number.isNaN(Date.parse(form.stopTime.trim()))) {
    return "Stop time must be a valid date/time.";
  }
  if (
    form.startTime.trim() &&
    form.stopTime.trim() &&
    Date.parse(form.stopTime.trim()) <= Date.parse(form.startTime.trim())
  ) {
    return "Stop time must be strictly later than Start time.";
  }

  if (form.notes && form.notes.trim().length > 1000) {
    return "Notes cannot exceed 1000 characters.";
  }

  return null;
}

export function createMetaAdsIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

