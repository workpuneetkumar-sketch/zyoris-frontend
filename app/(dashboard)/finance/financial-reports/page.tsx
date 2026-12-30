"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  RefreshCw,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Scale,
  TrendingUp,
  Landmark,
} from "lucide-react";
import {
  fetchTrialBalance,
  fetchGlPnL,
  fetchBalanceSheet,
  exportFinancialReport,
  normalizeFrontendLedgerUrl,
} from "@/lib/api/finance/glReportsApi";
import { listFiscalYears, listAccountingPeriods } from "@/lib/api/finance/glApi";
import type {
  BalanceSheetResponse,
  GlPnLResponse,
  ReportExportFormat,
  TrialBalanceResponse,
} from "@/lib/api/types/glReports";
import type { AccountingPeriod, FiscalYear } from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { formatCurrencyAmount } from "@/utils/currencyFormat";

type ReportTab = "trial-balance" | "gl-pnl" | "balance-sheet";

export default function FinancialReportsPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const canView = isAdmin || hasAnyPermission(["reports.view", "finance.view"]);
  const canExport = isAdmin || hasAnyPermission(["reports.export"]);

  const [tab, setTab] = useState<ReportTab>("trial-balance");

  // Filters
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [periods, setPeriods] = useState<AccountingPeriod[]>([]);
  const [fiscalYearId, setFiscalYearId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [includeZeroBalances, setIncludeZeroBalances] = useState(false);
  const [compareStartDate, setCompareStartDate] = useState("");
  const [compareEndDate, setCompareEndDate] = useState("");

  // Data
  const [trialBalance, setTrialBalance] = useState<TrialBalanceResponse | null>(null);
  const [pnl, setPnl] = useState<GlPnLResponse | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (permissionsLoaded && !canView) return;
    listFiscalYears()
      .then((yrs) => setFiscalYears(yrs))
      .catch(() => {});
  }, [canView, permissionsLoaded]);

  useEffect(() => {
    if (!fiscalYearId) {
      setPeriods([]);
      setPeriodId("");
      return;
    }
    listAccountingPeriods(fiscalYearId)
      .then((p) => setPeriods(p))
      .catch(() => {});
  }, [fiscalYearId]);

  const loadReport = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    setLoading(true);
    setError(null);
    try {
      if (tab === "trial-balance") {
        const res = await fetchTrialBalance({
          asOfDate: asOfDate || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          fiscalYearId: fiscalYearId || undefined,
          periodId: periodId || undefined,
          includeZeroBalances,
        });
        setTrialBalance(res);
      } else if (tab === "gl-pnl") {
        const res = await fetchGlPnL({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          fiscalYearId: fiscalYearId || undefined,
          periodId: periodId || undefined,
          compareStartDate: compareStartDate || undefined,
          compareEndDate: compareEndDate || undefined,
        });
        setPnl(res);
      } else {
        const res = await fetchBalanceSheet({
          asOfDate: asOfDate || undefined,
          fiscalYearId: fiscalYearId || undefined,
          periodId: periodId || undefined,
        });
        setBalanceSheet(res);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load financial report");
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    asOfDate,
    startDate,
    endDate,
    fiscalYearId,
    periodId,
    includeZeroBalances,
    compareStartDate,
    compareEndDate,
    canView,
    permissionsLoaded,
  ]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  if (permissionsLoaded && !canView) {
    return (
      <FinanceAccessDenied
        title="Financial Reports Restricted"
        message="You do not have permission to view GL-backed financial statements."
      />
    );
  }

  const handleExport = async (format: ReportExportFormat) => {
    setExporting(true);
    setError(null);
    setNotice(null);
    try {
      const report =
        tab === "trial-balance"
          ? "TRIAL_BALANCE"
          : tab === "gl-pnl"
          ? "GL_PNL"
          : "BALANCE_SHEET";

      const { blob, filename, truncated, rowCount } = await exportFinancialReport({
        report,
        format,
        asOfDate: tab !== "gl-pnl" ? asOfDate || undefined : undefined,
        startDate: tab !== "balance-sheet" ? startDate || undefined : undefined,
        endDate: tab !== "balance-sheet" ? endDate || undefined : undefined,
        fiscalYearId: fiscalYearId || undefined,
        periodId: periodId || undefined,
        includeZeroBalances: tab === "trial-balance" ? includeZeroBalances : undefined,
        compareStartDate: tab === "gl-pnl" ? compareStartDate || undefined : undefined,
        compareEndDate: tab === "gl-pnl" ? compareEndDate || undefined : undefined,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (truncated) {
        setNotice(
          `Exported ${rowCount ?? "maximum"} rows. Output was truncated at the server row limit.`
        );
      }
    } catch (err: any) {
      setError(err?.message || "Failed to export report");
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
            <BarChart3 size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
              GL Financial Statements & Exports
            </h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Ledger-backed Trial Balance, Profit & Loss, and Balance Sheet derived strictly from posted journals.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadReport}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      <FinanceSubNav />

      {/* Report Tabs + Export Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs">
          {[
            { id: "trial-balance" as const, label: "Trial Balance", icon: Scale },
            { id: "gl-pnl" as const, label: "Profit & Loss (GL)", icon: TrendingUp },
            { id: "balance-sheet" as const, label: "Balance Sheet", icon: Landmark },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                  tab === item.id
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {canExport && (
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
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Fiscal Year</label>
            <select
              value={fiscalYearId}
              onChange={(e) => setFiscalYearId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
            >
              <option value="">Custom / All</option>
              {fiscalYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Period</label>
            <select
              value={periodId}
              disabled={!fiscalYearId}
              onChange={(e) => setPeriodId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white disabled:bg-gray-50"
            >
              <option value="">All Periods</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          {tab !== "balance-sheet" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                />
              </div>
            </>
          )}
          {tab !== "gl-pnl" && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                As Of Date
              </label>
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
          )}
        </div>

        {tab === "trial-balance" && (
          <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeZeroBalances}
              onChange={(e) => setIncludeZeroBalances(e.target.checked)}
            />
            <span>Include zero-balance accounts</span>
          </label>
        )}

        {tab === "gl-pnl" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Compare Start Date (Optional)
              </label>
              <input
                type="date"
                value={compareStartDate}
                onChange={(e) => setCompareStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Compare End Date (Optional)
              </label>
              <input
                type="date"
                value={compareEndDate}
                onChange={(e) => setCompareEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
          </div>
        )}
      </div>

      {notice && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-4 text-sm flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center gap-2.5 text-sm">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TRIAL BALANCE */}
      {tab === "trial-balance" && trialBalance && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-gray-100 p-4">
            <div className="text-xs text-gray-600">
              Period: <strong>{trialBalance.filters.startDate || "Inception"}</strong> to{" "}
              <strong>{trialBalance.filters.endDate || trialBalance.filters.asOfDate}</strong>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                trialBalance.isBalanced
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {trialBalance.isBalanced ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              {trialBalance.isBalanced
                ? "Debits Equal Credits"
                : `Out of Balance by ${formatCurrencyAmount(trialBalance.difference, "INR")}`}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Account</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Period Debit</th>
                    <th className="py-3 px-4 text-right">Period Credit</th>
                    <th className="py-3 px-4 text-right">Closing Debit</th>
                    <th className="py-3 px-4 text-right">Closing Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {trialBalance.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-500">
                        No posted entries exist for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    trialBalance.rows.map((r) => (
                      <tr key={r.accountId} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-blue-600">
                          <Link href={normalizeFrontendLedgerUrl(r.ledgerUrl)}>
                            {r.accountCode}
                          </Link>
                        </td>
                        <td className="py-3 px-4 font-medium text-gray-900">
                          <Link
                            href={normalizeFrontendLedgerUrl(r.ledgerUrl)}
                            className="hover:underline"
                          >
                            {r.accountName}
                          </Link>
                        </td>
                        <td className="py-3 px-4 text-xs text-gray-600">{r.accountType}</td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(r.periodDebit, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(r.periodCredit, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          {r.closingDebit > 0 ? formatCurrencyAmount(r.closingDebit, "INR") : "—"}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          {r.closingCredit > 0 ? formatCurrencyAmount(r.closingCredit, "INR") : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-gray-50 border-t border-gray-200 font-mono font-bold text-sm">
                  <tr>
                    <td colSpan={3} className="py-3 px-4 font-sans">
                      Totals
                    </td>
                    <td className="py-3 px-4 text-right">
                      {formatCurrencyAmount(trialBalance.periodTotals.debit, "INR")}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {formatCurrencyAmount(trialBalance.periodTotals.credit, "INR")}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {formatCurrencyAmount(trialBalance.totalDebit, "INR")}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {formatCurrencyAmount(trialBalance.totalCredit, "INR")}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* GL PROFIT & LOSS */}
      {tab === "gl-pnl" && pnl && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <span className="text-xs text-gray-500">Total Revenue</span>
              <p className="text-2xl font-bold font-mono text-emerald-700 mt-1">
                {formatCurrencyAmount(pnl.totalRevenue, "INR")}
              </p>
              {pnl.comparison && (
                <p className="text-xs text-gray-500 mt-1">
                  Variance: {formatCurrencyAmount(pnl.comparison.revenueVariance, "INR")} (
                  {pnl.comparison.revenueVariancePct !== null
                    ? `${pnl.comparison.revenueVariancePct}%`
                    : "—"}
                  )
                </p>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <span className="text-xs text-gray-500">Total Expenses</span>
              <p className="text-2xl font-bold font-mono text-rose-700 mt-1">
                {formatCurrencyAmount(pnl.totalExpenses, "INR")}
              </p>
              {pnl.comparison && (
                <p className="text-xs text-gray-500 mt-1">
                  Variance: {formatCurrencyAmount(pnl.comparison.expenseVariance, "INR")} (
                  {pnl.comparison.expenseVariancePct !== null
                    ? `${pnl.comparison.expenseVariancePct}%`
                    : "—"}
                  )
                </p>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-blue-200 p-5">
              <span className="text-xs text-blue-600">
                {pnl.isProfit ? "Net Profit" : "Net Loss"}
              </span>
              <p className="text-2xl font-bold font-mono text-gray-900 mt-1">
                {formatCurrencyAmount(pnl.netProfit, "INR")}
              </p>
              {pnl.comparison && (
                <p className="text-xs text-gray-500 mt-1">
                  Variance: {formatCurrencyAmount(pnl.comparison.netProfitVariance, "INR")} (
                  {pnl.comparison.netProfitVariancePct !== null
                    ? `${pnl.comparison.netProfitVariancePct}%`
                    : "—"}
                  )
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[
              { title: "Revenue Accounts", rows: pnl.revenueAccounts },
              { title: "Expense Accounts", rows: pnl.expenseAccounts },
            ].map((section) => (
              <div
                key={section.title}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-gray-100">
                  <h2 className="text-sm font-bold text-gray-900">{section.title}</h2>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                    <tr>
                      <th className="py-2.5 px-4">Account</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {section.rows.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="py-8 text-center text-gray-500 text-xs">
                          No posted entries in this section.
                        </td>
                      </tr>
                    ) : (
                      section.rows.map((r) => (
                        <tr key={r.accountId} className="hover:bg-gray-50/70">
                          <td className="py-2.5 px-4">
                            <Link
                              href={normalizeFrontendLedgerUrl(r.ledgerUrl)}
                              className="text-blue-600 hover:underline font-medium"
                            >
                              {r.accountCode} - {r.accountName}
                            </Link>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold">
                            {formatCurrencyAmount(r.amount, "INR")}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BALANCE SHEET */}
      {tab === "balance-sheet" && balanceSheet && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-gray-100 p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-gray-500 block">Total Assets</span>
                <strong className="font-mono text-sm">
                  {formatCurrencyAmount(balanceSheet.totalAssets, "INR")}
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Total Liabilities</span>
                <strong className="font-mono text-sm">
                  {formatCurrencyAmount(balanceSheet.totalLiabilities, "INR")}
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Total Equity (incl. Net Income)</span>
                <strong className="font-mono text-sm">
                  {formatCurrencyAmount(balanceSheet.totalEquity, "INR")}
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Current Period Net Income</span>
                <strong className="font-mono text-sm text-blue-700">
                  {formatCurrencyAmount(balanceSheet.currentPeriodNetIncome, "INR")}
                </strong>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                balanceSheet.isBalanced
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {balanceSheet.isBalanced ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              {balanceSheet.isBalanced
                ? "Assets = Liabilities + Equity"
                : `Difference: ${formatCurrencyAmount(balanceSheet.difference, "INR")}`}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[
              { title: "Assets", rows: balanceSheet.assets, total: balanceSheet.totalAssets },
              {
                title: "Liabilities",
                rows: balanceSheet.liabilities,
                total: balanceSheet.totalLiabilities,
              },
              { title: "Equity", rows: balanceSheet.equity, total: balanceSheet.totalEquity },
            ].map((section) => (
              <div
                key={section.title}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="px-5 py-3.5 border-b border-gray-100">
                    <h2 className="text-sm font-bold text-gray-900">{section.title}</h2>
                  </div>
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-gray-100">
                      {section.rows.length === 0 ? (
                        <tr>
                          <td className="py-6 px-4 text-center text-gray-500 text-xs">
                            No posted balances.
                          </td>
                        </tr>
                      ) : (
                        section.rows.map((r) => (
                          <tr key={r.accountId} className="hover:bg-gray-50/70">
                            <td className="py-2.5 px-4">
                              <Link
                                href={normalizeFrontendLedgerUrl(r.ledgerUrl)}
                                className="text-blue-600 hover:underline font-medium"
                              >
                                {r.accountCode} - {r.accountName}
                              </Link>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-semibold">
                              {formatCurrencyAmount(r.amount, "INR")}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex justify-between text-sm font-bold">
                  <span>Total {section.title}</span>
                  <span className="font-mono">{formatCurrencyAmount(section.total, "INR")}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
