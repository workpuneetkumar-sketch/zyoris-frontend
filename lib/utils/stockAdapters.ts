import type { StockMovement } from "@/types/inventory";
import type {
  CreateVendorBillPayload,
  PayableApprovalStatus,
  PurchaseReturn,
  ThreeWayMatchLine,
  ThreeWayMatchStatus,
  VendorBill,
} from "@/types/procurement";

type Raw = Record<string, any>;

const toNumber = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const optionalNumber = (v: unknown): number | undefined =>
  v === null || v === undefined || v === "" ? undefined : toNumber(v);

// ── Stock movements ─────────────────────────────────────────────────────────

const INWARD = ["GRN_RECEIPT", "CUSTOMER_RETURN", "TRANSFER_IN"];
const OUTWARD = ["DISPATCH", "PURCHASE_RETURN", "WRITE_OFF", "TRANSFER_OUT"];

/** Signed on-hand change, or undefined when a movement only changes who may use the stock. */
export function movementDelta(type: string, direction: string | null | undefined, quantity: number) {
  if (INWARD.includes(type)) return quantity;
  if (OUTWARD.includes(type)) return -quantity;
  if (type === "ADJUSTMENT") return direction === "DECREASE" ? -quantity : quantity;
  return undefined;
}

export function adaptStockMovement(raw: Raw): StockMovement {
  const quantity = toNumber(raw.quantity);
  return {
    ...raw,
    quantity,
    quantityDelta: movementDelta(raw.movementType, raw.direction, quantity),
    sku: raw.sku ?? raw.product?.sku,
    productName: raw.productName ?? raw.product?.name,
    unitOfMeasure: raw.unitOfMeasure ?? raw.product?.unitOfMeasure,
    warehouseName: raw.warehouseName ?? raw.warehouse?.name,
    locationCode: raw.locationCode ?? raw.location?.code,
    movementDate: raw.movementDate ?? raw.createdAt,
    unitCost: optionalNumber(raw.unitCost),
    totalCost: optionalNumber(raw.totalCost),
    quantityBefore: optionalNumber(raw.quantityBefore),
    quantityAfter: optionalNumber(raw.quantityAfter),
  } as StockMovement;
}

const COST_BASIS: Record<string, string> = {
  GRN_RECEIPT: "Valued at the purchase price net of discount; the average cost is recalculated.",
  PURCHASE_RETURN: "Leaves at the cost it was received at; the average cost is recalculated.",
  CUSTOMER_RETURN: "Comes back at the cost it was dispatched at.",
  DISPATCH: "Issued at the average cost of the source warehouse.",
  WRITE_OFF: "Removed at the average cost and treated as a loss.",
  TRANSFER: "Moves at the average cost of the source; total stock value does not change.",
  ADJUSTMENT: "Valued at the current average cost.",
};

/** Why a movement changed stock value, in plain words. */
export function explainMovementValue(type: string): string {
  return COST_BASIS[type] ?? "Changes availability only; stock value does not change.";
}

const GL_TEXT: Record<string, string> = {
  POSTED: "Journal posted",
  PENDING_APPROVAL: "Journal awaiting approval",
  NOT_ENABLED: "Inventory journals are off",
  NOT_APPLICABLE: "No journal needed",
};
export const describeGlStatus = (status?: string | null) => (status ? GL_TEXT[status] ?? status : "—");

// ── Availability ────────────────────────────────────────────────────────────

export function availabilityMessage(available: number, requested: number, unit = ""): string | null {
  if (!(requested > available)) return null;
  const shortfall = Number((requested - available).toFixed(3));
  const u = unit ? ` ${unit}` : "";
  return `Insufficient stock: ${available}${u} available, ${requested}${u} requested (short by ${shortfall}${u}).`;
}

// ── Purchase returns ────────────────────────────────────────────────────────

export function adaptPurchaseReturn(raw: Raw): PurchaseReturn {
  return {
    ...raw,
    poNumber: raw.poNumber ?? raw.po?.poNumber,
    vendorName: raw.vendorName ?? raw.po?.vendorName,
    grnNumber: raw.grnNumber ?? raw.grn?.grnNumber,
    lines: (raw.lines ?? []).map((l: Raw) => ({
      ...l,
      productName: l.productName ?? l.product?.name,
      returnQuantity: toNumber(l.returnQuantity),
      rejectedQuantity: toNumber(l.rejectedQuantity),
    })),
  } as PurchaseReturn;
}

// ── Vendor bills and three-way matching ─────────────────────────────────────

const MISMATCH: Record<string, { problem: string; nextAction: string }> = {
  QUANTITY_MISMATCH: {
    problem: "Billed quantity differs from the accepted quantity still to be billed.",
    nextAction: "Record the missing GRN, or ask the supplier for a corrected bill, then re-check the match.",
  },
  NOT_ON_PURCHASE_ORDER: {
    problem: "A billed line is not on the purchase order.",
    nextAction: "Ask the supplier to remove the line, or amend the purchase order.",
  },
  PRICE_MISMATCH: {
    problem: "Billed price differs from the agreed purchase order price.",
    nextAction: "Ask the supplier for a corrected bill or credit, or have the override approved.",
  },
  TAX_MISMATCH: {
    problem: "Tax rate differs from the purchase order.",
    nextAction: "Check the tax rate with the supplier and correct the bill.",
  },
  VENDOR_MISMATCH: {
    problem: "The bill is from a different supplier than the purchase order.",
    nextAction: "Record the bill against the right supplier or purchase order.",
  },
};

export function explainMismatch(type: string) {
  return MISMATCH[type] ?? { problem: type.replace(/_/g, " ").toLowerCase(), nextAction: "Review the bill." };
}

export function billPayableStatus(raw: Raw): PayableApprovalStatus {
  const status = String(raw.status ?? "");
  if (status === "ON_HOLD") return raw.autoMatchHold ? "MISMATCH_HOLD" : "HOLD";
  if (status === "APPROVED") return raw.matchOverriddenAt ? "APPROVED_OVERRIDE" : "APPROVED";
  if (status === "DRAFT" || status === "SUBMITTED") {
    return raw.matchStatus === "MATCHED" || !raw.poId ? "ELIGIBLE" : "PENDING_MATCH";
  }
  return status as PayableApprovalStatus;
}

export function adaptVendorBill(raw: Raw): VendorBill {
  const details: Raw = raw.matchDetails ?? {};
  const quantities: Raw[] = details.quantities ?? [];
  const matchLines: ThreeWayMatchLine[] = (details.lineVariances ?? []).map((v: Raw, i: number) => {
    const q = quantities.find((x) => x.poItemId === v.poItemId);
    const issues: string[] = v.issues ?? [];
    return {
      productId: v.poItemId ?? `line-${i}`,
      productName: q?.productName ?? raw.lines?.[i]?.description,
      poQuantity: toNumber(v.orderedQuantity),
      receivedQuantity: toNumber(q?.received),
      grnAcceptedQuantity: toNumber(q?.accepted ?? v.acceptedQuantity),
      rejectedQuantity: toNumber(q?.rejected),
      returnedQuantity: toNumber(q?.returned),
      previouslyBilledQuantity: toNumber(q?.previouslyBilled),
      billableQuantity: toNumber(q?.billable ?? v.acceptedQuantity),
      billedQuantity: toNumber(v.billedQuantity),
      poUnitPrice: toNumber(v.poUnitPrice),
      billedUnitPrice: toNumber(v.billedUnitPrice),
      poTaxRate: toNumber(v.poTaxRate),
      billedTaxRate: toNumber(v.billedTaxRate),
      lineMatchStatus: (issues.length > 1 ? "MULTI_MISMATCH" : issues[0] ?? "MATCHED") as ThreeWayMatchStatus,
      mismatchReasons: issues,
    };
  });
  const lineIssues = matchLines.flatMap((l) => l.mismatchReasons);
  const types = new Set<string>([...(details.mismatchTypes ?? []), ...lineIssues]);
  // A line missing from the order is reported on its own; drop the general quantity flag it also raises
  if (types.has("NOT_ON_PURCHASE_ORDER") && !lineIssues.includes("QUANTITY_MISMATCH")) {
    types.delete("QUANTITY_MISMATCH");
  }
  return {
    ...raw,
    billNumber: raw.billNumber ?? raw.vendorInvoiceNumber,
    vendorName: raw.vendorName ?? raw.vendor?.name,
    tdsAmount: toNumber(raw.tdsAmount),
    payableStatus: raw.payableStatus ?? billPayableStatus(raw),
    mismatchReasons: raw.mismatchReasons ?? [...types],
    matchLines: raw.matchLines ?? matchLines,
  } as VendorBill;
}

export function toVendorBillRequest(payload: CreateVendorBillPayload) {
  const { billNumber, ...rest } = payload;
  return { ...rest, vendorInvoiceNumber: billNumber };
}

/** The server names these fields paidAt, method and vendorBillId. */
export function toVendorPaymentRequest<
  T extends { paymentDate: string; paymentMethod: string; reference?: string; allocations: Array<{ billId: string; amount: number }> },
>(payload: T) {
  const { paymentDate, paymentMethod, allocations, reference, ...rest } = payload;
  return {
    ...rest,
    reference: reference?.trim(),
    paidAt: paymentDate,
    method: paymentMethod,
    allocations: allocations.map((a) => ({ vendorBillId: a.billId, amount: a.amount })),
  };
}

/** Agreed price per unit after the purchase order discount. */
export function netUnitPrice(unitPrice: number, discountPercent = 0): number {
  return Number((unitPrice * (1 - discountPercent / 100)).toFixed(4));
}

/** One key per form opening, so pressing the button twice records one document. */
export function newIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
