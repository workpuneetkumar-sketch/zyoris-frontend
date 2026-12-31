"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckCircle2,
  ClipboardList,
  Lock,
  RefreshCw,
  RotateCcw,
  Truck,
  XCircle,
} from "lucide-react";
import {
  createDispatchInvoice,
  executeSalesFulfilmentAction,
  fetchSalesFulfilmentOrderById,
} from "@/lib/api/salesFulfilmentApi";
import { fetchStockOverview, fetchWarehouses } from "@/lib/api/inventoryApi";
import { fetchReservations } from "@/lib/api/stockControlApi";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatShortDate } from "@/lib/utils/erpHelpers";
import { availabilityMessage, newIdempotencyKey } from "@/lib/utils/stockAdapters";
import { formatCurrencyAmount } from "@/utils/currencyFormat";
import { Modal } from "@/components/ui/Modal";
import type {
  SalesDispatchRecord,
  SalesFulfilmentOrder,
} from "@/types/salesFulfilment";
import type { StockBalance, Warehouse } from "@/types/inventory";
import type { StockReservation } from "@/types/stockControl";

interface DispatchLineDraft {
  orderLineId: string;
  productId: string;
  productLabel: string;
  unit: string;
  remainingQuantity: number;
  dispatchedQuantity: string;
  batchNumber: string;
  serialNumbersText: string;
}

export default function SalesFulfilmentDetailPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params?.orderId || "";

  const [order, setOrder] = useState<SalesFulfilmentOrder | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [reservations, setReservations] = useState<StockReservation[]>([]);

  // Reserve stock modal
  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveWarehouseId, setReserveWarehouseId] = useState("");
  const [reserveExpiresAt, setReserveExpiresAt] = useState("");
  const [reserveStock, setReserveStock] = useState<StockBalance[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);
  const [acting, setActing] = useState<string | null>(null);

  // Dispatch modal
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchWarehouseId, setDispatchWarehouseId] = useState("");
  const [challanNumber, setChallanNumber] = useState("");
  const [carrierName, setCarrierName] = useState("");
  const [trackingReference, setTrackingReference] = useState("");
  const [dispatchLines, setDispatchLines] = useState<DispatchLineDraft[]>([]);

  // Cancel before dispatch modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  // Failed delivery / Return modal
  const [issueModal, setIssueModal] = useState<{
    mode: "FAILED" | "RETURN";
    dispatch: SalesDispatchRecord;
    key?: string;
  } | null>(null);
  const [issueReason, setIssueReason] = useState("");
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, whList, resList] = await Promise.all([
        fetchSalesFulfilmentOrderById(orderId),
        fetchWarehouses().catch(() => [] as Warehouse[]),
        fetchReservations({ orderId }).catch(() => [] as StockReservation[]),
      ]);
      setOrder(detail);
      setWarehouses(whList);
      setReservations(resList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const runSimpleAction = async (
    action: "RESERVE_STOCK" | "CREATE_PICK_LIST" | "CONFIRM_PACK",
    hold?: { warehouseId: string; expiresAt?: string }
  ) => {
    if (!order) return;
    setActing(action);
    try {
      const updated = await executeSalesFulfilmentAction(
        order.id,
        action === "RESERVE_STOCK"
          ? { action, warehouseId: hold?.warehouseId ?? "", expiresAt: hold?.expiresAt }
          : { action }
      );
      setOrder(updated);
      setReserveOpen(false);
      toast.success(`Fulfilment step "${action.replace(/_/g, " ")}" confirmed.`);
    } catch (err: any) {
      toast.error(err?.message || "Fulfilment action failed.");
    } finally {
      setActing(null);
    }
  };

  useEffect(() => {
    setReserveStock(null);
    if (!reserveOpen || !reserveWarehouseId) return;
    let current = true;
    fetchStockOverview({ warehouseId: reserveWarehouseId, includeBatches: false })
      .then((s) => current && setReserveStock(s.balances))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [reserveOpen, reserveWarehouseId]);

  const openDispatchModal = () => {
    if (!order) return;
    setDispatchWarehouseId(order.lines?.[0]?.warehouseId || warehouses[0]?.id || "");
    setChallanNumber(`DC-${order.orderNumber}-${(order.dispatches?.length || 0) + 1}`);
    setCarrierName("");
    setTrackingReference("");
    setDispatchLines(
      (order.lines || [])
        .filter((l) => l.remainingQuantity > 0)
        .map((l) => ({
          orderLineId: l.id,
          productId: l.productId,
          productLabel: `${l.sku || l.productCode || l.productId} — ${l.productName}`,
          unit: l.unit,
          remainingQuantity: l.remainingQuantity,
          dispatchedQuantity: String(l.remainingQuantity),
          batchNumber: l.batchNumber || "",
          serialNumbersText: (l.serialNumbers || []).join(", "),
        }))
    );
    setDispatchOpen(true);
  };

  const handleConfirmDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    if (!dispatchWarehouseId || !challanNumber.trim()) {
      toast.error("Warehouse and Delivery Challan number are required.");
      return;
    }
    const linesPayload = dispatchLines
      .map((l) => ({
        orderLineId: l.orderLineId,
        productId: l.productId,
        dispatchedQuantity: Number(l.dispatchedQuantity),
        batchNumber: l.batchNumber.trim() || undefined,
        serialNumbers: l.serialNumbersText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }))
      .filter((l) => Number.isFinite(l.dispatchedQuantity) && l.dispatchedQuantity > 0);

    if (linesPayload.length === 0) {
      toast.error("Enter dispatch quantity > 0 for at least one open line.");
      return;
    }

    setActing("CONFIRM_DISPATCH");
    try {
      const updated = await executeSalesFulfilmentAction(order.id, {
        action: "CONFIRM_DISPATCH",
        warehouseId: dispatchWarehouseId,
        deliveryChallanNumber: challanNumber.trim(),
        carrierName: carrierName.trim() || undefined,
        trackingReference: trackingReference.trim() || undefined,
        lines: linesPayload,
      });
      setOrder(updated);
      setDispatchOpen(false);

      const latestDispatch = updated.dispatches?.find((d) => d.deliveryChallanNumber === challanNumber.trim());
      if (latestDispatch?.stockDeductionStatus === "DEDUCTED") {
        toast.success(
          `Dispatch ${latestDispatch.dispatchNumber} confirmed & stock deducted (${latestDispatch.id}).`
        );
      } else if (latestDispatch?.stockDeductionStatus === "FAILED") {
        toast.warn(
          `Dispatch ${latestDispatch.dispatchNumber} saved, but stock deduction failed — use Retry Stock Deduction.`
        );
      } else {
        toast.info(`Dispatch ${latestDispatch?.dispatchNumber || ""} recorded (${latestDispatch?.stockDeductionStatus || "PENDING"}).`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to confirm dispatch.");
    } finally {
      setActing(null);
    }
  };

  const handleRetryDeduction = async (dispatchId: string) => {
    if (!order) return;
    setActing(`RETRY-${dispatchId}`);
    try {
      const updated = await executeSalesFulfilmentAction(order.id, {
        action: "RETRY_STOCK_DEDUCTION",
        dispatchId,
      });
      setOrder(updated);
      toast.success("Stock deduction retry executed.");
    } catch (err: any) {
      toast.error(err?.message || "Stock deduction retry failed.");
    } finally {
      setActing(null);
    }
  };

  const handleMarkDelivered = async (dispatchId: string) => {
    if (!order) return;
    setActing(`DELIVER-${dispatchId}`);
    try {
      setOrder(await executeSalesFulfilmentAction(order.id, { action: "MARK_DELIVERED", dispatchId }));
      toast.success("Delivery confirmed.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to confirm the delivery.");
    } finally {
      setActing(null);
    }
  };

  const handleCreateInvoice = async (dispatchId: string) => {
    if (!order) return;
    setActing(`INVOICE-${dispatchId}`);
    try {
      const { alreadyInvoiced } = await createDispatchInvoice(dispatchId);
      toast.success(alreadyInvoiced ? "This delivery already has an invoice." : "Invoice created for this delivery.");
      setOrder(await fetchSalesFulfilmentOrderById(order.id));
    } catch (err: any) {
      toast.error(err?.message || "Failed to create the invoice.");
    } finally {
      setActing(null);
    }
  };

  const handleCancelBeforeDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !cancelReason.trim()) return;
    setActing("CANCEL_BEFORE_DISPATCH");
    try {
      const updated = await executeSalesFulfilmentAction(order.id, {
        action: "CANCEL_BEFORE_DISPATCH",
        reason: cancelReason.trim(),
      });
      setOrder(updated);
      setCancelOpen(false);
      toast.success("Order cancelled before dispatch. Physical stock remains unchanged.");
    } catch (err: any) {
      toast.error(err?.message || "Cannot cancel order.");
    } finally {
      setActing(null);
    }
  };

  const handleDispatchIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !issueModal || !issueReason.trim()) return;
    setActing(issueModal.mode);
    try {
      if (issueModal.mode === "FAILED") {
        const updated = await executeSalesFulfilmentAction(order.id, {
          action: "MARK_FAILED_DELIVERY",
          dispatchId: issueModal.dispatch.id,
          reason: issueReason.trim(),
        });
        setOrder(updated);
        toast.info("Marked dispatch as Failed Delivery.");
      } else {
        const lines = (issueModal.dispatch.lines || [])
          .map((l) => ({
            orderLineId: l.orderLineId,
            productId: l.productId,
            returnedQuantity: Number(returnQuantities[l.orderLineId || l.productId] || 0),
          }))
          .filter((l) => l.returnedQuantity > 0);
        if (lines.length === 0) {
          toast.error("Enter return quantity > 0 for at least one dispatched item.");
          setActing(null);
          return;
        }
        const updated = await executeSalesFulfilmentAction(order.id, {
          action: "RECORD_RETURN",
          dispatchId: issueModal.dispatch.id,
          reason: issueReason.trim(),
          idempotencyKey: issueModal.key,
          lines,
        });
        setOrder(updated);
        toast.success("Customer return recorded against dispatch.");
      }
      setIssueModal(null);
      setIssueReason("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update dispatch status.");
    } finally {
      setActing(null);
    }
  };

  const hasDispatched = (order?.dispatches?.length || 0) > 0;
  const hasRemaining = (order?.lines || []).some((l) => l.remainingQuantity > 0);

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/sales/fulfilment"
            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                {order?.orderNumber || "Order Fulfilment"}
              </h1>
              {order && <ErpStatusBadge status={order.status} />}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Customer: {order?.customerName || "—"} · Trigger:{" "}
              <span className="font-mono font-semibold">
                {order?.agreedDeductionTrigger || "CONFIRMED_DISPATCH"}
              </span>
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

          {order && !["DRAFT", "SUBMITTED", "CANCELLED", "DISPATCHED", "FULFILLED", "RETURNED"].includes(order.status) && (
            <>
              <button
                type="button"
                onClick={() => {
                  setReserveWarehouseId(order.lines?.find((l) => l.warehouseId)?.warehouseId || "");
                  setReserveExpiresAt("");
                  setReserveOpen(true);
                }}
                disabled={Boolean(acting)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 disabled:opacity-50"
              >
                <Lock size={13} /> Reserve Stock
              </button>
              <button
                type="button"
                onClick={() => runSimpleAction("CREATE_PICK_LIST")}
                disabled={Boolean(acting)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 disabled:opacity-50"
              >
                <ClipboardList size={13} /> Pick List
              </button>
              <button
                type="button"
                onClick={() => runSimpleAction("CONFIRM_PACK")}
                disabled={Boolean(acting)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-200 bg-violet-50 text-violet-700 text-xs font-semibold hover:bg-violet-100 disabled:opacity-50"
              >
                <Box size={13} /> Confirm Pack
              </button>
              {hasRemaining && (
                <button
                  type="button"
                  onClick={openDispatchModal}
                  disabled={Boolean(acting)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                >
                  <Truck size={14} /> Confirm Dispatch
                </button>
              )}
              {!hasDispatched && (
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  disabled={Boolean(acting)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold"
                >
                  <XCircle size={13} /> Cancel Before Dispatch
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {error && (
        <ErpErrorBanner error={error} endpoint={`/api/sales/orders/${orderId}`} onRetry={load} />
      )}

      {loading ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-400">
          Loading order fulfilment details…
        </div>
      ) : order ? (
        <div className="space-y-6">
          {/* Header Info */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase">Customer</p>
              <p className="font-bold text-gray-900 mt-1">{order.customerName}</p>
              <p className="text-[11px] text-gray-500">{order.customerEmail || "—"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase">Shipping Address</p>
              <p className="text-gray-800 mt-1">{order.shippingAddress}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase">Pick List / Packed</p>
              <p className="font-semibold text-gray-900 mt-1">
                Pick: {order.pickListId || "Not generated"}
              </p>
              <p className="text-[11px] text-gray-500">
                Packed: {order.packedAt ? formatShortDate(order.packedAt) : "Pending"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase">Stock Deduction Policy</p>
              <p className="font-mono font-bold text-blue-700 mt-1">
                {order.agreedDeductionTrigger || "CONFIRMED_DISPATCH"}
              </p>
              <p className="text-[10px] text-gray-500">
                Stock reduces only when backend confirms dispatch.
              </p>
            </div>
          </div>

          {["DRAFT", "SUBMITTED"].includes(order.status) && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <strong>Not confirmed yet:</strong> confirm this order before stock is reserved or dispatched.
            </div>
          )}

          {order.status === "CANCELLED" && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800">
              <strong>Cancelled before dispatch:</strong> {order.cancellationReason || "Order cancelled"}. Physical stock remains unchanged.
            </div>
          )}

          {/* Line Availability & Fulfilment Table */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50">
              <h2 className="text-sm font-bold text-gray-900">
                Order Lines — Availability, Reservation, Pick/Pack &amp; Remaining Qty
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Product / SKU</th>
                    <th className="px-4 py-3">Ordered</th>
                    <th className="px-4 py-3">Available</th>
                    <th className="px-4 py-3">Reserved</th>
                    <th className="px-4 py-3">Picked / Packed</th>
                    <th className="px-4 py-3">Dispatched</th>
                    <th className="px-4 py-3">Remaining</th>
                    <th className="px-4 py-3">Backorder</th>
                    <th className="px-4 py-3">Returned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {order.lines?.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3">
                        <div className="font-bold text-gray-900">{l.productName}</div>
                        <div className="text-[10px] font-mono text-gray-400">
                          {l.sku || l.productCode || l.productId}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {l.orderedQuantity} {l.unit}
                      </td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">{l.availableStock}</td>
                      <td className="px-4 py-3 font-semibold text-blue-700">{l.reservedQuantity}</td>
                      <td className="px-4 py-3 text-gray-700">
                        {l.pickedQuantity} / {l.packedQuantity}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700">
                        {l.dispatchedQuantity}
                      </td>
                      <td className="px-4 py-3 font-bold text-amber-700">
                        {l.remainingQuantity}
                      </td>
                      <td className="px-4 py-3 font-semibold text-orange-700">
                        {l.backorderQuantity || 0}
                      </td>
                      <td className="px-4 py-3 text-gray-700">{l.returnedQuantity || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dispatches & Backend Stock Deduction Ledger Status */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50">
              <h2 className="text-sm font-bold text-gray-900">
                Dispatches &amp; Stock Deduction Status (One Confirmed Dispatch ID per Shipment)
              </h2>
            </div>
            {!order.dispatches || order.dispatches.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-400">
                No dispatches confirmed yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {order.dispatches.map((d) => (
                  <div key={d.id} className="p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-bold text-sm text-gray-900">{d.dispatchNumber}</span>
                        <span className="font-mono text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                          ID: {d.id}
                        </span>
                        <ErpStatusBadge status={d.status} />
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                          Stock Deduction: <ErpStatusBadge status={d.stockDeductionStatus} />
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {d.stockDeductionStatus === "FAILED" && (
                          <button
                            type="button"
                            onClick={() => handleRetryDeduction(d.id)}
                            disabled={Boolean(acting)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                          >
                            <RefreshCw size={12} /> Retry Stock Deduction
                          </button>
                        )}
                        {!["DELIVERED", "RETURNED", "CANCELLED"].includes(d.status) && d.stockDeductionStatus === "DEDUCTED" && (
                          <button
                            type="button"
                            onClick={() => handleMarkDelivered(d.id)}
                            disabled={Boolean(acting)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <CheckCircle2 size={12} /> Mark Delivered
                          </button>
                        )}
                        {!d.invoice && d.stockDeductionStatus === "DEDUCTED" && !["RETURNED", "CANCELLED"].includes(d.status) && (
                          <button
                            type="button"
                            onClick={() => handleCreateInvoice(d.id)}
                            disabled={Boolean(acting)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 disabled:opacity-50"
                          >
                            <ClipboardList size={12} /> Create Invoice
                          </button>
                        )}
                        {!["DELIVERED", "FAILED_DELIVERY", "RETURNED", "CANCELLED"].includes(d.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setIssueModal({ mode: "FAILED", dispatch: d });
                              setIssueReason("");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-700 font-semibold hover:bg-red-100"
                          >
                            <AlertTriangle size={12} /> Failed Delivery
                          </button>
                        )}
                        {d.stockDeductionStatus === "DEDUCTED" && !["RETURNED", "CANCELLED"].includes(d.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            const init: Record<string, string> = {};
                            d.lines?.forEach((l) => {
                              init[l.orderLineId || l.productId] = String(l.dispatchedQuantity - (l.returnedQuantity || 0));
                            });
                            setReturnQuantities(init);
                            setIssueModal({ mode: "RETURN", dispatch: d, key: newIdempotencyKey() });
                            setIssueReason("");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 font-semibold hover:bg-orange-100"
                        >
                          <RotateCcw size={12} /> Customer Return
                        </button>
                        )}
                      </div>
                    </div>

                    <div className="text-gray-600 flex flex-wrap gap-4">
                      <span>Challan: <strong>{d.deliveryChallanNumber}</strong></span>
                      <span>Warehouse: <strong>{d.warehouseName || d.warehouseId}</strong></span>
                      <span>Carrier: <strong>{d.carrierName || "—"}</strong></span>
                      <span>Tracking: <strong className="font-mono">{d.trackingReference || "—"}</strong></span>
                      <span>Dispatched: {formatShortDate(d.dispatchedAt)}</span>
                      {d.stockMovementId && (
                        <span>Stock Ledger Ref: <strong className="font-mono">{d.stockMovementId}</strong></span>
                      )}
                    </div>

                    {d.invoice && (
                      <div className="flex flex-wrap items-center gap-3 text-gray-600">
                        <Link href="/finance/invoices" className="font-semibold text-blue-600 hover:underline">
                          Invoice
                        </Link>
                        <ErpStatusBadge status={d.invoice.status} />
                        <span>Total: <strong>{formatCurrencyAmount(d.invoice.totalAmount, order.currency || "INR")}</strong></span>
                        <span>Received: <strong>{formatCurrencyAmount(d.invoice.paidAmount, order.currency || "INR")}</strong></span>
                        <span>Due: <strong>{formatCurrencyAmount(d.invoice.balanceDue, order.currency || "INR")}</strong></span>
                        {d.invoice.balanceDue > 0 && (
                          <Link href="/finance/ar" className="text-blue-600 hover:underline">Record receipt →</Link>
                        )}
                      </div>
                    )}

                    {(d.failureReason || d.returnReason) && (
                      <p className="text-gray-600">Reason: {d.returnReason || d.failureReason}</p>
                    )}

                    {d.stockDeductionStatus === "FAILED" && d.stockDeductionError && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700">
                        <strong>Stock deduction failed:</strong> {d.stockDeductionError}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {d.lines?.map((dl, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-gray-50 border border-gray-200 text-gray-800"
                        >
                          {dl.productName || dl.sku || dl.productId}: <strong>{dl.dispatchedQuantity}</strong>{" "}
                          {dl.unit || ""}
                          {dl.batchNumber ? ` · Batch ${dl.batchNumber}` : ""}
                          {dl.returnedQuantity ? ` · ${dl.returnedQuantity} returned` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Inventory Stock Reservations (GET /api/inventory/reservations?orderId=...) */}
          {reservations.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">
                  Inventory Stock Reservations ({reservations.length})
                </h2>
                <Link
                  href="/inventory/reservations"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Manage in Inventory →
                </Link>
              </div>
              <div className="divide-y divide-gray-100 text-xs">
                {reservations.map((r) => (
                  <div key={r.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-gray-900">{r.product?.name || r.product?.sku}</span>{" "}
                      <span className="text-gray-500">· {r.warehouse?.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span>Held: <strong>{r.heldQuantity}</strong> / {r.quantity}</span>
                      <ErpStatusBadge status={r.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Confirm Dispatch Modal */}
      <Modal
        isOpen={reserveOpen}
        onClose={() => !acting && setReserveOpen(false)}
        title="Reserve stock for this order"
        description="Every line is reserved together, or none is."
        className="bg-white max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setReserveOpen(false)}
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="reserve-stock-form"
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {acting === "RESERVE_STOCK" ? "Reserving…" : "Reserve"}
            </button>
          </>
        }
      >
        <form
          id="reserve-stock-form"
          onSubmit={(e) => {
            e.preventDefault();
            runSimpleAction("RESERVE_STOCK", {
              warehouseId: reserveWarehouseId,
              expiresAt: reserveExpiresAt ? new Date(reserveExpiresAt).toISOString() : undefined,
            });
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block font-semibold text-gray-700 mb-1">Warehouse *</span>
              <select
                required
                value={reserveWarehouseId}
                onChange={(e) => setReserveWarehouseId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select warehouse…</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block font-semibold text-gray-700 mb-1">Release automatically after</span>
              <input
                type="datetime-local"
                value={reserveExpiresAt}
                onChange={(e) => setReserveExpiresAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </label>
          </div>
          {reserveStock && (
            <ul className="space-y-1">
              {(order?.lines ?? [])
                .filter((l) => l.productId && l.remainingQuantity > l.reservedQuantity)
                .map((l) => {
                  const needed = Number((l.remainingQuantity - l.reservedQuantity).toFixed(3));
                  const available = Number(
                    reserveStock
                      .filter((b) => b.productId === l.productId)
                      .reduce((sum, b) => sum + Math.max(0, b.available), 0)
                      .toFixed(3)
                  );
                  const shortage = availabilityMessage(available, needed, l.unit);
                  return (
                    <li key={l.id} className={shortage ? "text-red-600 font-semibold" : "text-gray-600"}>
                      {l.productName}: {shortage ?? `${needed} ${l.unit} needed, ${available} available.`}
                    </li>
                  );
                })}
            </ul>
          )}
        </form>
      </Modal>

      <Modal
        isOpen={dispatchOpen}
        onClose={() => !acting && setDispatchOpen(false)}
        title="Confirm Dispatch & Trigger Stock Deduction"
        description="Creates one confirmed dispatch ID and triggers Siddhant's backend stock deduction"
        className="bg-white max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDispatchOpen(false)}
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="confirm-dispatch-form"
              disabled={Boolean(acting)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50"
            >
              <CheckCircle2 size={14} />
              {acting === "CONFIRM_DISPATCH" ? "Confirming…" : "Confirm Dispatch"}
            </button>
          </>
        }
      >
        <form id="confirm-dispatch-form" onSubmit={handleConfirmDispatch} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Dispatch Warehouse *</label>
              <select
                required
                value={dispatchWarehouseId}
                onChange={(e) => setDispatchWarehouseId(e.target.value)}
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
              <label className="block font-semibold text-gray-700 mb-1">Delivery Challan # *</label>
              <input
                type="text"
                required
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Carrier Name</label>
              <input
                type="text"
                value={carrierName}
                onChange={(e) => setCarrierName(e.target.value)}
                placeholder="e.g. BlueDart / Delhivery"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Tracking Reference</label>
              <input
                type="text"
                value={trackingReference}
                onChange={(e) => setTrackingReference(e.target.value)}
                placeholder="AWB / Tracking ID"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-gray-800">Lines to Dispatch (Partial Allowed)</p>
            {dispatchLines.map((l, idx) => (
              <div
                key={l.orderLineId}
                className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 items-center"
              >
                <div className="col-span-5">
                  <div className="font-bold text-gray-900 truncate">{l.productLabel}</div>
                  <div className="text-[10px] text-amber-700">
                    Remaining: {l.remainingQuantity} {l.unit}
                  </div>
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min="0"
                    max={l.remainingQuantity}
                    step="any"
                    value={l.dispatchedQuantity}
                    onChange={(e) =>
                      setDispatchLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, dispatchedQuantity: e.target.value } : x
                        )
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-2">
                  <input
                    type="text"
                    value={l.batchNumber}
                    onChange={(e) =>
                      setDispatchLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, batchNumber: e.target.value } : x))
                      )
                    }
                    placeholder="Batch #"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="text"
                    value={l.serialNumbersText}
                    onChange={(e) =>
                      setDispatchLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, serialNumbersText: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Serials (comma-sep)"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
              </div>
            ))}
          </div>
        </form>
      </Modal>

      {/* Cancel Before Dispatch Modal */}
      <Modal
        isOpen={cancelOpen}
        onClose={() => !acting && setCancelOpen(false)}
        title="Cancel Order Before Dispatch"
        description="Releases any reservation and leaves physical stock untouched"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Keep Order
            </button>
            <button
              type="submit"
              form="cancel-order-form"
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-xl"
            >
              Confirm Cancellation
            </button>
          </>
        }
      >
        <form id="cancel-order-form" onSubmit={handleCancelBeforeDispatch} className="space-y-3 text-xs">
          <textarea
            rows={3}
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Reason for cancellation before dispatch…"
            className="w-full px-3 py-2 rounded-xl border border-gray-200"
          />
        </form>
      </Modal>

      {/* Failed Delivery / Customer Return Modal */}
      <Modal
        isOpen={Boolean(issueModal)}
        onClose={() => !acting && setIssueModal(null)}
        title={
          issueModal?.mode === "FAILED"
            ? `Report Failed Delivery — ${issueModal.dispatch.dispatchNumber}`
            : `Record Customer Return — ${issueModal?.dispatch.dispatchNumber || ""}`
        }
        className="bg-white max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setIssueModal(null)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="dispatch-issue-form"
              disabled={Boolean(acting)}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
            >
              Submit
            </button>
          </>
        }
      >
        <form id="dispatch-issue-form" onSubmit={handleDispatchIssueSubmit} className="space-y-3 text-xs">
          {issueModal?.mode === "RETURN" && (
            <div className="space-y-2">
              <p className="font-bold text-gray-700">Returned Quantities</p>
              {issueModal.dispatch.lines?.map((l) => (
                <div key={l.orderLineId || l.productId} className="flex items-center justify-between gap-3">
                  <span className="truncate font-semibold">
                    {l.productName || l.productId} (Sent: {l.dispatchedQuantity}{l.returnedQuantity ? `, already returned: ${l.returnedQuantity}` : ""})
                  </span>
                  <input
                    type="number"
                    min="0"
                    max={l.dispatchedQuantity - (l.returnedQuantity || 0)}
                    step="any"
                    value={returnQuantities[l.orderLineId || l.productId] || "0"}
                    onChange={(e) =>
                      setReturnQuantities((prev) => ({ ...prev, [l.orderLineId || l.productId]: e.target.value }))
                    }
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-gray-200"
                  />
                </div>
              ))}
            </div>
          )}
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={issueReason}
              onChange={(e) => setIssueReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
