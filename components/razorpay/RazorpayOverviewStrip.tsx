"use client";

import React from "react";
import { Clock } from "lucide-react";
import type { IntegrationDashboardResponse } from "@/types/integrations";
import {
  formatRazorpayDate,
  formatRazorpayMinorAmount,
  mapRazorpayPaymentRow,
  type RazorpayTabKey,
} from "@/lib/razorpay/razorpayDashboardHelpers";
import type { SyncedIntegrationRecord } from "@/lib/api/integrationsApi";
import { RazorpayStatusBadge } from "./RazorpayStatusBadge";

interface RazorpayOverviewStripProps {
  countsByEntity: Record<string, number>;
  currentSyncStatus: string;
  lastSuccessfulSync: string | null | undefined;
  dashboard: IntegrationDashboardResponse | null;
  activeTab: RazorpayTabKey;
  records: SyncedIntegrationRecord[];
  onSelectTab: (tab: RazorpayTabKey) => void;
  gridClassName?: string;
}

export function RazorpayOverviewStrip({
  countsByEntity,
  currentSyncStatus,
  lastSuccessfulSync,
  dashboard,
  activeTab,
  records,
  onSelectTab,
  gridClassName = "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3",
}: RazorpayOverviewStripProps) {
  const totalRuns = dashboard?.metrics?.totalRuns;
  const successRate = dashboard?.metrics?.successRate;

  // Compute current-page payment distribution strictly from loaded records
  const paymentSummary = React.useMemo(() => {
    if (activeTab !== "payments" || records.length === 0) return null;
    let captured = 0;
    let pending = 0;
    let failed = 0;
    let totalCapturedMinor = 0;
    let totalRefundedMinor = 0;
    let currency = "INR";

    for (const rec of records) {
      const row = mapRazorpayPaymentRow(rec);
      currency = row.currency || currency;
      if (row.status === "CAPTURED") {
        captured++;
        totalCapturedMinor += row.amount;
        totalRefundedMinor += row.amountRefunded;
      } else if (row.status === "AUTHORIZED" || row.status === "CREATED" || row.status === "PENDING") {
        pending++;
      } else if (row.status === "FAILED") {
        failed++;
      }
    }

    return {
      captured,
      pending,
      failed,
      totalCapturedMinor,
      totalRefundedMinor,
      currency,
    };
  }, [activeTab, records]);

  return (
    <div className="space-y-3">
      <div className={gridClassName}>
        <button
          type="button"
          onClick={() => onSelectTab("payments")}
          className="text-left rounded-xl border border-border bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
            Payments
          </p>
          <p className="text-2xl font-semibold text-text mt-1.5 tabular-nums">
            {countsByEntity.payments ?? 0}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Synced transactions</p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("orders")}
          className="text-left rounded-xl border border-border bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
            Orders
          </p>
          <p className="text-2xl font-semibold text-text mt-1.5 tabular-nums">
            {countsByEntity.orders ?? 0}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Checkout &amp; order records</p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("payment_links")}
          className="text-left rounded-xl border border-border bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
            Payment Links
          </p>
          <p className="text-2xl font-semibold text-text mt-1.5 tabular-nums">
            {countsByEntity.payment_links ?? 0}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Shareable links</p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("customers")}
          className="text-left rounded-xl border border-border bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
            Customers
          </p>
          <p className="text-2xl font-semibold text-text mt-1.5 tabular-nums">
            {countsByEntity.customers ?? 0}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Merchant profiles</p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("refunds")}
          className="text-left rounded-xl border border-border bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
            Refunds
          </p>
          <p className="text-2xl font-semibold text-text mt-1.5 tabular-nums">
            {countsByEntity.refunds ?? 0}
          </p>
          <p className="text-[11px] text-text-muted mt-1">Issued &amp; synced</p>
        </button>

        <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-text-muted uppercase tracking-wider">
              Sync Health
            </p>
            {typeof successRate === "number" && typeof totalRuns === "number" && totalRuns > 0 && (
              <span className="text-[11px] font-medium text-text-secondary tabular-nums">
                {successRate}%
              </span>
            )}
          </div>
          <div className="mt-2">
            <RazorpayStatusBadge status={currentSyncStatus} />
          </div>
          <p className="text-[11px] text-text-muted mt-2 flex items-center gap-1 truncate">
            <Clock className="w-3 h-3 shrink-0" />
            <span className="truncate">{formatRazorpayDate(lastSuccessfulSync)}</span>
          </p>
        </div>
      </div>

      {paymentSummary && (
        <div className="rounded-xl border border-border bg-surface-secondary/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-text-muted font-medium">
            Loaded Payments Summary ({records.length} on current page):
          </span>
          <div className="flex flex-wrap items-center gap-4 text-text-secondary tabular-nums">
            <span>
              Captured:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {paymentSummary.captured}
              </strong>{" "}
              ({formatRazorpayMinorAmount(paymentSummary.totalCapturedMinor, paymentSummary.currency)})
            </span>
            <span>
              Authorized / Pending:{" "}
              <strong className="text-amber-600 dark:text-amber-400">
                {paymentSummary.pending}
              </strong>
            </span>
            <span>
              Failed:{" "}
              <strong className="text-rose-600 dark:text-rose-400">
                {paymentSummary.failed}
              </strong>
            </span>
            <span>
              Refunded:{" "}
              <strong className="text-text">
                {formatRazorpayMinorAmount(paymentSummary.totalRefundedMinor, paymentSummary.currency)}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
