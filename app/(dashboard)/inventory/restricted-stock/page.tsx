"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { CalendarX, Plus } from "lucide-react";
import {
  actOnStockException,
  createStockException,
  fetchStockExceptions,
  quarantineExpiredStock,
} from "@/lib/api/stockControlApi";
import { fetchInventoryProducts, fetchStockOverview, fetchWarehouses } from "@/lib/api/inventoryApi";
import { fetchGrns } from "@/lib/api/procurementApi";
import { availabilityMessage, newIdempotencyKey } from "@/lib/utils/stockAdapters";
import {
  DataTable,
  Field,
  FormModal,
  HistoryModal,
  InventoryPage,
  StatCard,
  filterClass,
  inputClass,
  primaryButton,
  secondaryButton,
  type ApiError,
} from "@/components/inventory/StockControlUI";
import { AttachmentUploader, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatShortDate } from "@/lib/utils/erpHelpers";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import type {
  CreateStockExceptionPayload,
  StockCondition,
  StockException,
  StockExceptionAction,
} from "@/types/stockControl";
import type { InventoryProduct, StockOverviewResponse, Warehouse } from "@/types/inventory";
import type { AttachmentRef, GoodsReceivedNote } from "@/types/procurement";

type NewCondition = CreateStockExceptionPayload["condition"];
const CONDITIONS: NewCondition[] = ["DAMAGED", "EXPIRED", "REJECTED", "QUARANTINED", "BLOCKED"];

const ACTION_TEXT: Record<StockExceptionAction, { title: string; submit: string; note: string }> = {
  INSPECT: {
    title: "Record inspection / keep restricted",
    submit: "Save inspection",
    note: "The stock stays restricted. You can change its condition.",
  },
  RELEASE: { title: "Release to usable stock", submit: "Release", note: "The quantity becomes available for orders again." },
  WRITE_OFF: { title: "Write off stock", submit: "Write off", note: "The quantity leaves stock for good and its value is recorded as a loss." },
  RETURN_TO_SUPPLIER: {
    title: "Return to supplier",
    submit: "Create return",
    note: "Creates a purchase return against the goods received note.",
  },
};

const emptyForm = {
  productId: "",
  warehouseId: "",
  locationId: "",
  batchNumber: "",
  quantity: "1",
  condition: "DAMAGED" as NewCondition,
  reason: "",
  inspectionNotes: "",
};

function RestrictedStockContent() {
  const params = useSearchParams();
  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.INVENTORY_MANAGE);
  const canWriteOff = isAdmin || hasPermission(PERMISSIONS.INVENTORY_APPROVE);
  const canReturn = isAdmin || hasPermission(PERMISSIONS.PROCUREMENT_CREATE);
  const canRelease = isAdmin || hasPermission(PERMISSIONS.INVENTORY_EXCEPTIONS_RELEASE);

  const [rows, setRows] = useState<StockException[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [status, setStatus] = useState("OPEN");
  const [condition, setCondition] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(params.get("new") === "1");
  const [form, setForm] = useState({
    ...emptyForm,
    productId: params.get("productId") || "",
    warehouseId: params.get("warehouseId") || "",
  });
  const [stock, setStock] = useState<StockOverviewResponse | null>(null);
  const [evidence, setEvidence] = useState<AttachmentRef[]>([]);
  const [key, setKey] = useState(newIdempotencyKey);

  const [dialog, setDialog] = useState<{ row: StockException; action: StockExceptionAction } | null>(null);
  const [act, setAct] = useState({ quantity: "", condition: "" as StockCondition | "", reason: "", notes: "", grnLineId: "" });
  const [grns, setGrns] = useState<GoodsReceivedNote[]>([]);
  const [history, setHistory] = useState<StockException | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchStockExceptions({ status, condition, warehouseId: warehouseFilter }));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [status, condition, warehouseFilter]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    fetchInventoryProducts({ status: "ACTIVE" }).then(setProducts).catch(() => setProducts([]));
    fetchWarehouses().then(setWarehouses).catch(() => setWarehouses([]));
  }, []);
  useEffect(() => {
    setStock(null);
    if (!createOpen || !form.productId || !form.warehouseId) return;
    let current = true;
    fetchStockOverview({ productId: form.productId, warehouseId: form.warehouseId })
      .then((s) => current && setStock(s))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [createOpen, form.productId, form.warehouseId]);

  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const run = async (work: () => Promise<unknown>, done: string, close: () => void) => {
    setSaving(true);
    try {
      await work();
      toast.success(done);
      close();
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const openCreate = () => {
    setForm(emptyForm);
    setEvidence([]);
    setKey(newIdempotencyKey());
    setCreateOpen(true);
  };

  const openAction = (row: StockException, action: StockExceptionAction) => {
    setAct({ quantity: String(row.remainingQuantity), condition: row.condition, reason: "", notes: "", grnLineId: row.grnLineId ?? "" });
    setEvidence([]);
    setKey(newIdempotencyKey());
    setDialog({ row, action });
    if (action === "RETURN_TO_SUPPLIER" && !row.grnLineId) {
      fetchGrns().then(setGrns).catch(() => setGrns([]));
    }
  };

  const warehouse = warehouses.find((w) => w.id === form.warehouseId);
  const place = stock?.balances.find((b) => (b.locationId || "") === form.locationId);
  // Expired batches are already left out of "available", so they may be restricted on top of it
  const restrictable = stock ? Number(((place?.available ?? 0) + (place?.expired ?? 0)).toFixed(3)) : null;
  const shortage = restrictable === null ? null : availabilityMessage(restrictable, Number(form.quantity), place?.unitOfMeasure);
  const batches = (stock?.batches ?? []).filter((b) => b.batchNumber && b.status === "AVAILABLE");
  const returnLines = grns.flatMap((g) =>
    g.lines
      .filter((l) => l.productId === dialog?.row.product.id && (l.returnableAccepted ?? 0) > 0)
      .map((l) => ({ id: l.id!, label: `${g.grnNumber} · ${g.vendorName ?? ""} · ${l.returnableAccepted} returnable` }))
  );
  const open = rows.filter((r) => r.status === "OPEN");

  return (
    <InventoryPage
      title="Restricted Stock"
      description="Damaged, expired, rejected, quarantined, and blocked goods. None of it can be reserved or dispatched."
      loading={loading}
      error={error}
      endpoint="/api/inventory/exceptions"
      onRefresh={load}
      actions={
        canManage && (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => run(quarantineExpiredStock, "Expired batches checked and quarantined.", () => undefined)}
              className={secondaryButton}
            >
              <CalendarX size={14} /> Quarantine expired
            </button>
            <button type="button" onClick={openCreate} className={primaryButton}>
              <Plus size={14} /> Restrict stock
            </button>
          </>
        )
      }
    >
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {CONDITIONS.map((c) => (
          <StatCard
            key={c}
            label={c}
            value={Number(open.filter((r) => r.condition === c).reduce((s, r) => s + r.remainingQuantity, 0).toFixed(3))}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <select aria-label="Case status" value={status} onChange={(e) => setStatus(e.target.value)} className={filterClass}>
          <option value="OPEN">Open cases</option>
          <option value="CLOSED">Closed cases</option>
          <option value="">All cases</option>
        </select>
        <select aria-label="Condition" value={condition} onChange={(e) => setCondition(e.target.value)} className={filterClass}>
          <option value="">All conditions</option>
          {[...CONDITIONS, "RELEASED"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Warehouse"
          value={warehouseFilter}
          onChange={(e) => setWarehouseFilter(e.target.value)}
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
        columns={["Case", "Product", "Warehouse / Bin", "Batch", "Quantity left", "Condition", "Reason", "Actions"]}
        loading={loading}
        isEmpty={rows.length === 0}
        empty="No restricted stock matches these filters."
      >
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-3">
              <div className="font-bold text-gray-900">{r.caseNumber}</div>
              <div className="text-[11px] text-gray-500">{formatShortDate(r.createdAt)}</div>
            </td>
            <td className="px-4 py-3">
              <div className="font-semibold text-gray-900">{r.product.name}</div>
              <div className="text-[10px] font-mono text-gray-400">{r.product.sku}</div>
            </td>
            <td className="px-4 py-3 text-gray-700">
              {r.warehouse.name}
              {r.locationCode && ` / ${r.locationCode}`}
              {r.bucket === "OFF_STOCK" && <div className="text-[11px] text-gray-500">Rejected on receipt, never in stock</div>}
            </td>
            <td className="px-4 py-3 text-gray-700">
              {r.batchNumber || "—"}
              {r.expiryDate && <div className="text-[11px] text-gray-500">Exp. {formatShortDate(r.expiryDate)}</div>}
            </td>
            <td className="px-4 py-3 font-extrabold text-gray-900">
              {r.remainingQuantity} <span className="font-normal text-gray-500">of {r.quantity}</span>
            </td>
            <td className="px-4 py-3">
              <ErpStatusBadge status={r.condition} />
              {r.status === "CLOSED" && <div className="text-[11px] text-gray-500 mt-1">Closed</div>}
            </td>
            <td className="px-4 py-3 text-gray-700 max-w-[240px]">
              {r.reason}
              {r.inspectionNotes && <div className="text-[11px] text-gray-500">{r.inspectionNotes}</div>}
            </td>
            <td className="px-4 py-3">
              <div className="flex flex-wrap gap-x-3 gap-y-1 font-semibold">
                {r.status === "OPEN" && canManage && (
                  <button type="button" onClick={() => openAction(r, "INSPECT")} className="text-blue-600 hover:underline">
                    Inspect
                  </button>
                )}
                {r.status === "OPEN" && canRelease && r.bucket !== "OFF_STOCK" && (
                  <button type="button" onClick={() => openAction(r, "RELEASE")} className="text-emerald-700 hover:underline">
                    Release
                  </button>
                )}
                {r.status === "OPEN" && canReturn && (
                  <button type="button" onClick={() => openAction(r, "RETURN_TO_SUPPLIER")} className="text-orange-700 hover:underline">
                    Return
                  </button>
                )}
                {r.status === "OPEN" && canWriteOff && r.bucket !== "OFF_STOCK" && (
                  <button type="button" onClick={() => openAction(r, "WRITE_OFF")} className="text-red-600 hover:underline">
                    Write off
                  </button>
                )}
                <button type="button" onClick={() => setHistory(r)} className="text-gray-500 hover:underline">
                  History
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>
      {canManage && (!canRelease || !canWriteOff) && (
        <p className="text-xs text-gray-500">
          Releasing stock needs the “{PERMISSIONS.INVENTORY_EXCEPTIONS_RELEASE}” permission and writing it off needs “
          {PERMISSIONS.INVENTORY_APPROVE}”.
        </p>
      )}

      <FormModal
        isOpen={createOpen}
        title="Restrict stock"
        description="Moves the quantity out of available stock until someone decides what happens to it."
        submitLabel="Restrict stock"
        saving={saving}
        onClose={() => setCreateOpen(false)}
        onSubmit={() =>
          run(
            () =>
              createStockException({
                productId: form.productId,
                warehouseId: form.warehouseId,
                locationId: form.locationId || undefined,
                batchNumber: form.batchNumber || undefined,
                quantity: Number(form.quantity),
                condition: form.condition,
                reason: form.reason.trim(),
                inspectionNotes: form.inspectionNotes.trim() || undefined,
                evidence,
                idempotencyKey: key,
              }),
            "Stock restricted.",
            () => setCreateOpen(false)
          )
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Product *">
            <select
              required
              value={form.productId}
              onChange={(e) => set({ productId: e.target.value, batchNumber: "" })}
              className={inputClass}
            >
              <option value="">Select product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Condition *">
            <select value={form.condition} onChange={(e) => set({ condition: e.target.value as NewCondition })} className={inputClass}>
              {CONDITIONS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Warehouse *">
            <select
              required
              value={form.warehouseId}
              onChange={(e) => set({ warehouseId: e.target.value, locationId: "", batchNumber: "" })}
              className={inputClass}
            >
              <option value="">Select warehouse…</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Bin / Location">
            <select value={form.locationId} onChange={(e) => set({ locationId: e.target.value })} className={inputClass}>
              <option value="">No bin</option>
              {(warehouse?.locations ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} ({l.type})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity *">
            <input
              type="number"
              min="0.001"
              step="any"
              required
              value={form.quantity}
              onChange={(e) => set({ quantity: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Batch">
            <input
              list="restrict-batches"
              value={form.batchNumber}
              onChange={(e) => set({ batchNumber: e.target.value })}
              className={inputClass}
            />
            <datalist id="restrict-batches">
              {batches.map((b) => (
                <option key={b.id} value={b.batchNumber}>
                  {b.quantity} {b.expiryDate ? `· exp. ${b.expiryDate}` : ""}
                </option>
              ))}
            </datalist>
          </Field>
        </div>
        {restrictable !== null && (
          <p className={shortage ? "text-red-600 font-semibold" : "text-gray-500"}>
            {shortage ?? `${restrictable} can be restricted here.`}
          </p>
        )}
        <Field label="Reason *">
          <textarea rows={2} required value={form.reason} onChange={(e) => set({ reason: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Inspection notes">
          <textarea
            rows={2}
            value={form.inspectionNotes}
            onChange={(e) => set({ inspectionNotes: e.target.value })}
            className={inputClass}
          />
        </Field>
        <AttachmentUploader label="Evidence" attachments={evidence} onChange={setEvidence} disabled={saving} />
      </FormModal>

      <FormModal
        isOpen={Boolean(dialog)}
        title={dialog ? `${ACTION_TEXT[dialog.action].title}: ${dialog.row.caseNumber}` : ""}
        description={dialog ? ACTION_TEXT[dialog.action].note : undefined}
        submitLabel={dialog ? ACTION_TEXT[dialog.action].submit : ""}
        saving={saving}
        onClose={() => setDialog(null)}
        onSubmit={() =>
          dialog &&
          run(
            () =>
              actOnStockException(dialog.row.id, {
                action: dialog.action,
                ...(dialog.action === "INSPECT"
                  ? { condition: act.condition || undefined }
                  : { quantity: Number(act.quantity) }),
                reason: act.reason.trim() || undefined,
                ...(dialog.action === "RETURN_TO_SUPPLIER" ? {} : { notes: act.notes.trim() || undefined, evidence }),
                grnLineId: dialog.action === "RETURN_TO_SUPPLIER" ? act.grnLineId || undefined : undefined,
                idempotencyKey: key,
              }),
            `${ACTION_TEXT[dialog.action].title}: done.`,
            () => setDialog(null)
          )
        }
      >
        {dialog?.action === "INSPECT" ? (
          <Field label="Condition after inspection">
            <select
              value={act.condition}
              onChange={(e) => setAct((p) => ({ ...p, condition: e.target.value as StockCondition }))}
              className={inputClass}
            >
              {(dialog.row.bucket === "OFF_STOCK" ? ["REJECTED"] : CONDITIONS).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label={`Quantity * (up to ${dialog?.row.remainingQuantity ?? 0})`}>
            <input
              type="number"
              min="0.001"
              max={dialog?.row.remainingQuantity}
              step="any"
              required
              value={act.quantity}
              onChange={(e) => setAct((p) => ({ ...p, quantity: e.target.value }))}
              className={inputClass}
            />
          </Field>
        )}
        {dialog?.action === "RETURN_TO_SUPPLIER" && !dialog.row.grnLineId && (
          <Field label="Goods received note it came from *">
            <select
              required
              value={act.grnLineId}
              onChange={(e) => setAct((p) => ({ ...p, grnLineId: e.target.value }))}
              className={inputClass}
            >
              <option value="">{returnLines.length ? "Select GRN…" : "No GRN with returnable quantity"}</option>
              {returnLines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {dialog?.action !== "INSPECT" && (
          <Field label="Reason *">
            <textarea
              rows={2}
              required
              value={act.reason}
              onChange={(e) => setAct((p) => ({ ...p, reason: e.target.value }))}
              className={inputClass}
            />
          </Field>
        )}
        {dialog?.action !== "RETURN_TO_SUPPLIER" && (
          <>
            <Field label={dialog?.action === "INSPECT" ? "Inspection notes *" : "Inspection notes"}>
              <textarea
                rows={2}
                required={dialog?.action === "INSPECT"}
                value={act.notes}
                onChange={(e) => setAct((p) => ({ ...p, notes: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <AttachmentUploader label="Evidence" attachments={evidence} onChange={setEvidence} disabled={saving} />
          </>
        )}
      </FormModal>

      <HistoryModal
        title={`Inspection history: ${history?.caseNumber ?? ""}`}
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
                {e.fromCondition ? `${e.fromCondition} → ${e.toCondition}` : e.toCondition}
                {e.quantity !== null && ` · quantity ${e.quantity}`}
                {e.reference && ` · ${e.reference}`}
                {e.reason && <div>{e.reason}</div>}
              </>
            ),
            notes: e.notes,
            evidence: e.evidence,
          }))
        }
      />
    </InventoryPage>
  );
}

export default function RestrictedStockPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-500">Loading restricted stock…</div>}>
      <RestrictedStockContent />
    </Suspense>
  );
}
