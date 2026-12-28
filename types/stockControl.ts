import type { AttachmentRef } from "./procurement";

export interface StockItemRef {
  id: string;
  sku: string;
  name: string;
  unitOfMeasure?: string;
}

export interface WarehouseRef {
  id: string;
  code: string;
  name: string;
}

// ── Reservations ────────────────────────────────────────────────────────────

export type ReservationStatus =
  | "ACTIVE"
  | "CANCELLED"
  | "CHANGED"
  | "EXPIRED"
  | "PARTIALLY_FULFILLED"
  | "FULFILLED"
  | "RELEASED";

export interface ReservationEvent {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  quantity: number | null;
  reason: string | null;
  reference: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface StockReservation {
  id: string;
  orderId: string;
  orderNumber: string | null;
  customerName: string | null;
  status: ReservationStatus;
  quantity: number;
  fulfilledQuantity: number;
  releasedQuantity: number;
  /** Still held for the order; 0 once the reservation has ended */
  heldQuantity: number;
  expiresAt: string | null;
  releaseReason: string | null;
  extensionRequestedTo: string | null;
  extensionReason: string | null;
  extensionRequestedById: string | null;
  extensionRequestedByName: string | null;
  createdAt: string;
  product: StockItemRef;
  warehouse: WarehouseRef;
  events: ReservationEvent[];
}

export type ReservationAction =
  | "RELEASE"
  | "CANCEL"
  | "REQUEST_EXTENSION"
  | "APPROVE_EXTENSION"
  | "REJECT_EXTENSION";

// ── Restricted stock ────────────────────────────────────────────────────────

export type StockCondition = "DAMAGED" | "EXPIRED" | "REJECTED" | "QUARANTINED" | "BLOCKED" | "RELEASED";

export interface StockExceptionEvent {
  id: string;
  action: string;
  fromCondition: string | null;
  toCondition: string | null;
  quantity: number | null;
  reason: string | null;
  notes: string | null;
  evidence: AttachmentRef[] | null;
  reference: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface StockException {
  id: string;
  caseNumber: string;
  condition: StockCondition;
  /** OFF_STOCK: goods rejected on receipt, which never entered stock */
  bucket: "DAMAGED" | "QUARANTINED" | "OFF_STOCK";
  status: "OPEN" | "CLOSED";
  quantity: number;
  remainingQuantity: number;
  batchNumber: string | null;
  expiryDate: string | null;
  reason: string;
  inspectionNotes: string | null;
  evidence: AttachmentRef[] | null;
  sourceType: string | null;
  grnLineId: string | null;
  createdAt: string;
  product: StockItemRef;
  warehouse: WarehouseRef;
  locationCode: string | null;
  events: StockExceptionEvent[];
}

export interface CreateStockExceptionPayload {
  productId: string;
  warehouseId: string;
  locationId?: string;
  batchNumber?: string;
  quantity: number;
  condition: Exclude<StockCondition, "RELEASED">;
  reason: string;
  inspectionNotes?: string;
  evidence?: AttachmentRef[];
  idempotencyKey: string;
}

export type StockExceptionAction = "INSPECT" | "RELEASE" | "WRITE_OFF" | "RETURN_TO_SUPPLIER";

export interface StockExceptionActionPayload {
  action: StockExceptionAction;
  condition?: StockCondition;
  quantity?: number;
  reason?: string;
  notes?: string;
  evidence?: AttachmentRef[];
  grnLineId?: string;
  idempotencyKey?: string;
}

// ── Physical counts ─────────────────────────────────────────────────────────

export type CountStatus =
  | "DRAFT"
  | "IN_PROGRESS"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "COMPLETED";

export interface CountSessionRow {
  id: string;
  sessionNumber: string;
  status: CountStatus;
  countDate: string;
  warehouse: WarehouseRef;
  createdByName: string | null;
  assignedToName: string | null;
  decidedByName: string | null;
  itemCount: number;
  countedItems: number;
  varianceItems: number;
}

export interface CountEntry {
  id: string;
  quantity: number;
  systemQuantity: number;
  variance: number;
  /** 1 is the original count, 2 and up are recounts */
  round: number;
  reason: string | null;
  evidence: AttachmentRef[] | null;
  countedByName: string | null;
  countedAt: string;
}

export interface CountLine {
  id: string;
  product: StockItemRef;
  locationCode: string | null;
  snapshotQuantity: number | null;
  systemQuantity: number | null;
  countedQuantity: number | null;
  recountQuantity: number | null;
  variance: number | null;
  reason: string | null;
  recountRequested: boolean;
  estimatedValue: number | null;
  entries: CountEntry[];
}

export interface CountSession extends Omit<CountSessionRow, "itemCount" | "countedItems" | "varianceItems"> {
  locationCode: string | null;
  notes: string | null;
  submittedByName: string | null;
  decidedAt: string | null;
  decisionComment: string | null;
  evidence: AttachmentRef[] | null;
  lines: CountLine[];
  summary: {
    items: number;
    counted: number;
    matched: number;
    shortageItems: number;
    surplusItems: number;
    shortageQuantity: number;
    surplusQuantity: number;
    estimatedNetValue: number;
  };
}

export interface CreateCountPayload {
  warehouseId: string;
  locationId?: string;
  countDate: string;
  assignedToId?: string;
  productIds?: string[];
  notes?: string;
}

// ── Valuation ───────────────────────────────────────────────────────────────

export interface ValuationItem {
  productId: string;
  sku: string;
  productName: string;
  unitOfMeasure?: string;
  warehouseId: string;
  warehouseName: string;
  quantity: number;
  unitCost: number;
  stockValue: number;
  ledgerQuantity: number;
  ledgerValue: number;
  quantityDifference: number;
  valueDifference: number;
}

export interface InventoryValuation {
  valuationMethod: string;
  approval: { approved: boolean; method: string | null; approvedAt: string | null; reference: string | null };
  totalStockValue: number;
  balancesMatchLedger: boolean;
  items: ValuationItem[];
  warehouses: Array<{ warehouseId: string; warehouseName: string; quantity: number; stockValue: number }>;
  generalLedger: {
    autoPostInventory: boolean;
    missingAccounts: string[];
    stockValue: number;
    accountBalance?: number | null;
    difference?: number | null;
    unpostedMovements?: number;
    pendingJournals?: number;
  };
}
