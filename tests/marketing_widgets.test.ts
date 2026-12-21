import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  WIDGET_PERMISSION_MAP,
  isWidgetPermitted,
} from "../components/dashboard-builder/widgetRbac.ts";
import {
  normalizeAiStudioSocialWidget,
  normalizeMarketingAttributionWidget,
  normalizeMetaAdsSpendWidget,
  normalizeWidgetFetchError,
} from "../lib/utils/marketingWidgetHelpers.ts";

describe("Marketing Suite Dashboard Widgets — RBAC, Normalizers & Error Handling", () => {
  const newWidgetIds = [
    "marketing-meta-ads",
    "marketing-ai-social",
    "marketing-attribution",
  ];

  it("registers RBAC permissions for all 3 new Marketing widgets", () => {
    for (const id of newWidgetIds) {
      assert.ok(
        Array.isArray(WIDGET_PERMISSION_MAP[id]) &&
          WIDGET_PERMISSION_MAP[id].length > 0,
        `Missing permission mapping for ${id}`
      );
      assert.equal(isWidgetPermitted(id, {}, true), true);
      assert.equal(
        isWidgetPermitted(id, { "marketing.view": true }, false),
        true
      );
      assert.equal(
        isWidgetPermitted(id, { "tasks.view": true }, false),
        false
      );
    }
  });

  it("normalizes Meta Ads & Spend Guardrails widget payload", () => {
    const parsed = normalizeMetaAdsSpendWidget({
      data: {
        metaConnected: true,
        adAccountName: "Zyoris Growth",
        activeCampaigns: 4,
        activeAdSets: 9,
        draftCampaigns: 2,
        metaSpend: 1250,
        currency: "USD",
        monthlySpendCap: 5000,
        monthlySpendUsed: 1850,
        dailySpendCap: 250,
        guardrailStatus: "OK",
        requiresApprovalAbove: 1000,
      },
    });
    assert.equal(parsed.metaConnected, true);
    assert.equal(parsed.adAccountName, "Zyoris Growth");
    assert.equal(parsed.activeAdSets, 9);
    assert.equal(parsed.monthlySpendCap, 5000);
    assert.equal(parsed.guardrailStatus, "OK");
  });

  it("normalizes AI Studio & Social Drafts widget payload", () => {
    const parsed = normalizeAiStudioSocialWidget({
      data: {
        aiCreditsUsed: 12,
        aiCreditsLimit: 50,
        aiCreditsRemaining: 38,
        assistantBriefsCount: 5,
        studioVariationsCount: 14,
        socialDraftsCount: 6,
        socialScheduledCount: 2,
        socialPublishedCount: 3,
        connectedSocialAccounts: 2,
        recentDrafts: [
          {
            id: "d-1",
            title: "Q4 Launch Post",
            platform: "LinkedIn",
            status: "DRAFT",
          },
        ],
      },
    });
    assert.equal(parsed.aiCreditsRemaining, 38);
    assert.equal(parsed.socialDraftsCount, 6);
    assert.equal(parsed.recentDrafts.length, 1);
    assert.equal(parsed.recentDrafts[0].platform, "LinkedIn");
  });

  it("normalizes Marketing Analytics & Attribution widget payload", () => {
    const parsed = normalizeMarketingAttributionWidget({
      data: {
        attributedRevenue: 42000,
        totalMarketingSpend: 8000,
        blendedRoi: 4.25,
        roas: 5.25,
        attributedLeads: 120,
        convertedDeals: 18,
        currency: "USD",
        periodLabel: "Last 30 days",
        freshnessStatus: "LIVE",
        topChannels: [
          { channel: "LinkedIn", spend: 3000, revenue: 21000, leads: 55, roi: 6 },
        ],
      },
    });
    assert.equal(parsed.attributedRevenue, 42000);
    assert.equal(parsed.blendedRoi, 4.25);
    assert.equal(parsed.topChannels[0].channel, "LinkedIn");
  });

  it("marks 404 / 501 / 503 / network failures as ENDPOINT_UNREACHABLE and 403 as FORBIDDEN", () => {
    const err404 = normalizeWidgetFetchError(
      { response: { status: 404 } },
      "/dashboard/widgets/marketing-meta-ads"
    );
    assert.equal(err404.kind, "ENDPOINT_UNREACHABLE");
    assert.equal(err404.title, "Backend endpoint not reachable");
    assert.equal(err404.endpoint, "/dashboard/widgets/marketing-meta-ads");

    const errNet = normalizeWidgetFetchError(
      { code: "ERR_NETWORK", message: "Network Error" },
      "/dashboard/widgets/marketing-ai-social"
    );
    assert.equal(errNet.kind, "ENDPOINT_UNREACHABLE");

    const err403 = normalizeWidgetFetchError(
      { response: { status: 403 } },
      "/dashboard/widgets/marketing-attribution"
    );
    assert.equal(err403.kind, "FORBIDDEN");
  });
});
