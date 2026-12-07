"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Layers,
  Loader2,
  PauseCircle,
  Plus,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  createMetaAdsPausedAdSetApi,
  updateMetaAdsAdSetApi,
} from "@/lib/api/metaAdsApi";
import {
  META_ADSET_BID_STRATEGY_OPTIONS,
  META_ADSET_BILLING_EVENT_OPTIONS,
  META_ADSET_DESTINATION_TYPE_OPTIONS,
  META_ADSET_OPTIMIZATION_GOAL_OPTIONS,
  META_COMMON_COUNTRY_OPTIONS,
  META_FACEBOOK_POSITION_OPTIONS,
  META_INSTAGRAM_POSITION_OPTIONS,
  META_LOCATION_TYPE_OPTIONS,
  META_PROMOTED_CUSTOM_EVENT_OPTIONS,
  META_PUBLISHER_PLATFORM_OPTIONS,
  RESTRICTED_SPECIAL_AD_CATEGORIES,
  createMetaAdsIdempotencyKey,
  formatMetaCurrency,
  formatMetaObjective,
  normalizeMetaAdsError,
  validateMetaAdSetForm,
  type MetaAdSetFormInputState,
} from "@/lib/utils/metaAdsFormatters";
import type {
  CreateMetaAdsAdSetPayload,
  CreateMetaAdsAdSetResponse,
  MetaAdAccountReadiness,
  MetaAdSet,
  MetaAdSetBidStrategy,
  MetaAdSetBillingEvent,
  MetaAdSetDestinationType,
  MetaAdSetMutationResponse,
  MetaAdSetOptimizationGoal,
  MetaAdSetParentCampaignSummary,
  MetaAdSetPromotedObjectInput,
  MetaAdSetTargetingInput,
  MetaFacebookPosition,
  MetaInstagramPosition,
  MetaLocationType,
  MetaPromotedCustomEventType,
  MetaPublisherPlatform,
  NormalizedMetaAdsError,
  UpdateMetaAdsAdSetPayload,
} from "@/types/metaAds";

export type MetaAdsAdSetFormMode = "create" | "edit";

const WIZARD_STEPS = [
  { id: "basic", label: "A. Basic" },
  { id: "budget", label: "B. Budget & Bid" },
  { id: "audience", label: "C. Audience" },
  { id: "placements", label: "D. Placements" },
  { id: "schedule", label: "E. Schedule" },
  { id: "promoted", label: "F. Promoted" },
] as const;

interface MetaAdsAdSetFormModalProps {
  isOpen: boolean;
  mode: MetaAdsAdSetFormMode;
  integrationId: string;
  campaign: MetaAdSetParentCampaignSummary;
  selectedAccount: MetaAdAccountReadiness | null;
  adSet: MetaAdSet | null;
  canManageMetaAds: boolean;
  canAuthorizeManagement: boolean;
  onUpgradePermissions?: () => void;
  onClose: () => void;
  onCreated?: (result: CreateMetaAdsAdSetResponse) => void;
  onUpdated?: (result: MetaAdSetMutationResponse) => void;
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

function extractKeys(rawList: unknown): string {
  if (!Array.isArray(rawList)) return "";
  return rawList
    .map((item) =>
      item && typeof item === "object" && typeof (item as Record<string, unknown>).key === "string"
        ? String((item as Record<string, unknown>).key)
        : ""
    )
    .filter(Boolean)
    .join(", ");
}

function buildInitialAdSetForm(adSet: MetaAdSet | null): MetaAdSetFormInputState {
  if (!adSet) {
    return {
      name: "",
      budgetType: "daily",
      dailyBudgetText: "",
      lifetimeBudgetText: "",
      billingEvent: "IMPRESSIONS",
      optimizationGoal: "LINK_CLICKS",
      bidStrategy: "LOWEST_COST_WITHOUT_CAP",
      bidAmountText: "",
      destinationType: "WEBSITE",
      countries: ["US"],
      excludedCountries: [],
      regionKeysText: "",
      cityKeysText: "",
      zipKeysText: "",
      locationTypes: ["home"],
      ageMin: 18,
      ageMax: 65,
      genders: [],
      publisherPlatforms: ["facebook", "instagram"],
      facebookPositions: ["feed"],
      instagramPositions: ["stream", "reels"],
      advantageAudience: false,
      startTime: "",
      endTime: "",
      pixelId: "",
      customEventType: "PURCHASE",
      pageId: "",
      applicationId: "",
      objectStoreUrl: "",
      productCatalogId: "",
      productSetId: "",
    };
  }

  const t = (adSet.targeting || {}) as Record<string, unknown>;
  const geo = (t.geo_locations || {}) as Record<string, unknown>;
  const exGeo = (t.excluded_geo_locations || {}) as Record<string, unknown>;
  const auto = (t.targeting_automation || {}) as Record<string, unknown>;
  const po = (adSet.promotedObject || {}) as Record<string, unknown>;

  const rawGenders = Array.isArray(t.genders)
    ? t.genders
        .map((g) => Number(g))
        .filter((g): g is 1 | 2 => g === 1 || g === 2)
    : [];

  return {
    name: adSet.name || "",
    budgetType:
      adSet.lifetimeBudget !== null && adSet.dailyBudget === null ? "lifetime" : "daily",
    dailyBudgetText:
      adSet.dailyBudget !== null && adSet.dailyBudget !== undefined
        ? String(adSet.dailyBudget)
        : "",
    lifetimeBudgetText:
      adSet.lifetimeBudget !== null && adSet.lifetimeBudget !== undefined
        ? String(adSet.lifetimeBudget)
        : "",
    billingEvent: (adSet.billingEvent as MetaAdSetBillingEvent) || "IMPRESSIONS",
    optimizationGoal: (adSet.optimizationGoal as MetaAdSetOptimizationGoal) || "LINK_CLICKS",
    bidStrategy: (adSet.bidStrategy as MetaAdSetBidStrategy) || "LOWEST_COST_WITHOUT_CAP",
    bidAmountText:
      adSet.bidAmount !== null && adSet.bidAmount !== undefined
        ? String(adSet.bidAmount)
        : "",
    destinationType: (adSet.destinationType as MetaAdSetDestinationType) || "",
    countries: Array.isArray(geo.countries) ? geo.countries.map(String) : [],
    excludedCountries: Array.isArray(exGeo.countries) ? exGeo.countries.map(String) : [],
    regionKeysText: extractKeys(geo.regions),
    cityKeysText: extractKeys(geo.cities),
    zipKeysText: extractKeys(geo.zips),
    locationTypes: Array.isArray(geo.location_types)
      ? (geo.location_types.map(String) as MetaLocationType[])
      : [],
    ageMin: typeof t.age_min === "number" ? t.age_min : 18,
    ageMax: typeof t.age_max === "number" ? t.age_max : 65,
    genders: rawGenders.length === 1 ? rawGenders : [],
    publisherPlatforms: Array.isArray(t.publisher_platforms)
      ? (t.publisher_platforms.map(String) as MetaPublisherPlatform[])
      : [],
    facebookPositions: Array.isArray(t.facebook_positions)
      ? (t.facebook_positions.map(String) as MetaFacebookPosition[])
      : [],
    instagramPositions: Array.isArray(t.instagram_positions)
      ? (t.instagram_positions.map(String) as MetaInstagramPosition[])
      : [],
    advantageAudience: auto.advantage_audience === 1,
    startTime: isoToDatetimeLocalInput(adSet.startTime),
    endTime: isoToDatetimeLocalInput(adSet.endTime),
    pixelId: typeof po.pixel_id === "string" ? po.pixel_id : "",
    customEventType: (po.custom_event_type as MetaPromotedCustomEventType) || "",
    pageId: typeof po.page_id === "string" ? po.page_id : "",
    applicationId: typeof po.application_id === "string" ? po.application_id : "",
    objectStoreUrl: typeof po.object_store_url === "string" ? po.object_store_url : "",
    productCatalogId: typeof po.product_catalog_id === "string" ? po.product_catalog_id : "",
    productSetId: typeof po.product_set_id === "string" ? po.product_set_id : "",
  };
}

export function MetaAdsAdSetFormModal({
  isOpen,
  mode,
  integrationId,
  campaign,
  selectedAccount,
  adSet,
  canManageMetaAds,
  canAuthorizeManagement,
  onUpgradePermissions,
  onClose,
  onCreated,
  onUpdated,
}: MetaAdsAdSetFormModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [form, setForm] = useState<MetaAdSetFormInputState>(() => buildInitialAdSetForm(adSet));
  const [countrySearch, setCountrySearch] = useState("");
  const [customCountryInput, setCustomCountryInput] = useState("");
  const [createConfirmed, setCreateConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<NormalizedMetaAdsError | null>(null);
  const [createResult, setCreateResult] = useState<CreateMetaAdsAdSetResponse | null>(null);
  const [updateResult, setUpdateResult] = useState<MetaAdSetMutationResponse | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const isCreate = mode === "create";
  const accountCurrency = adSet?.currency || selectedAccount?.currency || "USD";
  const usesCbo = campaign.usesCampaignBudget;
  const restrictedCategories = useMemo(
    () =>
      (campaign.specialAdCategories || []).filter((c) =>
        RESTRICTED_SPECIAL_AD_CATEGORIES.has(String(c).toUpperCase())
      ),
    [campaign.specialAdCategories]
  );
  const hasRestrictedSpecialCategory = restrictedCategories.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    setStepIdx(0);
    const initial = buildInitialAdSetForm(adSet);
    if (hasRestrictedSpecialCategory) {
      initial.ageMin = 18;
      initial.ageMax = 65;
      initial.genders = [];
      initial.zipKeysText = "";
      initial.excludedCountries = [];
    }
    setForm(initial);
    setCountrySearch("");
    setCustomCountryInput("");
    setCreateConfirmed(false);
    setValidationError(null);
    setApiError(null);
    setCreateResult(null);
    setUpdateResult(null);
    setIdempotencyKey(
      createMetaAdsIdempotencyKey(mode === "create" ? "meta_create_adset" : "meta_update_adset")
    );
  }, [isOpen, mode, adSet, hasRestrictedSpecialCategory]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return META_COMMON_COUNTRY_OPTIONS;
    return META_COMMON_COUNTRY_OPTIONS.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  if (!isOpen) return null;

  const toggleCountry = (code: string) => {
    const upper = code.toUpperCase();
    setForm((prev) => {
      const exists = prev.countries.includes(upper);
      return {
        ...prev,
        countries: exists
          ? prev.countries.filter((c) => c !== upper)
          : [...prev.countries, upper],
      };
    });
  };

  const toggleExcludedCountry = (code: string) => {
    const upper = code.toUpperCase();
    setForm((prev) => {
      const exists = prev.excludedCountries.includes(upper);
      return {
        ...prev,
        excludedCountries: exists
          ? prev.excludedCountries.filter((c) => c !== upper)
          : [...prev.excludedCountries, upper],
      };
    });
  };

  const addCustomCountry = () => {
    const code = customCountryInput.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      setValidationError("Custom country code must be a 2-letter ISO code (e.g., NL, JP).");
      return;
    }
    setValidationError(null);
    setForm((prev) => ({
      ...prev,
      countries: prev.countries.includes(code) ? prev.countries : [...prev.countries, code],
    }));
    setCustomCountryInput("");
  };

  const togglePlatform = (platform: MetaPublisherPlatform) => {
    setForm((prev) => {
      const exists = prev.publisherPlatforms.includes(platform);
      const nextPlatforms = exists
        ? prev.publisherPlatforms.filter((p) => p !== platform)
        : [...prev.publisherPlatforms, platform];
      return {
        ...prev,
        publisherPlatforms: nextPlatforms,
        facebookPositions:
          nextPlatforms.length > 0 && !nextPlatforms.includes("facebook")
            ? []
            : prev.facebookPositions,
        instagramPositions:
          nextPlatforms.length > 0 && !nextPlatforms.includes("instagram")
            ? []
            : prev.instagramPositions,
      };
    });
  };

  const buildTargetingPayload = (): MetaAdSetTargetingInput => {
    const parseKeys = (text: string) =>
      text
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((key) => ({ key }));

    const regions = parseKeys(form.regionKeysText);
    const cities = parseKeys(form.cityKeysText);
    const zips = parseKeys(form.zipKeysText);

    return {
      geoLocations: {
        ...(form.countries.length > 0 ? { countries: form.countries } : {}),
        ...(regions.length > 0 ? { regions } : {}),
        ...(cities.length > 0 ? { cities } : {}),
        ...(zips.length > 0 ? { zips } : {}),
        ...(form.locationTypes.length > 0 ? { locationTypes: form.locationTypes } : {}),
      },
      ...(form.excludedCountries.length > 0
        ? { excludedGeoLocations: { countries: form.excludedCountries } }
        : {}),
      ageMin: form.ageMin,
      ageMax: form.ageMax,
      ...(form.genders.length > 0 ? { genders: form.genders } : {}),
      ...(form.publisherPlatforms.length > 0
        ? { publisherPlatforms: form.publisherPlatforms }
        : {}),
      ...(form.facebookPositions.length > 0
        ? { facebookPositions: form.facebookPositions }
        : {}),
      ...(form.instagramPositions.length > 0
        ? { instagramPositions: form.instagramPositions }
        : {}),
      advantageAudience: form.advantageAudience,
    };
  };

  const buildPromotedObjectPayload = (): MetaAdSetPromotedObjectInput | undefined => {
    const out: MetaAdSetPromotedObjectInput = {};
    if (form.pixelId.trim()) out.pixelId = form.pixelId.trim();
    if (form.customEventType) out.customEventType = form.customEventType;
    if (form.pageId.trim()) out.pageId = form.pageId.trim();
    if (form.applicationId.trim()) out.applicationId = form.applicationId.trim();
    if (form.objectStoreUrl.trim()) out.objectStoreUrl = form.objectStoreUrl.trim();
    if (form.productCatalogId.trim()) out.productCatalogId = form.productCatalogId.trim();
    if (form.productSetId.trim()) out.productSetId = form.productSetId.trim();
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setValidationError(null);
    setApiError(null);

    if (!canManageMetaAds) {
      setValidationError(
        "Campaign management permission (ads_management) is required before mutating Meta Ad Sets."
      );
      return;
    }

    if (isCreate && !createConfirmed) {
      setValidationError(
        "Please confirm PAUSED Ad Set creation before submitting."
      );
      return;
    }

    const clientErr = validateMetaAdSetForm(form, {
      mode,
      currency: accountCurrency,
      usesCampaignBudget: usesCbo,
      specialAdCategories: campaign.specialAdCategories,
    });
    if (clientErr) {
      setValidationError(clientErr);
      return;
    }

    const key =
      idempotencyKey ||
      createMetaAdsIdempotencyKey(isCreate ? "meta_create_adset" : "meta_update_adset");
    const targeting = buildTargetingPayload();
    const promotedObject = buildPromotedObjectPayload();
    const startIso = datetimeLocalToIso(form.startTime);
    const endIso = datetimeLocalToIso(form.endTime);

    setSubmitting(true);
    try {
      if (isCreate) {
        const payload: CreateMetaAdsAdSetPayload = {
          campaignId: campaign.id,
          name: form.name.trim(),
          status: "PAUSED",
          ...(!usesCbo && form.budgetType === "daily" && form.dailyBudgetText.trim()
            ? { dailyBudget: Number(form.dailyBudgetText) }
            : {}),
          ...(!usesCbo && form.budgetType === "lifetime" && form.lifetimeBudgetText.trim()
            ? { lifetimeBudget: Number(form.lifetimeBudgetText) }
            : {}),
          ...(accountCurrency ? { currency: accountCurrency } : {}),
          billingEvent: form.billingEvent,
          optimizationGoal: form.optimizationGoal,
          bidStrategy: form.bidStrategy,
          ...(form.bidStrategy !== "LOWEST_COST_WITHOUT_CAP" && form.bidAmountText.trim()
            ? { bidAmount: Number(form.bidAmountText) }
            : {}),
          ...(form.destinationType ? { destinationType: form.destinationType } : {}),
          targeting,
          ...(promotedObject ? { promotedObject } : {}),
          ...(startIso ? { startTime: startIso } : {}),
          ...(endIso ? { endTime: endIso } : {}),
          idempotencyKey: key,
        };
        const res = await createMetaAdsPausedAdSetApi(integrationId, campaign.id, payload, key);
        setCreateResult(res);
        onCreated?.(res);
      } else if (adSet) {
        const payload: UpdateMetaAdsAdSetPayload = {
          name: form.name.trim(),
          ...(!usesCbo && form.budgetType === "daily" && form.dailyBudgetText.trim()
            ? { dailyBudget: Number(form.dailyBudgetText) }
            : !usesCbo && form.budgetType === "lifetime" && form.lifetimeBudgetText.trim()
              ? { lifetimeBudget: Number(form.lifetimeBudgetText) }
              : {}),
          ...(accountCurrency ? { currency: accountCurrency } : {}),
          billingEvent: form.billingEvent,
          optimizationGoal: form.optimizationGoal,
          bidStrategy: form.bidStrategy,
          ...(form.bidStrategy !== "LOWEST_COST_WITHOUT_CAP" && form.bidAmountText.trim()
            ? { bidAmount: Number(form.bidAmountText) }
            : form.bidStrategy === "LOWEST_COST_WITHOUT_CAP"
              ? { bidAmount: null }
              : {}),
          ...(form.destinationType ? { destinationType: form.destinationType } : {}),
          targeting,
          ...(promotedObject ? { promotedObject } : {}),
          startTime: startIso ?? null,
          endTime: endIso ?? null,
          idempotencyKey: key,
        };
        const res = await updateMetaAdsAdSetApi(integrationId, adSet.id, payload, key);
        setUpdateResult(res);
        onUpdated?.(res);
      }
    } catch (err) {
      setApiError(normalizeMetaAdsError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const activeStep = WIZARD_STEPS[stepIdx].id;
  const fbSelected =
    form.publisherPlatforms.length === 0 || form.publisherPlatforms.includes("facebook");
  const igSelected =
    form.publisherPlatforms.length === 0 || form.publisherPlatforms.includes("instagram");
  const bidNeedsAmount =
    form.bidStrategy === "LOWEST_COST_WITH_BID_CAP" || form.bidStrategy === "COST_CAP";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isCreate ? "Create PAUSED Meta Ad Set" : "Edit Meta Ad Set"}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Layers className="w-5 h-5 text-purple-600 shrink-0" />
              <h3 className="text-lg font-semibold text-gray-900">
                {isCreate ? "Create Meta Ad Set (PAUSED)" : "Edit Meta Ad Set"}
              </h3>
              {isCreate && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                  <PauseCircle className="w-3.5 h-3.5" />
                  Initial Status: PAUSED
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Campaign: <strong className="text-gray-700">{campaign.name}</strong> (
              {formatMetaObjective(campaign.objective)}) · Ad Account Currency: {accountCurrency}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ad Set wizard"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        {!createResult && !updateResult && (
          <div className="px-6 py-2.5 border-b border-gray-100 bg-gray-50/70 flex items-center gap-1.5 overflow-x-auto">
            {WIZARD_STEPS.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  idx === stepIdx
                    ? "bg-purple-600 text-white"
                    : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-100"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {createResult ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-green-900 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                  Ad Set Created in PAUSED Status
                  {createResult.idempotentReplay ? " (Idempotent Replay)" : ""}
                </div>
                <p className="text-xs text-green-800">
                  Meta Ad Set ID:{" "}
                  <span className="font-mono font-semibold">{createResult.adSet.id}</span> —{" "}
                  {createResult.adSet.name}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Configured Status</div>
                    <div className="font-semibold text-gray-900">{createResult.adSet.status}</div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Effective Status</div>
                    <div className="font-semibold text-gray-900">
                      {createResult.adSet.effectiveStatus}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Budget Mode</div>
                    <div className="font-semibold text-gray-900">
                      {createResult.budgetConfiguration.usesCampaignBudget
                        ? "Campaign CBO"
                        : createResult.adSet.dailyBudget !== null
                          ? `${formatMetaCurrency(createResult.adSet.dailyBudget, accountCurrency)} / day`
                          : `${formatMetaCurrency(createResult.adSet.lifetimeBudget, accountCurrency)} lifetime`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1.5 text-xs text-amber-900">
                <div className="flex items-center gap-2 font-semibold">
                  <Info className="w-4 h-4 text-amber-700 shrink-0" />
                  Delivery Readiness Notice (No Ads Running)
                </div>
                <p>{createResult.deliveryReadiness.explanation}</p>
                <p>
                  Missing hierarchy objects:{" "}
                  <span className="font-mono font-semibold">
                    {createResult.deliveryReadiness.missingHierarchyObjects.join(", ")}
                  </span>
                </p>
              </div>
            </div>
          ) : updateResult ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-green-900 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                  Ad Set Updated Successfully
                  {updateResult.idempotentReplay ? " (Idempotent Replay)" : ""}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Configured Status</div>
                    <div className="font-semibold text-gray-900">{updateResult.adSet.status}</div>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-green-100">
                    <div className="text-gray-500">Effective Status</div>
                    <div className="font-semibold text-gray-900">
                      {updateResult.adSet.effectiveStatus}
                    </div>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
                {updateResult.deliveryStatus.summary}
              </div>
            </div>
          ) : (
            <form id="meta-ads-adset-form" onSubmit={handleSubmit} className="space-y-4">
              {isCreate && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    New Ad Sets are always created with status{" "}
                    <span className="font-mono font-semibold">PAUSED</span>. Creating an Ad Set
                    does not start advertising, spend budget, or create child Creatives and Ads.
                  </span>
                </div>
              )}

              {!isCreate && adSet && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 flex items-start gap-2">
                  <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Editing Ad Set <span className="font-mono font-semibold">{adSet.id}</span> under
                    Campaign <span className="font-mono">{adSet.campaignId || campaign.id}</span>.
                    Protected fields (Ad Set ID, Campaign ID, Account ID, Status) cannot be modified
                    here.
                  </span>
                </div>
              )}

              {!canManageMetaAds && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Management permission (<code>ads_management</code>) is required to{" "}
                      {isCreate ? "create" : "update"} Ad Sets on Meta.
                    </span>
                  </div>
                  {canAuthorizeManagement && onUpgradePermissions && (
                    <button
                      type="button"
                      onClick={onUpgradePermissions}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 shrink-0"
                    >
                      Enable Management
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
                <div
                  className={`rounded-xl border px-4 py-3 text-xs space-y-1.5 ${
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
                          ? "Operation May Have Succeeded — Verification Uncertain"
                          : apiError.message}
                      </p>
                      {apiError.verificationUncertain ? (
                        <p className="mt-1">
                          {apiError.message} Refresh and inspect your Ad Sets before attempting
                          another submission. Do not automatically retry creation.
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

              {/* STEP A: BASIC DETAILS */}
              {activeStep === "basic" && (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="meta-adset-name"
                      className="block text-xs font-semibold text-gray-700 mb-1"
                    >
                      Ad Set Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="meta-adset-name"
                      type="text"
                      maxLength={200}
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g., US 21-45 Feed & Reels Prospects"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs">
                    <div>
                      <span className="block text-[11px] font-semibold uppercase text-gray-400">
                        Parent Campaign (Read-Only)
                      </span>
                      <p className="font-semibold text-gray-900 mt-1">{campaign.name}</p>
                      <p className="font-mono text-[11px] text-gray-500">ID: {campaign.id}</p>
                    </div>
                    <div>
                      <span className="block text-[11px] font-semibold uppercase text-gray-400">
                        Campaign Objective &amp; Categories
                      </span>
                      <p className="font-semibold text-gray-900 mt-1">
                        {formatMetaObjective(campaign.objective)} ({campaign.objective || "N/A"})
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Special Categories:{" "}
                        {campaign.specialAdCategories.length > 0
                          ? campaign.specialAdCategories.join(", ")
                          : "NONE"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP B: BUDGET & BIDDING */}
              {activeStep === "budget" && (
                <div className="space-y-4">
                  {usesCbo ? (
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900 space-y-1">
                      <p className="font-semibold">
                        Advantage+ Campaign Budget (CBO) Is Enabled on Parent Campaign
                      </p>
                      <p>
                        Because budget is managed at the Campaign level, Ad Set daily and lifetime
                        budgets cannot be configured here.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-gray-200 p-4 bg-gray-50/50 space-y-3">
                      <div>
                        <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                          Ad Set Budget ({accountCurrency})
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                budgetType: "daily",
                                lifetimeBudgetText: "",
                              }))
                            }
                            className={`px-3 py-2 rounded-lg border text-xs font-semibold ${
                              form.budgetType === "daily"
                                ? "bg-purple-50 border-purple-500 text-purple-900"
                                : "bg-white border-gray-200 text-gray-600"
                            }`}
                          >
                            Daily Budget
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                budgetType: "lifetime",
                                dailyBudgetText: "",
                              }))
                            }
                            className={`px-3 py-2 rounded-lg border text-xs font-semibold ${
                              form.budgetType === "lifetime"
                                ? "bg-purple-50 border-purple-500 text-purple-900"
                                : "bg-white border-gray-200 text-gray-600"
                            }`}
                          >
                            Lifetime Budget (Requires End Time)
                          </button>
                        </div>
                      </div>

                      {form.budgetType === "daily" ? (
                        <div>
                          <label
                            htmlFor="meta-adset-daily-budget"
                            className="block text-xs font-medium text-gray-700 mb-1"
                          >
                            Daily Budget ({accountCurrency})
                          </label>
                          <input
                            id="meta-adset-daily-budget"
                            type="number"
                            min="0.01"
                            step="any"
                            value={form.dailyBudgetText}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, dailyBudgetText: e.target.value }))
                            }
                            placeholder="e.g., 25.00"
                            className="w-full sm:w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                          />
                        </div>
                      ) : (
                        <div>
                          <label
                            htmlFor="meta-adset-lifetime-budget"
                            className="block text-xs font-medium text-gray-700 mb-1"
                          >
                            Lifetime Budget ({accountCurrency})
                          </label>
                          <input
                            id="meta-adset-lifetime-budget"
                            type="number"
                            min="0.01"
                            step="any"
                            value={form.lifetimeBudgetText}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, lifetimeBudgetText: e.target.value }))
                            }
                            placeholder="e.g., 500.00"
                            className="w-full sm:w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="meta-adset-optimization"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Optimization Goal
                      </label>
                      <select
                        id="meta-adset-optimization"
                        value={form.optimizationGoal}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            optimizationGoal: e.target.value as MetaAdSetOptimizationGoal,
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        {META_ADSET_OPTIMIZATION_GOAL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label} ({opt.value})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="meta-adset-billing-event"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Billing Event
                      </label>
                      <select
                        id="meta-adset-billing-event"
                        value={form.billingEvent}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            billingEvent: e.target.value as MetaAdSetBillingEvent,
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        {META_ADSET_BILLING_EVENT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="meta-adset-bid-strategy"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Bid Strategy
                      </label>
                      <select
                        id="meta-adset-bid-strategy"
                        value={form.bidStrategy}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            bidStrategy: e.target.value as MetaAdSetBidStrategy,
                            bidAmountText:
                              e.target.value === "LOWEST_COST_WITHOUT_CAP" ? "" : p.bidAmountText,
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        {META_ADSET_BID_STRATEGY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="meta-adset-destination-type"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Destination Type (Optional)
                      </label>
                      <select
                        id="meta-adset-destination-type"
                        value={form.destinationType}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            destinationType: e.target.value as MetaAdSetDestinationType | "",
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        <option value="">Not specified</option>
                        {META_ADSET_DESTINATION_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {bidNeedsAmount && (
                    <div>
                      <label
                        htmlFor="meta-adset-bid-amount"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Bid Cap / Cost Goal Amount ({accountCurrency})
                      </label>
                      <input
                        id="meta-adset-bid-amount"
                        type="number"
                        min="0.01"
                        step="any"
                        value={form.bidAmountText}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, bidAmountText: e.target.value }))
                        }
                        placeholder="e.g., 1.50"
                        className="w-full sm:w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* STEP C: AUDIENCE & TARGETING */}
              {activeStep === "audience" && (
                <div className="space-y-4">
                  {hasRestrictedSpecialCategory && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <strong>Special Ad Category Compliance ({restrictedCategories.join(", ")}):</strong>{" "}
                      Age is locked to 18–65+, gender is open to all genders, and ZIP code targeting
                      plus geographic exclusions are disabled per Meta anti-discrimination rules.
                    </div>
                  )}

                  {/* Country Picker */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-gray-700">
                      Target Countries (ISO-2)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={countrySearch}
                          onChange={(e) => setCountrySearch(e.target.value)}
                          placeholder="Filter common countries..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={2}
                          value={customCountryInput}
                          onChange={(e) => setCustomCountryInput(e.target.value.toUpperCase())}
                          placeholder="ISO e.g. NL"
                          className="w-24 px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg uppercase"
                        />
                        <button
                          type="button"
                          onClick={addCustomCountry}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          <Plus className="w-3 h-3" />
                          Add
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {filteredCountries.map((c) => {
                        const active = form.countries.includes(c.code);
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => toggleCountry(c.code)}
                            className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                              active
                                ? "bg-purple-50 text-purple-800 border-purple-400 font-semibold"
                                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                            }`}
                          >
                            {c.name} ({c.code})
                          </button>
                        );
                      })}
                    </div>
                    {form.countries.length > 0 && (
                      <p className="text-[11px] text-gray-500">
                        Selected countries:{" "}
                        <span className="font-mono font-semibold text-gray-800">
                          {form.countries.join(", ")}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Region / City / Zip Keys */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="meta-adset-region-keys"
                        className="block text-xs font-medium text-gray-700 mb-1"
                      >
                        Meta Region IDs (CSV)
                      </label>
                      <input
                        id="meta-adset-region-keys"
                        type="text"
                        value={form.regionKeysText}
                        onChange={(e) => setForm((p) => ({ ...p, regionKeysText: e.target.value }))}
                        placeholder="e.g., 3847"
                        className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="meta-adset-city-keys"
                        className="block text-xs font-medium text-gray-700 mb-1"
                      >
                        Meta City IDs (CSV)
                      </label>
                      <input
                        id="meta-adset-city-keys"
                        type="text"
                        value={form.cityKeysText}
                        onChange={(e) => setForm((p) => ({ ...p, cityKeysText: e.target.value }))}
                        placeholder="e.g., 2420379"
                        className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="meta-adset-zip-keys"
                        className="block text-xs font-medium text-gray-700 mb-1"
                      >
                        Postal / ZIP Keys (CSV)
                      </label>
                      <input
                        id="meta-adset-zip-keys"
                        type="text"
                        disabled={hasRestrictedSpecialCategory}
                        value={form.zipKeysText}
                        onChange={(e) => setForm((p) => ({ ...p, zipKeysText: e.target.value }))}
                        placeholder={
                          hasRestrictedSpecialCategory ? "Disabled for Special Ad Category" : "US:10001"
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg disabled:bg-gray-100"
                      />
                    </div>
                  </div>

                  {/* Excluded Countries */}
                  {!hasRestrictedSpecialCategory && (
                    <div>
                      <span className="block text-xs font-semibold text-gray-700 mb-1">
                        Excluded Countries (Optional)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {META_COMMON_COUNTRY_OPTIONS.slice(0, 8).map((c) => {
                          const excluded = form.excludedCountries.includes(c.code);
                          return (
                            <button
                              key={`ex_${c.code}`}
                              type="button"
                              onClick={() => toggleExcludedCountry(c.code)}
                              className={`px-2 py-1 rounded text-[11px] border ${
                                excluded
                                  ? "bg-red-50 border-red-300 text-red-800 font-semibold"
                                  : "bg-white border-gray-200 text-gray-600"
                              }`}
                            >
                              {excluded ? `✕ ${c.code}` : c.code}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Location Types */}
                  <div>
                    <span className="block text-xs font-semibold text-gray-700 mb-1">
                      Location Presence Types
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {META_LOCATION_TYPE_OPTIONS.map((lt) => {
                        const checked = form.locationTypes.includes(lt.value);
                        return (
                          <button
                            key={lt.value}
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                locationTypes: checked
                                  ? p.locationTypes.filter((x) => x !== lt.value)
                                  : [...p.locationTypes, lt.value],
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs border ${
                              checked
                                ? "bg-purple-50 text-purple-800 border-purple-300 font-medium"
                                : "bg-white text-gray-600 border-gray-200"
                            }`}
                          >
                            {lt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Age & Gender */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="meta-adset-age-min"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Minimum Age (18–65)
                      </label>
                      <input
                        id="meta-adset-age-min"
                        type="number"
                        min={18}
                        max={65}
                        disabled={hasRestrictedSpecialCategory}
                        value={form.ageMin}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, ageMin: Number(e.target.value) || 18 }))
                        }
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg disabled:bg-gray-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="meta-adset-age-max"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Maximum Age (18–65+)
                      </label>
                      <input
                        id="meta-adset-age-max"
                        type="number"
                        min={18}
                        max={65}
                        disabled={hasRestrictedSpecialCategory}
                        value={form.ageMax}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, ageMax: Number(e.target.value) || 65 }))
                        }
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg disabled:bg-gray-100"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-gray-700 mb-1">
                        Gender Targeting
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[
                          { label: "All", val: [] as Array<1 | 2> },
                          { label: "Men", val: [1] as Array<1 | 2> },
                          { label: "Women", val: [2] as Array<1 | 2> },
                        ].map((opt) => {
                          const isSelected =
                            opt.val.length === 0
                              ? form.genders.length === 0
                              : form.genders.length === 1 && form.genders[0] === opt.val[0];
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              disabled={hasRestrictedSpecialCategory && opt.val.length > 0}
                              onClick={() => setForm((p) => ({ ...p, genders: opt.val }))}
                              className={`px-3 py-2 rounded-lg text-xs border font-medium disabled:opacity-50 ${
                                isSelected
                                  ? "bg-purple-50 text-purple-800 border-purple-400"
                                  : "bg-white text-gray-600 border-gray-200"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Advantage Audience Flag */}
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.advantageAudience}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, advantageAudience: e.target.checked }))
                      }
                      className="mt-0.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                    />
                    <span>
                      <strong>Enable Meta Advantage+ Audience</strong>{" "}
                      (<code>targeting_automation.advantage_audience</code>). Leave unchecked to treat
                      selected age, gender, and geographic bounds strictly.
                    </span>
                  </label>
                </div>
              )}

              {/* STEP D: PLACEMENTS */}
              {activeStep === "placements" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-900">
                    Leave Publisher Platforms empty to use Meta default Advantage+ Placements, or
                    select specific platforms and placements below. Facebook placements require{" "}
                    <strong>Facebook</strong>; Instagram placements require <strong>Instagram</strong>.
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Publisher Platforms
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {META_PUBLISHER_PLATFORM_OPTIONS.map((p) => {
                        const active = form.publisherPlatforms.includes(p.value);
                        return (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => togglePlatform(p.value)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                              active
                                ? "bg-purple-50 text-purple-800 border-purple-400"
                                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Facebook Placements {!fbSelected && "(Enable Facebook platform above first)"}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {META_FACEBOOK_POSITION_OPTIONS.map((pos) => {
                        const active = form.facebookPositions.includes(pos.value);
                        return (
                          <button
                            key={pos.value}
                            type="button"
                            disabled={!fbSelected}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                facebookPositions: active
                                  ? p.facebookPositions.filter((x) => x !== pos.value)
                                  : [...p.facebookPositions, pos.value],
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-xs border disabled:opacity-40 ${
                              active
                                ? "bg-purple-50 text-purple-800 border-purple-400 font-medium"
                                : "bg-white text-gray-600 border-gray-200"
                            }`}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Instagram Placements{" "}
                      {!igSelected && "(Enable Instagram platform above first)"}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {META_INSTAGRAM_POSITION_OPTIONS.map((pos) => {
                        const active = form.instagramPositions.includes(pos.value);
                        return (
                          <button
                            key={pos.value}
                            type="button"
                            disabled={!igSelected}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                instagramPositions: active
                                  ? p.instagramPositions.filter((x) => x !== pos.value)
                                  : [...p.instagramPositions, pos.value],
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-xs border disabled:opacity-40 ${
                              active
                                ? "bg-purple-50 text-purple-800 border-purple-400 font-medium"
                                : "bg-white text-gray-600 border-gray-200"
                            }`}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP E: SCHEDULE */}
              {activeStep === "schedule" && (
                <div className="space-y-4">
                  {!usesCbo && form.budgetType === "lifetime" && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Lifetime budget requires an <strong>End Date &amp; Time</strong> later than
                      the Start Date &amp; Time.
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="meta-adset-start-time"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        Start Date &amp; Time (Optional)
                      </label>
                      <input
                        id="meta-adset-start-time"
                        type="datetime-local"
                        value={form.startTime}
                        onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="meta-adset-end-time"
                        className="block text-xs font-semibold text-gray-700 mb-1"
                      >
                        End Date &amp; Time{" "}
                        {!usesCbo && form.budgetType === "lifetime" ? "(Required)" : "(Optional)"}
                      </label>
                      <input
                        id="meta-adset-end-time"
                        type="datetime-local"
                        value={form.endTime}
                        onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP F: PROMOTED OBJECT */}
              {activeStep === "promoted" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                    Optimization Goal:{" "}
                    <strong className="text-gray-900">{form.optimizationGoal}</strong>
                    {form.optimizationGoal === "OFFSITE_CONVERSIONS" &&
                      " — Requires numeric Pixel ID and Custom Event Type."}
                    {form.optimizationGoal === "APP_INSTALLS" &&
                      " — Requires numeric Application ID and HTTPS Store URL."}
                    {form.optimizationGoal === "LEAD_GENERATION" &&
                      " — Requires numeric Facebook Page ID."}
                  </div>

                  {form.optimizationGoal === "OFFSITE_CONVERSIONS" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="meta-adset-pixel-id"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Meta Pixel ID <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="meta-adset-pixel-id"
                          type="text"
                          value={form.pixelId}
                          onChange={(e) => setForm((p) => ({ ...p, pixelId: e.target.value }))}
                          placeholder="Numeric Pixel ID"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="meta-adset-custom-event"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Custom Event Type <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="meta-adset-custom-event"
                          value={form.customEventType}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              customEventType: e.target.value as MetaPromotedCustomEventType | "",
                            }))
                          }
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                        >
                          <option value="">Select event...</option>
                          {META_PROMOTED_CUSTOM_EVENT_OPTIONS.map((ev) => (
                            <option key={ev} value={ev}>
                              {ev}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {form.optimizationGoal === "APP_INSTALLS" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="meta-adset-app-id"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Meta Application ID <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="meta-adset-app-id"
                          type="text"
                          value={form.applicationId}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, applicationId: e.target.value }))
                          }
                          placeholder="Numeric App ID"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="meta-adset-store-url"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          App Store URL (HTTPS) <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="meta-adset-store-url"
                          type="url"
                          value={form.objectStoreUrl}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, objectStoreUrl: e.target.value }))
                          }
                          placeholder="https://play.google.com/store/apps/..."
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  {form.optimizationGoal !== "APP_INSTALLS" && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="meta-adset-page-id"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Facebook Page ID{" "}
                          {form.optimizationGoal === "LEAD_GENERATION" && (
                            <span className="text-red-500">*</span>
                          )}
                        </label>
                        <input
                          id="meta-adset-page-id"
                          type="text"
                          value={form.pageId}
                          onChange={(e) => setForm((p) => ({ ...p, pageId: e.target.value }))}
                          placeholder="Numeric Page ID"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="meta-adset-catalog-id"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Product Catalog ID
                        </label>
                        <input
                          id="meta-adset-catalog-id"
                          type="text"
                          value={form.productCatalogId}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, productCatalogId: e.target.value }))
                          }
                          placeholder="Optional"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="meta-adset-product-set-id"
                          className="block text-xs font-semibold text-gray-700 mb-1"
                        >
                          Product Set ID
                        </label>
                        <input
                          id="meta-adset-product-set-id"
                          type="text"
                          value={form.productSetId}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, productSetId: e.target.value }))
                          }
                          placeholder="Optional"
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isCreate && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-purple-200 bg-purple-50/60 text-xs text-gray-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createConfirmed}
                    onChange={(e) => setCreateConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span>
                    I explicitly confirm creating this Ad Set in <strong>PAUSED</strong> status.
                    No advertisements will run and no spend will occur until Ad Creatives and Ads
                    are created separately.
                  </span>
                </label>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-2">
          {createResult || updateResult ? (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-900 text-white hover:bg-gray-800"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  disabled={stepIdx === 0 || submitting}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                {stepIdx < WIZARD_STEPS.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setStepIdx((i) => Math.min(WIZARD_STEPS.length - 1, i + 1))}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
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
                  form="meta-ads-adset-form"
                  disabled={
                    submitting ||
                    !canManageMetaAds ||
                    (isCreate && !createConfirmed) ||
                    Boolean(apiError?.verificationUncertain)
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isCreate ? "Creating PAUSED Ad Set..." : "Saving Ad Set..."}
                    </>
                  ) : isCreate ? (
                    "Create PAUSED Ad Set"
                  ) : (
                    "Save Ad Set Changes"
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
