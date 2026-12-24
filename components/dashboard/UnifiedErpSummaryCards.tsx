"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  CheckSquare,
  IndianRupee,
  RefreshCw,
  ShoppingCart,
  Truck,
  UsersRound,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";
import {
  getUnifiedDashboardSummary,
  type UnifiedDashboardSummary,
} from "@/lib/api/dashboardApi";
import { formatCurrencyAmount } from "@/lib/utils/erpHelpers";

const DATE_RANGES = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "mtd", label: "Month to Date" },
];

export function UnifiedErpSummaryCards() {
  const { user, sessionStatus, token } = useAuth();
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();

  const [dateRange, setDateRange] = useState("30d");
  const [companyId, setCompanyId] = useState("");
  const [summary, setSummary] = useState<UnifiedDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canApprovals =
    isAdmin ||
    hasAnyPermission([
      "procurement.approve",
      "requisitions.approve",
      "procurement.view",
      "dashboard.view",
    ]);
  const canInventory =
    isAdmin || hasAnyPermission(["inventory.view", "warehouses.view", "dashboard.view"]);
  const canProcurement =
    isAdmin ||
    hasAnyPermission([
      "procurement.view",
      "purchase_orders.view",
      "requisitions.view",
      "dashboard.view",
    ]);
  const canFulfilment =
    isAdmin ||
    hasAnyPermission(["sales.fulfilment.view", "deals.view", "crm.view", "dashboard.view"]);
  const canFinance =
    isAdmin || hasAnyPermission(["finance.view", "invoices.view", "tax.view"]);
  const canPayroll =
    isAdmin || hasAnyPermission(["payslips.view", "hr.view", "leaves.approve"]);

  const load = useCallback(async () => {
    if (sessionStatus !== "authenticated" || !token || !permissionsLoaded) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getUnifiedDashboardSummary({
        dateRange,
        companyId: companyId || undefined,
      });
      setSummary(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to load unified ERP summary.");
    } finally {
      setLoading(false);
    }
  }, [sessionStatus, token, permissionsLoaded, dateRange, companyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!permissionsLoaded) return null;

  const isEmployee = (user?.role || "").toUpperCase() === "EMPLOYEE";
  const companies = summary?.companies || [];

  return (
    <div className="px-4 sm:px-6 pt-5 pb-5 border-b border-gray-100 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
            Unified Operations &amp; ERP Pulse
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            Role-scoped server totals across approvals, inventory, procurement, fulfilment, finance &amp; payroll.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            aria-label="Filter dashboard date range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700"
          >
            {DATE_RANGES.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>

          {companies.length > 0 && (
            <select
              aria-label="Filter dashboard company"
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700"
            >
              <option value="">All Authorized Companies</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Sync
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={load} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-50 border border-gray-100 animate-pulse" />
          ))}
        </div>
      ) : summary?.endpointNotMounted ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {canApprovals && (
            <Link
              href="/procurement/approvals"
              className="p-3.5 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 transition-all text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-amber-600">
                <CheckSquare size={15} />
                <ArrowRight size={13} />
              </div>
              <p className="font-bold text-gray-900">Pending Approvals</p>
              <p className="text-[11px] text-gray-500">Review requisitions</p>
            </Link>
          )}
          {canInventory && !isEmployee && (
            <Link
              href="/inventory"
              className="p-3.5 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 transition-all text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-red-600">
                <Boxes size={15} />
                <ArrowRight size={13} />
              </div>
              <p className="font-bold text-gray-900">Stock Alerts</p>
              <p className="text-[11px] text-gray-500">Balances &amp; reorder</p>
            </Link>
          )}
          {canProcurement && !isEmployee && (
            <Link
              href="/procurement/purchase-orders"
              className="p-3.5 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 transition-all text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-indigo-600">
                <ShoppingCart size={15} />
                <ArrowRight size={13} />
              </div>
              <p className="font-bold text-gray-900">Purchase Orders</p>
              <p className="text-[11px] text-gray-500">Orders &amp; GRNs</p>
            </Link>
          )}
          {canFulfilment && !isEmployee && (
            <Link
              href="/sales/fulfilment"
              className="p-3.5 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 transition-all text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-emerald-600">
                <Truck size={15} />
                <ArrowRight size={13} />
              </div>
              <p className="font-bold text-gray-900">Sales Fulfilment</p>
              <p className="text-[11px] text-gray-500">Pick, pack &amp; dispatch</p>
            </Link>
          )}
          {canFinance && !isEmployee && (
            <Link
              href="/finance/tax"
              className="p-3.5 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 transition-all text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-blue-600">
                <IndianRupee size={15} />
                <ArrowRight size={13} />
              </div>
              <p className="font-bold text-gray-900">Finance &amp; Tax</p>
              <p className="text-[11px] text-gray-500">GST, ITC, TDS &amp; AP</p>
            </Link>
          )}
          {canPayroll && (
            <Link
              href={isEmployee ? "/hr/payroll?tab=my-payslips" : "/hr/payroll"}
              className="p-3.5 rounded-2xl border border-gray-200 bg-white hover:border-blue-300 transition-all text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-purple-600">
                <UsersRound size={15} />
                <ArrowRight size={13} />
              </div>
              <p className="font-bold text-gray-900">Payroll &amp; HR</p>
              <p className="text-[11px] text-gray-500">Payslips &amp; leaves</p>
            </Link>
          )}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {canApprovals && summary.pendingApprovals && (
            <div className="p-4 rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Pending Approvals
                  </p>
                  <p className="text-2xl font-extrabold text-amber-600 mt-1">
                    {summary.pendingApprovals.total}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {summary.pendingApprovals.requisitionApprovals} PRs ·{" "}
                    {summary.pendingApprovals.agentApprovals} Agent Actions
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-100 text-amber-600">
                  <CheckSquare size={16} />
                </div>
              </div>
              <Link
                href={summary.pendingApprovals.href || "/procurement/approvals"}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
              >
                Open Approval Inbox <ArrowRight size={12} />
              </Link>
            </div>
          )}

          {canInventory && summary.stockAlerts && (
            <div className="p-4 rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Stock Alerts
                  </p>
                  <p className="text-2xl font-extrabold text-red-600 mt-1">
                    {summary.stockAlerts.belowReorderCount}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {summary.stockAlerts.outOfStockCount} out of stock ·{" "}
                    {summary.stockAlerts.quarantinedCount} quarantined
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-red-50 border border-red-100 text-red-600">
                  <Boxes size={16} />
                </div>
              </div>
              <Link
                href={summary.stockAlerts.href || "/inventory"}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
              >
                View Stock Ledger <ArrowRight size={12} />
              </Link>
            </div>
          )}

          {canProcurement && summary.purchaseOrders && (
            <div className="p-4 rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Purchase Orders
                  </p>
                  <p className="text-2xl font-extrabold text-indigo-600 mt-1">
                    {summary.purchaseOrders.openCount}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {summary.purchaseOrders.pendingApprovalCount} pending approval ·{" "}
                    {formatCurrencyAmount(
                      summary.purchaseOrders.totalOpenValue,
                      summary.purchaseOrders.currency || "INR"
                    )}
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600">
                  <ShoppingCart size={16} />
                </div>
              </div>
              <Link
                href={summary.purchaseOrders.href || "/procurement/purchase-orders"}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
              >
                Manage Purchase Orders <ArrowRight size={12} />
              </Link>
            </div>
          )}

          {canFulfilment && summary.salesFulfilment && (
            <div className="p-4 rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Sales Fulfilment
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-600 mt-1">
                    {summary.salesFulfilment.readyToDispatchCount}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {summary.salesFulfilment.partialOrBackorderCount} partial/backorder ·{" "}
                    {summary.salesFulfilment.failedDeliveryCount} failed
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600">
                  <Truck size={16} />
                </div>
              </div>
              <Link
                href={summary.salesFulfilment.href || "/sales/fulfilment"}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
              >
                Open Fulfilment Queue <ArrowRight size={12} />
              </Link>
            </div>
          )}

          {canFinance && summary.finance && (
            <div className="p-4 rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Finance &amp; Tax
                  </p>
                  <p className="text-xl font-extrabold text-blue-600 mt-1">
                    {formatCurrencyAmount(
                      summary.finance.pendingPayablesTotal,
                      summary.finance.currency || "INR"
                    )}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {summary.finance.threeWayMatchHoldsCount} 3-way holds ·{" "}
                    {summary.finance.taxExceptionsCount} tax alerts
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-blue-50 border border-blue-100 text-blue-600">
                  <IndianRupee size={16} />
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold text-blue-600">
                <Link href={summary.finance.href || "/finance"} className="hover:underline">
                  Finance
                </Link>
                <Link href="/procurement/three-way-match" className="hover:underline">
                  3-Way Match
                </Link>
                <Link href="/finance/tax" className="hover:underline">
                  GST &amp; TDS
                </Link>
              </div>
            </div>
          )}

          {canPayroll && summary.payroll && (
            <div className="p-4 rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Payroll &amp; HR
                  </p>
                  <p className="text-2xl font-extrabold text-purple-600 mt-1">
                    {summary.payroll.pendingPayrollCount}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {summary.payroll.pendingLeavesCount} pending leaves ·{" "}
                    {summary.payroll.lastRunStatus || "Current"}
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-purple-50 border border-purple-100 text-purple-600">
                  <UsersRound size={16} />
                </div>
              </div>
              <Link
                href={summary.payroll.href || "/hr/payroll"}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
              >
                Open Payroll <ArrowRight size={12} />
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
