"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  ExternalLink,
  Info,
  KeyRound,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type { MetaAdAccountReadiness } from "@/types/metaAds";
import type { MetaAdsConnectionStatus } from "@/types/integrations";

const META_BILLING_HELP_URL =
  "https://adsmanager.facebook.com/adsmanager/manage/billing";

interface ConnectionStateBannerProps {
  type: "disconnected" | "no_account" | "expired" | "missing_permission";
  message?: string;
  canUpdateIntegration: boolean;
  isReauthorizing?: boolean;
  onSelectAdAccount?: () => void;
  onReauthorize?: () => void;
}

export function MetaAdsConnectionBanner({
  type,
  message,
  canUpdateIntegration,
  isReauthorizing = false,
  onSelectAdAccount,
  onReauthorize,
}: ConnectionStateBannerProps) {
  if (type === "disconnected") {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto">
          <Building2 className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-gray-900">
          Meta Ads Is Not Connected
        </h3>
        <p className="text-sm text-gray-500 max-w-md mx-auto">
          {message ||
            "Connect your Meta Ads account via OAuth 2.0 in the Integration Marketplace to inspect real campaigns and performance insights."}
        </p>
        <div className="pt-2">
          <Link
            href="/integrations"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity"
          >
            <span>Open Integration Marketplace</span>
            <ExternalLink className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  if (type === "no_account") {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900">
              No Meta Ad Account Selected
            </h3>
            <p className="text-xs text-amber-800 mt-1">
              {message ||
                "Your Meta user is connected, but no Ad Account has been selected for this organization yet."}
            </p>
          </div>
        </div>
        {canUpdateIntegration && onSelectAdAccount && (
          <button
            type="button"
            onClick={onSelectAdAccount}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors flex-shrink-0"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Select Ad Account</span>
          </button>
        )}
      </div>
    );
  }

  if (type === "expired") {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-red-900">
              Meta Ads Reauthorization Required
            </h3>
            <p className="text-xs text-red-800 mt-1">
              {message ||
                "Your Meta Ads access token has expired or been revoked. Reauthorize Meta Ads to resume reading campaigns and insights."}
            </p>
          </div>
        </div>
        {canUpdateIntegration && onReauthorize && (
          <button
            type="button"
            onClick={onReauthorize}
            disabled={isReauthorizing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 flex-shrink-0"
          >
            {isReauthorizing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            <span>{isReauthorizing ? "Redirecting..." : "Reauthorize Meta Ads"}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-red-200 bg-red-50/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-red-900">
            Missing Required Meta Permission (`ads_read`)
          </h3>
          <p className="text-xs text-red-800 mt-1">
            {message ||
              "Meta Ads campaigns and insights require the ads_read permission. Reauthorize and approve Ads Read access."}
          </p>
        </div>
      </div>
      {canUpdateIntegration && onReauthorize && (
        <button
          type="button"
          onClick={onReauthorize}
          disabled={isReauthorizing}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 flex-shrink-0"
        >
          {isReauthorizing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <KeyRound className="w-3.5 h-3.5" />
          )}
          <span>Reauthorize with ads_read</span>
        </button>
      )}
    </div>
  );
}

interface ReadinessBannersProps {
  connectionStatus: MetaAdsConnectionStatus | null;
  adAccount: MetaAdAccountReadiness | null;
}

export function MetaAdsReadinessBanners({
  connectionStatus,
  adAccount,
}: ReadinessBannersProps) {
  const isExpiringSoon = Boolean(connectionStatus?.isExpiringSoon);
  const daysRemaining = connectionStatus?.daysRemaining;

  const isAccountRestricted =
    adAccount &&
    adAccount.accountStatus !== null &&
    adAccount.accountStatus !== 1;
  const hasDisableReason =
    adAccount &&
    adAccount.disableReasonCode !== null &&
    adAccount.disableReasonCode !== 0;

  return (
    <div className="space-y-3">
      {isExpiringSoon && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>
            Meta user access token expires in{" "}
            <strong>{daysRemaining ?? "a few"} day(s)</strong>. Reauthorize in{" "}
            <Link href="/integrations" className="underline font-semibold">
              Integrations
            </Link>{" "}
            before expiry to avoid interruption.
          </span>
        </div>
      )}

      {(isAccountRestricted || hasDisableReason) && adAccount && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                Ad Account Status: {adAccount.accountStatusLabel}
              </span>
              {adAccount.disableReasonLabel &&
                adAccount.disableReasonCode !== 0 && (
                  <span className="ml-2 font-mono text-[11px] px-1.5 py-0.5 rounded bg-red-100 border border-red-200">
                    {adAccount.disableReasonLabel}
                  </span>
                )}
              <p className="text-red-800 mt-0.5">
                This ad account may be restricted or paused by Meta. Review account standing in Meta Ads Manager.
              </p>
            </div>
          </div>
          <a
            href={META_BILLING_HELP_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-red-800 hover:underline flex-shrink-0"
          >
            <span>Open Meta Billing</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {adAccount && adAccount.billingStatus === "billing_issue" && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-orange-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Billing Action Required:</span>{" "}
              <span>{adAccount.billingStatusReason}</span>
            </div>
          </div>
          <a
            href={META_BILLING_HELP_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-orange-900 hover:underline flex-shrink-0"
          >
            <span>Configure Billing in Meta</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {adAccount && adAccount.billingStatus === "unknown" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
            <span>
              <strong>Billing Readiness Unknown:</strong> {adAccount.billingStatusReason}
            </span>
          </div>
          <a
            href={META_BILLING_HELP_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:underline flex-shrink-0"
          >
            <span>Meta Ads Billing</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}

