import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatWeeklyBriefingPeriod,
  normalizeWeeklyBriefing,
} from "../lib/utils/weeklyBriefing.ts";

describe("Weekly AI Briefing normalization", () => {
  it("formats object period { from, to, days } into a readable string", () => {
    const formatted = formatWeeklyBriefingPeriod({
      from: "2026-12-14T00:00:00.000Z",
      to: "2026-12-21T00:00:00.000Z",
      days: 7,
    });
    assert.equal(typeof formatted, "string");
    assert.equal(formatted, "Dec 14 – Dec 21, 2026");
  });

  it("handles cross-year periods, days-only periods, and string periods", () => {
    assert.equal(
      formatWeeklyBriefingPeriod({
        from: "2026-12-28T00:00:00.000Z",
        to: "2027-01-04T00:00:00.000Z",
        days: 7,
      }),
      "Dec 28, 2026 – Jan 4, 2027"
    );
    assert.equal(formatWeeklyBriefingPeriod({ days: 7 }), "Last 7 days");
    assert.equal(formatWeeklyBriefingPeriod("Last 7 days"), "Last 7 days");
    assert.equal(formatWeeklyBriefingPeriod(null), undefined);
  });

  it("normalizes /dashboard/briefing?weekly=true response without leaking non-string period", () => {
    const normalized = normalizeWeeklyBriefing({
      data: {
        summary: "Strong pipeline momentum this week.",
        keyAchievements: ["Closed 4 enterprise deals"],
        strategicPriorities: ["Follow up with 12 warm leads"],
        criticalRisks: ["2 deals stalled in legal review"],
        kpis: {
          period: {
            from: "2026-12-14T00:00:00.000Z",
            to: "2026-12-21T00:00:00.000Z",
            days: 7,
          },
          newLeads: 18,
          dealsWon: 4,
          revenueGenerated: 450000,
          teamPerformance: [
            { userId: "u1", name: "Aarav", dealsWon: 1, leadsAssigned: 5 },
            { userId: "u2", name: "Priya", dealsWon: 3, leadsAssigned: 7 },
          ],
        },
        fallback: false,
      },
    });

    assert.equal(normalized.period, "Dec 14 – Dec 21, 2026");
    assert.equal(normalized.leadsCreated, 18);
    assert.equal(normalized.dealsClosed, 4);
    assert.equal(normalized.revenueGenerated, 450000);
    assert.equal(normalized.topPerformer, "Priya");
    assert.deepEqual(normalized.highlights, [
      "Strong pipeline momentum this week.",
      "Closed 4 enterprise deals",
    ]);
    assert.deepEqual(normalized.keyInsights, [
      "Follow up with 12 warm leads",
      "2 deals stalled in legal review",
    ]);
  });

  it("handles zero KPIs, empty payloads, and unexpected object items safely", () => {
    const normalized = normalizeWeeklyBriefing({
      kpis: {
        period: { from: "2026-12-14", to: "2026-12-21", days: 7 },
        newLeads: 0,
        dealsWon: 0,
        revenueGenerated: 0,
      },
      highlights: [{ text: "Object bullet" }, "Plain bullet", null],
      topPerformer: { name: "Rohan" },
    });

    assert.equal(typeof normalized.period, "string");
    assert.equal(normalized.leadsCreated, 0);
    assert.equal(normalized.dealsClosed, 0);
    assert.equal(normalized.revenueGenerated, 0);
    assert.equal(normalized.topPerformer, "Rohan");
    assert.deepEqual(normalized.highlights, ["Object bullet", "Plain bullet"]);

    const empty = normalizeWeeklyBriefing(undefined);
    assert.equal(empty.period, undefined);
    assert.deepEqual(empty.highlights, []);
    assert.deepEqual(empty.keyInsights, []);
  });
});
