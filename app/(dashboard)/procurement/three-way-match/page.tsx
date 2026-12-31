"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  PauseCircle,
  Plus,
  RefreshCw,
  Scale,
  XCircle,
} from "lucide-react";
import {
  createVendorBill,
  fetchGrns,
  fetchPurchaseOrderById,
  fetchPurchaseOrders,
  fetchVendorBills,
  fetchVendorSuggestions,
  recordVendorBillPayment,
  transitionVendorBill,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { explainMismatch, netUnitPrice, newIdempotencyKey } from "@/lib/utils/stockAdapters";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import { Modal } from "@/components/ui/Modal";
import { LineTaxSelect, PlaceOfSupplySelect, lineTax, useGstOptions } from "@/components/finance/GstFields";
import { taxRows } from "@/lib/api/finance/invoiceUtils";
import type {
  GoodsReceivedNote,
  PurchaseOrder,
  Vendor,
  VendorBill,
} from "@/types/procurement";

interface BillLineDraft {
  poItemId?: string;
  productLabel: string;
  billedQuantity: string;
  billedUnitPrice: string;
  billedTaxRate: string;
  tax: string;
}

function ThreeWayMatchContent() {
  const searchParams = useSearchParams();
  const paramPoId = searchParams.get("poId") || "";

  const [bills, setBills] = useState<VendorBill[]>([]);
  const [selectedBill, setSelectedBill] = useState<VendorBill | null>(null);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [grns, setGrns] = useState<GoodsReceivedNote[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Record Vendor Bill modal
  const [billModalOpen, setBillModalOpen] = useState(Boolean(paramPoId));
  const [billNumber, setBillNumber] = useState("");
  const [poId, setPoId] = useState(paramPoId);
  const [grnId, setGrnId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [billDate, setBillDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const [currency, setCurrency] = useState("INR");
  const [notes, setNotes] = useState("");
  const [billLines, setBillLines] = useState<BillLineDraft[]>([]);
  const [billKey, setBillKey] = useState(newIdempotencyKey);
  const [savingBill, setSavingBill] = useState(false);
  const gst = useGstOptions();
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [tdsSection, setTdsSection] = useState("");

  // Hold, reject and override both need a written reason
  const [reasonFor, setReasonFor] = useState<"HOLD" | "OVERRIDE" | "REJECT" | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [acting, setActing] = useState(false);

  // Record payment modal (POST /api/procurement/vendor-bills/payments)
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"BANK_TRANSFER" | "UPI" | "CHEQUE" | "CASH">("BANK_TRANSFER");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payKey, setPayKey] = useState(newIdempotencyKey);

  const { hasPermission, isAdmin } = useRBAC();
  const canCreate = isAdmin || hasPermission("ap:bills:create");
  const canApprove = isAdmin || hasPermission("ap:bills:approve");
  const canHold = isAdmin || hasPermission("ap:bills:hold");
  const canPay = isAdmin || hasPermission("ap:bills:pay");
  const canOverride = canApprove && (isAdmin || hasPermission(PERMISSIONS.AP_BILLS_OVERRIDE));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [billList, poList, grnList, vendorList] = await Promise.all([
        fetchVendorBills(paramPoId || undefined),
        fetchPurchaseOrders().catch(() => [] as PurchaseOrder[]),
        fetchGrns(paramPoId || undefined).catch(() => [] as GoodsReceivedNote[]),
        fetchVendorSuggestions().catch(() => [] as Vendor[]),
      ]);
      setBills(billList);
      setSelectedBill((prev) =>
        prev ? billList.find((b) => b.id === prev.id) || billList[0] || null : billList[0] || null
      );
      setOrders(poList);
      setGrns(grnList);
      setVendors(vendorList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [paramPoId]);

  useEffect(() => {
    load();
  }, [load]);

  const populateFromPo = useCallback(async (selectedPoId: string) => {
    setPoId(selectedPoId);
    if (!selectedPoId) return;
    try {
      const po = await fetchPurchaseOrderById(selectedPoId);
      setVendorId(po.vendorId);
      setCurrency(po.currency || "INR");
      setGrnId("");
      setBillLines(
        (po.lines || []).map((l) => {
          const qty = Math.max(0, (l.acceptedQuantity ?? l.quantity) - (l.returnedQuantity ?? 0));
          return {
            poItemId: l.id,
            productLabel: l.productName || l.productCode || l.productId,
            billedQuantity: String(qty),
            billedUnitPrice: String(netUnitPrice(l.unitPrice, l.discountPercent)),
            billedTaxRate: String(l.taxRate ?? 0),
            tax: "",
          };
        })
      );
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (paramPoId) populateFromPo(paramPoId);
  }, [paramPoId, populateFromPo]);

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billNumber.trim() || !poId || !vendorId) {
      toast.error("Bill Number, Purchase Order, and Canonical Vendor are required.");
      return;
    }
    const lines = billLines.filter((l) => Number(l.billedQuantity) > 0);
    if (lines.length === 0) {
      toast.error("Enter a billed quantity for at least one line.");
      return;
    }
    setSavingBill(true);
    try {
      const created = await createVendorBill({
        billNumber: billNumber.trim(),
        poId,
        grnId: grnId || undefined,
        vendorId,
        billDate,
        dueDate,
        currency,
        notes: notes.trim() || undefined,
        idempotencyKey: billKey,
        placeOfSupply: placeOfSupply || undefined,
        tdsSection: tdsSection.trim() || undefined,
        lines: lines.map((l) => {
          const { rate, ...tax } = lineTax(l.tax, gst);
          return {
            poItemId: l.poItemId,
            description: l.productLabel,
            quantity: Number(l.billedQuantity),
            unitPrice: Number(l.billedUnitPrice),
            taxRate: rate ?? (Number(l.billedTaxRate) || 0),
            ...tax,
          };
        }),
      });
      toast.success(
        created.payableStatus === "MISMATCH_HOLD"
          ? `Vendor Bill ${created.billNumber} recorded and put on hold: it does not match.`
          : `Vendor Bill ${created.billNumber} recorded (${created.matchStatus}).`
      );
      setBillModalOpen(false);
      setBillKey(newIdempotencyKey());
      setBillNumber("");
      setNotes("");
      setPlaceOfSupply("");
      setTdsSection("");
      await load();
      setSelectedBill(created);
    } catch (err: any) {
      toast.error(err?.message || "Failed to record vendor bill.");
    } finally {
      setSavingBill(false);
    }
  };

  const handleBillAction = async (
    bill: VendorBill,
    action: "RECHECK_MATCH" | "APPROVE_PAYABLE" | "HOLD" | "REJECT" | "PAY",
    extra: { comment?: string; overrideMismatch?: boolean } = {}
  ) => {
    setActing(true);
    try {
      await transitionVendorBill(bill.id, { action, ...extra });
      toast.success(`Bill ${bill.billNumber}: ${action.replace(/_/g, " ")} completed.`);
      setReasonFor(null);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Action rejected by backend.");
    } finally {
      setActing(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBill) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a positive payment amount.");
      return;
    }
    setActing(true);
    try {
      await recordVendorBillPayment({
        vendorId: selectedBill.vendorId,
        paymentDate: payDate,
        amount: amt,
        paymentMethod: payMethod,
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
        idempotencyKey: payKey,
        allocations: [{ billId: selectedBill.id, amount: amt }],
      });
      toast.success(`Payment recorded for ${selectedBill.billNumber}.`);
      setPayOpen(false);
      setPayKey(newIdempotencyKey());
      setPayRef("");
      setPayNotes("");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to record payment.");
    } finally {
      setActing(false);
    }
  };

  // Bills carry ids only, so document numbers come from the lists already loaded
  const poNumberOf = (b: VendorBill) => b.poNumber || orders.find((o) => o.id === b.poId)?.poNumber || b.poId || "None";
  const grnNumberOf = (b: VendorBill) =>
    b.grnNumber || grns.find((g) => g.id === b.grnId)?.grnNumber || b.grnId || "All receipts on the PO";
  const mismatched = Boolean(selectedBill?.matchStatus?.endsWith("_MISMATCH"));
  const undecided = ["ELIGIBLE", "PENDING_MATCH", "HOLD", "MISMATCH_HOLD"].includes(selectedBill?.payableStatus ?? "");

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Three-Way Matching &amp; Vendor Bills
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Compare Purchase Order, GRN accepted quantities, and Om Vendor Bills. Backend match status governs payable eligibility.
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
          {canCreate && (
            <button
              type="button"
              onClick={() => setBillModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
            >
              <Plus size={14} />
              Record Vendor Bill
            </button>
          )}
        </div>
      </div>

      <ProcurementSubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/procurement/vendor-bills" onRetry={load} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 text-xs font-bold text-gray-700">
            Vendor Bills ({bills.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-400">Loading bills…</div>
          ) : bills.length === 0 ? (
            <div className="p-10 text-center">
              <Scale size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm font-semibold text-gray-700">No vendor bills recorded</p>
              <p className="text-xs text-gray-400 mt-1">
                Record a vendor bill against a PO &amp; GRN to run three-way matching.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-[640px] overflow-y-auto">
              {bills.map((b) => {
                const active = selectedBill?.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBill(b)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? "bg-blue-50/70 border-l-4 border-l-blue-600" : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-900">{b.billNumber}</span>
                      <ErpStatusBadge status={b.matchStatus} />
                    </div>
                    <p className="text-xs font-semibold text-gray-700 mt-1">
                      {b.vendorName || b.vendorId}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1">
                      <span>PO: {poNumberOf(b)}</span>
                      <span className="font-bold text-gray-900">
                        {formatCurrencyAmount(b.totalAmount, b.currency)}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ErpStatusBadge status={b.payableStatus} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Three-Way Comparison View */}
        <div className="lg:col-span-8 bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
          {!selectedBill ? (
            <div className="py-20 text-center text-xs text-gray-400">
              Select a vendor bill to inspect its three-way match against PO and GRN.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-gray-900">{selectedBill.billNumber}</h2>
                    <ErpStatusBadge status={selectedBill.matchStatus} />
                    <ErpStatusBadge status={selectedBill.payableStatus} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Vendor: <strong>{selectedBill.vendorName || selectedBill.vendorId}</strong> · PO:{" "}
                    <strong>{poNumberOf(selectedBill)}</strong> · GRN:{" "}
                    <strong>{grnNumberOf(selectedBill)}</strong> · Due{" "}
                    {formatShortDate(selectedBill.dueDate)}
                  </p>
                  {selectedBill.balanceDue !== undefined && (
                    <p className="text-xs text-gray-500 mt-1">
                      Paid: <strong>{formatCurrencyAmount(selectedBill.paidAmount ?? 0, selectedBill.currency)}</strong> · Still due:{" "}
                      <strong>{formatCurrencyAmount(selectedBill.balanceDue, selectedBill.currency)}</strong> ·{" "}
                      <Link href="/finance/ap" className="text-blue-600 hover:underline">Vendor ledger</Link>
                    </p>
                  )}
                </div>

                {undecided && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleBillAction(selectedBill, "RECHECK_MATCH")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <RefreshCw size={12} /> Re-check Match
                  </button>
                  {canHold && selectedBill.payableStatus !== "HOLD" && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => {
                      setReasonText("");
                      setReasonFor("HOLD");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <PauseCircle size={12} /> Hold Payable
                  </button>
                  )}
                  {canHold && (
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => {
                        setReasonText("");
                        setReasonFor("REJECT");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <XCircle size={12} /> Reject
                    </button>
                  )}
                  {mismatched
                    ? canOverride && (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => {
                            setReasonText("");
                            setReasonFor("OVERRIDE");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
                        >
                          <CheckCircle2 size={12} /> Approve with Override
                        </button>
                      )
                    : canApprove && (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleBillAction(selectedBill, "APPROVE_PAYABLE")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                          <CheckCircle2 size={12} /> Approve Payable
                        </button>
                      )}
                </div>
                )}
                {canPay && ["APPROVED", "APPROVED_OVERRIDE", "PARTIALLY_PAID"].includes(selectedBill.payableStatus) && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => {
                      setPayAmount(String(selectedBill.balanceDue ?? selectedBill.totalAmount ?? ""));
                      setPayOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                  >
                    <Banknote size={12} /> Record Payment
                  </button>
                )}
              </div>

              {/* Mismatch Reasons Banner */}
              {selectedBill.payableStatus === "HOLD" && selectedBill.holdReason && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>On hold:</strong> {selectedBill.holdReason}
                </div>
              )}
              {selectedBill.payableStatus === "APPROVED_OVERRIDE" && (
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900">
                  <strong>Approved despite the mismatch</strong> on {formatShortDate(selectedBill.matchOverriddenAt)}:{" "}
                  {selectedBill.matchOverrideReason}
                </div>
              )}
              {selectedBill.matchStatus === "PENDING_GRN" && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>Waiting for goods.</strong> Record a GRN for this order, then re-check the match.
                </div>
              )}
              {selectedBill.mismatchReasons && selectedBill.mismatchReasons.length > 0 && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-1 text-xs">
                  <div className="flex items-center gap-2 font-bold text-red-800">
                    <AlertTriangle size={15} />
                    This bill does not match
                  </div>
                  <ul className="list-disc pl-5 text-red-700 space-y-0.5">
                    {selectedBill.mismatchReasons.map((reason) => (
                      <li key={reason}>
                        <strong>{explainMismatch(reason).problem}</strong> {explainMismatch(reason).nextAction}
                      </li>
                    ))}
                  </ul>
                  {undecided && !canOverride && (
                    <p className="text-red-700">
                      Approving it as it is needs the “{PERMISSIONS.AP_BILLS_OVERRIDE}” permission.
                    </p>
                  )}
                </div>
              )}

              {/* GST split and TDS as saved on the bill */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs p-4 rounded-xl bg-gray-50 border border-gray-200">
                {[
                  { label: "Taxable value", amount: selectedBill.subtotal },
                  ...taxRows({
                    cgst: Number(selectedBill.taxBreakdown?.cgst ?? 0),
                    sgst: Number(selectedBill.taxBreakdown?.sgst ?? 0),
                    igst: Number(selectedBill.taxBreakdown?.igst ?? 0),
                    tax: Number(selectedBill.taxAmount ?? 0),
                  }),
                  { label: "Bill total", amount: selectedBill.totalAmount },
                  ...(selectedBill.tdsAmount
                    ? [
                        { label: "TDS withheld", amount: -selectedBill.tdsAmount },
                        { label: "Payable to vendor", amount: Number(selectedBill.totalAmount) - selectedBill.tdsAmount },
                      ]
                    : []),
                ].map((row) => (
                  <div key={row.label}>
                    <p className="text-[10px] font-bold text-gray-400 uppercase">{row.label}</p>
                    <p className="font-bold text-gray-900 mt-0.5">{formatCurrencyAmount(row.amount, selectedBill.currency)}</p>
                  </div>
                ))}
                {!Number(selectedBill.taxBreakdown?.cgst) && !Number(selectedBill.taxBreakdown?.igst) && Number(selectedBill.taxAmount) > 0 && (
                  <p className="col-span-full text-amber-700">
                    The GST is not split because a state is not known. Record the vendor&apos;s GSTIN or state, and your own GSTIN.
                  </p>
                )}
              </div>

              {/* Line-by-line PO vs GRN vs Bill comparison */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                        <th className="px-3 py-2.5">Product</th>
                        <th className="px-3 py-2.5">PO Qty</th>
                        <th className="px-3 py-2.5">Received</th>
                        <th className="px-3 py-2.5">Accepted</th>
                        <th className="px-3 py-2.5">Rejected / Returned</th>
                        <th className="px-3 py-2.5" title="Accepted, not returned and not billed before">To Bill</th>
                        <th className="px-3 py-2.5">Billed Qty</th>
                        <th className="px-3 py-2.5">PO Price</th>
                        <th className="px-3 py-2.5">Billed Price</th>
                        <th className="px-3 py-2.5">PO / Billed Tax</th>
                        <th className="px-3 py-2.5">Line Match</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedBill.matchLines?.map((ml, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5 font-semibold text-gray-900">
                            {ml.productName || ml.productCode || ml.productId}
                          </td>
                          <td className="px-3 py-2.5">{ml.poQuantity}</td>
                          <td className="px-3 py-2.5">{ml.receivedQuantity}</td>
                          <td className="px-3 py-2.5 font-bold text-emerald-700">
                            {ml.grnAcceptedQuantity}
                          </td>
                          <td className="px-3 py-2.5">
                            {ml.rejectedQuantity} / {ml.returnedQuantity}
                          </td>
                          <td className="px-3 py-2.5 font-bold">
                            {ml.billableQuantity}
                            {ml.previouslyBilledQuantity > 0 && (
                              <div className="text-[10px] font-normal text-gray-500">
                                {ml.previouslyBilledQuantity} billed before
                              </div>
                            )}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-bold ${
                              ml.mismatchReasons.includes("QUANTITY_MISMATCH")
                                ? "text-red-600"
                                : "text-gray-900"
                            }`}
                          >
                            {ml.billedQuantity}
                          </td>
                          <td className="px-3 py-2.5">
                            {formatCurrencyAmount(ml.poUnitPrice, selectedBill.currency)}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-bold ${
                              ml.mismatchReasons.includes("PRICE_MISMATCH") ? "text-red-600" : "text-gray-900"
                            }`}
                          >
                            {formatCurrencyAmount(ml.billedUnitPrice, selectedBill.currency)}
                          </td>
                          <td className="px-3 py-2.5 text-gray-600">
                            {ml.poTaxRate}% / {ml.billedTaxRate}%
                          </td>
                          <td className="px-3 py-2.5">
                            <ErpStatusBadge status={ml.lineMatchStatus} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Record Vendor Bill Modal */}
      <Modal
        isOpen={billModalOpen}
        onClose={() => !savingBill && setBillModalOpen(false)}
        title="Record Vendor Bill (Three-Way Match)"
        description="Links supplier invoice to PO and GRN; server computes match status and payable eligibility"
        className="bg-white max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBillModalOpen(false)}
              disabled={savingBill}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vendor-bill-form"
              disabled={savingBill}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {savingBill ? "Checking Match…" : "Save & Run 3-Way Match"}
            </button>
          </>
        }
      >
        <form id="vendor-bill-form" onSubmit={handleCreateBill} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bill Number *</label>
              <input
                type="text"
                required
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="e.g. INV-SUP-2026-01"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Purchase Order *</label>
              <select
                required
                value={poId}
                onChange={(e) => populateFromPo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Select PO…</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.poNumber} · {o.vendorName || o.vendorId}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Linked GRN</label>
              <select
                value={grnId}
                onChange={(e) => setGrnId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="">Auto / All PO GRNs</option>
                {grns
                  .filter((g) => !poId || g.poId === poId)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.grnNumber} ({formatShortDate(g.receivedDate)})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Canonical Vendor *</label>
              {vendors.length > 0 ? (
                <select
                  required
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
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
              <label className="block font-semibold text-gray-700 mb-1">Bill Date *</label>
              <input
                type="date"
                required
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Place of Supply</label>
              <PlaceOfSupplySelect
                value={placeOfSupply}
                onChange={setPlaceOfSupply}
                options={gst}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                emptyLabel="Our own state"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-gray-700 mb-1">TDS Section</label>
              <input
                type="text"
                value={tdsSection}
                onChange={(e) => setTdsSection(e.target.value)}
                placeholder="Empty = the section on the vendor record"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
              <p className="text-[10px] text-gray-500 mt-1">TDS is calculated from the approved rule when the bill is approved.</p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-gray-800">Billed Line Quantities, Prices &amp; Tax</p>
            <div className="grid grid-cols-12 gap-2 px-2.5 text-[10px] font-bold text-gray-500 uppercase">
              <span className="col-span-3">Item</span>
              <span className="col-span-2">Quantity</span>
              <span className="col-span-3">Unit price, after discount</span>
              <span className="col-span-4">GST rule or typed %</span>
            </div>
            {billLines.map((l, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 items-center"
              >
                <div className="col-span-3 font-semibold text-gray-900 truncate">
                  {l.productLabel}
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.billedQuantity}
                    onChange={(e) =>
                      setBillLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, billedQuantity: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Qty"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={l.billedUnitPrice}
                    onChange={(e) =>
                      setBillLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, billedUnitPrice: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Unit Price"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-4 flex gap-1">
                  <LineTaxSelect
                    value={l.tax}
                    onChange={(tax) => setBillLines((prev) => prev.map((x, i) => (i === idx ? { ...x, tax } : x)))}
                    options={gst}
                    className="min-w-0 flex-1 px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                    emptyLabel="Typed %"
                  />
                  {!l.tax && (
                    <input
                      type="number"
                      min="0"
                      step="any"
                      aria-label="Tax percent"
                      value={l.billedTaxRate}
                      onChange={(e) =>
                        setBillLines((prev) => prev.map((x, i) => (i === idx ? { ...x, billedTaxRate: e.target.value } : x)))
                      }
                      className="w-16 px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(reasonFor)}
        onClose={() => !acting && setReasonFor(null)}
        title={
          reasonFor === "OVERRIDE"
            ? "Approve despite the mismatch"
            : reasonFor === "REJECT"
            ? "Reject vendor bill"
            : "Hold this bill"
        }
        description={
          reasonFor === "OVERRIDE"
            ? "The full billed amount becomes payable. Your name and reason are kept on the bill."
            : reasonFor === "REJECT"
            ? "Rejected bills will not be paid. Your reason is recorded in the audit trail."
            : "The bill cannot be paid while it is on hold."
        }
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setReasonFor(null)}
              disabled={acting}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={acting || !reasonText.trim()}
              onClick={() =>
                selectedBill &&
                (reasonFor === "OVERRIDE"
                  ? handleBillAction(selectedBill, "APPROVE_PAYABLE", {
                      overrideMismatch: true,
                      comment: reasonText.trim(),
                    })
                  : reasonFor === "REJECT"
                  ? handleBillAction(selectedBill, "REJECT", { comment: reasonText.trim() })
                  : handleBillAction(selectedBill, "HOLD", { comment: reasonText.trim() }))
              }
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {reasonFor === "OVERRIDE" ? "Approve" : reasonFor === "REJECT" ? "Reject" : "Hold"}
            </button>
          </>
        }
      >
        <label className="block text-xs">
          <span className="block font-semibold text-gray-700 mb-1">Reason *</span>
          <textarea
            rows={3}
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-gray-200"
          />
        </label>
      </Modal>

      <Modal
        isOpen={payOpen}
        onClose={() => !acting && setPayOpen(false)}
        title={`Record Vendor Payment — ${selectedBill?.billNumber || ""}`}
        description="Allocates payment to this vendor bill (/api/procurement/vendor-bills/payments)"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPayOpen(false)}
              disabled={acting}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vendor-payment-form"
              disabled={acting}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {acting ? "Recording…" : "Record Payment"}
            </button>
          </>
        }
      >
        <form id="vendor-payment-form" onSubmit={handleRecordPayment} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Amount *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Payment Date *</label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CASH">Cash</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Reference / UTR *</label>
              <input
                type="text"
                required
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="UTR / Cheque #"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function ThreeWayMatchPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading 3-Way Match…</div>}
    >
      <ThreeWayMatchContent />
    </Suspense>
  );
}
