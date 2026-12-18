"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  IndianRupee,
  Eye,
  Filter,
  Info,
  Layers,
  Loader2,
  MousePointerClick,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { useRBAC } from "@/hooks/useRBAC";
import { fetchMarketingAnalyticsSnapshot } from "@/lib/api/marketingAnalyticsApi";
import { validateCustomDateRange } from "@/lib/utils/marketingAttribution";
import {
  MARKETING_METRIC_GLOSSARY,
  type DateRangePreset,
  type MarketingAnalyticsFilters,
  type MarketingAnalyticsSnapshot,
  type MarketingMetricKey,
  type MetricSummaryValue,
} from "@/types/marketingAnalytics";
import type { Campaign } from "@/lib/api/marketingApi";

interface MarketingAnalyticsTabProps {
  campaigns: Campaign[];
}

function formatMoney(value: number | null, currency = "INR"): string {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: value >= 1000 ? 0 : 2,
    }).format(value);
  } catch {
    return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  }
}

function formatCount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  return Math.round(value).toLocaleString("en-US");
}

function formatRoas(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  return `${value.toFixed(2)}x`;
}

function formatMetricDisplay(
  key: MarketingMetricKey,
  metric: MetricSummaryValue,
  currency: string
): string {
  if (metric.value === null) return "Unavailable";
  switch (key) {
    case "spend":
    case "revenue":
    case "cpl":
    case "cpa":
      return formatMoney(metric.value, currency);
    case "roas":
      return formatRoas(metric.value);
    default:
      return formatCount(metric.value);
  }
}

const METRIC_ICONS: Record<MarketingMetricKey, React.ElementType> = {
  spend: IndianRupee,
  impressions: Eye,
  clicks: MousePointerClick,
  leads: Users,
  qualifiedLeads: Target,
  conversions: CheckCircle2,
  revenue: TrendingUp,
  cpl: Activity,
  cpa: Activity,
  roas: Layers,
};

export function MarketingAnalyticsTab({ campaigns }: MarketingAnalyticsTabProps) {
  const { hasAnyPermission, permissionsLoaded } = useRBAC();
  const canViewAnalytics = hasAnyPermission(["marketing.view", "campaigns.view"]);

  const [filters, setFilters] = useState<MarketingAnalyticsFilters>({
    datePreset: "30d",
    channel: "ALL",
    campaignId: "ALL",
  });
  const [customSince, setCustomSince] = useState("");
  const [customUntil, setCustomUntil] = useState("");
  const [dateError, setDateError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MarketingAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportView, setReportView] = useState<"channels" | "campaigns" | "reconciliation">("channels");
  const [showGlossary, setShowGlossary] = useState(false);

  const loadAnalytics = useCallback(async (activeFilters: MarketingAnalyticsFilters) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMarketingAnalyticsSnapshot(activeFilters);
      setSnapshot(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load marketing analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (permissionsLoaded && !canViewAnalytics) {
      setLoading(false);
      return;
    }
    loadAnalytics(filters);
  }, [filters, loadAnalytics, permissionsLoaded, canViewAnalytics]);

  const channelOptions = useMemo(() => {
    const set = new Set<string>();
    campaigns.forEach((c) => {
      if (c.channel) set.add(c.channel);
    });
    snapshot?.channels.forEach((ch) => {
      if (ch.channel) set.add(ch.channel);
    });
    return Array.from(set).sort();
  }, [campaigns, snapshot]);

  const reconciledTotals = useMemo(() => {
    const rows = snapshot?.reconciliation || [];
    return {
      count: rows.length,
      revenue: rows.reduce((sum, r) => sum + (Number.isFinite(r.revenue) ? r.revenue : 0), 0),
    };
  }, [snapshot]);

  const handleDatePresetChange = (preset: DateRangePreset) => {
    setDateError(null);
    if (preset === "custom") {
      setFilters((prev) => ({
        ...prev,
        datePreset: "custom",
        since: customSince || undefined,
        until: customUntil || undefined,
      }));
    } else {
      setFilters((prev) => ({
        ...prev,
        datePreset: preset,
        since: undefined,
        until: undefined,
      }));
    }
  };

  const handleApplyCustomDates = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateCustomDateRange(customSince, customUntil);
    if (validationErr) {
      setDateError(validationErr);
      return;
    }
    setDateError(null);
    setFilters((prev) => ({
      ...prev,
      datePreset: "custom",
      since: customSince || undefined,
      until: customUntil || undefined,
    }));
  };

  const currency = snapshot?.currency || "INR";

  if (permissionsLoaded && !canViewAnalytics) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-start gap-3 text-amber-900">
        <ShieldAlert size={20} className="text-amber-600 shrink-0 mt-0.5" />
        <div className="text-sm space-y-1">
          <p className="font-bold">Access Restricted</p>
          <p className="text-xs text-amber-800">
            You do not have permission (<code>campaigns.view</code> or <code>marketing.view</code>) to view Marketing Analytics &amp; CRM Attribution.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Filter & Data Freshness Bar */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Marketing Analytics &amp; CRM Attribution
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Connects campaign sources and ad spend to deduplicated CRM leads, conversions, and valid linked revenue.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowGlossary((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all"
            >
              <BookOpen size={14} className="text-purple-600" />
              Metric Glossary
              {showGlossary ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            <button
              type="button"
              onClick={() => loadAnalytics(filters)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 transition-all disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
            <Calendar size={14} />
            <span>Date:</span>
          </div>
          {(["7d", "30d", "90d", "all", "custom"] as DateRangePreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleDatePresetChange(preset)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filters.datePreset === preset
                  ? "bg-purple-600 text-white shadow-sm"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {preset === "7d"
                ? "Last 7 Days"
                : preset === "30d"
                  ? "Last 30 Days"
                  : preset === "90d"
                    ? "Last 90 Days"
                    : preset === "all"
                      ? "All Time"
                      : "Custom"}
            </button>
          ))}

          {filters.datePreset === "custom" && (
            <div className="w-full sm:w-auto flex flex-col gap-1.5">
              <form onSubmit={handleApplyCustomDates} className="flex items-center gap-2 flex-wrap">
                <input
                  type="date"
                  value={customSince}
                  onChange={(e) => {
                    setCustomSince(e.target.value);
                    if (dateError) setDateError(null);
                  }}
                  className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white text-gray-700"
                  aria-label="Start date"
                />
                <span className="text-xs text-gray-400">to</span>
                <input
                  type="date"
                  value={customUntil}
                  onChange={(e) => {
                    setCustomUntil(e.target.value);
                    if (dateError) setDateError(null);
                  }}
                  className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white text-gray-700"
                  aria-label="End date"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                >
                  Apply
                </button>
              </form>
              {dateError && (
                <p role="alert" className="text-[11px] font-medium text-red-600">
                  {dateError}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto lg:ml-auto">
            <Filter size={14} className="text-gray-400 hidden sm:inline" />
            <select
              value={filters.channel}
              onChange={(e) => setFilters((prev) => ({ ...prev, channel: e.target.value }))}
              className="w-full sm:w-auto px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-lg bg-white text-gray-700"
              aria-label="Filter by channel"
            >
              <option value="ALL">All Channels</option>
              {channelOptions.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>

            <select
              value={filters.campaignId}
              onChange={(e) => setFilters((prev) => ({ ...prev, campaignId: e.target.value }))}
              className="w-full sm:w-auto px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-lg bg-white text-gray-700 sm:max-w-[200px]"
              aria-label="Filter by campaign"
            >
              <option value="ALL">All Campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Data Freshness Indicators */}
        {snapshot && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 mr-1">
              <Clock size={12} /> Data Freshness:
            </span>
            {snapshot.freshness.map((src) => (
              <span
                key={src.id}
                title={src.note || (src.lastSyncedAt ? `Synced ${new Date(src.lastSyncedAt).toLocaleString()}` : "Unavailable")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                  src.status === "live"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : src.status === "partial"
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-gray-50 text-gray-600 border-gray-200"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    src.status === "live"
                      ? "bg-emerald-500"
                      : src.status === "partial"
                        ? "bg-amber-500"
                        : "bg-gray-400"
                  }`}
                />
                {src.label}: {src.status === "unavailable" ? "Unavailable" : `${src.recordCount} records`}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible MVP Metric Glossary */}
      {showGlossary && (
        <div className="bg-white rounded-2xl border border-purple-100 shadow-sm p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
            <BookOpen size={16} className="text-purple-600" />
            MVP Metric Glossary &amp; Attribution Rules
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {MARKETING_METRIC_GLOSSARY.map((item) => (
              <div
                key={item.key}
                className="p-3 rounded-xl bg-gray-50/80 border border-gray-100 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900">{item.label}</span>
                  <span className="text-[11px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                    {item.source}
                  </span>
                </div>
                <p className="text-gray-600">{item.description}</p>
                <p className="text-[11px] text-gray-500 font-mono">Formula: {item.formula}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadAnalytics(filters)}
            className="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 text-xs font-semibold transition-all"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !snapshot && (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 flex flex-col items-center justify-center gap-3 text-gray-500">
          <Loader2 size={28} className="animate-spin text-purple-600" />
          <p className="text-sm font-medium">Aggregating Campaigns, CRM Leads, Deals &amp; Revenue…</p>
        </div>
      )}

      {snapshot && (
        <>
          {/* Platform Limitations Notice */}
          {snapshot.platformLimitations.length > 0 && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Info size={14} className="text-amber-600" />
                Platform &amp; Data Availability Notes
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                {snapshot.platformLimitations.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 10 MVP Metric KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {MARKETING_METRIC_GLOSSARY.map((item) => {
              const metric = snapshot.overview[item.key];
              const Icon = METRIC_ICONS[item.key];
              const isUnavailable = metric.availability === "unavailable";
              return (
                <div
                  key={item.key}
                  title={metric.reason || item.formula}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col justify-between gap-2 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-500 truncate">
                      {item.shortLabel}
                    </span>
                    <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <Icon size={14} />
                    </div>
                  </div>
                  <div
                    className={`text-xl font-bold truncate ${
                      isUnavailable ? "text-gray-400 text-base" : "text-gray-900"
                    }`}
                  >
                    {formatMetricDisplay(item.key, metric, currency)}
                  </div>
                  {item.key === "revenue" && snapshot.revenueBreakdown ? (
                    <p className="text-[11px] text-gray-500 leading-tight">
                      Paid Invoices: {formatMoney(snapshot.revenueBreakdown.invoicedPaidRevenue, currency)} · WON Deals: {formatMoney(snapshot.revenueBreakdown.wonDealRevenue, currency)}
                    </p>
                  ) : metric.reason ? (
                    <p className="text-[11px] text-gray-400 leading-tight">{metric.reason}</p>
                  ) : (
                    <p className="text-[11px] text-emerald-600 font-medium">Verified from source</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Edge Case Audit Strip */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-gray-700">Attribution Edge Cases Tracked:</span>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Missing UTM: <strong>{snapshot.edgeCases.missingUtmCount}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Duplicates Removed: <strong>{snapshot.edgeCases.duplicateLeadsRemoved}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Offline Conversions: <strong>{snapshot.edgeCases.offlineConversionsCount}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Delayed Revenue: <strong>{snapshot.edgeCases.delayedRevenueCount}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Unlinked Leads: <strong>{snapshot.edgeCases.unlinkedCampaignsCount}</strong>
              </span>
            </div>
          </div>

          {/* Report View Switcher + Tables */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: "channels", label: `By Channel (${snapshot.channels.length})` },
                    { id: "campaigns", label: `By Campaign (${snapshot.campaigns.length})` },
                    {
                      id: "reconciliation",
                      label: `Source Reconciliation (${snapshot.reconciliation.length})`,
                    },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setReportView(v.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                      reportView === v.id
                        ? "bg-purple-600 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-gray-400">
                Updated {new Date(snapshot.generatedAt).toLocaleTimeString()}
              </span>
            </div>

            {reportView === "channels" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50/80 text-gray-500 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-semibold">Channel</th>
                      <th className="py-3 px-4 font-semibold text-right">Spend</th>
                      <th className="py-3 px-4 font-semibold text-right">Impr.</th>
                      <th className="py-3 px-4 font-semibold text-right">Clicks</th>
                      <th className="py-3 px-4 font-semibold text-right">Leads</th>
                      <th className="py-3 px-4 font-semibold text-right">Qualified</th>
                      <th className="py-3 px-4 font-semibold text-right">Conv.</th>
                      <th className="py-3 px-4 font-semibold text-right">Revenue</th>
                      <th className="py-3 px-4 font-semibold text-right">CPL</th>
                      <th className="py-3 px-4 font-semibold text-right">CPA</th>
                      <th className="py-3 px-4 font-semibold text-right">ROAS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {snapshot.channels.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-gray-400">
                          No channel records match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      snapshot.channels.map((row) => (
                        <tr key={row.channel} className="hover:bg-gray-50/70">
                          <td className="py-3 px-4 font-semibold text-gray-900">{row.channel}</td>
                          <td className="py-3 px-4 text-right text-gray-700">
                            {formatMoney(row.spend, currency)}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-500">
                            {formatCount(row.impressions)}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-500">
                            {formatCount(row.clicks)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {row.leads}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-700">
                            {row.qualifiedLeads}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                            {row.conversions}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {formatMoney(row.revenue, currency)}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-600">
                            {formatMoney(row.cpl, currency)}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-600">
                            {formatMoney(row.cpa, currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-purple-700">
                            {formatRoas(row.roas)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportView === "campaigns" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50/80 text-gray-500 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-semibold">Campaign</th>
                      <th className="py-3 px-4 font-semibold">Channel</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Spend</th>
                      <th className="py-3 px-4 font-semibold text-right">Leads</th>
                      <th className="py-3 px-4 font-semibold text-right">Qualified</th>
                      <th className="py-3 px-4 font-semibold text-right">Conv.</th>
                      <th className="py-3 px-4 font-semibold text-right">Revenue</th>
                      <th className="py-3 px-4 font-semibold text-right">CPL</th>
                      <th className="py-3 px-4 font-semibold text-right">ROAS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {snapshot.campaigns.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-gray-400">
                          No campaign attribution records found.
                        </td>
                      </tr>
                    ) : (
                      snapshot.campaigns.map((row) => (
                        <tr key={row.campaignId} className="hover:bg-gray-50/70">
                          <td className="py-3 px-4 font-semibold text-gray-900">
                            {row.campaignName}
                            {row.isUnlinked && (
                              <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800">
                                Unlinked
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-gray-600">{row.channel}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-700">
                              {row.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right text-gray-700">
                            {formatMoney(row.spend, currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {row.leads}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-700">
                            {row.qualifiedLeads}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                            {row.conversions}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {formatMoney(row.revenue, currency)}
                          </td>
                          <td className="py-3 px-4 text-right text-gray-600">
                            {formatMoney(row.cpl, currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-purple-700">
                            {formatRoas(row.roas)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {reportView === "reconciliation" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50/80 text-gray-500 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-semibold">Lead / Contact</th>
                      <th className="py-3 px-4 font-semibold">Source / Medium</th>
                      <th className="py-3 px-4 font-semibold">Campaign</th>
                      <th className="py-3 px-4 font-semibold">Stage</th>
                      <th className="py-3 px-4 font-semibold">Flags</th>
                      <th className="py-3 px-4 font-semibold text-right">Attributed Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {snapshot.reconciliation.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-gray-400">
                          No source CRM records match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      snapshot.reconciliation.map((rec) => (
                        <tr key={rec.id} className="hover:bg-gray-50/70">
                          <td className="py-3 px-4 font-semibold text-gray-900">
                            {rec.leadName}
                            {rec.dealName && (
                              <span className="block text-[11px] font-normal text-gray-500">
                                Deal: {rec.dealName}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-gray-600">
                            {rec.source} / {rec.medium}
                          </td>
                          <td className="py-3 px-4 text-gray-700">{rec.campaignName}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700">
                              {rec.dealStage || rec.leadStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 space-x-1">
                            {rec.isUnattributed && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-100 text-gray-600">
                                Missing UTM
                              </span>
                            )}
                            {rec.isOfflineConversion && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700">
                                Offline
                              </span>
                            )}
                            {rec.isDelayedRevenue && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-50 text-amber-700">
                                Delayed Rev.
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-gray-900">
                            {formatMoney(rec.revenue, rec.currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {snapshot.reconciliation.length > 0 && (
                    <tfoot>
                      <tr className="bg-gray-50/90 border-t border-gray-200 font-bold text-gray-900">
                        <td colSpan={5} className="py-3 px-4 text-right">
                          Reconciled Total ({reconciledTotals.count} source record{reconciledTotals.count === 1 ? "" : "s"}):
                        </td>
                        <td className="py-3 px-4 text-right">
                          {formatMoney(reconciledTotals.revenue, currency)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
