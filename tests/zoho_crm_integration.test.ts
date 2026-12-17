import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatZohoAmount,
  mapZohoAccountRow,
  mapZohoContactRow,
  mapZohoDealRow,
  mapZohoLeadRow,
  ZOHO_SUPPORTED_DATA_CENTERS,
  ZOHO_SYNC_ENTITY_ORDER,
} from "../lib/zoho/zohoDashboardHelpers.ts";

test("1. Zoho data center options match all 9 backend-supported regions", () => {
  const expected = ["com", "eu", "in", "com.au", "jp", "uk", "ca", "sa", "com.cn"];
  assert.deepEqual(
    ZOHO_SUPPORTED_DATA_CENTERS.map((d) => d.value),
    expected,
  );

  const contractsSrc = fs.readFileSync(
    path.resolve(process.cwd(), "lib/utils/integrationContracts.ts"),
    "utf8",
  );
  for (const dc of expected) {
    assert.ok(contractsSrc.includes(`"${dc}"`), `Missing dataCenter '${dc}' in integrationContracts.ts`);
  }
});

test("2. Zoho OAuth pre-connect flow sends dataCenter without exposing secrets", () => {
  const preConnectSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/integrations/OAuthPreConnectModal.tsx"),
    "utf8",
  );
  assert.match(preConnectSrc, /onInitiateOAuth\(connector\.provider,\s*payload\)/);
  assert.match(preConnectSrc, /dynamicFields\.dataCenter/);
  assert.match(preConnectSrc, /if \(isSubmitting\) return/);
  assert.equal(/clientSecret|accessToken|refreshToken/.test(preConnectSrc), false);

  const callbackSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/integrations/callback/[provider]/page.tsx"),
    "utf8",
  );
  assert.match(callbackSrc, /status === "success"/);
  assert.match(callbackSrc, /status === "cancelled"/);
  assert.match(callbackSrc, /status === "error"/);
  assert.match(callbackSrc, /scrubSensitiveParams/);
});

test("3. Zoho mappers handle Accounts, Contacts, Leads, Deals and relationship links gracefully", () => {
  const account = mapZohoAccountRow({
    id: "rec_acc",
    entityType: "accounts",
    externalId: "z_acc_1",
    rawPayload: {
      id: "z_acc_1",
      Account_Name: "Acme Corp",
      Industry: "SaaS",
      Phone: "+15550001",
      Billing_City: "Austin",
      Billing_Country: "USA",
    },
  });
  assert.equal(account.accountId, "z_acc_1");
  assert.equal(account.name, "Acme Corp");
  assert.equal(account.location, "Austin, USA");

  const contact = mapZohoContactRow({
    id: "rec_con",
    entityType: "contacts",
    externalId: "z_con_1",
    rawPayload: {
      id: "z_con_1",
      Full_Name: "Jane Doe",
      Email: "jane@acme.com",
      Account_Name: { id: "z_acc_1", name: "Acme Corp" },
    },
  });
  assert.equal(contact.companyExternalId, "z_acc_1");
  assert.equal(contact.companyName, "Acme Corp");

  const lead = mapZohoLeadRow({
    id: "rec_lead",
    entityType: "leads",
    externalId: "z_lead_1",
    rawPayload: {
      id: "z_lead_1",
      Full_Name: "Bob Smith",
      Email: "bob@prospect.io",
      Company: "Prospect IO",
      Lead_Status: "Contacted",
    },
  });
  assert.equal(lead.status, "CONTACTED");
  assert.equal(lead.company, "Prospect IO");

  const dealWithLinks = mapZohoDealRow({
    id: "rec_deal_1",
    entityType: "deals",
    externalId: "z_deal_1",
    rawPayload: {
      id: "z_deal_1",
      Deal_Name: "Annual Contract",
      Amount: 15000,
      Currency: "USD",
      Stage: "Negotiation",
      Account_Name: { id: "z_acc_1", name: "Acme Corp" },
      Contact_Name: { id: "z_con_1", name: "Jane Doe" },
    },
  });
  assert.equal(dealWithLinks.companyName, "Acme Corp");
  assert.equal(dealWithLinks.contactName, "Jane Doe");
  assert.ok(formatZohoAmount(dealWithLinks.amount, dealWithLinks.currency).includes("15,000"));

  // Missing relationships handled gracefully
  const dealNoLinks = mapZohoDealRow({
    id: "rec_deal_2",
    entityType: "deals",
    externalId: "z_deal_2",
    rawPayload: { id: "z_deal_2", Deal_Name: "Standalone Deal", Amount: 500 },
  });
  assert.equal(dealNoLinks.companyExternalId, null);
  assert.equal(dealNoLinks.contactExternalId, null);
});

test("4. ZohoDataDashboard enforces 4-module Sync All order, RBAC, 4-per-page history, disconnect confirmation, and routing", () => {
  assert.deepEqual([...ZOHO_SYNC_ENTITY_ORDER], ["accounts", "contacts", "leads", "deals"]);

  const intPageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/integrations/page.tsx"),
    "utf8",
  );
  assert.match(intPageSrc, /router\.push\("\/integrations\/zoho"\)/);

  const zohoPageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "app/(dashboard)/integrations/zoho/page.tsx"),
    "utf8",
  );
  assert.match(zohoPageSrc, /<ZohoDataDashboard/);

  const dashSrc = fs.readFileSync(
    path.resolve(process.cwd(), "components/zoho/ZohoDataDashboard.tsx"),
    "utf8",
  );
  assert.match(dashSrc, /getIntegrationSyncedRecordsApi/);
  assert.match(dashSrc, /getIntegrationDashboardByIdApi/);
  assert.match(dashSrc, /ZOHO_SYNC_ENTITY_ORDER/);
  assert.match(dashSrc, /Sync All/);
  assert.match(dashSrc, /RazorpaySyncHistoryPanel/);
  assert.match(dashSrc, /ZohoRecordDetailModal/);
  assert.match(dashSrc, /Confirm Disconnect/);
  assert.match(dashSrc, /canViewIntegrations/);
  assert.match(dashSrc, /canSyncIntegrations/);
  assert.match(dashSrc, /canDeleteIntegrations/);
  assert.equal(/clientSecret|accessToken|refreshToken|localStorage|sessionStorage/.test(dashSrc), false);
});

test("5. Zoho CRM sync controls and routes exist across Leads, Contacts, Companies, and Deals", () => {
  const readFile = (rel: string) =>
    fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

  const apiSrc = readFile("lib/api/integrationsApi.ts");
  assert.match(apiSrc, /\/api\/v1\/integrations\/zoho\/record-statuses/);
  assert.match(apiSrc, /\/api\/v1\/integrations\/zoho\/sync-module/);
  assert.match(apiSrc, /\/api\/v1\/integrations\/zoho\/sync-record/);

  const controlsSrc = readFile("components/zoho/ZohoCrmSyncControls.tsx");
  assert.match(controlsSrc, /Sync from Zoho/);
  assert.match(controlsSrc, /Sync to Zoho/);
  assert.match(controlsSrc, /Conflict/);

  for (const file of [
    "components/companies/CompaniesUI.tsx",
    "components/contacts/ContactsUI.tsx",
    "components/deals/DealsUI.tsx",
    "components/leads/LeadsUI.tsx",
    "app/(dashboard)/leads/page.tsx",
  ]) {
    const src = readFile(file);
    assert.ok(
      src.includes("ZohoSyncFromToolbarButton") || src.includes("ZohoRecordSyncAction"),
      `Expected Zoho sync controls in ${file}`,
    );
    assert.ok(
      src.includes('permission="integrations.update"'),
      `Expected canonical integrations.update RBAC guard in ${file}`,
    );
    assert.equal(
      src.includes('permission="integrations.sync"'),
      false,
      `Must not use non-existent integrations.sync permission in ${file}`,
    );
  }
});
