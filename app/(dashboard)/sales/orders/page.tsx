"use client";

import { useEffect, useState } from "react";
import { Plus, RefreshCw, Send, CheckCircle, XCircle, AlertTriangle, Eye, Edit3 } from "lucide-react";
import { toast } from "react-toastify";
import {
  SalesOrderDto,
  listSalesOrders,
  getSalesOrder,
  createSalesOrder,
  updateSalesOrder,
  submitSalesOrder,
  confirmSalesOrder,
  cancelSalesOrder,
} from "@/lib/api/salesOrdersApi";
import { fetchCustomers } from "@/lib/api/customersApi";
import { fetchInventoryProducts } from "@/lib/api/inventoryApi";
import type { CanonicalCustomer } from "@/types/customers";
import type { InventoryProduct } from "@/types/inventory";

export default function SalesOrdersPage() {
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CanonicalCustomer[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<SalesOrderDto | null>(null);
  const [editingOrder, setEditingOrder] = useState<SalesOrderDto | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [itemName, setItemName] = useState("");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("1000");
  const [taxRate, setTaxRate] = useState("0");
  const [paymentTerms, setPaymentTerms] = useState("NET_30");
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [oRes, cRes, pRes] = await Promise.all([
        listSalesOrders(statusFilter ? { status: statusFilter } : undefined),
        fetchCustomers(1, { search: "", lifecycleState: "All States", canonicalType: "All Types", ownerId: "All Owners" }, 50),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
      ]);
      setOrders(oRes.data || []);
      setCustomers(cRes.customers || []);
      setProducts(pRes || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load sales orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      toast.error("Customer is required");
      return;
    }
    if (!itemName.trim()) {
      toast.error("Item name is required");
      return;
    }
    setSaving(true);
    try {
      await createSalesOrder({
        customerId,
        currency: "INR",
        paymentTerms: paymentTerms || undefined,
        taxRate: Number(taxRate) || 0,
        items: [{ ...(productId ? { productId } : {}), name: itemName.trim(), quantity: Number(qty) || 1, unitPrice: Number(unitPrice) || 0, taxRate: Number(taxRate) || 0 }],
      });
      toast.success("Sales order created");
      setCreateOpen(false);
      setProductId("");
      setItemName("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create sales order");
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (fn: () => Promise<any>, successMsg: string) => {
    try {
      const res = await fn();
      if (res?.stockReservation?.status === "BLOCKED_PENDING_INVENTORY_CONTRACT") {
        toast.warning(`${successMsg} (Stock reservation BLOCKED: pending Siddhant's Inventory contract)`);
      } else {
        toast.success(successMsg);
      }
      await loadData();
      if (selectedOrder) {
        const refreshed = await getSalesOrder(selectedOrder.id);
        setSelectedOrder(refreshed);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Action failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Sales Orders</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Manage sales order lifecycle, credit checks, and audit history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)]"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={loadData}
            className="h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] flex items-center gap-1.5"
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-9 px-4 rounded-lg text-white text-sm font-semibold flex items-center gap-1.5"
            style={{ background: "var(--color-primary)" }}
          >
            <Plus size={15} /> New Sales Order
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-[var(--color-border)] text-xs uppercase text-[var(--color-text-muted)]">
            <tr>
              <th className="px-4 py-3">Order #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Credit / Stock</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                  Loading sales orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                  No sales orders found.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-[var(--color-surface-hover)]/40">
                  <td className="px-4 py-3 font-medium text-[var(--color-text)]">{o.orderNumber}</td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                    {o.customer?.name || o.customerId}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium border border-[var(--color-border)]">
                      {o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {!o.creditCheckPassed ? (
                      <span className="text-rose-400 inline-flex items-center gap-1">
                        <AlertTriangle size={12} /> Credit limit exceeded
                      </span>
                    ) : (
                      <span className="text-amber-400">Stock: BLOCKED (Siddhant)</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium">
                    {o.currency} {Number(o.totalAmount).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const detail = await getSalesOrder(o.id);
                          setSelectedOrder(detail);
                        }}
                        className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1"
                      >
                        <Eye size={12} /> View
                      </button>
                      {o.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder(o);
                            setProductId(o.items?.[0]?.productId || "");
                            setItemName(o.items?.[0]?.name || "");
                            setQty(String(o.items?.[0]?.quantity ?? 1));
                            setUnitPrice(String(o.items?.[0]?.unitPrice ?? 0));
                            setTaxRate(String(o.taxRate ?? 0));
                            setPaymentTerms(o.paymentTerms || "NET_30");
                          }}
                          className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1"
                        >
                          <Edit3 size={12} /> Edit
                        </button>
                      )}
                      {o.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => handleAction(() => submitSalesOrder(o.id), "Order submitted")}
                          className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1"
                        >
                          <Send size={12} /> Submit
                        </button>
                      )}
                      {(o.status === "DRAFT" || o.status === "SUBMITTED") && (
                        <button
                          type="button"
                          onClick={() => handleAction(() => confirmSalesOrder(o.id), "Order confirmed")}
                          className="px-2.5 py-1 rounded border border-emerald-500/30 text-emerald-500 text-xs hover:bg-emerald-500/10 inline-flex items-center gap-1"
                        >
                          <CheckCircle size={12} /> Confirm
                        </button>
                      )}
                      {(o.status === "DRAFT" || o.status === "SUBMITTED" || o.status === "CONFIRMED") && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingOrderId(o.id);
                            setCancelReason("");
                          }}
                          className="px-2.5 py-1 rounded border border-rose-500/30 text-rose-400 text-xs hover:bg-rose-500/10 inline-flex items-center gap-1"
                        >
                          <XCircle size={12} /> Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-[var(--color-text)]">New Sales Order</h2>
            <div>
              <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Customer *</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
                className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                <option value="">Select Customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Catalog Product (optional for non-stock items)</label>
                <select
                  value={productId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setProductId(pid);
                    const prod = products.find((p) => p.id === pid);
                    if (prod) {
                      setItemName(prod.name);
                      if (!unitPrice || Number(unitPrice) === 0 || unitPrice === "1000") {
                        setUnitPrice(String(Number(prod.standardCost) || 0));
                      }
                    }
                  }}
                  className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  <option value="">Non-stock / Custom item (free text)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku ? `${p.sku} — ${p.name}` : p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Item Name *</label>
                <input
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  required
                  className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  placeholder="Product / Service"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Quantity</label>
                <input type="number" min="0.001" step="0.001" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Unit Price</label>
                <input type="number" min="0" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Tax Rate %</label>
                <input type="number" min="0" max="100" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Payment Terms</label>
                <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg text-white text-sm font-semibold" style={{ background: "var(--color-primary)" }}>
                {saving ? "Saving..." : "Create Order"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                await updateSalesOrder(editingOrder.id, {
                  paymentTerms: paymentTerms || null,
                  taxRate: Number(taxRate) || 0,
                  items: [{ ...(productId ? { productId } : {}), name: itemName.trim() || "Item", quantity: Number(qty) || 1, unitPrice: Number(unitPrice) || 0, taxRate: Number(taxRate) || 0 }],
                });
                toast.success("Sales order updated");
                setEditingOrder(null);
                await loadData();
              } catch (err: any) {
                toast.error(err?.response?.data?.message || err?.message || "Failed to update sales order");
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-[var(--color-text)]">Edit Sales Order ({editingOrder.orderNumber})</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Item Name *</label>
                <input value={itemName} onChange={(e) => setItemName(e.target.value)} required className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Quantity</label>
                <input type="number" min="0.001" step="0.001" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Unit Price</label>
                <input type="number" min="0" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Tax Rate %</label>
                <input type="number" min="0" max="100" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Payment Terms</label>
                <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingOrder(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg text-white text-sm font-semibold" style={{ background: "var(--color-primary)" }}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--color-text)]">{selectedOrder.orderNumber}</h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Customer: {selectedOrder.customer?.name || selectedOrder.customerId} • Status: {selectedOrder.status}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)} className="h-8 px-3 rounded-lg border border-[var(--color-border)] text-xs">
                Close
              </button>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
              Stock Reservation Status: <strong>{selectedOrder.stockReservationStatus}</strong> — Blocked pending Siddhant&apos;s Inventory service contract.
            </div>

            {!selectedOrder.creditCheckPassed && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {selectedOrder.creditCheckMessage}
              </div>
            )}

            <div className="border border-[var(--color-border)] rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--color-background-secondary)] text-[var(--color-text-muted)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-3 py-2 text-right">Tax</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {selectedOrder.items.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="px-3 py-2">{it.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{it.quantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(it.unitPrice).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(it.taxAmount || 0).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{Number(it.lineTotal || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedOrder.audits && selectedOrder.audits.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase text-[var(--color-text-muted)]">Audit History</h3>
                <div className="space-y-1 text-xs">
                  {selectedOrder.audits.map((a) => (
                    <div key={a.id} className="flex justify-between rounded border border-[var(--color-border)] px-3 py-1.5">
                      <span className="font-medium">{a.action}</span>
                      <span className="text-[var(--color-text-muted)]">{new Date(a.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {cancellingOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (cancelReason.trim().length < 3) return toast.error("Reason (min 3 chars) required");
              const id = cancellingOrderId;
              setCancellingOrderId(null);
              await handleAction(() => cancelSalesOrder(id, cancelReason.trim()), "Order cancelled");
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--color-text)]">Cancel Sales Order</h3>
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Cancellation reason *" required minLength={3} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancellingOrderId(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Close</button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-rose-600 text-white text-sm font-semibold">Confirm Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
