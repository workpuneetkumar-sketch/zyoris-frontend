"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  FilePlus2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Save,
  Trash2,
  ChevronRight,
} from "lucide-react";
import { createRequisition, fetchRequisitions } from "@/lib/api/procurementApi";
import { fetchInventoryProducts } from "@/lib/api/inventoryApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import {
  AttachmentUploader,
  ErpErrorBanner,
  ErpStatusBadge,
} from "@/components/procurement/ProcurementShared";
import { formatShortDate } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { AttachmentRef, PurchaseRequisition } from "@/types/procurement";
import type { InventoryProduct } from "@/types/inventory";

interface DraftLine {
  productId: string;
  quantity: string;
  unit: string;
  estimatedUnitPrice: string;
  notes: string;
}

const STATUS_FILTERS = [
  "",
  "DRAFT",
  "SUBMITTED",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
  "CONVERTED_TO_RFQ",
  "CONVERTED_TO_PO",
];

const COMMON_UNITS = ["PCS", "KG", "BOX", "LTR", "MTR", "SET", "PACK", "UNIT"];

function RequisitionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Create form modal
  const [createOpen, setCreateOpen] = useState(() => searchParams.get("new") === "1");
  const [department, setDepartment] = useState("");
  const [costCenter, setCostCenter] = useState("");
  const [requiredByDate, setRequiredByDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split("T")[0];
  });
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: "", quantity: "1", unit: "PCS", estimatedUnitPrice: "", notes: "" },
  ]);
  const [attachments, setAttachments] = useState<AttachmentRef[]>([]);
  const [submittingMode, setSubmittingMode] = useState<"DRAFT" | "SUBMIT" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prList, productList] = await Promise.all([
        fetchRequisitions({
          status: statusFilter || undefined,
          mine: mineOnly || undefined,
          search: search || undefined,
        }),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
      ]);
      setRequisitions(prList);
      setProducts(productList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, mineOnly, search]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  const handleLineProductChange = (idx: number, productId: string) => {
    const matched = products.find((p) => p.id === productId);
    setLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
              ...line,
              productId,
              unit: matched?.unitOfMeasure || line.unit,
              estimatedUnitPrice:
                matched?.standardCost != null ? String(matched.standardCost) : line.estimatedUnitPrice,
            }
          : line
      )
    );
  };

  const resetForm = () => {
    setDepartment("");
    setCostCenter("");
    setReason("");
    setLines([{ productId: "", quantity: "1", unit: "PCS", estimatedUnitPrice: "", notes: "" }]);
    setAttachments([]);
  };

  const handleCreate = async (submitImmediately: boolean) => {
    if (!department.trim()) {
      toast.error("Department / Cost Centre is required.");
      return;
    }
    if (!requiredByDate) {
      toast.error("Required-by date is required.");
      return;
    }
    if (!reason.trim()) {
      toast.error("Reason / justification is required.");
      return;
    }

    const parsedLines = lines
      .map((l) => ({
        productId: l.productId.trim(),
        quantity: Number(l.quantity),
        unit: l.unit.trim(),
        estimatedUnitPrice: l.estimatedUnitPrice ? Number(l.estimatedUnitPrice) : undefined,
        notes: l.notes.trim() || undefined,
      }))
      .filter((l) => l.productId && Number.isFinite(l.quantity) && l.quantity > 0);

    if (parsedLines.length === 0) {
      toast.error("Add at least one line item with a canonical Product ID and quantity > 0.");
      return;
    }

    setSubmittingMode(submitImmediately ? "SUBMIT" : "DRAFT");
    try {
      const created = await createRequisition({
        department: department.trim(),
        costCenter: costCenter.trim() || undefined,
        requiredByDate,
        reason: reason.trim(),
        submitImmediately,
        lines: parsedLines,
        attachments,
      });
      toast.success(
        submitImmediately
          ? `Requisition ${created.requisitionNumber} submitted for approval.`
          : `Draft requisition ${created.requisitionNumber} saved.`
      );
      setCreateOpen(false);
      resetForm();
      await load();
      if (created?.id) {
        router.push(`/procurement/requisitions/${created.id}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save purchase requisition.");
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Purchase Requisitions
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Internal requests to purchase goods or services. Save drafts, submit for approval, and track status.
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
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus size={14} />
            Create Requisition
          </button>
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/procurement/requisitions" onRetry={load} />
      )}

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st || "ALL"}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                statusFilter === st
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
              }`}
            >
              {st ? st.replace(/_/g, " ") : "All"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            My Requests
          </label>
          <div className="relative min-w-[240px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PR #, requester, dept, item…"
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Requisitions Table */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">PR Number</th>
                <th className="px-4 py-3">Requester &amp; Dept</th>
                <th className="px-4 py-3">Items &amp; Quantity</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Required By</th>
                <th className="px-4 py-3">Status &amp; Next Step</th>
                <th className="px-4 py-3 text-right">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                    Loading purchase requisitions…
                  </td>
                </tr>
              ) : requisitions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <FilePlus2 size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm font-semibold text-gray-700">No purchase requisitions</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Create a new purchase requisition to request goods or services.
                    </p>
                  </td>
                </tr>
              ) : (
                requisitions.map((pr) => {
                  const firstLine = pr.lines?.[0];
                  const moreCount = Math.max(0, (pr.lines?.length || 0) - 1);
                  return (
                    <tr
                      key={pr.id}
                      onClick={() => router.push(`/procurement/requisitions/${pr.id}`)}
                      className="hover:bg-gray-50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-bold text-blue-600 whitespace-nowrap">
                        {pr.requisitionNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">
                          {pr.requesterName || pr.requesterId || "—"}
                        </div>
                        <div className="text-[11px] text-gray-500">
                          {pr.department}
                          {pr.costCenter ? ` · ${pr.costCenter}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {firstLine ? (
                          <div>
                            <span className="font-semibold text-gray-900">
                              {firstLine.productName || firstLine.productCode || firstLine.productId}
                            </span>{" "}
                            <span className="text-gray-500">
                              ({firstLine.quantity} {firstLine.unit})
                            </span>
                            {moreCount > 0 && (
                              <span className="ml-1.5 text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full">
                                +{moreCount} more
                              </span>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="truncate text-gray-700" title={pr.reason}>
                          {pr.reason}
                        </p>
                        {pr.latestComment && (
                          <p className="text-[11px] text-orange-600 truncate mt-0.5">
                            Note: {pr.latestComment}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                        {formatShortDate(pr.requiredByDate)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <ErpStatusBadge status={pr.status} />
                          {pr.nextStep && (
                            <span className="text-[10px] text-gray-500 font-medium">{pr.nextStep}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/procurement/requisitions/${pr.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                        >
                          Details
                          <ChevronRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Requisition Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => !submittingMode && setCreateOpen(false)}
        title="Create Purchase Requisition"
        description="Request goods or services using canonical Product/SKU IDs. Save as Draft or Submit for Approval."
        className="bg-white max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={Boolean(submittingMode)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleCreate(false)}
              disabled={Boolean(submittingMode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 rounded-xl disabled:opacity-50"
            >
              <Save size={13} />
              {submittingMode === "DRAFT" ? "Saving Draft…" : "Save Draft"}
            </button>
            <button
              type="button"
              onClick={() => handleCreate(true)}
              disabled={Boolean(submittingMode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              <Send size={13} />
              {submittingMode === "SUBMIT" ? "Submitting…" : "Submit for Approval"}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Department *</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Operations / IT"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Cost Centre</label>
              <input
                type="text"
                value={costCenter}
                onChange={(e) => setCostCenter(e.target.value)}
                placeholder="e.g. CC-OPS-01"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Required-By Date *</label>
              <input
                type="date"
                value={requiredByDate}
                onChange={(e) => setRequiredByDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Reason / Justification *</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why these items are needed…"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-800">Requested Items *</span>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    { productId: "", quantity: "1", unit: "PCS", estimatedUnitPrice: "", notes: "" },
                  ])
                }
                className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
              >
                <Plus size={13} /> Add Line
              </button>
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-gray-50 border border-gray-200"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                      Product / SKU *
                    </label>
                    {products.length > 0 ? (
                      <select
                        value={line.productId}
                        onChange={(e) => handleLineProductChange(idx, e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
                      >
                        <option value="">Select canonical SKU…</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name} ({p.unitOfMeasure})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={line.productId}
                        onChange={(e) => handleLineProductChange(idx, e.target.value)}
                        placeholder="Canonical Product ID"
                        className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
                      />
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                      Qty *
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l))
                        )
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                      Unit *
                    </label>
                    <select
                      value={line.unit}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, unit: e.target.value } : l))
                        )
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
                    >
                      {Array.from(new Set([...COMMON_UNITS, line.unit].filter(Boolean))).map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                      Est. Price
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={line.estimatedUnitPrice}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, estimatedUnitPrice: e.target.value } : l
                          )
                        )
                      }
                      placeholder="Optional"
                      className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-1 flex items-end justify-end">
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-gray-400 hover:text-red-600"
                        title="Remove line"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <AttachmentUploader
            attachments={attachments}
            onChange={setAttachments}
            disabled={Boolean(submittingMode)}
            label="Supporting Attachments (specs, quote reference, justification)"
          />
        </div>
      </Modal>
    </div>
  );
}

export default function RequisitionsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-gray-500">Loading purchase requisitions…</div>
      }
    >
      <RequisitionsContent />
    </Suspense>
  );
}
