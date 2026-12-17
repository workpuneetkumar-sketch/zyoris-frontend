import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildRazorpayConnectPayload,
  buildRazorpayReconnectPayload,
  buildRazorpayTestPayload,
  findExistingRazorpayIntegration,
  isRazorpayConnector,
  sanitizeRazorpayError,
  validateRazorpayConnectForm,
  type RazorpayConnectFormValues,
} from "../lib/razorpay/razorpayConnectHelpers.ts";
import {
  formatRazorpayMinorAmount,
  mapRazorpayCustomerRow,
  mapRazorpayOrderRow,
  mapRazorpayPaymentLinkRow,
  mapRazorpayPaymentRow,
  mapRazorpayRefundRow,
} from "../lib/razorpay/razorpayDashboardHelpers.ts";

test("1. RAZORPAY routes to RazorpayConnectModal while other providers keep existing routing", () => {
  const pageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/integrations/page.tsx"),
    "utf8",
  );
  assert.match(pageSrc, /connector\.provider\?\.toUpperCase\(\) === "RAZORPAY"/);
  assert.match(pageSrc, /setIsRazorpayConnectOpen\(true\)/);
  assert.match(pageSrc, /<RazorpayConnectModal/);
  assert.equal(isRazorpayConnector({ id: "razorpay", provider: "RAZORPAY", name: "Razorpay" }), true);
  assert.equal(isRazorpayConnector({ id: "hubspot", provider: "HUBSPOT", name: "HubSpot" }), false);
});

test("2. Test Connection and Connect payloads include only Razorpay fields and exclude generic REST fields", () => {
  const values: RazorpayConnectFormValues = {
    name: "Razorpay Prod",
    keyId: "rzp_test_1234567890",
    keySecret: "rzp_secret_abcdef",
    webhookSecret: "whsec_separate_secret",
    syncFrequency: "HOURLY",
  };

  const testPayload = buildRazorpayTestPayload(values);
  assert.equal(testPayload.provider, "RAZORPAY");
  assert.equal(testPayload.authType, "API_KEY");
  assert.equal(testPayload.apiKey, "rzp_test_1234567890");
  assert.equal(testPayload.clientSecret, "rzp_secret_abcdef");
  assert.equal(testPayload.customSecrets?.apiSecret, "rzp_secret_abcdef");
  assert.equal(testPayload.webhookSecret, "whsec_separate_secret");
  assert.equal("baseUrl" in testPayload, false);

  const connectPayload = buildRazorpayConnectPayload(values);
  assert.equal(connectPayload.provider, "RAZORPAY");
  assert.equal(connectPayload.apiKey, "rzp_test_1234567890");
  assert.equal(connectPayload.apiSecret, "rzp_secret_abcdef");
  assert.equal(connectPayload.webhookSecret, "whsec_separate_secret");
  assert.deepEqual(connectPayload.config.syncEntities, [
    "customers",
    "orders",
    "payments",
    "refunds",
  ]);
  assert.equal("apiUrl" in (connectPayload as any), false);
});

test("3. Required Razorpay fields are validated and webhookSecret remains optional", () => {
  const missingErrors = validateRazorpayConnectForm({
    name: "",
    keyId: "",
    keySecret: "",
    webhookSecret: "",
    syncFrequency: "HOURLY",
  });
  assert.ok(missingErrors.name);
  assert.ok(missingErrors.keyId);
  assert.ok(missingErrors.keySecret);

  const badFormatErrors = validateRazorpayConnectForm({
    name: "Razorpay",
    keyId: "invalid_key",
    keySecret: "secret_123",
    webhookSecret: "",
    syncFrequency: "HOURLY",
  });
  assert.ok(badFormatErrors.keyId);

  const validErrors = validateRazorpayConnectForm({
    name: "Razorpay",
    keyId: "rzp_live_ABC123",
    keySecret: "secret_123",
    webhookSecret: "",
    syncFrequency: "DAILY",
  });
  assert.deepEqual(validErrors, {});
});

test("4. Secrets are redacted from errors and never stored in browser storage", () => {
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/integrations/RazorpayConnectModal.tsx"),
    "utf8",
  );
  assert.equal(/localStorage|sessionStorage/.test(modalSrc), false);
  assert.match(modalSrc, /showKeySecret \? "text" : "password"/);
  assert.match(modalSrc, /showWebhookSecret \? "text" : "password"/);

  const sanitized = sanitizeRazorpayError(
    new Error("Auth failed for rzp_test_secret_id / secret_xyz / whsec_999 Basic YWJj"),
    {
      keyId: "rzp_test_secret_id",
      keySecret: "secret_xyz",
      webhookSecret: "whsec_999",
    },
  );
  assert.equal(sanitized.includes("rzp_test_secret_id"), false);
  assert.equal(sanitized.includes("secret_xyz"), false);
  assert.equal(sanitized.includes("whsec_999"), false);
  assert.equal(sanitized.includes("YWJj"), false);
});

test("5. Existing disconnected Razorpay integration resolves to reconnect payload cleanly", () => {
  const existing = findExistingRazorpayIntegration([
    {
      id: "int_rzp_1",
      provider: "RAZORPAY",
      name: "Razorpay",
      status: "DISCONNECTED",
    } as any,
  ]);
  assert.equal(existing?.id, "int_rzp_1");

  const reconn = buildRazorpayReconnectPayload({
    name: "Razorpay",
    keyId: "rzp_test_new",
    keySecret: "new_secret",
    webhookSecret: "",
    syncFrequency: "HOURLY",
  });
  assert.equal(reconn.apiKey, "rzp_test_new");
  assert.equal(reconn.apiSecret, "new_secret");
  assert.equal(reconn.webhookSecret, undefined);
});

test("6. Razorpay data management dashboard maps persisted records, formats minor currency units, and routes from Integrations", () => {
  const pageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/integrations/page.tsx"),
    "utf8",
  );
  assert.match(pageSrc, /router\.push\("\/integrations\/razorpay"\)/);

  const dashSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpayDataDashboard.tsx"),
    "utf8",
  );
  assert.match(dashSrc, /getIntegrationSyncedRecordsApi/);
  assert.match(dashSrc, /getIntegrationDashboardByIdApi/);
  assert.match(dashSrc, /Sync Now/);
  assert.match(dashSrc, /resolveIntegrationUiPermissions/);
  assert.match(dashSrc, /canViewIntegrations/);
  assert.match(dashSrc, /canSyncIntegrations/);
  assert.match(dashSrc, /canConfigureIntegrations/);
  assert.match(dashSrc, /grid-cols-2 sm:grid-cols-3 lg:grid-cols-6/);
  assert.match(dashSrc, /overflow-x-auto/);
  assert.equal(/createOrder|createCustomer|createRefund|RazorpayModal|PaymentButton/.test(dashSrc), false);

  const intRzpPageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/integrations/razorpay/page.tsx"),
    "utf8",
  );
  assert.match(intRzpPageSrc, /<RazorpayDataDashboard variant="integrations"/);

  const financePageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/finance/page.tsx"),
    "utf8",
  );
  assert.match(financePageSrc, /searchParams\.get\('tab'\)\?\.toLowerCase\(\) === 'razorpay' \? 'razorpay' : 'overview'/);
  assert.match(financePageSrc, /<RazorpayDataDashboard variant="finance"/);
  assert.match(financePageSrc, /<FinanceStatsCards/);
  assert.match(financePageSrc, /<RevenueExpenseChart/);

  assert.equal(formatRazorpayMinorAmount(50000, "INR").includes("500.00"), true);

  const cust = mapRazorpayCustomerRow({
    id: "r1",
    entityType: "customers",
    externalId: "cust_1",
    rawPayload: { id: "cust_1", name: "Om Wanale", email: "om@zyoris.com", contact: "+919322124234", created_at: 1762900000 },
  });
  assert.equal(cust.customerId, "cust_1");
  assert.equal(cust.name, "Om Wanale");

  const order = mapRazorpayOrderRow({
    id: "r2",
    entityType: "orders",
    externalId: "order_1",
    rawPayload: { id: "order_1", amount: 25000, currency: "INR", status: "paid" },
  });
  assert.equal(order.status, "PAID");
  assert.equal(order.amount, 25000);

  const pay = mapRazorpayPaymentRow({
    id: "r3",
    entityType: "payments",
    externalId: "pay_1",
    rawPayload: { id: "pay_1", order_id: "order_1", amount: 25000, currency: "INR", method: "upi", captured: true, status: "captured" },
  });
  assert.equal(pay.method, "UPI");
  assert.equal(pay.status, "CAPTURED");

  const refund = mapRazorpayRefundRow({
    id: "r4",
    entityType: "refunds",
    externalId: "rfnd_1",
    rawPayload: { id: "rfnd_1", payment_id: "pay_1", amount: 5000, currency: "INR", status: "processed" },
  });
  assert.equal(refund.refundId, "rfnd_1");
  assert.equal(refund.paymentId, "pay_1");
  assert.equal(refund.status, "PROCESSED");
});

test("7. Two-way Razorpay actions support payment links, currency decimals, refund balance checks, and confirmation contracts", () => {
  assert.equal(formatRazorpayMinorAmount(500, "JPY").includes("500"), true);
  assert.equal(formatRazorpayMinorAmount(1234, "KWD").includes("1.234"), true);

  const payPartial = mapRazorpayPaymentRow({
    id: "r_part",
    entityType: "payments",
    externalId: "pay_part",
    rawPayload: {
      id: "pay_part",
      amount: 50000,
      amount_refunded: 15000,
      currency: "INR",
      captured: true,
      status: "captured",
    },
  });
  assert.equal(payPartial.remainingRefundable, 35000);

  const pl = mapRazorpayPaymentLinkRow({
    id: "r_pl",
    entityType: "payment_links",
    externalId: "plink_1",
    rawPayload: {
      id: "plink_1",
      short_url: "https://rzp.io/i/test",
      amount: 10000,
      currency: "INR",
      description: "Test Link",
      status: "created",
    },
  });
  assert.equal(pl.shortUrl, "https://rzp.io/i/test");
  assert.equal(pl.status, "CREATED");

  const modalsSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpayActionModals.tsx"),
    "utf8",
  );
  assert.match(modalsSrc, /confirmed:\s*true/);
  assert.match(modalsSrc, /IdempotencyKey/i);

  const dashSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpayDataDashboard.tsx"),
    "utf8",
  );
  assert.match(dashSrc, /getRazorpayCheckoutConfigApi/);
  assert.match(dashSrc, /verifyRazorpayCheckoutApi/);
  assert.match(dashSrc, /loadRazorpayScript/);
  assert.equal(/keySecret|clientSecret/.test(dashSrc), false);
});

test("8. Order Collect Payment eligibility, in-person vs remote distinction, and Sync History metric mapping", async () => {
  const {
    isRazorpayOrderEligibleForPayment,
    mapRazorpayOrderRow,
    mapRazorpaySyncRunRow,
    formatRazorpaySyncMetric,
    formatRazorpaySyncDuration,
  } = await import("../lib/razorpay/razorpayDashboardHelpers.ts");

  const unpaidOrder = mapRazorpayOrderRow({
    id: "ord_1",
    entityType: "orders",
    externalId: "order_rzp_1",
    rawPayload: { id: "order_rzp_1", amount: 50000, amount_paid: 0, amount_due: 50000, currency: "INR", status: "created" },
  });
  assert.equal(isRazorpayOrderEligibleForPayment(unpaidOrder), true);

  const paidOrder = mapRazorpayOrderRow({
    id: "ord_2",
    entityType: "orders",
    externalId: "order_rzp_2",
    rawPayload: { id: "order_rzp_2", amount: 50000, amount_paid: 50000, amount_due: 0, currency: "INR", status: "paid" },
  });
  assert.equal(isRazorpayOrderEligibleForPayment(paidOrder), false);

  const cancelledOrder = mapRazorpayOrderRow({
    id: "ord_3",
    entityType: "orders",
    externalId: "order_rzp_3",
    rawPayload: { id: "order_rzp_3", amount: 50000, currency: "INR", status: "cancelled" },
  });
  assert.equal(isRazorpayOrderEligibleForPayment(cancelledOrder), false);

  const modernRun = mapRazorpaySyncRunRow({
    id: "run_1",
    entityType: "customers,orders",
    status: "SUCCESS",
    fetched: 20,
    created: 5,
    updated: 10,
    skipped: 5,
    failed: 0,
    metricsAvailable: true,
    duration: 2400,
    endedAt: "2026-12-10T08:00:00.000Z",
  });
  assert.equal(modernRun.fetched, 20);
  assert.equal(modernRun.created, 5);
  assert.equal(modernRun.updated, 10);
  assert.equal(modernRun.skipped, 5);
  assert.equal(modernRun.failed, 0);
  assert.equal(formatRazorpaySyncMetric(modernRun.fetched), "20");
  assert.equal(formatRazorpaySyncDuration(modernRun.durationMs), "2.4s");

  const legacyRun = mapRazorpaySyncRunRow({
    id: "run_legacy",
    entityType: "ALL",
    status: "SUCCESS",
    fetched: null,
    created: null,
    updated: null,
    skipped: null,
    failed: null,
    metricsAvailable: false,
  });
  assert.equal(formatRazorpaySyncMetric(legacyRun.fetched), "—");
  assert.equal(formatRazorpaySyncMetric(legacyRun.updated), "—");

  const modalsSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpayActionModals.tsx"),
    "utf8",
  );
  assert.match(modalsSrc, /CollectOrderPaymentModal/);
  assert.match(modalsSrc, /Open Razorpay Checkout/);
  assert.match(modalsSrc, /Create Shareable Payment Link/);

  const dashSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpayDataDashboard.tsx"),
    "utf8",
  );
  assert.match(dashSrc, /Collect Payment/);
  assert.match(dashSrc, /mapRazorpaySyncRunRow/);
  assert.match(dashSrc, /Razorpay Checkout dismissed/);
  assert.match(dashSrc, /AUTHORIZED/);
});

test("9. RazorpayConnectModal exposes one-click OAuth flow alongside API-key fallback", () => {
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/integrations/RazorpayConnectModal.tsx"),
    "utf8",
  );
  assert.match(modalSrc, /Connect with Razorpay/);
  assert.match(modalSrc, /Connect your Razorpay account to sync customers, orders, payments and payment links\./);
  assert.match(modalSrc, /getRazorpayOAuthStatusApi/);
  assert.match(modalSrc, /authType:\s*"OAUTH2"/);
  assert.match(modalSrc, /RAZORPAY_CLIENT_ID/);
});

test("10. Redesigned Razorpay dashboard preserves all modular UI panels, detail modal, and zero-secret guarantees", () => {
  const files = [
    "components/razorpay/RazorpayStatusBadge.tsx",
    "components/razorpay/RazorpayOverviewStrip.tsx",
    "components/razorpay/RazorpaySyncHistoryPanel.tsx",
    "components/razorpay/RazorpayRecordDetailModal.tsx",
    "components/razorpay/RazorpayDataDashboard.tsx",
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    assert.equal(/keySecret|clientSecret/.test(src), false, `${rel} must never reference secrets`);
  }

  const dashSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpayDataDashboard.tsx"),
    "utf8",
  );
  assert.match(dashSrc, /RazorpayOverviewStrip/);
  assert.match(dashSrc, /RazorpaySyncHistoryPanel/);
  assert.match(dashSrc, /RazorpayRecordDetailModal/);
  assert.match(dashSrc, /CollectOrderPaymentModal/);
  assert.match(dashSrc, /IssueRazorpayRefundModal/);
});

test("11. Razorpay Synchronization History enforces 4 records per page, isolated paginated fetching, and page number helpers", async () => {
  const {
    RAZORPAY_SYNC_HISTORY_PAGE_SIZE,
    buildSyncHistoryPageNumbers,
  } = await import("../lib/razorpay/razorpayDashboardHelpers.ts");

  assert.equal(RAZORPAY_SYNC_HISTORY_PAGE_SIZE, 4);
  assert.deepEqual(buildSyncHistoryPageNumbers(1, 0), []);
  assert.deepEqual(buildSyncHistoryPageNumbers(1, 3), [1, 2, 3]);
  assert.deepEqual(buildSyncHistoryPageNumbers(4, 7, 5), [2, 3, 4, 5, 6]);
  assert.deepEqual(buildSyncHistoryPageNumbers(7, 7, 5), [3, 4, 5, 6, 7]);

  const apiSrc = fs.readFileSync(
    path.resolve(process.cwd(), "lib/api/integrationsApi.ts"),
    "utf8",
  );
  assert.match(apiSrc, /data\?\.syncRuns/);
  assert.match(apiSrc, /AbortSignal/);

  const historySrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/razorpay/RazorpaySyncHistoryPanel.tsx"),
    "utf8",
  );
  assert.match(historySrc, /getSyncRunsApi/);
  assert.match(historySrc, /RAZORPAY_SYNC_HISTORY_PAGE_SIZE/);
  assert.match(historySrc, /AbortController/);
  assert.match(historySrc, /requestSeqRef/);
  assert.match(historySrc, /Previous/);
  assert.match(historySrc, /Next/);
});
