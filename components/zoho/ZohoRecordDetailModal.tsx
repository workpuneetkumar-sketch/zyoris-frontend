"use client";

import React from "react";
import { Copy, X } from "lucide-react";
import { toast } from "sonner";
import type { SyncedIntegrationRecord } from "@/lib/api/integrationsApi";
import {
  formatZohoAmount,
  formatZohoDate,
  mapZohoAccountRow,
  mapZohoContactRow,
  mapZohoDealRow,
  mapZohoLeadRow,
  type ZohoTabKey,
} from "@/lib/zoho/zohoDashboardHelpers";
import { RazorpayStatusBadge } from "@/components/razorpay/RazorpayStatusBadge";

interface ZohoRecordDetailModalProps {
  record: SyncedIntegrationRecord | null;
  entityType: ZohoTabKey;
  onClose: () => void;
}

export function ZohoRecordDetailModal({
  record,
  entityType,
  onClose,
}: ZohoRecordDetailModalProps) {
  if (!record) return null;

  const copyVal = (label: string, value: string) => {
    if (!value || value === "—") return;
    navigator.clipboard?.writeText(value);
    toast.success(`${label} copied.`);
  };

  let title = "Zoho CRM Record";
  let externalId = record.externalId || "—";
  let status: string | null = null;
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [];

  if (entityType === "accounts") {
    const a = mapZohoAccountRow(record);
    title = "Zoho Account Details";
    externalId = a.accountId;
    rows.push(
      { label: "Zoho Account ID", value: a.accountId, mono: true },
      { label: "Account Name", value: a.name },
      { label: "Website", value: a.website },
      { label: "Industry", value: a.industry },
      { label: "Phone", value: a.phone, mono: true },
      { label: "Employees", value: a.employees },
      { label: "Location", value: a.location },
      { label: "Description", value: a.description },
      { label: "Modified", value: formatZohoDate(a.modifiedAt) },
    );
  } else if (entityType === "contacts") {
    const c = mapZohoContactRow(record);
    title = "Zoho Contact Details";
    externalId = c.contactId;
    rows.push(
      { label: "Zoho Contact ID", value: c.contactId, mono: true },
      { label: "Name", value: c.name },
      { label: "Email", value: c.email },
      { label: "Phone", value: c.phone, mono: true },
      { label: "Title", value: c.title },
      {
        label: "Linked Account",
        value: c.companyName
          ? `${c.companyName}${c.companyExternalId ? ` (${c.companyExternalId})` : ""}`
          : c.companyExternalId || "—",
      },
      { label: "Location", value: c.location },
      { label: "Modified", value: formatZohoDate(c.modifiedAt) },
    );
  } else if (entityType === "leads") {
    const l = mapZohoLeadRow(record);
    title = "Zoho Lead Details";
    externalId = l.leadId;
    status = l.status;
    rows.push(
      { label: "Zoho Lead ID", value: l.leadId, mono: true },
      { label: "Name", value: l.name },
      { label: "Email", value: l.email },
      { label: "Phone", value: l.phone, mono: true },
      { label: "Company", value: l.company },
      { label: "Designation", value: l.designation },
      { label: "Location", value: l.location },
      { label: "Modified", value: formatZohoDate(l.modifiedAt) },
    );
  } else if (entityType === "deals") {
    const d = mapZohoDealRow(record);
    title = "Zoho Deal Details";
    externalId = d.dealId;
    status = d.stage;
    rows.push(
      { label: "Zoho Deal ID", value: d.dealId, mono: true },
      { label: "Deal Name", value: d.name },
      { label: "Amount", value: formatZohoAmount(d.amount, d.currency) },
      { label: "Stage", value: d.stage },
      { label: "Closing Date", value: d.closeDate ? formatZohoDate(d.closeDate) : "—" },
      {
        label: "Linked Account",
        value: d.companyName
          ? `${d.companyName}${d.companyExternalId ? ` (${d.companyExternalId})` : ""}`
          : d.companyExternalId || "—",
      },
      {
        label: "Linked Contact",
        value: d.contactName
          ? `${d.contactName}${d.contactExternalId ? ` (${d.contactExternalId})` : ""}`
          : d.contactExternalId || "—",
      },
      { label: "Modified", value: formatZohoDate(d.modifiedAt) },
    );
  }

  if (record.internalId) {
    rows.push({ label: "Zyoris Local ID", value: record.internalId, mono: true });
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
                      onClick={() => copyVal(row.label, row.value)}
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
              onClick={() => copyVal("Zoho ID", externalId)}
              className="text-[11px] text-text-muted hover:text-text inline-flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              Copy {externalId}
            </button>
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
  );
}
