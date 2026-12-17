"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  History,
  Loader2,
  XCircle,
} from "lucide-react";
import { getSyncRunsApi } from "@/lib/api/integrationsApi";
import type { IntegrationDashboardResponse } from "@/types/integrations";
import {
  buildSyncHistoryPageNumbers,
  formatRazorpayDate,
  formatRazorpaySyncDuration,
  formatRazorpaySyncMetric,
  mapRazorpaySyncRunRow,
  RAZORPAY_SYNC_HISTORY_PAGE_SIZE,
  type RazorpaySyncRunRow,
} from "@/lib/razorpay/razorpayDashboardHelpers";
import { RazorpayStatusBadge } from "./RazorpayStatusBadge";

interface RazorpaySyncHistoryPanelProps {
  integrationId: string;
  syncRefreshKey: number;
  aggregateCounters?: IntegrationDashboardResponse["metrics"]["aggregateCounters"];
  recentFailures?: IntegrationDashboardResponse["recentFailures"];
  canSyncIntegrations: boolean;
}

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All Statuses" },
  { value: "SUCCESS", label: "Success" },
  { value: "PARTIAL_SUCCESS", label: "Partial" },
  { value: "FAILED", label: "Failed" },
  { value: "RUNNING", label: "Running" },
];

export function RazorpaySyncHistoryPanel({
  integrationId,
  syncRefreshKey,
  aggregateCounters,
  recentFailures,
  canSyncIntegrations,
}: RazorpaySyncHistoryPanelProps) {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [runs, setRuns] = useState<RazorpaySyncRunRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  // Reset to page 1 when integration changes or Sync Now triggers a refresh
  useEffect(() => {
    setPage(1);
  }, [integrationId, syncRefreshKey]);

  const fetchHistoryPage = useCallback(async () => {
    if (!integrationId) return;
    const seq = ++requestSeqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    try {
      const res = await getSyncRunsApi(
        integrationId,
        {
          page,
          limit: RAZORPAY_SYNC_HISTORY_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
        { signal: controller.signal },
      );

      if (seq !== requestSeqRef.current) return;

      const mapped = (res.data || [])
        .slice(0, RAZORPAY_SYNC_HISTORY_PAGE_SIZE)
        .map((r: any) => mapRazorpaySyncRunRow(r));
      const totalCount = Number(res.total ?? mapped.length);
      const computedPages =
        res.totalPages !== undefined
          ? Number(res.totalPages)
          : totalCount === 0
            ? 0
            : Math.ceil(totalCount / RAZORPAY_SYNC_HISTORY_PAGE_SIZE);

      setRuns(mapped);
      setTotal(totalCount);
      setTotalPages(computedPages);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      if (seq !== requestSeqRef.current) return;
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load synchronization history.",
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }

    return () => controller.abort();
  }, [integrationId, page, statusFilter, syncRefreshKey]);

  useEffect(() => {
    let abortCleanup: (() => void) | undefined;
    fetchHistoryPage().then((cleanup) => {
      abortCleanup = cleanup;
    });
    return () => {
      abortCleanup?.();
    };
  }, [fetchHistoryPage]);

  const pageNumbers = buildSyncHistoryPageNumbers(page, totalPages);
  const hasPrev = page > 1;
  const hasNext = totalPages > 0 && page < totalPages;
  const rangeStart = total === 0 ? 0 : (page - 1) * RAZORPAY_SYNC_HISTORY_PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * RAZORPAY_SYNC_HISTORY_PAGE_SIZE, total);

  return (
    <div className="rounded-xl border border-border bg-surface shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-surface-secondary/35">
        <div className="flex items-center gap-2.5 flex-wrap">
          <History className="w-4 h-4 text-text-secondary" />
          <h3 className="text-sm font-semibold text-text">Synchronization History</h3>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-text-muted" />}
          {aggregateCounters && (
            <div className="hidden xl:flex items-center gap-3 text-[11px] text-text-muted tabular-nums pl-2 border-l border-border">
              <span>
                Total Fetched: <strong className="text-text">{aggregateCounters.fetched ?? "—"}</strong>
              </span>
              <span>
                Created: <strong className="text-text">{aggregateCounters.created ?? "—"}</strong>
              </span>
              <span>
                Updated: <strong className="text-text">{aggregateCounters.updated ?? "—"}</strong>
              </span>
              <span>
                Skipped: <strong className="text-text">{aggregateCounters.skipped ?? "—"}</strong>
              </span>
              <span>
                Failed: <strong className="text-text">{aggregateCounters.failed ?? "—"}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="rzp-sync-status-filter" className="text-[11px] text-text-muted">
            Status:
          </label>
          <select
            id="rzp-sync-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1 rounded-lg border border-border bg-surface text-xs text-text focus:border-primary focus:outline-none"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value || "ALL"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Body */}
      {loading && runs.length === 0 ? (
        <div className="divide-y divide-border" aria-label="Loading synchronization history">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="px-5 py-3.5 flex items-center justify-between gap-4 animate-pulse">
              <div className="flex items-center gap-2.5">
                <div className="w-4 h-4 rounded-full bg-surface-secondary" />
                <div className="h-3.5 w-44 rounded bg-surface-secondary" />
              </div>
              <div className="h-3.5 w-64 rounded bg-surface-secondary hidden sm:block" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-6 text-center space-y-2">
          <AlertCircle className="w-5 h-5 text-rose-500 mx-auto" />
          <p className="text-xs font-medium text-rose-600">{error}</p>
          <button
            type="button"
            onClick={fetchHistoryPage}
            className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-surface-secondary"
          >
            Retry
          </button>
        </div>
      ) : runs.length === 0 ? (
        <div className="p-6 text-xs text-text-muted text-center">
          {statusFilter
            ? "No synchronization runs match the selected status filter."
            : canSyncIntegrations
              ? "No synchronization runs recorded yet. Click Sync Now to fetch records from Razorpay."
              : "No synchronization runs available."}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {runs.slice(0, RAZORPAY_SYNC_HISTORY_PAGE_SIZE).map((run) => {
            const isExpanded = expandedRunId === run.id;
            const hasDetails = Boolean(run.errorMessage);
            return (
              <div key={run.id} className="px-5 py-3 hover:bg-surface-secondary/20 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 text-xs">
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    {run.status === "SUCCESS" || run.status === "COMPLETED" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                    ) : run.status === "FAILED" ? (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5 sm:mt-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-text truncate">
                          {run.entityType}
                        </span>
                        <RazorpayStatusBadge status={run.status} />
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-secondary text-text-muted uppercase">
                          {run.trigger}
                        </span>
                        {run.durationMs !== null && (
                          <span className="text-[11px] text-text-muted tabular-nums">
                            {formatRazorpaySyncDuration(run.durationMs)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-text-muted mt-0.5 font-mono truncate">
                        Run {run.id} • Started {formatRazorpayDate(run.startedAt)}
                        {run.endedAt ? ` • Completed ${formatRazorpayDate(run.endedAt)}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4 flex-wrap text-text-secondary tabular-nums shrink-0">
                    <span>
                      Fetched:{" "}
                      <strong className="text-text">{formatRazorpaySyncMetric(run.fetched)}</strong>
                    </span>
                    <span>
                      Created:{" "}
                      <strong className="text-text">{formatRazorpaySyncMetric(run.created)}</strong>
                    </span>
                    <span>
                      Updated:{" "}
                      <strong className="text-text">{formatRazorpaySyncMetric(run.updated)}</strong>
                    </span>
                    <span>
                      Skipped:{" "}
                      <strong className="text-text">{formatRazorpaySyncMetric(run.skipped)}</strong>
                    </span>
                    <span>
                      Failed:{" "}
                      <strong className="text-text">{formatRazorpaySyncMetric(run.failed)}</strong>
                    </span>
                    {hasDetails && (
                      <button
                        type="button"
                        onClick={() => setExpandedRunId(isExpanded ? null : run.id)}
                        className="px-2 py-0.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-medium inline-flex items-center gap-1"
                      >
                        Error
                        {isExpanded ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && run.errorMessage && (
                  <div className="mt-2 ml-6 rounded-lg border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-[11px] text-rose-600 dark:text-rose-300 break-words">
                    {run.errorMessage}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {recentFailures && recentFailures.length > 0 && (
        <div className="px-5 py-2.5 border-t border-border bg-rose-500/5 space-y-1">
          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            Recent Synchronization Errors ({recentFailures.length})
          </p>
          {recentFailures.slice(0, 2).map((err: any) => (
            <p key={err.id} className="text-[11px] text-rose-600/90 dark:text-rose-300/90 truncate">
              [{err.errorCode || "SYNC_ERROR"}] {err.errorMessage || err.message}
            </p>
          ))}
        </div>
      )}

      {/* Pagination Footer (4 records per page) */}
      <div className="px-5 py-2.5 border-t border-border bg-surface-secondary/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-text-muted">
        <span className="tabular-nums">
          Showing {rangeStart}–{rangeEnd} of {total}
          {totalPages > 0 ? ` • Page ${page} of ${totalPages}` : ""}
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={!hasPrev || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-secondary disabled:opacity-40 inline-flex items-center gap-1 text-text-secondary"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              disabled={loading}
              onClick={() => setPage(num)}
              className={`min-w-7 px-2 py-1 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                num === page
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-surface text-text-secondary hover:bg-surface-secondary"
              }`}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            disabled={!hasNext || loading}
            onClick={() => setPage((p) => p + 1)}
            className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-secondary disabled:opacity-40 inline-flex items-center gap-1 text-text-secondary"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
