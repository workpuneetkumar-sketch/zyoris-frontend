import api from "@/lib/api/api";
import { extractApiErrorMessage, unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import { adaptStockMovement } from "@/lib/utils/stockAdapters";
import type {
  CreateProductPayload,
  CreateStockMovementPayload,
  CreateWarehousePayload,
  InventoryProduct,
  StockBalance,
  StockBatchRecord,
  StockMovement,
  StockOverviewResponse,
  Warehouse,
} from "@/types/inventory";

export function throwNormalized(err: unknown, fallback: string): never {
  const parsed = extractApiErrorMessage(err, fallback);
  const error = new Error(parsed.message) as Error & {
    status?: number;
    endpointNotMounted?: boolean;
    details?: Record<string, unknown>;
  };
  error.status = parsed.status;
  error.endpointNotMounted = parsed.endpointNotMounted;
  error.details = parsed.details;
  throw error;
}

// ── Products / SKUs ─────────────────────────────────────────────────────────

export async function fetchInventoryProducts(filters?: {
  search?: string;
  status?: string;
  category?: string;
}): Promise<InventoryProduct[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.search?.trim()) params.search = filters.search.trim();
    if (filters?.status) params.status = filters.status;
    if (filters?.category) params.category = filters.category;
    const res = await api.get("/api/inventory/products", { params });
    return unwrapList<InventoryProduct>(res.data, ["products", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load inventory products.");
  }
}

export async function fetchInventoryProductById(id: string): Promise<InventoryProduct> {
  try {
    const res = await api.get(`/api/inventory/products/${encodeURIComponent(id)}`);
    return unwrapEnvelope<InventoryProduct>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to load product details.");
  }
}

export async function createInventoryProduct(payload: CreateProductPayload): Promise<InventoryProduct> {
  try {
    const res = await api.post("/api/inventory/products", payload);
    return unwrapEnvelope<InventoryProduct>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to create product SKU.");
  }
}

export async function updateInventoryProduct(
  id: string,
  payload: Partial<CreateProductPayload>
): Promise<InventoryProduct> {
  try {
    const res = await api.patch(`/api/inventory/products/${encodeURIComponent(id)}`, payload);
    return unwrapEnvelope<InventoryProduct>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update product SKU.");
  }
}

// ── Warehouses & Locations / Bins ───────────────────────────────────────────

export async function fetchWarehouses(): Promise<Warehouse[]> {
  try {
    const res = await api.get("/api/inventory/warehouses");
    return unwrapList<Warehouse>(res.data, ["warehouses", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load warehouses.");
  }
}

export async function createWarehouse(payload: CreateWarehousePayload): Promise<Warehouse> {
  try {
    const res = await api.post("/api/inventory/warehouses", payload);
    return unwrapEnvelope<Warehouse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to create warehouse.");
  }
}

export async function updateWarehouse(
  id: string,
  payload: Partial<CreateWarehousePayload> & {
    addLocation?: NonNullable<CreateWarehousePayload["locations"]>[number];
  }
): Promise<Warehouse> {
  try {
    const res = await api.patch(`/api/inventory/warehouses/${encodeURIComponent(id)}`, payload);
    return unwrapEnvelope<Warehouse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update warehouse.");
  }
}

// ── Stock Overview, Valuation & Batch/Serial Tracking (Siddhant Ledger) ─────

export async function fetchStockOverview(filters?: {
  warehouseId?: string;
  productId?: string;
  includeValuation?: boolean;
  includeBatches?: boolean;
}): Promise<StockOverviewResponse> {
  try {
    const params: Record<string, string> = {};
    if (filters?.warehouseId) params.warehouseId = filters.warehouseId;
    if (filters?.productId) params.productId = filters.productId;
    if (filters?.includeValuation !== false) params.includeValuation = "true";
    if (filters?.includeBatches !== false) params.includeBatches = "true";
    const res = await api.get("/api/inventory/stock", { params });
    const raw = unwrapEnvelope<unknown>(res.data);
    if (Array.isArray(raw)) {
      return { balances: raw as StockBalance[], batches: [] };
    }
    const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    return {
      balances: Array.isArray(obj.balances)
        ? (obj.balances as StockBalance[])
        : Array.isArray(obj.stock)
        ? (obj.stock as StockBalance[])
        : [],
      batches: Array.isArray(obj.batches) ? (obj.batches as StockBatchRecord[]) : [],
      valuationMethod: typeof obj.valuationMethod === "string" ? obj.valuationMethod : undefined,
      totalInventoryValue: typeof obj.totalInventoryValue === "number" ? obj.totalInventoryValue : undefined,
    };
  } catch (err) {
    throwNormalized(err, "Failed to load stock balances.");
  }
}

// ── Stock Movements, Transfers, Adjustments, Damage & Quarantine ────────────

export async function fetchStockMovements(filters?: {
  productId?: string;
  warehouseId?: string;
  movementType?: string;
}): Promise<StockMovement[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.productId) params.productId = filters.productId;
    if (filters?.warehouseId) params.warehouseId = filters.warehouseId;
    if (filters?.movementType) params.movementType = filters.movementType;
    const res = await api.get("/api/inventory/movements", { params });
    return unwrapList<Record<string, unknown>>(res.data, ["movements", "items", "records", "data"]).map(
      adaptStockMovement
    );
  } catch (err) {
    throwNormalized(err, "Failed to load stock movement history.");
  }
}

export async function createStockMovement(payload: CreateStockMovementPayload): Promise<StockMovement> {
  try {
    const res = await api.post("/api/inventory/movements", payload);
    return unwrapEnvelope<StockMovement>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to record stock movement.");
  }
}

export async function decideStockMovement(
  movementId: string,
  action: "APPROVE" | "REJECT",
  comment?: string
): Promise<StockMovement> {
  try {
    const res = await api.post(`/api/inventory/movements/${encodeURIComponent(movementId)}/action`, {
      action,
      comment,
    });
    return unwrapEnvelope<StockMovement>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update stock movement approval.");
  }
}
