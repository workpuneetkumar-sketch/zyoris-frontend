"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Info,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type {
  MetaAdsConnectionStatus,
  MetaAdsPermissionTierState,
} from "@/types/integrations";

export type MetaAdsUpgradeFeedbackType =
  | "granted"
  | "cancelled"
  | "declined"
  | "expired"
  | "missing_permission"
  | "error";

interface MetaAdsPermissionPanelProps {
  connectionStatus: MetaAdsConnectionStatus;
  canUpdateIntegration: boolean;
  isAuthBlocked: boolean;
  isAuthorizingManagement: boolean;
  isVerifyingLive: boolean;
  upgradeFeedback?: MetaAdsUpgradeFeedbackType | null;
  onDismissFeedback?: () => void;
  onAuthorizeManagement: () => Promise<void>;
  onVerifyLivePermissions: () => Promise<void>;
}

function getTierBadge(
  status: MetaAdsPermissionTierState,
  kind: "read" | "write"
): { label: string; badgeClass: string; description: string } {
  if (kind === "read") {
    switch (status) {
      case "granted":
        return {
          label: "Granted",
          badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
          description: "View campaigns, delivery statuses, and insights.",
        };
      case "expired":
        return {
          label: "Expired",
          badgeClass: "bg-red-50 text-red-700 border-red-200",
          description: "Token or ads_read permission expired. Reauthorize Meta Ads.",
        };
      case "declined":
      case "missing":
        return {
          label: "Missing",
          badgeClass: "bg-red-50 text-red-700 border-red-200",
          description: "ads_read permission is missing or declined.",
        };
      default:
        return {
          label: "Reauth Required",
          badgeClass: "bg-red-50 text-red-700 border-red-200",
          description: "Reauthorize Meta Ads to restore read access.",
        };
    }
  }

  switch (status) {
    case "granted":
      return {
        label: "Granted (Server Verified)",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        description:
          "ads_management is verified on Meta. Ready for gated campaign management workflows.",
      };
    case "declined":
      return {
        label: "Declined (Read-Only Active)",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
        description:
          "You declined ads_management in Meta. Your read-only campaigns and insights remain active.",
      };
    case "expired":
      return {
        label: "Expired (Read-Only Active)",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
        description:
          "ads_management expired on Meta. Reauthorize Campaign Management to restore write permission.",
      };
    case "missing":
      return {
        label: "Not Granted (Read-Only Active)",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
        description:
          "Meta did not confirm ads_management permission in /me/permissions. Read-only mode remains active.",
      };
    case "reauth_required":
      return {
        label: "Token Reauth Required",
        badgeClass: "bg-red-50 text-red-700 border-red-200",
        description: "Reauthorize your Meta Ads token before enabling Campaign Management.",
      };
    default:
      return {
        label: "Not Enabled (Read-Only)",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
        description:
          "Connected with minimal ads_read scope only. Enable Campaign Management when needed.",
      };
  }
}

export function MetaAdsPermissionPanel({
  connectionStatus,
  canUpdateIntegration,
  isAuthBlocked,
  isAuthorizingManagement,
  isVerifyingLive,
  upgradeFeedback,
  onDismissFeedback,
  onAuthorizeManagement,
  onVerifyLivePermissions,
}: MetaAdsPermissionPanelProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const grantedScopes = connectionStatus.grantedScopes || [];
  const permissions = connectionStatus.permissions;

  const readStatus: MetaAdsPermissionTierState =
    permissions?.readStatus ||
    (isAuthBlocked
      ? "reauth_required"
      : grantedScopes.includes("ads_read")
        ? "granted"
        : "missing");

  const writeStatus: MetaAdsPermissionTierState =
    permissions?.writeStatus ||
    (isAuthBlocked
      ? "reauth_required"
      : grantedScopes.includes("ads_management")
        ? "granted"
        : "not_requested");

  const canManageCampaigns = Boolean(permissions?.canManageCampaigns);
  const readBadge = getTierBadge(readStatus, "read");
  const writeBadge = getTierBadge(writeStatus, "write");

  const ctaLabel =
    writeStatus === "declined" || writeStatus === "expired" || writeStatus === "missing"
      ? "Retry Campaign Management Authorization"
      : "Enable Campaign Management";

  const handleConfirmAuthorize = async () => {
    await onAuthorizeManagement();
  };

  return (
    <>
      <div className="rounded-2xl border border-gray-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        {/* Feedback Banner from OAuth Redirect */}
        {upgradeFeedback && (
          <div
            className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-xs ${
              upgradeFeedback === "granted"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : upgradeFeedback === "error"
                  ? "border-red-200 bg-red-50 text-red-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {upgradeFeedback === "granted" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : upgradeFeedback === "error" ? (
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold">
                  {upgradeFeedback === "granted" &&
                    (canManageCampaigns
                      ? "Campaign Management (ads_management) authorized and verified."
                      : "OAuth completed — checking backend permission status.")}
                  {upgradeFeedback === "cancelled" &&
                    "Campaign Management authorization was cancelled."}
                  {upgradeFeedback === "declined" &&
                    "Campaign Management permission (ads_management) was declined in Meta."}
                  {upgradeFeedback === "expired" &&
                    "Campaign Management permission (ads_management) is expired on Meta."}
                  {upgradeFeedback === "missing_permission" &&
                    "Meta did not confirm ads_management permission after authorization."}
                  {upgradeFeedback === "error" &&
                    "Campaign Management authorization failed."}
                </p>
                {upgradeFeedback !== "granted" && (
                  <p className="mt-0.5 opacity-90">
                    Your existing read-only Meta Ads connection (`ads_read`) remains active.
                  </p>
                )}
              </div>
            </div>
            {onDismissFeedback && (
              <button
                type="button"
                onClick={onDismissFeedback}
                className="p-1 rounded-lg hover:bg-black/5 flex-shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${
                canManageCampaigns
                  ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                  : "bg-slate-50 border-slate-200 text-slate-600"
              }`}
            >
              {canManageCampaigns ? (
                <ShieldCheck className="w-4.5 h-4.5" />
              ) : (
                <Lock className="w-4.5 h-4.5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Meta Ads Access & Permissions
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Read (`ads_read`) and Campaign Management (`ads_management`) permissions are tracked and verified independently on the server via Meta `/me/permissions`.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onVerifyLivePermissions}
              disabled={isVerifyingLive || isAuthBlocked}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 disabled:opacity-50 transition-colors"
            >
              {isVerifyingLive ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Verify Permissions</span>
            </button>

            {!canManageCampaigns && !isAuthBlocked && canUpdateIntegration && (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={isAuthorizingManagement}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:opacity-95 text-white text-xs font-semibold shadow-sm disabled:opacity-50 transition-opacity"
              >
                {isAuthorizingManagement ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>{ctaLabel}</span>
              </button>
            )}
          </div>
        </div>

        {/* Separate Read vs Write Permission Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Read Permission Card */}
          <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-900">
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                <span>Read Access (`ads_read`)</span>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${readBadge.badgeClass}`}
              >
                {readBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-gray-600">{readBadge.description}</p>
          </div>

          {/* Write / Management Permission Card */}
          <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-900">
                <KeyRound className="w-3.5 h-3.5 text-purple-600" />
                <span>Campaign Management (`ads_management`)</span>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${writeBadge.badgeClass}`}
              >
                {writeBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-gray-600">{writeBadge.description}</p>
          </div>
        </div>

        {/* RBAC / Read-Only Guard Notice */}
        {!canManageCampaigns && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-slate-700">
            <Info className="w-3.5 h-3.5 text-slate-500 flex-shrink-0 mt-0.5" />
            <div>
              {canUpdateIntegration ? (
                <span>
                  Read-only dashboard features stay fully available. Campaign write operations remain locked until Meta confirms `ads_management` server-side.
                </span>
              ) : (
                <span>
                  Read-only access is active. You need integration update permission (`integrations.update`) to authorize Campaign Management (`ads_management`).
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Explicit Permission Upgrade Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="meta-ads-upgrade-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h3
                  id="meta-ads-upgrade-modal-title"
                  className="text-sm font-bold text-gray-900"
                >
                  Authorize Meta Ads Campaign Management
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !isAuthorizingManagement && setConfirmOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-gray-600">
              <p className="text-gray-800 leading-relaxed">
                Meta will ask you to authorize additional{" "}
                <span className="font-mono font-semibold text-gray-900">
                  ads_management
                </span>{" "}
                permissions for your connected Meta account{" "}
                <strong className="text-gray-900">
                  {connectionStatus.metaUserName ||
                    connectionStatus.metaUserId ||
                    "Meta User"}
                </strong>
                .
              </p>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-gray-800 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span>What Zyoris requests (`auth_type=rerequest`):</span>
                </div>
                <ul className="space-y-1.5 pl-6 list-disc text-[11px] text-gray-600">
                  <li>
                    <span className="font-mono font-semibold text-gray-800">
                      ads_read
                    </span>{" "}
                    — Keep reading campaigns and performance insights.
                  </li>
                  <li>
                    <span className="font-mono font-semibold text-gray-800">
                      ads_management
                    </span>{" "}
                    — Authorize campaign management write access (verified server-side via Meta `/me/permissions`).
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 flex items-start gap-2 text-[11px] text-blue-900">
                <XCircle className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <span>
                  If you cancel or decline `ads_management` in Meta, your existing read-only Meta Ads connection (`ads_read`) will continue working without interruption.
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={isAuthorizingManagement}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 text-xs font-semibold text-gray-700 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAuthorize}
                disabled={isAuthorizingManagement}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:opacity-95 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {isAuthorizingManagement ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>
                  {isAuthorizingManagement
                    ? "Redirecting to Meta..."
                    : "Continue to Meta Authorization"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

