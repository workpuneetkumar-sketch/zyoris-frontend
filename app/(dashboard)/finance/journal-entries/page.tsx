"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileSpreadsheet,
  Plus,
  Search,
  RefreshCw,
  Eye,
  Edit2,
  Send,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trash2,
  AlertCircle,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  Clock,
  ShieldCheck,
} from "lucide-react";
import {
  listJournalEntries,
  getJournalEntry,
  createJournalEntry,
  updateJournalEntry,
  submitJournalEntry,
  approveJournalEntry,
  postJournalEntry,
  rejectJournalEntry,
  reverseJournalEntry,
  listGLAccounts,
} from "@/lib/api/finance/glApi";
import type {
  JournalEntry,
  JournalStatus,
  JournalLine,
  GLAccount,
} from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { useConfirm } from "@/components/common/ConfirmProvider";
import { formatCurrencyAmount } from "@/utils/currencyFormat";

const STATUS_BADGES: Record<JournalStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-700 border-gray-200",
  SUBMITTED: "bg-blue-50 text-blue-700 border-blue-200",
  APPROVED: "bg-teal-50 text-teal-700 border-teal-200",
  POSTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  REVERSED: "bg-purple-50 text-purple-700 border-purple-200",
};

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const PAGE_SIZE = 20;

const emptyLine = (): JournalLine => ({
  accountId: "",
  description: "",
  debit: 0,
  credit: 0,
});

export default function JournalEntriesPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const requestConfirmation = useConfirm();

  const canView = isAdmin || hasAnyPermission(["ledger:journals:view", "finance.view"]);
  const canCreate = isAdmin || hasAnyPermission(["ledger:journals:create", "finance.manage"]);
  const canSubmit = isAdmin || hasAnyPermission(["ledger:journals:submit", "finance.manage"]);
  const canApprove = isAdmin || hasAnyPermission(["ledger:journals:approve", "finance.manage"]);
  const canPost = isAdmin || hasAnyPermission(["ledger:journals:post", "finance.manage"]);
  const canReject = isAdmin || hasAnyPermission(["ledger:journals:reject", "finance.manage"]);
  const canReverse = isAdmin || hasAnyPermission(["ledger:journals:reverse", "finance.manage"]);

  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<GLAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<JournalStatus | "ALL">("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Draft create/edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<JournalEntry | null>(null);
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<JournalLine[]>([emptyLine(), emptyLine()]);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  // Detail modal
  const [detailJournal, setDetailJournal] = useState<JournalEntry | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Reject / Reverse reason modal
  const [reasonModal, setReasonModal] = useState<{
    mode: "reject" | "reverse";
    journal: JournalEntry;
  } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [reversalDate, setReversalDate] = useState("");

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const loadJournals = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    setLoading(true);
    setError(null);
    try {
      const res = await listJournalEntries({
        search: search || undefined,
        status: statusFilter,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setJournals(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err: any) {
      setError(err?.message || "Failed to load journal entries");
    } finally {
      setLoading(false);
    }
  }, [canView, permissionsLoaded, search, statusFilter, startDate, endDate, page]);

  const loadAccounts = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    try {
      const res = await listGLAccounts({ status: "ACTIVE", page: 1, limit: 300 });
      setAccounts(res.items.filter((a) => a.allowManualPosting !== false));
    } catch {
      // Non-blocking
    }
  }, [canView, permissionsLoaded]);

  useEffect(() => {
    loadJournals();
  }, [loadJournals]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const totals = useMemo(() => {
    const debit = round2(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0));
    const credit = round2(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0));
    const diff = round2(debit - credit);
    const isBalanced = debit > 0 && credit > 0 && Math.abs(diff) < 0.005;
    return { debit, credit, diff, isBalanced };
  }, [lines]);

  if (permissionsLoaded && !canView) {
    return (
      <FinanceAccessDenied
        title="Journal Entries Restricted"
        message="You do not have permission to view General Ledger journal entries."
      />
    );
  }

  const openCreateModal = () => {
    setEditingJournal(null);
    setEntryDate(new Date().toISOString().slice(0, 10));
    setReference("");
    setDescription("");
    setLines([emptyLine(), emptyLine()]);
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditModal = async (j: JournalEntry) => {
    setEditingJournal(j);
    setEntryDate(j.entryDate ? j.entryDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setReference(j.reference ?? "");
    setDescription(j.description ?? "");
    setLines(
      j.lines && j.lines.length >= 2
        ? j.lines.map((l) => ({
            accountId: l.accountId,
            description: l.description ?? "",
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
          }))
        : [emptyLine(), emptyLine()]
    );
    setEditorError(null);
    setEditorOpen(true);
  };

  const openDetail = async (j: JournalEntry) => {
    setDetailJournal(j);
    setDetailLoading(true);
    try {
      const fresh = await getJournalEntry(j.id);
      setDetailJournal(fresh);
    } catch {
      // Keep row data if detail call fails
    } finally {
      setDetailLoading(false);
    }
  };

  const updateLine = (idx: number, patch: Partial<JournalLine>) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if (patch.debit !== undefined && Number(patch.debit) > 0) next.credit = 0;
        if (patch.credit !== undefined && Number(patch.credit) > 0) next.debit = 0;
        return next;
      })
    );
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError(null);

    if (!entryDate) {
      setEditorError("Entry date is required.");
      return;
    }
    if (!description.trim()) {
      setEditorError("Journal description is required.");
      return;
    }

    const cleanedLines = lines
      .filter((l) => l.accountId || Number(l.debit) > 0 || Number(l.credit) > 0)
      .map((l) => ({
        accountId: l.accountId,
        description: l.description?.trim() || undefined,
        debit: round2(Number(l.debit) || 0),
        credit: round2(Number(l.credit) || 0),
      }));

    if (cleanedLines.length < 2) {
      setEditorError("A journal entry requires at least 2 lines.");
      return;
    }
    if (cleanedLines.some((l) => !l.accountId)) {
      setEditorError("Every journal line must have an account selected.");
      return;
    }
    if (cleanedLines.some((l) => l.debit <= 0 && l.credit <= 0)) {
      setEditorError("Every journal line must have a positive debit or credit amount.");
      return;
    }

    setSavingDraft(true);
    try {
      const payload = {
        entryDate,
        reference: reference.trim() || undefined,
        description: description.trim(),
        lines: cleanedLines,
      };
      if (editingJournal) {
        await updateJournalEntry(editingJournal.id, payload);
        showToast("success", `Updated draft ${editingJournal.journalNumber}`);
      } else {
        const created = await createJournalEntry(payload);
        showToast("success", `Saved draft ${created.journalNumber}`);
      }
      setEditorOpen(false);
      loadJournals();
    } catch (err: any) {
      setEditorError(err?.message || "Failed to save journal draft.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (j: JournalEntry) => {
    setBusyId(j.id);
    try {
      await submitJournalEntry(j.id);
      showToast("success", `Submitted ${j.journalNumber} for approval.`);
      loadJournals();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to submit journal.");
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (j: JournalEntry) => {
    setBusyId(j.id);
    try {
      await approveJournalEntry(j.id);
      showToast("success", `Approved ${j.journalNumber} for posting.`);
      loadJournals();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to approve journal.");
    } finally {
      setBusyId(null);
    }
  };

  const handlePost = async (j: JournalEntry) => {
    const ok = await requestConfirmation({
      title: `Post Journal ${j.journalNumber}?`,
      message: `Posting updates General Ledger balances for ${formatCurrencyAmount(
        j.totalDebit,
        "INR"
      )}. This action cannot be edited afterwards.`,
      confirmText: "Post to Ledger",
      variant: "primary",
    });
    if (!ok) return;

    setBusyId(j.id);
    try {
      const idempotencyKey = `post-journal-${j.id}-${j.updatedAt || Date.now()}`;
      await postJournalEntry(j.id, idempotencyKey);
      showToast("success", `Posted ${j.journalNumber} to General Ledger.`);
      loadJournals();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to post journal.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReasonConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonModal) return;
    if (!reasonText.trim()) {
      showToast(
        "error",
        reasonModal.mode === "reject"
          ? "Please enter a rejection reason."
          : "Please enter a reversal reason."
      );
      return;
    }

    const target = reasonModal.journal;
    setBusyId(target.id);
    try {
      if (reasonModal.mode === "reject") {
        await rejectJournalEntry(target.id, reasonText.trim());
        showToast("success", `Rejected ${target.journalNumber}.`);
      } else {
        await reverseJournalEntry(
          target.id,
          reasonText.trim(),
          reversalDate || undefined
        );
        showToast("success", `Reversed ${target.journalNumber}.`);
      }
      setReasonModal(null);
      setReasonText("");
      setReversalDate("");
      loadJournals();
    } catch (err: any) {
      showToast("error", err?.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen space-y-6">
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
            <FileSpreadsheet size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Journal Entries</h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Create, validate, submit, post, and reverse double-entry General Ledger journals.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadJournals}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer"
            >
              <Plus size={16} />
              <span>New Journal Draft</span>
            </button>
          )}
        </div>
      </div>

      <FinanceSubNav />

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search journal number, reference, description..."
            className="w-full pl-10 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as JournalStatus | "ALL");
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white text-gray-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="POSTED">POSTED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="REVERSED">REVERSED</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white text-gray-700"
            title="Start Date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white text-gray-700"
            title="End Date"
          />
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadJournals}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                <th className="py-3.5 px-4">Journal #</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Description</th>
                <th className="py-3.5 px-4 text-right">Debit Total</th>
                <th className="py-3.5 px-4 text-right">Credit Total</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    Loading journal entries...
                  </td>
                </tr>
              ) : journals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    No journal entries found.
                  </td>
                </tr>
              ) : (
                journals.map((j) => {
                  const isBusy = busyId === j.id;
                  const allowEdit = canCreate && (j.status === "DRAFT" || j.status === "REJECTED");
                  const allowSubmit = canSubmit && (j.status === "DRAFT" || j.status === "REJECTED");
                  const allowApprove = canApprove && j.status === "SUBMITTED";
                  const allowPost =
                    canPost &&
                    (j.status === "APPROVED" || j.status === "SUBMITTED" || j.status === "DRAFT");
                  const allowReject = canReject && j.status === "SUBMITTED";
                  const allowReverse = canReverse && j.status === "POSTED" && !j.reversedById;

                  return (
                    <tr key={j.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-semibold text-gray-900">
                        {j.journalNumber}
                      </td>
                      <td className="py-3.5 px-4 text-gray-600 whitespace-nowrap">
                        {j.entryDate ? new Date(j.entryDate).toLocaleDateString("en-IN") : "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-gray-900">{j.description}</div>
                        {j.reference && (
                          <div className="text-xs text-gray-500">Ref: {j.reference}</div>
                        )}
                        {j.status === "REJECTED" && j.rejectionReason && (
                          <div className="text-xs text-rose-600 mt-0.5">
                            Rejected: {j.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-gray-900">
                        {formatCurrencyAmount(j.totalDebit, "INR")}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-gray-900">
                        {formatCurrencyAmount(j.totalCredit, "INR")}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            STATUS_BADGES[j.status] || "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {j.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(j)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            title="View Details & History"
                          >
                            <Eye size={15} />
                          </button>
                          {allowEdit && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditModal(j)}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                              title="Edit Draft"
                            >
                              <Edit2 size={15} />
                            </button>
                          )}
                          {allowSubmit && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSubmit(j)}
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                              title="Submit for Approval"
                            >
                              <Send size={15} />
                            </button>
                          )}
                          {allowApprove && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApprove(j)}
                              className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-50 cursor-pointer"
                              title="Approve Journal"
                            >
                              <ShieldCheck size={15} />
                            </button>
                          )}
                          {allowPost && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePost(j)}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                              title="Post to Ledger"
                            >
                              <CheckCircle2 size={15} />
                            </button>
                          )}
                          {allowReject && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setReasonText("");
                                setReasonModal({ mode: "reject", journal: j });
                              }}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Reject Journal"
                            >
                              <XCircle size={15} />
                            </button>
                          )}
                          {allowReverse && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setReasonText("");
                                setReversalDate("");
                                setReasonModal({ mode: "reverse", journal: j });
                              }}
                              className="p-1.5 rounded-lg text-purple-600 hover:bg-purple-50 cursor-pointer"
                              title="Reverse Posted Journal"
                            >
                              <RotateCcw size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
          <span>
            Page {page} of {totalPages} ({total} total journals)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Draft Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-4xl w-full p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {editingJournal
                    ? `Edit Journal Draft (${editingJournal.journalNumber})`
                    : "New Journal Entry Draft"}
                </h2>
                <p className="text-xs text-gray-500">
                  Saved as DRAFT. Debits must equal credits before submission and posting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {editorError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{editorError}</span>
              </div>
            )}

            <form onSubmit={handleSaveDraft} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Entry Date *
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. ADJ-2026-01"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Description *
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Monthly depreciation accrual"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
              </div>

              {/* Lines */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-semibold uppercase text-gray-500">
                        <th className="py-2.5 px-3">Account *</th>
                        <th className="py-2.5 px-3">Line Description</th>
                        <th className="py-2.5 px-3 text-right w-36">Debit</th>
                        <th className="py-2.5 px-3 text-right w-36">Credit</th>
                        <th className="py-2.5 px-3 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {lines.map((line, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <select
                              value={line.accountId}
                              onChange={(e) => updateLine(idx, { accountId: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg bg-white"
                            >
                              <option value="">Select account...</option>
                              {accounts.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.code} - {a.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={line.description ?? ""}
                              onChange={(e) => updateLine(idx, { description: e.target.value })}
                              placeholder="Line memo..."
                              className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.debit || ""}
                              onChange={(e) =>
                                updateLine(idx, { debit: parseFloat(e.target.value) || 0 })
                              }
                              placeholder="0.00"
                              className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg text-right font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.credit || ""}
                              onChange={(e) =>
                                updateLine(idx, { credit: parseFloat(e.target.value) || 0 })
                              }
                              placeholder="0.00"
                              className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg text-right font-mono"
                            />
                          </td>
                          <td className="p-2 text-center">
                            {lines.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLines((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-gray-400 hover:text-rose-600 cursor-pointer"
                                title="Remove line"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setLines((prev) => [...prev, emptyLine()])}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Add Line</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                    <span>
                      Debit: <strong>{formatCurrencyAmount(totals.debit, "INR")}</strong>
                    </span>
                    <span>
                      Credit: <strong>{formatCurrencyAmount(totals.credit, "INR")}</strong>
                    </span>
                    {totals.isBalanced ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-sans font-semibold">
                        <CheckCircle2 size={13} /> Balanced
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-sans font-semibold">
                        <AlertTriangle size={13} /> Unbalanced (Diff:{" "}
                        {formatCurrencyAmount(Math.abs(totals.diff), "INR")})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDraft}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {savingDraft ? "Saving..." : "Save Draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & History Modal */}
      {detailJournal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-3xl w-full p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-blue-600">
                    {detailJournal.journalNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      STATUS_BADGES[detailJournal.status]
                    }`}
                  >
                    {detailJournal.status}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-gray-900 mt-0.5">
                  {detailJournal.description}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailJournal(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {detailJournal.rejectionReason && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                <strong>Rejection Reason:</strong> {detailJournal.rejectionReason}
              </div>
            )}

            {detailLoading ? (
              <p className="text-sm text-gray-500">Loading journal details...</p>
            ) : (
              <>
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-200">
                      <tr>
                        <th className="py-2.5 px-3">Account</th>
                        <th className="py-2.5 px-3">Description</th>
                        <th className="py-2.5 px-3 text-right">Debit</th>
                        <th className="py-2.5 px-3 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(detailJournal.lines || []).map((l, idx) => (
                        <tr key={l.id || idx}>
                          <td className="py-2.5 px-3 font-medium text-gray-900">
                            {l.accountCode ? `${l.accountCode} - ${l.accountName}` : l.accountId}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600">{l.description || "—"}</td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {l.debit > 0 ? formatCurrencyAmount(l.debit, "INR") : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {l.credit > 0 ? formatCurrencyAmount(l.credit, "INR") : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {detailJournal.history && detailJournal.history.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Audit History
                    </h3>
                    <div className="space-y-2">
                      {detailJournal.history.map((h, i) => (
                        <div
                          key={h.id || i}
                          className="flex items-start justify-between gap-3 text-xs bg-gray-50 rounded-xl p-3"
                        >
                          <div className="flex items-start gap-2">
                            <Clock size={14} className="text-gray-400 mt-0.5" />
                            <div>
                              <span className="font-semibold text-gray-900">{h.action}</span>
                              {h.actorName && (
                                <span className="text-gray-600"> by {h.actorName}</span>
                              )}
                              {h.reason && (
                                <div className="text-gray-600 mt-0.5">Note: {h.reason}</div>
                              )}
                            </div>
                          </div>
                          <span className="text-gray-400 whitespace-nowrap">
                            {new Date(h.timestamp).toLocaleString("en-IN")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDetailJournal(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject / Reverse Reason Modal */}
      {reasonModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">
              {reasonModal.mode === "reject"
                ? `Reject ${reasonModal.journal.journalNumber}`
                : `Reverse ${reasonModal.journal.journalNumber}`}
            </h2>
            <form onSubmit={handleReasonConfirm} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {reasonModal.mode === "reject" ? "Rejection Reason *" : "Reversal Reason *"}
                </label>
                <textarea
                  rows={3}
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="Provide reason..."
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                  required
                />
              </div>
              {reasonModal.mode === "reverse" && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Reversal Date (optional)
                  </label>
                  <input
                    type="date"
                    value={reversalDate}
                    onChange={(e) => setReversalDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReasonModal(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {reasonModal.mode === "reject" ? "Confirm Reject" : "Confirm Reverse"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
