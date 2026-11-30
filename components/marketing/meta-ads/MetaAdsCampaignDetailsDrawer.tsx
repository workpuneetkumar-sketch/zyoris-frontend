"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  DollarSign,
  Info,
  Layers,
  Loader2,
  PauseCircle,
  PlayCircle,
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
import { getMetaAdsCampaignDetailsApi } from "@/lib/api/metaAdsApi";
import type {
  MetaCampaignDetailsResponse,
  MetaInsightsDatePreset,
} from "@/types/metaAds";
import {
  formatMetaBudgetLabel,
  formatMetaCurrency,
  formatMetaMetricNumber,
  formatMetaObjective,
  formatMetaPercentage,
  getMetaStatusPresentation,
  normalizeMetaAdsError,
} from "@/lib/utils/metaAdsFormatters";

interface MetaAdsCampaignDetailsDrawerProps {
  isOpen: boolean;
  integrationId: string;
  campaignId: string | null;
  campaignName?: string;
  datePreset: MetaInsightsDatePreset;
  customRange: { since: string; until: string } | null;
  refreshNonce?: number;
  canUpdateCampaigns?: boolean;
  canManageMetaAds?: boolean;
  onPublishCampaign?: () => void;
  onPauseCampaign?: () => void;
  onEditBudget?: () => void;
  onViewAdSets?: () => void;
  onClose: () => void;
}

export function MetaAdsCampaignDetailsDrawer({
  isOpen,
  integrationId,
  campaignId,
  campaignName,
  datePreset,
  customRange,
  refreshNonce = 0,
  canUpdateCampaigns = false,
  canManageMetaAds = false,
  onPublishCampaign,
  onPauseCampaign,
  onEditBudget,
  onViewAdSets,
  onClose,
}: MetaAdsCampaignDetailsDrawerProps) {
  const [details, setDetails] = useState<MetaCampaignDetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !integrationId || !campaignId) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await getMetaAdsCampaignDetailsApi(
          integrationId,
          campaignId!,
          customRange
            ? { since: customRange.since, until: customRange.until, timeIncrement: "1" }
            : { datePreset, timeIncrement: "1" }
        );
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
  }, [isOpen, integrationId, campaignId, datePreset, customRange, refreshNonce]);

  if (!isOpen || !campaignId) return null;

  const campaign = details?.campaign;
  const currency = campaign?.currency || details?.adAccount?.currency || "USD";
  const configuredBadge = getMetaStatusPresentation(campaign?.status);
  const effectiveBadge = getMetaStatusPresentation(campaign?.effectiveStatus);
  const budget = campaign ? formatMetaBudgetLabel(campaign) : { amount: "—", cadence: null };
  const summary = details?.insightsSummary;
  const actions = summary?.actions || [];
  const chartData = (details?.dailySeries || []).map((pt) => ({
    date: pt.dateStart,
    spend: pt.spend ?? undefined,
    clicks: pt.clicks ?? undefined,
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Campaign Details"
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4 bg-gray-50/60">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-gray-900 truncate">
              {campaign?.name || campaignName || "Meta Campaign Details"}
            </h2>
            <p className="text-xs font-mono text-gray-500 mt-0.5">
              Campaign ID: {campaignId}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {details && campaign && onViewAdSets && (
              <button
                type="button"
                onClick={onViewAdSets}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100"
              >
                <Layers className="w-3.5 h-3.5" />
                Ad Sets
              </button>
            )}
            {details && campaign && canUpdateCampaigns && (
              <>
                {campaign.status === "PAUSED" && onPublishCampaign && (
                  <button
                    type="button"
                    onClick={onPublishCampaign}
                    disabled={!canManageMetaAds}
                    title={
                      canManageMetaAds
                        ? "Activate campaign on Meta"
                        : "Enable ads_management to activate campaign"
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Activate
                  </button>
                )}
                {campaign.status === "ACTIVE" && onPauseCampaign && (
                  <button
                    type="button"
                    onClick={onPauseCampaign}
                    disabled={!canManageMetaAds}
                    title={
                      canManageMetaAds
                        ? "Pause campaign on Meta"
                        : "Enable ads_management to pause campaign"
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    Pause
                  </button>
                )}
                {onEditBudget && (
                  <button
                    type="button"
                    onClick={onEditBudget}
                    disabled={!canManageMetaAds}
                    title={
                      canManageMetaAds
                        ? "Edit campaign budget"
                        : "Enable ads_management to edit budget"
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    Budget
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close campaign details"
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
              <span>Loading campaign details and insights...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : details && campaign ? (
            <>
              {/* Status & Delivery Explanation */}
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

              {/* Campaign Metadata Grid */}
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
                    Objective
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {formatMetaObjective(campaign.objective)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Budget
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {budget.amount}
                    {budget.cadence ? ` (${budget.cadence})` : ""}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Budget Remaining
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {formatMetaCurrency(campaign.budgetRemaining, currency)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Special Ad Categories
                  </p>
                  <p className="mt-1 text-gray-700">
                    {campaign.specialAdCategories.length > 0
                      ? campaign.specialAdCategories.join(", ")
                      : "None"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Created
                  </p>
                  <p className="mt-1 text-gray-700">
                    {campaign.createdTime
                      ? new Date(campaign.createdTime).toLocaleString()
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Last Updated
                  </p>
                  <p className="mt-1 text-gray-700">
                    {campaign.updatedTime
                      ? new Date(campaign.updatedTime).toLocaleString()
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-gray-400">
                    Buying Type
                  </p>
                  <p className="mt-1 text-gray-700">{campaign.buyingType || "—"}</p>
                </div>
              </div>

              {/* Performance Summary */}
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-3">
                  Performance Summary
                </h3>
                {!details.insightsAvailable && details.insightsError && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-3">
                    {details.insightsError}
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      Spend
                    </p>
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
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      Reach
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaMetricNumber(summary?.reach)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      Clicks
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaMetricNumber(summary?.clicks)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      CTR
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaPercentage(summary?.ctr)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      CPC
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaCurrency(summary?.cpc, currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      CPM
                    </p>
                    <p className="text-base font-bold text-gray-900 mt-1">
                      {formatMetaCurrency(summary?.cpm, currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-gray-200 bg-white">
                    <p className="text-gray-400 uppercase text-[10px] font-semibold">
                      Conversions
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
                  Daily Campaign Performance
                </h3>
                {chartData.length === 0 ? (
                  <div className="h-40 rounded-xl border border-dashed border-gray-200 bg-gray-50 flex flex-col items-center justify-center text-xs text-gray-500">
                    <BarChart3 className="w-5 h-5 text-gray-300 mb-1.5" />
                    <span>No daily campaign metrics returned for this window.</span>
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
                  Conversion & Action Breakdown
                </h3>
                {summary?.actions === null || actions.length === 0 ? (
                  <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-xl p-3">
                    Meta did not return action breakdown metrics for this campaign in the selected period.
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

