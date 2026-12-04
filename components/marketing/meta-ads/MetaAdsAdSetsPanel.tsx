"use client";

import React from "react";
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Info,
  Layers,
  PauseCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import type {
  MetaAdSet,
  MetaAdSetParentCampaignSummary,
  MetaCampaign,
  MetaPaginationCursor,
} from "@/types/metaAds";
import {
  META_STATUS_FILTER_OPTIONS,
  formatAdSetAudienceSummary,
  formatAdSetOptimizationLabel,
  formatAdSetPlacementsSummary,
  formatMetaBudgetLabel,
  formatMetaCurrency,
  formatMetaDate,
  formatMetaMetricNumber,
  formatMetaObjective,
  formatMetaPercentage,
  getMetaStatusPresentation,
} from "@/lib/utils/metaAdsFormatters";

interface MetaAdsAdSetsPanelProps {
  campaign: MetaCampaign;
  parentCampaignMeta: MetaAdSetParentCampaignSummary | null;
  adSets: MetaAdSet[];
  currency?: string | null;
  loading: boolean;
  error: string | null;
  errorStatusCode?: number | null;
  insightsAvailable: boolean;
  insightsError: string | null;
  searchQuery: string;
  statusFilter: string;
  pagination: MetaPaginationCursor;
  summary: {
    returnedCount: number;
    activeCount: number;
    pausedCount: number;
    attentionCount: number;
  } | null;
  canCreateAdSets: boolean;
  canUpdateAdSets: boolean;
  canManageMetaAds: boolean;
  canAuthorizeManagement: boolean;
  onUpgradePermissions?: () => void;
  onBackToCampaigns: () => void;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
  onStatusChange: (status: string) => void;
  onClearFilters: () => void;
  onRefresh: () => void;
  onNextPage: () => void;
  onPrevPage: () => void;
  onCreateAdSet: () => void;
  onViewAdSetDetails: (adSet: MetaAdSet) => void;
  onEditAdSet: (adSet: MetaAdSet) => void;
  onPauseAdSet: (adSet: MetaAdSet) => void;
}

export function MetaAdsAdSetsPanel({
  campaign,
  parentCampaignMeta,
  adSets,
  currency,
  loading,
  error,
  errorStatusCode,
  insightsAvailable,
  insightsError,
  searchQuery,
  statusFilter,
  pagination,
  summary,
  canCreateAdSets,
  canUpdateAdSets,
  canManageMetaAds,
  canAuthorizeManagement,
  onUpgradePermissions,
  onBackToCampaigns,
  onSearchChange,
  onSearchSubmit,
  onStatusChange,
  onClearFilters,
  onRefresh,
  onNextPage,
  onPrevPage,
  onCreateAdSet,
  onViewAdSetDetails,
  onEditAdSet,
  onPauseAdSet,
}: MetaAdsAdSetsPanelProps) {
  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== "ALL";
  const usesCampaignBudget =
    parentCampaignMeta?.usesCampaignBudget ??
    Boolean(campaign.dailyBudget !== null || campaign.lifetimeBudget !== null);
  const specialCategories = (
    parentCampaignMeta?.specialAdCategories ||
    campaign.specialAdCategories ||
    []
  ).filter((c) => c !== "NONE");

  const campaignConfiguredBadge = getMetaStatusPresentation(
    parentCampaignMeta?.status || campaign.status
  );
  const campaignEffectiveBadge = getMetaStatusPresentation(
    parentCampaignMeta?.effectiveStatus || campaign.effectiveStatus
  );

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Parent Campaign Context Bar */}
      <div className="rounded-2xl border border-purple-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
              <button
                type="button"
                onClick={onBackToCampaigns}
                className="inline-flex items-center gap-1 font-semibold text-purple-700 hover:text-purple-800 hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Campaigns</span>
              </button>
              <span>/</span>
              <span className="truncate font-medium text-gray-700 max-w-xs">
                {parentCampaignMeta?.name || campaign.name}
              </span>
              <span>/</span>
              <span className="font-semibold text-gray-900">Ad Sets</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Layers className="w-4 h-4 text-purple-600 shrink-0" />
              <h3 className="text-base font-bold text-gray-900 truncate">
                {parentCampaignMeta?.name || campaign.name} — Ad Sets
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                Campaign ID: {campaign.id}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${campaignConfiguredBadge.badgeClass}`}
              >
                {campaignConfiguredBadge.label}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${campaignEffectiveBadge.badgeClass}`}
              >
                Effective: {campaignEffectiveBadge.label}
              </span>
            </div>

            <div className="flex items-center gap-3 flex-wrap text-xs text-gray-500">
              <span>
                Objective:{" "}
                <strong className="text-gray-700">
                  {formatMetaObjective(parentCampaignMeta?.objective || campaign.objective)}
                </strong>
              </span>
              <span>•</span>
              <span>
                Budget Mode:{" "}
                <strong className="text-gray-700">
                  {usesCampaignBudget
                    ? "Advantage+ Campaign Budget (CBO)"
                    : "Ad-Set Level Budgets"}
                </strong>
              </span>
              {specialCategories.length > 0 && (
                <>
                  <span>•</span>
                  <span className="text-amber-700 font-medium">
                    Special Ad Category: {specialCategories.join(", ")}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {canCreateAdSets && (
              <button
                type="button"
                onClick={onCreateAdSet}
                disabled={!canManageMetaAds}
                title={
                  canManageMetaAds
                    ? "Create a new PAUSED Ad Set under this campaign"
                    : "Enable ads_management permission to create Ad Sets"
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Ad Set (PAUSED)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {canCreateAdSets && !canManageMetaAds && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Campaign management permission (<code>ads_management</code>) is required to create,
                edit, or pause Ad Sets on Meta.
              </span>
            </div>
            {canAuthorizeManagement && onUpgradePermissions && (
              <button
                type="button"
                onClick={onUpgradePermissions}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0"
              >
                Enable Management
              </button>
            )}
          </div>
        )}

        <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2 text-[11px] text-blue-900 flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>
            New Ad Sets are always created in <strong>PAUSED</strong> status. Ad Set activation is
            disabled here; Child Ad Creatives and Ads are required before any Meta delivery occurs.
          </span>
        </div>
      </div>

      {/* Main Ad Sets Table Card */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit();
            }}
            className="flex items-center gap-2 flex-1 max-w-md"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Ad Sets by name..."
                className="w-full pl-9 pr-8 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear Ad Set search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold transition-colors"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-2 flex-wrap">
            {summary && (
              <span className="text-[11px] text-gray-500 mr-1">
                {summary.returnedCount} shown · {summary.pausedCount} paused
              </span>
            )}
            <select
              aria-label="Filter Ad Sets by effective delivery status"
              value={statusFilter}
              onChange={(e) => onStatusChange(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
            >
              {META_STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="px-3 py-2 text-xs font-medium text-purple-700 hover:bg-purple-50 rounded-xl transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Partial Insights Notice */}
        {!loading && !error && !insightsAvailable && insightsError && (
          <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-800">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600" />
            <span>Ad Set metrics unavailable: {insightsError}</span>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-12 bg-gray-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            {errorStatusCode === 403 ? (
              <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
            ) : (
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            )}
            <p className="text-sm font-semibold text-gray-900">
              {errorStatusCode === 403
                ? "Permission Denied to View Ad Sets"
                : "Failed to Load Meta Ad Sets"}
            </p>
            <p className="text-xs text-gray-500 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : adSets.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <Layers className="w-9 h-9 text-gray-300 mx-auto" />
            <p className="text-sm font-semibold text-gray-700">No Ad Sets Found</p>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              {hasFilters
                ? "No Ad Sets matched your search or status filter under this campaign."
                : "This campaign does not have any Ad Sets yet. Create a PAUSED Ad Set to define audience, placements, and budget."}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={onClearFilters}
                className="px-4 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700"
              >
                Reset Filters
              </button>
            ) : (
              canCreateAdSets && (
                <button
                  type="button"
                  onClick={onCreateAdSet}
                  disabled={!canManageMetaAds}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create PAUSED Ad Set</span>
                </button>
              )
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    <th className="px-4 py-3.5">Ad Set</th>
                    <th className="px-3 py-3.5">Configured</th>
                    <th className="px-3 py-3.5">Effective</th>
                    <th className="px-3 py-3.5">Optimization &amp; Billing</th>
                    <th className="px-3 py-3.5 text-right">Budget</th>
                    <th className="px-3 py-3.5">Audience</th>
                    <th className="px-3 py-3.5">Placements</th>
                    <th className="px-3 py-3.5">Schedule</th>
                    <th className="px-3 py-3.5 text-right">Impr.</th>
                    <th className="px-3 py-3.5 text-right">Clicks</th>
                    <th className="px-3 py-3.5 text-right">Spend</th>
                    <th className="px-3 py-3.5 text-right">CTR / CPC</th>
                    <th className="px-4 py-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {adSets.map((adSet) => {
                    const configuredBadge = getMetaStatusPresentation(adSet.status);
                    const effectiveBadge = getMetaStatusPresentation(adSet.effectiveStatus);
                    const effectiveCurrency = adSet.currency || currency || "USD";
                    const budget = formatMetaBudgetLabel({
                      dailyBudget: adSet.dailyBudget,
                      lifetimeBudget: adSet.lifetimeBudget,
                      currency: effectiveCurrency,
                    });
                    const m = adSet.insights;

                    return (
                      <tr
                        key={adSet.id}
                        onClick={() => onViewAdSetDetails(adSet)}
                        className="hover:bg-purple-50/30 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-gray-900">{adSet.name}</p>
                          <p className="text-[11px] font-mono text-gray-400">
                            ID: {adSet.id}
                          </p>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${configuredBadge.badgeClass}`}
                          >
                            {configuredBadge.label}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${effectiveBadge.badgeClass}`}
                          >
                            {effectiveBadge.label}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-gray-700">
                          <p className="font-medium">
                            {formatAdSetOptimizationLabel(adSet.optimizationGoal)}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {adSet.billingEvent || "—"}
                          </p>
                        </td>
                        <td className="px-3 py-3.5 text-right font-medium text-gray-800 whitespace-nowrap">
                          {adSet.dailyBudget === null && adSet.lifetimeBudget === null ? (
                            <span className="text-[11px] text-gray-400">
                              {usesCampaignBudget ? "Campaign (CBO)" : "—"}
                            </span>
                          ) : (
                            <>
                              <span>{budget.amount}</span>
                              {budget.cadence && (
                                <span className="block text-[10px] text-gray-400 font-normal">
                                  {budget.cadence}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-gray-600 max-w-[170px] truncate">
                          {formatAdSetAudienceSummary(adSet.targeting)}
                        </td>
                        <td className="px-3 py-3.5 text-gray-600 whitespace-nowrap">
                          {formatAdSetPlacementsSummary(adSet.targeting)}
                        </td>
                        <td className="px-3 py-3.5 text-gray-600 whitespace-nowrap text-[11px]">
                          <span>{formatMetaDate(adSet.startTime)}</span>
                          {adSet.endTime && (
                            <span className="block text-gray-400">
                              → {formatMetaDate(adSet.endTime)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right text-gray-700 tabular-nums">
                          {formatMetaMetricNumber(m?.impressions)}
                        </td>
                        <td className="px-3 py-3.5 text-right text-gray-700 tabular-nums">
                          {formatMetaMetricNumber(m?.clicks)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-semibold text-gray-900 tabular-nums">
                          {formatMetaCurrency(m?.spend, effectiveCurrency)}
                        </td>
                        <td className="px-3 py-3.5 text-right text-gray-700 tabular-nums whitespace-nowrap">
                          <span>{formatMetaPercentage(m?.ctr)}</span>
                          <span className="block text-[10px] text-gray-400">
                            CPC: {formatMetaCurrency(m?.cpc, effectiveCurrency)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            {canUpdateAdSets && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditAdSet(adSet);
                                }}
                                disabled={!canManageMetaAds}
                                title={
                                  canManageMetaAds
                                    ? "Edit Ad Set settings"
                                    : "Enable ads_management to edit"
                                }
                                aria-label={`Edit ${adSet.name}`}
                                className="p-1.5 rounded-lg text-gray-500 hover:text-purple-700 hover:bg-purple-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            {canUpdateAdSets && adSet.status !== "PAUSED" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPauseAdSet(adSet);
                                }}
                                disabled={!canManageMetaAds}
                                title={
                                  canManageMetaAds
                                    ? "Pause Ad Set on Meta"
                                    : "Enable ads_management to pause"
                                }
                                aria-label={`Pause ${adSet.name}`}
                                className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                <PauseCircle className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onViewAdSetDetails(adSet);
                              }}
                              title="Inspect Ad Set details & insights"
                              aria-label={`Inspect ${adSet.name}`}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-purple-700 hover:bg-purple-50 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between text-xs text-gray-500">
              <span>
                Showing {adSets.length} Ad Set{adSets.length === 1 ? "" : "s"} under{" "}
                {parentCampaignMeta?.name || campaign.name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPrevPage}
                  disabled={!pagination.hasPreviousPage}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={onNextPage}
                  disabled={!pagination.hasNextPage}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

