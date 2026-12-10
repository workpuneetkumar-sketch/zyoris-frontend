import type { Connector, IntegrationInstance, PreflightTestPayload } from "@/types/integrations";

export interface WhatsAppConnectFormValues {
  name: string;
  phoneNumberId: string;
  businessAccountId: string;
  apiVersion: string;
  apiKey: string;
  webhookSecret: string;
}

export interface WhatsAppConnectPayload {
  name: string;
  provider: "META_WHATSAPP";
  authType: "API_KEY";
  apiKey: string;
  webhookSecret?: string;
  config: {
    phoneNumberId: string;
    businessAccountId: string;
    apiVersion: string;
  };
}

export interface WhatsAppValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof WhatsAppConnectFormValues, string>>;
}

export function isMetaWhatsAppConnector(connector?: Connector | null): boolean {
  return (connector?.provider || "").toUpperCase().trim() === "META_WHATSAPP";
}

export function getInitialWhatsAppFormValues(
  connector?: Connector | null
): WhatsAppConnectFormValues {
  const savedConfig =
    (connector?.connectionState?.config as Record<string, any> | undefined) || {};
  return {
    name:
      connector?.connectionState?.displayName ||
      connector?.name ||
      "WhatsApp Cloud API",
    phoneNumberId:
      typeof savedConfig.phoneNumberId === "string"
        ? savedConfig.phoneNumberId
        : "",
    businessAccountId:
      typeof savedConfig.businessAccountId === "string"
        ? savedConfig.businessAccountId
        : typeof savedConfig.wabaId === "string"
        ? savedConfig.wabaId
        : "",
    apiVersion:
      typeof savedConfig.apiVersion === "string" && savedConfig.apiVersion.trim()
        ? savedConfig.apiVersion.trim()
        : "v23.0",
    apiKey: "",
    webhookSecret: "",
  };
}

export function validateWhatsAppConnectForm(
  values: WhatsAppConnectFormValues
): WhatsAppValidationResult {
  const errors: Partial<Record<keyof WhatsAppConnectFormValues, string>> = {};

  if (!values.name.trim()) {
    errors.name = "Integration display name is required.";
  }

  const phoneId = values.phoneNumberId.trim();
  if (!phoneId) {
    errors.phoneNumberId = "Phone Number ID is required.";
  } else if (!/^[a-zA-Z0-9_-]{3,64}$/.test(phoneId)) {
    errors.phoneNumberId = "Phone Number ID format is invalid.";
  }

  const wabaId = values.businessAccountId.trim();
  if (!wabaId) {
    errors.businessAccountId = "WhatsApp Business Account ID (WABA ID) is required.";
  } else if (!/^[a-zA-Z0-9_-]{3,64}$/.test(wabaId)) {
    errors.businessAccountId = "WABA ID format is invalid.";
  }

  const apiVersion = values.apiVersion.trim();
  if (apiVersion && !/^v\d+\.\d+$/.test(apiVersion)) {
    errors.apiVersion = "Graph API version must look like v23.0.";
  }

  if (!values.apiKey.trim()) {
    errors.apiKey = "Permanent Access Token is required.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildWhatsAppTestPayload(
  values: WhatsAppConnectFormValues
): PreflightTestPayload {
  return {
    provider: "META_WHATSAPP",
    apiKey: values.apiKey.trim(),
    config: {
      phoneNumberId: values.phoneNumberId.trim(),
      businessAccountId: values.businessAccountId.trim(),
      apiVersion: values.apiVersion.trim() || "v23.0",
    },
  };
}

export function buildWhatsAppConnectPayload(
  values: WhatsAppConnectFormValues
): WhatsAppConnectPayload {
  const trimmedWebhookSecret = values.webhookSecret.trim();
  return {
    name: values.name.trim() || "WhatsApp Cloud API",
    provider: "META_WHATSAPP",
    authType: "API_KEY",
    apiKey: values.apiKey.trim(),
    ...(trimmedWebhookSecret ? { webhookSecret: trimmedWebhookSecret } : {}),
    config: {
      phoneNumberId: values.phoneNumberId.trim(),
      businessAccountId: values.businessAccountId.trim(),
      apiVersion: values.apiVersion.trim() || "v23.0",
    },
  };
}

/**
 * Finds an existing active META_WHATSAPP integration for the same WABA ID
 * so reconnect/re-auth does not create duplicate active integrations.
 */
export function findExistingWhatsAppIntegrationForWaba(
  integrations: IntegrationInstance[],
  wabaId: string
): IntegrationInstance | null {
  const targetWaba = wabaId.trim();
  if (!targetWaba) return null;
  return (
    integrations.find((item) => {
      if ((item.provider || "").toUpperCase() !== "META_WHATSAPP") return false;
      const status = (item.status || "").toUpperCase();
      if (status === "DISCONNECTED") return false;
      const cfg = (item.config as Record<string, any> | undefined) || {};
      const itemWaba = String(cfg.businessAccountId || cfg.wabaId || "").trim();
      return itemWaba === targetWaba;
    }) || null
  );
}

/**
 * Redacts any entered secret values from error messages before displaying or logging.
 */
export function sanitizeWhatsAppError(
  rawMessage: string,
  values?: Partial<WhatsAppConnectFormValues>
): string {
  let msg = rawMessage || "Failed to connect WhatsApp Cloud API.";
  const secrets = [values?.apiKey?.trim(), values?.webhookSecret?.trim()].filter(
    (s): s is string => Boolean(s && s.length >= 4)
  );
  for (const secret of secrets) {
    msg = msg.split(secret).join("[REDACTED]");
  }
  msg = msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
  return msg;
}
