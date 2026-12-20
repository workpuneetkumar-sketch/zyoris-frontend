import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

describe("Slack Frontend Integration", () => {
  it("exposes /integrations/slack page and SlackIntegrationDashboard component", () => {
    const pagePath = path.join(ROOT, "app/(dashboard)/integrations/slack/page.tsx");
    const dashPath = path.join(ROOT, "components/slack/SlackIntegrationDashboard.tsx");
    assert.equal(fs.existsSync(pagePath), true);
    assert.equal(fs.existsSync(dashPath), true);

    const dashSource = fs.readFileSync(dashPath, "utf8");
    assert.ok(dashSource.includes("Connect Slack Workspace"));
    assert.ok(dashSource.includes("No Slack Workspace Connected"));
    assert.ok(dashSource.includes("Default Notification Channel"));
    assert.ok(dashSource.includes("User Mappings"));
    assert.ok(dashSource.includes("Zyoris Organization User"));
    assert.ok(dashSource.includes("[Linked]"));
    assert.ok(dashSource.includes("Activity Log"));
    assert.ok(dashSource.includes("Inbound Slack Webhook Events"));
  });

  it("routes SLACK dashboard navigation from /integrations to /integrations/slack", () => {
    const integrationsPage = fs.readFileSync(
      path.join(ROOT, "app/(dashboard)/integrations/page.tsx"),
      "utf8"
    );
    assert.ok(integrationsPage.includes('connector.provider?.toUpperCase() === "SLACK"'));
    assert.ok(integrationsPage.includes("/integrations/slack"));
  });

  it("defines real Slack API client endpoints in lib/api/integrationsApi.ts", () => {
    const apiSource = fs.readFileSync(
      path.join(ROOT, "lib/api/integrationsApi.ts"),
      "utf8"
    );
    const expectedFunctions = [
      "getSlackOverviewApi",
      "getSlackChannelsApi",
      "getSlackUsersApi",
      "updateSlackPreferencesApi",
      "getSlackUserMappingsApi",
      "upsertSlackUserMappingApi",
      "deleteSlackUserMappingApi",
      "sendSlackMessageApi",
      "getSlackActivityApi",
    ];
    for (const fn of expectedFunctions) {
      assert.ok(apiSource.includes(`export async function ${fn}`), `Missing ${fn}`);
    }
    assert.ok(apiSource.includes("/slack/channels"));
    assert.ok(apiSource.includes("/slack/preferences"));
    assert.ok(apiSource.includes("/slack/user-mappings"));
    assert.ok(apiSource.includes("/slack/activity"));
  });

  it("treats SLACK as 1-click OAuth2 in integrationContracts.ts", () => {
    const contracts = fs.readFileSync(
      path.join(ROOT, "lib/utils/integrationContracts.ts"),
      "utf8"
    );
    assert.ok(contracts.includes('"SLACK"'));
    assert.ok(contracts.includes('p === "SLACK"'));
  });
});
