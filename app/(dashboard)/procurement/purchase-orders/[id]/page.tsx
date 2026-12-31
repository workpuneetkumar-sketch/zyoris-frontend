"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  History,
  Lock,
  PackageCheck,
  RefreshCw,
  Scale,
  Send,
  XCircle,
} from "lucide-react";
import {
  fetchPurchaseOrderById,
  transitionPurchaseOrder,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import {
  ApprovalHistoryTimeline,
  ErpErrorBanner,
  ErpStatusBadge,
} from "@/components/procurement/ProcurementShared";
import {
  computeRemainingQuantity,
  formatCurrencyAmount,
  formatShortDate,
} from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { PurchaseOrder, PurchaseOrderAction } from "@/types/procurement";

export default function PurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";

  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const [acting, setActing] = useState<PurchaseOrderAction | null>(null);
  const [actionComment, setActionComment] = useState("");

  // Amend PO modal
  const [amendOpen, setAmendOpen] = useState(false);
  const [amendReason, setAmendReason] = useState("");
  const [amendDate, setAmendDate] = useState("");
  const [amendAddress, setAmendAddress] = useState("");
  const [amendTerms, setAmendTerms] = useState("");
  const [amendLines, setAmendLines] = useState<PurchaseOrder["lines"]>([]);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchPurchaseOrderById(id);
      setPo(detail);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLifecycle = async (action: PurchaseOrderAction) => {
    if (!po) return;
    setActing(action);
    try {
      const updated = await transitionPurchaseOrder(po.id, {
        action,
        comment: actionComment.trim() || undefined,
      });
      setPo(updated);
      setActionComment("");
      toast.success(`PO ${updated.poNumber} action "${action}" completed.`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action.toLowerCase()} PO.`);
    } finally {
      setActing(null);
    }
  };

  const openAmendModal = () => {
    if (!po) return;
    setAmendReason("");
    setAmendDate(po.expectedDeliveryDate ? po.expectedDeliveryDate.split("T")[0] : "");
    setAmendAddress(po.deliveryAddress || "");
    setAmendTerms(po.paymentTerms || "");
    setAmendLines(po.lines || []);
    setAmendOpen(true);
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!po) return;
    if (!amendReason.trim()) {
      toast.error("Amendment reason is required for audit history.");
      return;
    }
    setActing("AMEND");
    try {
      const updated = await transitionPurchaseOrder(po.id, {
        action: "AMEND",
        reason: amendReason.trim(),
        amendment: {
          expectedDeliveryDate: amendDate,
          deliveryAddress: amendAddress.trim(),
          paymentTerms: amendTerms.trim() || undefined,
          lines: amendLines.map((l) => ({
            productId: l.productId,
            quantity: Number(l.quantity),
            unit: l.unit,
            unitPrice: Number(l.unitPrice),
            discountPercent: l.discountPercent,
            taxRate: l.taxRate,
          })),
        },
      });
      setPo(updated);
      setAmendOpen(false);
      toast.success(`PO amended to version v${updated.version || (po.version || 1) + 1}.`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to amend Purchase Order.");
    } finally {
      setActing(null);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/procurement/purchase-orders"
            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                {po?.poNumber || "Purchase Order"}
              </h1>
              {po && <ErpStatusBadge status={po.status} />}
              {po && (
                <span className="px-2 py-0.5 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-bold text-gray-700">
                  v{po.version || 1}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Vendor: {po?.vendorName || po?.vendorId || "—"}
              {po?.requisitionNumber || po?.requisitionId
                ? ` · Source PR: ${po.requisitionNumber || po.requisitionId}`
                : ""}
              {po?.quoteId ? ` · Quote: ${po.quoteId}` : ""}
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

          {po && ["ISSUED", "PARTIALLY_RECEIVED"].includes(po.status) && (
            <Link
              href={`/procurement/grns?poId=${encodeURIComponent(po.id)}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
            >
              <PackageCheck size={14} />
              Record GRN
            </Link>
          )}

          {po && ["ISSUED", "PARTIALLY_RECEIVED", "COMPLETED", "CLOSED"].includes(po.status) && (
            <Link
              href={`/procurement/three-way-match?poId=${encodeURIComponent(po.id)}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
            >
              <Scale size={14} />
              3-Way Match / Bill
            </Link>
          )}
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner
          error={error}
          endpoint={`/api/procurement/purchase-orders/${id}`}
          onRetry={load}
        />
      )}

      {loading ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-400">
          Loading Purchase Order…
        </div>
      ) : po ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* PO Header Details */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Vendor</p>
                <p className="font-bold text-gray-900 mt-1">{po.vendorName || po.vendorId}</p>
                <p className="text-[10px] font-mono text-gray-400">{po.vendorId}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Delivery Date</p>
                <p className="font-bold text-gray-900 mt-1">
                  {formatShortDate(po.expectedDeliveryDate)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Payment Terms</p>
                <p className="font-bold text-gray-900 mt-1">{po.paymentTerms || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Grand Total</p>
                <p className="text-base font-extrabold text-blue-600 mt-0.5">
                  {formatCurrencyAmount(po.grandTotal, po.currency)}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-4 pt-2 border-t border-gray-100">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Delivery Address &amp; Terms</p>
                <p className="text-gray-800 mt-1">{po.deliveryAddress}</p>
                {po.deliveryTerms && (
                  <p className="text-gray-500 mt-0.5">Terms: {po.deliveryTerms}</p>
                )}
              </div>
            </div>

            {/* PO Lines */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">Purchase Order Lines</h2>
                <div className="text-xs text-gray-600 space-x-3">
                  <span>Subtotal: {formatCurrencyAmount(po.subtotal, po.currency)}</span>
                  <span>Discount: -{formatCurrencyAmount(po.discountTotal, po.currency)}</span>
                  <span>Tax: {formatCurrencyAmount(po.taxTotal, po.currency)}</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                      <th className="px-4 py-3">Product / SKU</th>
                      <th className="px-4 py-3">Ordered</th>
                      <th className="px-4 py-3">Accepted / Rejected</th>
                      <th className="px-4 py-3">Remaining</th>
                      <th className="px-4 py-3">Unit Price</th>
                      <th className="px-4 py-3">Disc / Tax</th>
                      <th className="px-4 py-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {po.lines?.map((l, i) => {
                      const rec = l.receivedQuantity ?? 0;
                      const rem =
                        l.remainingQuantity ?? computeRemainingQuantity(l.quantity, rec);
                      return (
                        <tr key={l.id || i}>
                          <td className="px-4 py-3">
                            <div className="font-bold text-gray-900">
                              {l.productName || l.productId}
                            </div>
                            <div className="text-[10px] font-mono text-gray-400">
                              {l.productCode || l.productId}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-bold text-gray-900">
                            {l.quantity} {l.unit}
                          </td>
                          <td className="px-4 py-3 text-gray-700">
                            <span className="text-emerald-700 font-semibold">
                              {l.acceptedQuantity ?? 0} acc
                            </span>{" "}
                            /{" "}
                            <span className="text-red-600">{l.rejectedQuantity ?? 0} rej</span>
                          </td>
                          <td className="px-4 py-3 font-bold text-amber-700">
                            {rem} {l.unit}
                          </td>
                          <td className="px-4 py-3">
                            {formatCurrencyAmount(l.unitPrice, po.currency)}
                          </td>
                          <td className="px-4 py-3 text-gray-600">
                            {l.discountPercent ?? 0}% / {l.taxRate ?? 0}%
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-gray-900">
                            {formatCurrencyAmount(l.lineTotal, po.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Version & Amendment History */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <History size={16} className="text-blue-600" />
                <h2 className="text-sm font-bold text-gray-900">Amendment &amp; Version History</h2>
              </div>
              {!po.versionHistory || po.versionHistory.length === 0 ? (
                <p className="text-xs text-gray-400">No amendments recorded (original v1).</p>
              ) : (
                <div className="space-y-3">
                  {po.versionHistory.map((ver, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-gray-900">
                          Prior Version v{ver.version} · {ver.amendedByName || "User"}
                        </span>
                        <span className="text-gray-400">{formatShortDate(ver.amendedAt)}</span>
                      </div>
                      <p className="text-gray-700">
                        <strong>Reason:</strong> {ver.reason}
                      </p>
                      <div className="text-[11px] text-gray-600 flex flex-wrap gap-4">
                        {ver.previousTotal != null && (
                          <span>
                            Previous Total: {formatCurrencyAmount(ver.previousTotal, po.currency)}
                          </span>
                        )}
                        {ver.previousDeliveryDate && (
                          <span>
                            Previous Delivery: {formatShortDate(ver.previousDeliveryDate)}
                          </span>
                        )}
                        {ver.previousTerms && <span>Previous Terms: {ver.previousTerms}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Audit History */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-gray-900">Lifecycle Audit Trail</h2>
              <ApprovalHistoryTimeline history={po.approvalHistory} />
            </div>
          </div>

          {/* Right Sidebar: Lifecycle Actions & Linked Docs */}
          <div className="space-y-6">
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900">PO Lifecycle Actions</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Transitions are enforced server-side according to PO state and RBAC permissions.
                </p>
              </div>

              <textarea
                rows={2}
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                placeholder="Optional note / cancellation comment…"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
              />

              <div className="space-y-2">
                {po.status === "DRAFT" && (
                  <button
                    type="button"
                    onClick={() => handleLifecycle("SUBMIT")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Send size={14} /> Submit for Approval
                  </button>
                )}

                {po.status === "PENDING_APPROVAL" && (
                  <button
                    type="button"
                    onClick={() => handleLifecycle("APPROVE")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CheckCircle2 size={14} /> Approve PO
                  </button>
                )}

                {po.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => handleLifecycle("ISSUE")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Send size={14} /> Issue / Send to Supplier
                  </button>
                )}

                {["APPROVED", "ISSUED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                  <button
                    type="button"
                    onClick={openAmendModal}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold disabled:opacity-50"
                  >
                    <Edit3 size={14} /> Amend PO
                  </button>
                )}

                {["ISSUED", "PARTIALLY_RECEIVED", "COMPLETED"].includes(po.status) && (
                  <button
                    type="button"
                    onClick={() => handleLifecycle("CLOSE")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Lock size={14} /> Close PO
                  </button>
                )}

                {["DRAFT", "PENDING_APPROVAL", "APPROVED"].includes(po.status) && (
                  <button
                    type="button"
                    onClick={() => handleLifecycle("CANCEL")}
                    disabled={Boolean(acting)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold disabled:opacity-50"
                  >
                    <XCircle size={14} /> Cancel PO
                  </button>
                )}
              </div>
            </div>

            {/* Linked GRNs & Vendor Bills */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
              <h2 className="text-sm font-bold text-gray-900">Linked GRNs &amp; Vendor Bills</h2>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">GRNs</p>
                {po.grns && po.grns.length > 0 ? (
                  <div className="space-y-1.5">
                    {po.grns.map((g) => (
                      <Link
                        key={g.id}
                        href={`/procurement/grns?poId=${encodeURIComponent(po.id)}`}
                        className="flex items-center justify-between p-2 rounded-lg bg-gray-50 border border-gray-200 hover:bg-gray-100"
                      >
                        <span className="font-bold text-gray-900">{g.grnNumber}</span>
                        <ErpStatusBadge status={g.status} />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-400">No GRNs recorded yet.</p>
                )}
              </div>

              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Vendor Bills</p>
                {po.vendorBills && po.vendorBills.length > 0 ? (
                  <div className="space-y-1.5">
                    {po.vendorBills.map((b) => (
                      <Link
                        key={b.id}
                        href={`/procurement/three-way-match?poId=${encodeURIComponent(po.id)}`}
                        className="flex items-center justify-between p-2 rounded-lg bg-gray-50 border border-gray-200 hover:bg-gray-100"
                      >
                        <span className="font-bold text-gray-900">{b.billNumber}</span>
                        <span className="flex items-center gap-1">
                          <ErpStatusBadge status={b.matchStatus} />
                          <ErpStatusBadge status={b.payableStatus} />
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-400">No vendor bills linked yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Amend PO Modal */}
      <Modal
        isOpen={amendOpen}
        onClose={() => !acting && setAmendOpen(false)}
        title={`Amend ${po?.poNumber || "Purchase Order"}`}
        description="Creates a new PO version while preserving prior values in version history"
        className="bg-white max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAmendOpen(false)}
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="amend-po-form"
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-xl disabled:opacity-50"
            >
              {acting === "AMEND" ? "Amending…" : "Save Amendment"}
            </button>
          </>
        }
      >
        <form id="amend-po-form" onSubmit={handleAmendSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Amendment Reason *</label>
            <textarea
              rows={2}
              required
              value={amendReason}
              onChange={(e) => setAmendReason(e.target.value)}
              placeholder="Explain why quantities, unit prices, or delivery dates changed…"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Expected Delivery Date</label>
              <input
                type="date"
                value={amendDate}
                onChange={(e) => setAmendDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Payment Terms</label>
              <input
                type="text"
                value={amendTerms}
                onChange={(e) => setAmendTerms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Delivery Address</label>
            <input
              type="text"
              value={amendAddress}
              onChange={(e) => setAmendAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="space-y-2">
            <span className="font-bold text-gray-800">Line Quantities &amp; Unit Prices</span>
            {amendLines.map((l, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-5 truncate font-semibold text-gray-900">
                  {l.productName || l.productCode || l.productId}
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={l.quantity}
                    onChange={(e) =>
                      setAmendLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, quantity: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200"
                  />
                </div>
                <div className="col-span-4">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.unitPrice}
                    onChange={(e) =>
                      setAmendLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, unitPrice: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200"
                  />
                </div>
              </div>
            ))}
          </div>
        </form>
      </Modal>
    </div>
  );
}
