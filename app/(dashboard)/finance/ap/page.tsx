"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  RefreshCw,
  AlertCircle,
  ArrowUpRight,
  Download,
  ChevronLeft,
  ChevronRight,
  Scale,
  Clock,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  fetchApAging,
  fetchApReconciliation,
  fetchVendorLedger,
} from "@/lib/api/finance/apApi";
import { exportFinancialReport } from "@/lib/api/finance/glReportsApi";
import { fetchVendors } from "@/lib/api/procurementApi";
import type {
  AgingBasis,
  ApAgingResponse,
  ApReconciliationResponse,
  VendorLedgerResponse,
} from "@/lib/api/types/ap";
import type { ReportExportFormat } from "@/lib/api/types/glReports";
import type { Vendor } from "@/types/procurement";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { formatCurrencyAmount } from "@/utils/currencyFormat";

type ApTab = "aging" | "ledger" | "reconciliation";

export default function FinanceApPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const canViewReports = isAdmin || hasAnyPermission(["reports.view", "finance.view"]);
  const canViewVendors = isAdmin || hasAnyPermission(["vendors:view", "finance.view"]);
  const canExport = isAdmin || hasAnyPermission(["reports.export"]);

  const [tab, setTab] = useState<ApTab>("aging");
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [agingBasis, setAgingBasis] = useState<AgingBasis>("DUE_DATE");
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const [aging, setAging] = useState<ApAgingResponse | null>(null);
  const [ledger, setLedger] = useState<VendorLedgerResponse | null>(null);
  const [reconciliation, setReconciliation] = useState<ApReconciliationResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (permissionsLoaded && !canViewVendors && !canViewReports) return;
    fetchVendors()
      .then((list) => {
        setVendors(list);
      })
      .catch(() => {
        // Non-blocking
      });
  }, [canViewVendors, canViewReports, permissionsLoaded]);

  const loadCurrentTab = useCallback(async () => {
    if (permissionsLoaded && !canViewReports && !canViewVendors) return;
    setLoading(true);
    setError(null);

    try {
      if (tab === "aging") {
        const res = await fetchApAging({
          asOfDate: asOfDate || undefined,
          vendorId: selectedVendorId || undefined,
          agingBasis,
          page,
          limit: 50,
        });
        setAging(res);
      } else if (tab === "ledger") {
        if (!selectedVendorId) {
          setLedger(null);
          setLoading(false);
          return;
        }
        const res = await fetchVendorLedger(selectedVendorId, {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          page,
          limit: 50,
        });
        setLedger(res);
      } else {
        const res = await fetchApReconciliation({
          asOfDate: asOfDate || undefined,
          vendorId: selectedVendorId || undefined,
          page,
          limit: 50,
        });
        setReconciliation(res);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load AP data");
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    asOfDate,
    agingBasis,
    selectedVendorId,
    startDate,
    endDate,
    page,
    canViewReports,
    canViewVendors,
    permissionsLoaded,
  ]);

  useEffect(() => {
    loadCurrentTab();
  }, [loadCurrentTab]);

  if (permissionsLoaded && !canViewReports && !canViewVendors) {
    return (
      <FinanceAccessDenied
        title="Accounts Payable Restricted"
        message="You do not have permission to view AP Aging, Vendor Ledger, or AP Reconciliation."
      />
    );
  }

  const handleExport = async (format: ReportExportFormat) => {
    if (tab === "ledger") return;
    setExporting(true);
    setNotice(null);
    setError(null);
    try {
      const report = tab === "aging" ? "AP_AGING" : "AP_RECONCILIATION";
      const { blob, filename, truncated, rowCount } = await exportFinancialReport({
        report,
        format,
        asOfDate: asOfDate || undefined,
        vendorId: selectedVendorId || undefined,
        agingBasis: tab === "aging" ? agingBasis : undefined,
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
      setError(err?.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <Building2 size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
              Accounts Payable & Vendor Subledger
            </h1>
            <p className="text-xs sm:text-sm text-gray-500">
              AP Aging, canonical Vendor Ledger, and AP-to-GL Reconciliation backed by Vendor Bills & Payments.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/procurement/vendors"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs sm:text-sm font-semibold text-gray-700"
          >
            <span>Vendor Master</span>
            <ArrowUpRight size={14} />
          </Link>
          <Link
            href="/procurement/three-way-match"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs sm:text-sm font-semibold text-blue-700"
          >
            <span>Vendor Bills & Payments</span>
            <ArrowUpRight size={14} />
          </Link>
          <button
            type="button"
            onClick={loadCurrentTab}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <FinanceSubNav />

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs">
          {[
            { id: "aging" as const, label: "AP Aging", icon: Clock },
            { id: "ledger" as const, label: "Vendor Ledger", icon: BookOpen },
            { id: "reconciliation" as const, label: "AP-to-GL Reconciliation", icon: Scale },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setPage(1);
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  active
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

        {canExport && tab !== "ledger" && (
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
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Vendor {tab === "ledger" ? "*" : "(Optional)"}
          </label>
          <select
            value={selectedVendorId}
            onChange={(e) => {
              setSelectedVendorId(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
          >
            <option value="">
              {tab === "ledger" ? "Select a vendor..." : "All Vendors"}
            </option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.vendorCode ? `${v.vendorCode} - ` : ""}
                {v.name}
              </option>
            ))}
          </select>
        </div>

        {tab === "ledger" ? (
          <>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                As Of Date
              </label>
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => {
                  setAsOfDate(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
            {tab === "aging" && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Aging Basis
                </label>
                <select
                  value={agingBasis}
                  onChange={(e) => {
                    setAgingBasis(e.target.value as AgingBasis);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                >
                  <option value="DUE_DATE">Due Date</option>
                  <option value="BILL_DATE">Bill Date</option>
                </select>
              </div>
            )}
          </>
        )}
      </div>

      {notice && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-4 text-sm flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          {error.toLowerCase().includes("apaccountid") && (
            <Link
              href="/finance/gl-settings"
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold hover:bg-rose-100"
            >
              Configure GL Settings
            </Link>
          )}
        </div>
      )}

      {/* TAB 1: AP AGING */}
      {tab === "aging" && aging && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: "Current", value: aging.summary.current },
              { label: "1-30 Days", value: aging.summary.days1to30 },
              { label: "31-60 Days", value: aging.summary.days31to60 },
              { label: "61-90 Days", value: aging.summary.days61to90 },
              { label: "90+ Days", value: aging.summary.days90plus },
              { label: "Total Payable", value: aging.summary.totalPayable, highlight: true },
              {
                label: "Unapplied Advances",
                value: aging.summary.unappliedAdvancesTotal,
                advance: true,
              },
            ].map((card) => (
              <div
                key={card.label}
                className={`bg-white rounded-2xl border p-4 shadow-xs ${
                  card.highlight
                    ? "border-blue-200"
                    : card.advance
                    ? "border-purple-200"
                    : "border-gray-100"
                }`}
              >
                <span className="text-[11px] font-medium text-gray-500 block">
                  {card.label}
                </span>
                <span className="text-base font-bold font-mono text-gray-900 mt-1 block">
                  {formatCurrencyAmount(card.value, "INR")}
                </span>
              </div>
            ))}
          </div>

          {/* Vendor Summary */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100">
              <h2 className="text-sm font-bold text-gray-900">Vendor Aging Summary</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Vendor</th>
                    <th className="py-3 px-4 text-right">Current</th>
                    <th className="py-3 px-4 text-right">1-30</th>
                    <th className="py-3 px-4 text-right">31-60</th>
                    <th className="py-3 px-4 text-right">61-90</th>
                    <th className="py-3 px-4 text-right">90+</th>
                    <th className="py-3 px-4 text-right">Total Due</th>
                    <th className="py-3 px-4 text-right">Advances</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {aging.vendors.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-gray-500">
                        No open vendor balances as of {aging.asOfDate}.
                      </td>
                    </tr>
                  ) : (
                    aging.vendors.map((v) => (
                      <tr key={v.vendorId} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 font-semibold text-gray-900">
                          {v.vendorCode} - {v.vendorName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(v.current, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(v.days1to30, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(v.days31to60, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(v.days61to90, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(v.days90plus, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-gray-900">
                          {formatCurrencyAmount(v.total, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-purple-700">
                          {formatCurrencyAmount(v.unappliedAdvances, "INR")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bill Breakdown */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100">
              <h2 className="text-sm font-bold text-gray-900">Outstanding Bills Detail</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Vendor</th>
                    <th className="py-3 px-4">Bill Date</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Bucket</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {aging.bills.map((b) => (
                    <tr key={b.billId} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-gray-900">
                        {b.vendorInvoiceNumber}
                      </td>
                      <td className="py-3 px-4 text-gray-700">{b.vendorName}</td>
                      <td className="py-3 px-4 text-gray-600">{b.billDate}</td>
                      <td className="py-3 px-4 text-gray-600">{b.dueDate}</td>
                      <td className="py-3 px-4 text-xs font-semibold">{b.agingBucket}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {formatCurrencyAmount(b.totalAmount, b.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700">
                        {formatCurrencyAmount(b.paidAsOfDate, b.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-gray-900">
                        {formatCurrencyAmount(b.balanceDue, b.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
              <span>
                Page {aging.pagination.page} of {aging.pagination.totalPages} (
                {aging.pagination.total} bills)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  disabled={page >= aging.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VENDOR LEDGER */}
      {tab === "ledger" && (
        <div className="space-y-6">
          {!selectedVendorId ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-sm text-gray-500">
              Select a vendor above to view their chronological Vendor Ledger.
            </div>
          ) : ledger ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <span className="text-xs text-gray-500">Opening Balance</span>
                  <p className="text-lg font-bold font-mono mt-1">
                    {formatCurrencyAmount(ledger.openingBalance, ledger.vendor.currency)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <span className="text-xs text-gray-500">Total Credits (Bills)</span>
                  <p className="text-lg font-bold font-mono text-rose-700 mt-1">
                    {formatCurrencyAmount(ledger.totalCredit, ledger.vendor.currency)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <span className="text-xs text-gray-500">Total Debits (Payments/TDS)</span>
                  <p className="text-lg font-bold font-mono text-emerald-700 mt-1">
                    {formatCurrencyAmount(ledger.totalDebit, ledger.vendor.currency)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-blue-200 p-4">
                  <span className="text-xs text-blue-600">Closing Balance</span>
                  <p className="text-lg font-bold font-mono mt-1">
                    {formatCurrencyAmount(ledger.closingBalance, ledger.vendor.currency)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-purple-200 p-4">
                  <span className="text-xs text-purple-600">Unapplied Advances</span>
                  <p className="text-lg font-bold font-mono text-purple-700 mt-1">
                    {formatCurrencyAmount(
                      ledger.unappliedAdvancesTotal,
                      ledger.vendor.currency
                    )}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-4 text-right">Debit</th>
                        <th className="py-3 px-4 text-right">Credit</th>
                        <th className="py-3 px-4 text-right">Running Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {ledger.entries.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-gray-500">
                            No posted vendor ledger entries found.
                          </td>
                        </tr>
                      ) : (
                        ledger.entries.map((e, i) => (
                          <tr key={`${e.sourceId}-${i}`} className="hover:bg-gray-50/70">
                            <td className="py-3 px-4 whitespace-nowrap text-gray-600">
                              {e.transactionDate}
                            </td>
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                                {e.transactionType}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-gray-800">
                              {e.sourceReference}
                            </td>
                            <td className="py-3 px-4 text-gray-800">
                              <div>{e.description}</div>
                              {e.unappliedAmount > 0 && (
                                <div className="text-xs text-purple-600">
                                  Unapplied advance:{" "}
                                  {formatCurrencyAmount(
                                    e.unappliedAmount,
                                    ledger.vendor.currency
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono">
                              {e.debit > 0
                                ? formatCurrencyAmount(e.debit, ledger.vendor.currency)
                                : "—"}
                            </td>
                            <td className="py-3 px-4 text-right font-mono">
                              {e.credit > 0
                                ? formatCurrencyAmount(e.credit, ledger.vendor.currency)
                                : "—"}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-gray-900">
                              {formatCurrencyAmount(
                                e.runningBalance,
                                ledger.vendor.currency
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
                  <span>
                    Page {ledger.pagination.page} of {ledger.pagination.totalPages} (
                    {ledger.pagination.total} entries)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={page >= ledger.pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 3: AP-TO-GL RECONCILIATION */}
      {tab === "reconciliation" && reconciliation && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <span className="text-xs text-gray-500">AP Control Account</span>
              <p className="text-sm font-bold text-gray-900 mt-1">
                {reconciliation.apControlAccount.code} -{" "}
                {reconciliation.apControlAccount.name}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <span className="text-xs text-gray-500">Subledger Total</span>
              <p className="text-lg font-bold font-mono mt-1">
                {formatCurrencyAmount(reconciliation.subledgerTotal, "INR")}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <span className="text-xs text-gray-500">GL Control Balance</span>
              <p className="text-lg font-bold font-mono mt-1">
                {formatCurrencyAmount(reconciliation.glControlBalance, "INR")}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <span className="text-xs text-gray-500">Variance</span>
              <p
                className={`text-lg font-bold font-mono mt-1 ${
                  reconciliation.variance === 0 ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {formatCurrencyAmount(reconciliation.variance, "INR")}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between">
              <div>
                <span className="text-xs text-gray-500 block">Status</span>
                <span
                  className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    reconciliation.isReconciled
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {reconciliation.isReconciled ? (
                    <CheckCircle2 size={13} />
                  ) : (
                    <AlertCircle size={13} />
                  )}
                  {reconciliation.status}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100">
              <h2 className="text-sm font-bold text-gray-900">Detected Mismatches</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Vendor / Bill</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {reconciliation.mismatches.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-emerald-700 font-medium">
                        No AP-to-GL mismatches found as of {reconciliation.asOfDate}.
                      </td>
                    </tr>
                  ) : (
                    reconciliation.mismatches.map((m, idx) => (
                      <tr key={idx} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-rose-700">
                          {m.type}
                        </td>
                        <td className="py-3 px-4 text-gray-800">
                          {m.vendorName || "—"}
                          {m.vendorInvoiceNumber ? ` (${m.vendorInvoiceNumber})` : ""}
                        </td>
                        <td className="py-3 px-4 text-gray-600">{m.message || "—"}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          {m.amount !== undefined
                            ? formatCurrencyAmount(m.amount, "INR")
                            : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
