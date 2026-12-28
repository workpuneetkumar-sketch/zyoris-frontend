"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { fetchStockOverview, fetchWarehouses } from "@/lib/api/inventoryApi";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import type { StockBalance, StockBatchRecord, Warehouse } from "@/types/inventory";

export default function InventoryStockOverviewPage() {
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [batches, setBatches] = useState<StockBatchRecord[]>([]);
  const [valuationMethod, setValuationMethod] = useState<string | undefined>(undefined);
  const [totalValue, setTotalValue] = useState<number | undefined>(undefined);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  const [tab, setTab] = useState<"BALANCES" | "BATCHES" | "VALUATION">("BALANCES");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "LOW_STOCK" | "QUARANTINED" | "DAMAGED">("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overview, whList] = await Promise.all([
        fetchStockOverview({
          warehouseId: warehouseFilter || undefined,
          includeValuation: true,
          includeBatches: true,
        }),
        fetchWarehouses().catch(() => [] as Warehouse[]),
      ]);
      setBalances(overview.balances);
      setBatches(overview.batches);
      setValuationMethod(overview.valuationMethod);
      setTotalValue(overview.totalInventoryValue);
      setWarehouses(whList);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [warehouseFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return balances.filter((b) => {
      if (statusFilter === "LOW_STOCK" && !(b.belowReorder || b.available <= b.reorderLevel)) {
        return false;
      }
      if (statusFilter === "QUARANTINED" && b.quarantined <= 0) return false;
      if (statusFilter === "DAMAGED" && b.damaged <= 0) return false;
      if (!q) return true;
      return (
        b.sku.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q) ||
        b.warehouseName.toLowerCase().includes(q) ||
        (b.locationCode || "").toLowerCase().includes(q)
      );
    });
  }, [balances, statusFilter, search]);

  const summary = useMemo(() => {
    let onHand = 0;
    let available = 0;
    let reserved = 0;
    let quarantined = 0;
    let damaged = 0;
    let lowStock = 0;
    let computedValue = 0;

    for (const b of balances) {
      onHand += b.onHand || 0;
      available += b.available || 0;
      reserved += b.reserved || 0;
      quarantined += b.quarantined || 0;
      damaged += b.damaged || 0;
      if (b.belowReorder || b.available <= b.reorderLevel) lowStock += 1;
      computedValue += b.totalValue || 0;
    }
    return {
      onHand,
      available,
      reserved,
      quarantined,
      damaged,
      lowStock,
      value: totalValue ?? computedValue,
    };
  }, [balances, totalValue]);

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Inventory &amp; Warehouse Overview
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Official stock balances from the backend ledger across warehouses, bins, batches, and valuation.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh Ledger
          </button>
          <Link
            href="/inventory/movements?action=TRANSFER"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <ArrowLeftRight size={14} />
            Transfer / Adjust Stock
          </Link>
        </div>
      </div>

      <InventorySubNav />

      {error && <ErpErrorBanner error={error} endpoint="/api/inventory/stock" onRetry={load} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase">On-Hand</p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">{summary.onHand}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase">Available (Usable)</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{summary.available}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase">Reserved</p>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">{summary.reserved}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase">Quarantined / Damaged</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">
            {summary.quarantined} / <span className="text-red-600">{summary.damaged}</span>
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase">Below Reorder</p>
          <p className="text-2xl font-extrabold text-red-600 mt-1">{summary.lowStock}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase">
            Valuation ({valuationMethod || "Server"})
          </p>
          <p className="text-xl font-extrabold text-gray-900 mt-1">
            {formatCurrencyAmount(summary.value)}
          </p>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {(["BALANCES", "BATCHES", "VALUATION"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                tab === t
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
              }`}
            >
              {t === "BALANCES"
                ? "Stock Balances"
                : t === "BATCHES"
                ? `Batches / Serials (${batches.length})`
                : "Valuation Report"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
          >
            <option value="">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
          >
            <option value="ALL">All Stock States</option>
            <option value="LOW_STOCK">Below Reorder Level</option>
            <option value="QUARANTINED">Has Quarantined</option>
            <option value="DAMAGED">Has Damaged</option>
          </select>

          <div className="relative min-w-[220px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, product, bin…"
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {tab === "BALANCES" && (
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  <th className="px-4 py-3">SKU / Product</th>
                  <th className="px-4 py-3">Warehouse &amp; Bin</th>
                  <th className="px-4 py-3">On-Hand</th>
                  <th className="px-4 py-3">Reserved</th>
                  <th className="px-4 py-3" title="Ordered by confirmed sales orders and not dispatched yet">Committed</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3">Damaged</th>
                  <th className="px-4 py-3">Quarantined</th>
                  <th className="px-4 py-3">Returned</th>
                  <th className="px-4 py-3">Reorder</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-gray-400">
                      Loading stock ledger…
                    </td>
                  </tr>
                ) : filteredBalances.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-12 text-center">
                      <Boxes size={28} className="mx-auto text-gray-300 mb-2" />
                      <p className="text-sm font-semibold text-gray-700">No stock balances found</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Receive goods via GRN or post an opening adjustment to populate warehouse stock.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredBalances.map((b, idx) => {
                    const low = b.belowReorder || b.available <= b.reorderLevel;
                    return (
                      <tr key={b.id || `${b.productId}-${b.warehouseId}-${idx}`} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <Link
                            href={`/inventory/products/${b.productId}`}
                            className="font-bold text-blue-600 hover:underline"
                          >
                            {b.productName}
                          </Link>
                          <div className="text-[10px] font-mono text-gray-400">
                            {b.sku} · {b.unitOfMeasure}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-gray-900">{b.warehouseName}</div>
                          {b.locationCode && (
                            <div className="text-[10px] font-mono text-gray-400">Bin {b.locationCode}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-gray-900">{b.onHand}</td>
                        <td className="px-4 py-3 text-blue-700 font-semibold">{b.reserved}</td>
                        <td className="px-4 py-3 text-gray-700">{b.committed ?? 0}</td>
                        <td className="px-4 py-3 font-extrabold text-emerald-700">
                          {b.available}
                          {Boolean(b.expired) && (
                            <div className="text-[10px] font-semibold text-red-600">{b.expired} expired, left out</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-red-600 font-semibold">{b.damaged}</td>
                        <td className="px-4 py-3 text-amber-700 font-semibold">{b.quarantined}</td>
                        <td className="px-4 py-3 text-gray-700">{b.returned}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              low ? "text-red-600" : "text-gray-600"
                            }`}
                          >
                            {low && <AlertTriangle size={12} />}
                            {b.reorderLevel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <Link
                            href={`/inventory/movements?productId=${encodeURIComponent(
                              b.productId
                            )}&warehouseId=${encodeURIComponent(b.warehouseId)}`}
                            className="text-blue-600 font-semibold hover:underline"
                          >
                            Move / Adjust
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "BATCHES" && (
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                  <th className="px-4 py-3">Batch / Serial</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Warehouse / Bin</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-gray-400">
                      No batch or serial records tracked yet.
                    </td>
                  </tr>
                ) : (
                  batches.map((batch) => (
                    <tr key={batch.id}>
                      <td className="px-4 py-3 font-mono font-bold text-gray-900">
                        {batch.batchNumber || "—"}
                        {batch.serialNumber && (
                          <div className="text-[10px] text-gray-500">SN: {batch.serialNumber}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900">
                          {batch.productName || batch.productId}
                        </div>
                        <div className="text-[10px] font-mono text-gray-400">{batch.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {batch.warehouseName || batch.warehouseId}
                        {batch.locationCode ? ` / ${batch.locationCode}` : ""}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            batch.isExpired
                              ? "text-red-600 font-bold"
                              : batch.isExpiringSoon
                              ? "text-amber-700 font-bold"
                              : "text-gray-700"
                          }
                        >
                          {formatShortDate(batch.expiryDate)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">{batch.quantity}</td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={batch.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "VALUATION" && (
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between text-xs">
            <span className="font-bold text-gray-800">
              Inventory Valuation Method:{" "}
              <span className="text-blue-700">{valuationMethod || "Returned by backend ledger"}</span>
            </span>
            <span className="font-extrabold text-gray-900">
              Total Valuation: {formatCurrencyAmount(summary.value)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                  <th className="px-4 py-3">SKU / Product</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3">On-Hand Qty</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Unit Cost</th>
                  <th className="px-4 py-3 text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredBalances.map((b, i) => (
                  <tr key={b.id || i}>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {b.sku} — {b.productName}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{b.warehouseName}</td>
                    <td className="px-4 py-3">
                      {b.onHand} {b.unitOfMeasure}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {b.valuationMethod || valuationMethod || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {b.unitCost != null ? formatCurrencyAmount(b.unitCost) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-gray-900">
                      {b.totalValue != null ? formatCurrencyAmount(b.totalValue) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
