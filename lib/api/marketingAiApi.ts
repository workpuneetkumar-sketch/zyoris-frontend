import api from "@/lib/api/api";
import { getCampaigns, Campaign } from "@/lib/api/marketingApi";
import { fetchDrivers, fetchSegments } from "@/lib/api/analyticsApi";
import { getIntegrationsApi } from "@/lib/api/integrationsApi";
import {
  AiAssistantRequest,
  AiAssistantRequestSchema,
  AiAssistantResponse,
  AiUsageLimit,
  ContentStudioRequest,
  ContentStudioRequestSchema,
  ContentStudioResponse,
  CreateSocialDraftPayload,
  CreateSocialDraftPayloadSchema,
  PublishSocialDraftPayload,
  ScheduleSocialDraftPayload,
  SocialCalendarItem,
  SocialCalendarResponse,
  SocialMediaAccount,
  SocialPostDraft,
  unwrapApiPayload,
  validateAiAssistantResponse,
  validateAiUsageLimit,
  validateContentStudioResponse,
  validateSocialPostDraft,
  validateSocialPostDraftList,
} from "@/lib/schemas/marketingAiSchemas";

// ── Grounding Context from Existing Live APIs ─────────────

export interface MarketingGroundingContext {
  campaignsCount: number;
  activeCampaignsCount: number;
  topChannels: Array<{ name: string; revenue: number; marketing: number }>;
  marketingRoi: number | null;
  segments: Array<{ name: string; share: number }>;
  connectedIntegrationsCount: number;
  connectedProviders: string[];
  campaigns: Campaign[];
  loadedSources: string[];
  unavailableSources: string[];
}

/**
 * Gathers real organization marketing, analytics, and integration context
 * from existing Zyoris endpoints. Degrades cleanly if any source is empty or
 * restricted for the current user's role — never invents placeholder metrics.
 */
export async function fetchMarketingGroundingContext(): Promise<MarketingGroundingContext> {
  const [campaignsRes, driversRes, segmentsRes, integrationsRes] =
    await Promise.allSettled([
      getCampaigns(),
      fetchDrivers(),
      fetchSegments(),
      getIntegrationsApi(),
    ]);

  const loadedSources: string[] = [];
  const unavailableSources: string[] = [];

  const campaigns =
    campaignsRes.status === "fulfilled" ? campaignsRes.value : [];
  if (campaignsRes.status === "fulfilled") {
    loadedSources.push("Campaigns");
  } else {
    unavailableSources.push("Campaigns");
  }

  let topChannels: Array<{ name: string; revenue: number; marketing: number }> =
    [];
  let marketingRoi: number | null = null;
  if (driversRes.status === "fulfilled" && driversRes.value) {
    loadedSources.push("Revenue Drivers");
    marketingRoi = driversRes.value.totals?.marketingRoi ?? null;
    topChannels = (driversRes.value.channels ?? []).slice(0, 4).map((ch) => ({
      name: ch.name,
      revenue: ch.revenue,
      marketing: ch.marketing,
    }));
  } else {
    unavailableSources.push("Revenue Drivers");
  }

  let segments: Array<{ name: string; share: number }> = [];
  if (segmentsRes.status === "fulfilled" && Array.isArray(segmentsRes.value)) {
    loadedSources.push("Customer Segments");
    segments = segmentsRes.value.slice(0, 4).map((s) => ({
      name: s.name,
      share: s.share,
    }));
  } else {
    unavailableSources.push("Customer Segments");
  }

  let connectedProviders: string[] = [];
  if (
    integrationsRes.status === "fulfilled" &&
    Array.isArray(integrationsRes.value)
  ) {
    loadedSources.push("Integrations");
    connectedProviders = integrationsRes.value
      .filter(
        (i) =>
          i.status === "ACTIVE" ||
          i.status === "CONNECTED" ||
          i.isEnabled === true
      )
      .map((i) => i.name || i.provider)
      .filter(Boolean);
  } else {
    unavailableSources.push("Integrations");
  }

  return {
    campaignsCount: campaigns.length,
    activeCampaignsCount: campaigns.filter((c) => c.status === "ACTIVE").length,
    topChannels,
    marketingRoi,
    segments,
    connectedIntegrationsCount: connectedProviders.length,
    connectedProviders,
    campaigns,
    loadedSources,
    unavailableSources,
  };
}

// ── AI Marketing Assistant Endpoints ──────────────────────

export async function getMarketingAiUsage(): Promise<AiUsageLimit> {
  const res = await api.get("/marketing/ai/usage");
  return validateAiUsageLimit(res.data);
}

export async function generateMarketingAssistantPlan(
  payload: AiAssistantRequest
): Promise<AiAssistantResponse> {
  const validatedPayload = AiAssistantRequestSchema.parse(payload);
  const res = await api.post("/marketing/ai/assistant", validatedPayload, {
    timeout: 45000,
  });
  return validateAiAssistantResponse(res.data);
}

// ── AI Content Studio Endpoints ───────────────────────────

export async function generateContentStudioVariations(
  payload: ContentStudioRequest
): Promise<ContentStudioResponse> {
  const validatedPayload = ContentStudioRequestSchema.parse(payload);
  const res = await api.post(
    "/marketing/ai/content-studio/generate",
    validatedPayload,
    { timeout: 45000 }
  );
  return validateContentStudioResponse(res.data);
}

// ── Social Post Drafts (Shared Contract with Ayush) ───────

export interface SocialDraftListWithWarnings {
  drafts: SocialPostDraft[];
  warningMessage: string | null;
}

export async function getSocialPostDraftsWithWarnings(filters?: {
  platform?: string;
  status?: string;
  campaignId?: string;
}): Promise<SocialDraftListWithWarnings> {
  const res = await api.get("/marketing/social/drafts", { params: filters });
  const raw = unwrapApiPayload(res.data);
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as any).drafts)
    ? (raw as any).drafts
    : [];
  const { drafts, invalidCount, errors } = validateSocialPostDraftList(list);
  return {
    drafts,
    warningMessage:
      invalidCount > 0
        ? `${invalidCount} draft${invalidCount === 1 ? "" : "s"} had missing required fields (${errors[0]}). Showing ${drafts.length} valid draft${drafts.length === 1 ? "" : "s"}.`
        : null,
  };
}

export async function getSocialPostDrafts(filters?: {
  platform?: string;
  status?: string;
  campaignId?: string;
}): Promise<SocialPostDraft[]> {
  const { drafts } = await getSocialPostDraftsWithWarnings(filters);
  return drafts;
}

export async function getSocialPostDraft(id: string): Promise<SocialPostDraft> {
  const res = await api.get(
    `/marketing/social/drafts/${encodeURIComponent(id)}`
  );
  return validateSocialPostDraft(res.data);
}

export async function createSocialPostDraft(
  payload: Omit<CreateSocialDraftPayload, "status">
): Promise<SocialPostDraft> {
  const safePayload = CreateSocialDraftPayloadSchema.parse({
    ...payload,
    status: "DRAFT",
  });
  const res = await api.post("/marketing/social/drafts", safePayload);
  return validateSocialPostDraft(res.data);
}

export async function updateSocialPostDraft(
  id: string,
  payload: Partial<
    Pick<
      CreateSocialDraftPayload,
      | "platform"
      | "objective"
      | "title"
      | "headline"
      | "copy"
      | "cta"
      | "hashtags"
      | "suggestedCreativeBrief"
      | "campaignId"
      | "mediaUrls"
      | "linkUrl"
    >
  >
): Promise<SocialPostDraft> {
  const res = await api.patch(
    `/marketing/social/drafts/${encodeURIComponent(id)}`,
    payload
  );
  return validateSocialPostDraft(res.data);
}

export async function deleteSocialPostDraft(id: string): Promise<void> {
  await api.delete(`/marketing/social/drafts/${encodeURIComponent(id)}`);
}

// ── Social Accounts, Calendar, Schedule & Publish ─────────

export async function getSocialAccounts(): Promise<SocialMediaAccount[]> {
  const res = await api.get("/marketing/social/accounts");
  const raw = unwrapApiPayload(res.data);
  return Array.isArray(raw) ? (raw as SocialMediaAccount[]) : [];
}

export async function getSocialCalendar(params: {
  from: string;
  to: string;
  timezone: string;
  status?: string;
  platform?: "FACEBOOK" | "INSTAGRAM";
}): Promise<SocialCalendarResponse & { warningMessage?: string | null }> {
  const res = await api.get("/marketing/social/calendar", { params });
  const body = res.data as Partial<SocialCalendarResponse> | undefined;
  const rawList = Array.isArray(body?.data) ? body!.data : [];
  const items: SocialCalendarItem[] = [];
  let invalidCount = 0;

  for (const item of rawList) {
    const { drafts } = validateSocialPostDraftList([item]);
    if (drafts.length > 0) {
      items.push({
        ...drafts[0],
        scheduledLocalTime: (item as SocialCalendarItem).scheduledLocalTime ?? null,
        displayTimezone:
          (item as SocialCalendarItem).displayTimezone ??
          body?.timezone ??
          params.timezone,
      });
    } else {
      invalidCount += 1;
    }
  }

  return {
    success: body?.success ?? true,
    data: items,
    timezone: body?.timezone ?? params.timezone,
    range: body?.range ?? { from: params.from, to: params.to },
    warningMessage:
      invalidCount > 0
        ? `${invalidCount} calendar item${invalidCount === 1 ? "" : "s"} skipped due to missing required fields.`
        : null,
  };
}

export async function scheduleSocialDraft(
  id: string,
  payload: ScheduleSocialDraftPayload,
  idempotencyKey?: string
): Promise<SocialPostDraft> {
  const res = await api.post(
    `/marketing/social/drafts/${encodeURIComponent(id)}/schedule`,
    payload,
    {
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    }
  );
  return validateSocialPostDraft(res.data);
}

export async function unscheduleSocialDraft(
  id: string,
  idempotencyKey?: string
): Promise<SocialPostDraft> {
  const res = await api.post(
    `/marketing/social/drafts/${encodeURIComponent(id)}/unschedule`,
    {},
    {
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    }
  );
  return validateSocialPostDraft(res.data);
}

export interface PublishSocialDraftResult {
  published: boolean;
  post: SocialPostDraft;
  error?: { code: string; message: string };
}

export async function publishSocialDraft(
  id: string,
  payload: PublishSocialDraftPayload,
  idempotencyKey?: string
): Promise<PublishSocialDraftResult> {
  try {
    const res = await api.post(
      `/marketing/social/drafts/${encodeURIComponent(id)}/publish`,
      payload,
      {
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      }
    );
    return {
      published: true,
      post: validateSocialPostDraft(res.data),
    };
  } catch (err: any) {
    // Swagger 502: { success: false, data: SocialPostDraft, error: { code, message } }
    if (err?.response?.status === 502 && err?.response?.data?.data) {
      return {
        published: false,
        post: validateSocialPostDraft(err.response.data.data),
        error: err.response.data.error ?? {
          code: "PUBLISH_RESULT_UNKNOWN",
          message: "Publish failed or outcome uncertain; post was not retried.",
        },
      };
    }
    throw err;
  }
}
