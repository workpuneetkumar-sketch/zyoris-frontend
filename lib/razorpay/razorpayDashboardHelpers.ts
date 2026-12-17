import type { SyncedIntegrationRecord } from "@/lib/api/integrationsApi";

export type RazorpayTabKey =
  | "customers"
  | "orders"
  | "payments"
  | "refunds"
  | "payment_links";

const RAZORPAY_CURRENCY_DECIMALS: Record<string, number> = {
  INR: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  SGD: 2,
  AED: 2,
  AUD: 2,
  CAD: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3,
  OMR: 3,
};

export function getRazorpayCurrencyDecimals(currency = "INR"): number {
  const code = (currency || "INR").trim().toUpperCase();
  return RAZORPAY_CURRENCY_DECIMALS[code] ?? 2;
}

export interface RazorpayCustomerRow {
  id: string;
  customerId: string;
  name: string;
  email: string;
  contact: string;
  createdAt: string | null;
}

export interface RazorpayOrderRow {
  id: string;
  orderId: string;
  amount: number;
  amountPaid: number;
  amountDue: number;
  currency: string;
  receipt: string | null;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerContact: string | null;
  status: string;
  createdAt: string | null;
}

export interface RazorpaySyncRunRow {
  id: string;
  entityType: string;
  direction: string;
  trigger: string;
  status: string;
  fetched: number | null;
  created: number | null;
  updated: number | null;
  skipped: number | null;
  failed: number | null;
  metricsAvailable: boolean;
  durationMs: number | null;
  startedAt: string | null;
  endedAt: string | null;
  timestamp: string | null;
  errorMessage: string | null;
}

export interface RazorpayPaymentRow {
  id: string;
  paymentId: string;
  orderId: string;
  amount: number;
  amountRefunded: number;
  remainingRefundable: number;
  currency: string;
  method: string;
  status: string;
  createdAt: string | null;
}

export interface RazorpayRefundRow {
  id: string;
  refundId: string;
  paymentId: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string | null;
}

export interface RazorpayPaymentLinkRow {
  id: string;
  paymentLinkId: string;
  shortUrl: string;
  amount: number;
  currency: string;
  description: string;
  status: string;
  createdAt: string | null;
}

export function formatRazorpayMinorAmount(
  amountInMinorUnits: number | null | undefined,
  currency = "INR",
): string {
  const decimals = getRazorpayCurrencyDecimals(currency);
  const divisor = Math.pow(10, decimals);
  const numeric =
    typeof amountInMinorUnits === "number" && Number.isFinite(amountInMinorUnits)
      ? amountInMinorUnits / divisor
      : 0;
  const code = (currency || "INR").trim().toUpperCase();
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(numeric);
  } catch {
    return `${code} ${numeric.toFixed(decimals)}`;
  }
}

export function formatRazorpayDate(isoOrUnix: string | number | null | undefined): string {
  if (!isoOrUnix) return "—";
  const date =
    typeof isoOrUnix === "number"
      ? new Date(isoOrUnix * 1000)
      : new Date(isoOrUnix);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function resolveRecordCreatedAt(record: SyncedIntegrationRecord): string | null {
  if (record.externalUpdatedAt) return record.externalUpdatedAt;
  const rawCreated = record.rawPayload?.created_at;
  if (typeof rawCreated === "number" && Number.isFinite(rawCreated)) {
    return new Date(rawCreated * 1000).toISOString();
  }
  return record.syncedAt || record.createdAt || null;
}

export function mapRazorpayCustomerRow(record: SyncedIntegrationRecord): RazorpayCustomerRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  return {
    id: record.id,
    customerId: String(raw.id || record.externalId || "—"),
    name: String(raw.name || norm.name || "—"),
    email: String(raw.email || norm.email || "—"),
    contact: String(raw.contact || norm.phone || "—"),
    createdAt: resolveRecordCreatedAt(record),
  };
}

export function mapRazorpayOrderRow(record: SyncedIntegrationRecord): RazorpayOrderRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  const notes =
    raw.notes && typeof raw.notes === "object" && !Array.isArray(raw.notes)
      ? (raw.notes as Record<string, unknown>)
      : {};
  const amount = Number(raw.amount ?? norm.amount ?? 0);
  const amountPaid = Number(raw.amount_paid ?? 0);
  const amountDue =
    raw.amount_due !== undefined
      ? Number(raw.amount_due)
      : Math.max(0, amount - amountPaid);
  return {
    id: record.id,
    orderId: String(raw.id || record.externalId || "—"),
    amount,
    amountPaid,
    amountDue,
    currency: String(raw.currency || norm.currency || "INR").toUpperCase(),
    receipt: raw.receipt ? String(raw.receipt) : null,
    customerId: String(raw.customer_id || notes.customer_id || "").trim() || null,
    customerName: notes.customer_name ? String(notes.customer_name) : null,
    customerEmail: notes.customer_email ? String(notes.customer_email) : null,
    customerContact: notes.customer_contact ? String(notes.customer_contact) : null,
    status: String(raw.status || norm.status || "UNKNOWN").toUpperCase(),
    createdAt: resolveRecordCreatedAt(record),
  };
}

export function isRazorpayOrderEligibleForPayment(order: RazorpayOrderRow): boolean {
  const status = String(order.status || "").toUpperCase();
  if (["PAID", "CANCELLED", "CANCELED", "FAILED", "EXPIRED"].includes(status)) {
    return false;
  }
  if (order.amount > 0 && order.amountPaid >= order.amount) {
    return false;
  }
  return true;
}

function toMetricOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

export function mapRazorpaySyncRunRow(run: Record<string, any>): RazorpaySyncRunRow {
  const metricsAvailable = run?.metricsAvailable !== false;
  const fetched = metricsAvailable
    ? toMetricOrNull(run?.fetched ?? run?.recordsFetched ?? run?.recordsRead)
    : null;
  const created = metricsAvailable
    ? toMetricOrNull(run?.created ?? run?.recordsCreated ?? run?.recordsWritten)
    : null;
  const updated = metricsAvailable
    ? toMetricOrNull(run?.updated ?? run?.recordsUpdated)
    : null;
  const skipped = metricsAvailable
    ? toMetricOrNull(run?.skipped ?? run?.recordsSkipped)
    : null;
  const failed = metricsAvailable
    ? toMetricOrNull(run?.failed ?? run?.recordsFailed)
    : null;

  const durationMs = toMetricOrNull(run?.duration ?? run?.durationMs);
  const startedAt = (run?.startedAt || null) as string | null;
  const endedAt = (run?.endedAt || run?.completedAt || null) as string | null;
  const timestamp = (endedAt || startedAt || null) as string | null;

  return {
    id: String(run?.id || ""),
    entityType: String(run?.entityType || "ALL"),
    direction: String(run?.direction || "INBOUND").toUpperCase(),
    trigger: String(run?.trigger || "MANUAL").toUpperCase(),
    status: String(run?.status || "UNKNOWN").toUpperCase(),
    fetched,
    created,
    updated,
    skipped,
    failed,
    metricsAvailable,
    durationMs,
    startedAt,
    endedAt,
    timestamp,
    errorMessage: run?.errorMessage ? String(run.errorMessage) : null,
  };
}

export function formatRazorpaySyncMetric(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return String(value);
}

export function formatRazorpaySyncDuration(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs)) {
    return "—";
  }
  if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
  return `${(durationMs / 1000).toFixed(1)}s`;
}

export const RAZORPAY_SYNC_HISTORY_PAGE_SIZE = 4;

export function buildSyncHistoryPageNumbers(
  currentPage: number,
  totalPages: number,
  maxButtons = 5,
): number[] {
  if (totalPages <= 0) return [];
  const safeTotal = Math.max(1, totalPages);
  const safeCurrent = Math.min(Math.max(1, currentPage), safeTotal);
  if (safeTotal <= maxButtons) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }
  const half = Math.floor(maxButtons / 2);
  let start = Math.max(1, safeCurrent - half);
  let end = start + maxButtons - 1;
  if (end > safeTotal) {
    end = safeTotal;
    start = Math.max(1, end - maxButtons + 1);
  }
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function mapRazorpayPaymentRow(record: SyncedIntegrationRecord): RazorpayPaymentRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  const rawStatus =
    raw.captured === true || raw.status === "captured"
      ? "CAPTURED"
      : String(raw.status || norm.status || "UNKNOWN").toUpperCase();
  const amount = Number(raw.amount ?? norm.amount ?? 0);
  const amountRefunded = Number(raw.amount_refunded ?? 0);
  const remainingRefundable = Math.max(0, amount - amountRefunded);
  return {
    id: record.id,
    paymentId: String(raw.id || record.externalId || "—"),
    orderId: String(raw.order_id || norm.orderId || "—"),
    amount,
    amountRefunded,
    remainingRefundable,
    currency: String(raw.currency || norm.currency || "INR").toUpperCase(),
    method: String(raw.method || "—").toUpperCase(),
    status: rawStatus,
    createdAt: resolveRecordCreatedAt(record),
  };
}

export function mapRazorpayRefundRow(record: SyncedIntegrationRecord): RazorpayRefundRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  return {
    id: record.id,
    refundId: String(raw.id || record.externalId || "—"),
    paymentId: String(raw.payment_id || norm.paymentId || "—"),
    amount: Number(raw.amount ?? norm.amount ?? 0),
    currency: String(raw.currency || norm.currency || "INR").toUpperCase(),
    status: String(raw.status || norm.status || "UNKNOWN").toUpperCase(),
    createdAt: resolveRecordCreatedAt(record),
  };
}

export function mapRazorpayPaymentLinkRow(
  record: SyncedIntegrationRecord,
): RazorpayPaymentLinkRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  return {
    id: record.id,
    paymentLinkId: String(raw.id || record.externalId || "—"),
    shortUrl: String(raw.short_url || norm.shortUrl || ""),
    amount: Number(raw.amount ?? norm.amount ?? 0),
    currency: String(raw.currency || norm.currency || "INR").toUpperCase(),
    description: String(raw.description || norm.description || "—"),
    status: String(raw.status || norm.status || "CREATED").toUpperCase(),
    createdAt: resolveRecordCreatedAt(record),
  };
}
