"use client";

import React from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Eye,
  Layers,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import type { MetaCampaign, MetaPaginationCursor } from "@/types/metaAds";
import {
  formatMetaBudgetLabel,
  formatMetaCurrency,
  formatMetaMetricNumber,
  formatMetaObjective,
  formatMetaPercentage,
  getMetaStatusPresentation,
  META_STATUS_FILTER_OPTIONS,
} from "@/lib/utils/metaAdsFormatters";

interface MetaAdsCampaignTableProps {
  campaigns: MetaCampaign[];
  loading: boolean;
  error: string | null;
  insightsAvailable: boolean;
  insightsError: string | null;
  searchQuery: string;
  statusFilter: string;
  pagination: MetaPaginationCursor;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
  onStatusChange: (status: string) => void;
  onClearFilters: () => void;
  onRefresh: () => void;
  onNextPage: () => void;
  onPrevPage: () => void;
  onViewDetails: (campaign: MetaCampaign) => void;
  onViewAdSets?: (campaign: MetaCampaign) => void;
  canUpdateCampaigns?: boolean;
  canManageMetaAds?: boolean;
  onPublishCampaign?: (campaign: MetaCampaign) => void;
  onPauseCampaign?: (campaign: MetaCampaign) => void;
  onEditBudget?: (campaign: MetaCampaign) => void;
}

export function MetaAdsCampaignTable({
  campaigns,
  loading,
  error,
  insightsAvailable,
  insightsError,
  searchQuery,
  statusFilter,
  pagination,
  onSearchChange,
  onSearchSubmit,
  onStatusChange,
  onClearFilters,
  onRefresh,
  onNextPage,
  onPrevPage,
  onViewDetails,
  onViewAdSets,
  canUpdateCampaigns = false,
  canManageMetaAds = false,
  onPublishCampaign,
  onPauseCampaign,
  onEditBudget,
}: MetaAdsCampaignTableProps) {
  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== "ALL";

  return (
    <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
      {/* Filter Toolbar */}
      <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="relative flex-1 max-w-sm flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search Meta campaigns by name..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 text-xs text-gray-800 focus:outline-none focus:border-purple-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  onClearFilters();
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 transition-colors"
          >
            Search
          </button>
        </form>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            aria-label="Filter campaigns by delivery status"
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:border-purple-500"
          >
            {META_STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {!insightsAvailable && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>
            {insightsError ||
              "Campaign insights could not be loaded; metric columns show '—'."}
          </span>
        </div>
      )}

      {/* Body States */}
      {loading ? (
        <div className="p-6 space-y-3 animate-pulse">
          {[...Array(5)].map((_, idx) => (
            <div key={idx} className="grid grid-cols-6 gap-4">
              <div className="h-4 bg-gray-200 rounded col-span-2" />
              <div className="h-4 bg-gray-100 rounded" />
              <div className="h-4 bg-gray-100 rounded" />
              <div className="h-4 bg-gray-100 rounded" />
              <div className="h-4 bg-gray-100 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-10 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
          <p className="text-sm font-semibold text-gray-900">
            Failed to Load Meta Campaigns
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
      ) : campaigns.length === 0 ? (
        <div className="py-14 px-6 text-center space-y-2">
          <Megaphone className="w-9 h-9 text-gray-300 mx-auto" />
          <p className="text-sm font-semibold text-gray-700">
            No Meta Campaigns Found
          </p>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {hasFilters
              ? "No campaigns matched your search or delivery status filters."
              : "This Meta Ad Account currently has no campaigns returned by the Meta Marketing API."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="mt-2 px-4 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3.5">Campaign</th>
                  <th className="px-3 py-3.5">Configured</th>
                  <th className="px-3 py-3.5">Effective Status</th>
                  <th className="px-3 py-3.5">Objective</th>
                  <th className="px-3 py-3.5 text-right">Budget</th>
                  <th className="px-3 py-3.5 text-right">Impressions</th>
                  <th className="px-3 py-3.5 text-right">Reach</th>
                  <th className="px-3 py-3.5 text-right">Clicks</th>
                  <th className="px-3 py-3.5 text-right">Spend</th>
                  <th className="px-3 py-3.5 text-right">CTR</th>
                  <th className="px-3 py-3.5 text-right">CPC</th>
                  <th className="px-4 py-3.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {campaigns.map((campaign) => {
                  const configuredBadge = getMetaStatusPresentation(campaign.status);
                  const effectiveBadge = getMetaStatusPresentation(
                    campaign.effectiveStatus
                  );
                  const budget = formatMetaBudgetLabel(campaign);
                  const m = campaign.insights;

                  return (
                    <tr
                      key={campaign.id}
                      onClick={() => onViewDetails(campaign)}
                      className="hover:bg-purple-50/30 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-gray-900">{campaign.name}</p>
                        <p className="text-[11px] font-mono text-gray-400">
                          ID: {campaign.id}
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
                        {formatMetaObjective(campaign.objective)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-medium text-gray-800 whitespace-nowrap">
                        <span>{budget.amount}</span>
                        {budget.cadence && (
                          <span className="block text-[10px] text-gray-400">
                            {budget.cadence}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right text-gray-700">
                        {formatMetaMetricNumber(m?.impressions)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-gray-700">
                        {formatMetaMetricNumber(m?.reach)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-gray-700">
                        {formatMetaMetricNumber(m?.clicks)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-semibold text-gray-900">
                        {formatMetaCurrency(m?.spend, campaign.currency)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-gray-700">
                        {formatMetaPercentage(m?.ctr)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-gray-700">
                        {formatMetaCurrency(m?.cpc, campaign.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          {canUpdateCampaigns &&
                            campaign.status === "PAUSED" &&
                            onPublishCampaign && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPublishCampaign(campaign);
                                }}
                                disabled={!canManageMetaAds}
                                title={
                                  canManageMetaAds
                                    ? "Activate campaign on Meta"
                                    : "Enable ads_management to activate"
                                }
                                aria-label={`Activate ${campaign.name}`}
                                className="p-1.5 rounded-lg text-green-600 hover:text-green-700 hover:bg-green-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                <PlayCircle className="w-4 h-4" />
                              </button>
                            )}
                          {canUpdateCampaigns &&
                            campaign.status === "ACTIVE" &&
                            onPauseCampaign && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPauseCampaign(campaign);
                                }}
                                disabled={!canManageMetaAds}
                                title={
                                  canManageMetaAds
                                    ? "Pause campaign on Meta"
                                    : "Enable ads_management to pause"
                                }
                                aria-label={`Pause ${campaign.name}`}
                                className="p-1.5 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                <PauseCircle className="w-4 h-4" />
                              </button>
                            )}
                          {canUpdateCampaigns && onEditBudget && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditBudget(campaign);
                              }}
                              disabled={!canManageMetaAds}
                              title={
                                canManageMetaAds
                                  ? "Edit campaign budget"
                                  : "Enable ads_management to edit budget"
                              }
                              aria-label={`Edit budget for ${campaign.name}`}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-purple-700 hover:bg-purple-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <DollarSign className="w-4 h-4" />
                            </button>
                          )}
                          {onViewAdSets && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onViewAdSets(campaign);
                              }}
                              title="View & manage Ad Sets for this campaign"
                              aria-label={`View Ad Sets for ${campaign.name}`}
                              className="p-1.5 rounded-lg text-purple-600 hover:text-purple-700 hover:bg-purple-50 transition-colors"
                            >
                              <Layers className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewDetails(campaign);
                            }}
                            title="Inspect campaign details & insights"
                            aria-label={`Inspect ${campaign.name}`}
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

          {/* Cursor Pagination */}
          {(pagination.hasPreviousPage || pagination.hasNextPage) && (
            <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span>Showing {campaigns.length} campaign(s) on this page</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPrevPage}
                  disabled={!pagination.hasPreviousPage || !pagination.before}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={onNextPage}
                  disabled={!pagination.hasNextPage || !pagination.after}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

