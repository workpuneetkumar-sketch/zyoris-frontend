"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteShopifyWebhookSubscriptionApi,
  getShopifyWebhooksApi,
  registerShopifyWebhooksApi,
  retryShopifyWebhookEventApi,
} from "@/lib/api/shopifyApi";
import type { ShopifyWebhookStatusResponse } from "@/types/shopify";

interface ShopifyWebhooksPanelProps {
  integrationId: string;
  canManage?: boolean;
}

export function ShopifyWebhooksPanel({
  integrationId,
  canManage = false,
}: ShopifyWebhooksPanelProps) {
  const [data, setData] = useState<ShopifyWebhookStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isRegistering, setIsRegistering] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getShopifyWebhooksApi(integrationId, {
        limit: 50,
        status: statusFilter,
      });
      setData(res);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load Shopify webhook status."
      );
    } finally {
      setLoading(false);
    }
  }, [integrationId, statusFilter]);

  useEffect(() => {
    if (integrationId) {
      void load();
    }
  }, [integrationId, load]);

  const handleCopyUrl = () => {
    if (!data?.callbackUrl || typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(data.callbackUrl);
    setCopiedUrl(true);
    toast.success("Shopify webhook callback URL copied.");
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleRegister = async () => {
    setIsRegistering(true);
    try {
      const res = await registerShopifyWebhooksApi(integrationId);
      const regCount = res.registered?.length ?? 0;
      const failCount = res.failed?.length ?? 0;
      const prunedCount = res.pruned?.length ?? 0;
      const prunedNote = prunedCount > 0 ? `, pruned ${prunedCount} stale` : "";
      if (failCount > 0) {
        toast.warning(
          `Registered ${regCount} webhook(s)${prunedNote}; ${failCount} failed. Check store scopes or public HTTPS URL.`
        );
      } else {
        toast.success(
          `Registered ${regCount} new webhook subscription(s) (${res.alreadyPresent?.length ?? 0} already active${prunedNote}).`
        );
      }
      await load();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to register Shopify webhooks."
      );
    } finally {
      setIsRegistering(false);
    }
  };

  const handleDelete = async (subscriptionId: string) => {
    setDeletingId(subscriptionId);
    try {
      await deleteShopifyWebhookSubscriptionApi(integrationId, subscriptionId);
      toast.success("Shopify webhook subscription deleted.");
      await load();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to delete webhook subscription."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleRetry = async (eventId: string) => {
    setRetryingId(eventId);
    try {
      const res = await retryShopifyWebhookEventApi(integrationId, eventId);
      if (res.status === "FAILED") {
        toast.error(res.message || "Webhook retry failed.");
      } else {
        toast.success(res.message || "Webhook event reprocessed.");
      }
      await load();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to retry webhook event."
      );
    } finally {
      setRetryingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-10 rounded-2xl border border-border bg-surface text-center text-xs text-text-muted">
        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
        Loading live Shopify webhook subscriptions and events...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-2xl border border-error/30 bg-error/5 text-error text-xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-lg border border-error/30 bg-surface text-error font-semibold hover:bg-error/10"
        >
          Retry
        </button>
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div className="space-y-5">
      {/* Header & Callback URL */}
      <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Webhook className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text">Shopify Webhooks</h3>
              <p className="text-xs text-text-muted">
                Real-time raw-body HMAC-SHA256 verified ingress with async processing & retry.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg border border-border bg-surface text-text text-xs font-medium hover:bg-surface-hover flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => void handleRegister()}
                disabled={isRegistering}
                className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-dark flex items-center gap-1.5 disabled:opacity-50"
              >
                {isRegistering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Webhook className="w-3.5 h-3.5" />
                )}
                {isRegistering ? "Registering..." : "Register Missing Webhooks"}
              </button>
            )}
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-surface-secondary border border-border">
            <span className="text-text-muted block text-[11px]">Active Subscriptions</span>
            <span className="text-base font-bold text-text">
              {stats?.activeSubscriptions ?? 0} / {stats?.expectedSubscriptions ?? 0}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-surface-secondary border border-border">
            <span className="text-text-muted block text-[11px]">Total Events</span>
            <span className="text-base font-bold text-text">{stats?.totalEvents ?? 0}</span>
          </div>
          <div className="p-3 rounded-xl bg-surface-secondary border border-border">
            <span className="text-text-muted block text-[11px]">Failed Deliveries</span>
            <span
              className={`text-base font-bold ${
                (stats?.failedEvents ?? 0) > 0 ? "text-error" : "text-success"
              }`}
            >
              {stats?.failedEvents ?? 0}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-surface-secondary border border-border">
            <span className="text-text-muted block text-[11px]">Signature Verification</span>
            <span className="text-xs font-semibold text-success flex items-center gap-1 mt-1">
              <ShieldCheck className="w-3.5 h-3.5" /> X-Shopify-Hmac-Sha256
            </span>
          </div>
        </div>

        {/* Callback URL */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-text-secondary">
            Ingress Callback URL (Signed with Shopify App Secret)
          </span>
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-surface-secondary border border-border font-mono text-[11px] text-text break-all">
            <span className="flex-1 select-all">
              {data?.callbackUrl || "Set BACKEND_URL or SHOPIFY_REDIRECT_URI on the server to compute callback URL."}
            </span>
            {data?.callbackUrl && (
              <button
                type="button"
                onClick={handleCopyUrl}
                className="p-1.5 rounded-lg hover:bg-surface text-text-muted hover:text-text shrink-0"
                title="Copy Callback URL"
              >
                {copiedUrl ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
          <p className="text-[11px] text-text-muted">
            GDPR mandatory topics handled automatically:{" "}
            <span className="font-mono">{data?.complianceTopics.join(", ")}</span> (declare in{" "}
            <span className="font-mono">shopify.app.toml</span> for public Shopify apps).
          </p>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-3 border-b border-border bg-surface-secondary/40 flex items-center justify-between">
          <h4 className="text-xs font-bold text-text">
            Registered Subscriptions ({data?.subscriptions.length ?? 0})
          </h4>
          {data?.webhooksSyncedAt && (
            <span className="text-[11px] text-text-muted">
              Updated {new Date(data.webhooksSyncedAt).toLocaleString()}
            </span>
          )}
        </div>
        {(data?.subscriptions.length ?? 0) === 0 ? (
          <div className="p-8 text-center text-xs text-text-muted">
            No Shopify webhook subscriptions registered yet.
            {canManage && " Click 'Register Missing Webhooks' to subscribe automatically."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-secondary/50 text-text-muted text-left">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Topic</th>
                  <th className="px-4 py-2.5 font-semibold">Format</th>
                  <th className="px-4 py-2.5 font-semibold">Callback URL</th>
                  {canManage && <th className="px-4 py-2.5 font-semibold text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data?.subscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-surface-secondary/30">
                    <td className="px-4 py-2.5 font-mono font-semibold text-text">{sub.topic}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{sub.format}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-text-muted break-all">
                      {sub.callbackUrl || "—"}
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDelete(sub.id)}
                          disabled={deletingId === sub.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-error/30 text-error hover:bg-error/10 text-[11px] font-semibold disabled:opacity-50"
                        >
                          {deletingId === sub.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Webhook Events */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-3 border-b border-border bg-surface-secondary/40 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-text">
            Recent Webhook Events ({data?.events.length ?? 0})
          </h4>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1 rounded-lg border border-border bg-surface text-xs text-text"
          >
            <option value="ALL">All Statuses</option>
            <option value="PROCESSED">Processed</option>
            <option value="PENDING">Pending</option>
            <option value="PROCESSING">Processing</option>
            <option value="FAILED">Failed</option>
            <option value="IGNORED">Ignored</option>
          </select>
        </div>
        {(data?.events.length ?? 0) === 0 ? (
          <div className="p-8 text-center text-xs text-text-muted">
            No webhook events received yet for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-secondary/50 text-text-muted text-left">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Topic</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Received</th>
                  <th className="px-4 py-2.5 font-semibold">Retries</th>
                  <th className="px-4 py-2.5 font-semibold">Error</th>
                  {canManage && <th className="px-4 py-2.5 font-semibold text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data?.events.map((evt) => {
                  const statusUpper = evt.status.toUpperCase();
                  return (
                    <tr key={evt.id} className="hover:bg-surface-secondary/30">
                      <td className="px-4 py-2.5 font-mono font-semibold text-text">
                        {evt.eventType}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            statusUpper === "PROCESSED"
                              ? "bg-success/10 text-success border-success/20"
                              : statusUpper === "FAILED"
                                ? "bg-error/10 text-error border-error/20"
                                : "bg-warning/10 text-warning border-warning/20"
                          }`}
                        >
                          {statusUpper === "PROCESSED" && <CheckCircle2 className="w-3 h-3" />}
                          {statusUpper}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-text-secondary whitespace-nowrap">
                        {new Date(evt.receivedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-text-secondary">{evt.retryCount}</td>
                      <td className="px-4 py-2.5 text-error max-w-xs truncate" title={evt.errorMessage ?? ""}>
                        {evt.errorMessage || "—"}
                      </td>
                      {canManage && (
                        <td className="px-4 py-2.5 text-right">
                          {statusUpper === "FAILED" ? (
                            <button
                              type="button"
                              onClick={() => void handleRetry(evt.id)}
                              disabled={retryingId === evt.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-primary/30 text-primary hover:bg-primary/10 text-[11px] font-semibold disabled:opacity-50"
                            >
                              {retryingId === evt.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3 h-3" />
                              )}
                              Retry
                            </button>
                          ) : (
                            <span className="text-text-muted">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
