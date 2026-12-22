"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, RefreshCw } from "lucide-react";
import {
  fetchInventoryProductById,
  fetchStockMovements,
  fetchStockOverview,
} from "@/lib/api/inventoryApi";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import type { InventoryProduct, StockBalance, StockMovement } from "@/types/inventory";

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";

  const [product, setProduct] = useState<InventoryProduct | null>(null);
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [prod, stock, movs] = await Promise.all([
        fetchInventoryProductById(id),
        fetchStockOverview({ productId: id }).catch(() => ({ balances: [], batches: [] })),
        fetchStockMovements({ productId: id }).catch(() => [] as StockMovement[]),
      ]);
      setProduct(prod);
      setBalances(stock.balances);
      setMovements(movs);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/inventory/products"
            className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                {product?.name || "Product Detail"}
              </h1>
              {product && <ErpStatusBadge status={product.status} />}
            </div>
            <p className="text-xs text-gray-500 font-mono mt-0.5">
              SKU: {product?.sku || id} · UoM: {product?.unitOfMeasure || "—"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <Link
            href={`/inventory/movements?productId=${encodeURIComponent(id)}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <ArrowLeftRight size={14} />
            Transfer / Adjust
          </Link>
        </div>
      </div>

      <InventorySubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint={`/api/inventory/products/${id}`} onRetry={load} />
      )}

      {product && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">SKU Code</p>
            <p className="font-mono font-bold text-gray-900 mt-1">{product.sku}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Category</p>
            <p className="font-bold text-gray-900 mt-1">{product.category}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Unit / Tax Class</p>
            <p className="font-bold text-gray-900 mt-1">
              {product.unitOfMeasure} · {product.taxClass}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Reorder Level</p>
            <p className="font-bold text-gray-900 mt-1">{product.reorderLevel}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase">Standard Cost</p>
            <p className="font-bold text-gray-900 mt-1">
              {product.standardCost != null ? formatCurrencyAmount(product.standardCost) : "—"}
            </p>
          </div>
        </div>
      )}

      {/* Per-Warehouse Balances */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50">
          <h2 className="text-sm font-bold text-gray-900">Warehouse Stock Balances</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                <th className="px-4 py-3">Warehouse / Bin</th>
                <th className="px-4 py-3">On-Hand</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Damaged</th>
                <th className="px-4 py-3">Quarantined</th>
                <th className="px-4 py-3">Returned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {balances.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                    No warehouse balances recorded for this product.
                  </td>
                </tr>
              ) : (
                balances.map((b, i) => (
                  <tr key={b.id || i}>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {b.warehouseName} {b.locationCode ? `(${b.locationCode})` : ""}
                    </td>
                    <td className="px-4 py-3 font-bold">{b.onHand}</td>
                    <td className="px-4 py-3 text-blue-700">{b.reserved}</td>
                    <td className="px-4 py-3 font-bold text-emerald-700">{b.available}</td>
                    <td className="px-4 py-3 text-red-600">{b.damaged}</td>
                    <td className="px-4 py-3 text-amber-700">{b.quarantined}</td>
                    <td className="px-4 py-3">{b.returned}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movement History */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50">
          <h2 className="text-sm font-bold text-gray-900">Stock Movement History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Source Ref</th>
                <th className="px-4 py-3">Reason / User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-gray-600">
                      {formatShortDate(m.movementDate || m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={m.movementType} />
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-900">
                      {m.quantityDelta != null
                        ? m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta
                        : m.quantity}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{m.warehouseName || m.warehouseId}</td>
                    <td className="px-4 py-3 font-mono text-gray-600">
                      {m.sourceReference || m.sourceType || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {m.reason || "—"} · {m.performedByName || "System"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
