"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutGrid,
  CreditCard,
  FileText,
  Receipt,
  BookOpen,
  FileSpreadsheet,
  BookMarked,
  CalendarRange,
  SlidersHorizontal,
  Banknote,
  Building2,
  Landmark,
  BarChart3,
  type LucideIcon,
} from "lucide-react";

interface FinanceTabItem {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
}

const TABS: FinanceTabItem[] = [
  { id: "overview", href: "/finance", label: "Overview", icon: LayoutGrid },
  { id: "razorpay", href: "/finance?tab=razorpay", label: "Razorpay Synced Data", icon: CreditCard },
  { id: "invoices", href: "/finance/invoices", label: "Invoices", icon: FileText },
  { id: "ar", href: "/finance/ar", label: "AR & Collections", icon: Banknote },
  { id: "expenses", href: "/finance/expenses", label: "Expenses", icon: Receipt },
  { id: "coa", href: "/finance/chart-of-accounts", label: "Chart of Accounts", icon: BookOpen },
  { id: "journals", href: "/finance/journal-entries", label: "Journal Entries", icon: FileSpreadsheet },
  { id: "ledger", href: "/finance/ledger", label: "Account Ledger", icon: BookMarked },
  { id: "fiscal", href: "/finance/fiscal-periods", label: "Fiscal & Periods", icon: CalendarRange },
  { id: "gl-settings", href: "/finance/gl-settings", label: "GL Settings", icon: SlidersHorizontal },
  { id: "ap", href: "/finance/ap", label: "AP & Payables", icon: Building2 },
  { id: "banking", href: "/finance/banking", label: "Bank Reconciliation", icon: Landmark },
  { id: "reports", href: "/finance/financial-reports", label: "Financial Reports", icon: BarChart3 },
];

function FinanceSubNavInner() {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab")?.toLowerCase();

  const isTabActive = (tab: FinanceTabItem): boolean => {
    if (tab.id === "overview") {
      return pathname === "/finance" && tabParam !== "razorpay";
    }
    if (tab.id === "razorpay") {
      return pathname === "/finance" && tabParam === "razorpay";
    }
    return pathname === tab.href || pathname.startsWith(`${tab.href}/`);
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-1.5 shadow-sm overflow-x-auto">
      <div className="flex items-center gap-1 min-w-max">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = isTabActive(tab);
          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function FinanceSubNav() {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-gray-200 rounded-2xl p-1.5 shadow-sm h-[46px]" />
      }
    >
      <FinanceSubNavInner />
    </Suspense>
  );
}
