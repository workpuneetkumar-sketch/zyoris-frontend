"use client";

import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  Calendar,
  IndianRupee,
  Eye,
  Loader2,
  MousePointerClick,
  Target,
  TrendingUp,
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
import type {
  MetaAccountInsightsResponse,
  MetaInsightsDatePreset,
} from "@/types/metaAds";
import {
  formatMetaCurrency,
  formatMetaMetricNumber,
  formatMetaPercentage,
  META_DATE_PRESET_OPTIONS,
  validateCustomDateRange,
} from "@/lib/utils/metaAdsFormatters";

interface MetaAdsInsightsPanelProps {
  insights: MetaAccountInsightsResponse | null;
  loading: boolean;
  error: string | null;
  currency?: string | null;
  datePreset: MetaInsightsDatePreset;
  customRange: { since: string; until: string } | null;
  onSelectPreset: (preset: MetaInsightsDatePreset) => void;
  onApplyCustomRange: (since: string, until: string) => void;
}

export function MetaAdsInsightsPanel({
  insights,
  loading,
  error,
  currency,
  datePreset,
  customRange,
  onSelectPreset,
  onApplyCustomRange,
}: MetaAdsInsightsPanelProps) {
  const [showCustomDates, setShowCustomDates] = useState(Boolean(customRange));
  const [sinceInput, setSinceInput] = useState(customRange?.since || "");
  const [untilInput, setUntilInput] = useState(customRange?.until || "");
  const [rangeError, setRangeError] = useState<string | null>(null);

  const summary = insights?.summary;
  const activeCurrency = currency || insights?.adAccount?.currency || "INR";
  const dailySeries = insights?.dailySeries || [];

  const handlePresetChange = (value: string) => {
    if (value === "CUSTOM") {
      setShowCustomDates(true);
      setRangeError(null);
      return;
    }
    setShowCustomDates(false);
    setRangeError(null);
    onSelectPreset(value as MetaInsightsDatePreset);
  };

  const handleApplyRange = (e: React.FormEvent) => {
    e.preventDefault();
    const errMsg = validateCustomDateRange(sinceInput, untilInput);
    if (errMsg) {
      setRangeError(errMsg);
      return;
    }
    setRangeError(null);
    onApplyCustomRange(sinceInput, untilInput);
  };

  const kpiCards = [
    {
      label: "Total Spend",
      value: formatMetaCurrency(summary?.spend, activeCurrency),
      icon: IndianRupee,
      color: "from-purple-500 to-indigo-600",
    },
    {
      label: "Impressions",
      value: formatMetaMetricNumber(summary?.impressions),
      icon: Eye,
      color: "from-blue-500 to-cyan-600",
    },
    {
      label: "Reach",
      value: formatMetaMetricNumber(summary?.reach),
      icon: Activity,
      color: "from-teal-500 to-emerald-600",
    },
    {
      label: "Clicks",
      value: formatMetaMetricNumber(summary?.clicks),
      icon: MousePointerClick,
      color: "from-indigo-500 to-violet-600",
    },
    {
      label: "CTR",
      value: formatMetaPercentage(summary?.ctr),
      icon: TrendingUp,
      color: "from-emerald-500 to-green-600",
    },
    {
      label: "CPC",
      value: formatMetaCurrency(summary?.cpc, activeCurrency),
      icon: Target,
      color: "from-orange-500 to-amber-600",
    },
    {
      label: "CPM",
      value: formatMetaCurrency(summary?.cpm, activeCurrency),
      icon: BarChart3,
      color: "from-pink-500 to-rose-600",
    },
  ];

  const chartData = dailySeries.map((pt) => ({
    date: pt.dateStart,
    spend: pt.spend ?? undefined,
    clicks: pt.clicks ?? undefined,
    impressions: pt.impressions ?? undefined,
  }));

  return (
    <div className="space-y-4">
      {/* Date Window Selector */}
      <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <Calendar className="w-4 h-4 text-purple-600" />
          <span>Account Insights Window</span>
          {insights?.dateWindow && (
            <span className="text-xs font-normal text-gray-500">
              {insights.dateWindow.mode === "time_range"
                ? `(${insights.dateWindow.since} to ${insights.dateWindow.until})`
                : `(${META_DATE_PRESET_OPTIONS.find((p) => p.value === insights.dateWindow.datePreset)?.label || insights.dateWindow.datePreset})`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={showCustomDates ? "CUSTOM" : datePreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            aria-label="Insights date range"
            className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:border-purple-500"
          >
            {META_DATE_PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            <option value="CUSTOM">Custom Date Range</option>
          </select>

          {showCustomDates && (
            <form onSubmit={handleApplyRange} className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={sinceInput}
                onChange={(e) => setSinceInput(e.target.value)}
                aria-label="Start date"
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700"
              />
              <span className="text-xs text-gray-400">to</span>
              <input
                type="date"
                value={untilInput}
                onChange={(e) => setUntilInput(e.target.value)}
                aria-label="End date"
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors"
              >
                Apply
              </button>
            </form>
          )}
        </div>
      </div>

      {rangeError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
          {rangeError}
        </div>
      )}

      {/* Summary KPI Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[...Array(7)].map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-gray-200/70 bg-white p-4 animate-pulse space-y-2"
            >
              <div className="h-3 w-16 bg-gray-200 rounded" />
              <div className="h-6 w-20 bg-gray-100 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-xs text-red-700">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-gray-200/70 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  {card.label}
                </p>
                <div
                  className={`w-7 h-7 rounded-lg bg-gradient-to-br ${card.color} flex items-center justify-center`}
                >
                  <card.icon className="w-3.5 h-3.5 text-white" />
                </div>
              </div>
              <p className="text-lg font-bold text-gray-900 mt-2">{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Daily Performance Chart */}
      <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-gray-900">
            Daily Performance Trend
          </h3>
          {!loading && insights && !insights.hasData && (
            <span className="text-xs text-gray-500">
              No insights data returned by Meta for this window
            </span>
          )}
        </div>

        {loading ? (
          <div className="h-56 flex items-center justify-center text-gray-400 text-xs gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
            <span>Loading Meta Insights...</span>
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center text-center text-xs text-gray-500 bg-gray-50/70 rounded-xl border border-dashed border-gray-200 px-4">
            <BarChart3 className="w-6 h-6 text-gray-300 mb-2" />
            <p className="font-medium text-gray-700">No daily delivery data returned</p>
            <p className="text-gray-400 mt-0.5">
              When campaigns record spend or impressions in the selected window, daily metrics appear here.
            </p>
          </div>
        ) : (
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="spend"
                  stroke="#7c3aed"
                  strokeWidth={2}
                  name={`Spend (${activeCurrency})`}
                  dot={false}
                />
                <Line
                  yAxisId="right"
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
    </div>
  );
}

