import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALL_TOUR_FEATURES,
  TOUR_TRACKS,
  buildTourStepsForTrack,
  getTrackById,
} from "../constants/tourData.ts";
import { isOnTourRoute, splitTourRoute } from "../components/tour/tourNavigation.ts";

const MARKETING_TABS = [
  "overview",
  "campaigns",
  "analytics",
  "social",
  "meta-ads",
  "assistant",
  "studio",
  "drafts",
  "settings",
];

const marketingPage = readFileSync(
  new URL("../app/(dashboard)/marketing/page.tsx", import.meta.url),
  "utf8"
);
const integrationsPage = readFileSync(
  new URL("../app/(dashboard)/integrations/page.tsx", import.meta.url),
  "utf8"
);
const guideModal = readFileSync(
  new URL("../components/tour/FeatureGuideModal.tsx", import.meta.url),
  "utf8"
);
const tourIcons = readFileSync(
  new URL("../components/tour/tourIcons.tsx", import.meta.url),
  "utf8"
);

describe("Platform tour data integrity", () => {
  it("has unique feature ids", () => {
    const ids = ALL_TOUR_FEATURES.map((f) => f.id);
    assert.equal(new Set(ids).size, ids.length, "duplicate feature ids");
  });

  it("has no duplicate feature titles", () => {
    const titles = ALL_TOUR_FEATURES.map((f) => f.title.toLowerCase());
    assert.equal(new Set(titles).size, titles.length, "duplicate feature titles");
  });

  it("resolves every track step and derives stepCount from the step list", () => {
    const featureIds = new Set(ALL_TOUR_FEATURES.map((f) => f.id));
    for (const track of TOUR_TRACKS) {
      for (const id of track.stepIds) {
        assert.ok(featureIds.has(id), `track ${track.id} references unknown step ${id}`);
      }
      assert.equal(track.stepCount, track.stepIds.length, `${track.id} stepCount`);
      assert.equal(buildTourStepsForTrack(track.id).length, track.stepCount, `${track.id} built steps`);
    }
  });

  it("keeps the existing tracks and adds the new ones", () => {
    for (const id of ["quickstart", "crm", "communications", "business", "platform", "agentic", "dashboards", "full"]) {
      assert.ok(getTrackById(id), `existing track ${id} missing`);
    }
    for (const id of ["marketing", "marketing-ai", "social-accounts", "integrations"]) {
      assert.ok(getTrackById(id), `new track ${id} missing`);
    }
    assert.equal(getTrackById("full")!.stepCount, ALL_TOUR_FEATURES.length);
  });

  it("only uses categories listed in the guide's category bar", () => {
    for (const f of ALL_TOUR_FEATURES) {
      assert.ok(guideModal.includes(`"${f.category}"`), `${f.id}: category ${f.category} not in modal`);
    }
  });

  it("only uses icons registered in the tour icon map", () => {
    const names = new Set([
      ...ALL_TOUR_FEATURES.map((f) => f.iconName),
      ...TOUR_TRACKS.map((t) => t.iconName),
    ]);
    for (const name of names) {
      assert.match(tourIcons, new RegExp(`^\\s+${name},$`, "m"), `icon ${name} not registered`);
    }
  });
});

describe("Marketing & Integrations tour coverage", () => {
  it("documents every Marketing tab with a matching deep link and spotlight target", () => {
    for (const tab of MARKETING_TABS) {
      const feature = ALL_TOUR_FEATURES.find((f) => f.route === `/marketing?tab=${tab}`);
      assert.ok(feature, `no tour entry for Marketing tab ${tab}`);
      assert.equal(feature!.category, "Marketing & Growth");
      assert.equal(feature!.targetSelector, `[data-tour="marketing-tab-${tab}"]`);
      assert.ok(marketingPage.includes(`id: "${tab}"`), `Marketing page has no ${tab} tab`);
    }
    assert.ok(
      marketingPage.includes("data-tour={`marketing-tab-${tab.id}`}"),
      "Marketing tab buttons are missing data-tour anchors"
    );
  });

  it("points Integrations spotlight targets at anchors that exist on the page", () => {
    const integrationFeatures = ALL_TOUR_FEATURES.filter((f) => f.category === "Integrations");
    assert.ok(integrationFeatures.length >= 10);
    for (const f of integrationFeatures) {
      const match = f.targetSelector?.match(/^\[data-tour="([^"]+)"\]$/);
      if (match) {
        assert.ok(integrationsPage.includes(`data-tour="${match[1]}"`), `${f.id}: anchor ${match[1]} missing`);
      }
    }
  });

  it("no longer advertises connectors that are not in the catalog", () => {
    const hub = ALL_TOUR_FEATURES.find((f) => f.id === "integrations")!;
    const text = [hub.summary, hub.description, ...hub.capabilities].join(" ");
    for (const name of ["Jira", "Twilio", "SendGrid"]) {
      assert.ok(!text.includes(name), `integrations entry still mentions ${name}`);
    }
    assert.ok(text.includes("Meta Social"));
  });

  it("makes the new features searchable by the same fields the guide searches", () => {
    const search = (q: string) =>
      ALL_TOUR_FEATURES.filter((f) =>
        [f.title, f.summary, f.description, f.category, f.route ?? "", ...f.capabilities, ...f.proTips]
          .some((v) => v.toLowerCase().includes(q))
      ).map((f) => f.id);
    assert.ok(search("instagram").includes("marketing-social"));
    assert.ok(search("content studio").includes("marketing-content-studio"));
    assert.ok(search("/marketing?tab=meta-ads").includes("marketing-meta-ads"));
    assert.ok(search("zoho").includes("integrations-zoho"));
    assert.ok(search("webhook").includes("integrations-monitoring"));
  });
});

describe("Tour route helpers", () => {
  it("splits routes with and without a query", () => {
    assert.deepEqual(splitTourRoute("/marketing?tab=social"), { path: "/marketing", query: "tab=social" });
    assert.deepEqual(splitTourRoute("/integrations"), { path: "/integrations", query: "" });
  });

  it("matches plain routes on pathname alone", () => {
    assert.equal(isOnTourRoute("/integrations", "/integrations"), true);
    assert.equal(isOnTourRoute("/integrations", "/marketing"), false);
    assert.equal(isOnTourRoute(undefined, "/marketing"), false);
  });
});
