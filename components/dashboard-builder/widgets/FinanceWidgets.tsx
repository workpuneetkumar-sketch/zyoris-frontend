"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  AlertTriangle,
  Plus,
  Receipt,
  CreditCard,
  BarChart3,
  CheckCircle2,
  Wallet,
} from "lucide-react";
import { useRBAC } from "@/hooks/useRBAC";
import { useFinanceWidgetData, formatINR } from "./useFinanceWidgetData";

interface WidgetProps {
  isPreview?: boolean;
  onForbidden?: () => void;
}

function WidgetLoading() {
  return (
    <div className="h-full flex flex-col justify-between gap-2 animate-pulse p-1">
      <div className="space-y-2">
        <div className="h-3 w-24 bg-gray-100 rounded" />
        <div className="h-7 w-32 bg-gray-200 rounded" />
      </div>
      <div className="h-12 bg-gray-50 rounded-xl" />
    </div>
  );
}

function WidgetError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2 p-3 text-center">
      <AlertCircle size={18} className="text-red-400" />
      <p className="text-xs text-gray-500 line-clamp-2">{error}</p>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRetry();
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#4f46e5] hover:underline"
      >
        <RefreshCw size={11} /> Retry
      </button>
    </div>
  );
}

function FooterLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4f46e5] hover:text-indigo-700 transition-colors"
    >
      {label}
      <ArrowUpRight size={12} />
    </Link>
  );
}

// 1. Receivables Widget
export function ReceivablesWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("invoices.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-2xl font-bold text-gray-900 tabular-nums">
            {formatINR(data.receivablesTotal)}
          </p>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-[#4f46e5] tabular-nums">
            {data.openInvoicesCount} open
          </span>
        </div>
        <p className="text-xs text-gray-500 mt-0.5">Unpaid customer receivables</p>
      </div>

      <div className="grid grid-cols-4 gap-1.5 text-center pt-2 border-t border-gray-100">
        <div className="rounded-lg bg-gray-50 px-1.5 py-1">
          <p className="text-[10px] text-gray-400">Current</p>
          <p className="text-[11px] font-semibold text-gray-800 tabular-nums truncate">
            {formatINR(data.aging.current)}
          </p>
        </div>
        <div className="rounded-lg bg-amber-50/70 px-1.5 py-1">
          <p className="text-[10px] text-amber-700">1–30d</p>
          <p className="text-[11px] font-semibold text-amber-800 tabular-nums truncate">
            {formatINR(data.aging.days1to30)}
          </p>
        </div>
        <div className="rounded-lg bg-orange-50/70 px-1.5 py-1">
          <p className="text-[10px] text-orange-700">31–60d</p>
          <p className="text-[11px] font-semibold text-orange-800 tabular-nums truncate">
            {formatINR(data.aging.days31to60)}
          </p>
        </div>
        <div className="rounded-lg bg-red-50/70 px-1.5 py-1">
          <p className="text-[10px] text-red-700">61+d</p>
          <p className="text-[11px] font-semibold text-red-700 tabular-nums truncate">
            {formatINR(data.aging.days61to90 + data.aging.days90plus)}
          </p>
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <FooterLink href="/finance/invoices?status=unpaid" label="View unpaid" />
      </div>
    </div>
  );
}

// 2. Payables Widget
export function PayablesWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("finance.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-2xl font-bold text-gray-900 tabular-nums">
            {formatINR(data.payablesTotal)}
          </p>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 tabular-nums">
            {data.pendingBillsCount} pending
          </span>
        </div>
        <p className="text-xs text-gray-500 mt-0.5">Outgoing vendor payables due</p>
      </div>

      <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2 flex items-center justify-between text-xs">
        <span className="text-gray-500">Total vendor bills tracked</span>
        <span className="font-semibold text-gray-900 tabular-nums">{data.payables.length}</span>
      </div>

      <div className="flex justify-end">
        <FooterLink href="/payment/history?direction=outgoing&status=unpaid" label="View payables" />
      </div>
    </div>
  );
}

// 3. Overdue Widget
export function OverdueWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("invoices.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  const hasOverdue = data.overdueCount > 0;

  return (
    <div className="h-full flex flex-col justify-between">
      <div
        className={`rounded-xl p-3 border ${
          hasOverdue ? "bg-red-50/80 border-red-200" : "bg-emerald-50/70 border-emerald-200"
        }`}
      >
        <div className="flex items-center justify-between">
          <span
            className={`text-xs font-semibold flex items-center gap-1.5 ${
              hasOverdue ? "text-red-700" : "text-emerald-700"
            }`}
          >
            {hasOverdue ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
            {hasOverdue ? "Overdue Balance" : "All Clear"}
          </span>
          <span
            className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
              hasOverdue ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {data.overdueCount} {data.overdueCount === 1 ? "invoice" : "invoices"}
          </span>
        </div>
        <p
          className={`text-2xl font-bold mt-1.5 tabular-nums ${
            hasOverdue ? "text-red-700" : "text-emerald-700"
          }`}
        >
          {formatINR(data.overdueTotal)}
        </p>
      </div>

      <div className="flex justify-end pt-1">
        <FooterLink href="/finance/invoices?status=overdue" label="Review overdue" />
      </div>
    </div>
  );
}

// 4. Income / Collections Widget
export function CollectionsWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("finance.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-2xl font-bold text-emerald-700 tabular-nums">
            +{formatINR(data.collectionsTotal)}
          </p>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 tabular-nums">
            {data.settledPaymentsCount} settled
          </span>
        </div>
        <p className="text-xs text-gray-500 mt-0.5">Collected &amp; settled inflow</p>
      </div>

      <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-3 py-2 flex items-center justify-between text-xs">
        <span className="text-gray-600">Total Billed</span>
        <span className="font-semibold text-gray-900 tabular-nums">{formatINR(data.totalRevenue)}</span>
      </div>

      <div className="flex justify-end">
        <FooterLink href="/payment/history?status=paid" label="View collections" />
      </div>
    </div>
  );
}

// 5. Expenses Widget
export function ExpensesWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("expenses.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <p className="text-2xl font-bold text-rose-600 tabular-nums">
          -{formatINR(data.expensesTotal)}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">Total recorded expenses</p>
      </div>

      <div className="space-y-1.5">
        {data.expenseBreakdown.slice(0, 3).map((cat) => (
          <div key={cat.name} className="flex items-center justify-between text-xs">
            <span className="text-gray-600 truncate">{cat.name}</span>
            <span className="font-semibold text-gray-900 tabular-nums">{formatINR(cat.value)}</span>
          </div>
        ))}
        {data.expenseBreakdown.length === 0 && (
          <p className="text-xs text-gray-400">No expense categories recorded</p>
        )}
      </div>

      <div className="flex justify-end">
        <FooterLink href="/finance/expenses" label="View expenses" />
      </div>
    </div>
  );
}

// 6. Recent Transactions Widget
export function RecentTransactionsWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("finance.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="space-y-1.5 overflow-y-auto pr-0.5">
        {data.recentTransactions.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">No recent transactions</p>
        ) : (
          data.recentTransactions.map((tx) => {
            const isInflow = tx.direction === "inflow" || tx.sourceType === "Invoice";
            return (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-gray-50/80 border border-gray-100"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                      isInflow ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
                    }`}
                  >
                    {isInflow ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-900 truncate">{tx.client}</p>
                    <p className="text-[10px] text-gray-400 truncate">{tx.date}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-xs font-bold tabular-nums ${
                      isInflow ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {isInflow ? "+" : "-"}
                    {formatINR(tx.amount)}
                  </p>
                  <span className="text-[9px] font-semibold uppercase text-gray-500">{tx.status}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex justify-end pt-1">
        <FooterLink href="/finance#transactions" label="Full ledger" />
      </div>
    </div>
  );
}

// 7. Upcoming Payments Widget
export function UpcomingPaymentsWidget({ onForbidden }: WidgetProps) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("invoices.view", onForbidden);
  if (!canView) return null;
  if (loading) return <WidgetLoading />;
  if (error || !data) return <WidgetError error={error || "No data"} onRetry={refetch} />;

  const items = [
    ...data.upcomingPayments.map((u) => ({
      id: `inv-${u.id}`,
      name: u.vendor,
      sub: u.invoiceNumber || "Invoice",
      amount: Number(String(u.amount).replace(/[^0-9.-]+/g, "")) || 0,
      dueDate: u.dueDate,
      isOverdue: Boolean(u.isOverdue),
      overdueDays: u.overdueDays || 0,
      kind: "Receivable" as const,
    })),
    ...data.payables
      .filter((p) => p.status !== "PAID")
      .map((p) => ({
        id: `pay-${p.id}`,
        name: p.vendorName,
        sub: p.billNumber || "Vendor Bill",
        amount: p.amount,
        dueDate: p.dueDate,
        isOverdue: new Date(p.dueDate) < new Date(new Date().setHours(0, 0, 0, 0)),
        overdueDays: Math.max(
          0,
          Math.floor((Date.now() - new Date(p.dueDate).getTime()) / (1000 * 60 * 60 * 24))
        ),
        kind: "Payable" as const,
      })),
  ]
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
    .slice(0, 5);

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="space-y-1.5 overflow-y-auto pr-0.5">
        {items.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">No upcoming receivables or payables</p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-gray-50/80 border border-gray-100"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium text-gray-900 truncate">{item.name}</p>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                    {item.kind}
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 truncate">{item.sub}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs font-bold text-gray-900 tabular-nums">
                  {formatINR(item.amount)}
                </p>
                {item.isOverdue ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-red-600 tabular-nums">
                    <AlertTriangle size={10} />
                    {item.overdueDays > 0 ? `${item.overdueDays}d overdue` : "Overdue"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600">
                    <Clock size={10} /> Due Soon
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex justify-end pt-1">
        <FooterLink href="/finance/invoices?view=upcoming" label="View schedule" />
      </div>
    </div>
  );
}

// 8. Quick Actions Widget
export function FinanceQuickActionsWidget({ onForbidden }: WidgetProps) {
  const { hasPermission, permissionsLoaded, isAdmin } = useRBAC();

  const canCreateInvoice = isAdmin || hasPermission("invoices.create") || hasPermission("finance.create");
  const canCreateExpense = isAdmin || hasPermission("expenses.create") || hasPermission("finance.create");
  const canRecordPayment =
    isAdmin ||
    hasPermission("invoices.update") ||
    hasPermission("payments.create") ||
    hasPermission("finance.update");
  const canViewReports = isAdmin || hasPermission("reports.view") || hasPermission("finance.view");

  const actions = [
    {
      label: "+ Create Invoice",
      href: "/finance/invoices?action=create",
      icon: Plus,
      allowed: canCreateInvoice,
      accent: "bg-indigo-50 text-[#4f46e5] border-indigo-100 hover:border-[#4f46e5]",
    },
    {
      label: "+ Log Expense",
      href: "/finance/expenses?action=create",
      icon: Receipt,
      allowed: canCreateExpense,
      accent: "bg-rose-50 text-rose-600 border-rose-100 hover:border-rose-300",
    },
    {
      label: "Record Payment",
      href: "/finance/invoices?action=record-payment",
      icon: CreditCard,
      allowed: canRecordPayment,
      accent: "bg-emerald-50 text-emerald-700 border-emerald-100 hover:border-emerald-300",
    },
    {
      label: "Finance Reports",
      href: "/reports?category=finance",
      icon: BarChart3,
      allowed: canViewReports,
      accent: "bg-amber-50 text-amber-700 border-amber-100 hover:border-amber-300",
    },
  ].filter((a) => a.allowed);

  React.useEffect(() => {
    if (permissionsLoaded && actions.length === 0) {
      onForbidden?.();
    }
  }, [permissionsLoaded, actions.length, onForbidden]);

  if (actions.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-3">
        <Wallet size={18} className="text-gray-300 mb-1" />
        <p className="text-xs text-gray-400">No Finance actions permitted for your role</p>
      </div>
    );
  }

  return (
    <div className="h-full grid grid-cols-2 gap-2.5 content-center">
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <Link
            key={action.label}
            href={action.href}
            onClick={(e) => e.stopPropagation()}
            className={`flex flex-col items-start justify-center gap-1.5 p-3 rounded-xl border transition-all ${action.accent}`}
          >
            <Icon size={16} />
            <span className="text-xs font-semibold leading-tight">{action.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
