"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  MessageSquareWarning,
  RefreshCw,
  Send,
  ShoppingCart,
  XCircle,
} from "lucide-react";
import {
  fetchRequisitionById,
  transitionRequisition,
  updateRequisitionDraft,
} from "@/lib/api/procurementApi";
import { fetchInventoryProducts } from "@/lib/api/inventoryApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import {
  ApprovalHistoryTimeline,
  AttachmentDownloadList,
  AttachmentUploader,
  ErpErrorBanner,
  ErpStatusBadge,
} from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { AttachmentRef, PurchaseRequisition, RequisitionAction } from "@/types/procurement";
import type { InventoryProduct } from "@/types/inventory";

export default function RequisitionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";

  const [req, setReq] = useState<PurchaseRequisition | null>(null);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const [comment, setComment] = useState("");
  const [acting, setActing] = useState<RequisitionAction | null>(null);

  // Draft edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editDept, setEditDept] = useState("");
  const [editCostCenter, setEditCostCenter] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editAttachments, setEditAttachments] = useState<AttachmentRef[]>([]);
  const [editLines, setEditLines] = useState<PurchaseRequisition["lines"]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, prods] = await Promise.all([
        fetchRequisitionById(id),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
      ]);
      setReq(detail);
      setProducts(prods);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (action: RequisitionAction) => {
    if ((action === "REJECT" || action === "REQUEST_CHANGES") && !comment.trim()) {
      toast.error("Please enter an approver comment explaining the rejection or requested changes.");
      return;
    }
    setActing(action);
    try {
      const updated = await transitionRequisition(id, {
        action,
        comment: comment.trim() || undefined,
      });
      setReq(updated);
      setComment("");
      toast.success(`Requisition updated (${action.replace(/_/g, " ")}).`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Action denied or failed.");
    } finally {
      setActing(null);
    }
  };

  const openEditModal = () => {
    if (!req) return;
    setEditDept(req.department || "");
    setEditCostCenter(req.costCenter || "");
    setEditDate(req.requiredByDate ? req.requiredByDate.split("T")[0] : "");
    setEditReason(req.reason || "");
    setEditAttachments(req.attachments || []);
    setEditLines(req.lines?.length ? req.lines : []);
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!req) return;
    setSavingEdit(true);
    try {
      await updateRequisitionDraft(req.id, {
        department: editDept.trim(),
        costCenter: editCostCenter.trim() || undefined,
        requiredByDate: editDate,
        reason: editReason.trim(),
        attachments: editAttachments,
        lines: editLines.map((l) => ({
          productId: l.productId,
          quantity: Number(l.quantity),
          unit: l.unit,
          estimatedUnitPrice: l.estimatedUnitPrice,
          notes: l.notes,
        })),
      });
      toast.success("Requisition draft updated.");
      setEditOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update requisition.");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/procurement/requisitions"
            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                {req?.requisitionNumber || "Purchase Requisition"}
              </h1>
              {req && <ErpStatusBadge status={req.status} />}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {req?.nextStep ? `Next step: ${req.nextStep}` : "Internal purchase request detail & audit trail"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          {req && (req.status === "DRAFT" || req.status === "CHANGES_REQUESTED") && (
            <>
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <Edit3 size={13} />
                Edit Draft
              </button>
              <button
                type="button"
                onClick={() => handleAction("SUBMIT")}
                disabled={Boolean(acting)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                <Send size={13} />
                {acting === "SUBMIT" ? "Submitting…" : "Submit for Approval"}
              </button>
            </>
          )}

          {req && req.status === "APPROVED" && (
            <>
              <Link
                href={`/procurement/rfqs?requisitionId=${encodeURIComponent(req.id)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shadow-sm"
              >
                <FileSpreadsheet size={13} />
                Create RFQ
              </Link>
              <Link
                href={`/procurement/purchase-orders?requisitionId=${encodeURIComponent(req.id)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
              >
                <ShoppingCart size={13} />
                Create PO
              </Link>
            </>
          )}
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner
          error={error}
          endpoint={`/api/procurement/requisitions/${id}`}
          onRetry={load}
        />
      )}

      {loading ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-400">
          Loading requisition details…
        </div>
      ) : req ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Metadata Card */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Requester</p>
                <p className="font-bold text-gray-900 mt-1">{req.requesterName || req.requesterId || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Department / Cost Centre</p>
                <p className="font-bold text-gray-900 mt-1">
                  {req.department}
                  {req.costCenter ? ` (${req.costCenter})` : ""}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Required-By Date</p>
                <p className="font-bold text-gray-900 mt-1">{formatShortDate(req.requiredByDate)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Created</p>
                <p className="font-bold text-gray-900 mt-1">{formatShortDate(req.createdAt)}</p>
              </div>
              <div className="col-span-2 sm:col-span-4 pt-2 border-t border-gray-100">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Business Reason</p>
                <p className="text-gray-800 mt-1 leading-relaxed">{req.reason}</p>
              </div>
              {req.latestComment && (
                <div className="col-span-2 sm:col-span-4 p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                    Latest Approver Comment
                  </p>
                  <p className="text-amber-900 mt-1">{req.latestComment}</p>
                </div>
              )}
            </div>

            {/* Line Items */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50">
                <h2 className="text-sm font-bold text-gray-900">Requested Line Items</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                      <th className="px-4 py-3">Canonical Product / SKU</th>
                      <th className="px-4 py-3">Quantity</th>
                      <th className="px-4 py-3">Unit</th>
                      <th className="px-4 py-3">Est. Unit Price</th>
                      <th className="px-4 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {req.lines?.map((line, i) => (
                      <tr key={line.id || i}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-gray-900">
                            {line.productName || line.productId}
                          </div>
                          <div className="text-[11px] text-gray-400 font-mono">
                            {line.productCode || line.productId}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold text-gray-900">{line.quantity}</td>
                        <td className="px-4 py-3 text-gray-700">{line.unit}</td>
                        <td className="px-4 py-3 text-gray-700">
                          {line.estimatedUnitPrice != null
                            ? formatCurrencyAmount(line.estimatedUnitPrice)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-gray-500">{line.notes || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Approval History */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-gray-900">Approval &amp; Audit History</h2>
              <ApprovalHistoryTimeline history={req.approvalHistory} />
            </div>
          </div>

          {/* Right Sidebar: Approver Actions & Attachments */}
          <div className="space-y-6">
            {req.status === "SUBMITTED" && (
              <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Approval Decision</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Server verifies approver authority from your authenticated session.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Approver Comment
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add approval note, change request details, or rejection reason…"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handleAction("APPROVE")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CheckCircle2 size={14} />
                    {acting === "APPROVE" ? "Approving…" : "Approve Request"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction("REQUEST_CHANGES")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold disabled:opacity-50"
                  >
                    <MessageSquareWarning size={14} />
                    {acting === "REQUEST_CHANGES" ? "Sending…" : "Request Changes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction("REJECT")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    {acting === "REJECT" ? "Rejecting…" : "Reject Request"}
                  </button>
                </div>
              </div>
            )}

            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-gray-900">Attachments</h2>
              <AttachmentDownloadList attachments={req.attachments} />
            </div>

            {(req.linkedRfqId || req.linkedPoId) && (
              <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-2 text-xs">
                <h2 className="text-sm font-bold text-gray-900">Linked Sourcing &amp; Orders</h2>
                {req.linkedRfqId && (
                  <Link
                    href={`/procurement/rfqs/${req.linkedRfqId}`}
                    className="block p-2.5 rounded-xl bg-violet-50 border border-violet-200 text-violet-800 font-semibold hover:underline"
                  >
                    Open Linked RFQ →
                  </Link>
                )}
                {req.linkedPoId && (
                  <Link
                    href={`/procurement/purchase-orders/${req.linkedPoId}`}
                    className="block p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold hover:underline"
                  >
                    Open Linked Purchase Order →
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Edit Draft Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => !savingEdit && setEditOpen(false)}
        title="Edit Purchase Requisition Draft"
        className="bg-white max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              disabled={savingEdit}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-pr-form"
              disabled={savingEdit}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {savingEdit ? "Saving…" : "Save Changes"}
            </button>
          </>
        }
      >
        <form id="edit-pr-form" onSubmit={handleSaveEdit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Department *</label>
              <input
                type="text"
                required
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Cost Centre</label>
              <input
                type="text"
                value={editCostCenter}
                onChange={(e) => setEditCostCenter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Required-By Date *</label>
              <input
                type="date"
                required
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="space-y-2">
            <span className="font-bold text-gray-800">Items</span>
            {editLines.map((line, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <div className="col-span-6">
                  {products.length > 0 ? (
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const prod = products.find((p) => p.id === e.target.value);
                        setEditLines((prev) =>
                          prev.map((l, idx) =>
                            idx === i
                              ? { ...l, productId: e.target.value, unit: prod?.unitOfMeasure || l.unit }
                              : l
                          )
                        );
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={line.productId}
                      onChange={(e) =>
                        setEditLines((prev) =>
                          prev.map((l, idx) => (idx === i ? { ...l, productId: e.target.value } : l))
                        )
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200"
                    />
                  )}
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={line.quantity}
                    onChange={(e) =>
                      setEditLines((prev) =>
                        prev.map((l, idx) =>
                          idx === i ? { ...l, quantity: Number(e.target.value) } : l
                        )
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-gray-200"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="text"
                    value={line.unit}
                    onChange={(e) =>
                      setEditLines((prev) =>
                        prev.map((l, idx) => (idx === i ? { ...l, unit: e.target.value } : l))
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-gray-200"
                  />
                </div>
              </div>
            ))}
          </div>
          <AttachmentUploader
            attachments={editAttachments}
            onChange={setEditAttachments}
            disabled={savingEdit}
          />
        </form>
      </Modal>
    </div>
  );
}
