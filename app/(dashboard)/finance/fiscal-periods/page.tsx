"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarRange,
  Plus,
  RefreshCw,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  X,
  Edit2,
} from "lucide-react";
import {
  listFiscalYears,
  createFiscalYear,
  updateFiscalYear,
  listAccountingPeriods,
  generateAccountingPeriods,
  closeAccountingPeriod,
  reopenAccountingPeriod,
  lockAccountingPeriod,
} from "@/lib/api/finance/glApi";
import type {
  FiscalYear,
  AccountingPeriod,
  AccountingPeriodStatus,
} from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { useConfirm } from "@/components/common/ConfirmProvider";

const PERIOD_BADGES: Record<AccountingPeriodStatus, string> = {
  OPEN: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CLOSED: "bg-amber-50 text-amber-700 border-amber-200",
  LOCKED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function FiscalPeriodsPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const requestConfirmation = useConfirm();

  const canView = isAdmin || hasAnyPermission(["ledger:periods:view", "finance.view"]);
  const canCreate = isAdmin || hasAnyPermission(["ledger:periods:create", "finance.manage"]);
  const canClose = isAdmin || hasAnyPermission(["ledger:periods:close", "finance.manage"]);
  const canReopen = isAdmin || hasAnyPermission(["ledger:periods:reopen", "finance.manage"]);
  const [generatingPeriods, setGeneratingPeriods] = useState(false);

  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [selectedFyId, setSelectedFyId] = useState<string>("");
  const [periods, setPeriods] = useState<AccountingPeriod[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [busyPeriodId, setBusyPeriodId] = useState<string | null>(null);

  // Fiscal Year create/edit modal
  const [fyModalOpen, setFyModalOpen] = useState(false);
  const [editingFy, setEditingFy] = useState<FiscalYear | null>(null);
  const [fyName, setFyName] = useState("");
  const [fyStart, setFyStart] = useState("");
  const [fyEnd, setFyEnd] = useState("");
  const [autoGeneratePeriods, setAutoGeneratePeriods] = useState(true);
  const [savingFy, setSavingFy] = useState(false);
  const [fyError, setFyError] = useState<string | null>(null);

  // Period close/lock reason modal
  const [reasonModal, setReasonModal] = useState<{
    mode: "close" | "lock";
    period: AccountingPeriod;
  } | null>(null);
  const [lockReason, setLockReason] = useState("");

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    setLoading(true);
    setError(null);
    try {
      const years = await listFiscalYears();
      setFiscalYears(years);
      const activeId =
        selectedFyId && years.some((y) => y.id === selectedFyId)
          ? selectedFyId
          : years[0]?.id ?? "";
      setSelectedFyId(activeId);
      if (activeId) {
        const periodList = await listAccountingPeriods(activeId);
        setPeriods(periodList);
      } else {
        setPeriods([]);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load fiscal years and accounting periods");
    } finally {
      setLoading(false);
    }
  }, [canView, permissionsLoaded, selectedFyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectFy = async (fyId: string) => {
    setSelectedFyId(fyId);
    try {
      const periodList = await listAccountingPeriods(fyId);
      setPeriods(periodList);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to load periods for fiscal year");
    }
  };

  if (permissionsLoaded && !canView) {
    return (
      <FinanceAccessDenied
        title="Fiscal Years & Periods Restricted"
        message="You do not have permission to view fiscal years and accounting periods."
      />
    );
  }

  const openCreateFy = () => {
    setEditingFy(null);
    setFyName("");
    setFyStart("");
    setFyEnd("");
    setAutoGeneratePeriods(true);
    setFyError(null);
    setFyModalOpen(true);
  };

  const openEditFy = (fy: FiscalYear) => {
    setEditingFy(fy);
    setFyName(fy.name);
    setFyStart(fy.startDate.slice(0, 10));
    setFyEnd(fy.endDate.slice(0, 10));
    setFyError(null);
    setFyModalOpen(true);
  };

  const handleSaveFy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFyError(null);
    if (!fyName.trim() || !fyStart || !fyEnd) {
      setFyError("Fiscal year name, start date, and end date are required.");
      return;
    }
    if (fyStart >= fyEnd) {
      setFyError("End date must be after start date.");
      return;
    }

    setSavingFy(true);
    try {
      if (editingFy) {
        await updateFiscalYear(editingFy.id, {
          name: fyName.trim(),
          startDate: fyStart,
          endDate: fyEnd,
        });
        showToast("success", `Updated fiscal year ${fyName.trim()}`);
      } else {
        const created = await createFiscalYear({
          name: fyName.trim(),
          startDate: fyStart,
          endDate: fyEnd,
          autoGeneratePeriods,
        });
        setSelectedFyId(created.id);
        showToast("success", `Created fiscal year ${created.name}`);
      }
      setFyModalOpen(false);
      loadData();
    } catch (err: any) {
      setFyError(err?.message || "Failed to save fiscal year.");
    } finally {
      setSavingFy(false);
    }
  };

  const handleGeneratePeriods = async () => {
    if (!selectedFyId) return;
    setGeneratingPeriods(true);
    try {
      const generated = await generateAccountingPeriods(selectedFyId);
      setPeriods(generated);
      showToast("success", "Monthly accounting periods generated.");
    } catch (err: any) {
      showToast("error", err?.message || "Failed to generate periods.");
    } finally {
      setGeneratingPeriods(false);
    }
  };

  const handleCloseFiscalYear = async (fy: FiscalYear) => {
    const ok = await requestConfirmation({
      title: `Close Fiscal Year "${fy.name}"?`,
      message: "All periods in this fiscal year must already be closed or locked.",
      confirmText: "Close Fiscal Year",
      variant: "warning",
    });
    if (!ok) return;

    try {
      await updateFiscalYear(fy.id, { isClosed: true });
      showToast("success", `Closed fiscal year ${fy.name}`);
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to close fiscal year.");
    }
  };

  const handleReopen = async (period: AccountingPeriod) => {
    const ok = await requestConfirmation({
      title: `Reopen Period "${period.name}"?`,
      message: "Reopening allows authorized users to post journal entries into this period again.",
      confirmText: "Reopen Period",
      variant: "primary",
    });
    if (!ok) return;

    setBusyPeriodId(period.id);
    try {
      await reopenAccountingPeriod(period.id);
      showToast("success", `Reopened period ${period.name}`);
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to reopen period.");
    } finally {
      setBusyPeriodId(null);
    }
  };

  const handlePeriodAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonModal) return;
    const { mode, period } = reasonModal;

    setBusyPeriodId(period.id);
    try {
      if (mode === "close") {
        await closeAccountingPeriod(period.id, lockReason.trim() || undefined);
        showToast("success", `Closed period ${period.name}`);
      } else {
        await lockAccountingPeriod(period.id, lockReason.trim() || undefined);
        showToast("success", `Locked period ${period.name}`);
      }
      setReasonModal(null);
      setLockReason("");
      loadData();
    } catch (err: any) {
      showToast("error", err?.message || "Period action failed.");
    } finally {
      setBusyPeriodId(null);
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
            <CalendarRange size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
              Fiscal Years & Accounting Periods
            </h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Control open, closed, and locked posting windows across your fiscal calendar.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateFy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer"
            >
              <Plus size={16} />
              <span>New Fiscal Year</span>
            </button>
          )}
        </div>
      </div>

      <FinanceSubNav />

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Fiscal Years List */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
          <h2 className="text-sm font-bold text-gray-900">Fiscal Years</h2>
          {loading ? (
            <p className="text-xs text-gray-500 py-4">Loading fiscal years...</p>
          ) : fiscalYears.length === 0 ? (
            <p className="text-xs text-gray-500 py-4">No fiscal years configured yet.</p>
          ) : (
            <div className="space-y-2">
              {fiscalYears.map((fy) => {
                const selected = fy.id === selectedFyId;
                return (
                  <div
                    key={fy.id}
                    onClick={() => handleSelectFy(fy.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      selected
                        ? "border-blue-500 bg-blue-50/40"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-gray-900">{fy.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            fy.status === "OPEN"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {fy.status}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {new Date(fy.startDate).toLocaleDateString("en-IN")} –{" "}
                        {new Date(fy.endDate).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    {canClose && fy.status === "OPEN" && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditFy(fy);
                          }}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                          title="Edit Fiscal Year"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseFiscalYear(fy);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 cursor-pointer"
                          title="Close Fiscal Year"
                        >
                          Close FY
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Accounting Periods Table */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Accounting Periods</h2>
              <p className="text-xs text-gray-500">
                Closed and locked periods block journal posting on the server.
              </p>
            </div>
            {canCreate && selectedFyId && (
              <button
                type="button"
                onClick={handleGeneratePeriods}
                disabled={generatingPeriods}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Plus size={14} />
                <span>{generatingPeriods ? "Generating..." : "Generate Monthly Periods"}</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4">Date Range</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Lock / Close Reason</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {periods.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-gray-500 text-xs">
                      Select a fiscal year to view its accounting periods.
                    </td>
                  </tr>
                ) : (
                  periods.map((p) => {
                    const isBusy = busyPeriodId === p.id;
                    return (
                      <tr key={p.id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 font-semibold text-gray-900">{p.name}</td>
                        <td className="py-3 px-4 text-xs text-gray-600 whitespace-nowrap">
                          {new Date(p.startDate).toLocaleDateString("en-IN")} –{" "}
                          {new Date(p.endDate).toLocaleDateString("en-IN")}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                              PERIOD_BADGES[p.status]
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-gray-600">
                          {p.lockReason || "—"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {p.status === "OPEN" && canClose && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setLockReason("");
                                    setReasonModal({ mode: "close", period: p });
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setLockReason("");
                                    setReasonModal({ mode: "lock", period: p });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                                >
                                  <Lock size={12} /> Lock
                                </button>
                              </>
                            )}
                            {p.status === "CLOSED" && (
                              <>
                                {canReopen && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleReopen(p)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                                  >
                                    <Unlock size={12} /> Reopen
                                  </button>
                                )}
                                {canClose && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setLockReason("");
                                      setReasonModal({ mode: "lock", period: p });
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                                  >
                                    <Lock size={12} /> Lock
                                  </button>
                                )}
                              </>
                            )}
                            {p.status === "LOCKED" && (
                              <span className="text-[11px] text-gray-400 font-medium">
                                Locked
                              </span>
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
        </div>
      </div>

      {/* Create/Edit Fiscal Year Modal */}
      {fyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                {editingFy ? "Edit Fiscal Year" : "New Fiscal Year"}
              </h2>
              <button
                type="button"
                onClick={() => setFyModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            {fyError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {fyError}
              </div>
            )}
            <form onSubmit={handleSaveFy} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={fyName}
                  onChange={(e) => setFyName(e.target.value)}
                  placeholder="e.g. FY 2026-27"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={fyStart}
                    onChange={(e) => setFyStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    End Date *
                  </label>
                  <input
                    type="date"
                    value={fyEnd}
                    onChange={(e) => setFyEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
              </div>
              {!editingFy && (
                <label className="inline-flex items-center gap-2 text-xs text-gray-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoGeneratePeriods}
                    onChange={(e) => setAutoGeneratePeriods(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span>Auto-generate monthly accounting periods</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFyModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFy}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {savingFy ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Close / Lock Reason Modal */}
      {reasonModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">
              {reasonModal.mode === "close"
                ? `Close Period "${reasonModal.period.name}"`
                : `Lock Period "${reasonModal.period.name}"`}
            </h2>
            <form onSubmit={handlePeriodAction} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Reason / Audit Note
                </label>
                <textarea
                  rows={3}
                  value={lockReason}
                  onChange={(e) => setLockReason(e.target.value)}
                  placeholder="e.g. Month-end books closed after reconciliation"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                />
              </div>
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
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
