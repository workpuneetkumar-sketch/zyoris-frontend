"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Info,
  Loader2,
  PauseCircle,
  PlayCircle,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  pauseMetaAdsCampaignApi,
  publishMetaAdsCampaignApi,
  updateMetaAdsCampaignBudgetApi,
} from "@/lib/api/metaAdsApi";
import {
  createMetaAdsIdempotencyKey,
  formatMetaCurrency,
  normalizeMetaAdsError,
  validateBudgetPrecision,
} from "@/lib/utils/metaAdsFormatters";
import type {
  MetaAdAccountReadiness,
  MetaCampaign,
  MetaCampaignMutationResponse,
  NormalizedMetaAdsError,
} from "@/types/metaAds";

export type MetaCampaignMutationAction = "publish" | "pause" | "budget";

interface MetaAdsCampaignMutationModalProps {
  isOpen: boolean;
  action: MetaCampaignMutationAction | null;
  integrationId: string;
  campaign: MetaCampaign | null;
  selectedAccount: MetaAdAccountReadiness | null;
  canManageMetaAds: boolean;
  canAuthorizeManagement: boolean;
  onUpgradePermissions?: () => void;
  onClose: () => void;
  onMutationSuccess?: (result: MetaCampaignMutationResponse) => void;
}

export function MetaAdsCampaignMutationModal({
  isOpen,
  action,
  integrationId,
  campaign,
  selectedAccount,
  canManageMetaAds,
  canAuthorizeManagement,
  onUpgradePermissions,
  onClose,
  onMutationSuccess,
}: MetaAdsCampaignMutationModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [budgetType, setBudgetType] = useState<"daily" | "lifetime">("daily");
  const [budgetAmountText, setBudgetAmountText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<NormalizedMetaAdsError | null>(null);
  const [result, setResult] = useState<MetaCampaignMutationResponse | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const accountCurrency = campaign?.currency || selectedAccount?.currency || "USD";

  useEffect(() => {
    if (!isOpen || !action || !campaign) return;
    setConfirmed(false);
    setValidationError(null);
    setApiError(null);
    setResult(null);
    setIdempotencyKey(createMetaAdsIdempotencyKey(`meta_${action}`));

    if (action === "budget") {
      if (campaign.lifetimeBudget !== null && campaign.dailyBudget === null) {
        setBudgetType("lifetime");
        setBudgetAmountText(String(campaign.lifetimeBudget));
      } else {
        setBudgetType("daily");
        setBudgetAmountText(
          campaign.dailyBudget !== null && campaign.dailyBudget !== undefined
            ? String(campaign.dailyBudget)
            : ""
        );
      }
    }
  }, [isOpen, action, campaign]);

  if (!isOpen || !action || !campaign) return null;

  const isPublish = action === "publish";
  const isPause = action === "pause";
  const isBudget = action === "budget";

  const billingIssue = selectedAccount?.billingStatus === "billing_issue";
  const billingUnknown = selectedAccount?.billingStatus === "unknown";
  const accountRestricted = Boolean(
    selectedAccount &&
      selectedAccount.accountStatus !== null &&
      selectedAccount.accountStatus !== 1
  );
  const publishBlockedByAccount = isPublish && (billingIssue || accountRestricted);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setValidationError(null);
    setApiError(null);

    if (!canManageMetaAds) {
      setValidationError(
        "Campaign management permission (ads_management) is required for Meta campaign mutations."
      );
      return;
    }

    if (publishBlockedByAccount) {
      setValidationError(
        billingIssue
          ? "Ad account has a billing issue. Resolve billing in Meta Business Manager before activating this campaign."
          : "Ad account is restricted or inactive. Campaign activation is blocked."
      );
      return;
    }

    if (!confirmed) {
      setValidationError(
        isPublish
          ? "Please confirm explicit campaign activation (confirmPublish) before submitting."
          : "Please check the confirmation box before submitting this Meta campaign update."
      );
      return;
    }

    let parsedBudget = 0;
    if (isBudget) {
      parsedBudget = Number(budgetAmountText);
      if (!budgetAmountText.trim() || !Number.isFinite(parsedBudget)) {
        setValidationError("Enter a valid positive budget amount.");
        return;
      }
      const err = validateBudgetPrecision(parsedBudget, accountCurrency);
      if (err) {
        setValidationError(err);
        return;
      }
    }

    const key = idempotencyKey || createMetaAdsIdempotencyKey(`meta_${action}`);
    setSubmitting(true);
    try {
      let response: MetaCampaignMutationResponse;
      if (isPublish) {
        response = await publishMetaAdsCampaignApi(
          integrationId,
          campaign.id,
          { confirmPublish: true, idempotencyKey: key },
          key
        );
      } else if (isPause) {
        response = await pauseMetaAdsCampaignApi(
          integrationId,
          campaign.id,
          { confirmAction: true, idempotencyKey: key },
          key
        );
      } else {
        response = await updateMetaAdsCampaignBudgetApi(
          integrationId,
          campaign.id,
          {
            confirmAction: true,
            ...(budgetType === "daily"
              ? { dailyBudget: parsedBudget }
              : { lifetimeBudget: parsedBudget }),
            ...(accountCurrency ? { currency: accountCurrency } : {}),
            idempotencyKey: key,
          },
          key
        );
      }
      setResult(response);
      onMutationSuccess?.(response);
    } catch (err) {
      setApiError(normalizeMetaAdsError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={
        isPublish
          ? "Activate Meta Campaign"
          : isPause
            ? "Pause Meta Campaign"
            : "Update Meta Campaign Budget"
      }
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isPublish && <PlayCircle className="w-5 h-5 text-green-600 shrink-0" />}
              {isPause && <PauseCircle className="w-5 h-5 text-amber-600 shrink-0" />}
              {isBudget && <DollarSign className="w-5 h-5 text-purple-600 shrink-0" />}
              <h3 className="text-base font-semibold text-gray-900">
                {isPublish
                  ? "Activate Meta Campaign"
                  : isPause
                    ? "Pause Meta Campaign"
                    : "Update Campaign Budget"}
              </h3>
            </div>
            <p className="text-xs text-gray-500 mt-1 truncate">
              {campaign.name} ({campaign.id})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mutation dialog"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-green-900 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                  Campaign Updated Successfully
                  {result.idempotentReplay ? " (Idempotent Replay)" : ""}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Configured Status</div>
                    <div className="font-semibold text-gray-900">{result.campaign.status}</div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Effective Delivery Status</div>
                    <div className="font-semibold text-gray-900">
                      {result.campaign.effectiveStatus}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-1.5 text-xs">
                <div className="flex items-center gap-2 text-blue-900 font-semibold">
                  <Info className="w-4 h-4 text-blue-600 shrink-0" />
                  Actual Meta Status &amp; Hierarchy Notice
                </div>
                <p className="text-blue-900">{result.deliveryStatus.summary}</p>
                <p className="text-blue-800">{result.deliveryStatus.adHierarchyNotice}</p>
              </div>

              {result.billingWarning && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                  <CreditCard className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{result.billingWarning}</span>
                </div>
              )}
            </div>
          ) : (
            <form id="meta-ads-mutation-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Management permission notice */}
              {!canManageMetaAds && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Management permission (ads_management) is required before applying campaign
                      changes on Meta.
                    </span>
                  </div>
                  {canAuthorizeManagement && onUpgradePermissions && (
                    <button
                      type="button"
                      onClick={onUpgradePermissions}
                      className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 shrink-0"
                    >
                      Enable Management
                    </button>
                  )}
                </div>
              )}

              {/* Billing / Account Readiness Warnings on Publish */}
              {isPublish && billingIssue && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                  <CreditCard className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Billing issue detected on this Ad Account</p>
                    <p className="mt-0.5">
                      Resolve the payment or funding issue in Meta Business Manager before activating
                      this campaign.
                    </p>
                  </div>
                </div>
              )}

              {isPublish && accountRestricted && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Ad Account is Restricted or Inactive</p>
                    <p className="mt-0.5">
                      Meta status: {selectedAccount?.accountStatusLabel || "Restricted"}. Campaign
                      activation is blocked.
                    </p>
                  </div>
                </div>
              )}

              {isPublish && !publishBlockedByAccount && billingUnknown && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Billing verification could not be confirmed automatically via Meta permissions.
                    Ensure a valid payment method is active in Meta Business Manager; activating a
                    campaign alone will not deliver ads without Ad Sets and Ads.
                  </span>
                </div>
              )}

              {isPublish && !publishBlockedByAccount && !billingUnknown && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Activating sets the Meta campaign status to <span className="font-mono font-semibold">ACTIVE</span>.
                    Delivery still requires active Ad Sets, Ad Creatives, Ads, policy approval, and
                    active billing.
                  </span>
                </div>
              )}

              {isBudget && (
                <div className="space-y-3">
                  <div>
                    <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Budget Type ({accountCurrency})
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBudgetType("daily")}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                          budgetType === "daily"
                            ? "bg-purple-50 border-purple-500 text-purple-900"
                            : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        Daily Budget
                      </button>
                      <button
                        type="button"
                        onClick={() => setBudgetType("lifetime")}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                          budgetType === "lifetime"
                            ? "bg-purple-50 border-purple-500 text-purple-900"
                            : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        Lifetime Budget
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="meta-mutation-budget-amount"
                      className="block text-xs font-semibold text-gray-700 mb-1"
                    >
                      New {budgetType === "daily" ? "Daily" : "Lifetime"} Budget ({accountCurrency})
                    </label>
                    <input
                      id="meta-mutation-budget-amount"
                      type="number"
                      min="0.01"
                      step="any"
                      value={budgetAmountText}
                      onChange={(e) => setBudgetAmountText(e.target.value)}
                      placeholder="e.g., 75.00"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      required
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      Current configured budget:{" "}
                      {campaign.dailyBudget !== null
                        ? `${formatMetaCurrency(campaign.dailyBudget, accountCurrency)} / day`
                        : campaign.lifetimeBudget !== null
                          ? `${formatMetaCurrency(campaign.lifetimeBudget, accountCurrency)} lifetime`
                          : "Ad-Set Level"}
                    </p>
                  </div>
                </div>
              )}

              {validationError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              {apiError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">{apiError.message}</p>
                      {apiError.code && (
                        <p className="text-[11px] font-mono text-red-700 mt-0.5">
                          Code: {apiError.code}
                          {apiError.statusCode ? ` (HTTP ${apiError.statusCode})` : ""}
                        </p>
                      )}
                    </div>
                  </div>
                  {apiError.upgradeRequired && canAuthorizeManagement && onUpgradePermissions && (
                    <button
                      type="button"
                      onClick={onUpgradePermissions}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-red-700 text-white font-medium hover:bg-red-800"
                    >
                      Enable Management Access (ads_management)
                    </button>
                  )}
                </div>
              )}

              {/* Explicit Confirmation Checkbox */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                />
                <span>
                  {isPublish
                    ? `I explicitly confirm activating campaign "${campaign.name}" on Meta Ads (sets configured status to ACTIVE).`
                    : isPause
                      ? `I explicitly confirm pausing campaign "${campaign.name}" on Meta Ads (sets configured status to PAUSED).`
                      : `I explicitly confirm updating the ${budgetType} budget for "${campaign.name}" on Meta Ads.`}
                </span>
              </label>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
          {result ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-900 text-white hover:bg-gray-800"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="meta-ads-mutation-form"
                disabled={submitting || !confirmed || !canManageMetaAds || publishBlockedByAccount}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50 disabled:cursor-not-allowed ${
                  isPublish
                    ? "bg-green-600 hover:bg-green-700"
                    : isPause
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-purple-600 hover:bg-purple-700"
                }`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Applying on Meta...
                  </>
                ) : isPublish ? (
                  "Confirm & Activate Campaign"
                ) : isPause ? (
                  "Confirm & Pause Campaign"
                ) : (
                  "Confirm & Update Budget"
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

