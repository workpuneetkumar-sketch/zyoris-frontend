import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canDeleteSocialDraft,
  canEditSocialDraft,
  canPublishSocialDraft,
  canScheduleSocialDraft,
  canUnscheduleSocialDraft,
  formatIsoWithLocalOffset,
  formatPerCurrencySpendTotals,
  getConnectionAttentionItems,
  isMarketingEmptyState,
  normalizeMarketingApiError,
  SOCIAL_MEDIA_CONTRACT_STATUS,
  summarizeCampaignsForOverview,
} from "../lib/utils/marketingOverview.ts";
import {
  CreateSocialDraftPayloadSchema,
  SocialDraftStatusSchema,
  validateSocialPostDraftList,
} from "../lib/schemas/marketingAiSchemas.ts";
import type { Campaign, MarketingConnection } from "../lib/api/marketingApi.ts";

describe("Marketing Overview & Social Media Contracts", () => {
  it("formats per-currency spend totals without summing across distinct currencies", () => {
    const formatted = formatPerCurrencySpendTotals([
      { currency: "INR", amount: 125000, entries: 12 },
      { currency: "USD", amount: 450.5, entries: 3 },
    ]);

    assert.equal(formatted.length, 2);
    assert.equal(formatted[0].currency, "INR");
    assert.equal(formatted[0].entries, 12);
    assert.equal(formatted[0].amount, 125000);
    assert.equal(formatted[1].currency, "USD");
    assert.equal(formatted[1].entries, 3);
    assert.equal(formatted[1].amount, 450.5);
  });

  it("treats meta.state === 'EMPTY' as a valid empty state, not an error", () => {
    assert.equal(isMarketingEmptyState({ state: "EMPTY" }), true);
    assert.equal(isMarketingEmptyState({ state: "READY" }), false);
    assert.equal(isMarketingEmptyState(null), false);
  });

  it("summarizes campaigns by status and channel accurately", () => {
    const campaigns: Campaign[] = [
      {
        id: "c1",
        organizationId: "org1",
        name: "Spring Launch",
        budget: 5000,
        channel: "LinkedIn",
        startDate: "2026-01-01",
        endDate: "2026-02-01",
        status: "ACTIVE",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      {
        id: "c2",
        organizationId: "org1",
        name: "Retargeting",
        budget: 2000,
        channel: "Facebook",
        startDate: "2026-01-01",
        endDate: "2026-02-01",
        status: "DRAFT",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      {
        id: "c3",
        organizationId: "org1",
        name: "Founder Webinar",
        budget: 3000,
        channel: "LinkedIn",
        startDate: "2026-01-01",
        endDate: "2026-02-01",
        status: "ACTIVE",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
    ];

    const summary = summarizeCampaignsForOverview(campaigns);
    assert.equal(summary.total, 3);
    assert.equal(summary.active, 2);
    assert.equal(summary.draft, 1);
    assert.equal(summary.byChannel[0].channel, "LinkedIn");
    assert.equal(summary.byChannel[0].count, 2);
    assert.equal(summary.byChannel[1].channel, "Facebook");
    assert.equal(summary.byChannel[1].count, 1);
  });

  it("normalizes FORBIDDEN, INTEGRATION_NOT_CONNECTED, and INTEGRATION_REAUTH_REQUIRED errors", () => {
    const forbidden = normalizeMarketingApiError({
      response: {
        status: 403,
        data: { error: "FORBIDDEN", message: "Missing campaigns.view" },
      },
    });
    assert.equal(forbidden.kind, "FORBIDDEN");
    assert.equal(forbidden.statusCode, 403);

    const notConnected = normalizeMarketingApiError({
      response: {
        status: 400,
        data: { error: "INTEGRATION_NOT_CONNECTED", message: "Connect Meta Ads" },
      },
    });
    assert.equal(notConnected.kind, "INTEGRATION_NOT_CONNECTED");

    const reauth = normalizeMarketingApiError({
      response: {
        status: 401,
        data: { error: "INTEGRATION_REAUTH_REQUIRED", message: "Token expired" },
      },
    });
    assert.equal(reauth.kind, "INTEGRATION_REAUTH_REQUIRED");
  });

  it("identifies connections requiring attention without treating Meta Ads as social publishing", () => {
    const connections: MarketingConnection[] = [
      {
        provider: "META_ADS",
        integrationId: "int-1",
        name: "Meta Ads",
        state: "REAUTH_REQUIRED",
        integrationStatus: "EXPIRED",
        enabled: true,
        canRead: false,
        canManage: false,
        grantedScopes: [],
        missingScopes: ["ads_read"],
        tokenExpiresAt: null,
        daysRemaining: null,
        reauthReason: "OAuth token expired",
        lastError: null,
        lastSyncedAt: null,
      },
    ];

    const attention = getConnectionAttentionItems(connections);
    assert.equal(attention.length, 1);
    assert.equal(attention[0].provider, "META_ADS");
    assert.equal(SOCIAL_MEDIA_CONTRACT_STATUS.publish.status, "VERIFIED");
    assert.equal(SOCIAL_MEDIA_CONTRACT_STATUS.draftsList.status, "VERIFIED");
  });

  it("enforces Social Media draft/schedule/publish/delete safety rules and explicit-offset timestamps", () => {
    assert.equal(SocialDraftStatusSchema.parse("PUBLISHING"), "PUBLISHING");
    assert.equal(SocialDraftStatusSchema.parse("FAILED"), "FAILED");

    const parsedDraft = CreateSocialDraftPayloadSchema.parse({
      platform: "Instagram",
      objective: "BRAND_AWARENESS",
      title: "Launch Post",
      copy: "Introducing our new release.",
      cta: "Learn More",
      hashtags: ["#launch"],
      suggestedCreativeBrief: "Product hero visual",
      status: "DRAFT",
      mediaUrls: ["https://cdn.example.com/hero.png"],
      linkUrl: "https://example.com/launch",
    });
    assert.equal(parsedDraft.mediaUrls?.length, 1);
    assert.equal(parsedDraft.linkUrl, "https://example.com/launch");

    assert.equal(canEditSocialDraft("DRAFT"), true);
    assert.equal(canEditSocialDraft("SCHEDULED"), false);
    assert.equal(canScheduleSocialDraft("DRAFT"), true);
    assert.equal(canUnscheduleSocialDraft("SCHEDULED"), true);
    assert.equal(canPublishSocialDraft("DRAFT"), true);

    assert.equal(canDeleteSocialDraft({ status: "DRAFT", lastErrorCode: null }), true);
    assert.equal(canDeleteSocialDraft({ status: "SCHEDULED", lastErrorCode: null }), false);
    assert.equal(canDeleteSocialDraft({ status: "PUBLISHING", lastErrorCode: null }), false);
    assert.equal(canDeleteSocialDraft({ status: "PUBLISHED", lastErrorCode: null }), false);
    assert.equal(
      canDeleteSocialDraft({ status: "FAILED", lastErrorCode: "PUBLISH_RESULT_UNKNOWN" }),
      false
    );
    assert.equal(
      canDeleteSocialDraft({ status: "FAILED", lastErrorCode: "META_RATE_LIMIT" }),
      true
    );

    const iso = formatIsoWithLocalOffset(new Date("2026-12-10T10:00:00Z"));
    assert.match(iso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  });

  it("keeps valid drafts visible when one draft in the list is missing required fields", () => {
    const result = validateSocialPostDraftList([
      {
        id: "d-valid",
        platform: "Instagram",
        objective: null,
        title: null,
        copy: "Valid post copy",
        cta: null,
        hashtags: null,
        status: "DRAFT",
      },
      {
        id: "d-broken",
        platform: "Instagram",
        copy: "",
      },
    ]);

    assert.equal(result.drafts.length, 1);
    assert.equal(result.drafts[0].id, "d-valid");
    assert.equal(result.drafts[0].title, "Untitled Draft");
    assert.equal(result.invalidCount, 1);
    assert.match(result.errors[0], /d-broken/);
  });
});
