"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  MessageSquareWarning,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  fetchRequisitionById,
  fetchRequisitions,
  transitionRequisition,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import {
  ApprovalHistoryTimeline,
  AttachmentDownloadList,
  ErpErrorBanner,
  ErpStatusBadge,
} from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import type { PurchaseRequisition, RequisitionAction } from "@/types/procurement";

const INBOX_TABS = [
  { label: "Pending Review", status: "SUBMITTED" },
  { label: "Changes Requested", status: "CHANGES_REQUESTED" },
  { label: "Approved", status: "APPROVED" },
  { label: "Rejected", status: "REJECTED" },
  { label: "All", status: "" },
];

export default function ProcurementApprovalsInboxPage() {
  const [tabStatus, setTabStatus] = useState("SUBMITTED");
  const [items, setItems] = useState<PurchaseRequisition[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PurchaseRequisition | null>(null);

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const [comment, setComment] = useState("");
  const [acting, setActing] = useState<RequisitionAction | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchRequisitions({
        status: tabStatus || undefined,
        pendingApproval: tabStatus === "SUBMITTED" ? true : undefined,
      });
      setItems(list);
      setSelectedId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [tabStatus]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDecisionError(null);
    fetchRequisitionById(selectedId)
      .then((detail) => {
        if (!cancelled) setSelectedDetail(detail);
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedDetail(items.find((i) => i.id === selectedId) || null);
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, items]);

  const handleDecision = async (action: RequisitionAction) => {
    if (!selectedDetail) return;
    if ((action === "REJECT" || action === "REQUEST_CHANGES") && !comment.trim()) {
      toast.error("Comment is required when rejecting or requesting changes.");
      return;
    }
    setActing(action);
    setDecisionError(null);
    try {
      await transitionRequisition(selectedDetail.id, {
        action,
        comment: comment.trim() || undefined,
      });
      toast.success(`Requisition ${selectedDetail.requisitionNumber} ${action.toLowerCase()}.`);
      setComment("");
      await loadList();
    } catch (err: any) {
      const msg = err?.message || "Approval action denied by server.";
      setDecisionError(msg);
      toast.error(msg);
    } finally {
      setActing(null);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Procurement Approval Inbox
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Review submitted purchase requisitions, approve, reject, or request changes with audit trail.
          </p>
        </div>
        <button
          type="button"
          onClick={loadList}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 self-start"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/procurement/requisitions" onRetry={loadList} />
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {INBOX_TABS.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setTabStatus(tab.status)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              tabStatus === tab.status
                ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Split Master-Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Queue */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
            <span className="text-xs font-bold text-gray-700">Requests ({items.length})</span>
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-400">Loading inbox…</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center">
              <ClipboardCheck size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm font-semibold text-gray-700">Inbox clear</p>
              <p className="text-xs text-gray-400 mt-1">No requisitions in this queue.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-[680px] overflow-y-auto">
              {items.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? "bg-blue-50/70 border-l-4 border-l-blue-600" : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-900">
                        {item.requisitionNumber}
                      </span>
                      <ErpStatusBadge status={item.status} />
                    </div>
                    <p className="text-xs font-semibold text-gray-700 mt-1">
                      {item.requesterName || "Requester"} · {item.department}
                    </p>
                    <p className="text-[11px] text-gray-500 truncate mt-0.5">{item.reason}</p>
                    <p className="text-[10px] text-gray-400 mt-1">
                      Required by {formatShortDate(item.requiredByDate)} · {item.lines?.length || 0} item(s)
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail & Decision Panel */}
        <div className="lg:col-span-7 bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
          {!selectedId ? (
            <div className="py-20 text-center text-xs text-gray-400">
              Select a purchase requisition from the left to inspect and review.
            </div>
          ) : detailLoading && !selectedDetail ? (
            <div className="py-20 text-center text-xs text-gray-400">Loading details…</div>
          ) : selectedDetail ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-900">
                      {selectedDetail.requisitionNumber}
                    </h2>
                    <ErpStatusBadge status={selectedDetail.status} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {selectedDetail.requesterName || "Requester"} · {selectedDetail.department}
                    {selectedDetail.costCenter ? ` (${selectedDetail.costCenter})` : ""} · Needed{" "}
                    {formatShortDate(selectedDetail.requiredByDate)}
                  </p>
                </div>
                <Link
                  href={`/procurement/requisitions/${selectedDetail.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  Full Page <ExternalLink size={12} />
                </Link>
              </div>

              <div className="text-xs">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Reason</p>
                <p className="text-gray-800 mt-1 leading-relaxed">{selectedDetail.reason}</p>
              </div>

              {/* Lines */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2">Qty &amp; Unit</th>
                      <th className="px-3 py-2">Est. Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {selectedDetail.lines?.map((line, i) => (
                      <tr key={line.id || i}>
                        <td className="px-3 py-2 font-semibold text-gray-900">
                          {line.productName || line.productCode || line.productId}
                        </td>
                        <td className="px-3 py-2 text-gray-700">
                          {line.quantity} {line.unit}
                        </td>
                        <td className="px-3 py-2 text-gray-700">
                          {line.estimatedUnitPrice != null
                            ? formatCurrencyAmount(line.estimatedUnitPrice)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedDetail.attachments && selectedDetail.attachments.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-gray-800">Attachments</p>
                  <AttachmentDownloadList attachments={selectedDetail.attachments} />
                </div>
              )}

              {/* Decision Controls */}
              {selectedDetail.status === "SUBMITTED" && (
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                  <p className="text-xs font-bold text-gray-900">Approver Action</p>
                  {decisionError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                      {decisionError}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Comment (required for Reject or Request Changes)…"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleDecision("APPROVE")}
                      disabled={Boolean(acting)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} />
                      {acting === "APPROVE" ? "Approving…" : "Approve"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision("REQUEST_CHANGES")}
                      disabled={Boolean(acting)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold disabled:opacity-50"
                    >
                      <MessageSquareWarning size={14} />
                      {acting === "REQUEST_CHANGES" ? "Requesting…" : "Request Changes"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision("REJECT")}
                      disabled={Boolean(acting)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold disabled:opacity-50"
                    >
                      <XCircle size={14} />
                      {acting === "REJECT" ? "Rejecting…" : "Reject"}
                    </button>
                  </div>
                </div>
              )}

              {/* History */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-gray-800">Approval History</p>
                <ApprovalHistoryTimeline history={selectedDetail.approvalHistory} />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
