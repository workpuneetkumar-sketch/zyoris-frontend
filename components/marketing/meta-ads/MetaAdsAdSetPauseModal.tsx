"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  PauseCircle,
  ShieldAlert,
  X,
} from "lucide-react";
import { pauseMetaAdsAdSetApi } from "@/lib/api/metaAdsApi";
import {
  createMetaAdsIdempotencyKey,
  normalizeMetaAdsError,
} from "@/lib/utils/metaAdsFormatters";
import type {
  MetaAdSet,
  MetaAdSetMutationResponse,
  NormalizedMetaAdsError,
} from "@/types/metaAds";

interface MetaAdsAdSetPauseModalProps {
  isOpen: boolean;
  integrationId: string;
  adSet: MetaAdSet | null;
  canManageMetaAds: boolean;
  canAuthorizeManagement: boolean;
  onUpgradePermissions?: () => void;
  onClose: () => void;
  onPauseSuccess?: (result: MetaAdSetMutationResponse) => void;
}

export function MetaAdsAdSetPauseModal({
  isOpen,
  integrationId,
  adSet,
  canManageMetaAds,
  canAuthorizeManagement,
  onUpgradePermissions,
  onClose,
  onPauseSuccess,
}: MetaAdsAdSetPauseModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<NormalizedMetaAdsError | null>(null);
  const [result, setResult] = useState<MetaAdSetMutationResponse | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    if (!isOpen || !adSet) return;
    setConfirmed(false);
    setValidationError(null);
    setApiError(null);
    setResult(null);
    setIdempotencyKey(createMetaAdsIdempotencyKey("meta_pause_adset"));
  }, [isOpen, adSet]);

  if (!isOpen || !adSet) return null;

  const handleConfirmPause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setValidationError(null);
    setApiError(null);

    if (!canManageMetaAds) {
      setValidationError(
        "Campaign management permission (ads_management) is required to pause Meta Ad Sets."
      );
      return;
    }

    if (!confirmed) {
      setValidationError(
        "Please confirm pausing this Ad Set before submitting."
      );
      return;
    }

    const key = idempotencyKey || createMetaAdsIdempotencyKey("meta_pause_adset");
    setSubmitting(true);
    try {
      const response = await pauseMetaAdsAdSetApi(
        integrationId,
        adSet.id,
        { confirmAction: true, idempotencyKey: key },
        key
      );
      setResult(response);
      onPauseSuccess?.(response);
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
      aria-label="Pause Meta Ad Set"
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <PauseCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <h3 className="text-base font-semibold text-gray-900">
                Pause Meta Ad Set
              </h3>
            </div>
            <p className="text-xs text-gray-500 mt-1 truncate">
              {adSet.name} ({adSet.id})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pause dialog"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-green-900 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                  Ad Set Paused Successfully
                  {result.idempotentReplay ? " (Idempotent Replay)" : ""}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Configured Status</div>
                    <div className="font-semibold text-gray-900">{result.adSet.status}</div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Effective Delivery Status</div>
                    <div className="font-semibold text-gray-900">
                      {result.adSet.effectiveStatus}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Info className="w-4 h-4 text-blue-600 shrink-0" />
                  Meta Status Notice
                </div>
                <p>{result.deliveryStatus.summary}</p>
              </div>
            </div>
          ) : (
            <form id="meta-ads-pause-adset-form" onSubmit={handleConfirmPause} className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Pausing this Ad Set sets its Meta configured status to{" "}
                  <span className="font-mono font-semibold">PAUSED</span> and stops delivery for
                  all ads inside it. Ad Sets cannot be unpaused or activated from Zyoris.
                </span>
              </div>

              {!canManageMetaAds && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Management permission (ads_management) is required to pause Ad Sets on Meta.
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

              {validationError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              {apiError && (
                <div
                  className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                    apiError.verificationUncertain
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-red-200 bg-red-50 text-red-800"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        apiError.verificationUncertain ? "text-amber-700" : "text-red-600"
                      }`}
                    />
                    <div>
                      <p className="font-semibold">
                        {apiError.verificationUncertain
                          ? "Pause Request May Have Succeeded — Verification Uncertain"
                          : apiError.message}
                      </p>
                      {apiError.verificationUncertain ? (
                        <p className="mt-1">
                          {apiError.message} Please refresh and inspect Ad Set{" "}
                          <span className="font-mono font-semibold">
                            {apiError.uncertainAdSetId || adSet.id}
                          </span>{" "}
                          before attempting another mutation. Do not automatically retry.
                        </p>
                      ) : (
                        apiError.code && (
                          <p className="text-[11px] font-mono mt-0.5">Code: {apiError.code}</p>
                        )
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

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                />
                <span>
                  I explicitly confirm pausing Ad Set &ldquo;{adSet.name}&rdquo; on Meta Ads
                  (confirmAction).
                </span>
              </label>
            </form>
          )}
        </div>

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
                form="meta-ads-pause-adset-form"
                disabled={
                  submitting ||
                  !confirmed ||
                  !canManageMetaAds ||
                  Boolean(apiError?.verificationUncertain)
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Pausing on Meta...
                  </>
                ) : (
                  "Confirm & Pause Ad Set"
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

