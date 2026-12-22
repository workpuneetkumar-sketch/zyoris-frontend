import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeDraftPoPreviewTotals,
  computeRemainingQuantity,
  extractApiErrorMessage,
  isQuotationExpired,
  unwrapEnvelope,
  unwrapList,
} from "../lib/utils/erpHelpers.ts";
import { isPathAllowed } from "../utils/roleRedirect.ts";

describe("ERP Procurement & Inventory Helpers", () => {
  it("calculates draft PO preview subtotal, discount, tax, and grand total", () => {
    const totals = computeDraftPoPreviewTotals([
      { quantity: 10, unitPrice: 1000, discountPercent: 10, taxRate: 18 },
      { quantity: 2, unitPrice: 500, discountPercent: 0, taxRate: 12 },
    ]);
    // Line 1: gross 10000, disc 1000, taxable 9000, tax 1620
    // Line 2: gross 1000, disc 0, taxable 1000, tax 120
    assert.equal(totals.subtotal, 11000);
    assert.equal(totals.discountTotal, 1000);
    assert.equal(totals.taxTotal, 1740);
    assert.equal(totals.grandTotal, 11740);
  });

  it("calculates remaining PO quantity after partial GRN receipt", () => {
    assert.equal(computeRemainingQuantity(10, 6), 4);
    assert.equal(computeRemainingQuantity(10, 10), 0);
    assert.equal(computeRemainingQuantity(10, 12), 0);
  });

  it("flags expired quotations and preserves valid ones", () => {
    assert.equal(isQuotationExpired({ validUntil: "2020-01-01" }), true);
    assert.equal(isQuotationExpired({ validUntil: "2099-12-31" }), false);
    assert.equal(isQuotationExpired({ validUntil: "2099-12-31", isExpired: true }), true);
  });

  it("extracts 404 endpoint-not-mounted and 403 permission denial cleanly", () => {
    const notMounted = extractApiErrorMessage(
      { response: { status: 404, data: { message: "Cannot GET /api/procurement/rfqs" } } },
      "fallback"
    );
    assert.equal(notMounted.endpointNotMounted, true);
    assert.equal(notMounted.status, 404);

    const forbidden = extractApiErrorMessage(
      { response: { status: 403, data: { message: "Approver permission required" } } },
      "fallback"
    );
    assert.equal(forbidden.endpointNotMounted, false);
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.message, "Approver permission required");
  });

  it("unwraps data envelopes and list keys reliably", () => {
    assert.deepEqual(unwrapEnvelope({ data: { id: "po_1" } }), { id: "po_1" });
    assert.deepEqual(
      unwrapList({ data: { requisitions: [{ id: "pr_1" }] } }, ["requisitions", "items"]),
      [{ id: "pr_1" }]
    );
  });

  it("enforces RBAC route permissions for /procurement and /inventory", () => {
    assert.equal(isPathAllowed("/procurement/requisitions", [], [], "ADMIN", {}), true);
    assert.equal(
      isPathAllowed("/procurement/requisitions", [], [], "EMPLOYEE", { "dashboard.view": true }),
      true
    );
    assert.equal(
      isPathAllowed("/procurement/approvals", [], [], "EMPLOYEE", { "dashboard.view": false }),
      false
    );
    assert.equal(
      isPathAllowed("/inventory/warehouses", [], [], "OPERATIONS_HEAD", { "inventory.view": true }),
      true
    );
  });
});
