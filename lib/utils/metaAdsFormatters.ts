import type {
  MetaAdSetBidStrategy,
  MetaAdSetBillingEvent,
  MetaAdSetDestinationType,
  MetaAdSetOptimizationGoal,
  MetaBudgetMode,
  MetaBuyingType,
  MetaCampaign,
  MetaFacebookPosition,
  MetaInsightsDatePreset,
  MetaInstagramPosition,
  MetaLocationType,
  MetaOdaxObjective,
  MetaPromotedCustomEventType,
  MetaPublisherPlatform,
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

  const verificationUncertain =
    code === "AD_SET_VERIFICATION_UNCERTAIN" ||
    details.code === "AD_SET_VERIFICATION_UNCERTAIN" ||
    details.verificationUncertain === true;
  const uncertainAdSetId =
    typeof details.adSetId === "string" && details.adSetId.trim()
      ? details.adSetId.trim()
      : null;

  const reconnectRequired = upgradeRequired
    ? false
    : details.reconnectRequired === true ||
    statusCode === 401 ||
    (!billingIssue &&
      !accountRestricted &&
      !verificationUncertain &&
      /reauthorize|expired|revoked/i.test(message));

  const adAccountNotSelected =
    details.code === "AD_ACCOUNT_NOT_SELECTED" ||
    code === "AD_ACCOUNT_NOT_SELECTED" ||
    /no meta ad account is selected/i.test(message);

  const retryable = verificationUncertain
    ? false
    : details.retryable === true || statusCode === 429 || statusCode === 503 || statusCode === 504;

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
    verificationUncertain,
    uncertainAdSetId,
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

// =============================================================================
// Stage G — Meta Ads Ad Set Constants, Validation & Formatting Helpers
// =============================================================================

export const META_ADSET_BILLING_EVENT_OPTIONS: Array<{
  value: MetaAdSetBillingEvent;
  label: string;
}> = [
  { value: "IMPRESSIONS", label: "Impressions (CPM)" },
  { value: "LINK_CLICKS", label: "Link Clicks (CPC)" },
  { value: "APP_INSTALLS", label: "App Installs" },
  { value: "THRUPLAY", label: "ThruPlay (15s Video Views)" },
  { value: "PAGE_LIKES", label: "Page Likes" },
  { value: "POST_ENGAGEMENT", label: "Post Engagement" },
  { value: "NONE", label: "None" },
];

export const META_ADSET_OPTIMIZATION_GOAL_OPTIONS: Array<{
  value: MetaAdSetOptimizationGoal;
  label: string;
  description: string;
}> = [
  { value: "LINK_CLICKS", label: "Link Clicks", description: "Optimize delivery for outbound clicks" },
  { value: "LANDING_PAGE_VIEWS", label: "Landing Page Views", description: "Optimize for destination page loads" },
  { value: "IMPRESSIONS", label: "Impressions", description: "Maximize total ad impressions" },
  { value: "REACH", label: "Reach", description: "Maximize unique users reached" },
  { value: "OFFSITE_CONVERSIONS", label: "Offsite Conversions", description: "Requires Meta Pixel ID & Custom Event" },
  { value: "LEAD_GENERATION", label: "Lead Generation", description: "Requires Facebook Page ID" },
  { value: "QUALITY_LEAD", label: "Quality Leads", description: "Optimize for higher-intent form leads" },
  { value: "APP_INSTALLS", label: "App Installs", description: "Requires App ID & HTTPS Store URL" },
  { value: "THRUPLAY", label: "ThruPlay", description: "Optimize for completed/15s video plays" },
  { value: "POST_ENGAGEMENT", label: "Post Engagement", description: "Likes, comments & shares" },
  { value: "CONVERSATIONS", label: "Conversations", description: "Start messaging conversations" },
  { value: "MESSAGING_PURCHASE_CONVERSION", label: "Messaging Purchases", description: "Purchases via messaging" },
  { value: "VALUE", label: "Conversion Value", description: "Maximize purchase ROAS/value" },
  { value: "AD_RECALL_LIFT", label: "Ad Recall Lift", description: "Brand awareness recall lift" },
  { value: "EVENT_RESPONSES", label: "Event Responses", description: "Facebook event RSVPs" },
  { value: "PAGE_LIKES", label: "Page Likes", description: "Grow Facebook Page followers" },
  { value: "PROFILE_VISIT", label: "Profile Visits", description: "Visits to profile" },
  { value: "VISIT_INSTAGRAM_PROFILE", label: "Instagram Profile Visits", description: "Visits to IG profile" },
  { value: "SUBSCRIBERS", label: "Subscribers", description: "Optimize for subscribers" },
  { value: "NONE", label: "None", description: "No specific optimization goal" },
];

export const META_ADSET_BID_STRATEGY_OPTIONS: Array<{
  value: MetaAdSetBidStrategy;
  label: string;
  requiresBidAmount: boolean;
}> = [
  { value: "LOWEST_COST_WITHOUT_CAP", label: "Highest Volume (Lowest Cost, Uncapped)", requiresBidAmount: false },
  { value: "LOWEST_COST_WITH_BID_CAP", label: "Bid Cap (Max Bid per Event)", requiresBidAmount: true },
  { value: "COST_CAP", label: "Cost Per Result Goal (Cost Cap)", requiresBidAmount: true },
  { value: "LOWEST_COST_WITH_MIN_ROAS", label: "Minimum ROAS Goal", requiresBidAmount: false },
];

export const META_ADSET_DESTINATION_TYPE_OPTIONS: Array<{
  value: MetaAdSetDestinationType;
  label: string;
}> = [
  { value: "WEBSITE", label: "Website" },
  { value: "APP", label: "Mobile App" },
  { value: "MESSENGER", label: "Messenger" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM_DIRECT", label: "Instagram Direct" },
  { value: "PHONE_CALL", label: "Phone Call" },
  { value: "SHOP", label: "Meta Shop" },
  { value: "ON_AD", label: "Instant Form / On-Ad" },
  { value: "ON_POST", label: "On Post" },
  { value: "ON_EVENT", label: "On Event" },
  { value: "ON_PAGE", label: "Facebook Page" },
  { value: "ON_VIDEO", label: "Video" },
  { value: "APPLINKS_AUTOMATIC", label: "App Links (Automatic)" },
];

export const META_PUBLISHER_PLATFORM_OPTIONS: Array<{
  value: MetaPublisherPlatform;
  label: string;
}> = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "audience_network", label: "Audience Network" },
  { value: "messenger", label: "Messenger" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "threads", label: "Threads" },
];

export const META_FACEBOOK_POSITION_OPTIONS: Array<{
  value: MetaFacebookPosition;
  label: string;
}> = [
  { value: "feed", label: "Facebook Feed" },
  { value: "story", label: "Facebook Stories" },
  { value: "marketplace", label: "Marketplace" },
  { value: "video_feeds", label: "Video Feeds" },
  { value: "facebook_reels", label: "Facebook Reels" },
  { value: "facebook_reels_overlay", label: "Facebook Reels Overlay" },
  { value: "search", label: "Search Results" },
  { value: "right_hand_column", label: "Desktop Right Column" },
  { value: "instream_video", label: "In-Stream Video" },
  { value: "profile_feed", label: "Profile Feed" },
  { value: "notification", label: "Notifications" },
  { value: "biz_disco_feed", label: "Business Explore Feed" },
];

export const META_INSTAGRAM_POSITION_OPTIONS: Array<{
  value: MetaInstagramPosition;
  label: string;
}> = [
  { value: "stream", label: "Instagram Feed" },
  { value: "story", label: "Instagram Stories" },
  { value: "reels", label: "Instagram Reels" },
  { value: "explore", label: "Instagram Explore" },
  { value: "explore_home", label: "Explore Home" },
  { value: "profile_feed", label: "Profile Feed" },
];

export const META_LOCATION_TYPE_OPTIONS: Array<{
  value: MetaLocationType;
  label: string;
}> = [
  { value: "home", label: "People living in location" },
  { value: "recent", label: "People recently in location" },
  { value: "travel_in", label: "People traveling in location" },
];

export const META_PROMOTED_CUSTOM_EVENT_OPTIONS: MetaPromotedCustomEventType[] = [
  "PURCHASE",
  "LEAD",
  "COMPLETE_REGISTRATION",
  "ADD_TO_CART",
  "INITIATE_CHECKOUT",
  "VIEW_CONTENT",
  "SEARCH",
  "ADD_PAYMENT_INFO",
  "SUBSCRIBE",
  "START_TRIAL",
  "CONTACT",
  "OTHER",
];

export const META_COMMON_COUNTRY_OPTIONS: Array<{ code: string; name: string }> = [
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "GB", name: "United Kingdom" },
  { code: "IN", name: "India" },
  { code: "AU", name: "Australia" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "SA", name: "Saudi Arabia" },
  { code: "SG", name: "Singapore" },
  { code: "KW", name: "Kuwait" },
  { code: "JP", name: "Japan" },
  { code: "BR", name: "Brazil" },
  { code: "MX", name: "Mexico" },
];

export const RESTRICTED_SPECIAL_AD_CATEGORIES = new Set([
  "HOUSING",
  "EMPLOYMENT",
  "CREDIT",
  "FINANCIAL_PRODUCTS_SERVICES",
]);

export interface MetaAdSetFormInputState {
  name: string;
  budgetType: "daily" | "lifetime";
  dailyBudgetText: string;
  lifetimeBudgetText: string;
  billingEvent: MetaAdSetBillingEvent;
  optimizationGoal: MetaAdSetOptimizationGoal;
  bidStrategy: MetaAdSetBidStrategy;
  bidAmountText: string;
  destinationType: MetaAdSetDestinationType | "";
  countries: string[];
  excludedCountries: string[];
  regionKeysText: string;
  cityKeysText: string;
  zipKeysText: string;
  locationTypes: MetaLocationType[];
  ageMin: number;
  ageMax: number;
  genders: Array<1 | 2>;
  publisherPlatforms: MetaPublisherPlatform[];
  facebookPositions: MetaFacebookPosition[];
  instagramPositions: MetaInstagramPosition[];
  advantageAudience: boolean;
  startTime: string;
  endTime: string;
  pixelId: string;
  customEventType: MetaPromotedCustomEventType | "";
  pageId: string;
  applicationId: string;
  objectStoreUrl: string;
  productCatalogId: string;
  productSetId: string;
}

export function validateMetaAdSetForm(
  form: MetaAdSetFormInputState,
  opts: {
    mode: "create" | "edit";
    currency?: string | null;
    usesCampaignBudget?: boolean;
    specialAdCategories?: string[];
  }
): string | null {
  const trimmedName = form.name.trim();
  if (!trimmedName) return "Ad Set name is required.";
  if (trimmedName.length > 200) return "Ad Set name cannot exceed 200 characters.";

  const usesCbo = Boolean(opts.usesCampaignBudget);
  const hasDaily = form.budgetType === "daily" && form.dailyBudgetText.trim().length > 0;
  const hasLifetime =
    form.budgetType === "lifetime" && form.lifetimeBudgetText.trim().length > 0;

  if (!usesCbo) {
    if (opts.mode === "create" && !hasDaily && !hasLifetime) {
      return form.budgetType === "daily"
        ? "Daily budget is required when the parent campaign does not use Campaign-Level Budget."
        : "Lifetime budget is required when the parent campaign does not use Campaign-Level Budget.";
    }
    if (hasDaily) {
      const val = Number(form.dailyBudgetText);
      const err = validateBudgetPrecision(val, opts.currency);
      if (err) return err;
    }
    if (hasLifetime) {
      const val = Number(form.lifetimeBudgetText);
      const err = validateBudgetPrecision(val, opts.currency);
      if (err) return err;
      if (!form.endTime.trim()) {
        return "End date and time are required when configuring a lifetime budget on an Ad Set.";
      }
    }
  }

  // Schedule
  if (form.startTime.trim() && Number.isNaN(Date.parse(form.startTime.trim()))) {
    return "Start time must be a valid date/time.";
  }
  if (form.endTime.trim() && Number.isNaN(Date.parse(form.endTime.trim()))) {
    return "End time must be a valid date/time.";
  }
  if (
    form.startTime.trim() &&
    form.endTime.trim() &&
    Date.parse(form.endTime.trim()) <= Date.parse(form.startTime.trim())
  ) {
    return "End time must be strictly later than Start time.";
  }

  // Bidding
  const hasBidAmount = form.bidAmountText.trim().length > 0;
  if (
    (form.bidStrategy === "LOWEST_COST_WITH_BID_CAP" || form.bidStrategy === "COST_CAP") &&
    !hasBidAmount
  ) {
    return `Bid amount is required when Bid Strategy is ${form.bidStrategy}.`;
  }
  if (form.bidStrategy === "LOWEST_COST_WITHOUT_CAP" && hasBidAmount) {
    return "Bid amount cannot be provided with Highest Volume (LOWEST_COST_WITHOUT_CAP).";
  }
  if (hasBidAmount) {
    const err = validateBudgetPrecision(Number(form.bidAmountText), opts.currency);
    if (err) return `Bid amount error: ${err}`;
  }

  // Optimization Goal vs Promoted Object & Billing Event
  if (form.optimizationGoal === "OFFSITE_CONVERSIONS") {
    if (form.billingEvent !== "IMPRESSIONS") {
      return "OFFSITE_CONVERSIONS optimization requires IMPRESSIONS billing event.";
    }
    if (!/^[0-9]{1,64}$/.test(form.pixelId.trim()) || !form.customEventType) {
      return "OFFSITE_CONVERSIONS requires a numeric Meta Pixel ID and Custom Event Type.";
    }
  } else if (form.optimizationGoal === "APP_INSTALLS") {
    if (
      !/^[0-9]{1,64}$/.test(form.applicationId.trim()) ||
      !form.objectStoreUrl.trim().startsWith("https://")
    ) {
      return "APP_INSTALLS requires a numeric Meta App ID and an https:// Store URL.";
    }
  } else if (form.optimizationGoal === "LEAD_GENERATION") {
    if (!/^[0-9]{1,64}$/.test(form.pageId.trim())) {
      return "LEAD_GENERATION requires a numeric Facebook Page ID.";
    }
  }

  // Geographic Targeting
  const regions = form.regionKeysText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const cities = form.cityKeysText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const zips = form.zipKeysText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const r of regions) {
    if (!/^[0-9]{1,32}$/.test(r)) return `Invalid Meta region key '${r}'. Expected numeric ID.`;
  }
  for (const c of cities) {
    if (!/^[0-9]{1,32}$/.test(c)) return `Invalid Meta city key '${c}'. Expected numeric ID.`;
  }
  for (const z of zips) {
    if (!/^[a-zA-Z0-9: -]{2,32}$/.test(z)) return `Invalid Meta postal/zip key '${z}'.`;
  }
  for (const country of form.countries) {
    if (!/^[A-Za-z]{2}$/.test(country.trim())) {
      return `Country '${country}' must be a valid 2-letter ISO code.`;
    }
  }
  for (const ex of form.excludedCountries) {
    if (!/^[A-Za-z]{2}$/.test(ex.trim())) {
      return `Excluded country '${ex}' must be a valid 2-letter ISO code.`;
    }
    if (form.countries.some((c) => c.toUpperCase() === ex.toUpperCase())) {
      return `Cannot both target and exclude country '${ex.toUpperCase()}'.`;
    }
  }

  const hasGeo =
    form.countries.length > 0 || regions.length > 0 || cities.length > 0 || zips.length > 0;
  if (opts.mode === "create" && !hasGeo) {
    return "Select at least one target country, region, city, or zip code in Audience & Targeting.";
  }

  // Age & Gender
  if (!Number.isInteger(form.ageMin) || form.ageMin < 18 || form.ageMin > 65) {
    return "Minimum age must be an integer between 18 and 65.";
  }
  if (!Number.isInteger(form.ageMax) || form.ageMax < 18 || form.ageMax > 65) {
    return "Maximum age must be an integer between 18 and 65.";
  }
  if (form.ageMax < form.ageMin) {
    return "Maximum age must be greater than or equal to Minimum age.";
  }

  // Special Ad Category compliance checks
  const restrictedCats = (opts.specialAdCategories || []).filter((c) =>
    RESTRICTED_SPECIAL_AD_CATEGORIES.has(String(c).toUpperCase())
  );
  if (restrictedCats.length > 0) {
    const label = restrictedCats.join(", ");
    if (form.ageMin > 18) {
      return `Special Ad Category (${label}) prohibits setting Minimum Age above 18.`;
    }
    if (form.ageMax < 65) {
      return `Special Ad Category (${label}) prohibits narrowing Maximum Age below 65.`;
    }
    if (form.genders.length > 0) {
      return `Special Ad Category (${label}) prohibits filtering by specific genders.`;
    }
    if (zips.length > 0) {
      return `Special Ad Category (${label}) prohibits ZIP/postal code targeting.`;
    }
    if (form.excludedCountries.length > 0) {
      return `Special Ad Category (${label}) prohibits geographic exclusions.`;
    }
  }

  // Placements dependency check
  if (
    form.facebookPositions.length > 0 &&
    form.publisherPlatforms.length > 0 &&
    !form.publisherPlatforms.includes("facebook")
  ) {
    return "Facebook placements require 'Facebook' to be enabled in Publisher Platforms.";
  }
  if (
    form.instagramPositions.length > 0 &&
    form.publisherPlatforms.length > 0 &&
    !form.publisherPlatforms.includes("instagram")
  ) {
    return "Instagram placements require 'Instagram' to be enabled in Publisher Platforms.";
  }

  return null;
}

export function formatAdSetOptimizationLabel(goal?: string | null): string {
  if (!goal) return "—";
  const match = META_ADSET_OPTIMIZATION_GOAL_OPTIONS.find((o) => o.value === goal);
  return match ? match.label : goal.replace(/_/g, " ");
}

export function formatAdSetBidStrategyLabel(strategy?: string | null): string {
  if (!strategy) return "—";
  if (strategy === "LOWEST_COST_WITHOUT_CAP") return "Highest Volume";
  if (strategy === "LOWEST_COST_WITH_BID_CAP") return "Bid Cap";
  if (strategy === "COST_CAP") return "Cost Cap";
  if (strategy === "LOWEST_COST_WITH_MIN_ROAS") return "Min ROAS";
  return strategy.replace(/_/g, " ");
}

export function formatAdSetAudienceSummary(
  targeting?: Record<string, unknown> | null
): string {
  if (!targeting || typeof targeting !== "object") return "Not specified";
  const parts: string[] = [];

  const geo = targeting.geo_locations as Record<string, unknown> | undefined;
  if (geo && Array.isArray(geo.countries) && geo.countries.length > 0) {
    const list = geo.countries.map(String);
    parts.push(
      list.length <= 3 ? list.join(", ") : `${list.slice(0, 3).join(", ")} +${list.length - 3}`
    );
  } else if (geo) {
    parts.push("Custom Geo");
  }

  const ageMin = typeof targeting.age_min === "number" ? targeting.age_min : null;
  const ageMax = typeof targeting.age_max === "number" ? targeting.age_max : null;
  if (ageMin !== null || ageMax !== null) {
    parts.push(`Ages ${ageMin ?? 18}–${ageMax === 65 ? "65+" : (ageMax ?? "65+")}`);
  }

  if (Array.isArray(targeting.genders) && targeting.genders.length === 1) {
    parts.push(targeting.genders[0] === 1 ? "Men" : targeting.genders[0] === 2 ? "Women" : "Specific");
  } else {
    parts.push("All genders");
  }

  return parts.length > 0 ? parts.join(" · ") : "Configured";
}

export function formatAdSetPlacementsSummary(
  targeting?: Record<string, unknown> | null
): string {
  if (!targeting || typeof targeting !== "object") return "Default / Advantage+";
  const platforms = Array.isArray(targeting.publisher_platforms)
    ? targeting.publisher_platforms.map(String)
    : [];
  if (platforms.length === 0) return "Advantage+ Placements";
  const labelMap: Record<string, string> = {
    facebook: "FB",
    instagram: "IG",
    audience_network: "AN",
    messenger: "Msg",
    whatsapp: "WA",
    threads: "Threads",
  };
  return platforms.map((p) => labelMap[p] || p).join(" + ");
}

