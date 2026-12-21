"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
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
  buildWhatsAppConnectPayload,
  buildWhatsAppTestPayload,
  findExistingWhatsAppIntegrationForWaba,
  getInitialWhatsAppFormValues,
  sanitizeWhatsAppError,
  validateWhatsAppConnectForm,
  type WhatsAppConnectFormValues,
  type WhatsAppConnectPayload,
} from "@/lib/whatsapp/whatsappConnectHelpers";

interface WhatsAppConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  connector: Connector | null;
  existingIntegrations?: IntegrationInstance[];
  onTestConnection: (payload: PreflightTestPayload) => Promise<PreflightTestResponse>;
  onConnect: (payload: WhatsAppConnectPayload) => Promise<any>;
  onReconnectExisting?: (
    id: string,
    payload: ReconnectPayload | Record<string, any>
  ) => Promise<any>;
  canManage?: boolean;
}

export function WhatsAppConnectModal({
  isOpen,
  onClose,
  connector,
  existingIntegrations = [],
  onTestConnection,
  onConnect,
  onReconnectExisting,
  canManage = true,
}: WhatsAppConnectModalProps) {
  const [values, setValues] = useState<WhatsAppConnectFormValues>(() =>
    getInitialWhatsAppFormValues(connector)
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof WhatsAppConnectFormValues, string>>
  >({});
  const [showAccessToken, setShowAccessToken] = useState(false);
  const [showWebhookToken, setShowWebhookToken] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setValues(getInitialWhatsAppFormValues(connector));
      setFieldErrors({});
      setShowAccessToken(false);
      setShowWebhookToken(false);
      setTestFeedback(null);
      setSubmitError(null);
    }
  }, [isOpen, connector]);

  if (!isOpen || !connector) return null;

  const updateField = (
    field: keyof WhatsAppConnectFormValues,
    value: string
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    setSubmitError(null);
    if (field !== "name" && field !== "webhookSecret") {
      setTestFeedback(null);
    }
  };

  const handleTest = async () => {
    const validation = validateWhatsAppConnectForm(values);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      toast.error("Please fill in all required WhatsApp fields before testing.");
      return;
    }

    setIsTesting(true);
    setTestFeedback(null);
    setSubmitError(null);

    try {
      const res = await onTestConnection(buildWhatsAppTestPayload(values));
      if (res?.success) {
        const msg = res.message || "WhatsApp Cloud API credentials verified.";
        setTestFeedback({ ok: true, message: msg });
        toast.success(msg);
      } else {
        const msg = sanitizeWhatsAppError(
          res?.message || "Connection test failed.",
          values
        );
        setTestFeedback({ ok: false, message: msg });
        toast.error(msg);
      }
    } catch (err: any) {
      const raw =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to test WhatsApp Cloud API connection.";
      const msg = sanitizeWhatsAppError(raw, values);
      setTestFeedback({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || isSubmitting) return;

    const validation = validateWhatsAppConnectForm(values);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      toast.error("Please resolve the highlighted fields.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = buildWhatsAppConnectPayload(values);
      const existingForWaba = findExistingWhatsAppIntegrationForWaba(
        existingIntegrations,
        values.businessAccountId
      );

      if (existingForWaba && onReconnectExisting) {
        await onReconnectExisting(existingForWaba.id, {
          apiKey: payload.apiKey,
          ...(payload.webhookSecret ? { webhookSecret: payload.webhookSecret } : {}),
          config: {
            ...(existingForWaba.config || {}),
            ...payload.config,
          },
        });
      } else {
        await onConnect(payload);
      }

      toast.success("WhatsApp Cloud API connected successfully.");
      onClose();
    } catch (err: any) {
      const raw =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to connect WhatsApp Cloud API.";
      const msg = sanitizeWhatsAppError(raw, values);
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-surface border border-border rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-surface-secondary/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text">
                Connect WhatsApp Cloud API
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Configure your Meta WhatsApp Business Cloud API credentials
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-4 overflow-y-auto flex-1"
        >
          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 flex items-start gap-2.5 text-xs text-text-secondary">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              Credentials are encrypted server-side in the Credential Vault and
              never stored in browser storage.
            </span>
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-error/10 border border-error/20 flex items-start gap-2 text-xs text-error">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {testFeedback && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
                testFeedback.ok
                  ? "bg-success/10 border-success/20 text-success"
                  : "bg-error/10 border-error/20 text-error"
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

          {/* Integration Display Name */}
          <div>
            <label
              htmlFor="wa-display-name"
              className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5"
            >
              Integration Display Name *
            </label>
            <input
              id="wa-display-name"
              type="text"
              value={values.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="WhatsApp Cloud API"
              className="w-full px-3.5 py-2 rounded-lg bg-surface text-text text-sm border border-border focus:border-primary focus:outline-none"
            />
            {fieldErrors.name && (
              <p className="text-xs text-error mt-1">{fieldErrors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Phone Number ID */}
            <div>
              <label
                htmlFor="wa-phone-number-id"
                className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5"
              >
                Phone Number ID *
              </label>
              <input
                id="wa-phone-number-id"
                type="text"
                value={values.phoneNumberId}
                onChange={(e) => updateField("phoneNumberId", e.target.value)}
                placeholder="105948392019"
                className="w-full px-3.5 py-2 rounded-lg bg-surface text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
              />
              {fieldErrors.phoneNumberId && (
                <p className="text-xs text-error mt-1">
                  {fieldErrors.phoneNumberId}
                </p>
              )}
            </div>

            {/* WABA ID */}
            <div>
              <label
                htmlFor="wa-waba-id"
                className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5"
              >
                WABA ID *
              </label>
              <input
                id="wa-waba-id"
                type="text"
                value={values.businessAccountId}
                onChange={(e) =>
                  updateField("businessAccountId", e.target.value)
                }
                placeholder="102938475610293"
                className="w-full px-3.5 py-2 rounded-lg bg-surface text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
              />
              {fieldErrors.businessAccountId && (
                <p className="text-xs text-error mt-1">
                  {fieldErrors.businessAccountId}
                </p>
              )}
            </div>
          </div>

          {/* Graph API Version */}
          <div>
            <label
              htmlFor="wa-api-version"
              className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5"
            >
              Graph API Version
            </label>
            <input
              id="wa-api-version"
              type="text"
              value={values.apiVersion}
              onChange={(e) => updateField("apiVersion", e.target.value)}
              placeholder="v23.0"
              className="w-full px-3.5 py-2 rounded-lg bg-surface text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
            />
            {fieldErrors.apiVersion && (
              <p className="text-xs text-error mt-1">
                {fieldErrors.apiVersion}
              </p>
            )}
          </div>

          {/* Permanent Access Token */}
          <div>
            <label
              htmlFor="wa-access-token"
              className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5"
            >
              Permanent Access Token *
            </label>
            <div className="relative">
              <input
                id="wa-access-token"
                type={showAccessToken ? "text" : "password"}
                autoComplete="off"
                value={values.apiKey}
                onChange={(e) => updateField("apiKey", e.target.value)}
                placeholder="EAAG..."
                className="w-full pl-3.5 pr-10 py-2 rounded-lg bg-surface text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setShowAccessToken((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text"
                aria-label={showAccessToken ? "Hide access token" : "Show access token"}
              >
                {showAccessToken ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {fieldErrors.apiKey && (
              <p className="text-xs text-error mt-1">{fieldErrors.apiKey}</p>
            )}
          </div>

          {/* Webhook Verify Token */}
          <div>
            <label
              htmlFor="wa-webhook-secret"
              className="block text-xs font-semibold text-text uppercase tracking-wider mb-1.5"
            >
              Webhook Verify Token{" "}
              <span className="text-text-muted font-normal lowercase">
                (optional)
              </span>
            </label>
            <div className="relative">
              <input
                id="wa-webhook-secret"
                type={showWebhookToken ? "text" : "password"}
                autoComplete="off"
                value={values.webhookSecret}
                onChange={(e) => updateField("webhookSecret", e.target.value)}
                placeholder="Custom verify token string"
                className="w-full pl-3.5 pr-10 py-2 rounded-lg bg-surface text-text text-sm border border-border focus:border-primary focus:outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setShowWebhookToken((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text"
                aria-label={
                  showWebhookToken ? "Hide verify token" : "Show verify token"
                }
              >
                {showWebhookToken ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleTest}
              disabled={isTesting || isSubmitting}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-hover text-text text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {isTesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Testing...</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-primary" />
                  <span>Test Connection</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-border bg-surface hover:bg-surface-hover text-text-secondary text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isTesting || !canManage}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-primary-foreground text-xs font-semibold shadow-sm transition-all disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <span>Connect WhatsApp</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
