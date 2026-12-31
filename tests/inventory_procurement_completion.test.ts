import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  adaptPurchaseReturn,
  adaptStockMovement,
  adaptVendorBill,
  availabilityMessage,
  billPayableStatus,
  explainMismatch,
  explainMovementValue,
  movementDelta,
  netUnitPrice,
  newIdempotencyKey,
  toVendorBillRequest,
  toVendorPaymentRequest,
} from "../lib/utils/stockAdapters.ts";
import { extractApiErrorMessage } from "../lib/utils/erpHelpers.ts";
import { getEventStatusLabel } from "../lib/utils/debitNoteGlRecovery.ts";

describe("Inventory and procurement adapters", () => {
  it("flattens a stock movement and turns decimal strings into numbers", () => {
    const m = adaptStockMovement({
      id: "m1",
      movementType: "DISPATCH",
      quantity: "4.000",
      unitCost: "12.500000",
      totalCost: "50.00",
      quantityBefore: "10",
      quantityAfter: "6",
      product: { sku: "S1", name: "Box", unitOfMeasure: "PCS" },
      warehouse: { name: "Hub" },
      location: { code: "A-1" },
      createdAt: "2026-12-24T00:00:00Z",
    });
    assert.equal(m.productName, "Box");
    assert.equal(m.warehouseName, "Hub");
    assert.equal(m.locationCode, "A-1");
    assert.equal(m.quantityDelta, -4);
    assert.equal(m.totalCost, 50);
    assert.equal(m.quantityAfter, 6);
    assert.equal(m.movementDate, "2026-12-24T00:00:00Z");
  });

  it("signs quantities by what they do to stock on hand", () => {
    assert.equal(movementDelta("GRN_RECEIPT", null, 5), 5);
    assert.equal(movementDelta("WRITE_OFF", null, 5), -5);
    assert.equal(movementDelta("ADJUSTMENT", "DECREASE", 5), -5);
    assert.equal(movementDelta("ADJUSTMENT", "INCREASE", 5), 5);
    // Holding or quarantining stock does not change how much there is
    assert.equal(movementDelta("RESERVATION", null, 5), undefined);
    assert.equal(movementDelta("QUARANTINE", null, 5), undefined);
    assert.match(explainMovementValue("QUARANTINE"), /value does not change/);
  });

  it("explains a shortage with both quantities, and stays quiet when there is enough", () => {
    assert.equal(
      availabilityMessage(3, 5, "PCS"),
      "Insufficient stock: 3 PCS available, 5 PCS requested (short by 2 PCS)."
    );
    assert.equal(availabilityMessage(5, 5), null);
    assert.equal(availabilityMessage(5, Number.NaN), null);
  });

  it("maps bill status to the payable status people see", () => {
    assert.equal(billPayableStatus({ status: "ON_HOLD", autoMatchHold: true }), "MISMATCH_HOLD");
    assert.equal(billPayableStatus({ status: "ON_HOLD", autoMatchHold: false }), "HOLD");
    assert.equal(billPayableStatus({ status: "APPROVED", matchOverriddenAt: "2026-12-24" }), "APPROVED_OVERRIDE");
    assert.equal(billPayableStatus({ status: "APPROVED" }), "APPROVED");
    assert.equal(billPayableStatus({ status: "DRAFT", poId: "p", matchStatus: "MATCHED" }), "ELIGIBLE");
    assert.equal(billPayableStatus({ status: "DRAFT", poId: "p", matchStatus: "PENDING_GRN" }), "PENDING_MATCH");
    assert.equal(billPayableStatus({ status: "DRAFT" }), "ELIGIBLE");
  });

  it("shows order, receipt and bill side by side with the reason for a mismatch", () => {
    const bill = adaptVendorBill({
      id: "b1",
      vendorInvoiceNumber: "INV-9",
      vendor: { name: "Acme" },
      status: "ON_HOLD",
      autoMatchHold: true,
      matchStatus: "MULTI_MISMATCH",
      lines: [{ description: "Box" }],
      matchDetails: {
        mismatchTypes: ["QUANTITY_MISMATCH", "PRICE_MISMATCH"],
        lineVariances: [
          {
            poItemId: "l1",
            orderedQuantity: 10,
            acceptedQuantity: 5,
            billedQuantity: 8,
            poUnitPrice: 100,
            billedUnitPrice: 110,
            poTaxRate: 18,
            billedTaxRate: 18,
            issues: ["QUANTITY_MISMATCH", "PRICE_MISMATCH"],
          },
        ],
        quantities: [
          { poItemId: "l1", productName: "Box", received: 8, accepted: 7, rejected: 1, returned: 0, previouslyBilled: 2, billable: 5 },
        ],
      },
    });
    assert.equal(bill.billNumber, "INV-9");
    assert.equal(bill.vendorName, "Acme");
    assert.equal(bill.payableStatus, "MISMATCH_HOLD");
    const [line] = bill.matchLines;
    assert.deepEqual(
      [line.poQuantity, line.receivedQuantity, line.grnAcceptedQuantity, line.rejectedQuantity, line.billableQuantity, line.billedQuantity],
      [10, 8, 7, 1, 5, 8]
    );
    assert.equal(line.lineMatchStatus, "MULTI_MISMATCH");
    for (const reason of bill.mismatchReasons) assert.ok(explainMismatch(reason).nextAction.length > 10);
  });

  it("reports a line that is not on the order without also calling it a quantity problem", () => {
    const bill = adaptVendorBill({
      status: "ON_HOLD",
      matchDetails: {
        mismatchTypes: ["QUANTITY_MISMATCH"],
        lineVariances: [{ poItemId: null, billedQuantity: 1, issues: ["NOT_ON_PURCHASE_ORDER"] }],
      },
    });
    assert.deepEqual(bill.mismatchReasons, ["NOT_ON_PURCHASE_ORDER"]);
  });

  it("sends the supplier's invoice number under the name the backend expects", () => {
    const body = toVendorBillRequest({
      billNumber: "INV-1",
      poId: "p",
      vendorId: "v",
      billDate: "2026-12-24",
      dueDate: "2027-01-24",
      lines: [{ poItemId: "l1", description: "Box", quantity: 1, unitPrice: 10 }],
    });
    assert.equal(body.vendorInvoiceNumber, "INV-1");
    assert.equal("billNumber" in body, false);
  });

  it("flattens purchase returns, takes the order discount off prices, and makes unique keys", () => {
    const ret = adaptPurchaseReturn({
      po: { poNumber: "PO-1", vendorName: "Acme" },
      grn: { grnNumber: "GRN-1" },
      lines: [{ product: { name: "Box" }, returnQuantity: "2.000", rejectedQuantity: "1.000" }],
    });
    assert.deepEqual([ret.poNumber, ret.vendorName, ret.grnNumber], ["PO-1", "Acme", "GRN-1"]);
    assert.deepEqual([ret.lines[0].productName, ret.lines[0].returnQuantity, ret.lines[0].rejectedQuantity], ["Box", 2, 1]);
    assert.equal(netUnitPrice(200, 10), 180);
    assert.equal(netUnitPrice(200), 200);
    assert.notEqual(newIdempotencyKey(), newIdempotencyKey());
  });

  it("sends a vendor payment with the field names the server reads", () => {
    const body = toVendorPaymentRequest({
      vendorId: "v", paymentDate: "2026-12-26", amount: 50, paymentMethod: "UPI", reference: " UTR1 ", idempotencyKey: "k",
      allocations: [{ billId: "b1", amount: 50 }],
    });
    assert.deepEqual(body, {
      vendorId: "v", amount: 50, idempotencyKey: "k", reference: "UTR1", paidAt: "2026-12-26", method: "UPI",
      allocations: [{ vendorBillId: "b1", amount: 50 }],
    });
  });

  it("says Completed only when the server has confirmed it", () => {
    const labels = ["PENDING", "PROCESSING", "FAILED", "DEAD_LETTER", "PROCESSED", undefined].map((s) => getEventStatusLabel(s));
    assert.deepEqual(labels, ["Pending", "Processing", "Failed", "Failed, needs attention", "Completed", "Pending"]);
    assert.equal(getEventStatusLabel("FAILED", true), "Retrying");
  });

  it("carries the backend's error details through", () => {
    const parsed = extractApiErrorMessage(
      { response: { status: 400, data: { message: "Insufficient stock", details: { availableQuantity: 3 } } } },
      "x"
    );
    assert.deepEqual(parsed.details, { availableQuantity: 3 });
  });
});
