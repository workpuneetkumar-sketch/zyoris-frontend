"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Plus, RefreshCw, FileText, Receipt, RotateCcw, AlertCircle } from "lucide-react";
import {
  ArReceiptDto,
  ArNoteDto,
  ArWriteOffRequestDto,
  CustomerStatementDto,
  listArReceipts,
  createArReceipt,
  allocateArReceipt,
  listCreditNotes,
  createCreditNote,
  listDebitNotes,
  createDebitNote,
  createArRefund,
  listWriteOffRequests,
  createWriteOffRequest,
  getCustomerStatement,
} from "@/lib/api/arOperationsApi";
import { fetchCustomers } from "@/lib/api/customersApi";
import { getInvoices, Invoice } from "@/lib/api/finance/invoicesApi";
import type { CanonicalCustomer } from "@/types/customers";

type TabKey = "receipts" | "notes" | "refunds" | "writeoffs" | "statement";

export default function FinanceArPage() {
  const [tab, setTab] = useState<TabKey>("receipts");
  const [customers, setCustomers] = useState<CanonicalCustomer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [receipts, setReceipts] = useState<ArReceiptDto[]>([]);
  const [creditNotes, setCreditNotes] = useState<ArNoteDto[]>([]);
  const [debitNotes, setDebitNotes] = useState<ArNoteDto[]>([]);
  const [writeOffs, setWriteOffs] = useState<ArWriteOffRequestDto[]>([]);
  const [statement, setStatement] = useState<CustomerStatementDto | null>(null);
  const [loading, setLoading] = useState(true);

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

  const [refundReceiptId, setRefundReceiptId] = useState("");
  const [refundReason, setRefundReason] = useState("");

  const [woInvoiceId, setWoInvoiceId] = useState("");
  const [woReason, setWoReason] = useState("");

  const [statementCustomerId, setStatementCustomerId] = useState("");
  const [allocModalReceipt, setAllocModalReceipt] = useState<ArReceiptDto | null>(null);
  const [modalAllocInvId, setModalAllocInvId] = useState("");
  const [modalAllocAmt, setModalAllocAmt] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, invRes, rRes, cnRes, dnRes, woRes] = await Promise.all([
        fetchCustomers(1, { search: "", lifecycleState: "All States", canonicalType: "All Types", ownerId: "All Owners" }, 50),
        getInvoices(),
        listArReceipts(),
        listCreditNotes(),
        listDebitNotes(),
        listWriteOffRequests(),
      ]);
      setCustomers(cRes.customers || []);
      setInvoices(invRes || []);
      setReceipts(rRes.data || []);
      setCreditNotes(cnRes.data || []);
      setDebitNotes(dnRes.data || []);
      setWriteOffs(woRes.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load AR data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) return toast.error("Select a customer");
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
        toast.success("Receipt recorded");
      }
      setReference("");
      setAllocInvoiceId("");
      setAllocAmount("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create receipt");
    }
  };

  const handleAllocatePrompt = (rcpt: ArReceiptDto) => {
    setAllocModalReceipt(rcpt);
    setModalAllocInvId("");
    setModalAllocAmt(String(rcpt.unallocatedAmount));
  };

  const handleConfirmAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModalReceipt || !modalAllocInvId.trim() || Number(modalAllocAmt) <= 0) return;
    try {
      await allocateArReceipt(allocModalReceipt.id, [
        { invoiceId: modalAllocInvId.trim(), amount: Number(modalAllocAmt) },
      ]);
      toast.success("Receipt allocated");
      setAllocModalReceipt(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Allocation failed");
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !noteReason.trim()) return toast.error("Customer and reason are required");
    try {
      const payload = {
        customerId,
        invoiceId: noteInvoiceId.trim() || undefined,
        subtotal: Number(amount),
        taxAmount: noteTax.trim() === "" ? undefined : Number(noteTax),
        reason: noteReason.trim(),
        issueImmediately: true,
      };
      if (noteType === "CREDIT") {
        await createCreditNote(payload);
        toast.success("Credit Note issued");
      } else {
        await createDebitNote(payload);
        toast.success("Debit Note issued");
      }
      setNoteReason("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to issue note");
    }
  };

  const handleCreateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundReceiptId.trim() || !refundReason.trim()) return toast.error("Receipt ID and reason required");
    try {
      await createArRefund({
        receiptId: refundReceiptId.trim(),
        amount: Number(amount) || undefined,
        reason: refundReason.trim(),
      });
      toast.success("Refund recorded");
      setRefundReceiptId("");
      setRefundReason("");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Refund failed");
    }
  };

  const handleCreateWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !woInvoiceId.trim() || !woReason.trim()) {
      return toast.error("Customer, Invoice ID, and reason are required");
    }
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
    }
  };

  const handleLoadStatement = async (cid: string) => {
    setStatementCustomerId(cid);
    if (!cid) {
      setStatement(null);
      return;
    }
    try {
      const res = await getCustomerStatement(cid);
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
            Receipts &amp; allocations, Credit/Debit Notes, Refunds, Write-Off Requests, and Customer Statements.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm flex items-center gap-1.5"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-2">
        {[
          { key: "receipts", label: "Receipts & Allocations", icon: <Receipt size={14} /> },
          { key: "notes", label: "Credit / Debit Notes", icon: <FileText size={14} /> },
          { key: "refunds", label: "Refunds", icon: <RotateCcw size={14} /> },
          { key: "writeoffs", label: "Write-Off Requests", icon: <AlertCircle size={14} /> },
          { key: "statement", label: "Customer Statement", icon: <FileText size={14} /> },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as TabKey)}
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
              <button type="submit" className="h-9 px-4 rounded-lg text-white text-xs font-semibold shrink-0 flex items-center gap-1" style={{ background: "var(--color-primary)" }}>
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
                    <td className="px-4 py-3 font-medium">{r.receiptNumber}</td>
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
            <select value={noteType} onChange={(e) => setNoteType(e.target.value as any)} className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm">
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
            <input type="number" min="0" step="0.01" value={noteTax} onChange={(e) => setNoteTax(e.target.value)} placeholder="Tax (empty = same rate as the invoice)" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
            <div className="flex gap-2">
              <input value={noteReason} onChange={(e) => setNoteReason(e.target.value)} placeholder="Reason *" className="w-full h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
              <button type="submit" className="h-9 px-4 rounded-lg text-white text-xs font-semibold shrink-0" style={{ background: "var(--color-primary)" }}>
                Issue
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: "Credit Notes", rows: creditNotes },
              { title: "Debit Notes", rows: debitNotes },
            ].map((grp) => (
              <div key={grp.title} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <h3 className="text-sm font-bold mb-2">{grp.title}</h3>
                <div className="space-y-2 text-xs">
                  {grp.rows.length === 0 ? <p className="text-[var(--color-text-muted)]">None</p> : grp.rows.map((n) => (
                    <div key={n.id} className="flex justify-between border border-[var(--color-border)] rounded p-2">
                      <div>
                        <span className="font-semibold">{n.noteNumber}</span> • {n.customer?.name}
                        <div className="text-[var(--color-text-muted)]">{n.reason}</div>
                      </div>
                      <div className="text-right tabular-nums font-semibold">
                        {n.currency} {Number(n.totalAmount).toFixed(2)}
                        <div className="text-[10px] text-[var(--color-text-muted)]">{n.status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "refunds" && (
        <form onSubmit={handleCreateRefund} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input value={refundReceiptId} onChange={(e) => setRefundReceiptId(e.target.value)} placeholder="Receipt ID *" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
          <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Refund Amount" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
          <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Refund Reason *" className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
          <button type="submit" className="h-9 px-4 rounded-lg text-white text-xs font-semibold" style={{ background: "var(--color-primary)" }}>
            Process Refund
          </button>
        </form>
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
              <button type="submit" className="h-9 px-4 rounded-lg text-white text-xs font-semibold shrink-0" style={{ background: "var(--color-primary)" }}>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {writeOffs.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-medium">{w.requestNumber}</td>
                    <td className="px-4 py-3">{w.customer?.name || w.customerId}</td>
                    <td className="px-4 py-3 text-xs">{w.invoiceId}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{Number(w.amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-xs">{w.status}</td>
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
          </div>

          {statement && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-4">
              <div className="flex flex-wrap justify-between gap-4 border-b border-[var(--color-border)] pb-3 text-xs">
                <div>
                  <div className="text-base font-bold">{statement.customer.name}</div>
                  <div className="text-[var(--color-text-muted)]">Terms: {statement.customer.paymentTerms || "—"} • GSTIN: {statement.customer.gstin || "—"}</div>
                </div>
                <div className="flex gap-6 text-right tabular-nums">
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
                      <td className="py-2">{e.reference}</td>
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

      {allocModalReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleConfirmAllocate} className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <h3 className="text-base font-bold">Allocate Receipt ({allocModalReceipt.receiptNumber})</h3>
            <select value={modalAllocInvId} onChange={(e) => setModalAllocInvId(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required>
              <option value="">Select Invoice *</option>
              {invoices
                .filter((inv) => (!allocModalReceipt.customerId || inv.customerId === allocModalReceipt.customerId) && inv.status !== "VOID" && inv.status !== "DRAFT")
                .map((inv) => {
                  const rem = Number(inv.balanceDue ?? Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0)));
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber || inv.id} • Due ₹{rem.toFixed(2)}
                    </option>
                  );
                })}
            </select>
            <input type="number" min="0.01" step="0.01" value={modalAllocAmt} onChange={(e) => setModalAllocAmt(e.target.value)} placeholder="Amount *" className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" required />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAllocModalReceipt(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Cancel</button>
              <button type="submit" className="h-9 px-4 rounded-lg text-white text-sm font-semibold" style={{ background: "var(--color-primary)" }}>Allocate</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
