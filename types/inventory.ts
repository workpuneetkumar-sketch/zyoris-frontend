export type ProductStatus = "ACTIVE" | "INACTIVE" | "DISCONTINUED";

export interface InventoryProduct {
  id: string;
  sku: string;
  name: string;
  description?: string;
  category: string;
  unitOfMeasure: string;
  taxClass: string;
  reorderLevel: number;
  standardCost?: number;
  trackBatch?: boolean;
  trackSerial?: boolean;
  trackExpiry?: boolean;
  status: ProductStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProductPayload {
  sku: string;
  name: string;
  description?: string;
  category: string;
  unitOfMeasure: string;
  taxClass: string;
  reorderLevel: number;
  standardCost?: number;
  trackBatch?: boolean;
  trackSerial?: boolean;
  trackExpiry?: boolean;
  status?: ProductStatus;
}

export type LocationType = "STORAGE" | "RECEIVING" | "QUARANTINE" | "DAMAGED" | "DISPATCH";

export interface WarehouseLocation {
  id: string;
  warehouseId?: string;
  code: string;
  name: string;
  zone?: string;
  type: LocationType;
  status: "ACTIVE" | "INACTIVE";
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address?: string;
  managerName?: string;
  status: "ACTIVE" | "INACTIVE";
  locations: WarehouseLocation[];
  createdAt?: string;
}

export interface CreateWarehousePayload {
  code: string;
  name: string;
  address?: string;
  managerName?: string;
  status?: "ACTIVE" | "INACTIVE";
  locations?: Array<{
    code: string;
    name: string;
    zone?: string;
    type: LocationType;
    status?: "ACTIVE" | "INACTIVE";
  }>;
}

export interface StockBalance {
  id?: string;
  productId: string;
  sku: string;
  productName: string;
  category?: string;
  unitOfMeasure: string;
  warehouseId: string;
  warehouseCode?: string;
  warehouseName: string;
  locationId?: string;
  locationCode?: string;
  onHand: number;
  reserved: number;
  /** Ordered by confirmed sales orders and not dispatched yet */
  committed?: number;
  /** Past its expiry date but not yet quarantined; already left out of available */
  expired?: number;
  available: number;
  damaged: number;
  quarantined: number;
  returned: number;
  reorderLevel: number;
  belowReorder?: boolean;
  unitCost?: number;
  totalValue?: number;
  valuationMethod?: string;
  updatedAt?: string;
}

export interface StockBatchRecord {
  id: string;
  productId: string;
  sku?: string;
  productName?: string;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  locationCode?: string;
  batchNumber?: string;
  serialNumber?: string;
  expiryDate?: string;
  isExpired?: boolean;
  isExpiringSoon?: boolean;
  quantity: number;
  status: "AVAILABLE" | "RESERVED" | "QUARANTINED" | "DAMAGED" | "EXPIRED";
}

export interface StockOverviewResponse {
  balances: StockBalance[];
  batches: StockBatchRecord[];
  valuationMethod?: string;
  totalInventoryValue?: number;
}

export type StockMovementType =
  | "GRN_RECEIPT"
  | "DISPATCH"
  | "TRANSFER"
  | "TRANSFER_IN"
  | "TRANSFER_OUT"
  | "ADJUSTMENT"
  | "DAMAGE"
  | "QUARANTINE"
  | "RELEASE"
  | "PURCHASE_RETURN"
  | "CUSTOMER_RETURN"
  | "WRITE_OFF"
  | "RESERVATION";

export interface StockMovement {
  id: string;
  movementDate: string;
  movementType: StockMovementType;
  productId: string;
  sku?: string;
  productName?: string;
  unitOfMeasure?: string;
  quantity: number;
  quantityDelta?: number;
  quantityBefore?: number;
  quantityAfter?: number;
  unitCost?: number;
  totalCost?: number;
  glStatus?: string | null;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  locationCode?: string;
  destinationWarehouseId?: string;
  destinationWarehouseName?: string;
  destinationLocationId?: string;
  destinationLocationCode?: string;
  batchNumber?: string;
  serialNumber?: string;
  sourceType?: string;
  sourceReference?: string;
  reason?: string;
  status: "POSTED" | "PENDING_APPROVAL" | "REJECTED";
  performedByName?: string;
  approvedByName?: string;
  createdAt: string;
}

export interface CreateStockMovementPayload {
  movementType: "TRANSFER" | "ADJUSTMENT" | "DAMAGE" | "QUARANTINE" | "RELEASE";
  productId: string;
  warehouseId: string;
  locationId?: string;
  destinationWarehouseId?: string;
  destinationLocationId?: string;
  quantity: number;
  direction?: "INCREASE" | "DECREASE";
  batchNumber?: string;
  serialNumber?: string;
  reason: string;
}
