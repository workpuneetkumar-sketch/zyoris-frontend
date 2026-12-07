"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { useConfirm } from "@/components/common/ConfirmProvider";
import { usePayment } from "@/context/PaymentContext";
import { Invoice, updateInvoice, roundCurrency } from "@/lib/api/finance/invoicesApi";
import { Loader2, Banknote, AlertCircle } from "lucide-react";

export type ManualPaymentMethod = "Cash" | "Cheque" | "Bank Transfer" | "UPI";

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  balanceDue: number;
  onSuccess: (result: { amount: number; isFullPayment: boolean }) => void;
  onError?: (message: string) => void;
}

const METHODS: { value: ManualPaymentMethod; label: string }[] = [
  { value: "Bank Transfer", label: "Bank Transfer" },
  { value: "UPI", label: "UPI" },
  { value: "Cash", label: "Cash" },
  { value: "Cheque", label: "Cheque" },
];

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function RecordPaymentModal({
  isOpen,
  onClose,
  invoice,
  balanceDue,
  onSuccess,
  onError,
}: RecordPaymentModalProps) {
  const requestConfirmation = useConfirm();
  const { addPayment } = usePayment();

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<ManualPaymentMethod>("Bank Transfer");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [referenceId, setReferenceId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && invoice) {
      setAmount(balanceDue > 0 ? String(roundCurrency(balanceDue)) : "");
      setMethod("Bank Transfer");
      setPaymentDate(new Date().toISOString().split("T")[0]);
      setReferenceId("");
      setNotes("");
      setError(null);
    }
  }, [isOpen, invoice, balanceDue]);

  if (!invoice) return null;

  const parsedAmount = parseFloat(amount);
  const isFullPayment = Number.isFinite(parsedAmount) && parsedAmount >= roundCurrency(balanceDue);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid payment amount greater than ₹0.");
      return;
    }
    if (parsedAmount > roundCurrency(balanceDue) + 0.01) {
      setError(`Amount cannot exceed remaining balance due (${formatCurrency(balanceDue)}).`);
      return;
    }
    if (!paymentDate) {
      setError("Please select a payment date.");
      return;
    }

    const ok = await requestConfirmation({
      title: isFullPayment ? "Record Full Payment" : "Record Partial Payment",
      message: `Record ${method} payment of ${formatCurrency(parsedAmount)} for invoice ${invoice.invoiceNumber}?${
        isFullPayment ? " This will mark the invoice as Paid." : ""
      }`,
      confirmText: "Record Payment",
      variant: "primary",
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      // Map Cheque to Bank Transfer in PaymentContext union while preserving Cheque in notes if needed
      const contextMethod: "UPI" | "Card" | "Bank Transfer" | "Cash" =
        method === "Cheque" ? "Bank Transfer" : method;
      const notePrefix = method === "Cheque" ? "[Cheque] " : "";

      addPayment(invoice.id, {
        date: new Date(paymentDate).toISOString(),
        method: contextMethod,
        amount: roundCurrency(parsedAmount),
        transactionId: referenceId.trim() || `MAN-${Date.now().toString(36).toUpperCase()}`,
        notes: `${notePrefix}${notes.trim()}`.trim() || undefined,
        status: "COMPLETED",
      });

      if (isFullPayment && invoice.status !== "PAID") {
        await updateInvoice(invoice.id, { status: "PAID" });
      } else if (!isFullPayment && invoice.status === "DRAFT") {
        await updateInvoice(invoice.id, { status: "SENT" });
      }

      onSuccess({ amount: roundCurrency(parsedAmount), isFullPayment });
      onClose();
    } catch (err: any) {
      const msg = err?.message || "Failed to record payment.";
      setError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title="Record Manual Payment"
      description={`${invoice.invoiceNumber} · ${invoice.clientName}`}
      className="bg-white max-w-lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="record-payment-form"
            disabled={submitting || balanceDue <= 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#4f46e5] hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Banknote size={15} />}
            {isFullPayment ? "Record & Mark Paid" : "Record Partial Payment"}
          </button>
        </>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-medium">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
              Balance Due
            </p>
            <p className="text-xl font-bold text-gray-900 tabular-nums">
              {formatCurrency(balanceDue)}
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setAmount(String(roundCurrency(balanceDue * 0.5)))}
              className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-200 text-indigo-700 rounded-lg hover:bg-indigo-50"
            >
              50%
            </button>
            <button
              type="button"
              onClick={() => setAmount(String(roundCurrency(balanceDue)))}
              className="px-2.5 py-1 text-xs font-medium bg-white border border-indigo-200 text-indigo-700 rounded-lg hover:bg-indigo-50"
            >
              Full
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Payment Amount (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={balanceDue}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 tabular-nums focus:outline-none focus:border-[#4f46e5]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Payment Method *
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as ManualPaymentMethod)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:border-[#4f46e5]"
            >
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Payment Date *
            </label>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Reference / Transaction ID
            </label>
            <input
              type="text"
              placeholder="UTR / Cheque # / Ref"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Notes (Optional)
          </label>
          <textarea
            rows={2}
            placeholder="Payment remarks, bank name, etc."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 resize-none focus:outline-none focus:border-[#4f46e5]"
          />
        </div>
      </form>
    </Modal>
  );
}
