"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { Plus } from "lucide-react";
import { createCountSession, fetchCountSessions } from "@/lib/api/stockControlApi";
import { fetchInventoryProducts, fetchWarehouses } from "@/lib/api/inventoryApi";
import { getTeamMembers, type TeamMember } from "@/lib/api/organizationsApi";
import {
  DataTable,
  Field,
  FormModal,
  InventoryPage,
  filterClass,
  inputClass,
  primaryButton,
  type ApiError,
} from "@/components/inventory/StockControlUI";
import { ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatShortDate } from "@/lib/utils/erpHelpers";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import type { CountSessionRow } from "@/types/stockControl";
import type { InventoryProduct, Warehouse } from "@/types/inventory";

const STATUSES = ["DRAFT", "IN_PROGRESS", "PENDING_APPROVAL", "COMPLETED", "REJECTED"];

export default function StockCountsPage() {
  const router = useRouter();
  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.INVENTORY_MANAGE);

  const [rows, setRows] = useState<CountSessionRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    warehouseId: "",
    locationId: "",
    countDate: new Date().toISOString().slice(0, 10),
    assignedToId: "",
    productIds: [] as string[],
    notes: "",
  });
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchCountSessions({ status }));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    fetchWarehouses().then(setWarehouses).catch(() => setWarehouses([]));
    fetchInventoryProducts({ status: "ACTIVE" }).then(setProducts).catch(() => setProducts([]));
    getTeamMembers().then(setMembers).catch(() => setMembers([]));
  }, []);

  const submit = async () => {
    setSaving(true);
    try {
      const created = await createCountSession({
        warehouseId: form.warehouseId,
        locationId: form.locationId || undefined,
        countDate: form.countDate,
        assignedToId: form.assignedToId || undefined,
        productIds: form.productIds.length ? form.productIds : undefined,
        notes: form.notes.trim() || undefined,
      });
      toast.success(`Count ${created.sessionNumber} created.`);
      router.push(`/inventory/counts/${created.id}`);
    } catch (err) {
      toast.error((err as Error).message);
      setSaving(false);
    }
  };

  const locations = warehouses.find((w) => w.id === form.warehouseId)?.locations ?? [];

  return (
    <InventoryPage
      title="Physical Stock Counts"
      description="Count what is on the shelf, explain differences, and adjust stock only after someone else approves."
      loading={loading}
      error={error}
      endpoint="/api/inventory/counts"
      onRefresh={load}
      actions={
        canManage && (
          <button type="button" onClick={() => setOpen(true)} className={primaryButton}>
            <Plus size={14} /> New count
          </button>
        )
      }
    >
      <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={filterClass}>
        <option value="">All statuses</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace(/_/g, " ")}
          </option>
        ))}
      </select>

      <DataTable
        columns={["Session", "Warehouse", "Count date", "Created by", "Assigned to", "Counted", "With variance", "Status"]}
        loading={loading}
        isEmpty={rows.length === 0}
        empty="No stock counts yet."
      >
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-gray-50">
            <td className="px-4 py-3">
              <Link href={`/inventory/counts/${r.id}`} className="font-bold text-blue-600 hover:underline">
                {r.sessionNumber}
              </Link>
            </td>
            <td className="px-4 py-3 text-gray-700">{r.warehouse.name}</td>
            <td className="px-4 py-3 text-gray-700">{formatShortDate(r.countDate)}</td>
            <td className="px-4 py-3 text-gray-700">{r.createdByName || "—"}</td>
            <td className="px-4 py-3 text-gray-700">{r.assignedToName || "Anyone"}</td>
            <td className="px-4 py-3">
              {r.countedItems} of {r.itemCount}
            </td>
            <td className={`px-4 py-3 font-bold ${r.varianceItems ? "text-red-600" : "text-gray-700"}`}>{r.varianceItems}</td>
            <td className="px-4 py-3">
              <ErpStatusBadge status={r.status} />
            </td>
          </tr>
        ))}
      </DataTable>

      <FormModal
        isOpen={open}
        title="New stock count"
        description="System quantities are recorded when the count starts."
        submitLabel="Create count"
        saving={saving}
        onClose={() => setOpen(false)}
        onSubmit={submit}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Warehouse *">
            <select
              required
              value={form.warehouseId}
              onChange={(e) => set({ warehouseId: e.target.value, locationId: "" })}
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
              <option value="">Whole warehouse</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {l.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Count date *">
            <input
              type="date"
              required
              value={form.countDate}
              onChange={(e) => set({ countDate: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Assigned counter">
            <select value={form.assignedToId} onChange={(e) => set({ assignedToId: e.target.value })} className={inputClass}>
              <option value="">Anyone</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Products (leave empty to count everything in stock there)">
          <select
            multiple
            size={5}
            value={form.productIds}
            onChange={(e) => set({ productIds: Array.from(e.target.selectedOptions, (o) => o.value) })}
            className={inputClass}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes">
          <textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} className={inputClass} />
        </Field>
      </FormModal>
    </InventoryPage>
  );
}
