"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  ArrowLeftRight,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import {
  createStockMovement,
  decideStockMovement,
  fetchInventoryProducts,
  fetchStockMovements,
  fetchStockOverview,
  fetchWarehouses,
} from "@/lib/api/inventoryApi";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { availabilityMessage, describeGlStatus, explainMovementValue } from "@/lib/utils/stockAdapters";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import { Modal } from "@/components/ui/Modal";
import type {
  CreateStockMovementPayload,
  InventoryProduct,
  StockBalance,
  StockMovement,
  Warehouse,
} from "@/types/inventory";

// Damage, quarantine and release are handled as cases on the Restricted Stock page
type OpMode = Extract<CreateStockMovementPayload["movementType"], "TRANSFER" | "ADJUSTMENT">;

function MovementsContent() {
  const searchParams = useSearchParams();
  const paramProductId = searchParams.get("productId") || "";
  const paramWarehouseId = searchParams.get("warehouseId") || "";
  const paramAction: OpMode | null =
    searchParams.get("action") === "ADJUSTMENT" ? "ADJUSTMENT" : searchParams.get("action") ? "TRANSFER" : null;

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [filterType, setFilterType] = useState("");
  const [filterWarehouse, setFilterWarehouse] = useState(paramWarehouseId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Stock Operation Modal
  const [opModalOpen, setOpModalOpen] = useState(
    Boolean(paramAction || (paramProductId && !searchParams.get("view")))
  );
  const [movementType, setMovementType] = useState<OpMode>(paramAction || "TRANSFER");
  const [productId, setProductId] = useState(paramProductId);
  const [warehouseId, setWarehouseId] = useState(paramWarehouseId);
  const [locationId, setLocationId] = useState("");
  const [destWarehouseId, setDestWarehouseId] = useState("");
  const [destLocationId, setDestLocationId] = useState("");
  const [direction, setDirection] = useState<"INCREASE" | "DECREASE">("INCREASE");
  const [quantity, setQuantity] = useState("1");
  const [batchNumber, setBatchNumber] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stockHere, setStockHere] = useState<StockBalance[] | null>(null);

  // Rejecting a pending movement needs a comment
  const [rejecting, setRejecting] = useState<StockMovement | null>(null);
  const [rejectComment, setRejectComment] = useState("");

  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.INVENTORY_MANAGE);
  const canApprove = isAdmin || hasPermission(PERMISSIONS.INVENTORY_APPROVE);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [movList, prodList, whList] = await Promise.all([
        fetchStockMovements({
          productId: paramProductId || undefined,
          warehouseId: filterWarehouse || undefined,
          movementType: filterType || undefined,
        }),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
        fetchWarehouses().catch(() => [] as Warehouse[]),
      ]);
      setMovements(movList);
      setProducts(prodList);
      setWarehouses(whList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [paramProductId, filterWarehouse, filterType]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setStockHere(null);
    if (!opModalOpen || !productId || !warehouseId) return;
    let current = true;
    fetchStockOverview({ productId, warehouseId, includeBatches: false })
      .then((s) => current && setStockHere(s.balances))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [opModalOpen, productId, warehouseId]);

  const openOpModal = (type: OpMode) => {
    setMovementType(type);
    setReason("");
    setQuantity("1");
    setOpModalOpen(true);
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!productId || !warehouseId || !Number.isFinite(qty) || qty <= 0) {
      toast.error("Select product, warehouse, and quantity > 0.");
      return;
    }
    if (movementType === "TRANSFER") {
      if (!destWarehouseId || destWarehouseId === warehouseId && destLocationId === locationId) {
        toast.error("Select a different destination warehouse or bin for transfer.");
        return;
      }
    }
    if (!reason.trim()) {
      toast.error("Reason is required for all stock movements.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createStockMovement({
        movementType,
        productId,
        warehouseId,
        locationId: locationId || undefined,
        destinationWarehouseId: movementType === "TRANSFER" ? destWarehouseId : undefined,
        destinationLocationId: movementType === "TRANSFER" ? destLocationId || undefined : undefined,
        quantity: qty,
        direction: movementType === "ADJUSTMENT" ? direction : undefined,
        batchNumber: batchNumber.trim() || undefined,
        reason: reason.trim(),
      });
      toast.success(
        created.status === "PENDING_APPROVAL"
          ? `${movementType} recorded and awaiting approval.`
          : `${movementType} posted to official stock ledger.`
      );
      setOpModalOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Stock movement failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveMovement = async (movementId: string, action: "APPROVE" | "REJECT", comment?: string) => {
    try {
      await decideStockMovement(movementId, action, comment);
      toast.success(action === "APPROVE" ? "Movement approved." : "Movement rejected.");
      setRejecting(null);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to process movement approval.");
    }
  };

  const srcWh = warehouses.find((w) => w.id === warehouseId);
  const dstWh = warehouses.find((w) => w.id === destWarehouseId);
  const place = stockHere?.find((b) => (b.locationId || "") === locationId);
  const usable = stockHere ? place?.available ?? 0 : null;
  const takesStock = !(movementType === "ADJUSTMENT" && direction === "INCREASE");
  const shortage = takesStock && usable !== null ? availabilityMessage(usable, Number(quantity), place?.unitOfMeasure) : null;

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Stock Movements &amp; Warehouse Operations
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Immutable stock ledger history, plus transfers and adjustments.
          </p>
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
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => openOpModal("TRANSFER")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <ArrowLeftRight size={14} /> Transfer
              </button>
              <button
                type="button"
                onClick={() => openOpModal("ADJUSTMENT")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <SlidersHorizontal size={14} /> Adjust
              </button>
              <Link
                href="/inventory/restricted-stock"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                <ShieldAlert size={14} /> Quarantine / Damage / Release
              </Link>
            </>
          )}
        </div>
      </div>

      <InventorySubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/inventory/movements" onRetry={load} />
      )}

      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white font-semibold"
          >
            <option value="">All Movement Types</option>
            {[
              "GRN_RECEIPT",
              "DISPATCH",
              "TRANSFER",
              "ADJUSTMENT",
              "DAMAGE",
              "QUARANTINE",
              "RELEASE",
              "PURCHASE_RETURN",
              "CUSTOMER_RETURN",
              "WRITE_OFF",
              "RESERVATION",
            ].map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <select
            value={filterWarehouse}
            onChange={(e) => setFilterWarehouse(e.target.value)}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white font-semibold"
          >
            <option value="">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-gray-500 font-medium">{movements.length} ledger entries</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Movement Type</th>
                <th className="px-4 py-3">Product / SKU</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Warehouse / Bin</th>
                <th className="px-4 py-3">Source Ref</th>
                <th className="px-4 py-3">Reason &amp; User</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                    Loading stock movements…
                  </td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-400">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                      {formatShortDate(m.movementDate || m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={m.movementType} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900">
                        {m.productName || m.productId}
                      </div>
                      <div className="text-[10px] font-mono text-gray-400">
                        {m.sku || ""} {m.batchNumber ? `· Batch ${m.batchNumber}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-extrabold text-gray-900">
                      {m.quantityDelta != null
                        ? m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta
                        : m.quantity}{" "}
                      {m.unitOfMeasure || ""}
                      {m.quantityBefore !== undefined && m.quantityAfter !== undefined && (
                        <div className="text-[10px] font-semibold text-gray-400">
                          On hand {m.quantityBefore} → {m.quantityAfter}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700" title={explainMovementValue(m.movementType)}>
                      {m.totalCost ? (
                        <>
                          <div className="font-semibold text-gray-900">{formatCurrencyAmount(m.totalCost)}</div>
                          <div className="text-[10px] text-gray-400">{formatCurrencyAmount(m.unitCost)} each</div>
                        </>
                      ) : (
                        "—"
                      )}
                      <div className="text-[10px] text-gray-400">{describeGlStatus(m.glStatus)}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <div>
                        {m.warehouseName || m.warehouseId}
                        {m.locationCode ? ` (${m.locationCode})` : ""}
                      </div>
                      {m.destinationWarehouseId && (
                        <div className="text-[10px] text-blue-600 font-semibold">
                          → {m.destinationWarehouseName || m.destinationWarehouseId}
                          {m.destinationLocationCode ? ` (${m.destinationLocationCode})` : ""}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-gray-700">
                      {m.sourceReference || m.sourceType || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <div>{m.reason || "—"}</div>
                      <div className="text-[10px] text-gray-400">
                        by {m.performedByName || "System"}
                        {m.approvedByName && ` · decided by ${m.approvedByName}`}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <ErpStatusBadge status={m.status} />
                        {m.status === "PENDING_APPROVAL" && canApprove && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveMovement(m.id, "APPROVE")}
                              className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                              title="Approve movement"
                            >
                              <CheckCircle2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectComment("");
                                setRejecting(m);
                              }}
                              className="p-1 text-red-600 hover:bg-red-50 rounded"
                              title="Reject movement"
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement Operation Modal */}
      <Modal
        isOpen={opModalOpen}
        onClose={() => !submitting && setOpModalOpen(false)}
        title={`Post Stock ${movementType.charAt(0) + movementType.slice(1).toLowerCase()}`}
        description="Updates official backend stock ledger and refreshes warehouse balances"
        className="bg-white max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpModalOpen(false)}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="stock-movement-form"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              <Plus size={13} />
              {submitting ? "Posting…" : "Post to Stock Ledger"}
            </button>
          </>
        }
      >
        <form id="stock-movement-form" onSubmit={handleSubmitMovement} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Operation Type *</label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as OpMode)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="TRANSFER">Warehouse Transfer</option>
                <option value="ADJUSTMENT">Stock Adjustment</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Product / SKU *</label>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} ({p.unitOfMeasure})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                {movementType === "TRANSFER" ? "Source Warehouse *" : "Warehouse *"}
              </label>
              <select
                required
                value={warehouseId}
                onChange={(e) => {
                  setWarehouseId(e.target.value);
                  setLocationId("");
                }}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select warehouse…</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Source Bin / Location</label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">No bin</option>
                {(srcWh?.locations || []).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.code} ({loc.type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {movementType === "TRANSFER" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-blue-50/50 border border-blue-100">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Destination Warehouse *
                </label>
                <select
                  required
                  value={destWarehouseId}
                  onChange={(e) => {
                    setDestWarehouseId(e.target.value);
                    setDestLocationId("");
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                >
                  <option value="">Select destination…</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Destination Bin</label>
                <select
                  value={destLocationId}
                  onChange={(e) => setDestLocationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                >
                  <option value="">Default Bin</option>
                  {(dstWh?.locations || []).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.code} ({loc.type})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {movementType === "ADJUSTMENT" && (
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Direction</label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as "INCREASE" | "DECREASE")}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                >
                  <option value="INCREASE">Increase (+)</option>
                  <option value="DECREASE">Decrease (-)</option>
                </select>
              </div>
            )}
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Batch # (Optional)</label>
              <input
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          {usable !== null && (
            <p className={shortage ? "font-semibold text-red-600" : "text-gray-500"} role={shortage ? "alert" : undefined}>
              {shortage
                ? `${shortage} Stock cannot go below zero; receive or transfer stock first.`
                : `${usable} ${place?.unitOfMeasure ?? ""} available here.`}
              {(stockHere ?? []).some((b) => b !== place && b.available > 0) && (
                <span className="block font-normal text-gray-500">
                  Elsewhere in this warehouse:{" "}
                  {(stockHere ?? [])
                    .filter((b) => b !== place && b.available > 0)
                    .map((b) => `${b.locationCode || "no bin"} ${b.available}`)
                    .join(", ")}
                </span>
              )}
            </p>
          )}

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the transfer or adjustment…"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject movement"
        description={rejecting ? `${rejecting.movementType} · ${rejecting.productName} · ${rejecting.quantity}` : undefined}
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!rejectComment.trim()}
              onClick={() => rejecting && handleApproveMovement(rejecting.id, "REJECT", rejectComment.trim())}
              className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-xl disabled:opacity-50"
            >
              Reject
            </button>
          </>
        }
      >
        <label className="block text-xs">
          <span className="block font-semibold text-gray-700 mb-1">Why? *</span>
          <textarea
            rows={2}
            value={rejectComment}
            onChange={(e) => setRejectComment(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-gray-200"
          />
        </label>
      </Modal>
    </div>
  );
}

export default function InventoryMovementsPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading stock ledger…</div>}
    >
      <MovementsContent />
    </Suspense>
  );
}
