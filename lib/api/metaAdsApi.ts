import api from "@/lib/api/api";
import type {
  MetaAdsAuthorizeManagementResponse,
  MetaAdsConnectionStatus,
} from "@/types/integrations";
import type {
  CreateMetaAdsAdSetPayload,
  CreateMetaAdsAdSetResponse,
  CreateMetaAdsCampaignPayload,
  CreateMetaAdsCampaignResponse,
  CreateMetaAdsDraftPayload,
  MetaAccountInsightsResponse,
  MetaAdSetDetailsResponse,
  MetaAdSetInsightsResponse,
  MetaAdSetListResponse,
  MetaAdSetMutationResponse,
  MetaAdsDraft,
  MetaAdsDraftListResponse,
  MetaCampaignDetailsResponse,
  MetaCampaignInsightsResponse,
  MetaCampaignListQueryParams,
  MetaCampaignListResponse,
  MetaCampaignMutationResponse,
  MetaInsightsDatePreset,
  MetaInsightsQueryParams,
  UpdateMetaAdsAdSetPayload,
  UpdateMetaAdsDraftPayload,
} from "@/types/metaAds";

/**
 * Inspect Meta Ads read (`ads_read`) and write (`ads_management`) permissions server-side.
 * GET /api/v1/integrations/:id/meta-ads/permissions
 */
export async function getMetaAdsPermissionsApi(
  integrationId: string,
  options?: { live?: boolean }
): Promise<MetaAdsConnectionStatus> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/permissions`,
    options?.live === false ? { params: { live: "false" } } : { params: { live: "true" } }
  );
  return res.data?.data ?? res.data;
}

/**
 * Initiate on-demand OAuth rerequest flow for `ads_management` permission upgrade.
 * POST /api/v1/integrations/:id/meta-ads/authorize-management
 */
export async function authorizeMetaAdsManagementApi(
  integrationId: string,
  payload?: { redirectUri?: string; returnTo?: string }
): Promise<MetaAdsAuthorizeManagementResponse> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/authorize-management`,
    payload || {}
  );
  return res.data?.data ?? res.data;
}

/**
 * List cursor-paginated Meta Ads campaigns for the organization's selected Ad Account (`ads_read`).
 * GET /api/v1/integrations/:id/meta-ads/campaigns
 */
export async function getMetaAdsCampaignsApi(
  integrationId: string,
  params?: MetaCampaignListQueryParams
): Promise<MetaCampaignListResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns`,
    { params }
  );
  return res.data?.data ?? res.data;
}

/**
 * Fetch aggregate and daily Insights for the organization's selected Meta Ad Account (`ads_read`).
 * GET /api/v1/integrations/:id/meta-ads/insights
 */
export async function getMetaAdsAccountInsightsApi(
  integrationId: string,
  params?: MetaInsightsQueryParams
): Promise<MetaAccountInsightsResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/insights`,
    { params }
  );
  return res.data?.data ?? res.data;
}

/**
 * Fetch details and insights for a specific campaign verified against the selected Ad Account (`ads_read`).
 * GET /api/v1/integrations/:id/meta-ads/campaigns/:campaignId
 */
export async function getMetaAdsCampaignDetailsApi(
  integrationId: string,
  campaignId: string,
  params?: MetaInsightsQueryParams
): Promise<MetaCampaignDetailsResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns/${encodeURIComponent(
      campaignId
    )}`,
    { params }
  );
  return res.data?.data ?? res.data;
}

/**
 * Fetch campaign-specific Insights (`ads_read`).
 * GET /api/v1/integrations/:id/meta-ads/campaigns/:campaignId/insights
 */
export async function getMetaAdsCampaignInsightsApi(
  integrationId: string,
  campaignId: string,
  params?: MetaInsightsQueryParams
): Promise<MetaCampaignInsightsResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns/${encodeURIComponent(
      campaignId
    )}/insights`,
    { params }
  );
  return res.data?.data ?? res.data;
}

/**
 * List local Meta Ads campaign drafts (`campaigns.view`, never calls Meta APIs).
 * GET /api/v1/integrations/:id/meta-ads/drafts
 */
export async function getMetaAdsDraftsApi(
  integrationId: string
): Promise<MetaAdsDraftListResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/drafts`
  );
  return res.data?.data ?? res.data;
}

/**
 * Create a local Meta Ads campaign draft (`campaigns.create`, never calls Meta APIs).
 * POST /api/v1/integrations/:id/meta-ads/drafts
 */
export async function createMetaAdsDraftApi(
  integrationId: string,
  payload: CreateMetaAdsDraftPayload
): Promise<{
  success: boolean;
  integrationId: string;
  count: number;
  maxDrafts: number;
  draft: MetaAdsDraft;
}> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/drafts`,
    payload
  );
  return res.data?.data ?? res.data;
}

/**
 * Update a local Meta Ads campaign draft (`campaigns.update`, never calls Meta APIs).
 * PATCH /api/v1/integrations/:id/meta-ads/drafts/:draftId
 */
export async function updateMetaAdsDraftApi(
  integrationId: string,
  draftId: string,
  payload: UpdateMetaAdsDraftPayload
): Promise<{
  success: boolean;
  integrationId: string;
  draft: MetaAdsDraft;
}> {
  const res = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/drafts/${encodeURIComponent(
      draftId
    )}`,
    payload
  );
  return res.data?.data ?? res.data;
}

/**
 * Delete a local Meta Ads campaign draft (`campaigns.delete`, never calls Meta APIs).
 * DELETE /api/v1/integrations/:id/meta-ads/drafts/:draftId
 */
export async function deleteMetaAdsDraftApi(
  integrationId: string,
  draftId: string
): Promise<{
  success: boolean;
  integrationId: string;
  deletedDraftId: string;
  remainingCount: number;
}> {
  const res = await api.delete(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/drafts/${encodeURIComponent(
      draftId
    )}`
  );
  return res.data?.data ?? res.data;
}

/**
 * Create a PAUSED Meta Ads campaign (`campaigns.create` + live `ads_management`).
 * POST /api/v1/integrations/:id/meta-ads/campaigns
 */
export async function createMetaAdsCampaignApi(
  integrationId: string,
  payload: CreateMetaAdsCampaignPayload,
  idempotencyKey?: string
): Promise<CreateMetaAdsCampaignResponse> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

/**
 * Explicitly publish/activate an owned Meta campaign (`campaigns.update`, `confirmPublish: true`).
 * POST /api/v1/integrations/:id/meta-ads/campaigns/:campaignId/publish
 */
export async function publishMetaAdsCampaignApi(
  integrationId: string,
  campaignId: string,
  payload: { confirmPublish: true; idempotencyKey?: string },
  idempotencyKey?: string
): Promise<MetaCampaignMutationResponse> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns/${encodeURIComponent(
      campaignId
    )}/publish`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

/**
 * Explicitly pause an owned Meta campaign (`campaigns.update`, `confirmAction: true`).
 * POST /api/v1/integrations/:id/meta-ads/campaigns/:campaignId/pause
 */
export async function pauseMetaAdsCampaignApi(
  integrationId: string,
  campaignId: string,
  payload: { confirmAction: true; idempotencyKey?: string },
  idempotencyKey?: string
): Promise<MetaCampaignMutationResponse> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns/${encodeURIComponent(
      campaignId
    )}/pause`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

/**
 * Explicitly update daily or lifetime budget on an owned Meta campaign (`campaigns.update`, `confirmAction: true`).
 * PATCH /api/v1/integrations/:id/meta-ads/campaigns/:campaignId/budget
 */
export async function updateMetaAdsCampaignBudgetApi(
  integrationId: string,
  campaignId: string,
  payload: {
    confirmAction: true;
    dailyBudget?: number;
    lifetimeBudget?: number;
    currency?: string;
    idempotencyKey?: string;
  },
  idempotencyKey?: string
): Promise<MetaCampaignMutationResponse> {
  const res = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/campaigns/${encodeURIComponent(
      campaignId
    )}/budget`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

// =============================================================================
// Stage G — Meta Ads Ad Set Management APIs (Backend Stage F Contracts)
// =============================================================================

export async function getMetaAdsAdSetsApi(
  integrationId: string,
  campaignId: string,
  params: {
    limit?: number;
    after?: string;
    before?: string;
    effectiveStatus?: string;
    search?: string;
    datePreset?: MetaInsightsDatePreset;
    since?: string;
    until?: string;
  } = {}
): Promise<MetaAdSetListResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(
      integrationId
    )}/meta-ads/campaigns/${encodeURIComponent(campaignId)}/adsets`,
    { params }
  );
  return res.data?.data ?? res.data;
}

export async function getMetaAdsAdSetDetailsApi(
  integrationId: string,
  adSetId: string,
  params: {
    datePreset?: MetaInsightsDatePreset;
    since?: string;
    until?: string;
    timeIncrement?: "1" | "all_days";
    campaignId?: string;
  } = {}
): Promise<MetaAdSetDetailsResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/adsets/${encodeURIComponent(
      adSetId
    )}`,
    { params }
  );
  return res.data?.data ?? res.data;
}

export async function getMetaAdsAdSetInsightsApi(
  integrationId: string,
  adSetId: string,
  params: {
    datePreset?: MetaInsightsDatePreset;
    since?: string;
    until?: string;
    timeIncrement?: "1" | "all_days";
    campaignId?: string;
  } = {}
): Promise<MetaAdSetInsightsResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/adsets/${encodeURIComponent(
      adSetId
    )}/insights`,
    { params }
  );
  return res.data?.data ?? res.data;
}

/**
 * Create a PAUSED Meta Ads Ad Set (`campaigns.create` + live `ads_management`).
 * Never activates or publishes an Ad Set.
 */
export async function createMetaAdsPausedAdSetApi(
  integrationId: string,
  campaignId: string,
  payload: CreateMetaAdsAdSetPayload,
  idempotencyKey?: string
): Promise<CreateMetaAdsAdSetResponse> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(
      integrationId
    )}/meta-ads/campaigns/${encodeURIComponent(campaignId)}/adsets`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

/**
 * Update permitted configuration fields on an owned Meta Ad Set (`campaigns.update`).
 */
export async function updateMetaAdsAdSetApi(
  integrationId: string,
  adSetId: string,
  payload: UpdateMetaAdsAdSetPayload,
  idempotencyKey?: string
): Promise<MetaAdSetMutationResponse> {
  const res = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/adsets/${encodeURIComponent(
      adSetId
    )}`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

/**
 * Explicitly confirm pausing an owned Meta Ad Set (`campaigns.update`, `confirmAction: true`).
 */
export async function pauseMetaAdsAdSetApi(
  integrationId: string,
  adSetId: string,
  payload: { confirmAction: true; idempotencyKey?: string },
  idempotencyKey?: string
): Promise<MetaAdSetMutationResponse> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/adsets/${encodeURIComponent(
      adSetId
    )}/pause`,
    payload,
    idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
  );
  return res.data?.data ?? res.data;
}

