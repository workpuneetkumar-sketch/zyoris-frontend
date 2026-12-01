"use client";

import Link from "next/link";
import { RefreshCw, AlertCircle, TrendingUp, TrendingDown, ArrowUpRight } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useFinanceWidgetData, formatINR } from "./useFinanceWidgetData";

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: any[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-100 rounded-xl shadow-lg p-2.5 text-xs">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map((entry) => (
        <p
          key={entry.name}
          className="tabular-nums"
          style={{ color: entry.color }}
        >
          {entry.name}: {formatINR(entry.value ?? 0)}
        </p>
      ))}
    </div>
  );
}

export function CashFlowWidget({ onForbidden }: { isPreview?: boolean; onForbidden?: () => void }) {
  const { canView, data, loading, error, refetch } = useFinanceWidgetData("finance.view", onForbidden);

  if (!canView) return null;

  if (loading) {
    return (
      <div className="h-full flex flex-col gap-2 animate-pulse p-1">
        <div className="h-6 w-32 bg-gray-200 rounded" />
        <div className="flex-1 bg-gray-50 rounded-xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-2 p-3 text-center">
        <AlertCircle size={18} className="text-red-400" />
        <p className="text-xs text-gray-500">{error || "Failed to load cash flow"}</p>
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

  const isPositive = data.netCashFlow >= 0;
  const chartData = data.cashFlowSeries.slice(-6).map((p) => ({
    month: p.month,
    Inflow: p.inflow,
    Outflow: p.outflow,
  }));

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-2 px-1">
        <div className="flex items-center gap-4">
          <div>
            <p className="text-[10px] text-gray-500">Inflow</p>
            <p className="text-sm font-bold text-emerald-600 tabular-nums">
              +{formatINR(data.cashInflow)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-gray-500">Outflow</p>
            <p className="text-sm font-bold text-rose-600 tabular-nums">
              -{formatINR(data.cashOutflow)}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-gray-500">Net Cash Flow</p>
          <p
            className={`text-sm font-bold flex items-center justify-end gap-1 tabular-nums ${
              isPositive ? "text-emerald-600" : "text-red-600"
            }`}
          >
            {isPositive ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {isPositive ? "+" : ""}
            {formatINR(data.netCashFlow)}
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-gray-400">
            No cash flow history yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
              <YAxis
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="Inflow" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Outflow" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="flex justify-end pt-1">
        <Link
          href="/finance"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4f46e5] hover:text-indigo-700"
        >
          Cash flow details <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}
