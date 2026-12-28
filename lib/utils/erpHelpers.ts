import type {
  PurchaseOrderLine,
  VendorQuotation,
} from "@/types/procurement";

export function formatCurrencyAmount(
  amount: number | undefined | null,
  currency: string = "INR"
): string {
  const safe = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export function formatShortDate(dateValue?: string | null): string {
  if (!dateValue) return "—";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return dateValue;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function isQuotationExpired(quote: Pick<VendorQuotation, "validUntil" | "isExpired">): boolean {
  if (typeof quote.isExpired === "boolean") return quote.isExpired;
  if (!quote.validUntil) return false;
  const expiry = new Date(quote.validUntil);
  if (Number.isNaN(expiry.getTime())) return false;
  // Treat validUntil as inclusive through the end of that calendar date (UTC)
  const endOfDay = new Date(
    Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), expiry.getUTCDate(), 23, 59, 59, 999)
  );
  return endOfDay.getTime() < Date.now();
}

export function computeDraftPoPreviewTotals(lines: Array<Pick<PurchaseOrderLine, "quantity" | "unitPrice" | "discountPercent" | "taxRate">>) {
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  for (const line of lines) {
    const qty = Number.isFinite(line.quantity) ? Math.max(0, line.quantity) : 0;
    const price = Number.isFinite(line.unitPrice) ? Math.max(0, line.unitPrice) : 0;
    const discPct = Number.isFinite(line.discountPercent) ? Math.min(100, Math.max(0, line.discountPercent || 0)) : 0;
    const taxPct = Number.isFinite(line.taxRate) ? Math.max(0, line.taxRate || 0) : 0;

    const gross = qty * price;
    const disc = gross * (discPct / 100);
    const taxable = gross - disc;
    const tax = taxable * (taxPct / 100);

    subtotal += gross;
    discountTotal += disc;
    taxTotal += tax;
  }

  return {
    subtotal: Number(subtotal.toFixed(2)),
    discountTotal: Number(discountTotal.toFixed(2)),
    taxTotal: Number(taxTotal.toFixed(2)),
    grandTotal: Number((subtotal - discountTotal + taxTotal).toFixed(2)),
  };
}

export function computeRemainingQuantity(ordered: number, receivedSoFar: number): number {
  return Math.max(0, Number((ordered - receivedSoFar).toFixed(4)));
}

export function extractApiErrorMessage(err: unknown, fallback: string): {
  message: string;
  status?: number;
  endpointNotMounted: boolean;
  details?: Record<string, unknown>;
} {
  const e = err as {
    response?: { status?: number; data?: { message?: string; error?: string; details?: Record<string, unknown> } };
    message?: string;
  };
  const status = e?.response?.status;
  const endpointNotMounted = status === 404;
  const message =
    e?.response?.data?.message ||
    e?.response?.data?.error ||
    e?.message ||
    fallback;
  const details = e?.response?.data?.details;
  return { message, status, endpointNotMounted, ...(details ? { details } : {}) };
}

export function unwrapEnvelope<T>(payload: unknown): T {
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if ("data" in obj && obj.data !== undefined) {
      return obj.data as T;
    }
  }
  return payload as T;
}

export function unwrapList<T>(payload: unknown, candidateKeys: string[] = ["items", "records", "data", "results"]): T[] {
  const unwrapped = unwrapEnvelope<unknown>(payload);
  if (Array.isArray(unwrapped)) return unwrapped as T[];
  if (unwrapped && typeof unwrapped === "object") {
    const obj = unwrapped as Record<string, unknown>;
    for (const key of candidateKeys) {
      if (Array.isArray(obj[key])) return obj[key] as T[];
    }
  }
  return [];
}
