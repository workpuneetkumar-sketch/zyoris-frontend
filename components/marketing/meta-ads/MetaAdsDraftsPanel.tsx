"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Edit3,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Trash2,
} from "lucide-react";
import {
  formatMetaCurrency,
  formatMetaDate,
  formatMetaObjective,
} from "@/lib/utils/metaAdsFormatters";
import type { MetaAdsDraft } from "@/types/metaAds";

interface MetaAdsDraftsPanelProps {
  drafts: MetaAdsDraft[];
  maxDrafts: number;
  loading: boolean;
  errorMessage: string | null;
  deletingDraftId: string | null;
  canCreateDraft: boolean;
  canUpdateDraft: boolean;
  canDeleteDraft: boolean;
  canCreateCampaign: boolean;
  canManageMetaAds: boolean;
  hasSelectedAccount: boolean;
  onRefresh: () => void;
  onNewDraft: () => void;
  onEditDraft: (draft: MetaAdsDraft) => void;
  onCreateCampaignFromDraft: (draft: MetaAdsDraft) => void;
  onDeleteDraft: (draft: MetaAdsDraft) => Promise<void> | void;
}

export function MetaAdsDraftsPanel({
  drafts,
  maxDrafts,
  loading,
  errorMessage,
  deletingDraftId,
  canCreateDraft,
  canUpdateDraft,
  canDeleteDraft,
  canCreateCampaign,
  canManageMetaAds,
  hasSelectedAccount,
  onRefresh,
  onNewDraft,
  onEditDraft,
  onCreateCampaignFromDraft,
  onDeleteDraft,
}: MetaAdsDraftsPanelProps) {
  const [confirmDeleteDraft, setConfirmDeleteDraft] = useState<MetaAdsDraft | null>(null);

  const atCapacity = drafts.length >= maxDrafts;

  const handleConfirmDelete = async () => {
    if (!confirmDeleteDraft) return;
    const target = confirmDeleteDraft;
    await onDeleteDraft(target);
    setConfirmDeleteDraft(null);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-gray-900">
              Local Campaign Drafts ({drafts.length}/{maxDrafts})
            </h3>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Drafts are stored safely in Zyoris without touching Meta until you click Create PAUSED
            Campaign.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {canCreateDraft && (
            <button
              type="button"
              onClick={onNewDraft}
              disabled={atCapacity}
              title={
                atCapacity
                  ? `Draft limit (${maxDrafts}) reached. Delete an unused draft first.`
                  : "Create a new local campaign draft"
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" />
              New Draft
            </button>
          )}
        </div>
      </div>

      {atCapacity && (
        <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-100 text-xs text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Maximum local draft limit ({maxDrafts}) reached. Delete an existing draft before
            creating a new one.
          </span>
        </div>
      )}

      {errorMessage && (
        <div className="px-5 py-3 bg-red-50 border-b border-red-100 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {loading && drafts.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Loading saved campaign drafts...
        </div>
      ) : drafts.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm font-medium text-gray-700">No local campaign drafts yet</p>
          <p className="text-xs text-gray-500 mt-1">
            Save campaign configurations locally before pushing a PAUSED campaign to Meta.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {drafts.map((draft) => {
            const isDeleting = deletingDraftId === draft.id;
            const budgetLabel =
              draft.budgetMode === "CAMPAIGN_DAILY" && draft.dailyBudget !== null
                ? `${formatMetaCurrency(draft.dailyBudget, draft.currency)} / day`
                : draft.budgetMode === "CAMPAIGN_LIFETIME" && draft.lifetimeBudget !== null
                  ? `${formatMetaCurrency(draft.lifetimeBudget, draft.currency)} lifetime`
                  : "Ad-Set Level Budgets";

            return (
              <div
                key={draft.id}
                className="px-5 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 hover:bg-gray-50/70 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-900 truncate">
                      {draft.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                      {formatMetaObjective(draft.objective)}
                    </span>
                    {draft.lastCreatedCampaignId && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-green-50 text-green-700 border border-green-100">
                        Meta ID: {draft.lastCreatedCampaignId}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>Budget: {budgetLabel}</span>
                    <span>
                      Categories:{" "}
                      {draft.specialAdCategories?.length
                        ? draft.specialAdCategories.join(", ")
                        : "NONE"}
                    </span>
                    <span>Updated: {formatMetaDate(draft.updatedAt)}</span>
                  </div>
                  {draft.notes && (
                    <p className="text-xs text-gray-600 line-clamp-1">{draft.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {canCreateCampaign && (
                    <button
                      type="button"
                      onClick={() => onCreateCampaignFromDraft(draft)}
                      disabled={!hasSelectedAccount || !canManageMetaAds}
                      title={
                        !hasSelectedAccount
                          ? "Select an ad account first"
                          : !canManageMetaAds
                            ? "Enable Meta Ads management access (ads_management) first"
                            : "Create a PAUSED Meta campaign from this draft"
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-medium hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      Create PAUSED Campaign
                    </button>
                  )}
                  {canUpdateDraft && (
                    <button
                      type="button"
                      onClick={() => onEditDraft(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-white"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                  {canDeleteDraft && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDraft(draft)}
                      disabled={isDeleting}
                      aria-label={`Delete draft ${draft.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Explicit Delete Confirmation Dialog */}
      {confirmDeleteDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete draft"
        >
          <div className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-gray-900">Delete Local Draft?</h4>
                <p className="text-xs text-gray-600 mt-1">
                  This permanently deletes the local Zyoris draft{" "}
                  <span className="font-semibold text-gray-900">{confirmDeleteDraft.name}</span>.
                  It does not modify any existing campaign in Meta Ads.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDraft(null)}
                disabled={deletingDraftId === confirmDeleteDraft.id}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingDraftId === confirmDeleteDraft.id}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {deletingDraftId === confirmDeleteDraft.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Confirm Delete"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

