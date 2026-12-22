"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  CheckCircle2,
  PauseCircle,
  Plus,
  RefreshCw,
  Scale,
} from "lucide-react";
import {
  createVendorBill,
  fetchGrns,
  fetchPurchaseOrderById,
  fetchPurchaseOrders,
  fetchVendorBills,
  fetchVendors,
  transitionVendorBill,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type {
  GoodsReceivedNote,
  PurchaseOrder,
  Vendor,
  VendorBill,
} from "@/types/procurement";

interface BillLineDraft {
  productId: string;
  productLabel: string;
  billedQuantity: string;
  billedUnitPrice: string;
  billedTaxAmount: string;
}

function ThreeWayMatchContent() {
  const searchParams = useSearchParams();
  const paramPoId = searchParams.get("poId") || "";

  const [bills, setBills] = useState<VendorBill[]>([]);
  const [selectedBill, setSelectedBill] = useState<VendorBill | null>(null);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [grns, setGrns] = useState<GoodsReceivedNote[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Record Vendor Bill modal
  const [billModalOpen, setBillModalOpen] = useState(Boolean(paramPoId));
  const [billNumber, setBillNumber] = useState("");
  const [poId, setPoId] = useState(paramPoId);
  const [grnId, setGrnId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [billDate, setBillDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const [currency, setCurrency] = useState("INR");
  const [notes, setNotes] = useState("");
  const [billLines, setBillLines] = useState<BillLineDraft[]>([]);
  const [savingBill, setSavingBill] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [billList, poList, grnList, vendorList] = await Promise.all([
        fetchVendorBills(paramPoId || undefined),
        fetchPurchaseOrders().catch(() => [] as PurchaseOrder[]),
        fetchGrns(paramPoId || undefined).catch(() => [] as GoodsReceivedNote[]),
        fetchVendors().catch(() => [] as Vendor[]),
      ]);
      setBills(billList);
      setSelectedBill((prev) =>
        prev ? billList.find((b) => b.id === prev.id) || billList[0] || null : billList[0] || null
      );
      setOrders(poList);
      setGrns(grnList);
      setVendors(vendorList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [paramPoId]);

  useEffect(() => {
    load();
  }, [load]);

  const populateFromPo = useCallback(async (selectedPoId: string) => {
    setPoId(selectedPoId);
    if (!selectedPoId) return;
    try {
      const po = await fetchPurchaseOrderById(selectedPoId);
      setVendorId(po.vendorId);
      setCurrency(po.currency || "INR");
      setGrnId(po.grns?.[0]?.id || "");
      setBillLines(
        (po.lines || []).map((l) => {
          const qty = l.acceptedQuantity ?? l.quantity;
          const tax = ((qty * l.unitPrice) * (l.taxRate ?? 0)) / 100;
          return {
            productId: l.productId,
            productLabel: l.productName || l.productCode || l.productId,
            billedQuantity: String(qty),
            billedUnitPrice: String(l.unitPrice),
            billedTaxAmount: String(Number(tax.toFixed(2))),
          };
        })
      );
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (paramPoId) populateFromPo(paramPoId);
  }, [paramPoId, populateFromPo]);

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billNumber.trim() || !poId || !vendorId) {
      toast.error("Bill Number, Purchase Order, and Canonical Vendor are required.");
      return;
    }
    setSavingBill(true);
    try {
      const created = await createVendorBill({
        billNumber: billNumber.trim(),
        poId,
        grnId: grnId || undefined,
        vendorId,
        billDate,
        dueDate,
        currency,
        notes: notes.trim() || undefined,
        lines: billLines.map((l) => ({
          productId: l.productId,
          billedQuantity: Number(l.billedQuantity),
          billedUnitPrice: Number(l.billedUnitPrice),
          billedTaxAmount: Number(l.billedTaxAmount) || 0,
        })),
      });
      toast.success(`Vendor Bill ${created.billNumber} recorded (${created.matchStatus}).`);
      setBillModalOpen(false);
      await load();
      setSelectedBill(created);
    } catch (err: any) {
      toast.error(err?.message || "Failed to record vendor bill.");
    } finally {
      setSavingBill(false);
    }
  };

  const handleBillAction = async (
    bill: VendorBill,
    action: "RECHECK_MATCH" | "APPROVE_PAYABLE" | "HOLD" | "MARK_PAID"
  ) => {
    try {
      const updated = await transitionVendorBill(bill.id, { action });
      toast.success(`Bill ${bill.billNumber}: ${action.replace(/_/g, " ")} completed.`);
      await load();
      setSelectedBill(updated);
    } catch (err: any) {
      toast.error(err?.message || "Action rejected by backend.");
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Three-Way Matching &amp; Vendor Bills
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Compare Purchase Order, GRN accepted quantities, and Om Vendor Bills. Backend match status governs payable eligibility.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setBillModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus size={14} />
            Record Vendor Bill
          </button>
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/procurement/vendor-bills" onRetry={load} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 text-xs font-bold text-gray-700">
            Vendor Bills ({bills.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-400">Loading bills…</div>
          ) : bills.length === 0 ? (
            <div className="p-10 text-center">
              <Scale size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm font-semibold text-gray-700">No vendor bills recorded</p>
              <p className="text-xs text-gray-400 mt-1">
                Record a vendor bill against a PO &amp; GRN to run three-way matching.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-[640px] overflow-y-auto">
              {bills.map((b) => {
                const active = selectedBill?.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBill(b)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? "bg-blue-50/70 border-l-4 border-l-blue-600" : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-900">{b.billNumber}</span>
                      <ErpStatusBadge status={b.matchStatus} />
                    </div>
                    <p className="text-xs font-semibold text-gray-700 mt-1">
                      {b.vendorName || b.vendorId}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1">
                      <span>PO: {b.poNumber || b.poId}</span>
                      <span className="font-bold text-gray-900">
                        {formatCurrencyAmount(b.totalAmount, b.currency)}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ErpStatusBadge status={b.payableStatus} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Three-Way Comparison View */}
        <div className="lg:col-span-8 bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
          {!selectedBill ? (
            <div className="py-20 text-center text-xs text-gray-400">
              Select a vendor bill to inspect its three-way match against PO and GRN.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-gray-900">{selectedBill.billNumber}</h2>
                    <ErpStatusBadge status={selectedBill.matchStatus} />
                    <ErpStatusBadge status={selectedBill.payableStatus} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Vendor: <strong>{selectedBill.vendorName || selectedBill.vendorId}</strong> · PO:{" "}
                    <strong>{selectedBill.poNumber || selectedBill.poId}</strong> · GRN:{" "}
                    <strong>{selectedBill.grnNumber || selectedBill.grnId || "Not linked"}</strong> · Due{" "}
                    {formatShortDate(selectedBill.dueDate)}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleBillAction(selectedBill, "RECHECK_MATCH")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <RefreshCw size={12} /> Re-check Match
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBillAction(selectedBill, "HOLD")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <PauseCircle size={12} /> Hold Payable
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBillAction(selectedBill, "APPROVE_PAYABLE")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <CheckCircle2 size={12} /> Approve Payable
                  </button>
                </div>
              </div>

              {/* Mismatch Reasons Banner */}
              {selectedBill.mismatchReasons && selectedBill.mismatchReasons.length > 0 && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-1 text-xs">
                  <div className="flex items-center gap-2 font-bold text-red-800">
                    <AlertTriangle size={15} />
                    Backend Mismatch Flags Detected
                  </div>
                  <ul className="list-disc pl-5 text-red-700 space-y-0.5">
                    {selectedBill.mismatchReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Line-by-line PO vs GRN vs Bill comparison */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                        <th className="px-3 py-2.5">Product</th>
                        <th className="px-3 py-2.5">PO Qty</th>
                        <th className="px-3 py-2.5">GRN Accepted</th>
                        <th className="px-3 py-2.5">Billed Qty</th>
                        <th className="px-3 py-2.5">PO Price</th>
                        <th className="px-3 py-2.5">Billed Price</th>
                        <th className="px-3 py-2.5">PO / Billed Tax</th>
                        <th className="px-3 py-2.5">Line Match</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedBill.matchLines?.map((ml, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5 font-semibold text-gray-900">
                            {ml.productName || ml.productCode || ml.productId}
                          </td>
                          <td className="px-3 py-2.5">{ml.poQuantity}</td>
                          <td className="px-3 py-2.5 font-bold text-emerald-700">
                            {ml.grnAcceptedQuantity}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-bold ${
                              ml.billedQuantity !== ml.grnAcceptedQuantity
                                ? "text-red-600"
                                : "text-gray-900"
                            }`}
                          >
                            {ml.billedQuantity}
                          </td>
                          <td className="px-3 py-2.5">
                            {formatCurrencyAmount(ml.poUnitPrice, selectedBill.currency)}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-bold ${
                              ml.billedUnitPrice !== ml.poUnitPrice ? "text-red-600" : "text-gray-900"
                            }`}
                          >
                            {formatCurrencyAmount(ml.billedUnitPrice, selectedBill.currency)}
                          </td>
                          <td className="px-3 py-2.5 text-gray-600">
                            {formatCurrencyAmount(ml.poTaxAmount, selectedBill.currency)} /{" "}
                            {formatCurrencyAmount(ml.billedTaxAmount, selectedBill.currency)}
                          </td>
                          <td className="px-3 py-2.5">
                            <ErpStatusBadge status={ml.lineMatchStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Record Vendor Bill Modal */}
      <Modal
        isOpen={billModalOpen}
        onClose={() => !savingBill && setBillModalOpen(false)}
        title="Record Vendor Bill (Three-Way Match)"
        description="Links supplier invoice to PO and GRN; server computes match status and payable eligibility"
        className="bg-white max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBillModalOpen(false)}
              disabled={savingBill}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vendor-bill-form"
              disabled={savingBill}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {savingBill ? "Checking Match…" : "Save & Run 3-Way Match"}
            </button>
          </>
        }
      >
        <form id="vendor-bill-form" onSubmit={handleCreateBill} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bill Number *</label>
              <input
                type="text"
                required
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="e.g. INV-SUP-2026-01"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Purchase Order *</label>
              <select
                required
                value={poId}
                onChange={(e) => populateFromPo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select PO…</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.poNumber} · {o.vendorName || o.vendorId}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Linked GRN</label>
              <select
                value={grnId}
                onChange={(e) => setGrnId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Auto / All PO GRNs</option>
                {grns
                  .filter((g) => !poId || g.poId === poId)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.grnNumber} ({formatShortDate(g.receivedDate)})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Canonical Vendor *</label>
              <select
                required
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select vendor…</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.vendorCode || v.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bill Date *</label>
              <input
                type="date"
                required
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-gray-800">Billed Line Quantities, Prices &amp; Tax</p>
            {billLines.map((l, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 items-center"
              >
                <div className="col-span-4 font-semibold text-gray-900 truncate">
                  {l.productLabel}
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.billedQuantity}
                    onChange={(e) =>
                      setBillLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, billedQuantity: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Qty"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.billedUnitPrice}
                    onChange={(e) =>
                      setBillLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, billedUnitPrice: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Unit Price"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.billedTaxAmount}
                    onChange={(e) =>
                      setBillLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, billedTaxAmount: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Tax Amt"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function ThreeWayMatchPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading 3-Way Match…</div>}
    >
      <ThreeWayMatchContent />
    </Suspense>
  );
}
