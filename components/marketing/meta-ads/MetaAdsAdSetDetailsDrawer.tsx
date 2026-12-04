"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Edit3,
  Info,
  Loader2,
  PauseCircle,
  RefreshCw,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getMetaAdsAdSetDetailsApi } from "@/lib/api/metaAdsApi";
import type {
  MetaAdSet,
  MetaAdSetDetailsResponse,
  MetaInsightsDatePreset,
} from "@/types/metaAds";
import {
  formatAdSetAudienceSummary,
  formatAdSetBidStrategyLabel,
  formatAdSetOptimizationLabel,
  formatAdSetPlacementsSummary,
  formatMetaBudgetLabel,
  formatMetaCurrency,
  formatMetaMetricNumber,
  formatMetaPercentage,
  getMetaStatusPresentation,
  normalizeMetaAdsError,
} from "@/lib/utils/metaAdsFormatters";

interface MetaAdsAdSetDetailsDrawerProps {
  isOpen: boolean;
  integrationId: string;
  adSetId: string | null;
  adSetName?: string;
  campaignId?: string | null;
  datePreset: MetaInsightsDatePreset;
  customRange: { since: string; until: string } | null;
  refreshNonce?: number;
  canUpdateAdSets?: boolean;
  canManageMetaAds?: boolean;
  onEditAdSet?: (adSet: MetaAdSet) => void;
  onPauseAdSet?: (adSet: MetaAdSet) => void;
  onClose: () => void;
}

export function MetaAdsAdSetDetailsDrawer({
  isOpen,
  integrationId,
  adSetId,
  adSetName,
  campaignId,
  datePreset,
  customRange,
  refreshNonce = 0,
  canUpdateAdSets = false,
  canManageMetaAds = false,
  onEditAdSet,
  onPauseAdSet,
  onClose,
}: MetaAdsAdSetDetailsDrawerProps) {
  const [details, setDetails] = useState<MetaAdSetDetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);

  useEffect(() => {
    if (!isOpen || !integrationId || !adSetId) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await getMetaAdsAdSetDetailsApi(integrationId, adSetId!, {
          ...(campaignId ? { campaignId } : {}),
          ...(customRange
            ? { since: customRange.since, until: customRange.until, timeIncrement: "1" }
            : { datePreset, timeIncrement: "1" }),
        });
        if (active) setDetails(res);
      } catch (err) {
        if (active) {
          setError(normalizeMetaAdsError(err).message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [isOpen, integrationId, adSetId, campaignId, datePreset, customRange, refreshNonce, localRefresh]);

  if (!isOpen || !adSetId) return null;

  const adSet = details?.adSet;
  const currency = adSet?.currency || details?.adAccount?.currency || "USD";
  const configuredBadge = getMetaStatusPresentation(adSet?.status);
  const effectiveBadge = getMetaStatusPresentation(adSet?.effectiveStatus);
  const budget = adSet
    ? formatMetaBudgetLabel({
        dailyBudget: adSet.dailyBudget,
        lifetimeBudget: adSet.lifetimeBudget,
        currency,
      })
    : { amount: "—", cadence: null };
  const summary = details?.insightsSummary;
  const actions = summary?.actions || [];
  const chartData = (details?.dailySeries || []).map((pt) => ({
    date: pt.dateStart,
    spend: pt.spend ?? undefined,
    clicks: pt.clicks ?? undefined,
  }));

  const targeting = adSet?.targeting || null;
  const geoLocations = (targeting?.geo_locations as Record<string, unknown> | undefined) || null;
  const targetingAutomation =
    (targeting?.targeting_automation as Record<string, unknown> | undefined) || null;
  const fbPositions = Array.isArray(targeting?.facebook_positions)
    ? targeting.facebook_positions.map(String)
    : [];
  const igPositions = Array.isArray(targeting?.instagram_positions)
    ? targeting.instagram_positions.map(String)
    : [];
  const promotedEntries = adSet?.promotedObject ? Object.entries(adSet.promotedObject) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Ad Set Details"
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4 bg-gray-50/60">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-gray-900 truncate">
              {adSet?.name || adSetName || "Meta Ad Set Details"}
            </h2>
            <p className="text-xs font-mono text-gray-500 mt-0.5">
              Ad Set ID: {adSetId}
              {adSet?.campaignId || campaignId
                ? ` · Campaign ID: ${adSet?.campaignId || campaignId}`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLocalRefresh((n) => n + 1)}
              aria-label="Refresh Ad Set details"
              className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            {adSet && canUpdateAdSets && onEditAdSet && (
              <button
                type="button"
                onClick={() => onEditAdSet(adSet)}
                disabled={!canManageMetaAds}
                title={
                  canManageMetaAds
                    ? "Edit Ad Set configuration"
                    : "Enable ads_management to edit Ad Sets"
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {adSet && canUpdateAdSets && adSet.status !== "PAUSED" && onPauseAdSet && (
              <button
                type="button"
                onClick={() => onPauseAdSet(adSet)}
                disabled={!canManageMetaAds}
                title={
                  canManageMetaAds
                    ? "Pause Ad Set on Meta"
                    : "Enable ads_management to pause Ad Sets"
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Pause
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ad Set details"
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-gray-500">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
              <span>Loading Ad Set details and insights...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start justify-between gap-2.5 text-xs text-red-700">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setLocalRefresh((n) => n + 1)}
                className="px-2.5 py-1 rounded bg-red-700 text-white font-semibold shrink-0"
              >
                Retry
              </button>
            </div>
          ) : details && adSet ? (
            <>
              {details.deliverySummary.requiresAttention &&
                details.deliverySummary.attentionReason && (
                  <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                    <span>{details.deliverySummary.attentionReason}</span>
                  </div>
                )}

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
                <span>{details.deliverySummary.hierarchyNote}</span>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 rounded-2xl border border-gray-100 bg-gray-50/50 p-4 text-xs">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Configured Status
                  </p>
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${configuredBadge.badgeClass}`}
                    >
                      {configuredBadge.label}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Effective Delivery Status
                  </p>
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${effectiveBadge.badgeClass}`}
                    >
                      {effectiveBadge.label}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Optimization Goal
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {formatAdSetOptimizationLabel(adSet.optimizationGoal)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Billing Event
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {adSet.billingEvent || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Bid Strategy &amp; Cap
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {formatAdSetBidStrategyLabel(adSet.bidStrategy)}
                    {adSet.bidAmount !== null
                      ? ` (${formatMetaCurrency(adSet.bidAmount, currency)})`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Budget
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {adSet.dailyBudget === null && adSet.lifetimeBudget === null
                      ? "Managed at Campaign (CBO)"
                      : `${budget.amount}${budget.cadence ? ` (${budget.cadence})` : ""}`}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Budget Remaining
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {formatMetaCurrency(adSet.budgetRemaining, currency)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Destination
                  </p>
                  <p className="mt-1 text-gray-700">{adSet.destinationType || "—"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Schedule
                  </p>
                  <p className="mt-1 text-gray-700">
                    {adSet.startTime ? new Date(adSet.startTime).toLocaleString() : "Immediate"}
                    {adSet.endTime ? ` → ${new Date(adSet.endTime).toLocaleString()}` : ""}
                  </p>
                </div>
              </div>

              {/* Audience, Placements & Promoted Object */}
              <div className="rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-gray-900">
                  Audience, Placements &amp; Promoted Object
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-gray-400">
                      Audience Summary
                    </p>
                    <p className="text-gray-800 mt-0.5">{formatAdSetAudienceSummary(targeting)}</p>
                    {geoLocations && (
                      <p className="text-[11px] text-gray-500 mt-1 font-mono break-all">
                        Geo: {JSON.stringify(geoLocations)}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-gray-400">
                      Placements &amp; Automation
                    </p>
                    <p className="text-gray-800 mt-0.5">
                      {formatAdSetPlacementsSummary(targeting)}
                    </p>
                    {fbPositions.length > 0 && (
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        FB: {fbPositions.join(", ")}
                      </p>
                    )}
                    {igPositions.length > 0 && (
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        IG: {igPositions.join(", ")}
                      </p>
                    )}
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Advantage Audience:{" "}
                      {targetingAutomation?.advantage_audience === 1 ? "Enabled" : "Disabled"}
                    </p>
                  </div>
                </div>
                {promotedEntries.length > 0 && (
                  <div className="pt-2 border-t border-gray-100">
                    <p className="text-[11px] font-semibold uppercase text-gray-400 mb-1">
                      Promoted Object
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {promotedEntries.map(([k, v]) => (
                        <span
                          key={k}
                          className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-mono text-[11px]"
                        >
                          {k}: {String(v)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Performance Summary */}
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-3">
                  Ad Set Performance Summary
                </h3>
                {!details.insightsAvailable && details.insightsError && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-3">
                    {details.insightsError}
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">Spend</p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaCurrency(summary?.spend, currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      Impressions
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaMetricNumber(summary?.impressions)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">Reach</p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaMetricNumber(summary?.reach)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">Clicks</p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaMetricNumber(summary?.clicks)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">CTR</p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaPercentage(summary?.ctr)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">CPC</p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaCurrency(summary?.cpc, currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">CPM</p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaCurrency(summary?.cpm, currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      Conversions / Results
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaMetricNumber(summary?.conversions)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Daily Performance Chart */}
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-3">
                  Daily Ad Set Performance
                </h3>
                {chartData.length === 0 ? (
                  <div className="h-40 rounded-xl border border-dashed border-gray-200 bg-gray-50 flex flex-col items-center justify-center text-xs text-gray-500">
                    <BarChart3 className="w-5 h-5 text-gray-300 mb-1.5" />
                    <span>No daily Ad Set metrics returned for this window.</span>
                  </div>
                ) : (
                  <div className="h-52 rounded-xl border border-gray-200 p-3 bg-white">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Line
                          type="monotone"
                          dataKey="spend"
                          stroke="#7c3aed"
                          strokeWidth={2}
                          name={`Spend (${currency})`}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="clicks"
                          stroke="#0284c7"
                          strokeWidth={2}
                          name="Clicks"
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Actions Breakdown */}
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-2">
                  Conversion &amp; Action Breakdown
                </h3>
                {summary?.actions === null || actions.length === 0 ? (
                  <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-xl p-3">
                    Meta did not return action breakdown metrics for this Ad Set in the selected
                    period.
                  </p>
                ) : (
                  <div className="rounded-xl border border-gray-200 overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 border-b border-gray-100 text-[11px] uppercase text-gray-500">
                        <tr>
                          <th className="px-3 py-2">Action Type</th>
                          <th className="px-3 py-2 text-right">Count</th>
                          <th className="px-3 py-2 text-right">Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {actions.map((act) => (
                          <tr key={act.actionType}>
                            <td className="px-3 py-2 font-mono text-gray-700">
                              {act.actionType}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-gray-900">
                              {formatMetaMetricNumber(act.value)}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-700">
                              {formatMetaCurrency(act.actionValueAmount, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

