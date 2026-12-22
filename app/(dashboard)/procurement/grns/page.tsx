"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { PackageCheck, Plus, RefreshCw, RotateCcw } from "lucide-react";
import {
  createGrn,
  createPurchaseReturn,
  fetchGrns,
  fetchPurchaseOrderById,
  fetchPurchaseOrders,
  fetchPurchaseReturns,
} from "@/lib/api/procurementApi";
import { fetchWarehouses } from "@/lib/api/inventoryApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { computeRemainingQuantity, formatShortDate } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { GoodsReceivedNote, PurchaseOrder, PurchaseReturn } from "@/types/procurement";
import type { Warehouse } from "@/types/inventory";

interface GrnLineDraft {
  poLineId?: string;
  productId: string;
  productLabel: string;
  unit: string;
  orderedQuantity: number;
  previouslyReceivedQuantity: number;
  remainingQuantity: number;
  receivedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  warehouseId: string;
  locationId: string;
  batchNumber: string;
  expiryDate: string;
  rejectionReason: string;
}

interface ReturnLineDraft {
  grnLineId?: string;
  productId: string;
  productLabel: string;
  maxReturnable: number;
  returnQuantity: string;
  reason: string;
}

function GrnsContent() {
  const searchParams = useSearchParams();
  const paramPoId = searchParams.get("poId") || "";

  const [tab, setTab] = useState<"GRN" | "RETURNS">("GRN");
  const [grns, setGrns] = useState<GoodsReceivedNote[]>([]);
  const [returns, setReturns] = useState<PurchaseReturn[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Record GRN modal
  const [grnModalOpen, setGrnModalOpen] = useState(Boolean(paramPoId));
  const [selectedPoId, setSelectedPoId] = useState(paramPoId);
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState("");
  const [grnNotes, setGrnNotes] = useState("");
  const [grnLines, setGrnLines] = useState<GrnLineDraft[]>([]);
  const [savingGrn, setSavingGrn] = useState(false);

  // Record Return modal
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnGrn, setReturnGrn] = useState<GoodsReceivedNote | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [returnLines, setReturnLines] = useState<ReturnLineDraft[]>([]);
  const [savingReturn, setSavingReturn] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [grnList, retList, poList, whList] = await Promise.all([
        fetchGrns(paramPoId || undefined),
        fetchPurchaseReturns(paramPoId || undefined).catch(() => [] as PurchaseReturn[]),
        fetchPurchaseOrders().catch(() => [] as PurchaseOrder[]),
        fetchWarehouses().catch(() => [] as Warehouse[]),
      ]);
      setGrns(grnList);
      setReturns(retList);
      setOrders(
        poList.filter((p) => ["ISSUED", "PARTIALLY_RECEIVED", "APPROVED"].includes(p.status))
      );
      setWarehouses(whList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [paramPoId]);

  useEffect(() => {
    load();
  }, [load]);

  const populateLinesForPo = useCallback(
    async (poId: string) => {
      setSelectedPoId(poId);
      if (!poId) {
        setGrnLines([]);
        return;
      }
      try {
        const po = await fetchPurchaseOrderById(poId);
        const defaultWh = warehouses[0]?.id || "";
        const defaultLoc = warehouses[0]?.locations?.[0]?.id || "";
        setGrnLines(
          (po.lines || []).map((l) => {
            const prevRec = l.receivedQuantity ?? 0;
            const rem = l.remainingQuantity ?? computeRemainingQuantity(l.quantity, prevRec);
            return {
              poLineId: l.id,
              productId: l.productId,
              productLabel: `${l.productName || l.productCode || l.productId}`,
              unit: l.unit,
              orderedQuantity: l.quantity,
              previouslyReceivedQuantity: prevRec,
              remainingQuantity: rem,
              receivedQuantity: String(rem),
              acceptedQuantity: String(rem),
              rejectedQuantity: "0",
              warehouseId: defaultWh,
              locationId: defaultLoc,
              batchNumber: "",
              expiryDate: "",
              rejectionReason: "",
            };
          })
        );
      } catch (err: any) {
        toast.error(err?.message || "Failed to load PO lines.");
      }
    },
    [warehouses]
  );

  useEffect(() => {
    if (paramPoId) {
      populateLinesForPo(paramPoId);
    }
  }, [paramPoId, populateLinesForPo]);

  const handleSaveGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoId) {
      toast.error("Select a Purchase Order.");
      return;
    }

    const activeLines = grnLines.filter((l) => Number(l.receivedQuantity) > 0);
    if (activeLines.length === 0) {
      toast.error("Enter a received quantity > 0 for at least one line.");
      return;
    }

    for (const l of activeLines) {
      const rec = Number(l.receivedQuantity);
      const acc = Number(l.acceptedQuantity);
      const rej = Number(l.rejectedQuantity);
      if (acc < 0 || rej < 0 || Number((acc + rej).toFixed(4)) !== Number(rec.toFixed(4))) {
        toast.error(
          `${l.productLabel}: Accepted (${acc}) + Rejected (${rej}) must equal Received (${rec}).`
        );
        return;
      }
      if (!l.warehouseId) {
        toast.error(`Select a destination warehouse for ${l.productLabel}.`);
        return;
      }
    }

    setSavingGrn(true);
    try {
      const created = await createGrn({
        poId: selectedPoId,
        receivedDate,
        deliveryNoteNumber: deliveryNoteNumber.trim() || undefined,
        notes: grnNotes.trim() || undefined,
        lines: activeLines.map((l) => ({
          poLineId: l.poLineId,
          productId: l.productId,
          receivedQuantity: Number(l.receivedQuantity),
          acceptedQuantity: Number(l.acceptedQuantity),
          rejectedQuantity: Number(l.rejectedQuantity),
          warehouseId: l.warehouseId,
          locationId: l.locationId || undefined,
          batchNumber: l.batchNumber.trim() || undefined,
          expiryDate: l.expiryDate || undefined,
          rejectionReason: l.rejectionReason.trim() || undefined,
        })),
      });
      toast.success(`GRN ${created.grnNumber} recorded. Accepted stock posted to ledger.`);
      setGrnModalOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to record GRN.");
    } finally {
      setSavingGrn(false);
    }
  };

  const openReturnModal = (grn: GoodsReceivedNote) => {
    setReturnGrn(grn);
    setReturnReason("");
    setReturnLines(
      (grn.lines || []).map((l) => ({
        grnLineId: l.id,
        productId: l.productId,
        productLabel: l.productName || l.productCode || l.productId,
        maxReturnable: l.receivedQuantity,
        returnQuantity: l.rejectedQuantity > 0 ? String(l.rejectedQuantity) : "0",
        reason: l.rejectionReason || "",
      }))
    );
    setReturnModalOpen(true);
  };

  const handleSaveReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnGrn) return;
    if (!returnReason.trim()) {
      toast.error("Return reason is required.");
      return;
    }
    const payloadLines = returnLines
      .filter((l) => Number(l.returnQuantity) > 0)
      .map((l) => ({
        grnLineId: l.grnLineId,
        productId: l.productId,
        returnQuantity: Number(l.returnQuantity),
        reason: l.reason.trim() || returnReason.trim(),
      }));

    if (payloadLines.length === 0) {
      toast.error("Enter return quantity > 0 for at least one line.");
      return;
    }

    setSavingReturn(true);
    try {
      const created = await createPurchaseReturn({
        grnId: returnGrn.id,
        poId: returnGrn.poId,
        warehouseId: returnGrn.lines?.[0]?.warehouseId,
        reason: returnReason.trim(),
        lines: payloadLines,
      });
      toast.success(`Purchase Return ${created.returnNumber} recorded against ${returnGrn.grnNumber}.`);
      setReturnModalOpen(false);
      setTab("RETURNS");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create purchase return.");
    } finally {
      setSavingReturn(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Goods Received Notes (GRN) &amp; Purchase Returns
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Record partial or full receipts against POs, separate accepted vs rejected stock, and raise supplier returns linked to GRNs.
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
            onClick={() => setGrnModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus size={14} />
            Record GRN
          </button>
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/procurement/grns" onRetry={load} />
      )}

      {/* Sub-tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("GRN")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
            tab === "GRN"
              ? "bg-blue-600 text-white border-blue-600"
              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
          }`}
        >
          Goods Received Notes ({grns.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("RETURNS")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
            tab === "RETURNS"
              ? "bg-blue-600 text-white border-blue-600"
              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
          }`}
        >
          Purchase Returns ({returns.length})
        </button>
      </div>

      {tab === "GRN" ? (
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-400">
              Loading GRNs…
            </div>
          ) : grns.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center">
              <PackageCheck size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm font-semibold text-gray-700">No GRNs recorded yet</p>
              <p className="text-xs text-gray-400 mt-1">
                Record a GRN against an issued Purchase Order to log received, accepted, and rejected quantities.
              </p>
            </div>
          ) : (
            grns.map((grn) => (
              <div
                key={grn.id}
                className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-bold text-gray-900 text-sm">{grn.grnNumber}</span>
                    <ErpStatusBadge status={grn.status} />
                    <span className="text-gray-600">
                      PO: <strong>{grn.poNumber || grn.poId}</strong> · Vendor:{" "}
                      <strong>{grn.vendorName || grn.vendorId}</strong>
                    </span>
                    <span className="text-gray-500">
                      Received {formatShortDate(grn.receivedDate)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openReturnModal(grn)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 font-semibold hover:bg-orange-100"
                  >
                    <RotateCcw size={12} />
                    Create Return
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 text-[10px] font-bold text-gray-500 uppercase">
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5">Ordered</th>
                        <th className="px-4 py-2.5">Received</th>
                        <th className="px-4 py-2.5">Accepted (Usable)</th>
                        <th className="px-4 py-2.5">Rejected (Excluded)</th>
                        <th className="px-4 py-2.5">Remaining</th>
                        <th className="px-4 py-2.5">Warehouse / Batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {grn.lines?.map((l, i) => (
                        <tr key={l.id || i}>
                          <td className="px-4 py-2.5 font-semibold text-gray-900">
                            {l.productName || l.productCode || l.productId}
                          </td>
                          <td className="px-4 py-2.5">{l.orderedQuantity} {l.unit}</td>
                          <td className="px-4 py-2.5 font-bold">{l.receivedQuantity} {l.unit}</td>
                          <td className="px-4 py-2.5 font-bold text-emerald-700">
                            {l.acceptedQuantity} {l.unit}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-red-600">
                            {l.rejectedQuantity} {l.unit}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-amber-700">
                            {l.remainingQuantity} {l.unit}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600">
                            {l.warehouseName || l.warehouseId}
                            {l.locationCode ? ` / ${l.locationCode}` : ""}
                            {l.batchNumber ? ` · Batch ${l.batchNumber}` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                  <th className="px-4 py-3">Return #</th>
                  <th className="px-4 py-3">Original GRN / PO</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Lines Returned</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {returns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                      No purchase returns recorded.
                    </td>
                  </tr>
                ) : (
                  returns.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-bold text-gray-900">{r.returnNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">{r.grnNumber || r.grnId}</div>
                        <div className="text-[11px] text-gray-500">{r.poNumber || r.poId}</div>
                      </td>
                      <td className="px-4 py-3">{r.vendorName || r.vendorId}</td>
                      <td className="px-4 py-3">
                        {r.lines?.map((l, idx) => (
                          <div key={idx}>
                            {l.productName || l.productId}: <strong>{l.returnQuantity}</strong>
                          </div>
                        ))}
                      </td>
                      <td className="px-4 py-3 text-gray-700">{r.reason}</td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-gray-500">{formatShortDate(r.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record GRN Modal */}
      <Modal
        isOpen={grnModalOpen}
        onClose={() => !savingGrn && setGrnModalOpen(false)}
        title="Record Goods Received Note (GRN)"
        description="Supports partial receipts. Rejected quantities are tracked separately and excluded from usable stock."
        className="bg-white max-w-4xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setGrnModalOpen(false)}
              disabled={savingGrn}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="record-grn-form"
              disabled={savingGrn}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {savingGrn ? "Posting GRN…" : "Post GRN"}
            </button>
          </>
        }
      >
        <form id="record-grn-form" onSubmit={handleSaveGrn} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Purchase Order *</label>
              <select
                required
                value={selectedPoId}
                onChange={(e) => populateLinesForPo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select PO…</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.poNumber} · {o.vendorName || o.vendorId} ({o.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Received Date *</label>
              <input
                type="date"
                required
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Delivery Challan / Note #</label>
              <input
                type="text"
                value={deliveryNoteNumber}
                onChange={(e) => setDeliveryNoteNumber(e.target.value)}
                placeholder="e.g. DC-9021"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="font-bold text-gray-800">Line Receipt &amp; Quality Inspection</p>
            {grnLines.length === 0 ? (
              <p className="p-4 rounded-xl bg-gray-50 text-gray-400 text-center">
                Select a Purchase Order to load receivable lines.
              </p>
            ) : (
              grnLines.map((l, idx) => {
                const wh = warehouses.find((w) => w.id === l.warehouseId);
                return (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-gray-900">{l.productLabel}</span>
                      <span className="text-[11px] text-gray-600">
                        Ordered: <strong>{l.orderedQuantity} {l.unit}</strong> · Prev Rec:{" "}
                        <strong>{l.previouslyReceivedQuantity}</strong> · Remaining:{" "}
                        <strong className="text-amber-700">{l.remainingQuantity}</strong>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                          Received
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={l.receivedQuantity}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGrnLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      receivedQuantity: val,
                                      acceptedQuantity: String(
                                        Math.max(0, Number(val) - Number(x.rejectedQuantity || 0))
                                      ),
                                    }
                                  : x
                              )
                            );
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-700 uppercase mb-1">
                          Accepted
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={l.acceptedQuantity}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, acceptedQuantity: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-red-600 uppercase mb-1">
                          Rejected
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={l.rejectedQuantity}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, rejectedQuantity: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                          Warehouse *
                        </label>
                        <select
                          value={l.warehouseId}
                          onChange={(e) => {
                            const nextWh = warehouses.find((w) => w.id === e.target.value);
                            setGrnLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      warehouseId: e.target.value,
                                      locationId: nextWh?.locations?.[0]?.id || "",
                                    }
                                  : x
                              )
                            );
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        >
                          <option value="">Warehouse…</option>
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.code} — {w.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                          Bin / Location
                        </label>
                        <select
                          value={l.locationId}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, locationId: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        >
                          <option value="">Default Bin</option>
                          {(wh?.locations || []).map((loc) => (
                            <option key={loc.id} value={loc.id}>
                              {loc.code} ({loc.type})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                          Batch #
                        </label>
                        <input
                          type="text"
                          value={l.batchNumber}
                          onChange={(e) =>
                            setGrnLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, batchNumber: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Optional"
                          className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Inspection Notes</label>
            <textarea
              rows={2}
              value={grnNotes}
              onChange={(e) => setGrnNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>

      {/* Record Purchase Return Modal */}
      <Modal
        isOpen={returnModalOpen}
        onClose={() => !savingReturn && setReturnModalOpen(false)}
        title={`Purchase Return — ${returnGrn?.grnNumber || ""}`}
        description="Return damaged/rejected or excess items back to supplier linked to original GRN"
        className="bg-white max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setReturnModalOpen(false)}
              disabled={savingReturn}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="record-return-form"
              disabled={savingReturn}
              className="px-4 py-2 text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white rounded-xl disabled:opacity-50"
            >
              {savingReturn ? "Creating Return…" : "Submit Purchase Return"}
            </button>
          </>
        }
      >
        <form id="record-return-form" onSubmit={handleSaveReturn} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Overall Return Reason *</label>
            <input
              type="text"
              required
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="e.g. Damaged packaging / failed QC inspection"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="space-y-2">
            {returnLines.map((l, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 items-center"
              >
                <div className="col-span-5 font-semibold text-gray-900 truncate">
                  {l.productLabel} (Rec: {l.maxReturnable})
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0"
                    max={l.maxReturnable}
                    step="any"
                    value={l.returnQuantity}
                    onChange={(e) =>
                      setReturnLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, returnQuantity: e.target.value } : x
                        )
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-4">
                  <input
                    type="text"
                    value={l.reason}
                    onChange={(e) =>
                      setReturnLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, reason: e.target.value } : x))
                      )
                    }
                    placeholder="Line reason"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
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

export default function GrnsPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading GRNs…</div>}
    >
      <GrnsContent />
    </Suspense>
  );
}
