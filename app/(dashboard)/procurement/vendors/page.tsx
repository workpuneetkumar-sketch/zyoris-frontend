"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Building2, Edit3, Plus, RefreshCw, Search } from "lucide-react";
import { createVendor, fetchVendors, updateVendor } from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { Modal } from "@/components/ui/Modal";
import type { CreateVendorPayload, Vendor } from "@/types/procurement";

const EMPTY_FORM: CreateVendorPayload = {
  vendorCode: "",
  name: "",
  contactPerson: "",
  email: "",
  phone: "",
  taxId: "",
  paymentTerms: "Net 30",
  currency: "INR",
  address: "",
  status: "ACTIVE",
};

export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [form, setForm] = useState<CreateVendorPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchVendors(search);
      setVendors(list);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  const openCreate = () => {
    setEditingVendor(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (v: Vendor) => {
    setEditingVendor(v);
    setForm({
      vendorCode: v.vendorCode || "",
      name: v.name || "",
      contactPerson: v.contactPerson || "",
      email: v.email || "",
      phone: v.phone || "",
      taxId: v.taxId || v.gstNumber || "",
      paymentTerms: v.paymentTerms || "Net 30",
      currency: v.currency || "INR",
      address: v.address || "",
      status: v.status || "ACTIVE",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Vendor name is required.");
      return;
    }
    setSaving(true);
    try {
      if (editingVendor) {
        await updateVendor(editingVendor.id, form);
        toast.success("Vendor updated.");
      } else {
        await createVendor(form);
        toast.success("Vendor created.");
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save vendor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Vendor Master</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Canonical Vendor IDs (aligned with Om AP / Vendor Bills) used across RFQs, Quotes, and Purchase Orders.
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
            Add Vendor
          </button>
        </div>
      </div>

      <ProcurementSubNav />

      {error && <ErpErrorBanner error={error} endpoint="/api/vendors" onRetry={load} />}

      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor name, code, ID, GST/Tax ID…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>
        <p className="text-xs text-gray-500 font-medium">{vendors.length} canonical vendors</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">Canonical ID / Code</th>
                <th className="px-4 py-3">Vendor Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Tax / GST ID</th>
                <th className="px-4 py-3">Terms &amp; Currency</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                    Loading vendors…
                  </td>
                </tr>
              ) : vendors.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <Building2 size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm font-semibold text-gray-700">No vendors found</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Add a canonical vendor record so RFQs, POs, and Vendor Bills share the same Vendor ID.
                    </p>
                  </td>
                </tr>
              ) : (
                vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3 font-mono text-[11px] text-gray-700">
                      <div className="font-bold text-gray-900">{v.vendorCode || "—"}</div>
                      <div className="text-[10px] text-gray-400">{v.id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900">{v.name}</div>
                      {v.address && <div className="text-[11px] text-gray-400 truncate max-w-xs">{v.address}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <div>{v.contactPerson || "—"}</div>
                      <div className="text-[11px] text-gray-400">{v.email || v.phone || "—"}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-gray-700">
                      {v.taxId || v.gstNumber || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {v.paymentTerms || "Net 30"} · {v.currency || "INR"}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={v.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                      >
                        <Edit3 size={12} />
                        Edit
                      </button>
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
        title={editingVendor ? "Edit Vendor" : "Create Canonical Vendor"}
        description="Canonical vendor record shared across Procurement & Accounts Payable"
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
              form="vendor-form"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {saving ? "Saving…" : editingVendor ? "Update Vendor" : "Create Vendor"}
            </button>
          </>
        }
      >
        <form id="vendor-form" onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Vendor Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Bharat Industrial Supplies Pvt Ltd"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Vendor Code</label>
            <input
              type="text"
              value={form.vendorCode || ""}
              onChange={(e) => setForm({ ...form, vendorCode: e.target.value })}
              placeholder="e.g. VND-001"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Contact Person</label>
            <input
              type="text"
              value={form.contactPerson || ""}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Email</label>
            <input
              type="email"
              value={form.email || ""}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone || ""}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">GST / Tax ID</label>
            <input
              type="text"
              value={form.taxId || ""}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Payment Terms</label>
            <input
              type="text"
              value={form.paymentTerms || ""}
              onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
              placeholder="Net 30"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Currency &amp; Status</label>
            <div className="flex gap-2">
              <select
                value={form.currency || "INR"}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
              <select
                value={form.status || "ACTIVE"}
                onChange={(e) => setForm({ ...form, status: e.target.value as Vendor["status"] })}
                className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-gray-700 mb-1">Address</label>
            <textarea
              rows={2}
              value={form.address || ""}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
