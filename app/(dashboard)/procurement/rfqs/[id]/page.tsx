"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";
import {
  fetchRfqById,
  fetchVendorSuggestions,
  selectWinningVendorQuote,
  submitVendorQuotation,
  updateRfqInvitationStatus,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import {
  ApprovalHistoryTimeline,
  AttachmentDownloadList,
  AttachmentUploader,
  ErpErrorBanner,
  ErpStatusBadge,
} from "@/components/procurement/ProcurementShared";
import {
  formatCurrencyAmount,
  formatShortDate,
  isQuotationExpired,
} from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type {
  AttachmentRef,
  Rfq,
  Vendor,
  VendorInvitationStatus,
  VendorQuotation,
} from "@/types/procurement";

interface QuoteLineInput {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: string;
  taxRate: string;
}

export default function RfqDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";

  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Quotation Entry Modal
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [qVendorId, setQVendorId] = useState("");
  const [qNumber, setQNumber] = useState("");
  const [qCurrency, setQCurrency] = useState("INR");
  const [qDeliveryDays, setQDeliveryDays] = useState("7");
  const [qDeliveryTerms, setQDeliveryTerms] = useState("Ex-Works / Standard");
  const [qWarranty, setQWarranty] = useState("12 months");
  const [qValidUntil, setQValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split("T")[0];
  });
  const [qNotes, setQNotes] = useState("");
  const [qLines, setQLines] = useState<QuoteLineInput[]>([]);
  const [qAttachments, setQAttachments] = useState<AttachmentRef[]>([]);
  const [savingQuote, setSavingQuote] = useState(false);

  // Vendor Selection Modal
  const [selectTarget, setSelectTarget] = useState<VendorQuotation | null>(null);
  const [selectionReason, setSelectionReason] = useState("");
  const [selecting, setSelecting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, vendorList] = await Promise.all([
        fetchRfqById(id),
        fetchVendorSuggestions().catch(() => [] as Vendor[]),
      ]);
      setRfq(detail);
      setVendors(vendorList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const openQuoteModal = () => {
    if (!rfq) return;
    setQVendorId(rfq.invitations?.[0]?.vendorId || vendors[0]?.id || "");
    setQNumber("");
    setQCurrency("INR");
    setQDeliveryDays("7");
    setQDeliveryTerms("Ex-Works / Standard");
    setQWarranty("12 months");
    setQNotes("");
    setQAttachments([]);
    setQLines(
      (rfq.lines || []).map((l) => ({
        productId: l.productId,
        productName: l.productName || l.productCode || l.productId,
        quantity: l.quantity,
        unit: l.unit,
        unitPrice: l.estimatedUnitPrice != null ? String(l.estimatedUnitPrice) : "",
        taxRate: "18",
      }))
    );
    setQuoteModalOpen(true);
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfq || !qVendorId) {
      toast.error("Select a canonical vendor.");
      return;
    }
    if (!qValidUntil) {
      toast.error("Quotation validity date is required.");
      return;
    }
    const parsedLines = qLines.map((l) => ({
      productId: l.productId,
      quantity: Number(l.quantity),
      unit: l.unit,
      unitPrice: Number(l.unitPrice),
      taxRate: l.taxRate ? Number(l.taxRate) : 0,
    }));
    if (parsedLines.some((l) => !Number.isFinite(l.unitPrice) || l.unitPrice <= 0)) {
      toast.error("Enter a valid item-wise unit price > 0 for every line.");
      return;
    }

    setSavingQuote(true);
    try {
      const updated = await submitVendorQuotation(rfq.id, {
        vendorId: qVendorId,
        quoteNumber: qNumber.trim() || undefined,
        currency: qCurrency,
        deliveryDays: qDeliveryDays ? Number(qDeliveryDays) : undefined,
        deliveryTerms: qDeliveryTerms.trim() || undefined,
        warranty: qWarranty.trim() || undefined,
        validUntil: qValidUntil,
        notes: qNotes.trim() || undefined,
        lines: parsedLines,
        attachments: qAttachments,
      });
      setRfq(updated);
      toast.success("Vendor quotation recorded.");
      setQuoteModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit quotation.");
    } finally {
      setSavingQuote(false);
    }
  };

  const handleInvitationChange = async (vendorId: string, status: VendorInvitationStatus) => {
    if (!rfq) return;
    try {
      const updated = await updateRfqInvitationStatus(rfq.id, vendorId, status);
      setRfq(updated);
      toast.success("Invitation status updated.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update invitation status.");
    }
  };

  const handleConfirmSelection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfq || !selectTarget) return;
    if (!selectionReason.trim()) {
      toast.error("Selection reason is required.");
      return;
    }
    setSelecting(true);
    try {
      const updated = await selectWinningVendorQuote(rfq.id, {
        quoteId: selectTarget.id,
        vendorId: selectTarget.vendorId,
        selectionReason: selectionReason.trim(),
      });
      setRfq(updated);
      setSelectTarget(null);
      setSelectionReason("");
      toast.success("Winning vendor and quotation selected.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to select winning vendor.");
    } finally {
      setSelecting(false);
    }
  };

  const quotes = rfq?.quotations || [];

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/procurement/rfqs"
            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                {rfq?.rfqNumber || "RFQ Detail"}
              </h1>
              {rfq && <ErpStatusBadge status={rfq.status} />}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Linked Requisition: {rfq?.requisitionNumber || rfq?.requisitionId || "—"} · Deadline{" "}
              {formatShortDate(rfq?.responseDeadline)}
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
          {rfq && (
            <button
              type="button"
              onClick={openQuoteModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
            >
              <Plus size={14} />
              Enter / Upload Quotation
            </button>
          )}
          {rfq?.selectedQuoteId && (
            <Link
              href={`/procurement/purchase-orders?rfqId=${encodeURIComponent(rfq.id)}&quoteId=${encodeURIComponent(
                rfq.selectedQuoteId
              )}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
            >
              <ShoppingCart size={14} />
              Create PO from Selected Quote
            </Link>
          )}
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint={`/api/procurement/rfqs/${id}`} onRetry={load} />
      )}

      {loading ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-400">
          Loading RFQ &amp; quotations…
        </div>
      ) : rfq ? (
        <div className="space-y-6">
          {/* Selected Winner Banner */}
          {rfq.selectedQuoteId && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Award size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold text-emerald-900">
                    Selected Vendor: {rfq.selectedVendorName || rfq.selectedVendorId} (Quote ID:{" "}
                    <span className="font-mono">{rfq.selectedQuoteId}</span>)
                  </p>
                  {rfq.selectionReason && (
                    <p className="text-emerald-800 mt-0.5">
                      Selection Reason: {rfq.selectionReason}
                    </p>
                  )}
                </div>
              </div>
              {rfq.linkedPoId ? (
                <Link
                  href={`/procurement/purchase-orders/${rfq.linkedPoId}`}
                  className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  View Resulting PO →
                </Link>
              ) : null}
            </div>
          )}

          {/* Invitations */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-gray-900">Invited Vendors &amp; Invitation Status</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {rfq.invitations?.map((inv) => (
                <div
                  key={inv.vendorId}
                  className="p-3.5 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 truncate">
                      {inv.vendorName || inv.vendorId}
                    </p>
                    <p className="text-[10px] font-mono text-gray-500 truncate">
                      {inv.vendorCode || inv.vendorId}
                    </p>
                  </div>
                  <select
                    value={inv.status}
                    onChange={(e) =>
                      handleInvitationChange(inv.vendorId, e.target.value as VendorInvitationStatus)
                    }
                    className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold"
                  >
                    <option value="INVITED">INVITED</option>
                    <option value="VIEWED">VIEWED</option>
                    <option value="QUOTED">QUOTED</option>
                    <option value="DECLINED">DECLINED</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Side-by-Side Quotation Comparison Table */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  Side-by-Side Quotation Comparison
                </h2>
                <p className="text-xs text-gray-500">
                  Compare identical SKU lines, backend-normalized currency/units, validity, and terms before selecting a vendor.
                </p>
              </div>
              <span className="text-xs font-bold text-gray-600">{quotes.length} quotation(s)</span>
            </div>

            {quotes.length === 0 ? (
              <div className="p-10 text-center text-xs text-gray-400">
                No vendor quotations entered yet. Click &ldquo;Enter / Upload Quotation&rdquo; to add quotes.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/70">
                      <th className="px-4 py-3 font-bold text-gray-500 uppercase text-[11px] min-w-[200px]">
                        Comparison Field / SKU
                      </th>
                      {quotes.map((q) => {
                        const expired = isQuotationExpired(q);
                        const isWinner = rfq.selectedQuoteId === q.id;
                        return (
                          <th key={q.id} className="px-4 py-3 min-w-[230px] align-top">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-gray-900">
                                {q.vendorName || q.vendorId}
                              </span>
                              {isWinner && <ErpStatusBadge status="AWARDED" />}
                            </div>
                            <div className="text-[11px] text-gray-500 font-normal mt-0.5">
                              {q.quoteNumber || q.id} · {q.currency}
                            </div>
                            {expired && (
                              <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                                <AlertTriangle size={10} /> EXPIRED ({formatShortDate(q.validUntil)})
                              </span>
                            )}
                            {q.hasUnitMismatch && (
                              <span className="mt-1 ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                <AlertTriangle size={10} /> Unit Mismatch
                              </span>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {/* Per-Line Item Comparison */}
                    {rfq.lines?.map((reqLine, idx) => (
                      <tr key={reqLine.id || idx}>
                        <td className="px-4 py-3 bg-gray-50/40">
                          <div className="font-bold text-gray-900">
                            {reqLine.productName || reqLine.productCode || reqLine.productId}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            Req: {reqLine.quantity} {reqLine.unit}
                          </div>
                        </td>
                        {quotes.map((q) => {
                          const ql = q.lines?.find((l) => l.productId === reqLine.productId);
                          return (
                            <td key={q.id} className="px-4 py-3">
                              {ql ? (
                                <div className="space-y-0.5">
                                  <div className="font-bold text-gray-900">
                                    {formatCurrencyAmount(ql.unitPrice, q.currency)} / {ql.unit}
                                  </div>
                                  <div className="text-[11px] text-gray-500">
                                    Qty {ql.quantity} {ql.unit} · Tax {ql.taxRate ?? 0}%
                                  </div>
                                  {ql.normalizedUnitPrice != null && (
                                    <div className="text-[10px] text-blue-700 font-semibold">
                                      Normalized: {formatCurrencyAmount(ql.normalizedUnitPrice, ql.normalizedCurrency || q.baseCurrency || q.currency)} / {ql.normalizedUnit || reqLine.unit}
                                    </div>
                                  )}
                                  {ql.unitMismatch && (
                                    <p className="text-[10px] text-amber-700 font-bold">
                                      Unit differs from {reqLine.unit} — requires backend conversion rule
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-gray-400">Not quoted</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-700 bg-gray-50/40">
                        Total Amount (incl. Tax)
                      </td>
                      {quotes.map((q) => (
                        <td key={q.id} className="px-4 py-3">
                          <div className="text-sm font-extrabold text-gray-900">
                            {formatCurrencyAmount(q.totalAmount, q.currency)}
                          </div>
                          {q.normalizedTotalAmount != null && (
                            <div className="text-[11px] text-blue-700 font-semibold">
                              Normalized: {formatCurrencyAmount(q.normalizedTotalAmount, q.baseCurrency || "INR")}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-700 bg-gray-50/40">
                        Tax &amp; Currency
                      </td>
                      {quotes.map((q) => (
                        <td key={q.id} className="px-4 py-3 text-gray-700">
                          {q.currency} · Tax {formatCurrencyAmount(q.taxAmount, q.currency)}
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-700 bg-gray-50/40">
                        Delivery Time &amp; Terms
                      </td>
                      {quotes.map((q) => (
                        <td key={q.id} className="px-4 py-3 text-gray-700">
                          <div>{q.deliveryDays != null ? `${q.deliveryDays} days` : "—"}</div>
                          <div className="text-[11px] text-gray-500">{q.deliveryTerms || "—"}</div>
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-700 bg-gray-50/40">
                        Warranty &amp; Validity
                      </td>
                      {quotes.map((q) => (
                        <td key={q.id} className="px-4 py-3 text-gray-700">
                          <div>Warranty: {q.warranty || "—"}</div>
                          <div className={isQuotationExpired(q) ? "text-red-600 font-bold" : "text-gray-500"}>
                            Valid until: {formatShortDate(q.validUntil)}
                          </div>
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-700 bg-gray-50/40">
                        Attachments
                      </td>
                      {quotes.map((q) => (
                        <td key={q.id} className="px-4 py-3">
                          <AttachmentDownloadList attachments={q.attachments} />
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="px-4 py-3 font-semibold text-gray-700 bg-gray-50/40">
                        Selection Action
                      </td>
                      {quotes.map((q) => {
                        const isWinner = rfq.selectedQuoteId === q.id;
                        const expired = isQuotationExpired(q);
                        return (
                          <td key={q.id} className="px-4 py-3">
                            {isWinner ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                <CheckCircle2 size={14} /> Selected Winner
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectTarget(q);
                                  setSelectionReason("");
                                }}
                                disabled={expired}
                                title={expired ? "Cannot select an expired quotation" : "Select this quotation"}
                                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                {expired ? "Expired Quote" : "Select Vendor"}
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {rfq.approvalHistory && rfq.approvalHistory.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-gray-900">Sourcing &amp; Selection Audit History</h2>
              <ApprovalHistoryTimeline history={rfq.approvalHistory} />
            </div>
          )}
        </div>
      ) : null}

      {/* Enter / Upload Quotation Modal */}
      <Modal
        isOpen={quoteModalOpen}
        onClose={() => !savingQuote && setQuoteModalOpen(false)}
        title="Enter / Upload Vendor Quotation"
        description="Store structured line pricing, terms, validity, and original quote attachment"
        className="bg-white max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setQuoteModalOpen(false)}
              disabled={savingQuote}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="submit-quote-form"
              disabled={savingQuote}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {savingQuote ? "Submitting…" : "Save Vendor Quotation"}
            </button>
          </>
        }
      >
        <form id="submit-quote-form" onSubmit={handleSubmitQuote} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Canonical Vendor *</label>
              <select
                required
                value={qVendorId}
                onChange={(e) => setQVendorId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select vendor…</option>
                {(rfq?.invitations?.length
                  ? rfq.invitations.map((i) => ({
                      id: i.vendorId,
                      name: i.vendorName || i.vendorId,
                    }))
                  : vendors
                ).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Quote Reference #</label>
              <input
                type="text"
                value={qNumber}
                onChange={(e) => setQNumber(e.target.value)}
                placeholder="e.g. QT-2026-091"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Currency *</label>
              <select
                value={qCurrency}
                onChange={(e) => setQCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Delivery Days</label>
              <input
                type="number"
                min="0"
                value={qDeliveryDays}
                onChange={(e) => setQDeliveryDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Delivery Terms</label>
              <input
                type="text"
                value={qDeliveryTerms}
                onChange={(e) => setQDeliveryTerms(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Warranty</label>
              <input
                type="text"
                value={qWarranty}
                onChange={(e) => setQWarranty(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Valid Until *</label>
              <input
                type="date"
                required
                value={qValidUntil}
                onChange={(e) => setQValidUntil(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-gray-800">Item-Wise Quote Lines</p>
            {qLines.map((line, idx) => (
              <div
                key={line.productId}
                className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 items-center"
              >
                <div className="col-span-4 font-semibold text-gray-900 truncate">
                  {line.productName}
                </div>
                <div className="col-span-2 text-gray-600">
                  {line.quantity} {line.unit}
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    placeholder="Unit Price *"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setQLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Tax %"
                    value={line.taxRate}
                    onChange={(e) =>
                      setQLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, taxRate: e.target.value } : l))
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
              </div>
            ))}
          </div>

          <AttachmentUploader
            attachments={qAttachments}
            onChange={setQAttachments}
            disabled={savingQuote}
            label="Original Vendor Quotation Attachment (PDF / Excel / Image)"
          />

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={qNotes}
              onChange={(e) => setQNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>

      {/* Select Winning Vendor Modal */}
      <Modal
        isOpen={Boolean(selectTarget)}
        onClose={() => !selecting && setSelectTarget(null)}
        title="Confirm Vendor Selection"
        description={`Award RFQ to ${selectTarget?.vendorName || selectTarget?.vendorId}`}
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSelectTarget(null)}
              disabled={selecting}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="select-vendor-form"
              disabled={selecting}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50"
            >
              {selecting ? "Saving…" : "Confirm Selection"}
            </button>
          </>
        }
      >
        <form id="select-vendor-form" onSubmit={handleConfirmSelection} className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
            <p className="font-bold text-gray-900">{selectTarget?.vendorName || selectTarget?.vendorId}</p>
            <p className="text-gray-600 mt-0.5">
              Total: {formatCurrencyAmount(selectTarget?.totalAmount, selectTarget?.currency)} · Delivery:{" "}
              {selectTarget?.deliveryDays ?? "—"} days
            </p>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Selection Reason * (preserved for PO &amp; Audit)
            </label>
            <textarea
              rows={3}
              required
              value={selectionReason}
              onChange={(e) => setSelectionReason(e.target.value)}
              placeholder="e.g. Lowest normalized landed cost with 7-day SLA and 12-month warranty."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
