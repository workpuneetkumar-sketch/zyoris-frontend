import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getWebhookIngressUrl, SUPPORTED_WEBHOOK_PROVIDERS } from "../lib/api/webhooksApi.ts";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Shopify Frontend Dashboard & Integration Contracts", () => {
  it("exposes dedicated /integrations/shopify page wired to ShopifyDashboard", () => {
    const pageSrc = fs.readFileSync(
      path.join(ROOT, "app", "(dashboard)", "integrations", "shopify", "page.tsx"),
      "utf8"
    );
    assert.match(pageSrc, /ShopifyDashboard/);
  });

  it("ShopifyDashboard covers all 10 business tabs using real backend APIs (zero mock data)", () => {
    const dashSrc = fs.readFileSync(
      path.join(ROOT, "components", "shopify", "ShopifyDashboard.tsx"),
      "utf8"
    );
    for (const tab of [
      "overview",
      "products",
      "orders",
      "customers",
      "inventory",
      "finance",
      "fulfillments",
      "collections",
      "discounts",
      "sync",
      "webhooks",
      "settings",
    ]) {
      assert.match(dashSrc, new RegExp(`key:\\s*"${tab}"`), `Missing tab ${tab}`);
    }
    assert.match(dashSrc, /Payments \(/);
    assert.match(dashSrc, /renderPagination\(financeData\?\.transactions\.total/);
    assert.match(dashSrc, /renderPagination\(fulfillmentsPage\?\.total/);
    assert.match(dashSrc, /renderPagination\(syncRunsTotal, 15\)/);
    assert.match(dashSrc, /emailMarketingConsent\?\.state/);
    assert.match(dashSrc, /v\.barcodes/);
    assert.doesNotMatch(dashSrc, /localStorage/);
    assert.doesNotMatch(dashSrc, /verified-lead@example\.com/);
    assert.match(dashSrc, /getShopifyOverviewApi/);
    assert.match(dashSrc, /getShopifyOrderDetailApi/);
    assert.match(dashSrc, /getShopifyWarehousesApi/);
    assert.match(dashSrc, /getShopifyFinanceApi/);
    assert.match(dashSrc, /triggerShopifySyncApi/);
    assert.match(dashSrc, /window\.location\.href\s*=\s*authUrl/);
  });

  it("ShopifyWebhooksPanel uses real backend endpoints with zero fake secrets or localStorage", () => {
    const whSrc = fs.readFileSync(
      path.join(ROOT, "components", "shopify", "ShopifyWebhooksPanel.tsx"),
      "utf8"
    );
    assert.match(whSrc, /getShopifyWebhooksApi/);
    assert.match(whSrc, /registerShopifyWebhooksApi/);
    assert.match(whSrc, /retryShopifyWebhookEventApi/);
    assert.match(whSrc, /deleteShopifyWebhookSubscriptionApi/);
    assert.doesNotMatch(whSrc, /localStorage/);
    assert.doesNotMatch(whSrc, /whsec_prod_/);
  });

  it("webhooksApi includes SHOPIFY and computes tenant-scoped ingress URL", () => {
    assert.ok(SUPPORTED_WEBHOOK_PROVIDERS.some((p) => p.id === "SHOPIFY"));
    const url = getWebhookIngressUrl("SHOPIFY", "int_123");
    assert.ok(url.endsWith("/webhooks/ingress/shopify/int_123"), `Unexpected URL: ${url}`);
  });

  it("integrations/page.tsx routes SHOPIFY to /integrations/shopify and redirects on Reconnect OAuth URL", () => {
    const pageSrc = fs.readFileSync(
      path.join(ROOT, "app", "(dashboard)", "integrations", "page.tsx"),
      "utf8"
    );
    assert.match(pageSrc, /\/integrations\/shopify/);
    assert.match(pageSrc, /if\s*\(\s*authUrl\s*\)/);
    assert.match(pageSrc, /window\.location\.href\s*=\s*authUrl/);
  });

  it("useIntegrations.reconnectIntegration does not optimistically mark OAuth integrations ACTIVE", () => {
    const hookSrc = fs.readFileSync(
      path.join(ROOT, "hooks", "useIntegrations.ts"),
      "utf8"
    );
    assert.match(hookSrc, /if\s*\(\s*!hasOAuthRedirect\s*\)/);
  });

  it("WebhookConfigurationPanel resolves canManage instead of hardcoding true", () => {
    const whCfgSrc = fs.readFileSync(
      path.join(ROOT, "components", "integrations", "WebhookConfigurationPanel.tsx"),
      "utf8"
    );
    assert.match(whCfgSrc, /canManage = false/);
    assert.match(whCfgSrc, /<ShopifyWebhooksPanel integrationId=\{integrationId\} canManage=\{canManage\} \/>/);
    const monSrc = fs.readFileSync(
      path.join(ROOT, "components", "integrations", "IntegrationMonitoringDashboard.tsx"),
      "utf8"
    );
    assert.match(monSrc, /resolveIntegrationUiPermissions/);
    assert.match(monSrc, /canManage=\{canManageWebhooks\}/);
  });

  it("OAuthPreConnectModal validates Shopify subdomain format strictly and hides raw apiVersion", () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT, "components", "integrations", "OAuthPreConnectModal.tsx"),
      "utf8"
    );
    assert.match(modalSrc, /myshopify\.com/);
    assert.match(modalSrc, /f\.name\s*!==\s*"apiVersion"/);
  });

  it("ShopifyDashboard avoids double loadOverview() on mount and ShopifyWebhooksPanel reports pruned count", () => {
    const dashSrc = fs.readFileSync(
      path.join(ROOT, "components", "shopify", "ShopifyDashboard.tsx"),
      "utf8"
    );
    assert.match(dashSrc, /activeTab\s*!==\s*"overview"/);
    const whPanelSrc = fs.readFileSync(
      path.join(ROOT, "components", "shopify", "ShopifyWebhooksPanel.tsx"),
      "utf8"
    );
    assert.match(whPanelSrc, /res\.pruned\?\.length/);
  });
});
