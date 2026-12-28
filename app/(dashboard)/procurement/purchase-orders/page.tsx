"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { ChevronRight, Plus, RefreshCw, Save, Search, Send, ShoppingCart, Trash2 } from "lucide-react";
import {
  createPurchaseOrder,
  fetchPurchaseOrders,
  fetchRequisitionById,
  fetchRequisitions,
  fetchRfqById,
  fetchVendorSuggestions,
} from "@/lib/api/procurementApi";
import { fetchInventoryProducts } from "@/lib/api/inventoryApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import {
  computeDraftPoPreviewTotals,
  formatCurrencyAmount,
  formatShortDate,
} from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { PurchaseOrder, PurchaseRequisition, Vendor } from "@/types/procurement";
import type { InventoryProduct } from "@/types/inventory";

interface DraftPoLine {
  productId: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
}

const PO_STATUS_FILTERS = [
  "",
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "ISSUED",
  "PARTIALLY_RECEIVED",
  "COMPLETED",
  "CLOSED",
  "CANCELLED",
];

function PurchaseOrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramReqId = searchParams.get("requisitionId") || "";
  const paramRfqId = searchParams.get("rfqId") || "";
  const paramQuoteId = searchParams.get("quoteId") || "";

  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [approvedReqs, setApprovedReqs] = useState<PurchaseRequisition[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Create PO Draft modal
  const [createOpen, setCreateOpen] = useState(Boolean(paramReqId || paramRfqId));
  const [vendorId, setVendorId] = useState("");
  const [requisitionId, setRequisitionId] = useState(paramReqId);
  const [rfqId, setRfqId] = useState(paramRfqId);
  const [quoteId, setQuoteId] = useState(paramQuoteId);
  const [currency, setCurrency] = useState("INR");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().split("T")[0];
  });
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [deliveryTerms, setDeliveryTerms] = useState("Standard Delivery");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftPoLine[]>([
    { productId: "", quantity: "1", unit: "PCS", unitPrice: "0", discountPercent: "0", taxRate: "18" },
  ]);
  const [savingMode, setSavingMode] = useState<"DRAFT" | "SUBMIT" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [poList, vendorList, prodList, reqList] = await Promise.all([
        fetchPurchaseOrders({ status: statusFilter || undefined, search: search || undefined }),
        fetchVendorSuggestions().catch(() => [] as Vendor[]),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
        fetchRequisitions({ status: "APPROVED" }).catch(() => [] as PurchaseRequisition[]),
      ]);
      setOrders(poList);
      setVendors(vendorList);
      setProducts(prodList);
      setApprovedReqs(reqList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  // Pre-fill from RFQ/Quote or Approved Requisition when navigated via link
  useEffect(() => {
    if (paramRfqId) {
      fetchRfqById(paramRfqId)
        .then((rfq) => {
          setRfqId(rfq.id);
          setRequisitionId(rfq.requisitionId);
          const targetQuoteId = paramQuoteId || rfq.selectedQuoteId || "";
          setQuoteId(targetQuoteId);
          const quote = rfq.quotations?.find((q) => q.id === targetQuoteId);
          if (quote) {
            setVendorId(quote.vendorId);
            setCurrency(quote.currency || "INR");
            setDeliveryTerms(quote.deliveryTerms || "Standard Delivery");
            if (quote.lines?.length) {
              setLines(
                quote.lines.map((l) => ({
                  productId: l.productId,
                  quantity: String(l.quantity),
                  unit: l.unit,
                  unitPrice: String(l.unitPrice),
                  discountPercent: "0",
                  taxRate: String(l.taxRate ?? 18),
                }))
              );
            }
          } else if (rfq.selectedVendorId) {
            setVendorId(rfq.selectedVendorId);
          }
        })
        .catch(() => {});
    } else if (paramReqId) {
      fetchRequisitionById(paramReqId)
        .then((req) => {
          setRequisitionId(req.id);
          if (req.lines?.length) {
            setLines(
              req.lines.map((l) => ({
                productId: l.productId,
                quantity: String(l.quantity),
                unit: l.unit,
                unitPrice: String(l.estimatedUnitPrice ?? 0),
                discountPercent: "0",
                taxRate: "18",
              }))
            );
          }
        })
        .catch(() => {});
    }
  }, [paramRfqId, paramQuoteId, paramReqId]);

  const handleLoadFromRequisition = async (reqId: string) => {
    setRequisitionId(reqId);
    if (!reqId) return;
    try {
      const req = await fetchRequisitionById(reqId);
      if (req.lines?.length) {
        setLines(
          req.lines.map((l) => ({
            productId: l.productId,
            quantity: String(l.quantity),
            unit: l.unit,
            unitPrice: String(l.estimatedUnitPrice ?? 0),
            discountPercent: "0",
            taxRate: "18",
          }))
        );
      }
    } catch {
      // ignore
    }
  };

  const previewTotals = useMemo(
    () =>
      computeDraftPoPreviewTotals(
        lines.map((l) => ({
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          discountPercent: Number(l.discountPercent),
          taxRate: Number(l.taxRate),
        }))
      ),
    [lines]
  );

  const handleCreate = async (submitImmediately: boolean) => {
    if (!vendorId) {
      toast.error("Select a canonical vendor.");
      return;
    }
    if (!deliveryAddress.trim()) {
      toast.error("Delivery address is required.");
      return;
    }
    if (!expectedDeliveryDate) {
      toast.error("Expected delivery date is required.");
      return;
    }

    const parsedLines = lines
      .map((l) => ({
        productId: l.productId.trim(),
        quantity: Number(l.quantity),
        unit: l.unit.trim() || "PCS",
        unitPrice: Number(l.unitPrice),
        discountPercent: Number(l.discountPercent) || 0,
        taxRate: Number(l.taxRate) || 0,
      }))
      .filter((l) => l.productId && Number.isFinite(l.quantity) && l.quantity > 0);

    if (parsedLines.length === 0) {
      toast.error("Add at least one PO line with a canonical Product ID and quantity > 0.");
      return;
    }

    setSavingMode(submitImmediately ? "SUBMIT" : "DRAFT");
    try {
      const created = await createPurchaseOrder({
        vendorId,
        requisitionId: requisitionId || undefined,
        rfqId: rfqId || undefined,
        quoteId: quoteId || undefined,
        currency,
        deliveryAddress: deliveryAddress.trim(),
        expectedDeliveryDate,
        paymentTerms: paymentTerms.trim() || undefined,
        deliveryTerms: deliveryTerms.trim() || undefined,
        notes: notes.trim() || undefined,
        submitImmediately,
        lines: parsedLines,
      });
      toast.success(`Purchase Order ${created.poNumber} created.`);
      setCreateOpen(false);
      router.push(`/procurement/purchase-orders/${created.id}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create Purchase Order.");
    } finally {
      setSavingMode(null);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Purchase Orders</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Create POs from approved requisitions or awarded quotes, manage approvals, issue to suppliers, and track amendments.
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
            Create Purchase Order
          </button>
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/procurement/purchase-orders" onRetry={load} />
      )}

      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {PO_STATUS_FILTERS.map((st) => (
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
        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO #, vendor, PR #…"
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">PO Number</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Source PR / Quote</th>
                <th className="px-4 py-3">Expected Delivery</th>
                <th className="px-4 py-3">Server Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                    Loading purchase orders…
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <ShoppingCart size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm font-semibold text-gray-700">No purchase orders</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Create a PO from an approved requisition or awarded RFQ quotation.
                    </p>
                  </td>
                </tr>
              ) : (
                orders.map((po) => (
                  <tr
                    key={po.id}
                    onClick={() => router.push(`/procurement/purchase-orders/${po.id}`)}
                    className="hover:bg-gray-50 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-bold text-blue-600 whitespace-nowrap">
                      {po.poNumber}{" "}
                      <span className="text-[10px] text-gray-400 font-normal">v{po.version || 1}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{po.vendorName || po.vendorId}</div>
                      <div className="text-[10px] font-mono text-gray-400">{po.vendorId}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      <div>{po.requisitionNumber || po.requisitionId || "Direct"}</div>
                      {po.quoteId && (
                        <div className="text-[10px] font-mono text-gray-400">Quote: {po.quoteId}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {formatShortDate(po.expectedDeliveryDate)}
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-900">
                      {formatCurrencyAmount(po.grandTotal, po.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={po.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/procurement/purchase-orders/${po.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                      >
                        Manage <ChevronRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Purchase Order Draft Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => !savingMode && setCreateOpen(false)}
        title="Create Purchase Order"
        description="Official supplier instruction referencing canonical Vendor & Product IDs"
        className="bg-white max-w-4xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={Boolean(savingMode)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleCreate(false)}
              disabled={Boolean(savingMode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 rounded-xl disabled:opacity-50"
            >
              <Save size={13} />
              {savingMode === "DRAFT" ? "Saving Draft…" : "Save Draft"}
            </button>
            <button
              type="button"
              onClick={() => handleCreate(true)}
              disabled={Boolean(savingMode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              <Send size={13} />
              {savingMode === "SUBMIT" ? "Submitting…" : "Submit for Approval"}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Canonical Vendor *</label>
              {vendors.length > 0 ? (
                <select
                  value={vendorId}
                  onChange={(e) => {
                    const v = vendors.find((x) => x.id === e.target.value);
                    setVendorId(e.target.value);
                    if (v?.currency) setCurrency(v.currency);
                    if (v?.paymentTerms) setPaymentTerms(v.paymentTerms);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                >
                  <option value="">Select vendor…</option>
                  {vendorId && !vendors.some((v) => v.id === vendorId) && (
                    <option value={vendorId}>{vendorId}</option>
                  )}
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.vendorCode || v.id})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  placeholder="Enter Canonical Vendor ID"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200"
                />
              )}
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Approved Requisition</label>
              <select
                value={requisitionId}
                onChange={(e) => handleLoadFromRequisition(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Optional — link PR…</option>
                {approvedReqs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.requisitionNumber} · {r.department}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Expected Delivery *</label>
              <input
                type="date"
                value={expectedDeliveryDate}
                onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-gray-700 mb-1">Delivery Address *</label>
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Warehouse / Receiving Dock address"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Currency &amp; Terms</label>
              <div className="flex gap-2">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-gray-200 bg-white"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="Net 30"
                  className="flex-1 px-2.5 py-2 rounded-xl border border-gray-200"
                />
              </div>
            </div>
          </div>

          {/* Lines */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-800">Order Lines</span>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    { productId: "", quantity: "1", unit: "PCS", unitPrice: "0", discountPercent: "0", taxRate: "18" },
                  ])
                }
                className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
              >
                <Plus size={13} /> Add Line
              </button>
            </div>
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Product *</label>
                  {products.length > 0 ? (
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const prod = products.find((p) => p.id === e.target.value);
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? {
                                  ...l,
                                  productId: e.target.value,
                                  unit: prod?.unitOfMeasure || l.unit,
                                  unitPrice: prod?.standardCost != null ? String(prod.standardCost) : l.unitPrice,
                                }
                              : l
                          )
                        );
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                    >
                      <option value="">Select SKU…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={line.productId}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l))
                        )
                      }
                      placeholder="Product ID"
                      className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                    />
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Qty</label>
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
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Unit Price</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Disc%</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={line.discountPercent}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, discountPercent: e.target.value } : l))
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Tax %</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={line.taxRate}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, taxRate: e.target.value } : l))
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="sm:col-span-1 flex items-end justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-gray-400 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Preview Totals */}
          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-medium text-blue-800">
              Draft estimate (official totals are computed by server on save):
            </span>
            <div className="flex items-center gap-4 font-bold text-gray-900">
              <span>Subtotal: {formatCurrencyAmount(previewTotals.subtotal, currency)}</span>
              <span>Discount: -{formatCurrencyAmount(previewTotals.discountTotal, currency)}</span>
              <span>Tax: {formatCurrencyAmount(previewTotals.taxTotal, currency)}</span>
              <span className="text-blue-700">
                Total: {formatCurrencyAmount(previewTotals.grandTotal, currency)}
              </span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Delivery Terms &amp; Notes</label>
            <input
              type="text"
              value={deliveryTerms}
              onChange={(e) => setDeliveryTerms(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 mb-2"
              placeholder="Delivery terms"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional PO notes…"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function PurchaseOrdersPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading purchase orders…</div>}
    >
      <PurchaseOrdersContent />
    </Suspense>
  );
}
