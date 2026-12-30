"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw, CheckCircle, XCircle, Send, ArrowRight, Eye, Edit3 } from "lucide-react";
import { toast } from "react-toastify";
import {
  QuoteDto,
  listQuotes,
  getQuote,
  createQuote,
  updateQuote,
  submitQuote,
  confirmQuote,
  cancelQuote,
  convertQuoteToOrder,
} from "@/lib/api/salesOrdersApi";
import { fetchCustomers } from "@/lib/api/customersApi";
import { fetchInventoryProducts } from "@/lib/api/inventoryApi";
import type { CanonicalCustomer } from "@/types/customers";
import type { InventoryProduct } from "@/types/inventory";

export default function SalesQuotesPage() {
  const router = useRouter();
  const [quotes, setQuotes] = useState<QuoteDto[]>([]);
  const [customers, setCustomers] = useState<CanonicalCustomer[]>([]);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState<QuoteDto | null>(null);
  const [editingQuote, setEditingQuote] = useState<QuoteDto | null>(null);
  const [cancellingQuoteId, setCancellingQuoteId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [itemName, setItemName] = useState("");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("1000");
  const [discountPct, setDiscountPct] = useState("0");
  const [taxAmount, setTaxAmount] = useState("0");
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [qRes, cRes, pRes] = await Promise.all([
        listQuotes(statusFilter ? { status: statusFilter } : undefined),
        fetchCustomers(1, { search: "", lifecycleState: "All States", canonicalType: "All Types", ownerId: "All Owners" }, 50),
        fetchInventoryProducts({ status: "ACTIVE" }).catch(() => [] as InventoryProduct[]),
      ]);
      setQuotes(qRes.data || []);
      setCustomers(cRes.customers || []);
      setProducts(pRes || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to load quotations");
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
    if (!itemName.trim()) {
      toast.error("Item name is required");
      return;
    }
    setSaving(true);
    try {
      await createQuote({
        ...(customerId ? { customerId } : {}),
        currency: "INR",
        discountPercentage: Number(discountPct) || 0,
        taxAmount: Number(taxAmount) || 0,
        items: [{ ...(productId ? { productId } : {}), name: itemName.trim(), quantity: Number(qty) || 1, unitPrice: Number(unitPrice) || 0 }],
      });
      toast.success("Quotation created");
      setCreateOpen(false);
      setProductId("");
      setItemName("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create quotation");
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (fn: () => Promise<any>, successMsg: string) => {
    try {
      await fn();
      toast.success(successMsg);
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Action failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Quotations</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Create, submit, confirm, cancel, and convert quotations to Sales Orders.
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
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="SENT">Sent</option>
            <option value="APPROVED">Approved</option>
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
            <Plus size={15} /> New Quotation
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-[var(--color-border)] text-xs uppercase text-[var(--color-text-muted)]">
            <tr>
              <th className="px-4 py-3">Quote #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                  Loading quotations...
                </td>
              </tr>
            ) : quotes.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                  No quotations found.
                </td>
              </tr>
            ) : (
              quotes.map((q) => (
                <tr key={q.id} className="hover:bg-[var(--color-surface-hover)]/40">
                  <td className="px-4 py-3 font-medium text-[var(--color-text)]">{q.quoteNumber}</td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                    {q.customer?.name || q.customerId || "Unlinked"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium border border-[var(--color-border)]">
                      {q.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium">
                    {q.currency} {Number(q.totalAmount).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const detail = await getQuote(q.id);
                          setSelectedQuote(detail);
                        }}
                        className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1"
                      >
                        <Eye size={12} /> View
                      </button>
                      {q.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuote(q);
                            setCustomerId(q.customerId || "");
                            setProductId(q.items?.[0]?.productId || "");
                            setItemName(q.items?.[0]?.name || "");
                            setQty(String(q.items?.[0]?.quantity ?? 1));
                            setUnitPrice(String(q.items?.[0]?.unitPrice ?? 0));
                            setDiscountPct(String(q.discountPercentage ?? 0));
                            setTaxAmount(String(q.taxAmount ?? 0));
                          }}
                          className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1"
                        >
                          <Edit3 size={12} /> Edit
                        </button>
                      )}
                      {q.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => handleAction(() => submitQuote(q.id), "Quote submitted")}
                          className="px-2.5 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-hover)] inline-flex items-center gap-1"
                        >
                          <Send size={12} /> Submit
                        </button>
                      )}
                      {(q.status === "DRAFT" || q.status === "SENT" || q.status === "PENDING_APPROVAL") && (
                        <button
                          type="button"
                          onClick={() => handleAction(() => confirmQuote(q.id), "Quote confirmed")}
                          className="px-2.5 py-1 rounded border border-emerald-500/30 text-emerald-500 text-xs hover:bg-emerald-500/10 inline-flex items-center gap-1"
                        >
                          <CheckCircle size={12} /> Confirm
                        </button>
                      )}
                      {q.customerId && q.status !== "CANCELLED" && q.status !== "REJECTED" && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(async () => {
                              await convertQuoteToOrder(q.id);
                              router.push("/sales/orders");
                            }, "Converted to Sales Order")
                          }
                          className="px-2.5 py-1 rounded text-white text-xs inline-flex items-center gap-1"
                          style={{ background: "var(--color-primary)" }}
                        >
                          <ArrowRight size={12} /> To Order
                        </button>
                      )}
                      {q.status !== "SIGNED" && q.status !== "CANCELLED" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingQuoteId(q.id);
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
            <h2 className="text-base font-bold text-[var(--color-text)]">New Quotation</h2>
            <div>
              <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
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
                  placeholder="Enterprise Subscription"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Quantity</label>
                <input type="number" min="1" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Unit Price</label>
                <input type="number" min="0" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Discount %</label>
                <input type="number" min="0" max="100" step="0.01" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Tax Amount</label>
                <input type="number" min="0" step="0.01" value={taxAmount} onChange={(e) => setTaxAmount(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg text-white text-sm font-semibold" style={{ background: "var(--color-primary)" }}>
                {saving ? "Saving..." : "Create Quotation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                await updateQuote(editingQuote.id, {
                  customerId: customerId || null,
                  discountPercentage: Number(discountPct) || 0,
                  taxAmount: Number(taxAmount) || 0,
                  items: [{ ...(productId ? { productId } : {}), name: itemName.trim() || "Item", quantity: Number(qty) || 1, unitPrice: Number(unitPrice) || 0 }],
                });
                toast.success("Quotation updated");
                setEditingQuote(null);
                await loadData();
              } catch (err: any) {
                toast.error(err?.response?.data?.message || err?.message || "Failed to update quotation");
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-[var(--color-text)]">Edit Quotation ({editingQuote.quoteNumber})</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Item Name *</label>
                <input value={itemName} onChange={(e) => setItemName(e.target.value)} required className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Quantity</label>
                <input type="number" min="1" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Unit Price</label>
                <input type="number" min="0" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Discount %</label>
                <input type="number" min="0" max="100" step="0.01" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-[var(--color-text-secondary)]">Tax Amount</label>
                <input type="number" min="0" step="0.01" value={taxAmount} onChange={(e) => setTaxAmount(e.target.value)} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingQuote(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="h-9 px-4 rounded-lg text-white text-sm font-semibold" style={{ background: "var(--color-primary)" }}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--color-text)]">{selectedQuote.quoteNumber}</h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Status: {selectedQuote.status} • Total: {selectedQuote.currency} {Number(selectedQuote.totalAmount).toFixed(2)}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedQuote(null)} className="h-8 px-3 rounded-lg border border-[var(--color-border)] text-xs">
                Close
              </button>
            </div>
            <div className="border border-[var(--color-border)] rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--color-background-secondary)] text-[var(--color-text-muted)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {(selectedQuote.items || []).map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="px-3 py-2">{it.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{it.quantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{Number(it.unitPrice).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{Number(it.totalPrice ?? it.quantity * it.unitPrice).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {cancellingQuoteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (cancelReason.trim().length < 3) return toast.error("Reason (min 3 chars) required");
              const id = cancellingQuoteId;
              setCancellingQuoteId(null);
              await handleAction(() => cancelQuote(id, cancelReason.trim()), "Quote cancelled");
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--color-text)]">Cancel Quotation</h3>
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Cancellation reason *" required minLength={3} className="w-full h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancellingQuoteId(null)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">Close</button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-rose-600 text-white text-sm font-semibold">Confirm Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
