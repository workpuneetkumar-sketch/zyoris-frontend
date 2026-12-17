"use client";

import React from "react";
import { Copy, CreditCard, ExternalLink, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import type { SyncedIntegrationRecord } from "@/lib/api/integrationsApi";
import {
  formatRazorpayDate,
  formatRazorpayMinorAmount,
  isRazorpayOrderEligibleForPayment,
  mapRazorpayCustomerRow,
  mapRazorpayOrderRow,
  mapRazorpayPaymentLinkRow,
  mapRazorpayPaymentRow,
  mapRazorpayRefundRow,
  type RazorpayOrderRow,
  type RazorpayPaymentRow,
  type RazorpayTabKey,
} from "@/lib/razorpay/razorpayDashboardHelpers";
import { RazorpayStatusBadge } from "./RazorpayStatusBadge";

interface RazorpayRecordDetailModalProps {
  record: SyncedIntegrationRecord | null;
  entityType: RazorpayTabKey;
  canSyncIntegrations: boolean;
  onClose: () => void;
  onCollectOrderPayment?: (order: RazorpayOrderRow) => void;
  onRefundPayment?: (payment: RazorpayPaymentRow) => void;
}

export function RazorpayRecordDetailModal({
  record,
  entityType,
  canSyncIntegrations,
  onClose,
  onCollectOrderPayment,
  onRefundPayment,
}: RazorpayRecordDetailModalProps) {
  if (!record) return null;

  const raw = (record.rawPayload || {}) as Record<string, unknown>;
  const copyValue = (label: string, val: string) => {
    if (!val || val === "—") return;
    navigator.clipboard?.writeText(val);
    toast.success(`${label} copied.`);
  };

  let title = "Record Details";
  let externalId = record.externalId || "—";
  let status: string | null = null;
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [];
  let actionNode: React.ReactNode = null;

  if (entityType === "customers") {
    const c = mapRazorpayCustomerRow(record);
    title = "Customer Details";
    externalId = c.customerId;
    rows.push(
      { label: "Customer ID", value: c.customerId, mono: true },
      { label: "Name", value: c.name },
      { label: "Email", value: c.email },
      { label: "Contact", value: c.contact, mono: true },
      { label: "Created", value: formatRazorpayDate(c.createdAt) },
    );
  } else if (entityType === "orders") {
    const o = mapRazorpayOrderRow(record);
    title = "Order Details";
    externalId = o.orderId;
    status = o.status;
    rows.push(
      { label: "Order ID", value: o.orderId, mono: true },
      { label: "Receipt", value: o.receipt || "—", mono: true },
      { label: "Amount", value: formatRazorpayMinorAmount(o.amount, o.currency) },
      { label: "Amount Paid", value: formatRazorpayMinorAmount(o.amountPaid, o.currency) },
      { label: "Amount Due", value: formatRazorpayMinorAmount(o.amountDue, o.currency) },
      { label: "Customer", value: o.customerName || o.customerEmail || o.customerId || "—" },
      { label: "Created", value: formatRazorpayDate(o.createdAt) },
    );
    if (canSyncIntegrations && isRazorpayOrderEligibleForPayment(o) && onCollectOrderPayment) {
      actionNode = (
        <button
          type="button"
          onClick={() => {
            onClose();
            onCollectOrderPayment(o);
          }}
          className="px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-1.5"
        >
          <CreditCard className="w-3.5 h-3.5" />
          Collect Payment
        </button>
      );
    }
  } else if (entityType === "payments") {
    const p = mapRazorpayPaymentRow(record);
    title = "Payment Details";
    externalId = p.paymentId;
    status = p.status;
    rows.push(
      { label: "Payment ID", value: p.paymentId, mono: true },
      { label: "Order ID", value: p.orderId, mono: true },
      { label: "Amount", value: formatRazorpayMinorAmount(p.amount, p.currency) },
      { label: "Refunded", value: formatRazorpayMinorAmount(p.amountRefunded, p.currency) },
      { label: "Remaining Refundable", value: formatRazorpayMinorAmount(p.remainingRefundable, p.currency) },
      { label: "Method", value: p.method },
      { label: "Email / Contact", value: [raw.email, raw.contact].filter(Boolean).join(" • ") || "—" },
      { label: "Created", value: formatRazorpayDate(p.createdAt) },
    );
    if (canSyncIntegrations && p.status === "CAPTURED" && p.remainingRefundable > 0 && onRefundPayment) {
      actionNode = (
        <button
          type="button"
          onClick={() => {
            onClose();
            onRefundPayment(p);
          }}
          className="px-3.5 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 text-xs font-semibold hover:bg-rose-500/20 inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Issue Refund
        </button>
      );
    }
  } else if (entityType === "refunds") {
    const r = mapRazorpayRefundRow(record);
    title = "Refund Details";
    externalId = r.refundId;
    status = r.status;
    rows.push(
      { label: "Refund ID", value: r.refundId, mono: true },
      { label: "Payment ID", value: r.paymentId, mono: true },
      { label: "Amount", value: formatRazorpayMinorAmount(r.amount, r.currency) },
      { label: "Speed", value: raw.speed_processed ? String(raw.speed_processed) : String(raw.speed || "—") },
      { label: "Created", value: formatRazorpayDate(r.createdAt) },
    );
  } else if (entityType === "payment_links") {
    const pl = mapRazorpayPaymentLinkRow(record);
    title = "Payment Link Details";
    externalId = pl.paymentLinkId;
    status = pl.status;
    rows.push(
      { label: "Payment Link ID", value: pl.paymentLinkId, mono: true },
      { label: "Short URL", value: pl.shortUrl || "—", mono: true },
      { label: "Amount", value: formatRazorpayMinorAmount(pl.amount, pl.currency) },
      { label: "Description", value: pl.description },
      { label: "Expires At", value: raw.expire_by ? formatRazorpayDate(Number(raw.expire_by)) : "—" },
      { label: "Created", value: formatRazorpayDate(pl.createdAt) },
    );
    if (pl.shortUrl) {
      actionNode = (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => copyValue("Short URL", pl.shortUrl)}
            className="px-3 py-2 rounded-lg border border-border text-xs font-semibold text-text hover:bg-surface-secondary inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Link
          </button>
          <a
            href={pl.shortUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-1.5"
          >
            Open Link
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      );
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-secondary/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <h3 className="text-sm font-semibold text-text">{title}</h3>
            {status && <RazorpayStatusBadge status={status} />}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-text-muted hover:text-text hover:bg-surface-secondary"
            aria-label="Close details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs max-h-[70vh] overflow-y-auto">
          <div className="rounded-xl border border-border divide-y divide-border">
            {rows.map((row) => (
              <div
                key={row.label}
                className="px-3.5 py-2.5 flex items-center justify-between gap-4"
              >
                <span className="text-text-muted shrink-0">{row.label}</span>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-text text-right truncate ${
                      row.mono ? "font-mono" : "font-medium"
                    }`}
                  >
                    {row.value}
                  </span>
                  {row.mono && row.value !== "—" && (
                    <button
                      type="button"
                      onClick={() => copyValue(row.label, row.value)}
                      className="p-1 rounded hover:bg-surface-secondary text-text-muted hover:text-text shrink-0"
                      title={`Copy ${row.label}`}
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => copyValue("ID", externalId)}
              className="text-[11px] text-text-muted hover:text-text inline-flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              Copy {externalId}
            </button>
            <div className="flex items-center gap-2">
              {actionNode}
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-border text-xs font-medium text-text-secondary hover:bg-surface-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
