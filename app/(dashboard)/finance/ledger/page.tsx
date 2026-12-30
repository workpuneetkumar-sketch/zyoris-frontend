"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookMarked,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Search,
  Download,
} from "lucide-react";
import { fetchAccountLedger, listGLAccounts } from "@/lib/api/finance/glApi";
import { exportFinancialReport } from "@/lib/api/finance/glReportsApi";
import type { ReportExportFormat } from "@/lib/api/types/glReports";
import type { AccountLedgerResponse, GLAccount } from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { formatCurrencyAmount } from "@/utils/currencyFormat";

const PAGE_SIZE = 25;

function AccountLedgerContent() {
  const searchParams = useSearchParams();
  const initialAccountId = searchParams.get("accountId") || "";

  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const canView = isAdmin || hasAnyPermission(["ledger:accounts:view", "finance.view"]);
  const canExport =
    isAdmin ||
    (hasAnyPermission(["reports.export"]) && hasAnyPermission(["ledger:accounts:view"]));
  const [exporting, setExporting] = useState(false);

  const [accounts, setAccounts] = useState<GLAccount[]>([]);
  const [accountId, setAccountId] = useState(initialAccountId);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const [ledger, setLedger] = useState<AccountLedgerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (permissionsLoaded && !canView) return;
    listGLAccounts({ page: 1, limit: 300 })
      .then((res) => {
        setAccounts(res.items);
        if (!accountId && res.items.length > 0) {
          setAccountId(res.items[0].id);
        }
      })
      .catch(() => {
        // Handled when ledger loads or shows empty accounts
      });
  }, [canView, permissionsLoaded, accountId]);

  const loadLedger = useCallback(async () => {
    if ((permissionsLoaded && !canView) || !accountId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAccountLedger({
        accountId,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setLedger(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load account ledger");
      setLedger(null);
    } finally {
      setLoading(false);
    }
  }, [canView, permissionsLoaded, accountId, startDate, endDate, page]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  if (permissionsLoaded && !canView) {
    return (
      <FinanceAccessDenied
        title="Account Ledger Restricted"
        message="You do not have permission to view General Ledger account statements."
      />
    );
  }

  const handleExport = async (format: ReportExportFormat) => {
    if (!accountId) return;
    setExporting(true);
    setError(null);
    try {
      const { blob, filename } = await exportFinancialReport({
        report: "ACCOUNT_LEDGER",
        format,
        accountId,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || "Failed to export account ledger");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <BookMarked size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Account Ledger</h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Inspect opening balance, posted journal lines, and closing balance for any GL account.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canExport && accountId && (
            <div className="flex items-center gap-1.5">
              {(["csv", "xlsx", "pdf"] as ReportExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport(fmt)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer disabled:opacity-50"
                >
                  <Download size={13} />
                  <span>{fmt.toUpperCase()}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={loadLedger}
            disabled={loading || !accountId}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <FinanceSubNav />

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            GL Account
          </label>
          <select
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white text-gray-800"
          >
            <option value="">Select an account...</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} - {a.name} ({a.type})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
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
            onClick={loadLedger}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Server-computed Balance Summary */}
      {ledger && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
            <span className="text-xs font-medium text-gray-500">Opening Balance</span>
            <p className="text-xl font-bold font-mono text-gray-900 mt-1">
              {formatCurrencyAmount(ledger.openingBalance, "INR")}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
            <span className="text-xs font-medium text-gray-500">Period Debits</span>
            <p className="text-xl font-bold font-mono text-emerald-700 mt-1">
              {formatCurrencyAmount(ledger.totalDebit, "INR")}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs">
            <span className="text-xs font-medium text-gray-500">Period Credits</span>
            <p className="text-xl font-bold font-mono text-rose-700 mt-1">
              {formatCurrencyAmount(ledger.totalCredit, "INR")}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-blue-100 p-4 shadow-xs">
            <span className="text-xs font-medium text-blue-600">Closing Balance</span>
            <p className="text-xl font-bold font-mono text-gray-900 mt-1">
              {formatCurrencyAmount(ledger.closingBalance, "INR")}
            </p>
          </div>
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Journal #</th>
                <th className="py-3.5 px-4">Reference</th>
                <th className="py-3.5 px-4">Description</th>
                <th className="py-3.5 px-4 text-right">Debit</th>
                <th className="py-3.5 px-4 text-right">Credit</th>
                <th className="py-3.5 px-4 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {!accountId ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    <div className="flex flex-col items-center gap-2">
                      <Search size={20} className="text-gray-400" />
                      <span>Select a GL account above to view its ledger.</span>
                    </div>
                  </td>
                </tr>
              ) : loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    Loading account ledger...
                  </td>
                </tr>
              ) : !ledger || ledger.entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-500">
                    No posted ledger entries found for the selected criteria.
                  </td>
                </tr>
              ) : (
                ledger.entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                      {new Date(entry.entryDate).toLocaleDateString("en-IN")}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-blue-600">
                      {entry.journalNumber}
                    </td>
                    <td className="py-3 px-4 text-gray-600">{entry.reference || "—"}</td>
                    <td className="py-3 px-4 text-gray-900">{entry.description}</td>
                    <td className="py-3 px-4 text-right font-mono">
                      {entry.debit > 0 ? formatCurrencyAmount(entry.debit, "INR") : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      {entry.credit > 0 ? formatCurrencyAmount(entry.credit, "INR") : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-gray-900">
                      {formatCurrencyAmount(entry.runningBalance, "INR")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {ledger && (
          <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
            <span>
              Page {ledger.page} of {ledger.totalPages} ({ledger.total} entries)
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
                disabled={page >= ledger.totalPages}
                onClick={() => setPage((p) => Math.min(ledger.totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AccountLedgerPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading ledger...</div>}>
      <AccountLedgerContent />
    </Suspense>
  );
}
