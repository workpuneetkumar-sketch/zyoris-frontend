import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  mergeRazorpaySyncedPaymentsIntoTransactions,
  type FinanceTransactionItem,
} from "../lib/razorpay/razorpayFinanceMerge.ts";

const ROOT = process.cwd();

describe("Razorpay Finance Dashboard Restoration & Deduplication", () => {
  it("restores Razorpay Synced Data tab and RazorpayDataDashboard on /finance", () => {
    const financePage = fs.readFileSync(
      path.join(ROOT, "app/(dashboard)/finance/page.tsx"),
      "utf8"
    );
    assert.ok(financePage.includes("Razorpay Synced Data"));
    assert.ok(financePage.includes('RazorpayDataDashboard variant="finance"'));
    assert.ok(financePage.includes("mergeRazorpaySyncedPaymentsIntoTransactions"));
    assert.ok(financePage.includes("hasPermission('finance.view')"));
    assert.equal(
      fs.existsSync(path.join(ROOT, "app/(dashboard)/integrations/razorpay/page.tsx")),
      true
    );
    assert.equal(
      fs.existsSync(path.join(ROOT, "components/razorpay/RazorpayDataDashboard.tsx")),
      true
    );
  });

  it("includes only captured Razorpay payments and deduplicates against local invoices and transactions", () => {
    const existingTxns: FinanceTransactionItem[] = [
      {
        id: "pay_already_in_txns",
        date: "1 Dec 2026",
        isoDate: "2026-12-01T10:00:00.000Z",
        client: "Existing Client",
        category: "Invoice",
        amount: 500,
        status: "Received" as const,
        direction: "inflow" as const,
      },
    ];
    const existingInvoices = [
      { id: "inv_1", razorpayOrderId: "order_linked_to_invoice", razorpayPaymentId: "pay_linked" },
    ];
    const syncedPayments = [
      {
        externalId: "pay_captured_new",
        rawPayload: {
          id: "pay_captured_new",
          order_id: "order_new",
          status: "captured",
          amount: 250000, // 2500.00 INR
          method: "upi",
          email: "buyer@acme.com",
          created_at: 1796120000,
        },
      },
      {
        externalId: "pay_already_in_txns",
        rawPayload: { id: "pay_already_in_txns", status: "captured", amount: 50000 },
      },
      {
        externalId: "pay_linked_dup",
        rawPayload: {
          id: "pay_linked_dup",
          order_id: "order_linked_to_invoice",
          status: "captured",
          amount: 100000,
        },
      },
      {
        externalId: "pay_failed_1",
        rawPayload: { id: "pay_failed_1", status: "failed", amount: 90000 },
      },
      {
        externalId: "pay_auth_only",
        rawPayload: { id: "pay_auth_only", status: "authorized", amount: 90000 },
      },
    ];

    const merged = mergeRazorpaySyncedPaymentsIntoTransactions(
      existingTxns,
      syncedPayments,
      existingInvoices
    );

    assert.equal(merged.length, 2);
    const added = merged.find((t) => t.id === "pay_captured_new");
    assert.ok(added);
    assert.equal(added.amount, 2500);
    assert.equal(added.status, "Received");
    assert.equal(added.client, "buyer@acme.com");
    assert.equal(added.href, "/finance?tab=razorpay");
  });
});
