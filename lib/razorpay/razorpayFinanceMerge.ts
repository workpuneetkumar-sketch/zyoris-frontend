export interface FinanceTransactionItem {
  id: string;
  date: string;
  isoDate?: string;
  client: string;
  category: string;
  amount: number;
  status: "Received" | "Paid" | "Approved" | "Pending";
  direction?: "inflow" | "outflow";
  sourceType?: "Invoice" | "Expense" | "Payable";
  href?: string;
}

export function mergeRazorpaySyncedPaymentsIntoTransactions<
  T extends FinanceTransactionItem,
>(
  existingTxns: T[],
  syncedPayments: Array<{
    externalId: string;
    normalizedData?: Record<string, any> | null;
    rawPayload?: Record<string, any> | null;
    externalUpdatedAt?: string | null;
    syncedAt?: string | null;
  }>,
  existingInvoices: Array<{
    id: string;
    razorpayOrderId?: string | null;
    razorpayPaymentId?: string | null;
  }>
): T[] {
  const seenIds = new Set<string>(existingTxns.map((t) => t.id));
  const invoiceKeys = new Set<string>();
  for (const inv of existingInvoices) {
    if (inv.id) invoiceKeys.add(inv.id);
    if (inv.razorpayOrderId) invoiceKeys.add(inv.razorpayOrderId);
    if (inv.razorpayPaymentId) invoiceKeys.add(inv.razorpayPaymentId);
  }

  const merged: FinanceTransactionItem[] = [...existingTxns];
  for (const rec of syncedPayments) {
    const norm = rec.normalizedData ?? {};
    const raw = rec.rawPayload ?? {};
    const status = String(norm.status ?? raw.status ?? "").toLowerCase();
    if (status !== "captured") continue;

    const paymentId = String(rec.externalId || norm.id || raw.id || "").trim();
    const orderId = String(norm.orderId ?? raw.order_id ?? "").trim();
    const invoiceId = String(norm.invoiceId ?? raw.invoice_id ?? "").trim();
    if (!paymentId || seenIds.has(paymentId)) continue;
    if ((orderId && invoiceKeys.has(orderId)) || (invoiceId && invoiceKeys.has(invoiceId))) {
      continue;
    }

    const rawAmountMinor = Number(raw.amount ?? norm.amountMinor ?? 0);
    const majorAmount =
      typeof norm.amount === "number" &&
      Number.isFinite(norm.amount) &&
      norm.amount > 0 &&
      raw.amount === undefined
        ? norm.amount
        : Number.isFinite(rawAmountMinor)
          ? rawAmountMinor / 100
          : 0;
    if (majorAmount <= 0) continue;

    const createdSec = Number(raw.created_at);
    const iso =
      Number.isFinite(createdSec) && createdSec > 0
        ? new Date(createdSec * 1000).toISOString()
        : rec.externalUpdatedAt || rec.syncedAt || new Date().toISOString();
    const d = new Date(iso);
    const dateStr = d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    seenIds.add(paymentId);
    merged.push({
      id: paymentId,
      date: dateStr,
      isoDate: iso,
      client: String(
        norm.email ?? raw.email ?? norm.contact ?? raw.contact ?? (orderId || paymentId)
      ),
      category: `Razorpay (${String(norm.method ?? raw.method ?? "payment").toUpperCase()})`,
      amount: majorAmount,
      status: "Received",
      direction: "inflow",
      sourceType: "Invoice",
      href: "/finance?tab=razorpay",
    });
  }

  merged.sort((a, b) => {
    const da = new Date(a.isoDate || a.date);
    const db = new Date(b.isoDate || b.date);
    return db.getTime() - da.getTime();
  });

  return merged as T[];
}
