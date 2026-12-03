/**
 * marketing_analytics_attribution.test.ts
 *
 * Automated tests for Marketing Analytics & CRM Attribution:
 *   1. MVP Metric Glossary completeness (10 required metrics)
 *   2. Attribution extraction (UTM, campaignId, customFields, unlinked fallback)
 *   3. Edge cases: missing UTM, duplicate leads, offline conversions, delayed revenue, unlinked campaigns
 *   4. Honest unavailable states when ad platform / spend is missing
 *   5. Reconciliation of dashboard totals against source CRM/Deal records
 *
 * Runner: node --experimental-strip-types --test tests/marketing_analytics_attribution.test.ts
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  MARKETING_METRIC_GLOSSARY,
} from "../types/marketingAnalytics.ts";
import {
  buildMarketingAnalyticsSnapshot,
  deduplicateLeads,
  extractLeadAttribution,
  safeDivide,
} from "../lib/utils/marketingAttribution.ts";
import type { Campaign } from "../lib/api/marketingApi.ts";
import type { Lead } from "../types/leads.ts";
import type { Deal } from "../types/deals.ts";

const SAMPLE_CAMPAIGNS: Campaign[] = [
  {
    id: "camp-1",
    organizationId: "org-1",
    name: "Q4 Enterprise Meta",
    budget: 5000,
    spent: 2000,
    channel: "Facebook",
    startDate: "2026-11-01",
    endDate: "2026-12-31",
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-15T00:00:00Z",
  },
  {
    id: "camp-2",
    organizationId: "org-1",
    name: "Search Brand Google",
    budget: 3000,
    spent: 1000,
    channel: "Google Ads",
    startDate: "2026-11-01",
    endDate: "2026-12-31",
    status: "ACTIVE",
    createdAt: "2026-11-01T00:00:00Z",
    updatedAt: "2026-11-15T00:00:00Z",
  },
];

describe("Marketing Analytics & CRM Attribution", () => {
  it("defines all 10 MVP metrics in MARKETING_METRIC_GLOSSARY", () => {
    const keys = MARKETING_METRIC_GLOSSARY.map((m) => m.key);
    assert.deepEqual(keys, [
      "spend",
      "impressions",
      "clicks",
      "leads",
      "qualifiedLeads",
      "conversions",
      "revenue",
      "cpl",
      "cpa",
      "roas",
    ]);
  });

  it("preserves UTM and campaignId attribution and flags missing UTMs honestly", () => {
    const attributedLead: Lead = {
      id: "l-1",
      name: "Alice",
      email: "alice@acme.com",
      utm_source: "facebook",
      utm_medium: "paid_social",
      utm_campaign: "Q4 Enterprise Meta",
      campaignId: "camp-1",
    };

    const attr = extractLeadAttribution(attributedLead, SAMPLE_CAMPAIGNS);
    assert.equal(attr.isUnattributed, false);
    assert.equal(attr.campaignId, "camp-1");
    assert.equal(attr.campaign, "Q4 Enterprise Meta");
    assert.equal(attr.platform, "Facebook");
    assert.equal(attr.source, "facebook");
    assert.equal(attr.medium, "paid_social");

    const missingUtmLead: Lead = {
      id: "l-2",
      name: "Bob",
      email: "bob@example.com",
    };

    const unattr = extractLeadAttribution(missingUtmLead, SAMPLE_CAMPAIGNS);
    assert.equal(unattr.isUnattributed, true);
    assert.equal(unattr.campaignId, null);
    assert.equal(unattr.source, "Direct / Unattributed");
    assert.equal(unattr.campaign, "Unlinked Campaign");
  });

  it("deduplicates leads by email, phone, or externalId", () => {
    const leads: Lead[] = [
      { id: "l-1", name: "Alice", email: "Alice@Acme.com", phone: "+1 555-111-2222" },
      { id: "l-2", name: "Alice Dup Email", email: "alice@acme.com" },
      { id: "l-3", name: "Alice Dup Phone", phone: "15551112222" },
      { id: "l-4", name: "Charlie", email: "charlie@beta.io", externalId: "ext-99" },
      { id: "l-5", name: "Charlie Dup Ext", externalId: "ext-99" },
    ];

    const { uniqueLeads, duplicatesRemoved } = deduplicateLeads(leads);
    assert.equal(uniqueLeads.length, 2);
    assert.equal(duplicatesRemoved, 3);
  });

  it("returns null on safeDivide when denominator is 0 or null (never Infinity/NaN)", () => {
    assert.equal(safeDivide(1000, 0), null);
    assert.equal(safeDivide(1000, null), null);
    assert.equal(safeDivide(null, 5), null);
    assert.equal(safeDivide(1000, 4), 250);
  });

  it("reconciles dashboard totals, edge cases (delayed revenue, offline conversion, unlinked), and unavailable metrics", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");

    const leads: Lead[] = [
      // Lead 1: Attributed to camp-1, qualified, converted via WON deal inside 30d
      {
        id: "l-1",
        name: "Alice",
        email: "alice@acme.com",
        status: "QUALIFIED",
        utm_source: "facebook",
        utm_medium: "cpc",
        utm_campaign: "Q4 Enterprise Meta",
        campaignId: "camp-1",
        createdAt: "2026-11-20T10:00:00.000Z",
      },
      // Lead 2: Duplicate of Alice -> must be removed
      {
        id: "l-dup",
        name: "Alice Duplicate",
        email: "alice@acme.com",
        status: "NEW",
        campaignId: "camp-1",
        createdAt: "2026-11-21T10:00:00.000Z",
      },
      // Lead 3: Delayed revenue — created 60 days ago (outside 30d), deal won inside 30d
      {
        id: "l-3",
        name: "Delayed Deal Lead",
        email: "delayed@corp.com",
        status: "CLOSED",
        utm_source: "google",
        utm_medium: "cpc",
        utm_campaign: "Search Brand Google",
        campaignId: "camp-2",
        createdAt: "2026-10-01T10:00:00.000Z",
      },
      // Lead 4: Offline / Missing UTM lead
      {
        id: "l-4",
        name: "Offline Bob",
        email: "bob@offline.com",
        source: "Cold Call",
        status: "CLOSED",
        createdAt: "2026-11-25T10:00:00.000Z",
      },
    ];

    const deals: Deal[] = [
      {
        dealId: "d-1",
        externalId: null,
        leadId: "l-1",
        name: "Acme Annual",
        stage: "WON",
        amount: 6000,
        currency: "USD",
        conversionProbability: 1,
        closeDate: "2026-11-28T00:00:00.000Z",
        createdAt: "2026-11-22T00:00:00.000Z",
        updatedAt: "2026-11-28T00:00:00.000Z",
      },
      {
        dealId: "d-2",
        externalId: null,
        leadId: "l-3",
        name: "Delayed Corp Deal",
        stage: "WON",
        amount: 3000,
        currency: "USD",
        conversionProbability: 1,
        closeDate: "2026-11-29T00:00:00.000Z",
        createdAt: "2026-10-05T00:00:00.000Z",
        updatedAt: "2026-11-29T00:00:00.000Z",
      },
    ];

    const snapshot = buildMarketingAnalyticsSnapshot({
      campaigns: SAMPLE_CAMPAIGNS,
      leads,
      deals,
      metaAccountInsights: null, // Simulate Meta Ads disconnected
      filters: { datePreset: "30d", channel: "ALL", campaignId: "ALL" },
      freshness: [],
      now,
    });

    // Edge cases
    assert.equal(snapshot.edgeCases.duplicateLeadsRemoved, 1);
    assert.equal(snapshot.edgeCases.delayedRevenueCount, 1);
    assert.equal(snapshot.edgeCases.missingUtmCount, 1);
    assert.equal(snapshot.edgeCases.offlineConversionsCount, 1);
    assert.equal(snapshot.edgeCases.unlinkedCampaignsCount, 1);

    // Overview metrics
    // Leads in 30d: l-1 + l-4 = 2 (l-dup removed, l-3 was created 60d ago)
    assert.equal(snapshot.overview.leads.value, 2);
    assert.equal(snapshot.overview.qualifiedLeads.value, 2);
    // Conversions: l-1 (d-1), l-3 (d-2 delayed), l-4 (CLOSED) = 3
    assert.equal(snapshot.overview.conversions.value, 3);
    // Revenue: 6000 + 3000 = 9000
    assert.equal(snapshot.overview.revenue.value, 9000);
    // Spend: 2000 + 1000 = 3000
    assert.equal(snapshot.overview.spend.value, 3000);
    // Derived ratios
    assert.equal(snapshot.overview.cpl.value, 1500); // 3000 / 2
    assert.equal(snapshot.overview.cpa.value, 1000); // 3000 / 3
    assert.equal(snapshot.overview.roas.value, 3); // 9000 / 3000

    // Unavailable metrics when Meta Ads is not connected
    assert.equal(snapshot.overview.impressions.availability, "unavailable");
    assert.equal(snapshot.overview.impressions.value, null);
    assert.equal(snapshot.overview.clicks.availability, "unavailable");
    assert.equal(snapshot.overview.clicks.value, null);

    // Reconcile total revenue against reconciliation source records
    const reconciledRevenue = snapshot.reconciliation.reduce((sum, r) => sum + r.revenue, 0);
    assert.equal(reconciledRevenue, snapshot.overview.revenue.value);
  });
});
