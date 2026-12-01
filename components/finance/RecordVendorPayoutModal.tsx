"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { useConfirm } from "@/components/common/ConfirmProvider";
import {
  createVendorPayable,
  PayableStatus,
  VendorPayable,
} from "@/lib/api/finance/payablesApi";
import { Loader2, AlertCircle, Building2 } from "lucide-react";

interface RecordVendorPayoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (payable: VendorPayable, endpointMounted: boolean) => void;
}

export function RecordVendorPayoutModal({
  isOpen,
  onClose,
  onSuccess,
}: RecordVendorPayoutModalProps) {
  const requestConfirmation = useConfirm();
  const [vendorName, setVendorName] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [method, setMethod] = useState<"BANK_TRANSFER" | "UPI" | "CHEQUE" | "CASH">("BANK_TRANSFER");
  const [referenceId, setReferenceId] = useState("");
  const [status, setStatus] = useState<PayableStatus>("UNPAID");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setVendorName("");
      setVendorId("");
      setBillNumber("");
      setAmount("");
      setDueDate(new Date().toISOString().split("T")[0]);
      setMethod("BANK_TRANSFER");
      setReferenceId("");
      setStatus("UNPAID");
      setNotes("");
      setError(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!vendorName.trim()) {
      setError("Vendor / supplier name is required.");
      return;
    }
    const parsed = parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Amount must be greater than ₹0.");
      return;
    }
    if (!dueDate) {
      setError("Due date is required.");
      return;
    }

    if (status === "PAID") {
      const ok = await requestConfirmation({
        title: "Confirm Outgoing Payout",
        message: `Record settled payout of ₹${parsed.toLocaleString("en-IN")} to ${vendorName.trim()}?`,
        confirmText: "Confirm Payout",
        variant: "warning",
      });
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      const res = await createVendorPayable({
        vendorId: vendorId.trim() || undefined,
        vendorName: vendorName.trim(),
        billNumber: billNumber.trim() || undefined,
        amount: parsed,
        dueDate,
        paymentDate: status === "PAID" ? new Date().toISOString().split("T")[0] : undefined,
        method,
        referenceId: referenceId.trim() || undefined,
        status,
        notes: notes.trim() || undefined,
      });
      onSuccess(res.payable, res.endpointMounted);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to record vendor bill / payout.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title="Record Vendor Bill / Outgoing Payout"
      description="Track supplier bills, scheduled payouts, and bank references"
      className="bg-white max-w-lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="vendor-payout-form"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#4f46e5] hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg"
          >
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Building2 size={15} />}
            Save Payable
          </button>
        </>
      }
    >
      <form id="vendor-payout-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-medium">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Vendor / Supplier Name *
            </label>
            <input
              type="text"
              placeholder="e.g. AWS India / Office Mart"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              CRM Vendor ID (Optional)
            </label>
            <input
              type="text"
              placeholder="Account / Customer ID"
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Bill / Invoice #
            </label>
            <input
              type="text"
              placeholder="BILL-2026-01"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Amount (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 tabular-nums focus:outline-none focus:border-[#4f46e5]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Due Date *
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Settlement Status *
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PayableStatus)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:border-[#4f46e5]"
            >
              <option value="UNPAID">Unpaid</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PAID">Paid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Payment Method
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as any)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white focus:outline-none focus:border-[#4f46e5]"
            >
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">Cheque</option>
              <option value="CASH">Cash</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Bank / Payment Reference
            </label>
            <input
              type="text"
              placeholder="NEFT / UTR / Ref #"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:border-[#4f46e5]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Notes
          </label>
          <textarea
            rows={2}
            placeholder="Vendor bill details..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 resize-none focus:outline-none focus:border-[#4f46e5]"
          />
        </div>
      </form>
    </Modal>
  );
}
