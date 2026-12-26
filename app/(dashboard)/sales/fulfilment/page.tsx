"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { ChevronRight, Plus, RefreshCw, Search, Trash2, Truck } from "lucide-react";
import {
  createSalesOrder,
  fetchSalesFulfilmentOrders,
} from "@/lib/api/salesFulfilmentApi";
import { fetchInventoryProducts } from "@/lib/api/inventoryApi";
import { fetchCustomers } from "@/lib/api/customersApi";
import type { CanonicalCustomer } from "@/types/customers";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { Modal } from "@/components/ui/Modal";
import type { SalesFulfilmentOrder } from "@/types/salesFulfilment";
import type { InventoryProduct } from "@/types/inventory";

const STATUS_TABS = [
  "",
  "CONFIRMED",
  "STOCK_RESERVED",
  "PICKING",
  "PACKED",
  "PARTIALLY_DISPATCHED",
  "DISPATCHED",
  "BACKORDER",
  "FAILED_DELIVERY",
  "RETURNED",
  "CANCELLED",
];

function SalesFulfilmentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState<SalesFulfilmentOrder[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [customers, setCustomers] = useState<CanonicalCustomer[]>([]);
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Create order modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [expectedDispatchDate, setExpectedDispatchDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split("T")[0];
  });
  const [lines, setLines] = useState([
    { productId: "", orderedQuantity: "1", unit: "PCS", unitPrice: "0" },
  ]);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orderList, prodList, custRes] = await Promise.all([
        fetchSalesFulfilmentOrders({
          status: statusFilter || undefined,
          search: search || undefined,
        }),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
        fetchCustomers(1, { search: "", lifecycleState: "All States", canonicalType: "All Types", ownerId: "All Owners" }, 50).catch(() => ({ customers: [] as CanonicalCustomer[] })),
      ]);
      setOrders(orderList);
      setProducts(prodList);
      setCustomers((custRes as any).customers || (custRes as any).data || []);
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !customerName.trim() || !shippingAddress.trim()) {
      toast.error("Customer, customer name, and shipping address are required.");
      return;
    }
    const parsedLines = lines
      .map((l) => ({
        productId: l.productId.trim(),
        orderedQuantity: Number(l.orderedQuantity),
        unit: l.unit.trim() || "PCS",
        unitPrice: Number(l.unitPrice) || 0,
      }))
      .filter((l) => l.productId && Number.isFinite(l.orderedQuantity) && l.orderedQuantity > 0);

    if (parsedLines.length === 0) {
      toast.error("Add at least one order line with canonical Product ID and quantity > 0.");
      return;
    }

    setCreating(true);
    try {
      const created = await createSalesOrder({
        customerId,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress: shippingAddress.trim(),
        expectedDispatchDate: expectedDispatchDate || undefined,
        currency: "INR",
        lines: parsedLines,
      });
      toast.success(`Sales order ${created.orderNumber} created.`);
      setCreateOpen(false);
      router.push(`/sales/fulfilment/${created.id}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create sales order.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Sales Fulfilment &amp; Dispatch
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Reserve stock, pick &amp; pack customer orders, confirm dispatches, and track backend stock deductions.
          </p>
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
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus size={14} />
            New Sales Order
          </button>
        </div>
      </div>

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/sales/orders" onRetry={load} />
      )}

      {/* Status Filter Strip */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {STATUS_TABS.map((st) => (
            <button
              key={st || "ALL"}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                statusFilter === st
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
              }`}
            >
              {st ? st.replace(/_/g, " ") : "All"}
            </button>
          ))}
        </div>
        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, challan…"
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer &amp; Destination</th>
                <th className="px-4 py-3">Lines / Progress</th>
                <th className="px-4 py-3">Dispatches</th>
                <th className="px-4 py-3">Stock Trigger</th>
                <th className="px-4 py-3">Expected Dispatch</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Fulfil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-gray-400">
                    Loading customer orders…
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <Truck size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm font-semibold text-gray-700">No sales orders in fulfilment</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Create a customer order or wait for confirmed sales orders from Nitin&apos;s Sales API.
                    </p>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const totalOrdered = order.lines?.reduce((s, l) => s + (l.orderedQuantity || 0), 0) || 0;
                  const totalDispatched = order.lines?.reduce((s, l) => s + (l.dispatchedQuantity || 0), 0) || 0;
                  const totalRemaining = order.lines?.reduce((s, l) => s + (l.remainingQuantity || 0), 0) || 0;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => router.push(`/sales/fulfilment/${order.id}`)}
                      className="hover:bg-gray-50 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-bold text-blue-600 whitespace-nowrap">
                        <div>{order.orderNumber}</div>
                        {order.totalAmount != null && (
                          <div className="text-[11px] font-semibold text-gray-500">
                            {formatCurrencyAmount(order.totalAmount, order.currency)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-gray-900">{order.customerName}</div>
                        <div className="text-[11px] text-gray-500 truncate max-w-xs">
                          {order.shippingAddress}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        <div className="font-semibold">
                          {totalDispatched} / {totalOrdered} dispatched
                        </div>
                        <div className="text-[11px] text-amber-700">
                          {totalRemaining} remaining
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {order.dispatches?.length || 0} shipment(s)
                      </td>
                      <td className="px-4 py-3 text-[11px] font-mono text-gray-600">
                        {order.agreedDeductionTrigger || "CONFIRMED_DISPATCH"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {formatShortDate(order.expectedDispatchDate || order.orderDate)}
                      </td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/sales/fulfilment/${order.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                        >
                          Open <ChevronRight size={13} />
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

      {/* Create Sales Order Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Create Customer Sales Order"
        description="Uses canonical Product IDs for stock reservation, pick/pack, and confirmed dispatch"
        className="bg-white max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-sales-order-form"
              disabled={creating}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl disabled:opacity-50"
            >
              {creating ? "Creating…" : "Create Order"}
            </button>
          </>
        }
      >
        <form id="create-sales-order-form" onSubmit={handleCreateOrder} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Customer Email</label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Expected Dispatch</label>
              <input
                type="date"
                value={expectedDispatchDate}
                onChange={(e) => setExpectedDispatchDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Canonical Customer *</label>
            <select
              required
              value={customerId}
              onChange={(e) => {
                const c = customers.find((x) => x.id === e.target.value);
                setCustomerId(e.target.value);
                if (c) {
                  setCustomerName(c.name);
                  if (c.email) setCustomerEmail(c.email);
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white mb-2"
            >
              <option value="">Select Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Shipping Address *</label>
            <input
              type="text"
              required
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-800">Order Lines</span>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    { productId: "", orderedQuantity: "1", unit: "PCS", unitPrice: "0" },
                  ])
                }
                className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
              >
                <Plus size={13} /> Add Line
              </button>
            </div>
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200"
              >
                <div className="col-span-6">
                  {products.length > 0 ? (
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const prod = products.find((p) => p.id === e.target.value);
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? {
                                  ...l,
                                  productId: e.target.value,
                                  unit: prod?.unitOfMeasure || l.unit,
                                  unitPrice:
                                    prod?.standardCost != null ? String(prod.standardCost) : l.unitPrice,
                                }
                              : l
                          )
                        );
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                    >
                      <option value="">Select canonical SKU…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={line.productId}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l))
                        )
                      }
                      placeholder="Product ID"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                    />
                  )}
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={line.orderedQuantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, orderedQuantity: e.target.value } : l
                        )
                      )
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                      )
                    }
                    placeholder="Unit Price"
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                  />
                </div>
                <div className="col-span-1 flex items-center justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-gray-400 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function SalesFulfilmentPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-xs text-gray-500">Loading sales fulfilment…</div>}
    >
      <SalesFulfilmentContent />
    </Suspense>
  );
}
