export type SalesOrderFulfilmentStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PARTIALLY_FULFILLED"
  | "FULFILLED"
  | "CONFIRMED"
  | "STOCK_RESERVED"
  | "PICKING"
  | "PACKED"
  | "PARTIALLY_DISPATCHED"
  | "DISPATCHED"
  | "BACKORDER"
  | "FAILED_DELIVERY"
  | "RETURNED"
  | "CANCELLED";

export type StockDeductionStatus =
  | "NOT_TRIGGERED"
  | "PENDING"
  | "DEDUCTED"
  | "FAILED";

export type DispatchLifecycleStatus =
  | "CONFIRMED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "FAILED_DELIVERY"
  | "RETURNED"
  | "CANCELLED";

export interface SalesOrderLine {
  id: string;
  productId: string;
  productCode?: string;
  sku?: string;
  productName: string;
  unit: string;
  orderedQuantity: number;
  availableStock: number;
  reservedQuantity: number;
  pickedQuantity: number;
  packedQuantity: number;
  dispatchedQuantity: number;
  remainingQuantity: number;
  backorderQuantity: number;
  returnedQuantity?: number;
  unitPrice?: number;
  warehouseId?: string;
  warehouseName?: string;
  batchNumber?: string;
  serialNumbers?: string[];
}

export interface SalesDispatchRecord {
  id: string; // One confirmed dispatch ID
  dispatchNumber: string;
  orderId: string;
  warehouseId: string;
  warehouseName?: string;
  deliveryChallanNumber: string;
  carrierName?: string;
  trackingReference?: string;
  dispatchedAt: string;
  deductionTrigger: "CONFIRMED_DISPATCH" | string;
  stockDeductionStatus: StockDeductionStatus;
  stockMovementId?: string;
  stockDeductionError?: string;
  status: DispatchLifecycleStatus;
  failureReason?: string;
  returnReason?: string;
  /** The invoice raised for this delivery, with what the customer has paid so far */
  invoice?: { id: string; status: string; totalAmount: number; paidAmount: number; balanceDue: number } | null;
  lines: Array<{
    orderLineId?: string;
    productId: string;
    sku?: string;
    productName?: string;
    unit?: string;
    dispatchedQuantity: number;
    returnedQuantity?: number;
    batchNumber?: string;
    serialNumbers?: string[];
  }>;
}

export interface SalesFulfilmentOrder {
  id: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  shippingAddress: string;
  orderDate: string;
  expectedDispatchDate?: string;
  currency?: string;
  totalAmount?: number;
  status: SalesOrderFulfilmentStatus;
  agreedDeductionTrigger: "CONFIRMED_DISPATCH" | string;
  ownerOverrideApproved?: boolean;
  pickListId?: string;
  packedAt?: string;
  cancellationReason?: string;
  lines: SalesOrderLine[];
  dispatches: SalesDispatchRecord[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ConfirmDispatchLineInput {
  orderLineId: string;
  productId: string;
  dispatchedQuantity: number;
  batchNumber?: string;
  serialNumbers?: string[];
}

export type FulfilmentActionPayload =
  | {
      action: "RESERVE_STOCK";
      warehouseId: string;
      /** ISO date and time after which the hold is released automatically */
      expiresAt?: string;
    }
  | {
      action: "CREATE_PICK_LIST";
      warehouseId?: string;
      notes?: string;
    }
  | {
      action: "CONFIRM_PACK";
      notes?: string;
    }
  | {
      action: "CONFIRM_DISPATCH";
      warehouseId: string;
      deliveryChallanNumber: string;
      carrierName?: string;
      trackingReference?: string;
      lines: ConfirmDispatchLineInput[];
      notes?: string;
    }
  | {
      action: "RETRY_STOCK_DEDUCTION";
      dispatchId: string;
    }
  | {
      action: "CANCEL_BEFORE_DISPATCH";
      reason: string;
    }
  | {
      action: "MARK_DELIVERED";
      dispatchId: string;
    }
  | {
      action: "MARK_FAILED_DELIVERY";
      dispatchId: string;
      reason: string;
    }
  | {
      action: "RECORD_RETURN";
      dispatchId: string;
      reason: string;
      idempotencyKey?: string;
      lines: Array<{
        orderLineId?: string;
        productId: string;
        returnedQuantity: number;
      }>;
    };
