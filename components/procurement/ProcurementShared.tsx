"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  History,
  Loader2,
  Paperclip,
  RefreshCw,
  ServerOff,
  Trash2,
  Upload,
} from "lucide-react";
import { getUploadDownloadUrl, uploadFile } from "@/lib/api/uploadsApi";
import { formatShortDate } from "@/lib/utils/erpHelpers";
import type { ApprovalHistoryEntry, AttachmentRef } from "@/types/procurement";

const BADGE_STYLES: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-700 border-gray-200",
  SUBMITTED: "bg-blue-50 text-blue-700 border-blue-200",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_MATCH: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_GRN: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_BILL: "bg-amber-50 text-amber-700 border-amber-200",
  CHANGES_REQUESTED: "bg-orange-50 text-orange-700 border-orange-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ELIGIBLE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MATCHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  POSTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ISSUED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  OPEN: "bg-blue-50 text-blue-700 border-blue-200",
  EVALUATING: "bg-violet-50 text-violet-700 border-violet-200",
  AWARDED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PARTIALLY_RECEIVED: "bg-amber-50 text-amber-700 border-amber-200",
  PARTIAL: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  RECORDED: "bg-blue-50 text-blue-700 border-blue-200",
  CONVERTED_TO_RFQ: "bg-indigo-50 text-indigo-700 border-indigo-200",
  CONVERTED_TO_PO: "bg-purple-50 text-purple-700 border-purple-200",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-200",
  INACTIVE: "bg-gray-100 text-gray-600 border-gray-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
  BLOCKED: "bg-red-50 text-red-700 border-red-200",
  HOLD: "bg-orange-50 text-orange-700 border-orange-200",
  QUANTITY_MISMATCH: "bg-red-50 text-red-700 border-red-200",
  PRICE_MISMATCH: "bg-red-50 text-red-700 border-red-200",
  TAX_MISMATCH: "bg-red-50 text-red-700 border-red-200",
  VENDOR_MISMATCH: "bg-red-50 text-red-700 border-red-200",
  MULTI_MISMATCH: "bg-red-50 text-red-700 border-red-200",
  INVITED: "bg-blue-50 text-blue-700 border-blue-200",
  VIEWED: "bg-sky-50 text-sky-700 border-sky-200",
  QUOTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DECLINED: "bg-gray-100 text-gray-600 border-gray-200",
  EXPIRED: "bg-red-50 text-red-700 border-red-200",
  QUARANTINED: "bg-amber-50 text-amber-700 border-amber-200",
  DAMAGED: "bg-red-50 text-red-700 border-red-200",
  CONFIRMED: "bg-blue-50 text-blue-700 border-blue-200",
  STOCK_RESERVED: "bg-sky-50 text-sky-700 border-sky-200",
  PICKING: "bg-indigo-50 text-indigo-700 border-indigo-200",
  PACKED: "bg-violet-50 text-violet-700 border-violet-200",
  PARTIALLY_DISPATCHED: "bg-amber-50 text-amber-700 border-amber-200",
  DISPATCHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  BACKORDER: "bg-orange-50 text-orange-700 border-orange-200",
  FAILED_DELIVERY: "bg-red-50 text-red-700 border-red-200",
  RETURNED: "bg-orange-50 text-orange-700 border-orange-200",
  DEDUCTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  NOT_TRIGGERED: "bg-gray-100 text-gray-600 border-gray-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  INELIGIBLE: "bg-red-50 text-red-700 border-red-200",
  REVERSAL_REQUIRED: "bg-orange-50 text-orange-700 border-orange-200",
  PREPARED: "bg-blue-50 text-blue-700 border-blue-200",
  VALIDATED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  EXPORTED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  PORTAL_FILING_NOT_CONNECTED: "bg-amber-50 text-amber-800 border-amber-200",
  READY_FOR_MANUAL_PORTAL_UPLOAD: "bg-sky-50 text-sky-700 border-sky-200",
  FILED_VERIFIED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DEPOSITED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING_CHALLAN: "bg-amber-50 text-amber-700 border-amber-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  CHANGED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  RELEASED: "bg-slate-100 text-slate-700 border-slate-200",
  FULFILLED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PARTIALLY_FULFILLED: "bg-amber-50 text-amber-700 border-amber-200",
  FULLY_RECEIVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PARTIALLY_REJECTED: "bg-orange-50 text-orange-700 border-orange-200",
  MISMATCH_HOLD: "bg-red-50 text-red-700 border-red-200",
  APPROVED_OVERRIDE: "bg-purple-50 text-purple-700 border-purple-200",
  ON_HOLD: "bg-orange-50 text-orange-700 border-orange-200",
  NOT_ON_PURCHASE_ORDER: "bg-red-50 text-red-700 border-red-200",
  PARTIALLY_PAID: "bg-amber-50 text-amber-700 border-amber-200",
  READY_FOR_REVIEW: "bg-blue-50 text-blue-700 border-blue-200",
  DISPUTED: "bg-orange-50 text-orange-700 border-orange-200",
  NOT_DEDUCTED: "bg-gray-100 text-gray-600 border-gray-200",
  MISMATCHED: "bg-red-50 text-red-700 border-red-200",
  SUPPLIER_RECORD_MISSING: "bg-amber-50 text-amber-700 border-amber-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function ErpStatusBadge({ status }: { status?: string | null }) {
  const normalized = (status || "UNKNOWN").toUpperCase();
  const cls = BADGE_STYLES[normalized] || "bg-gray-100 text-gray-700 border-gray-200";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border uppercase tracking-wide whitespace-nowrap ${cls}`}
    >
      {normalized.replace(/_/g, " ")}
    </span>
  );
}

export function ErpErrorBanner({
  error,
  endpoint,
  onRetry,
}: {
  error: (Error & { status?: number; endpointNotMounted?: boolean }) | string | null;
  endpoint?: string;
  onRetry?: () => void;
}) {
  if (!error) return null;
  const message = typeof error === "string" ? error : error.message;
  const is404 =
    typeof error !== "string" && (error.endpointNotMounted || error.status === 404);

  return (
    <div
      className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        is404
          ? "bg-amber-50 border-amber-200 text-amber-900"
          : "bg-red-50 border-red-200 text-red-900"
      }`}
    >
      <div className="flex items-start gap-3">
        {is404 ? (
          <ServerOff size={18} className="text-amber-600 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle size={18} className="text-red-600 shrink-0 mt-0.5" />
        )}
        <div className="text-xs space-y-1">
          <p className="font-bold">
            {is404
              ? `Backend endpoint not mounted yet${endpoint ? ` (${endpoint})` : ""}`
              : "Request failed"}
          </p>
          <p className="opacity-90">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-semibold text-gray-800 hover:bg-gray-50 shrink-0 self-start sm:self-center"
        >
          <RefreshCw size={13} />
          Retry
        </button>
      )}
    </div>
  );
}

export function AttachmentUploader({
  attachments,
  onChange,
  disabled,
  label = "Attachments",
}: {
  attachments: AttachmentRef[];
  onChange: (next: AttachmentRef[]) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const uploaded = await uploadFile(file);
      onChange([
        ...attachments,
        {
          fileUploadId: uploaded.fileUploadId || uploaded.id,
          fileName: uploaded.fileName || file.name,
          fileType: uploaded.fileType || file.type,
          fileSize: uploaded.fileSize || file.size,
          url: uploaded.url || uploaded.downloadUrl,
        },
      ]);
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload attachment.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700">{label}</span>
        <label
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer ${
            disabled || uploading ? "opacity-50 pointer-events-none" : ""
          }`}
        >
          {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
          <span>{uploading ? "Uploading…" : "Upload File"}</span>
          <input type="file" className="hidden" onChange={handleFileSelect} disabled={disabled || uploading} />
        </label>
      </div>
      {uploadError && <p className="text-xs text-red-600 font-medium">{uploadError}</p>}
      {attachments.length > 0 && (
        <ul className="space-y-1.5">
          {attachments.map((att, idx) => (
            <li
              key={`${att.fileUploadId}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Paperclip size={13} className="text-blue-600 shrink-0" />
                <span className="truncate font-medium text-gray-800">{att.fileName}</span>
              </div>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange(attachments.filter((_, i) => i !== idx))}
                  className="text-gray-400 hover:text-red-600 p-1"
                  title="Remove attachment"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AttachmentDownloadList({ attachments }: { attachments?: AttachmentRef[] }) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  if (!attachments || attachments.length === 0) {
    return <p className="text-xs text-gray-400">No attachments uploaded.</p>;
  }

  const handleDownload = async (att: AttachmentRef) => {
    if (att.url) {
      window.open(att.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (!att.fileUploadId) return;
    setDownloadingId(att.fileUploadId);
    try {
      const signed = await getUploadDownloadUrl(att.fileUploadId);
      window.open(signed, "_blank", "noopener,noreferrer");
    } catch {
      // ignore
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <ul className="space-y-1.5">
      {attachments.map((att, i) => (
        <li
          key={`${att.fileUploadId}-${i}`}
          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={14} className="text-blue-600 shrink-0" />
            <span className="truncate font-medium text-gray-800">{att.fileName || att.fileUploadId}</span>
          </div>
          <button
            type="button"
            onClick={() => handleDownload(att)}
            disabled={downloadingId === att.fileUploadId}
            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold shrink-0"
          >
            {downloadingId === att.fileUploadId ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Download size={13} />
            )}
            <span>View</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ApprovalHistoryTimeline({ history }: { history?: ApprovalHistoryEntry[] }) {
  if (!history || history.length === 0) {
    return <p className="text-xs text-gray-400">No audit history entries yet.</p>;
  }

  return (
    <div className="space-y-3">
      {history.map((entry, idx) => (
        <div
          key={entry.id || idx}
          className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200"
        >
          <div className="p-1.5 rounded-lg bg-white border border-gray-200 text-blue-600 shrink-0 mt-0.5">
            <History size={13} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <ErpStatusBadge status={entry.action} />
                <span className="text-xs font-bold text-gray-900">
                  {entry.actorName || entry.actorId || "System"}
                </span>
                {entry.actorRole && (
                  <span className="text-[10px] font-semibold text-gray-500 uppercase">
                    {entry.actorRole}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-gray-400">{formatShortDate(entry.createdAt)}</span>
            </div>
            {entry.comment && (
              <p className="text-xs text-gray-700 mt-1.5 leading-relaxed">{entry.comment}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
