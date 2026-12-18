"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  IndianRupee,
  Layers,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Campaign,
  getMarketingChannelAnalytics,
  getMarketingConversions,
  getMarketingLeads,
  getMarketingSpend,
  MarketingChannelMetric,
  MarketingContextData,
  MarketingConversionsResponse,
  MarketingLeadsResponse,
  MarketingSpendResponse,
} from "@/lib/api/marketingApi";
import {
  extractMarketingConnections,
  formatCurrencyAmount,
  formatSpendResponseTotals,
  getConnectionAttentionItems,
  isMarketingEmptyState,
  NormalizedMarketingError,
  normalizeMarketingApiError,
  summarizeCampaignsForOverview,
} from "@/lib/utils/marketingOverview";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

interface SectionState<T> {
  loading: boolean;
  data: T | null;
  error: NormalizedMarketingError | null;
}

interface MarketingOverviewPanelProps {
  campaigns: Campaign[];
  campaignsLoading: boolean;
  campaignsError: string | null;
  marketingContext: MarketingContextData | null;
  contextLoading: boolean;
  contextError: NormalizedMarketingError | null;
  onSwitchToCampaigns: () => void;
  onSwitchToMetaAds: () => void;
}

export const MarketingOverviewPanel: React.FC<MarketingOverviewPanelProps> = ({
  campaigns,
  campaignsLoading,
  campaignsError,
  marketingContext,
  contextLoading,
  contextError,
  onSwitchToCampaigns,
  onSwitchToMetaAds,
}) => {
  const [spendState, setSpendState] = useState<SectionState<MarketingSpendResponse>>({
    loading: true,
    data: null,
    error: null,
  });
  const [leadsState, setLeadsState] = useState<SectionState<MarketingLeadsResponse>>({
    loading: true,
    data: null,
    error: null,
  });
  const [conversionsState, setConversionsState] =
    useState<SectionState<MarketingConversionsResponse>>({
      loading: true,
      data: null,
      error: null,
    });
  const [channelsState, setChannelsState] = useState<
    SectionState<MarketingChannelMetric[]>
  >({
    loading: true,
    data: null,
    error: null,
  });

  const canViewCampaigns =
    marketingContext?.capabilities?.viewCampaigns ?? true;

  const loadOverviewData = useCallback(async () => {
    if (!canViewCampaigns) {
      const forbiddenErr: NormalizedMarketingError = {
        kind: "FORBIDDEN",
        code: "FORBIDDEN",
        statusCode: 403,
        message: "You do not have campaign reporting permission (campaigns.view).",
      };
      setSpendState({ loading: false, data: null, error: forbiddenErr });
      setLeadsState({ loading: false, data: null, error: forbiddenErr });
      setConversionsState({ loading: false, data: null, error: forbiddenErr });
      setChannelsState({ loading: false, data: null, error: forbiddenErr });
      return;
    }

    setSpendState((s) => ({ ...s, loading: true, error: null }));
    setLeadsState((s) => ({ ...s, loading: true, error: null }));
    setConversionsState((s) => ({ ...s, loading: true, error: null }));
    setChannelsState((s) => ({ ...s, loading: true, error: null }));

    const [spendRes, leadsRes, conversionsRes, channelsRes] =
      await Promise.allSettled([
        getMarketingSpend({ page: 1, limit: 10 }),
        getMarketingLeads({ page: 1, limit: 8 }),
        getMarketingConversions({ page: 1, limit: 8 }),
        getMarketingChannelAnalytics(),
      ]);

    if (spendRes.status === "fulfilled") {
      setSpendState({ loading: false, data: spendRes.value, error: null });
    } else {
      setSpendState({
        loading: false,
        data: null,
        error: normalizeMarketingApiError(spendRes.reason),
      });
    }

    if (leadsRes.status === "fulfilled") {
      setLeadsState({ loading: false, data: leadsRes.value, error: null });
    } else {
      setLeadsState({
        loading: false,
        data: null,
        error: normalizeMarketingApiError(leadsRes.reason),
      });
    }

    if (conversionsRes.status === "fulfilled") {
      setConversionsState({
        loading: false,
        data: conversionsRes.value,
        error: null,
      });
    } else {
      setConversionsState({
        loading: false,
        data: null,
        error: normalizeMarketingApiError(conversionsRes.reason),
      });
    }

    if (channelsRes.status === "fulfilled") {
      setChannelsState({ loading: false, data: channelsRes.value, error: null });
    } else {
      setChannelsState({
        loading: false,
        data: null,
        error: normalizeMarketingApiError(channelsRes.reason),
      });
    }
  }, [canViewCampaigns]);

  useEffect(() => {
    if (!contextLoading) {
      loadOverviewData();
    }
  }, [contextLoading, loadOverviewData]);

  const campaignSummary = useMemo(
    () => summarizeCampaignsForOverview(campaigns),
    [campaigns]
  );

  const spendTotals = useMemo(
    () => formatSpendResponseTotals(spendState.data?.summary),
    [spendState.data]
  );

  const attentionConnections = useMemo(
    () =>
      getConnectionAttentionItems(extractMarketingConnections(marketingContext)),
    [marketingContext]
  );

  const orgCurrency = marketingContext?.settings?.currency || "INR";

  const isRefreshing =
    spendState.loading ||
    leadsState.loading ||
    conversionsState.loading ||
    channelsState.loading;

  return (
    <section className="space-y-6" aria-label="Marketing Overview">
      {/* Header & Refresh */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Marketing Overview
          </h2>
          <p className="text-xs text-gray-500">
            Live summary across campaigns, spend by currency, attributed CRM leads, and conversions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {marketingContext?.settings?.currency && (
            <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold">
              Org Currency: {marketingContext.settings.currency}
            </span>
          )}
          <button
            type="button"
            onClick={loadOverviewData}
            disabled={isRefreshing || contextLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={13}
              className={isRefreshing ? "animate-spin" : ""}
            />
            Refresh Overview
          </button>
        </div>
      </div>

      {/* Context / Connection Attention Banners */}
      {contextError && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5"
        >
          <AlertTriangle size={16} className="shrink-0 text-amber-600" />
          <span>
            Marketing context could not be loaded ({contextError.code}):{" "}
            {contextError.message}
          </span>
        </div>
      )}

      {attentionConnections.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {attentionConnections.map((conn) => {
            const isReauth =
              conn.state === "REAUTH_REQUIRED" || conn.state === "ERROR";
            return (
              <div
                key={conn.provider}
                role="status"
                className={`rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 ${
                  isReauth
                    ? "border-red-200 bg-red-50/70 text-red-900"
                    : "border-amber-200 bg-amber-50/70 text-amber-900"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    size={16}
                    className={`mt-0.5 shrink-0 ${
                      isReauth ? "text-red-600" : "text-amber-600"
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold">
                      {conn.name || conn.provider} —{" "}
                      {conn.state.replace(/_/g, " ")}
                    </p>
                    <p className="text-xs opacity-85 mt-0.5">
                      {conn.reauthReason ||
                        conn.lastError ||
                        (conn.state === "NOT_CONNECTED"
                          ? "Not connected yet. Connect in Integrations or Meta Ads to sync live metrics."
                          : "Connection requires attention.")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {conn.provider === "META_ADS" ? (
                    <button
                      type="button"
                      onClick={onSwitchToMetaAds}
                      className="text-xs font-semibold underline hover:opacity-80"
                    >
                      Open Meta Ads
                    </button>
                  ) : (
                    <Link
                      href="/integrations"
                      className="text-xs font-semibold underline hover:opacity-80"
                    >
                      Integrations
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Campaign Summary */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Campaigns
              </p>
              {campaignsLoading ? (
                <div className="mt-2 w-24">
                  <Skeleton variant="text" count={1} />
                </div>
              ) : campaignsError ? (
                <p className="text-sm font-semibold text-red-600 mt-1">
                  Unavailable
                </p>
              ) : (
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {campaignSummary.total}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-sm">
              <Layers size={18} className="text-white" />
            </div>
          </div>
          {!campaignsLoading && !campaignsError && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-600">
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                {campaignSummary.active} Active
              </span>
              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-medium">
                {campaignSummary.draft} Draft
              </span>
              <button
                type="button"
                onClick={onSwitchToCampaigns}
                className="ml-auto inline-flex items-center gap-0.5 text-purple-700 font-semibold hover:underline"
              >
                Manage <ArrowUpRight size={12} />
              </button>
            </div>
          )}
        </div>

        {/* 2. Spend Summary (Per-Currency, Never Summed) */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Recorded Spend
              </p>
              {spendState.loading ? (
                <div className="mt-2 w-28">
                  <Skeleton variant="text" count={1} />
                </div>
              ) : spendState.error ? (
                <p className="text-sm font-semibold text-amber-700 mt-1">
                  Unavailable
                </p>
              ) : spendTotals.length === 0 ? (
                <p className="text-sm font-semibold text-gray-500 mt-1">
                  No spend recorded
                </p>
              ) : (
                <div className="mt-1 space-y-0.5">
                  {spendTotals.map((t) => (
                    <p
                      key={t.currency}
                      className="text-xl font-bold text-gray-900"
                    >
                      {t.formatted}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-600 flex items-center justify-center shadow-sm">
              <IndianRupee size={18} className="text-white" />
            </div>
          </div>
          {!spendState.loading && !spendState.error && (
            <p className="mt-3 text-xs text-gray-500">
              {spendTotals.length > 1
                ? "Shown per currency (not combined)"
                : spendTotals.length === 1 && spendTotals[0].entries !== null
                ? `${spendTotals[0].entries} spend ${
                    spendTotals[0].entries === 1 ? "entry" : "entries"
                  }`
                : spendTotals.length === 1
                ? "Verified spend total"
                : "Empty state (200 OK)"}
            </p>
          )}
          {spendState.error && (
            <p className="mt-2 text-xs text-red-600">{spendState.error.message}</p>
          )}
        </div>

        {/* 3. Attributed Leads Summary */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Marketing Leads
              </p>
              {leadsState.loading ? (
                <div className="mt-2 w-24">
                  <Skeleton variant="text" count={1} />
                </div>
              ) : leadsState.error ? (
                <p className="text-sm font-semibold text-amber-700 mt-1">
                  Unavailable
                </p>
              ) : (
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {leadsState.data?.summary?.leads ?? "—"}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
              <Users size={18} className="text-white" />
            </div>
          </div>
          {!leadsState.loading && !leadsState.error && leadsState.data?.summary && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-600">
              <span>{leadsState.data.summary.qualified} Qualified</span>
              <span>•</span>
              <span>{leadsState.data.summary.attributed} Attributed</span>
            </div>
          )}
          {leadsState.error && (
            <p className="mt-2 text-xs text-red-600">{leadsState.error.message}</p>
          )}
        </div>

        {/* 4. Conversions & Attributed Revenue */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Conversions & Revenue
              </p>
              {conversionsState.loading ? (
                <div className="mt-2 w-28">
                  <Skeleton variant="text" count={1} />
                </div>
              ) : conversionsState.error ? (
                <p className="text-sm font-semibold text-amber-700 mt-1">
                  Unavailable
                </p>
              ) : (
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {conversionsState.data?.summary?.conversions ?? "—"}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-sm">
              <TrendingUp size={18} className="text-white" />
            </div>
          </div>
          {!conversionsState.loading &&
            !conversionsState.error &&
            conversionsState.data?.summary && (
              <p className="mt-3 text-xs font-medium text-gray-700">
                Revenue:{" "}
                {formatCurrencyAmount(
                  conversionsState.data.summary.revenue,
                  orgCurrency
                )}
              </p>
            )}
          {conversionsState.error && (
            <p className="mt-2 text-xs text-red-600">
              {conversionsState.error.message}
            </p>
          )}
        </div>
      </div>

      {/* Detailed Panels: Channel Summary + Attributed Leads / Conversions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Channel Summary */}
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 size={18} className="text-purple-600" />
              <h3 className="text-sm font-bold text-gray-900">
                Channel Summary
              </h3>
            </div>
            <span className="text-[11px] font-medium text-gray-500">
              {channelsState.data && channelsState.data.length > 0
                ? "GET /marketing/analytics/channels"
                : "From verified campaigns"}
            </span>
          </div>

          {channelsState.loading || campaignsLoading ? (
            <Skeleton variant="table" count={1} />
          ) : channelsState.data && channelsState.data.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500">
                    <th className="py-2 pr-3 font-semibold">Channel</th>
                    <th className="py-2 px-3 font-semibold">Campaigns</th>
                    <th className="py-2 px-3 font-semibold">Leads</th>
                    <th className="py-2 pl-3 font-semibold">Conversions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {channelsState.data.map((row) => (
                    <tr key={row.channel}>
                      <td className="py-2.5 pr-3 font-semibold text-gray-900">
                        {row.channel}
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">
                        {row.campaigns ?? "—"}
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">
                        {row.leads ?? "—"}
                      </td>
                      <td className="py-2.5 pl-3 text-gray-600">
                        {row.conversions ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : campaignSummary.byChannel.length > 0 ? (
            <div className="space-y-2.5">
              {channelsState.error && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Channel analytics endpoint unavailable ({channelsState.error.code}). Showing verified campaign channel distribution:
                </p>
              )}
              {campaignSummary.byChannel.map((item) => (
                <div
                  key={item.channel}
                  className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5"
                >
                  <span className="text-xs font-semibold text-gray-800">
                    {item.channel}
                  </span>
                  <span className="text-xs font-medium text-gray-600">
                    {item.count} {item.count === 1 ? "campaign" : "campaigns"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No channel activity yet"
              description="Create a campaign or record spend to see channel distribution."
              className="py-8"
            />
          )}
        </div>

        {/* Recent Attributed Leads & Conversions */}
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <h3 className="text-sm font-bold text-gray-900">
                Attributed Leads & Conversions
              </h3>
            </div>
            {marketingContext?.capabilities?.viewLeadContacts === false && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px] font-medium">
                <ShieldAlert size={11} /> Contacts redacted
              </span>
            )}
          </div>

          {leadsState.loading ? (
            <Skeleton variant="table" count={1} />
          ) : leadsState.error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              {leadsState.error.message}
            </div>
          ) : isMarketingEmptyState(leadsState.data?.meta) ||
            (leadsState.data?.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Users}
              title="No attributed leads yet"
              description="Leads attributed to marketing campaigns or UTM sources will appear here."
              className="py-8"
            />
          ) : (
            <div className="space-y-2.5">
              {leadsState.data!.data.slice(0, 5).map((lead) => (
                <div
                  key={lead.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-900 truncate">
                      {lead.contactRedacted
                        ? `Lead #${lead.id.slice(0, 8)} (Contact Redacted)`
                        : lead.name || lead.email || `Lead #${lead.id.slice(0, 8)}`}
                    </p>
                    <p className="text-[11px] text-gray-500 truncate">
                      {lead.campaign?.name || lead.channel || lead.source || "Direct"} •{" "}
                      {lead.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {lead.isConverted ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                        Converted
                      </span>
                    ) : lead.isQualified ? (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold">
                        Qualified
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[11px] font-medium">
                        {lead.isAttributed ? "Attributed" : "Unattributed"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
