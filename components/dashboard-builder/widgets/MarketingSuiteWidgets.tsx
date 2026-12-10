"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Bot,
  FileEdit,
  Megaphone,
  RefreshCw,
  ServerOff,
  Share2,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { useRBAC } from "@/hooks/useRBAC";
import {
  fetchAiStudioSocialWidget,
  fetchMarketingAttributionWidget,
  fetchMetaAdsSpendWidget,
  MARKETING_WIDGET_ENDPOINTS,
} from "@/lib/api/marketingWidgetApi";
import {
  AiStudioSocialWidgetData,
  MarketingAttributionWidgetData,
  MetaAdsSpendWidgetData,
  NormalizedWidgetError,
  normalizeWidgetFetchError,
} from "@/lib/utils/marketingWidgetHelpers";

interface WidgetProps {
  isPreview?: boolean;
  onForbidden?: () => void;
}

function formatMoney(amount: number, currency: string = "USD"): string {
  const symbol = currency === "INR" ? "₹" : "$";
  const rounded = Math.round(Number(amount) || 0);
  return `${symbol}${rounded.toLocaleString(currency === "INR" ? "en-IN" : "en-US")}`;
}

function useMarketingWidgetState<T>(
  fetcher: () => Promise<T>,
  endpoint: string,
  requiredPermissions: string[],
  onForbidden?: () => void
) {
  const { hasAnyPermission, permissionsLoaded, isAdmin } = useRBAC();
  const canView = isAdmin || hasAnyPermission(requiredPermissions);

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<NormalizedWidgetError | null>(null);

  useEffect(() => {
    if (permissionsLoaded && !canView) {
      onForbidden?.();
    }
  }, [permissionsLoaded, canView, onForbidden]);

  const load = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetcher();
      setData(res);
    } catch (err) {
      const normalized = normalizeWidgetFetchError(err, endpoint);
      if (normalized.kind === "FORBIDDEN") {
        onForbidden?.();
      }
      setError(normalized);
    } finally {
      setLoading(false);
    }
  }, [canView, endpoint, fetcher, onForbidden]);

  useEffect(() => {
    if (permissionsLoaded) {
      load();
    }
  }, [permissionsLoaded, load]);

  return { canView, data, loading, error, refetch: load };
}

const WidgetLoadingSkeleton: React.FC = () => (
  <div className="h-full flex flex-col gap-2.5 animate-pulse p-1">
    <div className="grid grid-cols-2 gap-2">
      <div className="h-14 bg-gray-100 rounded-xl" />
      <div className="h-14 bg-gray-100 rounded-xl" />
    </div>
    <div className="flex-1 bg-gray-50 rounded-xl min-h-[56px]" />
    <div className="h-6 w-2/3 bg-gray-100 rounded-lg" />
  </div>
);

const WidgetUnreachableView: React.FC<{
  error: NormalizedWidgetError;
  onRetry: () => void;
  primaryHref: string;
  primaryLabel: string;
}> = ({ error, onRetry, primaryHref, primaryLabel }) => {
  const isUnreachable = error.kind === "ENDPOINT_UNREACHABLE";

  return (
    <div className="h-full flex flex-col items-center justify-center text-center gap-2.5 p-3 rounded-xl bg-gray-50/70 border border-dashed border-gray-200">
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center ${
          isUnreachable
            ? "bg-amber-50 text-amber-600 border border-amber-200"
            : "bg-red-50 text-red-500 border border-red-200"
        }`}
      >
        {isUnreachable ? <ServerOff size={17} /> : <AlertCircle size={17} />}
      </div>

      <div className="space-y-1 max-w-[260px]">
        <p className="text-xs font-bold text-gray-800">{error.title}</p>
        <p className="text-[11px] text-gray-500 leading-snug">{error.message}</p>
        <p className="text-[10px] font-mono text-gray-400 bg-white border border-gray-200 rounded-md px-2 py-0.5 truncate">
          GET {error.endpoint}
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap justify-center pt-0.5">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <RefreshCw size={11} /> Retry
        </button>
        <Link
          href={primaryHref}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
        >
          {primaryLabel} <ArrowUpRight size={11} />
        </Link>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. Meta Ads Manager & Ad Sets + Marketing Foundation Guardrails & Spend
// ─────────────────────────────────────────────────────────────────────────────

export function MetaAdsSpendGuardrailsWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } =
    useMarketingWidgetState<MetaAdsSpendWidgetData>(
      fetchMetaAdsSpendWidget,
      MARKETING_WIDGET_ENDPOINTS.META_ADS_SPEND,
      ["marketing.view", "campaigns.view"],
      onForbidden
    );

  if (!canView || error?.kind === "FORBIDDEN") return null;
  if (loading) return <WidgetLoadingSkeleton />;
  if (error) {
    return (
      <WidgetUnreachableView
        error={error}
        onRetry={refetch}
        primaryHref="/marketing?tab=meta-ads"
        primaryLabel="Open Meta Ads"
      />
    );
  }
  if (!data) return null;

  const capPct =
    data.monthlySpendCap && data.monthlySpendCap > 0
      ? Math.min(100, Math.round((data.monthlySpendUsed / data.monthlySpendCap) * 100))
      : null;

  const guardrailBadge: Record<
    MetaAdsSpendWidgetData["guardrailStatus"],
    { label: string; cls: string }
  > = {
    OK: { label: "Within Cap", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    NEAR_LIMIT: { label: "Near Cap", cls: "bg-amber-50 text-amber-800 border-amber-200" },
    EXCEEDED: { label: "Cap Exceeded", cls: "bg-red-50 text-red-700 border-red-200" },
    NOT_CONFIGURED: { label: "No Cap Set", cls: "bg-gray-100 text-gray-600 border-gray-200" },
  };
  const badge = guardrailBadge[data.guardrailStatus];

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 overflow-hidden">
      {/* Connection & Guardrail Status */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
            data.metaConnected
              ? "bg-blue-50 text-blue-700 border-blue-200"
              : "bg-gray-100 text-gray-600 border-gray-200"
          }`}
        >
          {data.metaConnected ? <Megaphone size={10} /> : <WifiOff size={10} />}
          {data.metaConnected
            ? data.adAccountName || "Meta Ads Connected"
            : "Meta Not Connected"}
        </span>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.cls}`}
        >
          <ShieldCheck size={10} />
          {badge.label}
        </span>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.activeCampaigns}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Active Ads</p>
        </div>
        <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.activeAdSets}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Ad Sets</p>
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200/70 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.draftCampaigns}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Drafts</p>
        </div>
      </div>

      {/* Spend Guardrail Bar */}
      <div className="rounded-xl bg-gray-50 border border-gray-100 p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-gray-700">Monthly Spend</span>
          <span className="font-bold text-gray-900">
            {formatMoney(data.monthlySpendUsed, data.currency)}
            {data.monthlySpendCap
              ? ` / ${formatMoney(data.monthlySpendCap, data.currency)}`
              : ""}
          </span>
        </div>
        {capPct !== null ? (
          <div className="w-full h-1.5 rounded-full bg-gray-200 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                data.guardrailStatus === "EXCEEDED"
                  ? "bg-red-500"
                  : data.guardrailStatus === "NEAR_LIMIT"
                  ? "bg-amber-500"
                  : "bg-indigo-600"
              }`}
              style={{ width: `${capPct}%` }}
            />
          </div>
        ) : (
          <p className="text-[10px] text-gray-400">
            Meta Spend: {formatMoney(data.metaSpend, data.currency)}
          </p>
        )}
      </div>

      {/* Quick Actions */}
      <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
        <Link
          href="/marketing?tab=meta-ads"
          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
        >
          Meta Ads Manager <ArrowUpRight size={11} />
        </Link>
        <Link
          href="/marketing?tab=settings"
          className="inline-flex items-center gap-1 font-semibold text-gray-600 hover:text-gray-900"
        >
          Spend Guardrails <ArrowUpRight size={11} />
        </Link>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. AI Marketing Assistant + AI Content Studio + Social Workspace & Drafts
// ─────────────────────────────────────────────────────────────────────────────

export function AiStudioSocialWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } =
    useMarketingWidgetState<AiStudioSocialWidgetData>(
      fetchAiStudioSocialWidget,
      MARKETING_WIDGET_ENDPOINTS.AI_STUDIO_SOCIAL,
      ["marketing.view", "campaigns.view", "ai_copilot.access"],
      onForbidden
    );

  if (!canView || error?.kind === "FORBIDDEN") return null;
  if (loading) return <WidgetLoadingSkeleton />;
  if (error) {
    return (
      <WidgetUnreachableView
        error={error}
        onRetry={refetch}
        primaryHref="/marketing?tab=studio"
        primaryLabel="Open AI Studio"
      />
    );
  }
  if (!data) return null;

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 overflow-hidden">
      {/* AI Credits + Social Connections */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
          <Sparkles size={10} />
          AI Credits: {data.aiCreditsRemaining}/{data.aiCreditsLimit}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
          <Share2 size={10} />
          {data.connectedSocialAccounts} Social Connected
        </span>
      </div>

      {/* Counts Grid */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-purple-50/70 border border-purple-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.studioVariationsCount}
          </p>
          <p className="text-[10px] text-gray-500 truncate">AI Variations</p>
        </div>
        <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.socialDraftsCount}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Social Drafts</p>
        </div>
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.socialScheduledCount}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Scheduled</p>
        </div>
      </div>

      {/* Recent Drafts Preview */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
        {data.recentDrafts.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-xl bg-gray-50 border border-gray-100 p-2 text-center">
            <p className="text-[11px] text-gray-400">
              No social drafts yet. Generate copy in AI Content Studio.
            </p>
          </div>
        ) : (
          data.recentDrafts.slice(0, 2).map((draft) => (
            <div
              key={draft.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-gray-50 border border-gray-100 text-[11px]"
            >
              <span className="font-semibold text-gray-800 truncate">
                {draft.title}
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-white border border-gray-200 text-[10px] font-medium text-gray-600 shrink-0">
                {draft.platform}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Quick Launch Links */}
      <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap pt-0.5">
        <Link
          href="/marketing?tab=assistant"
          className="inline-flex items-center gap-1 font-semibold text-purple-600 hover:underline"
        >
          <Bot size={11} /> Assistant
        </Link>
        <Link
          href="/marketing?tab=studio"
          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
        >
          <Sparkles size={11} /> Content Studio
        </Link>
        <Link
          href="/marketing?tab=drafts"
          className="inline-flex items-center gap-1 font-semibold text-gray-600 hover:text-gray-900"
        >
          <FileEdit size={11} /> Social & Drafts
        </Link>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Marketing Analytics & CRM Attribution
// ─────────────────────────────────────────────────────────────────────────────

export function MarketingAttributionWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } =
    useMarketingWidgetState<MarketingAttributionWidgetData>(
      fetchMarketingAttributionWidget,
      MARKETING_WIDGET_ENDPOINTS.ATTRIBUTION_ANALYTICS,
      ["marketing.view", "campaigns.view", "analytics.view"],
      onForbidden
    );

  if (!canView || error?.kind === "FORBIDDEN") return null;
  if (loading) return <WidgetLoadingSkeleton />;
  if (error) {
    return (
      <WidgetUnreachableView
        error={error}
        onRetry={refetch}
        primaryHref="/marketing?tab=analytics"
        primaryLabel="Open Attribution"
      />
    );
  }
  if (!data) return null;

  const maxRev = Math.max(
    1,
    ...data.topChannels.map((c) => Math.max(c.revenue, c.spend))
  );

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 overflow-hidden">
      {/* Period + Freshness */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-gray-500">
          {data.periodLabel}
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
            data.freshnessStatus === "LIVE"
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-amber-50 text-amber-700 border-amber-200"
          }`}
        >
          {data.freshnessStatus}
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {formatMoney(data.attributedRevenue, data.currency)}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Attributed Rev</p>
        </div>
        <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.blendedRoi !== null ? `${data.blendedRoi.toFixed(2)}x` : "—"}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Blended ROI</p>
        </div>
        <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-2 text-center">
          <p className="text-sm font-extrabold text-gray-900">
            {data.attributedLeads} / {data.convertedDeals}
          </p>
          <p className="text-[10px] text-gray-500 truncate">Leads / Won</p>
        </div>
      </div>

      {/* Top Channel Breakdown */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
        {data.topChannels.length === 0 ? (
          <div className="h-full flex items-center justify-center rounded-xl bg-gray-50 border border-gray-100 p-2 text-center">
            <p className="text-[11px] text-gray-400">
              No attributed channel data for this period yet.
            </p>
          </div>
        ) : (
          data.topChannels.slice(0, 3).map((ch) => {
            const widthPct = Math.max(8, Math.round((ch.revenue / maxRev) * 100));
            return (
              <div key={ch.channel} className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-gray-700 truncate">
                    {ch.channel}
                  </span>
                  <span className="text-gray-600 font-medium">
                    {formatMoney(ch.revenue, data.currency)} ({ch.leads} leads)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer link */}
      <div className="flex items-center justify-between text-[11px] pt-0.5">
        <span className="text-gray-500">
          Spend: {formatMoney(data.totalMarketingSpend, data.currency)}
        </span>
        <Link
          href="/marketing?tab=analytics"
          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
        >
          <BarChart3 size={11} /> Full Attribution <ArrowUpRight size={11} />
        </Link>
      </div>
    </div>
  );
}
