import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  createMetaAdsIdempotencyKey,
  formatMetaBudgetLabel,
  formatMetaCurrency,
  formatMetaMetricNumber,
  formatMetaObjective,
  formatMetaPercentage,
  getMetaStatusPresentation,
  normalizeMetaAdsError,
  validateBudgetPrecision,
  validateCustomDateRange,
  validateMetaCampaignForm,
} from "../lib/utils/metaAdsFormatters.ts";

describe("Meta Ads Part 2 Stage B — Formatters, Validation & Error Normalization", () => {
  it("preserves null/unavailable metrics as em-dash while formatting genuine zero values accurately", () => {
    assert.equal(formatMetaMetricNumber(null), "—");
    assert.equal(formatMetaMetricNumber(undefined), "—");
    assert.equal(formatMetaMetricNumber(0), "0");
    assert.equal(formatMetaMetricNumber(1250), "1,250");

    assert.equal(formatMetaCurrency(null, "USD"), "—");
    assert.equal(formatMetaCurrency(undefined, "USD"), "—");
    assert.equal(formatMetaCurrency(0, "USD"), "$0.00");
    assert.equal(formatMetaCurrency(45.5, "USD"), "$45.50");
    assert.equal(formatMetaCurrency(5000, "JPY"), "¥5,000");

    assert.equal(formatMetaPercentage(null), "—");
    assert.equal(formatMetaPercentage(0), "0.00%");
    assert.equal(formatMetaPercentage(2.345), "2.35%");
  });

  it("formats ODAX objectives, budgets, and distinguishes configured vs effective delivery status", () => {
    assert.equal(formatMetaObjective("OUTCOME_LEADS"), "Leads");
    assert.equal(formatMetaObjective("OUTCOME_SALES"), "Sales");
    assert.equal(formatMetaObjective(null), "—");

    assert.deepEqual(
      formatMetaBudgetLabel({ dailyBudget: 50, lifetimeBudget: null, currency: "USD" }),
      { amount: "$50.00", cadence: "Daily" }
    );
    assert.deepEqual(
      formatMetaBudgetLabel({ dailyBudget: null, lifetimeBudget: 1000, currency: "USD" }),
      { amount: "$1,000.00", cadence: "Lifetime" }
    );
    assert.deepEqual(
      formatMetaBudgetLabel({ dailyBudget: null, lifetimeBudget: null, currency: "USD" }),
      { amount: "—", cadence: null }
    );

    assert.equal(getMetaStatusPresentation("PENDING_BILLING_INFO").label, "Pending Billing");
    assert.equal(getMetaStatusPresentation("DISAPPROVED").label, "Rejected");
    assert.equal(getMetaStatusPresentation("CAMPAIGN_PAUSED").label, "Campaign Paused");
  });

  it("validates custom Meta Insights date ranges cleanly", () => {
    assert.equal(validateCustomDateRange("2026-11-01", "2026-11-28"), null);
    assert.match(validateCustomDateRange("2026-11-28", "2026-11-01")!, /on or before/i);
    assert.match(validateCustomDateRange("", "2026-11-28")!, /both start and end/i);
    assert.match(validateCustomDateRange("2020-01-01", "2020-01-10")!, /37 months/i);
  });

  it("normalizes backend Meta Ads auth, permission, unselected-account, and rate-limit errors cleanly", () => {
    const expiredErr = normalizeMetaAdsError({
      response: {
        status: 401,
        data: {
          message: "Meta Ads access token has expired.",
          details: { reconnectRequired: true },
        },
      },
    });
    assert.equal(expiredErr.reconnectRequired, true);
    assert.equal(expiredErr.statusCode, 401);

    const noAccountErr = normalizeMetaAdsError({
      response: {
        status: 400,
        data: {
          message: "No Meta Ad Account is selected for this integration.",
          details: { code: "AD_ACCOUNT_NOT_SELECTED" },
        },
      },
    });
    assert.equal(noAccountErr.adAccountNotSelected, true);

    const permErr = normalizeMetaAdsError({
      response: {
        status: 403,
        data: {
          message: "Meta Ads lacks required permissions (ads_read).",
          details: { missingPermissions: ["ads_read"], reconnectRequired: true },
        },
      },
    });
    assert.deepEqual(permErr.missingPermissions, ["ads_read"]);
    assert.equal(permErr.reconnectRequired, true);

    const rateErr = normalizeMetaAdsError({
      response: { status: 429, data: { message: "Rate limit exceeded" } },
    });
    assert.equal(rateErr.retryable, true);
  });
});

describe("Meta Ads Part 2 Stage B — Marketing UI & Backend API Boundary Contracts", () => {
  const root = process.cwd();
  const marketingPageSrc = fs.readFileSync(
    path.join(root, "app", "(dashboard)", "marketing", "page.tsx"),
    "utf8"
  );
  const metaAdsApiSrc = fs.readFileSync(
    path.join(root, "lib", "api", "metaAdsApi.ts"),
    "utf8"
  );
  const managerTabSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsManagerTab.tsx"),
    "utf8"
  );
  const bannersSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsStatusBanners.tsx"),
    "utf8"
  );
  const tableSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsCampaignTable.tsx"),
    "utf8"
  );
  const insightsSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsInsightsPanel.tsx"),
    "utf8"
  );
  const drawerSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsCampaignDetailsDrawer.tsx"),
    "utf8"
  );
  const permissionPanelSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsPermissionPanel.tsx"),
    "utf8"
  );
  const formModalSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsCampaignFormModal.tsx"),
    "utf8"
  );
  const draftsPanelSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsDraftsPanel.tsx"),
    "utf8"
  );
  const mutationModalSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsCampaignMutationModal.tsx"),
    "utf8"
  );
  const providerCallbackSrc = fs.readFileSync(
    path.join(root, "app", "(dashboard)", "integrations", "callback", "[provider]", "page.tsx"),
    "utf8"
  );
  const genericCallbackSrc = fs.readFileSync(
    path.join(root, "app", "(dashboard)", "integrations", "callback", "page.tsx"),
    "utf8"
  );

  it("integrates Meta Ads as a dedicated tab inside existing /marketing without mixing local DB campaign creation", () => {
    assert.match(marketingPageSrc, /"meta-ads"/);
    assert.match(marketingPageSrc, /MetaAdsManagerTab/);
    assert.match(marketingPageSrc, /activeTab === "campaigns" && \(/);
  });

  it("routes all Meta Ads calls strictly through backend /api/v1/integrations endpoints and never calls graph.facebook.com", () => {
    for (const src of [
      metaAdsApiSrc,
      managerTabSrc,
      tableSrc,
      insightsSrc,
      drawerSrc,
      bannersSrc,
      permissionPanelSrc,
      formModalSrc,
      draftsPanelSrc,
      mutationModalSrc,
    ]) {
      assert.doesNotMatch(src, /graph\.facebook\.com/);
    }
    assert.match(metaAdsApiSrc, /\/api\/v1\/integrations\/.*\/meta-ads\/campaigns/);
    assert.match(metaAdsApiSrc, /\/api\/v1\/integrations\/.*\/meta-ads\/insights/);
    assert.match(metaAdsApiSrc, /\/api\/v1\/integrations\/.*\/meta-ads\/permissions/);
    assert.match(metaAdsApiSrc, /\/api\/v1\/integrations\/.*\/meta-ads\/authorize-management/);
  });

  it("covers disconnected, no-account, expired, missing-permission, unknown/issue billing, pagination, and date filters while excluding Ad Set/Creative/Ad creation", () => {
    assert.match(managerTabSrc, /MetaAdsAccountModal/);
    assert.match(bannersSrc, /Meta Ads Is Not Connected/);
    assert.match(bannersSrc, /No Meta Ad Account Selected/);
    assert.match(bannersSrc, /Meta Ads Reauthorization Required/);
    assert.match(bannersSrc, /Missing Required Meta Permission/);
    assert.match(bannersSrc, /Billing Readiness Unknown/);
    assert.match(bannersSrc, /Billing Action Required/);
    assert.match(tableSrc, /Configured/);
    assert.match(tableSrc, /Effective Status/);
    assert.match(tableSrc, /hasPreviousPage/);
    assert.match(tableSrc, /hasNextPage/);
    assert.match(insightsSrc, /META_DATE_PRESET_OPTIONS/);
    assert.match(insightsSrc, /Custom Date Range/);
    assert.match(drawerSrc, /Effective Delivery Status/);
    assert.match(drawerSrc, /Daily Campaign Performance/);

    // Stage E scope guard: drafts and campaign-level writes exist, while Ad Set / Creative / Ad endpoints remain excluded
    const combinedUi =
      managerTabSrc +
      tableSrc +
      drawerSrc +
      permissionPanelSrc +
      formModalSrc +
      draftsPanelSrc +
      mutationModalSrc +
      metaAdsApiSrc;
    assert.doesNotMatch(combinedUi, /\/meta-ads\/.*\/adsets\b/);
    assert.doesNotMatch(combinedUi, /\/meta-ads\/.*\/adcreatives\b/);
    assert.doesNotMatch(combinedUi, /\/meta-ads\/.*\/ads\b/);
  });
});

describe("Meta Ads Part 2 Stage C — On-Demand Permission Upgrade & Callback Contracts", () => {
  const root = process.cwd();
  const managerTabSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsManagerTab.tsx"),
    "utf8"
  );
  const permissionPanelSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsPermissionPanel.tsx"),
    "utf8"
  );
  const providerCallbackSrc = fs.readFileSync(
    path.join(root, "app", "(dashboard)", "integrations", "callback", "[provider]", "page.tsx"),
    "utf8"
  );
  const genericCallbackSrc = fs.readFileSync(
    path.join(root, "app", "(dashboard)", "integrations", "callback", "page.tsx"),
    "utf8"
  );

  it("displays separate read and write permission statuses, explains Meta authorization, and exposes Enable Campaign Management safely", () => {
    assert.match(permissionPanelSrc, /Read Access \(`ads_read`\)/);
    assert.match(permissionPanelSrc, /Campaign Management \(`ads_management`\)/);
    assert.match(permissionPanelSrc, /Enable Campaign Management/);
    assert.match(permissionPanelSrc, /Retry Campaign Management Authorization/);
    assert.match(permissionPanelSrc, /Meta will ask you to authorize additional/);
    assert.match(permissionPanelSrc, /auth_type=rerequest/);
    assert.match(permissionPanelSrc, /canUpdateIntegration/);
    assert.match(permissionPanelSrc, /!canManageCampaigns && !isAuthBlocked && canUpdateIntegration/);
  });

  it("verifies permissions live against backend after OAuth redirect instead of trusting URL parameters", () => {
    assert.match(managerTabSrc, /getMetaAdsPermissionsApi/);
    assert.match(managerTabSrc, /authorizeMetaAdsManagementApi/);
    assert.match(managerTabSrc, /loadIntegrationContext\(Boolean\(hasUpgradeOutcome\)\)/);
    assert.match(managerTabSrc, /window\.history\.replaceState/);
    assert.match(managerTabSrc, /returnTo: "\/marketing\?tab=meta-ads"/);
  });

  it("handles granted, declined, missing, expired, cancelled, and safe relative returnTo in both callback pages", () => {
    for (const cbSrc of [providerCallbackSrc, genericCallbackSrc]) {
      assert.match(cbSrc, /resolveSafeReturnDestination/);
      assert.match(cbSrc, /Campaign Management Not Granted/);
      assert.match(cbSrc, /Campaign Management Authorized!/);
      assert.match(cbSrc, /upgradeStatus === "declined"/);
      assert.match(cbSrc, /upgradeStatus === "expired"/);
      assert.match(cbSrc, /upgradeStatus === "missing_permission"/);
      assert.match(cbSrc, /trimmed\.startsWith\("\/\/"\)/);
    }
  });
});

describe("Meta Ads Part 2 Stage E — Draft CRUD, PAUSED Campaign Creation, Mutations & RBAC Contracts", () => {
  const root = process.cwd();
  const metaAdsApiSrc = fs.readFileSync(
    path.join(root, "lib", "api", "metaAdsApi.ts"),
    "utf8"
  );
  const managerTabSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsManagerTab.tsx"),
    "utf8"
  );
  const draftsPanelSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsDraftsPanel.tsx"),
    "utf8"
  );
  const formModalSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsCampaignFormModal.tsx"),
    "utf8"
  );
  const mutationModalSrc = fs.readFileSync(
    path.join(root, "components", "marketing", "meta-ads", "MetaAdsCampaignMutationModal.tsx"),
    "utf8"
  );

  it("validates campaign budgets across 2-decimal, zero-decimal (JPY), and 3-decimal (KWD) currencies", () => {
    assert.equal(validateBudgetPrecision(50, "USD"), null);
    assert.equal(validateBudgetPrecision(49.95, "INR"), null);
    assert.match(validateBudgetPrecision(49.955, "USD")!, /at most 2 decimal/i);
    assert.equal(validateBudgetPrecision(5000, "JPY"), null);
    assert.match(validateBudgetPrecision(50.5, "JPY")!, /at most 0 decimal/i);
    assert.equal(validateBudgetPrecision(10.125, "KWD"), null);
    assert.match(validateBudgetPrecision(0, "USD")!, /greater than zero/i);
    assert.match(validateBudgetPrecision(-5, "USD")!, /greater than zero/i);
  });

  it("validates campaign & draft form rules matching Stage D backend schemas", () => {
    const baseValid = {
      name: "Holiday Brand Awareness",
      objective: "OUTCOME_AWARENESS" as const,
      buyingType: "AUCTION" as const,
      specialAdCategories: ["NONE" as const],
      budgetMode: "CAMPAIGN_DAILY" as const,
      dailyBudgetText: "100",
      lifetimeBudgetText: "",
      isAdsetBudgetSharingEnabled: false,
      startTime: "",
      stopTime: "",
      notes: "",
    };
    assert.equal(validateMetaCampaignForm(baseValid, "USD"), null);
    assert.match(validateMetaCampaignForm({ ...baseValid, name: "   " }, "USD")!, /required/i);
    assert.match(
      validateMetaCampaignForm(
        { ...baseValid, specialAdCategories: ["NONE", "HOUSING"] },
        "USD"
      )!,
      /combine 'NONE'/i
    );
    assert.match(
      validateMetaCampaignForm({ ...baseValid, dailyBudgetText: "" }, "USD")!,
      /Daily budget is required/i
    );
    assert.match(
      validateMetaCampaignForm(
        { ...baseValid, budgetMode: "CAMPAIGN_LIFETIME", lifetimeBudgetText: "" },
        "USD"
      )!,
      /Lifetime budget is required/i
    );
    assert.match(
      validateMetaCampaignForm(
        {
          ...baseValid,
          startTime: "2026-12-05T10:00:00Z",
          stopTime: "2026-12-01T10:00:00Z",
        },
        "USD"
      )!,
      /strictly later/i
    );

    const key = createMetaAdsIdempotencyKey("meta_create");
    assert.match(key, /^meta_create_/);
  });

  it("normalizes Stage D write errors including 400 validation issues, 403 upgradeRequired, billing issues, restricted accounts, and 409 conflicts", () => {
    const valErr = normalizeMetaAdsError({
      response: {
        status: 400,
        data: {
          message: "Invalid payload",
          details: { issues: [{ path: "dailyBudget", message: "must be positive" }] },
        },
      },
    });
    assert.match(valErr.message, /dailyBudget: must be positive/);

    const upgradeErr = normalizeMetaAdsError({
      response: {
        status: 403,
        data: {
          message: "Campaign management permission (ads_management) is required.",
          details: { upgradeRequired: true, missingPermissions: ["ads_management"] },
        },
      },
    });
    assert.equal(upgradeErr.upgradeRequired, true);
    assert.equal(upgradeErr.reconnectRequired, false);

    const billingErr = normalizeMetaAdsError({
      response: {
        status: 403,
        data: { code: "BILLING_ISSUE", message: "Ad account has a billing issue." },
      },
    });
    assert.equal(billingErr.billingIssue, true);

    const restrictedErr = normalizeMetaAdsError({
      response: {
        status: 403,
        data: {
          code: "AD_ACCOUNT_RESTRICTED",
          message: "Ad account is disabled.",
        },
      },
    });
    assert.equal(restrictedErr.accountRestricted, true);

    const conflictErr = normalizeMetaAdsError({
      response: {
        status: 409,
        data: { message: "Maximum local draft limit reached." },
      },
    });
    assert.equal(conflictErr.isConflict, true);
  });

  it("wires all Stage D draft, PAUSED campaign create, publish, pause, and budget endpoints with Idempotency-Key support", () => {
    assert.match(metaAdsApiSrc, /\/meta-ads\/drafts/);
    assert.match(metaAdsApiSrc, /\/meta-ads\/campaigns\/.*\/publish/);
    assert.match(metaAdsApiSrc, /\/meta-ads\/campaigns\/.*\/pause/);
    assert.match(metaAdsApiSrc, /\/meta-ads\/campaigns\/.*\/budget/);
    assert.match(metaAdsApiSrc, /"Idempotency-Key"/);
  });

  it("enforces PAUSED campaign creation, explicit confirmations, delete confirmation, and honest readiness notices", () => {
    assert.match(formModalSrc, /status: "PAUSED"/);
    assert.match(formModalSrc, /Creating a Meta campaign does not create or deliver advertisements/);
    assert.match(formModalSrc, /deliveryReadiness\.explanation/);
    assert.match(formModalSrc, /missingHierarchyObjects/);

    assert.match(draftsPanelSrc, /Confirm Delete/);
    assert.match(draftsPanelSrc, /Delete Local Draft\?/);
    assert.match(draftsPanelSrc, /Maximum local draft limit/);

    assert.match(mutationModalSrc, /confirmPublish: true/);
    assert.match(mutationModalSrc, /confirmAction: true/);
    assert.match(mutationModalSrc, /publishBlockedByAccount/);
    assert.match(mutationModalSrc, /deliveryStatus\.summary/);
    assert.match(mutationModalSrc, /deliveryStatus\.adHierarchyNotice/);
  });

  it("enforces Stage D RBAC permissions independently of integrations.update for campaign and draft actions", () => {
    assert.match(managerTabSrc, /hasPermission\("campaigns\.view"\)/);
    assert.match(managerTabSrc, /hasPermission\("campaigns\.create"\)/);
    assert.match(managerTabSrc, /hasPermission\("campaigns\.update"\)/);
    assert.match(managerTabSrc, /hasPermission\("campaigns\.delete"\)/);
    assert.match(managerTabSrc, /canCreateCampaigns &&/);
    assert.match(managerTabSrc, /canUpdateCampaigns=\{canUpdateCampaigns\}/);
    assert.match(managerTabSrc, /canDeleteDraft=\{canDeleteDrafts\}/);
    // integrations.update remains gated solely for ad-account switcher and OAuth upgrade CTA
    assert.match(managerTabSrc, /canUpdateIntegration=\{integrationPerms\.canUpdate\}/);
  });
});

