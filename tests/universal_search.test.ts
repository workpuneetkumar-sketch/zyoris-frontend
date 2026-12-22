import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ENTITY_LABELS,
  MODULE_LABELS,
  MODULE_ORDER,
  findHighlightParts,
  groupResultsByModule,
  isSafeInternalRoute,
  type SearchResultItem,
} from "../lib/search/universalSearchHelpers.ts";
import {
  PLATFORM_NAVIGATION_REGISTRY,
  searchPlatformNavigation,
} from "../lib/search/platformNavigationRegistry.ts";

const ROOT = process.cwd();

const adminAccess = {
  isAdmin: true,
  hasAnyPermission: () => true,
};

test("1. defines all 10 modules and all 48 entity labels", () => {
  assert.equal(MODULE_ORDER.length, 10);
  assert.equal(Object.keys(MODULE_LABELS).length, 10);
  assert.equal(Object.keys(ENTITY_LABELS).length, 48);
  assert.ok(PLATFORM_NAVIGATION_REGISTRY.length >= 60);
});

test("2. Layer A returns verified relevant results for all 5 required queries", () => {
  const intHits = searchPlatformNavigation("integration", adminAccess);
  assert.ok(intHits.some((h) => h.entry.route === "/integrations"));

  const rzpHits = searchPlatformNavigation("razorpay", adminAccess);
  assert.ok(rzpHits.some((h) => h.entry.route === "/integrations/razorpay"));
  assert.ok(rzpHits.some((h) => h.entry.route === "/finance?tab=razorpay"));

  const slackHits = searchPlatformNavigation("slack", adminAccess);
  assert.ok(slackHits.some((h) => h.entry.route === "/integrations/slack"));

  const leadHits = searchPlatformNavigation("leads", adminAccess);
  assert.ok(leadHits.some((h) => h.entry.route === "/leads"));

  const dealHits = searchPlatformNavigation("deals", adminAccess);
  assert.ok(dealHits.some((h) => h.entry.route === "/deals"));
});

test("3. Layer A enforces RBAC permission filtering and adminOnly gates", () => {
  const restrictedAccess = {
    isAdmin: false,
    hasAnyPermission: (perms: readonly string[]) => perms.includes("leads.view"),
  };

  const leadHits = searchPlatformNavigation("leads", restrictedAccess);
  assert.ok(leadHits.some((h) => h.entry.route === "/leads"));

  const adminHits = searchPlatformNavigation("admin", restrictedAccess);
  assert.equal(adminHits.some((h) => h.entry.route === "/admin"), false);

  const financeHits = searchPlatformNavigation("razorpay", restrictedAccess);
  assert.equal(financeHits.length, 0);
});

test("4. every navigation registry route passes isSafeInternalRoute()", () => {
  for (const entry of PLATFORM_NAVIGATION_REGISTRY) {
    assert.equal(
      isSafeInternalRoute(entry.route),
      true,
      `Unsafe or unallowlisted route: ${entry.route} (${entry.id})`
    );
  }
});

test("5. isSafeInternalRoute blocks external URLs, protocol-relative paths, and schemes", () => {
  assert.equal(isSafeInternalRoute("https://evil.com/leads/1"), false);
  assert.equal(isSafeInternalRoute("//evil.com/leads/1"), false);
  assert.equal(isSafeInternalRoute("javascript:alert(1)"), false);
  assert.equal(isSafeInternalRoute("data:text/html,hi"), false);
  assert.equal(isSafeInternalRoute("/unknown-prefix/1"), false);
  assert.equal(isSafeInternalRoute(""), false);
  assert.equal(isSafeInternalRoute(null), false);
});

test("6. groupResultsByModule groups results deterministically by module", () => {
  const sample: SearchResultItem[] = [
    { id: "1", entityType: "invoice", module: "finance", title: "Inv 1", subtitle: null, snippet: null, matchedField: "clientName", route: "/payment/1", score: 80 },
    { id: "2", entityType: "lead", module: "crm", title: "Acme", subtitle: null, snippet: null, matchedField: "name", route: "/leads/2", score: 95 },
    { id: "3", entityType: "deal", module: "crm", title: "Acme Deal", subtitle: null, snippet: null, matchedField: "name", route: "/deals/3", score: 90 },
  ];
  const groups = groupResultsByModule(sample);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].module, "crm");
  assert.equal(groups[0].items.length, 2);
  assert.equal(groups[1].module, "finance");
  assert.equal(groups[1].items.length, 1);
});

test("7. findHighlightParts highlights case-insensitively without HTML injection", () => {
  const parts = findHighlightParts("Hello <Acme> Corp acme", "acme");
  assert.equal(parts.filter((p) => p.match).length, 2);
  assert.equal(parts.map((p) => p.text).join(""), "Hello <Acme> Corp acme");
});

test("8. UniversalSearch renders an anchored inline dropdown (no portal/modal/backdrop) with debounce, AbortController, outside-click close, and 404 fallback", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "components/search/UniversalSearch.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(src, /createPortal/);
  assert.doesNotMatch(src, /fixed inset-0/);
  assert.match(src, /absolute top-full left-0/);
  assert.match(src, /handleClickOutside/);
  assert.match(src, /DEBOUNCE_MS\s*=\s*250/);
  assert.match(src, /MIN_QUERY_LENGTH\s*=\s*2/);
  assert.match(src, /new AbortController\(\)/);
  assert.match(src, /status === 404/);
  assert.match(src, /hasPartialFailure/);
  assert.match(src, /isSafeInternalRoute/);
  assert.match(src, /e\.metaKey \|\| e\.ctrlKey/);
  assert.doesNotMatch(src, /localStorage/);
  assert.doesNotMatch(src, /dangerouslySetInnerHTML/);
});

test("9. Shell.tsx mounts inline UniversalSearch inside data-tour='crm-search' with no competing modal or Ctrl+K listener", () => {
  const shell = fs.readFileSync(path.join(ROOT, "components/Shell.tsx"), "utf-8");
  assert.match(shell, /<UniversalSearch \/>/);
  assert.doesNotMatch(shell, /UniversalSearchModal/);
  assert.match(shell, /data-tour="crm-search"/);
  assert.doesNotMatch(shell, /e\.metaKey \|\| e\.ctrlKey/);

  const topbar = fs.readFileSync(
    path.join(ROOT, "components/workspace/WorkspaceTopbar.tsx"),
    "utf-8"
  );
  assert.doesNotMatch(topbar, /e\.metaKey \|\| e\.ctrlKey/);
});
