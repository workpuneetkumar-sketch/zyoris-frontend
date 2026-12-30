"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  Eye,
  X,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  BookMarked,
  Lock,
  Sparkles,
} from "lucide-react";
import {
  listGLAccounts,
  getGLAccount,
  createGLAccount,
  updateGLAccount,
  deleteGLAccount,
  seedDefaultGLAccounts,
} from "@/lib/api/finance/glApi";
import type {
  GLAccount,
  AccountType,
  AccountStatus,
  CreateGLAccountInput,
} from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { useConfirm } from "@/components/common/ConfirmProvider";
import { formatCurrencyAmount } from "@/utils/currencyFormat";

const ACCOUNT_TYPES: AccountType[] = [
  "ASSET",
  "LIABILITY",
  "EQUITY",
  "REVENUE",
  "EXPENSE",
];

const TYPE_BADGES: Record<AccountType, string> = {
  ASSET: "bg-blue-50 text-blue-700 border-blue-200",
  LIABILITY: "bg-amber-50 text-amber-700 border-amber-200",
  EQUITY: "bg-purple-50 text-purple-700 border-purple-200",
  REVENUE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  EXPENSE: "bg-rose-50 text-rose-700 border-rose-200",
};

const PAGE_SIZE = 20;

export default function ChartOfAccountsPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const requestConfirmation = useConfirm();

  const canView = isAdmin || hasAnyPermission(["ledger:accounts:view", "finance.view"]);
  const canCreate = isAdmin || hasAnyPermission(["ledger:accounts:create", "ledger:accounts:manage", "finance.manage"]);
  const canUpdate = isAdmin || hasAnyPermission(["ledger:accounts:update", "ledger:accounts:manage", "finance.manage"]);
  const canManage = isAdmin || hasAnyPermission(["ledger:accounts:manage", "finance.manage"]);
  const [seeding, setSeeding] = useState(false);

  const [accounts, setAccounts] = useState<GLAccount[]>([]);
  const [parentOptions, setParentOptions] = useState<GLAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<AccountType | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<AccountStatus | "ALL">("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<GLAccount | null>(null);
  const [detailAccount, setDetailAccount] = useState<GLAccount | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [formState, setFormState] = useState<CreateGLAccountInput>({
    code: "",
    name: "",
    type: "ASSET",
    category: "",
    parentAccountId: null,
    description: "",
    allowManualPosting: true,
    status: "ACTIVE",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const loadAccounts = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    setLoading(true);
    setError(null);
    try {
      const res = await listGLAccounts({
        search: search || undefined,
        type: typeFilter,
        status: statusFilter,
        page,
        limit: PAGE_SIZE,
      });
      setAccounts(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err: any) {
      setError(err?.message || "Failed to load Chart of Accounts");
    } finally {
      setLoading(false);
    }
  }, [canView, permissionsLoaded, search, typeFilter, statusFilter, page]);

  const loadParentOptions = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    try {
      const res = await listGLAccounts({ page: 1, limit: 200 });
      setParentOptions(res.items);
    } catch {
      // Non-blocking: parent list is optional
    }
  }, [canView, permissionsLoaded]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    loadParentOptions();
  }, [loadParentOptions]);

  if (permissionsLoaded && !canView) {
    return (
      <FinanceAccessDenied
        title="Chart of Accounts Restricted"
        message="You do not have permission to view the Chart of Accounts."
      />
    );
  }

  const openCreateModal = () => {
    setEditingAccount(null);
    setFormState({
      code: "",
      name: "",
      type: "ASSET",
      category: "",
      parentAccountId: null,
      description: "",
      allowManualPosting: true,
      status: "ACTIVE",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (acc: GLAccount) => {
    setEditingAccount(acc);
    setFormState({
      code: acc.code,
      name: acc.name,
      type: acc.type,
      category: acc.category ?? "",
      parentAccountId: acc.parentAccountId ?? null,
      description: acc.description ?? "",
      allowManualPosting: acc.allowManualPosting ?? true,
      status: acc.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openDetailModal = async (acc: GLAccount) => {
    setDetailAccount(acc);
    setDetailLoading(true);
    try {
      const fresh = await getGLAccount(acc.id);
      setDetailAccount(fresh);
    } catch {
      // Keep existing row data if detail fetch fails
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formState.code.trim()) {
      setFormError("Account code is required.");
      return;
    }
    if (!formState.name.trim()) {
      setFormError("Account name is required.");
      return;
    }

    const payload: CreateGLAccountInput = {
      code: formState.code.trim().toUpperCase(),
      name: formState.name.trim(),
      type: formState.type,
      category: formState.category?.trim() || undefined,
      parentAccountId: formState.parentAccountId || null,
      description: formState.description?.trim() || undefined,
      allowManualPosting: formState.allowManualPosting,
      status: formState.status,
    };

    setSubmitting(true);
    try {
      if (editingAccount) {
        const { code: _immutableCode, ...updatePayload } = payload;
        const updated = await updateGLAccount(editingAccount.id, updatePayload);
        setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        showToast("success", `Updated account ${updated.code} - ${updated.name} (${updated.type})`);
      } else {
        await createGLAccount(payload);
        showToast("success", `Created account ${payload.code} - ${payload.name}`);
      }
      setModalOpen(false);
      await Promise.all([loadAccounts(), loadParentOptions()]);
    } catch (err: any) {
      setFormError(err?.message || "Failed to save account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (acc: GLAccount) => {
    if (acc.isSystem) {
      showToast("error", "System accounts cannot be deleted.");
      return;
    }
    if ((acc.transactionCount ?? 0) > 0) {
      showToast(
        "error",
        "Cannot delete an account that already has posted transactions. Set it to Inactive instead."
      );
      return;
    }

    const confirmed = await requestConfirmation({
      title: `Delete Account ${acc.code}?`,
      message: `Are you sure you want to delete "${acc.code} - ${acc.name}"? This cannot be undone.`,
      confirmText: "Delete Account",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteGLAccount(acc.id);
      showToast("success", `Deleted account ${acc.code}`);
      loadAccounts();
      loadParentOptions();
    } catch (err: any) {
      showToast("error", err?.message || "Unable to delete account.");
    }
  };

  const handleSeedDefault = async () => {
    setSeeding(true);
    try {
      const res = await seedDefaultGLAccounts();
      showToast("success", res.message || "Default Chart of Accounts seeded.");
      loadAccounts();
      loadParentOptions();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to seed default accounts.");
    } finally {
      setSeeding(false);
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
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <BookOpen size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Chart of Accounts</h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Organize assets, liabilities, equity, revenue, and expense accounts for General Ledger posting.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAccounts}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={handleSeedDefault}
              disabled={seeding || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <Sparkles size={15} />
              <span>{seeding ? "Seeding..." : "Seed Default COA"}</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus size={16} />
              <span>New Account</span>
            </button>
          )}
        </div>
      </div>

      <FinanceSubNav />

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by code, name, or category..."
            className="w-full pl-10 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as AccountType | "ALL");
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="ALL">All Types</option>
            {ACCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as AccountStatus | "ALL");
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadAccounts}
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
                <th className="py-3.5 px-4">Code</th>
                <th className="py-3.5 px-4">Account Name</th>
                <th className="py-3.5 px-4">Type / Category</th>
                <th className="py-3.5 px-4">Parent Account</th>
                <th className="py-3.5 px-4 text-right">Balance</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    Loading Chart of Accounts...
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    No accounts found. {canManage ? 'Click "New Account" to add one.' : ""}
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => {
                  const usedInTxns = (acc.transactionCount ?? 0) > 0;
                  return (
                    <tr key={acc.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-semibold text-gray-900">
                        <div className="flex items-center gap-1.5">
                          <span>{acc.code}</span>
                          {acc.isSystem && (
                            <span title="System account">
                              <Lock size={12} className="text-gray-400" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-gray-900">{acc.name}</div>
                        {acc.description && (
                          <div className="text-xs text-gray-500 truncate max-w-xs">{acc.description}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              TYPE_BADGES[acc.type] || "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {acc.type}
                          </span>
                          {acc.category && (
                            <span className="text-xs text-gray-500">{acc.category}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-gray-600">
                        {acc.parentAccount
                          ? `${acc.parentAccount.code} - ${acc.parentAccount.name}`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-gray-900">
                        {acc.currentBalance !== undefined
                          ? formatCurrencyAmount(acc.currentBalance, "INR")
                          : "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            acc.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-gray-100 text-gray-600 border border-gray-200"
                          }`}
                        >
                          {acc.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(acc)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            title="Account Details"
                          >
                            <Eye size={15} />
                          </button>
                          <Link
                            href={`/finance/ledger?accountId=${encodeURIComponent(acc.id)}`}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="View Account Ledger"
                          >
                            <BookMarked size={15} />
                          </Link>
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(acc)}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                              title="Edit Account"
                            >
                              <Edit2 size={15} />
                            </button>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDelete(acc)}
                              disabled={acc.isSystem || usedInTxns}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              title={
                                acc.isSystem
                                  ? "System account cannot be deleted"
                                  : usedInTxns
                                  ? "Account has transactions; set Inactive instead"
                                  : "Delete Account"
                              }
                            >
                              <Trash2 size={15} />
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
            Showing page {page} of {totalPages} ({total} total accounts)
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                {editingAccount ? `Edit Account (${editingAccount.code})` : "Create GL Account"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Account Code *
                  </label>
                  <input
                    type="text"
                    value={formState.code}
                    disabled={Boolean(editingAccount)}
                    onChange={(e) => setFormState({ ...formState, code: e.target.value })}
                    placeholder="e.g. 1010"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl font-mono disabled:bg-gray-50 disabled:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                  {editingAccount && (
                    <p className="text-[11px] text-gray-400 mt-1">
                      Account code cannot be changed after creation.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Account Type *
                  </label>
                  <select
                    value={formState.type}
                    onChange={(e) =>
                      setFormState({ ...formState, type: e.target.value as AccountType })
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  {editingAccount && (
                    <p className="text-[11px] text-gray-400 mt-1">
                      {editingAccount.isSystem
                        ? "System account type cannot be changed."
                        : (editingAccount.transactionCount ?? 0) > 0
                          ? "Used in journal lines; type change will be rejected."
                          : "Allowed only if unused, unmapped in GL Settings, and not linked to a bank account."}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  placeholder="e.g. HDFC Operating Bank Account"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Category / Sub-type
                  </label>
                  <input
                    type="text"
                    value={formState.category ?? ""}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                    placeholder="e.g. Cash & Bank"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Parent Account
                  </label>
                  <select
                    value={formState.parentAccountId ?? ""}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        parentAccountId: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">None (Top-level)</option>
                    {parentOptions
                      .filter((p) => p.id !== editingAccount?.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} - {p.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({ ...formState, status: e.target.value as AccountStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.allowManualPosting ?? true}
                      onChange={(e) =>
                        setFormState({ ...formState, allowManualPosting: e.target.checked })
                      }
                      className="rounded border-gray-300 text-blue-600"
                    />
                    <span>Allow manual journal posting</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formState.description ?? ""}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  placeholder="Optional usage notes..."
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Saving..." : editingAccount ? "Save Changes" : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Detail Modal */}
      {detailAccount && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-semibold text-blue-600">
                  {detailAccount.code}
                </span>
                <h2 className="text-lg font-bold text-gray-900">{detailAccount.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailAccount(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {detailLoading ? (
              <p className="text-sm text-gray-500 py-4">Loading latest details...</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-sm bg-gray-50 rounded-xl p-4">
                <div>
                  <span className="text-xs text-gray-500 block">Type</span>
                  <span className="font-semibold text-gray-900">{detailAccount.type}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Status</span>
                  <span className="font-semibold text-gray-900">{detailAccount.status}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Category</span>
                  <span className="font-medium text-gray-800">{detailAccount.category || "—"}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Current Balance</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {detailAccount.currentBalance !== undefined
                      ? formatCurrencyAmount(detailAccount.currentBalance, "INR")
                      : "—"}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs text-gray-500 block">Parent Account</span>
                  <span className="font-medium text-gray-800">
                    {detailAccount.parentAccount
                      ? `${detailAccount.parentAccount.code} - ${detailAccount.parentAccount.name}`
                      : "None"}
                  </span>
                </div>
                {detailAccount.description && (
                  <div className="col-span-2">
                    <span className="text-xs text-gray-500 block">Description</span>
                    <span className="text-gray-700">{detailAccount.description}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Link
                href={`/finance/ledger?accountId=${encodeURIComponent(detailAccount.id)}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-sm font-semibold"
              >
                <BookMarked size={15} />
                <span>Open Account Ledger</span>
              </Link>
              <button
                type="button"
                onClick={() => setDetailAccount(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
