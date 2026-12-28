"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { AttachmentDownloadList, ErpErrorBanner } from "@/components/procurement/ProcurementShared";
import { Modal } from "@/components/ui/Modal";
import type { AttachmentRef } from "@/types/procurement";

export type ApiError = Error & { status?: number; endpointNotMounted?: boolean };

export const inputClass = "w-full px-3 py-2 rounded-xl border border-gray-200 bg-white";
export const primaryButton =
  "inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";
export const filterClass = "px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold";

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function InventoryPage({
  title,
  description,
  loading,
  error,
  endpoint,
  onRefresh,
  actions,
  children,
}: {
  title: string;
  description: string;
  loading: boolean;
  error: ApiError | null;
  endpoint: string;
  onRefresh: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">{title}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{description}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={onRefresh} disabled={loading} className={secondaryButton}>
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          {actions}
        </div>
      </div>
      <InventorySubNav />
      {error && <ErpErrorBanner error={error} endpoint={endpoint} onRetry={onRefresh} />}
      {children}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block font-semibold text-gray-700 mb-1">{label}</span>
      {children}
    </label>
  );
}

export function StatCard({ label, value, tone = "text-gray-900" }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
      <p className="text-[11px] font-bold text-gray-400 uppercase">{label}</p>
      <p className={`text-xl font-extrabold mt-1 ${tone}`}>{value}</p>
    </div>
  );
}

export function DataTable({
  columns,
  loading,
  empty,
  isEmpty,
  children,
}: {
  columns: string[];
  loading: boolean;
  empty: string;
  isEmpty: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
              {columns.map((c, i) => (
                <th key={c || i} className="px-4 py-3">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading || isEmpty ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-gray-400">
                  {loading ? "Loading…" : empty}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FormModal({
  isOpen,
  title,
  description,
  submitLabel,
  saving,
  onClose,
  onSubmit,
  children,
}: {
  isOpen: boolean;
  title: string;
  description?: string;
  submitLabel: string;
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  const formId = React.useId();
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !saving && onClose()}
      title={title}
      description={description}
      className="bg-white max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
          >
            Cancel
          </button>
          <button type="submit" form={formId} disabled={saving} className={primaryButton}>
            {saving ? "Saving…" : submitLabel}
          </button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-3 text-xs"
      >
        {children}
      </form>
    </Modal>
  );
}

export interface HistoryItem {
  id: string;
  title: string;
  at: string;
  by?: string | null;
  detail?: React.ReactNode;
  notes?: string | null;
  evidence?: AttachmentRef[] | null;
}

export function HistoryModal({ title, items, onClose }: { title: string; items: HistoryItem[] | null; onClose: () => void }) {
  return (
    <Modal isOpen={Boolean(items)} onClose={onClose} title={title} className="bg-white max-w-xl">
      <ul className="space-y-2.5 text-xs">
        {(items ?? []).map((item) => (
          <li key={item.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-gray-900">{item.title}</span>
              <span className="text-[11px] text-gray-500">{formatDateTime(item.at)}</span>
            </div>
            <div className="text-[11px] text-gray-500">by {item.by || "System"}</div>
            {item.detail && <div className="text-gray-700">{item.detail}</div>}
            {item.notes && <p className="text-gray-700">{item.notes}</p>}
            {item.evidence && item.evidence.length > 0 && <AttachmentDownloadList attachments={item.evidence} />}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
