import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isPathAllowed } from "../utils/roleRedirect.ts";
import { checkQueryPermissions } from "../lib/rbacChatGuard.ts";
import { extractApiErrorMessage, unwrapEnvelope, unwrapList } from "../lib/utils/erpHelpers.ts";
import { submitGstSetup, validateGstSetupInput } from "../lib/utils/taxValidation.ts";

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

  it("unwraps Tax API envelopes and surfaces honest error statuses without faking zeros", () => {
    const returnsList = unwrapList<{ returnType: string }>(
      {
        success: true,
        period: "2026-12",
        returns: [{ returnType: "GSTR1" }, { returnType: "GSTR3B" }],
      },
      ["returns", "items", "data"]
    );
    assert.equal(returnsList.length, 2);
    assert.equal(returnsList[0].returnType, "GSTR1");

    const regPayload = unwrapEnvelope<{ period: string; summary: { netGstPayable: number } }>({
      period: "2026-12",
      summary: { netGstPayable: 1800 },
    });
    assert.equal(regPayload.period, "2026-12");
    assert.equal(regPayload.summary.netGstPayable, 1800);

    const err404 = extractApiErrorMessage(
      { response: { status: 404, data: { message: "Not found" } } },
      "fallback"
    );
    assert.equal(err404.status, 404);
    assert.equal(err404.endpointNotMounted, true);

    const err400 = extractApiErrorMessage(
      { response: { status: 400, data: { message: "Invalid period '2026-13'" } } },
      "fallback"
    );
    assert.equal(err400.status, 400);
    assert.equal(err400.endpointNotMounted, false);
    assert.equal(err400.message, "Invalid period '2026-13'");
  });

  it("validates GST Setup form strictly and never reports success on invalid or rejected submissions", async () => {
    for (const bad of [
      { gstin: undefined, legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      { gstin: "", legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      { gstin: "   ", legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      { gstin: "INVALID", legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      { gstin: "29ABCDE1234F1Z", legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      { gstin: "29ABCDE1234F1Z5", legalName: "   ", filingFrequency: "MONTHLY" },
      { gstin: "29ABCDE1234F1Z5", legalName: "Alpha Pvt Ltd", filingFrequency: "WEEKLY" },
    ]) {
      const check = validateGstSetupInput(bad);
      assert.equal(check.valid, false);
      if (!check.valid) assert.ok(check.error.length > 0);
    }

    let calledSave = false;
    const clientRejected = await submitGstSetup(
      { gstin: "   ", legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      async () => {
        calledSave = true;
        return { saved: true };
      }
    );
    assert.equal(clientRejected.ok, false);
    assert.equal(calledSave, false);

    const serverRejected = await submitGstSetup(
      { gstin: "29abcde1234f1z5", legalName: "Alpha Pvt Ltd", filingFrequency: "MONTHLY" },
      async (normalized) => {
        assert.equal(normalized.gstin, "29ABCDE1234F1Z5");
        throw new Error("GSTIN is required to save company GST setup.");
      }
    );
    assert.equal(serverRejected.ok, false);
    if (!serverRejected.ok) {
      assert.equal(serverRejected.error, "GSTIN is required to save company GST setup.");
    }

    const ok = await submitGstSetup(
      { gstin: " 29abcde1234f1z5 ", legalName: " Alpha Pvt Ltd ", filingFrequency: "quarterly" },
      async (normalized) => normalized
    );
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.deepEqual(ok.data, {
        gstin: "29ABCDE1234F1Z5",
        legalName: "Alpha Pvt Ltd",
        filingFrequency: "QUARTERLY",
      });
    }
  });
});
