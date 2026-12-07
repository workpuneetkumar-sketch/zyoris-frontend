import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  WIDGET_PERMISSION_MAP,
  isWidgetPermitted,
  compactLayout,
} from "../components/dashboard-builder/widgetRbac.ts";

describe("Finance Dashboard Widgets RBAC & Registry", () => {
  const financeWidgetIds = [
    "revenue",
    "cash-flow",
    "finance-receivables",
    "finance-payables",
    "finance-overdue",
    "finance-collections",
    "finance-expenses",
    "finance-recent-transactions",
    "finance-upcoming-payments",
    "finance-quick-actions",
  ];

  it("registers permission keys for all Finance widgets", () => {
    for (const id of financeWidgetIds) {
      assert.ok(
        Array.isArray(WIDGET_PERMISSION_MAP[id]) && WIDGET_PERMISSION_MAP[id].length > 0,
        `Missing permission mapping for widget: ${id}`
      );
    }
  });

  it("grants ADMIN access to all Finance widgets", () => {
    for (const id of financeWidgetIds) {
      assert.equal(isWidgetPermitted(id, {}, true), true);
    }
  });

  it("denies standard staff without Finance permissions", () => {
    const staffPerms = { "tasks.view": true, "crm.view": true };
    for (const id of financeWidgetIds) {
      assert.equal(isWidgetPermitted(id, staffPerms, false), false);
    }
  });

  it("grants Finance role access to Finance widgets", () => {
    const financePerms = { "finance.view": true };
    for (const id of financeWidgetIds) {
      assert.equal(isWidgetPermitted(id, financePerms, false), true);
    }
  });

  it("compacts layout cleanly when unauthorized Finance widgets are filtered out", () => {
    const layout = [
      { instanceId: "1", widgetId: "finance-receivables", x: 0, y: 0, w: 4, h: 3 },
      { instanceId: "2", widgetId: "tasks", x: 4, y: 0, w: 4, h: 3 },
    ];
    const staffPerms = { "tasks.view": true };
    const permitted = compactLayout(
      layout.filter((w) => isWidgetPermitted(w.widgetId, staffPerms, false))
    );
    assert.equal(permitted.length, 1);
    assert.equal(permitted[0].widgetId, "tasks");
    assert.equal(permitted[0].x, 0);
    assert.equal(permitted[0].y, 0);
  });
});
