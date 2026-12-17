"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Connector,
  IntegrationInstance,
  PreflightTestPayload,
  PreflightTestResponse,
  ReconnectPayload,
} from "@/types/integrations";
import {
  buildRazorpayConnectPayload,
  buildRazorpayReconnectPayload,
  buildRazorpayTestPayload,
  findExistingRazorpayIntegration,
  getInitialRazorpayFormValues,
  sanitizeRazorpayError,
  validateRazorpayConnectForm,
  type RazorpayConnectFormValues,
  type RazorpayConnectPayload,
} from "@/lib/razorpay/razorpayConnectHelpers";
import { getRazorpayOAuthStatusApi } from "@/lib/api/integrationsApi";

interface RazorpayConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  connector: Connector | null;
  existingIntegrations?: IntegrationInstance[];
  onTestConnection: (payload: PreflightTestPayload) => Promise<PreflightTestResponse>;
  onConnect: (payload: RazorpayConnectPayload) => Promise<any>;
  onReconnectExisting?: (
    id: string,
    payload: ReconnectPayload | Record<string, any>
  ) => Promise<any>;
  canManage?: boolean;
}

export function RazorpayConnectModal({
  isOpen,
  onClose,
  connector,
  existingIntegrations = [],
  onTestConnection,
  onConnect,
  onReconnectExisting,
  canManage = true,
}: RazorpayConnectModalProps) {
  const existingIntegration = findExistingRazorpayIntegration(
    existingIntegrations,
    connector,
  );
  const isReconnect = Boolean(existingIntegration);

  const [values, setValues] = useState<RazorpayConnectFormValues>(() =>
    getInitialRazorpayFormValues(connector, existingIntegration),
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof RazorpayConnectFormValues, string>>
  >({});
  const [showKeySecret, setShowKeySecret] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthRedirecting, setIsOAuthRedirecting] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState<boolean | null>(null);
  const [showApiKeyForm, setShowApiKeyForm] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const existing = findExistingRazorpayIntegration(
        existingIntegrations,
        connector,
      );
      setValues(getInitialRazorpayFormValues(connector, existing));
      setFieldErrors({});
      setShowKeySecret(false);
      setShowWebhookSecret(false);
      setIsOAuthRedirecting(false);
      setTestFeedback(null);
      setSubmitError(null);

      getRazorpayOAuthStatusApi()
        .then((res) => {
          const configured = Boolean(res?.oauthConfigured);
          setOauthConfigured(configured);
          setShowApiKeyForm(!configured);
        })
        .catch(() => {
          setOauthConfigured(false);
          setShowApiKeyForm(true);
        });
    }
  }, [isOpen, connector, existingIntegrations]);

  if (!isOpen || !connector) return null;

  const handleOAuthConnect = async () => {
    if (isOAuthRedirecting || isSubmitting || !canManage) return;
    setIsOAuthRedirecting(true);
    setSubmitError(null);
    try {
      const res = await onConnect({
        authType: "OAUTH2",
        ...(existingIntegration ? { integrationId: existingIntegration.id } : {}),
      } as any);
      const authUrl = res?.authorizationUrl || res?.authUrl || res?.url;
      if (authUrl && typeof window !== "undefined") {
        toast.info("Redirecting to Razorpay to authorize your account...");
        window.location.assign(authUrl);
        return;
      }
      throw new Error("Razorpay authorization URL was not returned.");
    } catch (err) {
      const safeMsg = sanitizeRazorpayError(err, values);
      setSubmitError(safeMsg);
      toast.error(safeMsg);
      setIsOAuthRedirecting(false);
    }
  };

  const updateField = (
    field: keyof RazorpayConnectFormValues,
    value: string,
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (field === "keyId" || field === "keySecret") {
      setTestFeedback(null);
    }
    setSubmitError(null);
  };

  const handleTest = async () => {
    const errors = validateRazorpayConnectForm(values, { isReconnect: false });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setTestFeedback(null);
      return;
    }

    setIsTesting(true);
    setTestFeedback(null);
    setSubmitError(null);

    try {
      const res = await onTestConnection(buildRazorpayTestPayload(values));
      if (res?.success) {
        const latencyLabel =
          typeof res.latencyMs === "number" ? ` (${res.latencyMs} ms)` : "";
        setTestFeedback({
          ok: true,
          message: `Razorpay API credentials verified${latencyLabel}.`,
        });
        toast.success("Razorpay connection test passed.");
      } else {
        const rawErr =
          typeof res?.error === "string"
            ? res.error
            : (res?.error as any)?.message || res?.message || "Razorpay connection test failed.";
        const msg = sanitizeRazorpayError(rawErr, values);
        setTestFeedback({ ok: false, message: msg });
      }
    } catch (err) {
      setTestFeedback({
        ok: false,
        message: sanitizeRazorpayError(err, values),
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;

    const errors = validateRazorpayConnectForm(values, { isReconnect });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      if (existingIntegration && onReconnectExisting) {
        await onReconnectExisting(
          existingIntegration.id,
          buildRazorpayReconnectPayload(values),
        );
        toast.success("Razorpay integration reconnected successfully.");
      } else {
        await onConnect(buildRazorpayConnectPayload(values));
        toast.success("Razorpay integration connected successfully.");
      }
      onClose();
    } catch (err) {
      const safeMsg = sanitizeRazorpayError(err, values);
      setSubmitError(safeMsg);
      toast.error(safeMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-secondary/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-text">
                {isReconnect ? "Reconnect Razorpay" : "Connect Razorpay"}
              </h2>
              <p className="text-xs text-text-muted">
                Sync customers, orders, payments, and refunds securely via Credential Vault
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting || isTesting}
            className="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-secondary transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Primary One-Click OAuth Experience */}
          <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-500/15 text-blue-600 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-text">
                  One-Click Razorpay Connection (OAuth)
                </h3>
                <p className="text-xs text-text-secondary">
                  Connect your Razorpay account to sync customers, orders, payments and payment links.
                </p>
              </div>
            </div>

            {oauthConfigured === false && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                Razorpay OAuth requires Platform Partner approval and server credentials (
                <code>RAZORPAY_CLIENT_ID</code> / <code>RAZORPAY_CLIENT_SECRET</code>). Until
                configured, connect using your Test Mode API keys below.
              </div>
            )}

            <button
              type="button"
              onClick={handleOAuthConnect}
              disabled={!canManage || isOAuthRedirecting || oauthConfigured === false || oauthConfigured === null}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
            >
              {isOAuthRedirecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              {isOAuthRedirecting
                ? "Redirecting to Razorpay..."
                : isReconnect
                  ? "Reconnect with Razorpay"
                  : "Connect with Razorpay"}
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3">
            <span className="text-[11px] text-text-muted">
              Developer / Test Mode API Keys
            </span>
            <button
              type="button"
              onClick={() => setShowApiKeyForm((prev) => !prev)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              {showApiKeyForm ? "Hide API Key Form" : "Use API Key & Secret"}
            </button>
          </div>

          {showApiKeyForm && (
            <form onSubmit={handleSubmit} className="space-y-4">
          {/* Display Name */}
          <div>
            <label className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5">
              Integration Display Name *
            </label>
            <input
              type="text"
              value={values.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="Razorpay"
              className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary/40 text-text text-sm border border-border focus:border-primary focus:outline-none"
            />
            {fieldErrors.name && (
              <p className="text-xs text-error mt-1">{fieldErrors.name}</p>
            )}
          </div>

          {/* Key ID */}
          <div>
            <label className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5">
              Razorpay Key ID {isReconnect ? "(leave blank to keep current)" : "*"}
            </label>
            <input
              type="text"
              value={values.keyId}
              onChange={(e) => updateField("keyId", e.target.value)}
              placeholder="rzp_live_... or rzp_test_..."
              autoComplete="off"
              className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary/40 text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
            />
            {fieldErrors.keyId && (
              <p className="text-xs text-error mt-1">{fieldErrors.keyId}</p>
            )}
          </div>

          {/* Key Secret */}
          <div>
            <label className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5">
              Razorpay Key Secret {isReconnect ? "(leave blank to keep current)" : "*"}
            </label>
            <div className="relative">
              <input
                type={showKeySecret ? "text" : "password"}
                value={values.keySecret}
                onChange={(e) => updateField("keySecret", e.target.value)}
                placeholder={isReconnect ? "••••••••••••••••" : "Enter Key Secret"}
                autoComplete="new-password"
                className="w-full pl-3.5 pr-10 py-2 rounded-lg bg-surface-secondary/40 text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKeySecret((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
                aria-label="Toggle Key Secret visibility"
              >
                {showKeySecret ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {fieldErrors.keySecret && (
              <p className="text-xs text-error mt-1">{fieldErrors.keySecret}</p>
            )}
          </div>

          {/* Webhook Secret */}
          <div>
            <label className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5">
              Webhook Secret (Optional)
            </label>
            <div className="relative">
              <input
                type={showWebhookSecret ? "text" : "password"}
                value={values.webhookSecret}
                onChange={(e) => updateField("webhookSecret", e.target.value)}
                placeholder="whsec_... (stored separately from API Key Secret)"
                autoComplete="new-password"
                className="w-full pl-3.5 pr-10 py-2 rounded-lg bg-surface-secondary/40 text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setShowWebhookSecret((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
                aria-label="Toggle Webhook Secret visibility"
              >
                {showWebhookSecret ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-text-muted mt-1">
              Used strictly for HMAC-SHA256 verification of raw Razorpay webhook deliveries.
            </p>
          </div>

          {/* Sync Frequency */}
          <div>
            <label className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5">
              Background Sync Schedule
            </label>
            <select
              value={values.syncFrequency}
              onChange={(e) =>
                updateField(
                  "syncFrequency",
                  e.target.value as RazorpayConnectFormValues["syncFrequency"],
                )
              }
              className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary/40 text-text text-sm border border-border focus:border-primary focus:outline-none"
            >
              <option value="HOURLY">Hourly (Recommended)</option>
              <option value="EVERY_6_HOURS">Every 6 Hours</option>
              <option value="DAILY">Daily</option>
              <option value="MANUAL">Manual Only</option>
            </select>
          </div>

          {/* Security Notice */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-text-secondary leading-relaxed">
              Credentials are encrypted per organization in Zyoris Credential Vault and verified against Razorpay before activation.
            </p>
          </div>

          {/* Feedback */}
          {testFeedback && (
            <div
              className={`rounded-xl border p-3 flex items-start gap-2.5 text-xs ${
                testFeedback.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {testFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{testFeedback.message}</span>
            </div>
          )}

          {submitError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <button
              type="button"
              onClick={handleTest}
              disabled={isTesting || isSubmitting || !canManage || (!values.keyId.trim() || !values.keySecret.trim())}
              className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text hover:bg-surface-secondary transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isTesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5 text-amber-500" />
              )}
              Test Connection
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting || isTesting}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-text-secondary hover:text-text hover:bg-surface-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isTesting || !canManage}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isReconnect ? "Reconnect Razorpay" : "Connect Razorpay"}
              </button>
            </div>
          </div>
        </form>
          )}
        </div>
      </div>
    </div>
  );
}
