export type MetaInsightsDatePreset =
  | "today"
  | "yesterday"
  | "last_3d"
  | "last_7d"
  | "last_14d"
  | "last_30d"
  | "last_90d"
  | "this_month"
  | "last_month"
  | "maximum";

export type MetaEffectiveStatus =
  | "ACTIVE"
  | "PAUSED"
  | "DELETED"
  | "PENDING_REVIEW"
  | "DISAPPROVED"
  | "PREAPPROVED"
  | "PENDING_BILLING_INFO"
  | "CAMPAIGN_PAUSED"
  | "ADSET_PAUSED"
  | "IN_PROCESS"
  | "WITH_ISSUES"
  | "ARCHIVED"
  | (string & {});

export type MetaBillingReadinessStatus = "configured" | "billing_issue" | "unknown";

export interface MetaAdAccountReadiness {
  id: string;
  accountId: string;
  name: string;
  currency: string | null;
  timezoneName: string | null;
  accountStatus: number | null;
  accountStatusLabel: string;
  disableReasonCode: number | null;
  disableReasonLabel: string | null;
  spendCap: number | null;
  amountSpent: number | null;
  billingStatus: MetaBillingReadinessStatus;
  billingStatusReason: string;
  billingCheckedViaApi: boolean;
}

export interface MetaActionBreakdown {
  actionType: string;
  value: number | null;
  actionValueAmount: number | null;
}

export interface MetaInsightsMetrics {
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  spend: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  conversions: number | null;
  actions: MetaActionBreakdown[] | null;
  dateStart: string | null;
  dateStop: string | null;
}

export interface MetaDailyInsightsPoint {
  dateStart: string;
  dateStop: string;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  spend: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  conversions: number | null;
}

export interface MetaCampaign {
  id: string;
  name: string;
  objective: string | null;
  status: string;
  effectiveStatus: MetaEffectiveStatus;
  buyingType: string | null;
  specialAdCategories: string[];
  dailyBudgetMinor: string | null;
  dailyBudget: number | null;
  lifetimeBudgetMinor: string | null;
  lifetimeBudget: number | null;
  budgetRemainingMinor: string | null;
  budgetRemaining: number | null;
  currency: string | null;
  startTime: string | null;
  stopTime: string | null;
  createdTime: string | null;
  updatedTime: string | null;
  insights: MetaInsightsMetrics | null;
}

export interface MetaPaginationCursor {
  after: string | null;
  before: string | null;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface MetaInsightsWindowInfo {
  mode: "date_preset" | "time_range";
  datePreset: MetaInsightsDatePreset | null;
  since: string | null;
  until: string | null;
}

export interface MetaCampaignListResponse {
  integrationId: string;
  organizationId: string;
  adAccount: MetaAdAccountReadiness;
  dateWindow: MetaInsightsWindowInfo;
  insightsAvailable: boolean;
  insightsError: string | null;
  campaigns: MetaCampaign[];
  pagination: MetaPaginationCursor;
  summary: {
    returnedCount: number;
    activeCount: number;
    pausedCount: number;
    attentionCount: number;
  };
}

export interface MetaAccountInsightsResponse {
  integrationId: string;
  organizationId: string;
  adAccount: MetaAdAccountReadiness;
  dateWindow: MetaInsightsWindowInfo;
  hasData: boolean;
  summary: MetaInsightsMetrics;
  dailySeries: MetaDailyInsightsPoint[];
}

export interface MetaCampaignDetailsResponse {
  integrationId: string;
  organizationId: string;
  adAccount: MetaAdAccountReadiness;
  dateWindow: MetaInsightsWindowInfo;
  campaign: MetaCampaign;
  deliverySummary: {
    configuredStatus: string;
    effectiveStatus: string;
    hierarchyNote: string;
    requiresAttention: boolean;
    attentionReason: string | null;
  };
  insightsAvailable: boolean;
  insightsError: string | null;
  hasInsightsData: boolean;
  insightsSummary: MetaInsightsMetrics;
  dailySeries: MetaDailyInsightsPoint[];
}

export interface MetaCampaignInsightsResponse {
  integrationId: string;
  organizationId: string;
  adAccountId: string;
  campaignId: string;
  dateWindow: MetaInsightsWindowInfo;
  hasData: boolean;
  summary: MetaInsightsMetrics;
  dailySeries: MetaDailyInsightsPoint[];
}

export interface MetaCampaignListQueryParams {
  limit?: number;
  after?: string;
  before?: string;
  effectiveStatus?: string;
  search?: string;
  datePreset?: MetaInsightsDatePreset;
  since?: string;
  until?: string;
}

export interface MetaInsightsQueryParams {
  datePreset?: MetaInsightsDatePreset;
  since?: string;
  until?: string;
  timeIncrement?: "1" | "all_days";
}

export type MetaOdaxObjective =
  | "OUTCOME_AWARENESS"
  | "OUTCOME_TRAFFIC"
  | "OUTCOME_ENGAGEMENT"
  | "OUTCOME_LEADS"
  | "OUTCOME_APP_PROMOTION"
  | "OUTCOME_SALES";

export type MetaSpecialAdCategory =
  | "NONE"
  | "HOUSING"
  | "EMPLOYMENT"
  | "CREDIT"
  | "ISSUES_ELECTIONS_POLITICS"
  | "FINANCIAL_PRODUCTS_SERVICES"
  | "ONLINE_GAMBLING_AND_GAMING";

export type MetaBudgetMode = "ADSET_LEVEL" | "CAMPAIGN_DAILY" | "CAMPAIGN_LIFETIME";
export type MetaBuyingType = "AUCTION" | "RESERVED";

export interface MetaAdsDraft {
  id: string;
  name: string;
  objective: MetaOdaxObjective;
  buyingType: MetaBuyingType;
  specialAdCategories: MetaSpecialAdCategory[];
  budgetMode: MetaBudgetMode;
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  isAdsetBudgetSharingEnabled: boolean;
  currency: string | null;
  adAccountId: string | null;
  startTime: string | null;
  stopTime: string | null;
  notes: string | null;
  metadata: Record<string, string | number | boolean | null> | null;
  lastCreatedCampaignId: string | null;
  createdByUserId: string | null;
  updatedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MetaAdsDraftListResponse {
  integrationId: string;
  organizationId: string;
  maxDrafts: number;
  count: number;
  drafts: MetaAdsDraft[];
}

export interface CreateMetaAdsDraftPayload {
  name: string;
  objective: MetaOdaxObjective;
  buyingType?: MetaBuyingType;
  specialAdCategories?: MetaSpecialAdCategory[];
  budgetMode?: MetaBudgetMode;
  dailyBudget?: number | null;
  lifetimeBudget?: number | null;
  isAdsetBudgetSharingEnabled?: boolean;
  currency?: string;
  adAccountId?: string;
  startTime?: string;
  stopTime?: string;
  notes?: string;
}

export interface UpdateMetaAdsDraftPayload {
  name?: string;
  objective?: MetaOdaxObjective;
  buyingType?: MetaBuyingType;
  specialAdCategories?: MetaSpecialAdCategory[];
  budgetMode?: MetaBudgetMode;
  dailyBudget?: number | null;
  lifetimeBudget?: number | null;
  isAdsetBudgetSharingEnabled?: boolean;
  currency?: string;
  adAccountId?: string;
  startTime?: string | null;
  stopTime?: string | null;
  notes?: string | null;
}

export interface CreateMetaAdsCampaignPayload {
  name: string;
  objective: MetaOdaxObjective;
  buyingType?: MetaBuyingType;
  specialAdCategories?: MetaSpecialAdCategory[];
  budgetMode?: MetaBudgetMode;
  dailyBudget?: number;
  lifetimeBudget?: number;
  isAdsetBudgetSharingEnabled?: boolean;
  currency?: string;
  status: "PAUSED";
  draftId?: string;
  idempotencyKey?: string;
  startTime?: string;
  stopTime?: string;
}

export interface MetaCampaignMutationState {
  id: string;
  name?: string;
  objective?: string | null;
  status: string;
  effectiveStatus: string;
  dailyBudgetMinor: string | null;
  dailyBudget: number | null;
  lifetimeBudgetMinor: string | null;
  lifetimeBudget: number | null;
  currency: string | null;
}

export interface MetaDeliveryStatusClassification {
  configuredStatus: string;
  effectiveStatus: string;
  statusCategory:
    | "ACTIVE"
    | "IN_REVIEW"
    | "WITH_ISSUES"
    | "PENDING_BILLING_INFO"
    | "DISAPPROVED"
    | "PAUSED"
    | "OTHER";
  canGuaranteeDelivery: boolean;
  summary: string;
  adHierarchyNotice: string;
}

export interface CreateMetaAdsCampaignResponse {
  success: boolean;
  idempotentReplay?: boolean;
  integrationId: string;
  organizationId: string;
  adAccount: MetaAdAccountReadiness;
  campaign: MetaCampaignMutationState;
  budgetConfiguration: {
    budgetMode: MetaBudgetMode;
    isAdsetBudgetSharingEnabled: boolean;
    currency: string | null;
  };
  deliveryReadiness: {
    canDeliverAds: boolean;
    configuredStatus: string;
    effectiveStatus: string;
    missingHierarchyObjects: string[];
    explanation: string;
  };
}

export interface MetaCampaignMutationResponse {
  success: boolean;
  idempotentReplay?: boolean;
  integrationId: string;
  organizationId: string;
  adAccount: MetaAdAccountReadiness;
  campaign: MetaCampaignMutationState;
  deliveryStatus: MetaDeliveryStatusClassification;
  billingWarning?: string;
}

export interface NormalizedMetaAdsError {
  statusCode: number | null;
  code: string | null;
  message: string;
  reconnectRequired: boolean;
  upgradeRequired?: boolean;
  adAccountNotSelected: boolean;
  billingIssue?: boolean;
  accountRestricted?: boolean;
  isConflict?: boolean;
  missingPermissions: string[];
  retryable: boolean;
}

