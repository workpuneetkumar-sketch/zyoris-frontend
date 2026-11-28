"use client";

import React, { useEffect, useState, useCallback, useId } from "react";
import {
  Connector,
  MetaAdAccount,
  MetaAdsAccountsResponse,
} from "@/types/integrations";
import {
  getMetaAdsAccountsApi,
  selectMetaAdsAccountApi,
  reconnectIntegrationApi,
} from "@/lib/api/integrationsApi";
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Building2,
  ShieldCheck,
  Clock,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";

export interface MetaAdsAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  connector: Connector | null;
  canUpdate?: boolean;
  onAccountSelected?: () => Promise<void> | void;
}

export function MetaAdsAccountModal({
  isOpen,
  onClose,
  connector,
  canUpdate = true,
  onAccountSelected,
}: MetaAdsAccountModalProps) {
  const titleId = useId();
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReauthorizing, setIsReauthorizing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requiresReauth, setRequiresReauth] = useState(false);
  const [accountsData, setAccountsData] = useState<MetaAdsAccountsResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");

  const integrationId =
    connector?.connectionId || connector?.connectionState?.id || connector?.integration?.id || "";

  const loadAccounts = useCallback(async () => {
    if (!integrationId) return;
    setIsLoading(true);
    setErrorMessage(null);
    setRequiresReauth(false);
    try {
      const res = await getMetaAdsAccountsApi(integrationId);
      setAccountsData(res);
      const currentSelected =
        res.selectedAdAccountId ||
        (connector?.connectionState?.config?.selectedAdAccountId as string | undefined) ||
        "";
      if (currentSelected) {
        setSelectedId(currentSelected);
      } else if (res.adAccounts.length > 0) {
        const firstActive = res.adAccounts.find((a) => a.accountStatus !== 101);
        setSelectedId(firstActive?.id || "");
      } else {
        setSelectedId("");
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const details = err?.response?.data?.details;
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to discover Meta Ad Accounts.";
      setErrorMessage(msg);
      if (status === 401 || status === 403 || details?.reconnectRequired) {
        setRequiresReauth(true);
      }
    } finally {
      setIsLoading(false);
    }
  }, [integrationId, connector?.connectionState?.config?.selectedAdAccountId]);

  useEffect(() => {
    if (isOpen && integrationId) {
      loadAccounts();
    } else if (!isOpen) {
      setErrorMessage(null);
      setRequiresReauth(false);
    }
  }, [isOpen, integrationId, loadAccounts]);

  if (!isOpen || !connector) return null;

  const savedConfig = (connector.connectionState?.config || {}) as Record<string, any>;
  const metaUserName =
    accountsData?.metaUserName || savedConfig.metaUserName || savedConfig.metaUserId || null;
  const daysRemaining = accountsData?.daysRemaining ?? null;
  const isExpiringSoon = accountsData?.isExpiringSoon ?? false;
  const adAccounts = accountsData?.adAccounts || [];

  const handleSave = async () => {
    if (!integrationId || !selectedId || !canUpdate || isSaving) return;
    setIsSaving(true);
    try {
      const res = await selectMetaAdsAccountApi(integrationId, selectedId);
      toast.success(res.message || "Meta Ad Account selected.");
      if (onAccountSelected) {
        await onAccountSelected();
      }
      onClose();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to select Meta Ad Account.";
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReauthorize = async () => {
    if (!integrationId || isReauthorizing) return;
    setIsReauthorizing(true);
    try {
      const res = await reconnectIntegrationApi(integrationId, {
        config: { reauthorize: true },
      });
      const authUrl =
        res?.authorizationUrl || (res as any)?.data?.authorizationUrl || (res as any)?.url;
      if (!authUrl) {
        throw new Error("No Meta Ads reauthorization URL returned by the server.");
      }
      toast.info("Redirecting to Meta for reauthorization...");
      window.location.href = authUrl;
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to initiate Meta Ads reauthorization."
      );
      setIsReauthorizing(false);
    }
  };

  const getStatusBadgeClasses = (acc: MetaAdAccount) => {
    if (acc.isActive) {
      return "bg-success/10 text-success border-success/20";
    }
    if (acc.accountStatus === 101) {
      return "bg-error/10 text-error border-error/20";
    }
    return "bg-warning/10 text-warning border-warning/20";
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="w-full max-w-xl rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-border flex items-center justify-between bg-surface-secondary/50 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id={titleId} className="text-base font-bold text-text">
                Select Meta Ad Account
              </h3>
              <p className="text-xs text-text-muted">
                Choose the organization ad account linked to Meta Ads
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Meta User & Token Info Strip */}
          <div className="p-3 rounded-xl bg-surface-secondary/70 border border-border-light flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-text-secondary">
              <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0" />
              <span>
                Connected as:{" "}
                <strong className="text-text">{metaUserName || "Meta Authorized User"}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {daysRemaining !== null && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    isExpiringSoon
                      ? "bg-warning/10 text-warning border-warning/20"
                      : "bg-surface text-text-secondary border-border"
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  {daysRemaining > 0 ? `Expires in ${daysRemaining}d` : "Token expired"}
                </span>
              )}

              <button
                type="button"
                onClick={loadAccounts}
                disabled={isLoading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-hover text-text text-[11px] font-medium transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Content States */}
          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-text-muted text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span>Discovering accessible Meta Ad Accounts...</span>
            </div>
          ) : errorMessage ? (
            <div className="p-4 rounded-xl bg-error/10 border border-error/20 space-y-3">
              <div className="flex items-start gap-2.5 text-error text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Unable to load Meta Ad Accounts</p>
                  <p className="mt-1 text-error/90">{errorMessage}</p>
                </div>
              </div>
              {requiresReauth && canUpdate && (
                <button
                  type="button"
                  onClick={handleReauthorize}
                  disabled={isReauthorizing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {isReauthorizing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5" />
                  )}
                  <span>Reauthorize Meta Ads</span>
                </button>
              )}
            </div>
          ) : adAccounts.length === 0 ? (
            <div className="p-6 rounded-xl border border-border bg-surface-secondary/40 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-warning mx-auto" />
              <p className="text-sm font-semibold text-text">No Ad Accounts Found</p>
              <p className="text-xs text-text-muted max-w-sm mx-auto">
                This Meta account does not have access to any Ad Accounts with{" "}
                <code className="text-text">ads_read</code> permission, or Business Manager access has not been assigned.
              </p>
              {canUpdate && (
                <button
                  type="button"
                  onClick={handleReauthorize}
                  disabled={isReauthorizing}
                  className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-xs font-semibold text-text transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5 text-primary" />
                  <span>Reauthorize with Different Account</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {adAccounts.map((acc) => {
                const isClosed = acc.accountStatus === 101;
                const isChecked = selectedId === acc.id;
                return (
                  <label
                    key={acc.id}
                    className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border transition-all ${
                      isClosed
                        ? "border-border bg-surface-secondary/30 opacity-60 cursor-not-allowed"
                        : isChecked
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30 cursor-pointer"
                        : "border-border bg-surface hover:bg-surface-hover cursor-pointer"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="meta_ad_account"
                        value={acc.id}
                        checked={isChecked}
                        disabled={isClosed || !canUpdate}
                        onChange={() => setSelectedId(acc.id)}
                        className="mt-1 accent-primary"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-text">{acc.name}</span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getStatusBadgeClasses(
                              acc
                            )}`}
                          >
                            {acc.accountStatusLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-text-muted flex-wrap">
                          <span className="font-mono text-text-secondary">{acc.id}</span>
                          {acc.currency && <span>• {acc.currency}</span>}
                          {acc.timezoneName && <span>• {acc.timezoneName}</span>}
                          {acc.businessName && <span>• {acc.businessName}</span>}
                        </div>
                      </div>
                    </div>

                    {isChecked && (
                      <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0 mt-1" />
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-surface-secondary/40 flex items-center justify-between gap-3 flex-shrink-0">
          {canUpdate && (
            <button
              type="button"
              onClick={handleReauthorize}
              disabled={isReauthorizing}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text transition-colors disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5 text-primary" />
              <span>{isReauthorizing ? "Redirecting..." : "Reauthorize Meta"}</span>
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border bg-surface hover:bg-surface-hover text-xs font-semibold text-text transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={
                !canUpdate ||
                isLoading ||
                isSaving ||
                !selectedId ||
                adAccounts.length === 0
              }
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-primary-foreground text-xs font-semibold shadow-sm transition-all inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? "Saving..." : "Save Selected Ad Account"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
