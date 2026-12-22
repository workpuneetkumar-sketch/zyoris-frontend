"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { ChevronRight, Edit3, Package, Plus, RefreshCw, Search } from "lucide-react";
import {
  createInventoryProduct,
  fetchInventoryProducts,
  updateInventoryProduct,
} from "@/lib/api/inventoryApi";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { CreateProductPayload, InventoryProduct, ProductStatus } from "@/types/inventory";

const EMPTY_FORM: CreateProductPayload = {
  sku: "",
  name: "",
  description: "",
  category: "General",
  unitOfMeasure: "PCS",
  taxClass: "GST_18",
  reorderLevel: 10,
  standardCost: undefined,
  trackBatch: false,
  trackSerial: false,
  trackExpiry: false,
  status: "ACTIVE",
};

export default function InventoryProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryProduct | null>(null);
  const [form, setForm] = useState<CreateProductPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchInventoryProducts({
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setProducts(list);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: InventoryProduct) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      description: p.description || "",
      category: p.category || "General",
      unitOfMeasure: p.unitOfMeasure || "PCS",
      taxClass: p.taxClass || "GST_18",
      reorderLevel: p.reorderLevel ?? 10,
      standardCost: p.standardCost,
      trackBatch: Boolean(p.trackBatch),
      trackSerial: Boolean(p.trackSerial),
      trackExpiry: Boolean(p.trackExpiry),
      status: p.status || "ACTIVE",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim()) {
      toast.error("SKU code and Product name are required.");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateInventoryProduct(editing.id, form);
        toast.success(`Updated SKU ${form.sku}.`);
      } else {
        await createInventoryProduct(form);
        toast.success(`Created SKU ${form.sku}.`);
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Product &amp; SKU Master
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Canonical product IDs shared across Purchase Requisitions, RFQs, Purchase Orders, GRNs, and Stock Ledger.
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
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus size={14} />
            Add Product / SKU
          </button>
        </div>
      </div>

      <InventorySubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/inventory/products" onRetry={load} />
      )}

      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {["", "ACTIVE", "INACTIVE", "DISCONTINUED"].map((st) => (
            <button
              key={st || "ALL"}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                statusFilter === st
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
              }`}
            >
              {st || "All"}
            </button>
          ))}
        </div>
        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU code, name, category…"
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                <th className="px-4 py-3">SKU Code</th>
                <th className="px-4 py-3">Product Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Tax Class</th>
                <th className="px-4 py-3">Reorder Level</th>
                <th className="px-4 py-3">Std. Cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                    Loading products…
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <Package size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm font-semibold text-gray-700">No products / SKUs found</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Create canonical SKUs so procurement and warehouse stock share identical product IDs.
                    </p>
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => router.push(`/inventory/products/${p.id}`)}
                    className="hover:bg-gray-50 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-blue-600">{p.sku}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900">{p.name}</div>
                      <div className="text-[10px] text-gray-400">
                        {[
                          p.trackBatch && "Batch",
                          p.trackSerial && "Serial",
                          p.trackExpiry && "Expiry",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Standard tracking"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{p.category}</td>
                    <td className="px-4 py-3 font-semibold text-gray-800">{p.unitOfMeasure}</td>
                    <td className="px-4 py-3 font-mono text-gray-700">{p.taxClass}</td>
                    <td className="px-4 py-3 text-gray-700">{p.reorderLevel}</td>
                    <td className="px-4 py-3 text-gray-700">
                      {p.standardCost != null ? formatCurrencyAmount(p.standardCost) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(p);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 font-semibold"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                      <Link
                        href={`/inventory/products/${p.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-0.5 text-blue-600 font-semibold hover:underline"
                      >
                        Detail <ChevronRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? `Edit SKU ${editing.sku}` : "Create Canonical Product / SKU"}
        description="Duplicate SKUs are validated and rejected by backend company policy"
        className="bg-white max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="product-form"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {saving ? "Saving…" : editing ? "Update Product" : "Create Product"}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">SKU Code *</label>
            <input
              type="text"
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="e.g. SKU-LAP-001"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Product Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. ThinkPad T14 Gen 5"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Category *</label>
            <input
              type="text"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Unit of Measure *</label>
            <select
              value={form.unitOfMeasure}
              onChange={(e) => setForm({ ...form, unitOfMeasure: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
            >
              {["PCS", "KG", "BOX", "LTR", "MTR", "SET", "PACK", "UNIT"].map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Tax Class *</label>
            <select
              value={form.taxClass}
              onChange={(e) => setForm({ ...form, taxClass: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
            >
              {["GST_0", "GST_5", "GST_12", "GST_18", "GST_28", "EXEMPT"].map((tc) => (
                <option key={tc} value={tc}>
                  {tc}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Reorder Level *</label>
            <input
              type="number"
              min="0"
              required
              value={form.reorderLevel}
              onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Standard Cost (Optional)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={form.standardCost ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  standardCost: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Status</label>
            <select
              value={form.status || "ACTIVE"}
              onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="DISCONTINUED">DISCONTINUED</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.trackBatch)}
                onChange={(e) => setForm({ ...form, trackBatch: e.target.checked })}
                className="rounded border-gray-300 text-blue-600"
              />
              Track Batch
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.trackSerial)}
                onChange={(e) => setForm({ ...form, trackSerial: e.target.checked })}
                className="rounded border-gray-300 text-blue-600"
              />
              Track Serial
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.trackExpiry)}
                onChange={(e) => setForm({ ...form, trackExpiry: e.target.checked })}
                className="rounded border-gray-300 text-blue-600"
              />
              Track Expiry
            </label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
