import type {
  Connector,
  IntegrationInstance,
  PreflightTestPayload,
  ReconnectPayload,
} from "@/types/integrations";

export interface RazorpayConnectFormValues {
  name: string;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  syncFrequency: "MANUAL" | "HOURLY" | "EVERY_6_HOURS" | "DAILY";
}

export interface RazorpayConnectPayload {
  name: string;
  provider: "RAZORPAY";
  authType: "API_KEY";
  apiKey: string;
  apiSecret: string;
  webhookSecret?: string;
  customSecrets: {
    apiSecret: string;
  };
  config: {
    syncDirection: "INBOUND";
    syncFrequency: "MANUAL" | "HOURLY" | "EVERY_6_HOURS" | "DAILY";
    syncEntities: string[];
  };
}

export function isRazorpayConnector(
  connector: Pick<Connector, "provider" | "id" | "name"> | null | undefined,
): boolean {
  if (!connector) return false;
  if (connector.provider?.toUpperCase() === "RAZORPAY") return true;
  if (connector.id?.toUpperCase() === "RAZORPAY") return true;
  return false;
}

export function findExistingRazorpayIntegration(
  integrations: IntegrationInstance[] | undefined | null,
  connector?: Pick<Connector, "connectionId" | "connectionState"> | null,
): IntegrationInstance | null {
  if (!Array.isArray(integrations) || integrations.length === 0) return null;

  const explicitId =
    connector?.connectionId?.trim() || connector?.connectionState?.id?.trim();
  if (explicitId) {
    const byId = integrations.find(
      (i) => i.id === explicitId && i.provider?.toUpperCase() === "RAZORPAY",
    );
    if (byId) return byId;
  }

  return (
    integrations.find((i) => i.provider?.toUpperCase() === "RAZORPAY") || null
  );
}

export function getInitialRazorpayFormValues(
  connector: Connector | null,
  existing?: IntegrationInstance | null,
): RazorpayConnectFormValues {
  const cfg = (existing?.config ||
    connector?.connectionState?.config ||
    {}) as Record<string, unknown>;
  const rawFreq =
    typeof cfg.syncFrequency === "string"
      ? cfg.syncFrequency.trim().toUpperCase()
      : "HOURLY";
  const syncFrequency =
    rawFreq === "MANUAL" ||
    rawFreq === "HOURLY" ||
    rawFreq === "EVERY_6_HOURS" ||
    rawFreq === "DAILY"
      ? rawFreq
      : "HOURLY";

  return {
    name: existing?.name?.trim() || connector?.name?.trim() || "Razorpay",
    keyId: "",
    keySecret: "",
    webhookSecret: "",
    syncFrequency,
  };
}

export function validateRazorpayConnectForm(
  values: RazorpayConnectFormValues,
  options?: { isReconnect?: boolean },
): Partial<Record<keyof RazorpayConnectFormValues, string>> {
  const errors: Partial<Record<keyof RazorpayConnectFormValues, string>> = {};
  const isReconnect = Boolean(options?.isReconnect);

  if (!values.name.trim()) {
    errors.name = "Integration display name is required.";
  }

  const keyId = values.keyId.trim();
  if (!keyId && !isReconnect) {
    errors.keyId = "Razorpay Key ID is required.";
  } else if (keyId && !/^rzp_(live|test)_[A-Za-z0-9]+$/.test(keyId)) {
    errors.keyId =
      "Key ID should start with rzp_live_ or rzp_test_ (e.g. rzp_test_...).";
  }

  const keySecret = values.keySecret.trim();
  if (!keySecret && !isReconnect) {
    errors.keySecret = "Razorpay Key Secret is required.";
  } else if (isReconnect && ((keyId && !keySecret) || (!keyId && keySecret))) {
    errors.keySecret =
      "Provide both Key ID and Key Secret together when updating API keys.";
  }

  return errors;
}

export function buildRazorpayTestPayload(
  values: RazorpayConnectFormValues,
): PreflightTestPayload {
  const keyId = values.keyId.trim();
  const keySecret = values.keySecret.trim();
  const webhookSecret = values.webhookSecret.trim();

  return {
    provider: "RAZORPAY",
    authType: "API_KEY",
    apiKey: keyId,
    clientSecret: keySecret,
    customSecrets: {
      apiSecret: keySecret,
    },
    ...(webhookSecret ? { webhookSecret } : {}),
  };
}

export function buildRazorpayConnectPayload(
  values: RazorpayConnectFormValues,
): RazorpayConnectPayload {
  const keyId = values.keyId.trim();
  const keySecret = values.keySecret.trim();
  const webhookSecret = values.webhookSecret.trim();

  return {
    name: values.name.trim() || "Razorpay",
    provider: "RAZORPAY",
    authType: "API_KEY",
    apiKey: keyId,
    apiSecret: keySecret,
    ...(webhookSecret ? { webhookSecret } : {}),
    customSecrets: {
      apiSecret: keySecret,
    },
    config: {
      syncDirection: "INBOUND",
      syncFrequency: values.syncFrequency || "HOURLY",
      syncEntities: ["customers", "orders", "payments", "refunds"],
    },
  };
}

export function buildRazorpayReconnectPayload(
  values: RazorpayConnectFormValues,
): ReconnectPayload & { apiSecret?: string; webhookSecret?: string } {
  const keyId = values.keyId.trim();
  const keySecret = values.keySecret.trim();
  const webhookSecret = values.webhookSecret.trim();

  return {
    ...(keyId ? { apiKey: keyId } : {}),
    ...(keySecret ? { apiSecret: keySecret, customSecrets: { apiSecret: keySecret } } : {}),
    ...(webhookSecret ? { webhookSecret } : {}),
    config: {
      syncDirection: "INBOUND",
      syncFrequency: values.syncFrequency || "HOURLY",
      syncEntities: ["customers", "orders", "payments", "refunds"],
    },
  };
}

export function sanitizeRazorpayError(
  err: unknown,
  values?: Partial<RazorpayConnectFormValues>,
): string {
  const raw =
    (err as any)?.response?.data?.message ||
    (err as any)?.response?.data?.error ||
    (err as any)?.message ||
    "Failed to verify Razorpay connection.";
  let msg = typeof raw === "string" ? raw : String(raw);

  const secrets = [values?.keyId, values?.keySecret, values?.webhookSecret].filter(
    (s): s is string => Boolean(s && s.trim().length > 3),
  );
  for (const s of secrets) {
    msg = msg.split(s.trim()).join("[REDACTED]");
  }
  msg = msg.replace(/Basic\s+[A-Za-z0-9+/=]+/gi, "Basic [REDACTED]");
  return msg;
}
