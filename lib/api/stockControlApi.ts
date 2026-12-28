import api from "@/lib/api/api";
import { throwNormalized } from "@/lib/api/inventoryApi";
import { unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import type { AttachmentRef } from "@/types/procurement";
import type {
  CountSession,
  CountSessionRow,
  CreateCountPayload,
  CreateStockExceptionPayload,
  InventoryValuation,
  ReservationAction,
  StockException,
  StockExceptionActionPayload,
  StockReservation,
} from "@/types/stockControl";

const BASE = "/api/inventory";
const id = encodeURIComponent;

async function get<T>(path: string, params: Record<string, string | undefined>, fallback: string): Promise<T> {
  try {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
    return unwrapEnvelope<T>((await api.get(`${BASE}${path}`, { params: clean })).data);
  } catch (err) {
    throwNormalized(err, fallback);
  }
}

async function post<T>(path: string, body: unknown, fallback: string): Promise<T> {
  try {
    return unwrapEnvelope<T>((await api.post(`${BASE}${path}`, body)).data);
  } catch (err) {
    throwNormalized(err, fallback);
  }
}

// ── Reservations ────────────────────────────────────────────────────────────

export async function fetchReservations(filters: { status?: string; warehouseId?: string; orderId?: string } = {}) {
  return unwrapList<StockReservation>(
    await get("/reservations", filters, "Failed to load stock reservations."),
    ["reservations", "items", "records", "data", "results"]
  );
}

export const createReservation = (payload: {
  orderId: string;
  orderNumber?: string;
  warehouseId: string;
  expiresAt?: string;
  lines: Array<{ productId: string; quantity: number; orderLineId?: string }>;
  idempotencyKey?: string;
}) => post<unknown>("/reservations", payload, "Failed to reserve stock.");

export const releaseReservation = (payload: {
  orderId?: string;
  reservationId?: string;
  reason?: string;
  lines?: Array<{ productId: string; quantity: number }>;
}) => post<unknown>("/reservations/release", payload, "Failed to release reserved stock.");

export const actOnReservation = (
  reservationId: string,
  payload: { action: ReservationAction; quantity?: number; reason?: string; expiresAt?: string }
) => post<unknown>(`/reservations/${id(reservationId)}/action`, payload, "Failed to update the reservation.");

// ── Sales Dispatch & Customer Returns (Inventory Ledger) ────────────────────

export const dispatchInventoryStock = (payload: {
  orderId: string;
  dispatchId?: string;
  warehouseId: string;
  deliveryChallanNumber?: string;
  idempotencyKey?: string;
  lines: Array<{
    orderLineId?: string;
    productId: string;
    quantity: number;
    batchNumber?: string;
    serialNumbers?: string[];
  }>;
}) => post<unknown>("/dispatch", payload, "Failed to deduct dispatched stock.");

export const recordInventoryCustomerReturn = (payload: {
  orderId: string;
  dispatchId?: string;
  warehouseId?: string;
  reason: string;
  idempotencyKey?: string;
  lines: Array<{
    orderLineId?: string;
    productId: string;
    quantity: number;
  }>;
}) => post<unknown>("/customer-returns", payload, "Failed to record customer return.");

// ── Restricted stock ────────────────────────────────────────────────────────

export async function fetchStockExceptions(
  filters: { status?: string; condition?: string; warehouseId?: string } = {}
) {
  return unwrapList<StockException>(
    await get("/exceptions", filters, "Failed to load restricted stock."),
    ["exceptions", "cases", "items", "records", "data", "results"]
  );
}

export const createStockException = (payload: CreateStockExceptionPayload) =>
  post<{ exception: StockException; replay: boolean }>("/exceptions", payload, "Failed to restrict stock.");

export const actOnStockException = (exceptionId: string, payload: StockExceptionActionPayload) =>
  post<unknown>(`/exceptions/${id(exceptionId)}/action`, payload, "Failed to update restricted stock.");

export const quarantineExpiredStock = () =>
  post<{ quarantined: number }>("/exceptions/quarantine-expired", {}, "Failed to quarantine expired batches.");

// ── Physical counts ─────────────────────────────────────────────────────────

export async function fetchCountSessions(filters: { status?: string; warehouseId?: string } = {}) {
  return unwrapList<CountSessionRow>(
    await get("/counts", filters, "Failed to load stock counts."),
    ["counts", "sessions", "countSessions", "items", "records", "data", "results"]
  );
}

export const fetchCountSession = (sessionId: string) =>
  get<CountSession>(`/counts/${id(sessionId)}`, {}, "Failed to load the stock count.");

export const createCountSession = (payload: CreateCountPayload) =>
  post<{ id: string; sessionNumber: string }>("/counts", payload, "Failed to create the stock count.");

export const startCountSession = (sessionId: string) =>
  post<unknown>(`/counts/${id(sessionId)}/start`, {}, "Failed to start the stock count.");

export const recordCount = (
  sessionId: string,
  lineId: string,
  payload: { quantity: number; reason?: string; evidence?: AttachmentRef[] }
) => post<unknown>(`/counts/${id(sessionId)}/lines/${id(lineId)}/count`, payload, "Failed to save the count.");

export const submitCountSession = (sessionId: string, payload: { notes?: string; evidence?: AttachmentRef[] }) =>
  post<unknown>(`/counts/${id(sessionId)}/submit`, payload, "Failed to submit the stock count.");

export const decideCountSession = (
  sessionId: string,
  payload: { action: "APPROVE" | "REJECT" | "REQUEST_RECOUNT"; comment?: string; lineIds?: string[] }
) => post<unknown>(`/counts/${id(sessionId)}/action`, payload, "Failed to record the decision.");

// ── Valuation ───────────────────────────────────────────────────────────────

export const fetchInventoryValuation = (filters: { warehouseId?: string } = {}) =>
  get<InventoryValuation>("/valuation", filters, "Failed to load inventory valuation.");

export const approveValuationMethod = (payload: { method: string; reference: string }) =>
  post<InventoryValuation["approval"]>("/valuation/approve", payload, "Failed to approve the valuation method.");
