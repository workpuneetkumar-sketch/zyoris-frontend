"use client";

import Link from "next/link";
import { RefreshCw, AlertCircle, IndianRupee, ArrowUpRight } from "lucide-react";
import { useFinanceWidgetData, formatINR } from "./useFinanceWidgetData";

export function RevenueWidget({ onForbidden }: { isPreview?: boolean; onForbidden?: () => void }) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("finance.view", onForbidden);

  if (!canView) return null;

  if (loading) {
    return (
      <div className="h-full flex flex-col justify-between gap-2 animate-pulse p-1">
        <div className="space-y-2">
          <div className="h-7 w-28 bg-gray-200 rounded" />
          <div className="h-3 w-32 bg-gray-100 rounded" />
        </div>
        <div className="h-14 bg-gray-50 rounded-xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-2 p-3 text-center">
        <AlertCircle size={18} className="text-red-400" />
        <p className="text-xs text-gray-500">{error || "Failed to load revenue summary"}</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            refetch();
          }}
          className="flex items-center gap-1 text-xs text-[#4f46e5] hover:underline"
        >
          <RefreshCw size={11} /> Retry
        </button>
      </div>
    );
  }

  const netProfit = data.totalRevenue - data.expensesTotal;
  const isPositive = netProfit >= 0;

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-2xl font-bold text-gray-900 tabular-nums">
            {formatINR(data.totalRevenue)}
          </p>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
              isPositive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
            }`}
          >
            Net {isPositive ? "+" : ""}
            {formatINR(netProfit)}
          </span>
        </div>
        <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
          <IndianRupee size={11} className="text-[#4f46e5]" />
          Total billed revenue
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100 text-xs">
        <div className="rounded-xl bg-emerald-50/60 px-2.5 py-2">
          <p className="text-[10px] text-emerald-700">Collected</p>
          <p className="font-bold text-emerald-700 tabular-nums">
            +{formatINR(data.collectionsTotal)}
          </p>
        </div>
        <div className="rounded-xl bg-indigo-50/60 px-2.5 py-2">
          <p className="text-[10px] text-[#4f46e5]">Receivable</p>
          <p className="font-bold text-[#4f46e5] tabular-nums">
            {formatINR(data.receivablesTotal)}
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <Link
          href="/finance"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4f46e5] hover:text-indigo-700"
        >
          Finance overview <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}
