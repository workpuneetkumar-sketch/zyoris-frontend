"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { ChevronRight, FileSpreadsheet, Plus, RefreshCw, Search } from "lucide-react";
import {
  createRfq,
  fetchRequisitions,
  fetchRfqs,
  fetchVendorSuggestions,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatShortDate } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { PurchaseRequisition, Rfq, Vendor } from "@/types/procurement";

function RfqsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedReqId = searchParams.get("requisitionId") || "";

  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [approvedReqs, setApprovedReqs] = useState<PurchaseRequisition[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Create RFQ Modal
  const [createOpen, setCreateOpen] = useState(Boolean(preselectedReqId));
  const [requisitionId, setRequisitionId] = useState(preselectedReqId);
  const [title, setTitle] = useState("");
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [responseDeadline, setResponseDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split("T")[0];
  });
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rfqList, reqList, vendorList] = await Promise.all([
        fetchRfqs({ search: search || undefined }),
        fetchRequisitions({ status: "APPROVED" }).catch(() => [] as PurchaseRequisition[]),
        fetchVendorSuggestions().catch(() => [] as Vendor[]),
      ]);
      setRfqs(rfqList);
      setApprovedReqs(reqList);
      setVendors(vendorList.filter((v) => v.status === "ACTIVE"));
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

  const selectedReq = approvedReqs.find((r) => r.id === requisitionId);

  const toggleVendor = (vendorId: string) => {
    setSelectedVendorIds((prev) =>
      prev.includes(vendorId) ? prev.filter((id) => id !== vendorId) : [...prev, vendorId]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requisitionId) {
      toast.error("Select an approved Purchase Requisition.");
      return;
    }
    if (selectedVendorIds.length === 0) {
      toast.error("Select at least one eligible vendor to invite.");
      return;
    }
    if (!responseDeadline) {
      toast.error("Response deadline is required.");
      return;
    }

    setCreating(true);
    try {
      const created = await createRfq({
        requisitionId,
        title: title.trim() || undefined,
        vendorIds: selectedVendorIds,
        responseDeadline,
        notes: notes.trim() || undefined,
      });
      toast.success(`RFQ ${created.rfqNumber} created and vendor invitations recorded.`);
      setCreateOpen(false);
      router.push(`/procurement/rfqs/${created.id}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create RFQ.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            RFQs &amp; Vendor Quotations
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Issue Requests for Quotation from approved requisitions, track vendor responses, and compare offers.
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
            Create RFQ from Approved PR
          </button>
        </div>
      </div>

      <ProcurementSubNav />

      {error && <ErpErrorBanner error={error} endpoint="/api/procurement/rfqs" onRetry={load} />}

      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search RFQ #, PR #, title, vendor…"
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
          />
        </div>
        <span className="text-xs text-gray-500 font-medium">{rfqs.length} RFQs</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">RFQ Number</th>
                <th className="px-4 py-3">Linked Requisition</th>
                <th className="px-4 py-3">Invited Vendors</th>
                <th className="px-4 py-3">Quotes Received</th>
                <th className="px-4 py-3">Response Deadline</th>
                <th className="px-4 py-3">Selected Vendor</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Compare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-gray-400">
                    Loading RFQs…
                  </td>
                </tr>
              ) : rfqs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <FileSpreadsheet size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm font-semibold text-gray-700">No RFQs created yet</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Create an RFQ from an approved purchase requisition to invite vendors.
                    </p>
                  </td>
                </tr>
              ) : (
                rfqs.map((rfq) => (
                  <tr
                    key={rfq.id}
                    onClick={() => router.push(`/procurement/rfqs/${rfq.id}`)}
                    className="hover:bg-gray-50 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-bold text-blue-600">{rfq.rfqNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">
                        {rfq.requisitionNumber || rfq.requisitionId}
                      </div>
                      {rfq.title && <div className="text-[11px] text-gray-500">{rfq.title}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{rfq.invitations?.length || 0}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {rfq.quotations?.length || 0}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {formatShortDate(rfq.responseDeadline)}
                    </td>
                    <td className="px-4 py-3 text-gray-800 font-semibold">
                      {rfq.selectedVendorName || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={rfq.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/procurement/rfqs/${rfq.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                      >
                        Open <ChevronRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create RFQ Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Create RFQ from Approved Requisition"
        description="Invite eligible canonical vendors and set a quotation response deadline"
        className="bg-white max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-rfq-form"
              disabled={creating}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {creating ? "Creating RFQ…" : "Create & Send Invitations"}
            </button>
          </>
        }
      >
        <form id="create-rfq-form" onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Approved Requisition *
              </label>
              <select
                required
                value={requisitionId}
                onChange={(e) => setRequisitionId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-blue-500"
              >
                <option value="">Select approved PR…</option>
                {approvedReqs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.requisitionNumber} · {r.department} ({r.lines?.length || 0} items)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Response Deadline *</label>
              <input
                type="date"
                required
                value={responseDeadline}
                onChange={(e) => setResponseDeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {selectedReq && (
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
              <p className="font-bold text-gray-700">Requirement Lines from {selectedReq.requisitionNumber}</p>
              {selectedReq.lines?.map((l, i) => (
                <p key={i} className="text-gray-600">
                  • {l.productName || l.productCode || l.productId}: <strong>{l.quantity} {l.unit}</strong>
                </p>
              ))}
            </div>
          )}

          <div>
            <label className="block font-semibold text-gray-700 mb-1">RFQ Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Q4 Packaging & Hardware Sourcing"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-gray-700">
                Select Eligible Vendors * ({selectedVendorIds.length} selected)
              </label>
              <Link href="/procurement/vendors" className="text-blue-600 font-semibold hover:underline">
                Manage Vendors →
              </Link>
            </div>
            {vendors.length === 0 ? (
              <p className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                No active canonical vendors found. Add vendors under Procurement → Vendors first.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 rounded-xl border border-gray-200">
                {vendors.map((v) => {
                  const checked = selectedVendorIds.includes(v.id);
                  return (
                    <label
                      key={v.id}
                      className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer ${
                        checked ? "bg-blue-50 border-blue-300" : "bg-white border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleVendor(v.id)}
                        className="mt-0.5 rounded border-gray-300 text-blue-600"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 truncate">{v.name}</p>
                        <p className="text-[10px] text-gray-500 truncate">
                          {v.vendorCode || v.id} · {v.email || "No email"}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Instructions / Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery expectations, tax terms, or inspection requirements…"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function RfqsPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading RFQs…</div>}
    >
      <RfqsContent />
    </Suspense>
  );
}
