import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
    buildWhatsAppConnectPayload,
    buildWhatsAppTestPayload,
    findExistingWhatsAppIntegrationForWaba,
    getInitialWhatsAppFormValues,
    isMetaWhatsAppConnector,
    sanitizeWhatsAppError,
    validateWhatsAppConnectForm,
} from "../lib/whatsapp/whatsappConnectHelpers.ts";

test("1 & 2. META_WHATSAPP routes to dedicated modal while other providers keep existing routing", () => {
    assert.equal(isMetaWhatsAppConnector({ provider: "META_WHATSAPP" } as any), true);
    assert.equal(isMetaWhatsAppConnector({ provider: "meta_whatsapp" } as any), true);
    assert.equal(isMetaWhatsAppConnector({ provider: "META_ADS" } as any), false);
    assert.equal(isMetaWhatsAppConnector({ provider: "HUBSPOT" } as any), false);
    assert.equal(isMetaWhatsAppConnector({ provider: "CUSTOM_API" } as any), false);

    const pageSrc = fs.readFileSync(
        path.resolve(process.cwd(), "app/(dashboard)/integrations/page.tsx"),
        "utf8",
    );
    assert.match(pageSrc, /connector\.provider\?\.toUpperCase\(\)\s*===\s*"META_WHATSAPP"/);
    assert.match(pageSrc, /setIsWhatsAppConnectOpen\(true\)/);
    assert.match(pageSrc, /if\s*\(isProviderManagedOAuth\(connector\)\)/);
    assert.match(pageSrc, /setIsWizardOpen\(true\)/);
});

test("3 & 4. Test Connection and Connect payloads include only WhatsApp fields and exclude generic REST fields", () => {
    const values = {
        name: "Local WhatsApp Test WABA",
        phoneNumberId: "1485024924697249",
        businessAccountId: "1051748467943933",
        apiVersion: "v23.0",
        apiKey: "EAAG_test_token_1234",
        webhookSecret: "verify_secret_5678",
    };

    const testPayload = buildWhatsAppTestPayload(values);
    assert.deepEqual(testPayload, {
        provider: "META_WHATSAPP",
        apiKey: "EAAG_test_token_1234",
        config: {
            phoneNumberId: "1485024924697249",
            businessAccountId: "1051748467943933",
            apiVersion: "v23.0",
        },
    });

    const connectPayload = buildWhatsAppConnectPayload(values);
    assert.deepEqual(connectPayload, {
        name: "Local WhatsApp Test WABA",
        provider: "META_WHATSAPP",
        authType: "API_KEY",
        apiKey: "EAAG_test_token_1234",
        webhookSecret: "verify_secret_5678",
        config: {
            phoneNumberId: "1485024924697249",
            businessAccountId: "1051748467943933",
            apiVersion: "v23.0",
        },
    });
    assert.equal("apiUrl" in (connectPayload as any), false);
    assert.equal("httpMethod" in (connectPayload as any), false);
    assert.equal("requestBody" in (connectPayload as any), false);
    assert.equal("queryParams" in (connectPayload as any), false);
    assert.equal("targetModule" in (connectPayload as any), false);
});

test("5. Required WhatsApp fields and Graph API version format are validated", () => {
    const emptyRes = validateWhatsAppConnectForm({
        name: "",
        phoneNumberId: "",
        businessAccountId: "",
        apiVersion: "bad",
        apiKey: "",
        webhookSecret: "",
    });
    assert.equal(emptyRes.valid, false);
    assert.ok(emptyRes.errors.name);
    assert.ok(emptyRes.errors.phoneNumberId);
    assert.ok(emptyRes.errors.businessAccountId);
    assert.ok(emptyRes.errors.apiVersion);
    assert.ok(emptyRes.errors.apiKey);

    const validRes = validateWhatsAppConnectForm(
        {
            ...getInitialWhatsAppFormValues(null),
            phoneNumberId: "1485024924697249",
            businessAccountId: "1051748467943933",
            apiKey: "EAAG_secret",
        },
    );
    assert.equal(validRes.valid, true);
});

test("6. Secrets stay masked, are redacted from error messages, and are never stored in browser storage", () => {
    const values = {
        apiKey: "EAAG_SUPER_SECRET_TOKEN",
        webhookSecret: "WH_VERIFY_SECRET",
    };
    const sanitized = sanitizeWhatsAppError(
        "Request failed with Bearer EAAG_SUPER_SECRET_TOKEN and verify=WH_VERIFY_SECRET",
        values,
    );
    assert.equal(sanitized.includes("EAAG_SUPER_SECRET_TOKEN"), false);
    assert.equal(sanitized.includes("WH_VERIFY_SECRET"), false);
    assert.match(sanitized, /\[REDACTED\]/);

    const modalSrc = fs.readFileSync(
        path.resolve(process.cwd(), "components/integrations/WhatsAppConnectModal.tsx"),
        "utf8",
    );
    assert.doesNotMatch(modalSrc, /localStorage|sessionStorage/);
    assert.match(modalSrc, /type=\{showAccessToken \? "text" : "password"\}/);
    assert.match(modalSrc, /type=\{showWebhookToken \? "text" : "password"\}/);
});

test("7 & 8. Successful connection refreshes status and existing active WABA integration routes to reconnect without duplicates", () => {
    const pageSrc = fs.readFileSync(
        path.resolve(process.cwd(), "app/(dashboard)/integrations/page.tsx"),
        "utf8",
    );
    assert.match(pageSrc, /await initiateOAuth\("META_WHATSAPP", payload\);\s*await refresh\(\);/);

    const existing = findExistingWhatsAppIntegrationForWaba(
        [
            {
                id: "cmxef1lhm000i3xrzad7tfgdf",
                provider: "META_WHATSAPP",
                status: "ACTIVE",
                config: {
                    phoneNumberId: "1485024924697249",
                    businessAccountId: "1051748467943933",
                },
            } as any,
        ],
        "1051748467943933",
    );
    assert.ok(existing);
    assert.equal(existing.id, "cmxef1lhm000i3xrzad7tfgdf");
});
