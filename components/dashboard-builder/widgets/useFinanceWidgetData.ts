"use client";

import { useState, useEffect, useCallback } from "react";
import { useRBAC } from "@/hooks/useRBAC";
import {
  fetchFinanceDashboardData,
  fetchExpenses,
  computeExpenseBreakdown,
  computeUpcomingPayments,
  computeRecentTransactions,
  computeCashFlowData,
  type StatCardData,
  type ExpenseBreakdownPoint,
  type UpcomingPayment,
  type Transaction,
  type CashFlowDataPoint,
} from "@/lib/api/finance/financeApi";
import {
  getInvoices,
  getInvoiceReceivable,
  isInvoiceOverdue,
  type Invoice,
} from "@/lib/api/finance/invoicesApi";
import { listPayments } from "@/lib/api/paymentService";
import {
  fetchVendorPayables,
  computeReceivableAging,
  type AgingBuckets,
  type VendorPayable,
} from "@/lib/api/finance/payablesApi";

export interface FinanceWidgetSummary {
  stats: StatCardData[];
  totalRevenue: number;
  collectionsTotal: number;
  settledPaymentsCount: number;
  receivablesTotal: number;
  openInvoicesCount: number;
  aging: AgingBuckets;
  payablesTotal: number;
  pendingBillsCount: number;
  overdueCount: number;
  overdueTotal: number;
  expensesTotal: number;
  topExpenseCategory: ExpenseBreakdownPoint | null;
  expenseBreakdown: ExpenseBreakdownPoint[];
  cashInflow: number;
  cashOutflow: number;
  netCashFlow: number;
  cashFlowSeries: CashFlowDataPoint[];
  recentTransactions: Transaction[];
  upcomingPayments: UpcomingPayment[];
  payables: VendorPayable[];
}

export function formatINR(amount: number): string {
  return `₹${Math.round(Number(amount) || 0).toLocaleString("en-IN")}`;
}

export function useFinanceWidgetData(
  requiredPermission: string = "finance.view",
  onForbidden?: () => void
) {
  const { hasPermission, permissionsLoaded, isAdmin } = useRBAC();
  const canView = isAdmin || hasPermission(requiredPermission) || hasPermission("finance.view");

  const [data, setData] = useState<FinanceWidgetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (permissionsLoaded && !canView) {
      onForbidden?.();
    }
  }, [permissionsLoaded, canView, onForbidden]);

  const load = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const canViewPayments = isAdmin || hasPermission("payments.view");
      const [stats, expenses, invoices, payments, payablesRes] = await Promise.all([
        fetchFinanceDashboardData().catch(() => [] as StatCardData[]),
        fetchExpenses().catch(() => []),
        getInvoices().catch(() => [] as Invoice[]),
        canViewPayments ? listPayments().catch(() => []) : Promise.resolve([]),
        fetchVendorPayables().catch(() => ({ payables: [] as VendorPayable[], endpointMounted: false })),
      ]);

      const paidByInvoice: Record<string, number> = {};
      let settledPaymentsCount = 0;
      let collectionsTotal = 0;

      payments.forEach((p) => {
        if (p.status === "PAID" || p.status === "AUTHORIZED") {
          const amt = Number(p.amount) || 0;
          paidByInvoice[p.invoiceId] = (paidByInvoice[p.invoiceId] || 0) + amt;
          collectionsTotal += amt;
          settledPaymentsCount += 1;
        }
      });

      // Include paid invoices if payment list is empty or incomplete
      if (settledPaymentsCount === 0) {
        invoices.forEach((inv) => {
          if (inv.status === "PAID") {
            collectionsTotal += Number(inv.totalAmount) || 0;
            settledPaymentsCount += 1;
          }
        });
      }

      const openInvoices = invoices.filter(
        (inv) => getInvoiceReceivable(inv, paidByInvoice[inv.id] || 0) > 0
      );
      const receivablesTotal = openInvoices.reduce(
        (sum, inv) => sum + getInvoiceReceivable(inv, paidByInvoice[inv.id] || 0),
        0
      );

      const overdueInvoices = invoices.filter((inv) =>
        isInvoiceOverdue(inv, paidByInvoice[inv.id] || 0)
      );
      const overdueTotal = overdueInvoices.reduce(
        (sum, inv) => sum + getInvoiceReceivable(inv, paidByInvoice[inv.id] || 0),
        0
      );

      const aging = computeReceivableAging(invoices, paidByInvoice);

      const pendingPayables = payablesRes.payables.filter((p) => p.status !== "PAID");
      const payablesTotal = pendingPayables.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      );

      const expensesTotal = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const expenseBreakdown = computeExpenseBreakdown(expenses);
      const topExpenseCategory = expenseBreakdown[0] ?? null;

      const totalRevenue = invoices.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0);
      const cashFlowSeries = computeCashFlowData(expenses, invoices);
      const cashInflow = collectionsTotal;
      const cashOutflow =
        expensesTotal +
        payablesRes.payables
          .filter((p) => p.status === "PAID")
          .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      const recentTransactions = computeRecentTransactions(expenses, invoices).slice(0, 5);
      const upcomingPayments = computeUpcomingPayments(invoices);

      setData({
        stats,
        totalRevenue,
        collectionsTotal,
        settledPaymentsCount,
        receivablesTotal,
        openInvoicesCount: openInvoices.length,
        aging,
        payablesTotal,
        pendingBillsCount: pendingPayables.length,
        overdueCount: overdueInvoices.length,
        overdueTotal,
        expensesTotal,
        topExpenseCategory,
        expenseBreakdown,
        cashInflow,
        cashOutflow,
        netCashFlow: cashInflow - cashOutflow,
        cashFlowSeries,
        recentTransactions,
        upcomingPayments,
        payables: payablesRes.payables,
      });
    } catch (err: any) {
      const msg = err?.message || "Failed to load finance data";
      if (msg.includes("403") || msg.toLowerCase().includes("forbidden")) {
        onForbidden?.();
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [canView, isAdmin, hasPermission, onForbidden]);

  useEffect(() => {
    if (permissionsLoaded && canView) {
      load();
    } else if (permissionsLoaded && !canView) {
      setLoading(false);
    }
  }, [permissionsLoaded, canView, load]);

  return {
    canView,
    permissionsLoaded,
    data,
    loading,
    error,
    refetch: load,
  };
}
