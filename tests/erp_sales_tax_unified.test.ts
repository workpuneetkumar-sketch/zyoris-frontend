import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isPathAllowed } from "../utils/roleRedirect.ts";
import { checkQueryPermissions } from "../lib/rbacChatGuard.ts";

describe("Sales Fulfilment, Tax & Global ZiiBot RBAC", () => {
  it("enforces route access for /sales/fulfilment and /finance/tax", () => {
    assert.equal(isPathAllowed("/sales/fulfilment", [], [], "ADMIN", {}), true);
    assert.equal(
      isPathAllowed("/sales/fulfilment", [], [], "OPERATIONS_HEAD", { "sales.fulfilment.view": true }),
      true
    );
    assert.equal(
      isPathAllowed("/sales/fulfilment", [], [], "HR", { "hr.view": true }),
      false
    );

    assert.equal(
      isPathAllowed("/finance/tax", [], [], "CFO", { "tax.view": true }),
      true
    );
    assert.equal(
      isPathAllowed("/finance/tax", [], [], "CFO", { "finance.view": true }),
      true
    );
    assert.equal(
      isPathAllowed("/finance/tax", [], [], "SALES_USER", { "deals.view": true }),
      false
    );
  });

  it("enforces cross-module ZiiBot RBAC across procurement, inventory, fulfilment, and tax", () => {
    const adminCheck = checkQueryPermissions("Show GST GSTR-3B validation errors and TDS", {
      role: "ADMIN",
      userPermissions: {},
    });
    assert.equal(adminCheck.authorized, true);

    const salesRepTaxCheck = checkQueryPermissions("Show GST GSTR-1 and ITC exceptions", {
      role: "SALES_REP",
      userPermissions: { "deals.view": true },
    });
    assert.equal(salesRepTaxCheck.authorized, false);

    const clientInventoryCheck = checkQueryPermissions("Show warehouse stock and quarantine", {
      role: "CLIENT",
      userPermissions: {},
    });
    assert.equal(clientInventoryCheck.authorized, false);

    const opsInventoryCheck = checkQueryPermissions("Show warehouse stock and quarantine", {
      role: "OPERATIONS_HEAD",
      userPermissions: { "inventory.view": true },
    });
    assert.equal(opsInventoryCheck.authorized, true);
  });
});
