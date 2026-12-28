"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { actOnReservation, fetchReservations } from "@/lib/api/stockControlApi";
import { fetchWarehouses } from "@/lib/api/inventoryApi";
import {
  DataTable,
  Field,
  FormModal,
  HistoryModal,
  InventoryPage,
  StatCard,
  filterClass,
  formatDateTime,
  inputClass,
  type ApiError,
} from "@/components/inventory/StockControlUI";
import { ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import type { ReservationAction, StockReservation } from "@/types/stockControl";
import type { Warehouse } from "@/types/inventory";

const STATUSES = ["ACTIVE", "PARTIALLY_FULFILLED", "FULFILLED", "RELEASED", "CANCELLED", "EXPIRED", "CHANGED"];

const ACTION_TEXT: Record<ReservationAction, { title: string; submit: string }> = {
  RELEASE: { title: "Release reserved stock", submit: "Release" },
  CANCEL: { title: "Cancel reservation", submit: "Cancel reservation" },
  REQUEST_EXTENSION: { title: "Request a later expiry", submit: "Send for approval" },
  APPROVE_EXTENSION: { title: "Approve extension", submit: "Approve" },
  REJECT_EXTENSION: { title: "Reject extension", submit: "Reject" },
};

export default function ReservationsPage() {
  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.INVENTORY_MANAGE);
  const canApprove = isAdmin || hasPermission(PERMISSIONS.INVENTORY_APPROVE);

  const [rows, setRows] = useState<StockReservation[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [status, setStatus] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [dialog, setDialog] = useState<{ row: StockReservation; action: ReservationAction } | null>(null);
  const [history, setHistory] = useState<StockReservation | null>(null);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchReservations({ status, warehouseId }));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [status, warehouseId]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    fetchWarehouses().then(setWarehouses).catch(() => setWarehouses([]));
  }, []);

  const open = (row: StockReservation, action: ReservationAction) => {
    setQuantity(String(row.heldQuantity));
    setReason("");
    setExpiresAt("");
    setDialog({ row, action });
  };

  const submit = async () => {
    if (!dialog) return;
    setSaving(true);
    try {
      await actOnReservation(dialog.row.id, {
        action: dialog.action,
        reason: reason.trim() || undefined,
        quantity: dialog.action === "RELEASE" ? Number(quantity) : undefined,
        expiresAt: dialog.action === "REQUEST_EXTENSION" ? new Date(expiresAt).toISOString() : undefined,
      });
      toast.success(`${ACTION_TEXT[dialog.action].title}: done.`);
      setDialog(null);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const live = rows.filter((r) => r.heldQuantity > 0);
  const waiting = rows.filter((r) => r.extensionRequestedTo).length;

  return (
    <InventoryPage
      title="Stock Reservations"
      description="Stock held for sales orders: who holds it, how much is left, and when the hold ends."
      loading={loading}
      error={error}
      endpoint="/api/inventory/reservations"
      onRefresh={load}
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Live reservations" value={live.length} tone="text-blue-600" />
        <StatCard label="Quantity held" value={Number(live.reduce((s, r) => s + r.heldQuantity, 0).toFixed(3))} />
        <StatCard label="Extensions waiting" value={waiting} tone="text-amber-600" />
        <StatCard label="Expired" value={rows.filter((r) => r.status === "EXPIRED").length} tone="text-red-600" />
      </div>

      <div className="flex flex-wrap gap-2">
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={filterClass}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <select
          aria-label="Warehouse"
          value={warehouseId}
          onChange={(e) => setWarehouseId(e.target.value)}
          className={filterClass}
        >
          <option value="">All warehouses</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={["Order", "Product", "Warehouse", "Reserved", "Fulfilled", "Released", "Still held", "Status", "Expires", "Actions"]}
        loading={loading}
        isEmpty={rows.length === 0}
        empty="No reservations match. Reserve stock from a sales order's fulfilment page."
      >
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-3">
              {r.orderNumber ? (
                <Link href={`/sales/fulfilment/${encodeURIComponent(r.orderId)}`} className="font-bold text-blue-600 hover:underline">
                  {r.orderNumber}
                </Link>
              ) : (
                <span className="font-bold text-gray-900">{r.orderId}</span>
              )}
              <div className="text-[11px] text-gray-500">{r.customerName}</div>
            </td>
            <td className="px-4 py-3">
              <div className="font-semibold text-gray-900">{r.product.name}</div>
              <div className="text-[10px] font-mono text-gray-400">
                {r.product.sku} · {r.product.unitOfMeasure}
              </div>
            </td>
            <td className="px-4 py-3 text-gray-700">{r.warehouse.name}</td>
            <td className="px-4 py-3">{r.quantity}</td>
            <td className="px-4 py-3 text-emerald-700 font-semibold">{r.fulfilledQuantity}</td>
            <td className="px-4 py-3">{r.releasedQuantity}</td>
            <td className="px-4 py-3 font-extrabold text-blue-700">{r.heldQuantity}</td>
            <td className="px-4 py-3">
              <ErpStatusBadge status={r.status} />
              {r.releaseReason && <div className="text-[11px] text-gray-500 mt-1 max-w-[200px]">{r.releaseReason}</div>}
            </td>
            <td className="px-4 py-3 text-gray-700">
              {r.expiresAt ? formatDateTime(r.expiresAt) : "No expiry"}
              {r.extensionRequestedTo && (
                <div className="text-[11px] text-amber-700 font-semibold mt-1">
                  Extension to {formatDateTime(r.extensionRequestedTo)} waiting for approval
                </div>
              )}
            </td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap gap-x-3 gap-y-1 font-semibold">
                {canManage && r.heldQuantity > 0 && (
                  <>
                    <button type="button" onClick={() => open(r, "RELEASE")} className="text-blue-600 hover:underline">
                      Release
                    </button>
                    <button type="button" onClick={() => open(r, "CANCEL")} className="text-red-600 hover:underline">
                      Cancel
                    </button>
                    {r.expiresAt && !r.extensionRequestedTo && (
                      <button type="button" onClick={() => open(r, "REQUEST_EXTENSION")} className="text-gray-700 hover:underline">
                        Extend
                      </button>
                    )}
                  </>
                )}
                {canApprove && r.heldQuantity > 0 && r.extensionRequestedTo && (
                  <>
                    <button type="button" onClick={() => open(r, "APPROVE_EXTENSION")} className="text-emerald-700 hover:underline">
                      Approve extension
                    </button>
                    <button type="button" onClick={() => open(r, "REJECT_EXTENSION")} className="text-red-600 hover:underline">
                      Reject extension
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setHistory(r)} className="text-gray-500 hover:underline">
                  History
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      <FormModal
        isOpen={Boolean(dialog)}
        title={dialog ? ACTION_TEXT[dialog.action].title : ""}
        description={dialog ? `${dialog.row.product.name} · ${dialog.row.heldQuantity} still held` : undefined}
        submitLabel={dialog ? ACTION_TEXT[dialog.action].submit : ""}
        saving={saving}
        onClose={() => setDialog(null)}
        onSubmit={submit}
      >
        {dialog?.action === "RELEASE" && (
          <Field label="Quantity to release *">
            <input
              type="number"
              min="0.001"
              max={dialog.row.heldQuantity}
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        {dialog?.action === "REQUEST_EXTENSION" && (
          <Field label="New expiry *">
            <input
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        {dialog?.action === "APPROVE_EXTENSION" && (
          <p className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
            {dialog.row.extensionRequestedByName || "A colleague"} asked to move the expiry to{" "}
            <strong>{formatDateTime(dialog.row.extensionRequestedTo)}</strong>: {dialog.row.extensionReason}
          </p>
        )}
        <Field label={dialog?.action === "APPROVE_EXTENSION" ? "Comment" : "Reason *"}>
          <textarea
            rows={2}
            required={dialog?.action !== "APPROVE_EXTENSION"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={inputClass}
          />
        </Field>
      </FormModal>

      <HistoryModal
        title={`Reservation history: ${history?.orderNumber || history?.orderId || ""}`}
        onClose={() => setHistory(null)}
        items={
          history &&
          history.events.map((e) => ({
            id: e.id,
            title: e.action.replace(/_/g, " "),
            at: e.createdAt,
            by: e.actorName,
            detail: (
              <>
                {e.fromStatus ? `${e.fromStatus} → ${e.toStatus}` : e.toStatus}
                {e.quantity !== null && ` · quantity ${e.quantity}`}
                {e.reference && ` · ${e.reference}`}
              </>
            ),
            notes: e.reason,
          }))
        }
      />
    </InventoryPage>
  );
}
