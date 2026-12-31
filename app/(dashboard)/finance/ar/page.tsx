"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Plus, RefreshCw, FileText, Receipt, RotateCcw, AlertCircle, Check, X } from "lucide-react";
import {
  ArReceiptDto,
  ArNoteDto,
  ArWriteOffRequestDto,
  CustomerStatementDto,
  listArReceipts,
  createArReceipt,
  allocateArReceipt,
  unallocateArReceipt,
  listOperationalEvents,
  retryOperationalEvent,
  OperationalEventDto,
  listCreditNotes,
  createCreditNote,
  issueCreditNote,
  cancelCreditNote,
  listDebitNotes,
  createDebitNote,
  issueDebitNote,
  cancelDebitNote,
  retryGlAccountingEvent,
  createArRefund,
  listWriteOffRequests,
  createWriteOffRequest,
  approveWriteOffRequest,
  rejectWriteOffRequest,
  cancelWriteOffRequest,
  getCustomerStatement,
} from "@/lib/api/arOperationsApi";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import {
  canRetryDebitNoteGl,
  executeSingleDebitNoteGlRetry,
  getDebitNoteGlStatusBadge,
  getEventStatusLabel,
} from "@/lib/utils/debitNoteGlRecovery";
import { newIdempotencyKey } from "@/lib/utils/stockAdapters";
import { fetchCustomers } from "@/lib/api/customersApi";
import { getInvoices, Invoice } from "@/lib/api/finance/invoicesApi";
import { listGLAccounts } from "@/lib/api/finance/glApi";
import type { GLAccount } from "@/lib/api/types/gl";
import type { CanonicalCustomer } from "@/types/customers";

type TabKey = "receipts" | "notes" | "refunds" | "writeoffs" | "statement" | "events";

const dueOf = (inv: Invoice) =>
  Number(inv.balanceDue ?? Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0)));

function reportGlOutcome(actionLabel: string, glPosting: any) {
  if (!glPosting) {
    toast.success(actionLabel);
    return;
  }
  if (glPosting.status === "FAILED") {
    toast.warning(
      `${actionLabel}, but GL posting failed: ${glPosting.errorMessage || "Check GL Settings mappings and accounting period."}`
    );
  } else if (glPosting.status === "PROCESSED") {
    toast.success(`${actionLabel} and posted to GL.`);
  } else {
    toast.success(actionLabel);
  }
}

export default function FinanceArPage() {
  const { hasPermission, isAdmin } = useRBAC();
  const canRetryGl = isAdmin || hasPermission(PERMISSIONS.INVOICES_UPDATE);
  const [tab, setTab] = useState<TabKey>("receipts");
  const [customers, setCustomers] = useState<CanonicalCustomer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [accounts, setAccounts] = useState<GLAccount[]>([]);
  const [receipts, setReceipts] = useState<ArReceiptDto[]>([]);
  const [creditNotes, setCreditNotes] = useState<ArNoteDto[]>([]);
  const [debitNotes, setDebitNotes] = useState<ArNoteDto[]>([]);
  const [writeOffs, setWriteOffs] = useState<ArWriteOffRequestDto[]>([]);
  const [statement, setStatement] = useState<CustomerStatementDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [retryingEventId, setRetryingEventId] = useState<string | null>(null);

  // Forms
  const [customerId, setCustomerId] = useState("");
  const [amount, setAmount] = useState("500");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [allocInvoiceId, setAllocInvoiceId] = useState("");
  const [allocAmount, setAllocAmount] = useState("");

  const [noteType, setNoteType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [noteReason, setNoteReason] = useState("");
  const [noteTax, setNoteTax] = useState("");
  const [noteInvoiceId, setNoteInvoiceId] = useState("");
  const [noteIssueImmediately, setNoteIssueImmediately] = useState(false);

  const [refundReceiptId, setRefundReceiptId] = useState("");
  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [refundCreditNoteId, setRefundCreditNoteId] = useState("");
  const [refundReason, setRefundReason] = useState("");

  const [woInvoiceId, setWoInvoiceId] = useState("");
  const [woReason, setWoReason] = useState("");

  const [statementCustomerId, setStatementCustomerId] = useState("");
  const [allocModalReceipt, setAllocModalReceipt] = useState<ArReceiptDto | null>(null);
  const [modalAllocs, setModalAllocs] = useState<Record<string, string>>({});
  const [requestKey, setRequestKey] = useState("");
  const [releaseModal, setReleaseModal] = useState<{ receipt: ArReceiptDto; invoiceId: string; max: number } | null>(null);
  const [releaseAmount, setReleaseAmount] = useState("");
  const [releaseReason, setReleaseReason] = useState("");
  const [statementFrom, setStatementFrom] = useState("");
  const [statementTo, setStatementTo] = useState("");
  const [events, setEvents] = useState<OperationalEventDto[]>([]);
  const [eventFilter, setEventFilter] = useState("");

  const [approveWoModal, setApproveWoModal] = useState<ArWriteOffRequestDto | null>(null);
  const [approveBadDebtAccountId, setApproveBadDebtAccountId] = useState("");
  const [approveNotes, setApproveNotes] = useState("");

  const [rejectWoModal, setRejectWoModal] = useState<ArWriteOffRequestDto | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, invRes, rRes, cnRes, dnRes, woRes, accRes] = await Promise.all([
        fetchCustomers(1, { search: "", lifecycleState: "All States", canonicalType: "All Types", ownerId: "All Owners" }, 50),
        getInvoices(),
        listArReceipts(),
        listCreditNotes(),
        listDebitNotes(),
        listWriteOffRequests(),
        listGLAccounts({ status: "ACTIVE", page: 1, limit: 300 }).catch(() => ({ items: [] })),
      ]);
      setCustomers(cRes.customers || []);
      setInvoices(invRes || []);
      setReceipts(rRes.data || []);
      setCreditNotes(cnRes.data || []);
      setDebitNotes(dnRes.data || []);
      setWriteOffs(woRes.data || []);
      setAccounts(accRes.items || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load AR data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const expenseAccounts = accounts.filter((a) => a.type === "EXPENSE");
  const refundableReceipts = receipts.filter(
    (r) => Number(r.unallocatedAmount) > 0 && r.status !== "CANCELLED" && r.status !== "REFUNDED"
  );

  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) return toast.error("Select a customer");
    setSubmitting(true);
    try {
      const allocations =
        allocInvoiceId.trim() && Number(allocAmount) > 0
          ? [{ invoiceId: allocInvoiceId.trim(), amount: Number(allocAmount) }]
          : undefined;
      const res = await createArReceipt({
        customerId,
        amount: Number(amount),
        paymentMethod: method,
        reference: reference.trim() || undefined,
        isAdvance: !allocations,
        allocations,
      });
      if (res?.data?.duplicateReferenceWarning) {
        toast.warning(`Receipt created, but reference matches ${res.data.duplicateOfReceiptNumber}`);
      } else {
        reportGlOutcome("Receipt recorded", res?.data?.glPosting);
      }
      setReference("");
      setAllocInvoiceId("");
      setAllocAmount("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create receipt");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAllocatePrompt = (rcpt: ArReceiptDto) => {
    setAllocModalReceipt(rcpt);
    setModalAllocs({});
    setRequestKey(newIdempotencyKey());
  };

  const allocInvoices = allocModalReceipt
    ? invoices.filter(
        (inv) => inv.customerId === allocModalReceipt.customerId && inv.status !== "VOID" && inv.status !== "DRAFT" && dueOf(inv) > 0
      )
    : [];
  const allocTotal = Object.values(modalAllocs).reduce((sum, v) => sum + (Number(v) || 0), 0);
  const allocLeft = Math.round((Number(allocModalReceipt?.unallocatedAmount ?? 0) - allocTotal) * 100) / 100;
  const invoiceLabel = (id: string) => invoices.find((inv) => inv.id === id)?.invoiceNumber || id;

  const handleRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseModal) return;
    setSubmitting(true);
    try {
      await unallocateArReceipt(releaseModal.receipt.id, {
        invoiceId: releaseModal.invoiceId,
        amount: Number(releaseAmount),
        reason: releaseReason.trim(),
        idempotencyKey: requestKey,
      });
      toast.success("Released. The amount is available on the receipt again.");
      setReleaseModal(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Release failed");
    } finally {
      setSubmitting(false);
    }
  };

  const loadEvents = async (status = eventFilter) => {
    setEventFilter(status);
    try {
      setEvents(await listOperationalEvents(status || undefined));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load module events");
    }
  };

  const handleRetryEvent = async (id: string, retry: () => Promise<string | null | undefined>, reload: () => Promise<void>) => {
    if (retryingEventId) return;
    setRetryingEventId(id);
    try {
      const problem = await retry();
      if (problem) toast.warning(problem);
      else toast.success("Completed.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Retry failed");
    } finally {
      setRetryingEventId(null);
      await reload();
    }
  };

  const handleConfirmAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModalReceipt || allocTotal <= 0 || allocLeft < 0) return;
    setSubmitting(true);
    try {
      await allocateArReceipt(
        allocModalReceipt.id,
        Object.entries(modalAllocs)
          .map(([invoiceId, v]) => ({ invoiceId, amount: Number(v) }))
          .filter((a) => a.amount > 0),
        requestKey
      );
      toast.success("Receipt allocated");
      setAllocModalReceipt(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Allocation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !noteReason.trim()) return toast.error("Customer and reason are required");
    setSubmitting(true);
    try {
      const payload = {
        customerId,
        invoiceId: noteInvoiceId.trim() || undefined,
        subtotal: Number(amount),
        taxAmount: noteTax.trim() === "" ? undefined : Number(noteTax),
        reason: noteReason.trim(),
        issueImmediately: noteIssueImmediately,
      };
      if (noteType === "CREDIT") {
        const res = await createCreditNote(payload);
        reportGlOutcome(
          noteIssueImmediately ? "Credit Note issued" : "Credit Note saved as draft",
          res?.data?.glPosting
        );
      } else {
        const res = await createDebitNote(payload);
        reportGlOutcome(
          noteIssueImmediately ? "Debit Note issued" : "Debit Note saved as draft",
          res?.data?.glPosting
        );
      }
      setNoteReason("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to save note");
    } finally {
      setSubmitting(false);
    }
  };

  const handleNoteAction = async (kind: "CREDIT" | "DEBIT", id: string, action: "ISSUE" | "CANCEL") => {
    setSubmitting(true);
    try {
      if (kind === "CREDIT" && action === "ISSUE") {
        const res = await issueCreditNote(id);
        reportGlOutcome("Credit Note issued", res?.data?.glPosting);
      } else if (kind === "CREDIT" && action === "CANCEL") {
        await cancelCreditNote(id);
        toast.info("Credit Note cancelled");
      } else if (kind === "DEBIT" && action === "ISSUE") {
        const res = await issueDebitNote(id);
        reportGlOutcome("Debit Note issued", res?.data?.glPosting);
      } else {
        await cancelDebitNote(id);
        toast.info("Debit Note cancelled");
      }
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Note action failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryDebitNoteGl = async (note: ArNoteDto) => {
    const eventId = note.glPosting?.eventId;
    if (!eventId || retryingEventId) return;
    setRetryingEventId(eventId);
    try {
      const result = await executeSingleDebitNoteGlRetry({
        note,
        hasPermission: canRetryGl,
        retryingEventId: null,
        retryFn: retryGlAccountingEvent,
      });
      if (result.skipped) return;
      if (result.ok) {
        if (result.outcome.level === "info") {
          toast.info(result.outcome.message);
        } else if (result.outcome.level === "warning") {
          toast.warning(result.outcome.message);
        } else {
          toast.success(result.outcome.message);
        }
      } else {
        toast.error(result.errorMessage);
      }
      await loadAll();
    } finally {
      setRetryingEventId(null);
    }
  };

  const handleCreateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!refundReceiptId.trim() && !refundPaymentId.trim()) || !refundReason.trim()) {
      return toast.error("Select a receipt (or enter a Payment ID) and provide a reason");
    }
    setSubmitting(true);
    try {
      const res = await createArRefund({
        receiptId: refundReceiptId.trim() || undefined,
        paymentId: refundPaymentId.trim() || undefined,
        creditNoteId: refundCreditNoteId.trim() || undefined,
        amount: Number(amount) || undefined,
        reason: refundReason.trim(),
      });
      reportGlOutcome("Refund processed", res?.data?.glPosting);
      setRefundReceiptId("");
      setRefundPaymentId("");
      setRefundCreditNoteId("");
      setRefundReason("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Refund failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !woInvoiceId.trim() || !woReason.trim()) {
      return toast.error("Customer, Invoice ID, and reason are required");
    }
    setSubmitting(true);
    try {
      await createWriteOffRequest({
        customerId,
        invoiceId: woInvoiceId.trim(),
        amount: Number(amount),
        reason: woReason.trim(),
      });
      toast.success("Write-off request submitted (Pending Approval)");
      setWoInvoiceId("");
      setWoReason("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Write-off request failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmApproveWo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveWoModal || !approveBadDebtAccountId) {
      return toast.error("Select a bad-debt expense account before approving.");
    }
    setSubmitting(true);
    try {
      const res = await approveWriteOffRequest(approveWoModal.id, {
        badDebtAccountId: approveBadDebtAccountId,
        reviewNotes: approveNotes.trim() || undefined,
      });
      reportGlOutcome(`Write-off ${approveWoModal.requestNumber} approved`, res?.data?.glPosting);
      setApproveWoModal(null);
      setApproveBadDebtAccountId("");
      setApproveNotes("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Write-off approval failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRejectWo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectWoModal || rejectReason.trim().length < 3) {
      return toast.error("Enter a rejection reason (at least 3 characters).");
    }
    setSubmitting(true);
    try {
      await rejectWriteOffRequest(rejectWoModal.id, rejectReason.trim());
      toast.info(`Write-off ${rejectWoModal.requestNumber} rejected.`);
      setRejectWoModal(null);
      setRejectReason("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Write-off rejection failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelWo = async (wo: ArWriteOffRequestDto) => {
    setSubmitting(true);
    try {
      await cancelWriteOffRequest(wo.id);
      toast.info(`Write-off ${wo.requestNumber} cancelled.`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Write-off cancel failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadStatement = async (cid: string, period = { startDate: statementFrom, endDate: statementTo }) => {
    setStatementFrom(period.startDate);
    setStatementTo(period.endDate);
    setStatementCustomerId(cid);
    if (!cid) {
      setStatement(null);
      return;
    }
    try {
      const res = await getCustomerStatement(cid, period);
      setStatement(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load statement");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Accounts Receivable Operations</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Receipts &amp; allocations, Credit/Debit Notes (with GL posting &amp; approval), Refunds, Write-Off Approvals, and Customer Statements.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm flex items-center gap-1.5"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-2">
        {[
          { key: "receipts", label: "Receipts & Allocations", icon: <Receipt size={14} /> },
          { key: "notes", label: "Credit / Debit Notes", icon: <FileText size={14} /> },
          { key: "refunds", label: "Refunds", icon: <RotateCcw size={14} /> },
          { key: "writeoffs", label: "Write-Off Requests", icon: <AlertCircle size={14} /> },
          { key: "statement", label: "Customer Statement", icon: <FileText size={14} /> },
          { key: "events", label: "Module Events", icon: <RefreshCw size={14} /> },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key as TabKey);
              if (t.key === "events") loadEvents();
            }}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
              tab === t.key
                ? "text-white border-transparent"
                : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
            }`}
            style={tab === t.key ? { background: "var(--color-primary)" } : undefined}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === "receipts" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateReceipt} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required>
              <option value="">Select Customer...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm">
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CHEQUE">Cheque</option>
            </select>
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Reference / UTR (optional)" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
            <select value={allocInvoiceId} onChange={(e) => setAllocInvoiceId(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm">
              <option value="">Advance (Unallocated)</option>
              {invoices
                .filter((inv) => (!customerId || inv.customerId === customerId) && inv.status !== "VOID" && inv.status !== "DRAFT")
                .map((inv) => {
                  const rem = Number(inv.balanceDue ?? Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0)));
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber || inv.id} • Due ₹{rem.toFixed(2)}
                    </option>
                  );
                })}
            </select>
            <div className="flex gap-2">
              <input type="number" min="0" step="0.01" value={allocAmount} onChange={(e) => setAllocAmount(e.target.value)} placeholder="Alloc Amt" className="w-full h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg text-white text-xs font-semibold shrink-0 flex items-center gap-1 disabled:opacity-60" style={{ background: "var(--color-primary)" }}>
                <Plus size={14} /> Record
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[var(--color-border)] text-xs uppercase text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Unallocated</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-6 text-center text-[var(--color-text-muted)]">Loading...</td></tr>
                ) : receipts.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-6 text-center text-[var(--color-text-muted)]">No receipts yet.</td></tr>
                ) : receipts.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">
                      {r.receiptNumber}
                      {(r.allocations || []).map((a) => (
                        <div key={a.id} className="mt-1 flex items-center gap-2 text-xs font-normal text-[var(--color-text-muted)]">
                          <span className="whitespace-nowrap">{invoiceLabel(a.invoiceId)} • {Number(a.allocatedAmount).toFixed(2)}</span>
                          {canRetryGl && !r.paymentId && (
                            <button
                              type="button"
                              onClick={() => {
                                setReleaseModal({ receipt: r, invoiceId: a.invoiceId, max: Number(a.allocatedAmount) });
                                setReleaseAmount(String(a.allocatedAmount));
                                setReleaseReason("");
                                setRequestKey(newIdempotencyKey());
                              }}
                              className="underline"
                            >
                              Release
                            </button>
                          )}
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3">{r.customer?.name || r.customerId}</td>
                    <td className="px-4 py-3 text-xs">{r.paymentMethod}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.currency} {Number(r.amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{Number(r.unallocatedAmount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-xs">{r.status}</td>
                    <td className="px-4 py-3 text-right">
                      {Number(r.unallocatedAmount) > 0 && (
                        <button type="button" onClick={() => handleAllocatePrompt(r)} className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs">
                          Allocate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "notes" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateNote} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={noteType} onChange={(e) => setNoteType(e.target.value as "CREDIT" | "DEBIT")} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm">
              <option value="CREDIT">Credit Note</option>
              <option value="DEBIT">Debit Note</option>
            </select>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required>
              <option value="">Select Customer...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={noteInvoiceId} onChange={(e) => setNoteInvoiceId(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm">
              <option value="">Invoice (optional)</option>
              {invoices
                .filter((inv) => (!customerId || inv.customerId === customerId) && inv.status !== "VOID" && inv.status !== "DRAFT")
                .map((inv) => {
                  const rem = Number(inv.balanceDue ?? Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0)));
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber || inv.id} • Due ₹{rem.toFixed(2)}
                    </option>
                  );
                })}
            </select>
            <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Subtotal" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <input type="number" min="0" step="0.01" value={noteTax} onChange={(e) => setNoteTax(e.target.value)} placeholder="Tax (empty = same rate as invoice)" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
            <input value={noteReason} onChange={(e) => setNoteReason(e.target.value)} placeholder="Reason *" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={noteIssueImmediately}
                  onChange={(e) => setNoteIssueImmediately(e.target.checked)}
                />
                Issue immediately (leave unchecked to submit as Draft for approval)
              </label>
              <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg text-white text-xs font-semibold shrink-0 disabled:opacity-60" style={{ background: "var(--color-primary)" }}>
                {noteIssueImmediately ? "Issue Note" : "Save Draft"}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: "Credit Notes", kind: "CREDIT" as const, rows: creditNotes },
              { title: "Debit Notes", kind: "DEBIT" as const, rows: debitNotes },
            ].map((grp) => (
              <div key={grp.title} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <h3 className="text-sm font-bold mb-2">{grp.title}</h3>
                <div className="space-y-2 text-xs">
                  {grp.rows.length === 0 ? <p className="text-[var(--color-text-muted)]">None</p> : grp.rows.map((n) => {
                    const glBadge = getDebitNoteGlStatusBadge(n);
                    const showRetry = canRetryDebitNoteGl(
                      n,
                      canRetryGl,
                      Boolean(retryingEventId) && retryingEventId !== n.glPosting?.eventId
                    );
                    const isRetryingThis = Boolean(n.glPosting?.eventId && retryingEventId === n.glPosting.eventId);
                    return (
                    <div key={n.id} className="flex items-start justify-between gap-2 border border-[var(--color-border)] rounded p-2.5">
                      <div>
                        <span className="font-semibold">{n.noteNumber}</span> • {n.customer?.name}
                        <div className="text-[var(--color-text-muted)]">{n.reason}</div>
                        {glBadge && (
                          <div className="mt-1.5 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={
                                  glBadge.key === "POSTED"
                                    ? "inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200"
                                    : glBadge.key === "FAILED"
                                    ? "inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200"
                                    : "inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200"
                                }
                              >
                                GL: {glBadge.label}
                              </span>
                              {glBadge.journalNumber && (
                                <span className="text-[10px] font-medium text-[var(--color-text-secondary)] tabular-nums">
                                  Journal: {glBadge.journalNumber}
                                </span>
                              )}
                            </div>
                            {glBadge.errorMessage && (
                              <div className="text-[10px] text-rose-700">{glBadge.errorMessage}</div>
                            )}
                            {showRetry && (
                              <button
                                type="button"
                                disabled={isRetryingThis || Boolean(retryingEventId) || submitting}
                                onClick={() => handleRetryDebitNoteGl(n)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 bg-white text-rose-700 text-[11px] font-semibold hover:bg-rose-50 disabled:opacity-60"
                              >
                                <RefreshCw size={11} className={isRetryingThis ? "animate-spin" : ""} />
                                {isRetryingThis ? "Retrying..." : "Retry GL Posting"}
                              </button>
                            )}
                          </div>
                        )}
                        {n.status === "DRAFT" && (
                          <div className="flex gap-1.5 mt-2">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleNoteAction(grp.kind, n.id, "ISSUE")}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 disabled:opacity-60"
                            >
                              <Check size={12} /> Approve &amp; Issue
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleNoteAction(grp.kind, n.id, "CANCEL")}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--color-border)] text-[11px] hover:bg-gray-50 disabled:opacity-60"
                            >
                              <X size={12} /> Cancel
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="text-right tabular-nums font-semibold shrink-0">
                        {n.currency} {Number(n.totalAmount).toFixed(2)}
                        <div className="text-[10px] text-[var(--color-text-muted)]">{n.status}</div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "refunds" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateRefund} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select
              value={refundReceiptId}
              onChange={(e) => {
                setRefundReceiptId(e.target.value);
                if (e.target.value) setRefundPaymentId("");
                const picked = refundableReceipts.find((r) => r.id === e.target.value);
                if (picked) setAmount(String(picked.unallocatedAmount));
              }}
              className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            >
              <option value="">Select Refundable Advance Receipt...</option>
              {refundableReceipts.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.receiptNumber} • {r.customer?.name || r.customerId} • {r.paymentMethod} • Avail ₹{Number(r.unallocatedAmount).toFixed(2)}
                </option>
              ))}
            </select>
            <input
              value={refundPaymentId}
              onChange={(e) => {
                setRefundPaymentId(e.target.value);
                if (e.target.value) setRefundReceiptId("");
              }}
              placeholder="Or Payment ID (applied payment refund)"
              className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            />
            <select
              value={refundCreditNoteId}
              onChange={(e) => setRefundCreditNoteId(e.target.value)}
              className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            >
              <option value="">Linked Credit Note (optional)</option>
              {creditNotes
                .filter((cn) => cn.status === "ISSUED" || cn.status === "APPLIED")
                .map((cn) => (
                  <option key={cn.id} value={cn.id}>
                    {cn.noteNumber} • {cn.customer?.name} • ₹{Number(cn.totalAmount).toFixed(2)}
                  </option>
                ))}
            </select>
            <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Refund Amount" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Refund Reason *" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg text-white text-xs font-semibold disabled:opacity-60" style={{ background: "var(--color-primary)" }}>
              {submitting ? "Processing..." : "Process Refund"}
            </button>
          </form>
          <p className="text-xs text-[var(--color-text-muted)]">
            Advance receipt refunds debit Customer Advance Liability and credit the method&apos;s mapped payout account (Cash / Bank). Applied payment refunds debit AR and credit Bank / Razorpay Clearing. If GL posting fails due to missing mapping or a closed period, the event is queued in the outbox for retry.
          </p>
        </div>
      )}

      {tab === "writeoffs" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateWriteOff} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required>
              <option value="">Select Customer...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={woInvoiceId} onChange={(e) => setWoInvoiceId(e.target.value)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required>
              <option value="">Select Invoice *</option>
              {invoices
                .filter((inv) => (!customerId || inv.customerId === customerId) && inv.status !== "VOID" && inv.status !== "DRAFT")
                .map((inv) => {
                  const rem = Number(inv.balanceDue ?? Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0)));
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber || inv.id} • Due ₹{rem.toFixed(2)}
                    </option>
                  );
                })}
            </select>
            <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <div className="flex gap-2">
              <input value={woReason} onChange={(e) => setWoReason(e.target.value)} placeholder="Reason *" className="w-full h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
              <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg text-white text-xs font-semibold shrink-0 disabled:opacity-60" style={{ background: "var(--color-primary)" }}>
                Request
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[var(--color-border)] text-xs uppercase text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Request #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {writeOffs.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-[var(--color-text-muted)]">No write-off requests.</td></tr>
                ) : writeOffs.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-medium">{w.requestNumber}</td>
                    <td className="px-4 py-3">{w.customer?.name || w.customerId}</td>
                    <td className="px-4 py-3 text-xs">{w.invoiceId}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{Number(w.amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-xs">{w.status}</td>
                    <td className="px-4 py-3 text-right">
                      {w.status === "PENDING_APPROVAL" && (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setApproveWoModal(w);
                              setApproveBadDebtAccountId("");
                              setApproveNotes("");
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setRejectWoModal(w);
                              setRejectReason("");
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleCancelWo(w)}
                            className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-gray-50 disabled:opacity-60"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "statement" && (
        <div className="space-y-4">
          <div className="flex gap-3">
            <select
              value={statementCustomerId}
              onChange={(e) => handleLoadStatement(e.target.value)}
              className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm min-w-[260px]"
            >
              <option value="">Select Customer for Statement...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="date" aria-label="From date" value={statementFrom} max={statementTo || undefined} onChange={(e) => handleLoadStatement(statementCustomerId, { startDate: e.target.value, endDate: statementTo })} className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
            <input type="date" aria-label="To date" value={statementTo} min={statementFrom || undefined} onChange={(e) => handleLoadStatement(statementCustomerId, { startDate: statementFrom, endDate: e.target.value })} className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
          </div>

          {statement?.reconciliation && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 tabular-nums">
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                    statement.reconciliation.status === "RECONCILED" ? "text-emerald-700" : statement.reconciliation.status === "MISMATCH" ? "text-rose-600" : "text-amber-600"
                  }`}
                >
                  {statement.reconciliation.status === "RECONCILED" ? <Check size={15} /> : <AlertCircle size={15} />}
                  {statement.reconciliation.status === "RECONCILED"
                    ? "Reconciled"
                    : statement.reconciliation.status === "MISMATCH"
                      ? "Does not reconcile"
                      : "No receivables account is set in GL Settings"}
                </span>
                <span>Statement: {statement.reconciliation.statementBalance}</span>
                {statement.reconciliation.receivableBalance !== null && <span>Open receivables: {statement.reconciliation.receivableBalance}</span>}
                {statement.reconciliation.ledgerBalance !== null && <span>Ledger: {statement.reconciliation.ledgerBalance}</span>}
              </div>
              {statement.reconciliation.unpostedEvents.map((evt) => (
                <div key={evt.id} className="flex flex-wrap items-center gap-3">
                  <strong>{getEventStatusLabel(evt.status, retryingEventId === evt.id)}</strong>
                  <span>{evt.eventType.replace(/_/g, " ").toLowerCase()} is not in the ledger yet{evt.errorMessage ? `: ${evt.errorMessage}` : "."}</span>
                  {canRetryGl && (
                    <button
                      type="button"
                      disabled={Boolean(retryingEventId)}
                      onClick={() => handleRetryEvent(evt.id, async () => ((await retryGlAccountingEvent(evt.id)).data.status === "PROCESSED" ? null : "Not posted yet."), () => handleLoadStatement(statementCustomerId))}
                      className="px-2.5 py-1 rounded border border-[var(--color-border)] disabled:opacity-60"
                    >
                      Retry
                    </button>
                  )}
                </div>
              ))}
              {(statement.unmatchedReceipts ?? []).length > 0 && (
                <div>
                  <strong>Receipts not fully allocated</strong>
                  {statement.unmatchedReceipts!.map((r) => (
                    <div key={r.id} className="tabular-nums">{r.receiptNumber} • {r.receiptDate.slice(0, 10)} • {r.unallocatedAmount} of {r.amount} {r.currency} left</div>
                  ))}
                </div>
              )}
              {(statement.allocationHistory ?? []).length > 0 && (
                <details>
                  <summary className="cursor-pointer font-semibold">Allocation history ({statement.allocationHistory!.length})</summary>
                  {statement.allocationHistory!.map((h, i) => (
                    <div key={i} className="tabular-nums">
                      {h.at.slice(0, 10)} • {h.receiptNumber} {h.action === "ALLOCATED" ? "allocated to" : "released from"} {invoiceLabel(h.invoiceId)} • {h.amount}
                      {h.reason ? ` • ${h.reason}` : ""}
                    </div>
                  ))}
                </details>
              )}
            </div>
          )}

          {statement && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-4">
              <div className="flex flex-wrap justify-between gap-4 border-b border-[var(--color-border)] pb-3 text-xs">
                <div>
                  <div className="text-base font-bold">{statement.customer.name}</div>
                  <div className="text-[var(--color-text-muted)]">Terms: {statement.customer.paymentTerms || "—"} • GSTIN: {statement.customer.gstin || "—"}</div>
                </div>
                <div className="flex gap-6 text-right tabular-nums">
                  {statement.summary.openingBalance !== undefined && (
                    <div><span className="text-[var(--color-text-muted)] block">Opening Balance</span><strong>{statement.summary.openingBalance}</strong></div>
                  )}
                  <div><span className="text-[var(--color-text-muted)] block">Total Debits</span><strong>{statement.summary.totalDebits}</strong></div>
                  <div><span className="text-[var(--color-text-muted)] block">Total Credits</span><strong>{statement.summary.totalCredits}</strong></div>
                  <div><span className="text-[var(--color-text-muted)] block">Closing Balance</span><strong>{statement.summary.closingBalance}</strong></div>
                </div>
              </div>

              <table className="w-full text-xs text-left">
                <thead className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                  <tr>
                    <th className="py-2">Date</th>
                    <th className="py-2">Type</th>
                    <th className="py-2">Reference</th>
                    <th className="py-2 text-right">Debit</th>
                    <th className="py-2 text-right">Credit</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {statement.entries.map((e, i) => (
                    <tr key={i}>
                      <td className="py-2">{e.date}</td>
                      <td className="py-2">{e.type}</td>
                      <td className="py-2">{invoiceLabel(e.reference)}</td>
                      <td className="py-2 text-right tabular-nums">{e.debit}</td>
                      <td className="py-2 text-right tabular-nums">{e.credit}</td>
                      <td className="py-2 text-right tabular-nums font-semibold">{e.runningBalance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "events" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select value={eventFilter} aria-label="Event status" onChange={(e) => loadEvents(e.target.value)} className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm">
              <option value="">All statuses</option>
              {["PENDING", "PROCESSING", "FAILED", "DEAD_LETTER", "PROCESSED"].map((s) => <option key={s} value={s}>{getEventStatusLabel(s)}</option>)}
            </select>
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[var(--color-border)] text-xs uppercase text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {events.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-[var(--color-text-muted)]">No events with this status.</td></tr>
                )}
                {events.map((evt) => (
                  <tr key={evt.id}>
                    <td className="px-4 py-3 font-medium">{evt.eventType.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3 text-xs">{evt.sourceModule}</td>
                    <td className="px-4 py-3 text-xs">{new Date(evt.createdAt).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{getEventStatusLabel(evt.status, retryingEventId === evt.id)}</td>
                    <td className="px-4 py-3 text-xs">
                      {evt.lastError || (evt.reconciliationRef ? `Confirmed by ${evt.reconciliationRef}` : "—")}
                      {evt.retryCount > 0 && <span className="block text-[var(--color-text-muted)]">{evt.retryCount} attempt{evt.retryCount === 1 ? "" : "s"}</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {["PENDING", "FAILED", "DEAD_LETTER"].includes(evt.status) && (
                        <button
                          type="button"
                          disabled={Boolean(retryingEventId)}
                          onClick={() => handleRetryEvent(evt.id, async () => (await retryOperationalEvent(evt.id)).data.lastError, () => loadEvents())}
                          className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs disabled:opacity-60"
                        >
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {allocModalReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleConfirmAllocate} className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <h3 className="text-base font-bold">Allocate Receipt ({allocModalReceipt.receiptNumber})</h3>
            {allocInvoices.length === 0 && (
              <p className="text-sm text-[var(--color-text-muted)]">This customer has no open invoices.</p>
            )}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {allocInvoices.map((inv) => (
                <label key={inv.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    {inv.invoiceNumber || inv.id}
                    <span className="block text-xs text-[var(--color-text-muted)]">Due ₹{dueOf(inv).toFixed(2)}</span>
                  </span>
                  <input
                    type="number"
                    min="0"
                    max={dueOf(inv)}
                    step="0.01"
                    value={modalAllocs[inv.id] ?? ""}
                    onChange={(e) => setModalAllocs((prev) => ({ ...prev, [inv.id]: e.target.value }))}
                    className="w-36 h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </label>
              ))}
            </div>
            <p className={`text-xs ${allocLeft < 0 ? "text-rose-600" : "text-[var(--color-text-muted)]"}`}>
              Left on this receipt: ₹{allocLeft.toFixed(2)}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAllocModalReceipt(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Cancel</button>
              <button type="submit" disabled={submitting || allocTotal <= 0 || allocLeft < 0} className="h-9 px-4 rounded-lg text-white text-sm font-semibold disabled:opacity-60" style={{ background: "var(--color-primary)" }}>Allocate</button>
            </div>
          </form>
        </div>
      )}

      {releaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleRelease} className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <h3 className="text-base font-bold">Release Receipt ({releaseModal.receipt.receiptNumber})</h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              The amount goes back on the receipt, and invoice {invoiceLabel(releaseModal.invoiceId)} is due again by the same amount.
            </p>
            <input type="number" min="0.01" max={releaseModal.max} step="0.01" value={releaseAmount} onChange={(e) => setReleaseAmount(e.target.value)} placeholder="Amount *" className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <input value={releaseReason} onChange={(e) => setReleaseReason(e.target.value)} minLength={3} placeholder="Reason *" className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReleaseModal(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Cancel</button>
              <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg text-white text-sm font-semibold disabled:opacity-60" style={{ background: "var(--color-primary)" }}>Release</button>
            </div>
          </form>
        </div>
      )}

      {approveWoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleConfirmApproveWo} className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <h3 className="text-base font-bold">Approve Write-Off ({approveWoModal.requestNumber})</h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Amount: ₹{Number(approveWoModal.amount).toFixed(2)} • Invoice: {approveWoModal.invoiceId}
            </p>
            <select
              value={approveBadDebtAccountId}
              onChange={(e) => setApproveBadDebtAccountId(e.target.value)}
              className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              required
            >
              <option value="">Select Bad Debt Expense Account *</option>
              {expenseAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} - {acc.name}
                </option>
              ))}
            </select>
            <input
              value={approveNotes}
              onChange={(e) => setApproveNotes(e.target.value)}
              placeholder="Review notes (optional)"
              className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApproveWoModal(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Cancel</button>
              <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold disabled:opacity-60">Approve &amp; Post</button>
            </div>
          </form>
        </div>
      )}

      {rejectWoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleConfirmRejectWo} className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <h3 className="text-base font-bold">Reject Write-Off ({rejectWoModal.requestNumber})</h3>
            <input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Rejection reason *"
              className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              required
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectWoModal(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Cancel</button>
              <button type="submit" disabled={submitting} className="h-9 px-4 rounded-lg bg-rose-600 text-white text-sm font-semibold disabled:opacity-60">Reject</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
