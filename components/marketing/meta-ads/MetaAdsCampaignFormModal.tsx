"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileEdit,
  Info,
  Loader2,
  PauseCircle,
  Plus,
  Rocket,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  createMetaAdsCampaignApi,
  createMetaAdsDraftApi,
  updateMetaAdsDraftApi,
} from "@/lib/api/metaAdsApi";
import {
  META_BUDGET_MODE_OPTIONS,
  META_ODAX_OBJECTIVE_OPTIONS,
  META_SPECIAL_AD_CATEGORY_OPTIONS,
  createMetaAdsIdempotencyKey,
  formatMetaCurrency,
  normalizeMetaAdsError,
  validateMetaCampaignForm,
  type MetaCampaignFormInputState,
} from "@/lib/utils/metaAdsFormatters";
import type {
  CreateMetaAdsCampaignPayload,
  CreateMetaAdsCampaignResponse,
  CreateMetaAdsDraftPayload,
  MetaAdAccountReadiness,
  MetaAdsDraft,
  MetaBudgetMode,
  MetaBuyingType,
  MetaOdaxObjective,
  MetaSpecialAdCategory,
  NormalizedMetaAdsError,
  UpdateMetaAdsDraftPayload,
} from "@/types/metaAds";

export type MetaAdsCampaignFormMode = "create_draft" | "edit_draft" | "create_campaign";

interface MetaAdsCampaignFormModalProps {
  isOpen: boolean;
  mode: MetaAdsCampaignFormMode;
  integrationId: string;
  selectedAccount: MetaAdAccountReadiness | null;
  draft: MetaAdsDraft | null;
  canManageMetaAds: boolean;
  canAuthorizeManagement: boolean;
  onUpgradePermissions?: () => void;
  onClose: () => void;
  onDraftSaved?: (draft: MetaAdsDraft) => void;
  onCampaignCreated?: (result: CreateMetaAdsCampaignResponse) => void;
}

function isoToDatetimeLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function datetimeLocalToIso(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

function buildInitialForm(
  draft: MetaAdsDraft | null
): MetaCampaignFormInputState {
  if (!draft) {
    return {
      name: "",
      objective: "OUTCOME_TRAFFIC",
      buyingType: "AUCTION",
      specialAdCategories: ["NONE"],
      budgetMode: "CAMPAIGN_DAILY",
      dailyBudgetText: "",
      lifetimeBudgetText: "",
      isAdsetBudgetSharingEnabled: false,
      startTime: "",
      stopTime: "",
      notes: "",
    };
  }

  return {
    name: draft.name,
    objective: draft.objective,
    buyingType: draft.buyingType || "AUCTION",
    specialAdCategories:
      draft.specialAdCategories?.length > 0 ? draft.specialAdCategories : ["NONE"],
    budgetMode: draft.budgetMode || "ADSET_LEVEL",
    dailyBudgetText:
      draft.dailyBudget !== null && draft.dailyBudget !== undefined
        ? String(draft.dailyBudget)
        : "",
    lifetimeBudgetText:
      draft.lifetimeBudget !== null && draft.lifetimeBudget !== undefined
        ? String(draft.lifetimeBudget)
        : "",
    isAdsetBudgetSharingEnabled: Boolean(draft.isAdsetBudgetSharingEnabled),
    startTime: isoToDatetimeLocalInput(draft.startTime),
    stopTime: isoToDatetimeLocalInput(draft.stopTime),
    notes: draft.notes || "",
  };
}

export function MetaAdsCampaignFormModal({
  isOpen,
  mode,
  integrationId,
  selectedAccount,
  draft,
  canManageMetaAds,
  canAuthorizeManagement,
  onUpgradePermissions,
  onClose,
  onDraftSaved,
  onCampaignCreated,
}: MetaAdsCampaignFormModalProps) {
  const [form, setForm] = useState<MetaCampaignFormInputState>(() =>
    buildInitialForm(draft)
  );
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<NormalizedMetaAdsError | null>(null);
  const [createdResult, setCreatedResult] =
    useState<CreateMetaAdsCampaignResponse | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  const accountCurrency = selectedAccount?.currency || draft?.currency || "USD";

  useEffect(() => {
    if (!isOpen) return;
    setForm(buildInitialForm(draft));
    setValidationError(null);
    setApiError(null);
    setCreatedResult(null);
    setIdempotencyKey(createMetaAdsIdempotencyKey("meta_create"));
  }, [isOpen, mode, draft]);

  if (!isOpen) return null;

  const isCreateCampaign = mode === "create_campaign";
  const isEditDraft = mode === "edit_draft";

  const handleToggleSpecialCategory = (cat: MetaSpecialAdCategory) => {
    setForm((prev) => {
      if (cat === "NONE") {
        return { ...prev, specialAdCategories: ["NONE"] };
      }
      const withoutNone = prev.specialAdCategories.filter((c) => c !== "NONE");
      const exists = withoutNone.includes(cat);
      const next = exists
        ? withoutNone.filter((c) => c !== cat)
        : [...withoutNone, cat];
      return {
        ...prev,
        specialAdCategories: next.length > 0 ? next : ["NONE"],
      };
    });
  };

  const handleBudgetModeChange = (nextMode: MetaBudgetMode) => {
    setForm((prev) => ({
      ...prev,
      budgetMode: nextMode,
      isAdsetBudgetSharingEnabled:
        nextMode === "ADSET_LEVEL" ? prev.isAdsetBudgetSharingEnabled : false,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setValidationError(null);
    setApiError(null);

    if (isCreateCampaign && !selectedAccount) {
      setValidationError("Select a Meta ad account before creating a campaign.");
      return;
    }

    if (isCreateCampaign && !canManageMetaAds) {
      setValidationError(
        "Campaign management permission (ads_management) is required to create Meta campaigns."
      );
      return;
    }

    const clientErr = validateMetaCampaignForm(form, accountCurrency);
    if (clientErr) {
      setValidationError(clientErr);
      return;
    }

    setSubmitting(true);
    try {
      const parsedDaily =
        form.budgetMode === "CAMPAIGN_DAILY" ? Number(form.dailyBudgetText) : undefined;
      const parsedLifetime =
        form.budgetMode === "CAMPAIGN_LIFETIME"
          ? Number(form.lifetimeBudgetText)
          : undefined;
      const startIso = datetimeLocalToIso(form.startTime);
      const stopIso = datetimeLocalToIso(form.stopTime);

      if (mode === "create_draft") {
        const payload: CreateMetaAdsDraftPayload = {
          name: form.name.trim(),
          objective: form.objective,
          buyingType: form.buyingType,
          specialAdCategories: form.specialAdCategories,
          budgetMode: form.budgetMode,
          ...(parsedDaily !== undefined ? { dailyBudget: parsedDaily } : {}),
          ...(parsedLifetime !== undefined ? { lifetimeBudget: parsedLifetime } : {}),
          ...(form.budgetMode === "ADSET_LEVEL"
            ? { isAdsetBudgetSharingEnabled: form.isAdsetBudgetSharingEnabled }
            : { isAdsetBudgetSharingEnabled: false }),
          ...(accountCurrency ? { currency: accountCurrency } : {}),
          ...(selectedAccount?.id ? { adAccountId: selectedAccount.id } : {}),
          ...(startIso ? { startTime: startIso } : {}),
          ...(stopIso ? { stopTime: stopIso } : {}),
          ...(form.notes?.trim() ? { notes: form.notes.trim() } : {}),
        };
        const res = await createMetaAdsDraftApi(integrationId, payload);
        onDraftSaved?.(res.draft);
        onClose();
        return;
      }

      if (isEditDraft && draft) {
        const payload: UpdateMetaAdsDraftPayload = {
          name: form.name.trim(),
          objective: form.objective,
          buyingType: form.buyingType,
          specialAdCategories: form.specialAdCategories,
          budgetMode: form.budgetMode,
          dailyBudget:
            form.budgetMode === "CAMPAIGN_DAILY" ? parsedDaily ?? null : null,
          lifetimeBudget:
            form.budgetMode === "CAMPAIGN_LIFETIME" ? parsedLifetime ?? null : null,
          isAdsetBudgetSharingEnabled:
            form.budgetMode === "ADSET_LEVEL"
              ? form.isAdsetBudgetSharingEnabled
              : false,
          ...(accountCurrency ? { currency: accountCurrency } : {}),
          ...(selectedAccount?.id ? { adAccountId: selectedAccount.id } : {}),
          startTime: startIso ?? null,
          stopTime: stopIso ?? null,
          notes: form.notes?.trim() ? form.notes.trim() : null,
        };
        const res = await updateMetaAdsDraftApi(integrationId, draft.id, payload);
        onDraftSaved?.(res.draft);
        onClose();
        return;
      }

      if (isCreateCampaign) {
        const key = idempotencyKey || createMetaAdsIdempotencyKey("meta_create");
        const payload: CreateMetaAdsCampaignPayload = {
          name: form.name.trim(),
          objective: form.objective,
          buyingType: form.buyingType,
          specialAdCategories: form.specialAdCategories,
          budgetMode: form.budgetMode,
          ...(parsedDaily !== undefined ? { dailyBudget: parsedDaily } : {}),
          ...(parsedLifetime !== undefined ? { lifetimeBudget: parsedLifetime } : {}),
          ...(form.budgetMode === "ADSET_LEVEL"
            ? { isAdsetBudgetSharingEnabled: form.isAdsetBudgetSharingEnabled }
            : {}),
          ...(accountCurrency ? { currency: accountCurrency } : {}),
          status: "PAUSED",
          ...(draft?.id ? { draftId: draft.id } : {}),
          idempotencyKey: key,
          ...(startIso ? { startTime: startIso } : {}),
          ...(stopIso ? { stopTime: stopIso } : {}),
        };

        const result = await createMetaAdsCampaignApi(integrationId, payload, key);
        setCreatedResult(result);
        onCampaignCreated?.(result);
      }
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
        isCreateCampaign
          ? "Create PAUSED Meta Campaign"
          : isEditDraft
            ? "Edit Meta Ads Campaign Draft"
            : "Create Meta Ads Campaign Draft"
      }
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isCreateCampaign ? (
                <Rocket className="w-5 h-5 text-purple-600 shrink-0" />
              ) : (
                <FileEdit className="w-5 h-5 text-blue-600 shrink-0" />
              )}
              <h3 className="text-lg font-semibold text-gray-900">
                {isCreateCampaign
                  ? "Create Meta Campaign (PAUSED)"
                  : isEditDraft
                    ? "Edit Local Campaign Draft"
                    : "New Local Campaign Draft"}
              </h3>
              {isCreateCampaign && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                  <PauseCircle className="w-3.5 h-3.5" />
                  Initial Status: PAUSED
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {isCreateCampaign
                ? `Target Ad Account: ${selectedAccount?.name || selectedAccount?.id || "Not selected"} (${accountCurrency})`
                : "Local drafts are stored inside Zyoris and never call Meta APIs until you explicitly create a campaign."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {createdResult ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-green-900 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                  Meta Campaign Created in PAUSED State
                  {createdResult.idempotentReplay ? " (Idempotent Replay)" : ""}
                </div>
                <p className="text-xs text-green-800">
                  Campaign ID:{" "}
                  <span className="font-mono font-semibold">{createdResult.campaign.id}</span>{" "}
                  — {createdResult.campaign.name || form.name}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Configured Status</div>
                    <div className="font-semibold text-gray-900">
                      {createdResult.campaign.status}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Effective Status</div>
                    <div className="font-semibold text-gray-900">
                      {createdResult.campaign.effectiveStatus}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Budget</div>
                    <div className="font-semibold text-gray-900">
                      {createdResult.campaign.dailyBudget !== null
                        ? `${formatMetaCurrency(
                            createdResult.campaign.dailyBudget,
                            createdResult.campaign.currency || accountCurrency
                          )} / day`
                        : createdResult.campaign.lifetimeBudget !== null
                          ? `${formatMetaCurrency(
                              createdResult.campaign.lifetimeBudget,
                              createdResult.campaign.currency || accountCurrency
                            )} lifetime`
                          : "Ad-Set Level"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs">
                  <Info className="w-4 h-4 text-amber-700 shrink-0" />
                  Delivery Readiness Notice (No Ads Running Yet)
                </div>
                <p className="text-xs text-amber-800">
                  {createdResult.deliveryReadiness.explanation}
                </p>
                <p className="text-xs text-amber-800">
                  Missing hierarchy objects:{" "}
                  <span className="font-mono font-medium">
                    {createdResult.deliveryReadiness.missingHierarchyObjects.join(", ")}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <form id="meta-ads-campaign-form" onSubmit={handleSubmit} className="space-y-4">
              {isCreateCampaign && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Creating a Meta campaign does not create or deliver advertisements.
                    </p>
                    <p className="text-blue-800 mt-0.5">
                      New campaigns are always created with status{" "}
                      <span className="font-mono font-semibold">PAUSED</span>. Ad Sets, Ad
                      Creatives, and Ads are required before Meta can deliver impressions.
                    </p>
                  </div>
                </div>
              )}

              {isCreateCampaign && !canManageMetaAds && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Management permission (ads_management) not yet granted
                      </p>
                      <p className="text-amber-800 mt-0.5">
                        Upgrade Meta Ads authorization before creating campaigns on Meta, or save
                        your configuration as a local draft instead.
                      </p>
                    </div>
                  </div>
                  {canAuthorizeManagement && onUpgradePermissions && (
                    <button
                      type="button"
                      onClick={onUpgradePermissions}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700 shrink-0"
                    >
                      Enable Management Access
                    </button>
                  )}
                </div>
              )}

              {validationError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              {apiError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 space-y-1.5">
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-700 text-white font-medium hover:bg-red-800"
                    >
                      Enable Management Access (ads_management)
                    </button>
                  )}
                </div>
              )}

              {/* Name */}
              <div>
                <label
                  htmlFor="meta-campaign-name"
                  className="block text-xs font-semibold text-gray-700 mb-1"
                >
                  Campaign Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="meta-campaign-name"
                  type="text"
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Q4 Festive Awareness Launch"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              {/* Objective & Buying Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="meta-campaign-objective"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    ODAX Campaign Objective
                  </label>
                  <select
                    id="meta-campaign-objective"
                    value={form.objective}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        objective: e.target.value as MetaOdaxObjective,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    {META_ODAX_OBJECTIVE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} ({opt.value})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-500 mt-1">
                    {
                      META_ODAX_OBJECTIVE_OPTIONS.find((o) => o.value === form.objective)
                        ?.description
                    }
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="meta-campaign-buying-type"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Buying Type
                  </label>
                  <select
                    id="meta-campaign-buying-type"
                    value={form.buyingType}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        buyingType: e.target.value as MetaBuyingType,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="AUCTION">Auction (Standard)</option>
                    <option value="RESERVED">Reserved (Reach &amp; Frequency)</option>
                  </select>
                </div>
              </div>

              {/* Special Ad Categories */}
              <div>
                <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Special Ad Categories (Meta Compliance)
                </span>
                <div className="flex flex-wrap gap-2">
                  {META_SPECIAL_AD_CATEGORY_OPTIONS.map((opt) => {
                    const active = form.specialAdCategories.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleSpecialCategory(opt.value)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? "bg-purple-50 text-purple-800 border-purple-300"
                            : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Budget Configuration */}
              <div className="rounded-xl border border-gray-200 p-4 space-y-3 bg-gray-50/50">
                <div>
                  <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Budget Configuration ({accountCurrency})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {META_BUDGET_MODE_OPTIONS.map((opt) => {
                      const active = form.budgetMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleBudgetModeChange(opt.value)}
                          className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                            active
                              ? "bg-white border-purple-500 ring-1 ring-purple-500 text-gray-900"
                              : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"
                          }`}
                        >
                          <div className="font-semibold">{opt.label}</div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {opt.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {form.budgetMode === "CAMPAIGN_DAILY" && (
                  <div>
                    <label
                      htmlFor="meta-campaign-daily-budget"
                      className="block text-xs font-medium text-gray-700 mb-1"
                    >
                      Daily Budget ({accountCurrency})
                    </label>
                    <input
                      id="meta-campaign-daily-budget"
                      type="number"
                      min="0.01"
                      step="any"
                      value={form.dailyBudgetText}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, dailyBudgetText: e.target.value }))
                      }
                      placeholder="e.g., 50.00"
                      className="w-full sm:w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                      required
                    />
                  </div>
                )}

                {form.budgetMode === "CAMPAIGN_LIFETIME" && (
                  <div>
                    <label
                      htmlFor="meta-campaign-lifetime-budget"
                      className="block text-xs font-medium text-gray-700 mb-1"
                    >
                      Lifetime Budget ({accountCurrency})
                    </label>
                    <input
                      id="meta-campaign-lifetime-budget"
                      type="number"
                      min="0.01"
                      step="any"
                      value={form.lifetimeBudgetText}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, lifetimeBudgetText: e.target.value }))
                      }
                      placeholder="e.g., 500.00"
                      className="w-full sm:w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                      required
                    />
                  </div>
                )}

                {form.budgetMode === "ADSET_LEVEL" && (
                  <label className="flex items-start gap-2 text-xs text-gray-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={form.isAdsetBudgetSharingEnabled}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          isAdsetBudgetSharingEnabled: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                    />
                    <span>
                      Enable Ad-Set Budget Sharing (only valid when using Ad-Set Level budgets)
                    </span>
                  </label>
                )}
              </div>

              {/* Optional Schedule */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="meta-campaign-start-time"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Start Time (Optional)
                  </label>
                  <input
                    id="meta-campaign-start-time"
                    type="datetime-local"
                    value={form.startTime}
                    onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="meta-campaign-stop-time"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Stop Time (Optional)
                  </label>
                  <input
                    id="meta-campaign-stop-time"
                    type="datetime-local"
                    value={form.stopTime}
                    onChange={(e) => setForm((p) => ({ ...p, stopTime: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Draft Notes */}
              {!isCreateCampaign && (
                <div>
                  <label
                    htmlFor="meta-campaign-notes"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Internal Notes (Optional, stored in Zyoris only)
                  </label>
                  <textarea
                    id="meta-campaign-notes"
                    rows={2}
                    maxLength={1000}
                    value={form.notes || ""}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Planning notes, target audience reminders, approval context..."
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
          {createdResult ? (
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
                form="meta-ads-campaign-form"
                disabled={
                  submitting || (isCreateCampaign && (!canManageMetaAds || !selectedAccount))
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isCreateCampaign ? "Creating PAUSED Campaign..." : "Saving Draft..."}
                  </>
                ) : isCreateCampaign ? (
                  <>
                    <Plus className="w-4 h-4" />
                    Create PAUSED Campaign
                  </>
                ) : isEditDraft ? (
                  "Save Draft Changes"
                ) : (
                  "Save Local Draft"
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

