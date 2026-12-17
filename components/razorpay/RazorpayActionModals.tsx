"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CreditCard, Link2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import {
  createRazorpayCustomerApi,
  createRazorpayOrderApi,
  createRazorpayPaymentLinkApi,
  issueRazorpayRefundApi,
} from "@/lib/api/integrationsApi";
import {
  formatRazorpayMinorAmount,
  getRazorpayCurrencyDecimals,
  type RazorpayOrderRow,
  type RazorpayPaymentRow,
} from "@/lib/razorpay/razorpayDashboardHelpers";

const SUPPORTED_CURRENCIES = ["INR", "USD", "EUR", "GBP", "SGD", "AED", "JPY", "KWD"];

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rzp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getErrMsg(err: unknown, fallback: string): string {
  return (
    (err as any)?.response?.data?.message ||
    (err as any)?.response?.data?.error ||
    (err as any)?.message ||
    fallback
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Create Customer Modal                                                   */
/* -------------------------------------------------------------------------- */
export function CreateRazorpayCustomerModal({
  isOpen,
  onClose,
  integrationId,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  integrationId: string;
  onSuccess: () => Promise<void> | void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [contact, setContact] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKeyRef = useRef<string>(newIdempotencyKey());

  useEffect(() => {
    if (isOpen) {
      setName("");
      setEmail("");
      setContact("");
      setError(null);
      idemKeyRef.current = newIdempotencyKey();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Customer name is required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await createRazorpayCustomerApi(
        integrationId,
        {
          name: name.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(contact.trim() ? { contact: contact.trim() } : {}),
        },
        idemKeyRef.current,
      );
      toast.success(`Razorpay customer created (${res?.customer?.id || "ok"}).`);
      await onSuccess();
      onClose();
    } catch (err) {
      setError(getErrMsg(err, "Failed to create Razorpay customer."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-secondary/50">
          <h3 className="text-sm font-bold text-text">Create Razorpay Customer</h3>
          <button type="button" onClick={onClose} disabled={submitting} className="text-text-muted hover:text-text">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-text mb-1">Full Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Corp / John Doe"
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            />
          </div>
          <div>
            <label className="block font-semibold text-text mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="billing@acme.com"
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            />
          </div>
          <div>
            <label className="block font-semibold text-text mb-1">Contact Number</label>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="+919876543210"
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
            />
          </div>
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button type="button" onClick={onClose} disabled={submitting} className="px-3.5 py-2 rounded-lg text-text-secondary hover:bg-surface-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-primary text-white font-semibold hover:bg-primary/90 flex items-center gap-1.5 disabled:opacity-50">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Create Order Modal                                                      */
/* -------------------------------------------------------------------------- */
export function CreateRazorpayOrderModal({
  isOpen,
  onClose,
  integrationId,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  integrationId: string;
  onSuccess: () => Promise<void> | void;
}) {
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [receipt, setReceipt] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKeyRef = useRef<string>(newIdempotencyKey());

  useEffect(() => {
    if (isOpen) {
      setAmount("");
      setCurrency("INR");
      setReceipt(`rcpt_${Date.now()}`);
      setCustomerId("");
      setNote("");
      setError(null);
      idemKeyRef.current = newIdempotencyKey();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("Enter a valid positive order amount.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await createRazorpayOrderApi(
        integrationId,
        {
          amount: numeric,
          currency,
          ...(receipt.trim() ? { receipt: receipt.trim() } : {}),
          ...(customerId.trim() ? { customerId: customerId.trim() } : {}),
          ...(note.trim() ? { notes: { note: note.trim() } } : {}),
        },
        idemKeyRef.current,
      );
      toast.success(`Razorpay order created (${res?.order?.id || "ok"}).`);
      await onSuccess();
      onClose();
    } catch (err) {
      setError(getErrMsg(err, "Failed to create Razorpay order."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-secondary/50">
          <h3 className="text-sm font-bold text-text">Create Razorpay Order</h3>
          <button type="button" onClick={onClose} disabled={submitting} className="text-text-muted hover:text-text">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block font-semibold text-text mb-1">Amount (Major Units) *</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500.00"
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-text mb-1">Currency *</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-text mb-1">Receipt</label>
            <input
              type="text"
              value={receipt}
              onChange={(e) => setReceipt(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-text mb-1">Customer ID (Optional)</label>
            <input
              type="text"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="cust_... (for checkout prefill)"
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-text mb-1">Notes</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional order reference"
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            />
          </div>
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button type="button" onClick={onClose} disabled={submitting} className="px-3.5 py-2 rounded-lg text-text-secondary hover:bg-surface-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-primary text-white font-semibold hover:bg-primary/90 flex items-center gap-1.5 disabled:opacity-50">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Order
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Create Payment Link Modal                                               */
/* -------------------------------------------------------------------------- */
export interface PaymentLinkPrefill {
  amount?: string;
  currency?: string;
  description?: string;
  customerName?: string;
  customerEmail?: string;
  customerContact?: string;
  referenceId?: string;
}

export function CreateRazorpayPaymentLinkModal({
  isOpen,
  onClose,
  integrationId,
  initialPrefill,
  onCreated,
}: {
  isOpen: boolean;
  onClose: () => void;
  integrationId: string;
  initialPrefill?: PaymentLinkPrefill | null;
  onCreated: (shortUrl: string) => Promise<void> | void;
}) {
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [description, setDescription] = useState("");
  const [custName, setCustName] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custContact, setCustContact] = useState("");
  const [expiryHours, setExpiryHours] = useState("");
  const [notifySms, setNotifySms] = useState(false);
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKeyRef = useRef<string>(newIdempotencyKey());

  useEffect(() => {
    if (isOpen) {
      setAmount(initialPrefill?.amount || "");
      setCurrency(initialPrefill?.currency || "INR");
      setDescription(initialPrefill?.description || "");
      setCustName(initialPrefill?.customerName || "");
      setCustEmail(initialPrefill?.customerEmail || "");
      setCustContact(initialPrefill?.customerContact || "");
      setExpiryHours("");
      setNotifySms(false);
      setNotifyEmail(true);
      setError(null);
      idemKeyRef.current = newIdempotencyKey();
    }
  }, [isOpen, initialPrefill]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("Enter a valid positive amount.");
      return;
    }
    if (!description.trim()) {
      setError("Description is required.");
      return;
    }

    const hrs = Number(expiryHours);
    const expireBy =
      expiryHours.trim() && Number.isFinite(hrs) && hrs > 0
        ? Math.floor(Date.now() / 1000) + Math.round(hrs * 3600)
        : undefined;

    setSubmitting(true);
    setError(null);
    try {
      const res = await createRazorpayPaymentLinkApi(
        integrationId,
        {
          amount: numeric,
          currency,
          description: description.trim(),
          ...(custName.trim() || custEmail.trim() || custContact.trim()
            ? {
                customer: {
                  ...(custName.trim() ? { name: custName.trim() } : {}),
                  ...(custEmail.trim() ? { email: custEmail.trim() } : {}),
                  ...(custContact.trim() ? { contact: custContact.trim() } : {}),
                },
              }
            : {}),
          ...(expireBy ? { expireBy } : {}),
          ...(initialPrefill?.referenceId ? { referenceId: initialPrefill.referenceId } : {}),
          notifySms,
          notifyEmail,
        },
        idemKeyRef.current,
      );
      toast.success("Razorpay payment link generated.");
      await onCreated(res?.shortUrl || res?.paymentLink?.short_url || "");
      onClose();
    } catch (err) {
      setError(getErrMsg(err, "Failed to create Razorpay payment link."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-secondary/50">
          <h3 className="text-sm font-bold text-text">Create Payment Link</h3>
          <button type="button" onClick={onClose} disabled={submitting} className="text-text-muted hover:text-text">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block font-semibold text-text mb-1">Amount *</label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1000.00"
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-text mb-1">Currency *</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-text mb-1">Description *</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Invoice #INV-1042 payment"
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Customer name"
              className="px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            />
            <input
              type="email"
              value={custEmail}
              onChange={(e) => setCustEmail(e.target.value)}
              placeholder="Email"
              className="px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            />
            <input
              type="text"
              value={custContact}
              onChange={(e) => setCustContact(e.target.value)}
              placeholder="Contact"
              className="px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block font-semibold text-text mb-1">Expiry (hours, optional)</label>
              <input
                type="number"
                min="1"
                value={expiryHours}
                onChange={(e) => setExpiryHours(e.target.value)}
                placeholder="48"
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
              />
            </div>
            <div className="space-y-1.5 pt-4">
              <label className="flex items-center gap-2 text-text-secondary">
                <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} />
                Notify via Email
              </label>
              <label className="flex items-center gap-2 text-text-secondary">
                <input type="checkbox" checked={notifySms} onChange={(e) => setNotifySms(e.target.checked)} />
                Notify via SMS
              </label>
            </div>
          </div>
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button type="button" onClick={onClose} disabled={submitting} className="px-3.5 py-2 rounded-lg text-text-secondary hover:bg-surface-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-primary text-white font-semibold hover:bg-primary/90 flex items-center gap-1.5 disabled:opacity-50">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Link
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Issue Refund Modal (with explicit confirmation + live balance check)    */
/* -------------------------------------------------------------------------- */
export function IssueRazorpayRefundModal({
  payment,
  onClose,
  integrationId,
  onSuccess,
}: {
  payment: RazorpayPaymentRow | null;
  onClose: () => void;
  integrationId: string;
  onSuccess: () => Promise<void> | void;
}) {
  const [refundType, setRefundType] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState("");
  const [speed, setSpeed] = useState<"normal" | "optimum">("normal");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKeyRef = useRef<string>(newIdempotencyKey());

  useEffect(() => {
    if (payment) {
      setRefundType("full");
      setPartialAmount("");
      setSpeed("normal");
      setConfirmed(false);
      setError(null);
      idemKeyRef.current = newIdempotencyKey();
    }
  }, [payment]);

  if (!payment) return null;

  const decimals = getRazorpayCurrencyDecimals(payment.currency);
  const maxMajor = payment.remainingRefundable / Math.pow(10, decimals);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed) {
      setError("Please confirm before issuing a refund.");
      return;
    }

    let amountPayload: number | undefined;
    if (refundType === "partial") {
      const numeric = Number(partialAmount);
      if (!Number.isFinite(numeric) || numeric <= 0 || numeric > maxMajor) {
        setError(`Enter a partial refund amount between 0 and ${maxMajor} ${payment.currency}.`);
        return;
      }
      amountPayload = numeric;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await issueRazorpayRefundApi(
        integrationId,
        payment.paymentId,
        {
          ...(amountPayload !== undefined ? { amount: amountPayload } : {}),
          speed,
          confirmed: true,
        },
        idemKeyRef.current,
      );
      toast.success(`Refund issued (${res?.refund?.id || "ok"}).`);
      await onSuccess();
      onClose();
    } catch (err) {
      setError(getErrMsg(err, "Failed to issue Razorpay refund."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-secondary/50">
          <h3 className="text-sm font-bold text-text">Issue Razorpay Refund</h3>
          <button type="button" onClick={onClose} disabled={submitting} className="text-text-muted hover:text-text">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="rounded-xl border border-border bg-surface-secondary/30 p-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-text-muted">Payment ID</span>
              <span className="font-mono font-semibold text-text">{payment.paymentId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Captured Amount</span>
              <span className="font-semibold text-text">
                {formatRazorpayMinorAmount(payment.amount, payment.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Remaining Refundable</span>
              <span className="font-bold text-emerald-600">
                {formatRazorpayMinorAmount(payment.remainingRefundable, payment.currency)}
              </span>
            </div>
          </div>

          <div className="flex gap-3">
            <label className="flex items-center gap-1.5 font-semibold text-text">
              <input
                type="radio"
                checked={refundType === "full"}
                onChange={() => setRefundType("full")}
              />
              Full Refund
            </label>
            <label className="flex items-center gap-1.5 font-semibold text-text">
              <input
                type="radio"
                checked={refundType === "partial"}
                onChange={() => setRefundType("partial")}
              />
              Partial Refund
            </label>
          </div>

          {refundType === "partial" && (
            <div>
              <label className="block font-semibold text-text mb-1">
                Refund Amount ({payment.currency}) *
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                max={maxMajor}
                value={partialAmount}
                onChange={(e) => setPartialAmount(e.target.value)}
                placeholder={String(maxMajor)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text font-mono"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-text mb-1">Refund Speed</label>
            <select
              value={speed}
              onChange={(e) => setSpeed(e.target.value as "normal" | "optimum")}
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface-secondary/40 text-text"
            >
              <option value="normal">Normal (Standard)</option>
              <option value="optimum">Optimum (Instant if eligible)</option>
            </select>
          </div>

          <label className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I confirm issuing this refund. Razorpay refunds cannot be reversed once processed.
            </span>
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button type="button" onClick={onClose} disabled={submitting} className="px-3.5 py-2 rounded-lg text-text-secondary hover:bg-surface-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting || !confirmed} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 flex items-center gap-1.5 disabled:opacity-50">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Confirm & Issue Refund
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Collect Order Payment Modal (In-Person Checkout vs Remote Payment Link) */
/* -------------------------------------------------------------------------- */
export function CollectOrderPaymentModal({
  order,
  onClose,
  onStartCheckout,
  onCreatePaymentLinkForOrder,
  checkoutLoading,
}: {
  order: RazorpayOrderRow | null;
  onClose: () => void;
  onStartCheckout: (order: RazorpayOrderRow) => Promise<void> | void;
  onCreatePaymentLinkForOrder: (order: RazorpayOrderRow) => void;
  checkoutLoading: boolean;
}) {
  if (!order) return null;

  const dueAmount = order.amountDue > 0 ? order.amountDue : order.amount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface-secondary/50">
          <h3 className="text-sm font-bold text-text">Collect Payment for Order</h3>
          <button type="button" onClick={onClose} disabled={checkoutLoading} className="text-text-muted hover:text-text">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          <div className="rounded-xl border border-border bg-surface-secondary/30 p-3.5 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-text-muted">Razorpay Order ID</span>
              <span className="font-mono font-semibold text-text">{order.orderId}</span>
            </div>
            {order.receipt && (
              <div className="flex justify-between">
                <span className="text-text-muted">Receipt</span>
                <span className="font-mono text-text">{order.receipt}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-text-muted">Amount Due</span>
              <span className="font-semibold text-text">
                {formatRazorpayMinorAmount(dueAmount, order.currency)} ({order.currency})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Order Status</span>
              <span className="font-semibold text-text">{order.status}</span>
            </div>
            {(order.customerName || order.customerEmail || order.customerId) && (
              <div className="flex justify-between">
                <span className="text-text-muted">Customer</span>
                <span className="text-text text-right">
                  {order.customerName || order.customerEmail || order.customerId}
                </span>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 space-y-2">
            <p className="font-semibold text-text flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-primary" />
              Option 1: Customer is Present (Current Device)
            </p>
            <p className="text-text-secondary">
              Opens the official Razorpay Checkout modal on this device. Backend will verify the HMAC signature and live payment status before updating Zyoris.
            </p>
            <button
              type="button"
              onClick={() => onStartCheckout(order)}
              disabled={checkoutLoading}
              className="w-full py-2 px-3 rounded-lg bg-primary text-white font-semibold hover:bg-primary/90 flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {checkoutLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Open Razorpay Checkout
            </button>
          </div>

          <div className="rounded-xl border border-border bg-surface-secondary/30 p-3.5 space-y-2">
            <p className="font-semibold text-text flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-emerald-600" />
              Option 2: Remote Customer (Shareable Link)
            </p>
            <p className="text-text-secondary">
              Opening Checkout here does not notify a remote customer. Generate a shareable Razorpay Payment Link prefilled with this order&apos;s amount instead.
            </p>
            <button
              type="button"
              onClick={() => onCreatePaymentLinkForOrder(order)}
              disabled={checkoutLoading}
              className="w-full py-2 px-3 rounded-lg border border-border bg-surface text-text font-semibold hover:bg-surface-secondary flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              Create Shareable Payment Link
            </button>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={checkoutLoading}
              className="px-3.5 py-1.5 rounded-lg text-text-secondary hover:bg-surface-secondary"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
