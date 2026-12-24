import api from "@/lib/api/api";
import { extractApiErrorMessage, unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import type {
  FulfilmentActionPayload,
  SalesFulfilmentOrder,
} from "@/types/salesFulfilment";

function throwNormalized(err: unknown, fallback: string): never {
  const parsed = extractApiErrorMessage(err, fallback);
  const error = new Error(parsed.message) as Error & {
    status?: number;
    endpointNotMounted?: boolean;
  };
  error.status = parsed.status;
  error.endpointNotMounted = parsed.endpointNotMounted;
  throw error;
}

export async function fetchSalesFulfilmentOrders(filters?: {
  status?: string;
  search?: string;
}): Promise<SalesFulfilmentOrder[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.search?.trim()) params.search = filters.search.trim();
    const res = await api.get("/api/sales/orders", { params });
    return unwrapList<SalesFulfilmentOrder>(res.data, ["orders", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load sales fulfilment orders.");
  }
}

export async function fetchSalesFulfilmentOrderById(
  orderId: string
): Promise<SalesFulfilmentOrder> {
  try {
    const res = await api.get(`/api/sales/orders/${encodeURIComponent(orderId)}`);
    return unwrapEnvelope<SalesFulfilmentOrder>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to load sales order fulfilment details.");
  }
}

export async function createSalesOrder(payload: {
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  shippingAddress: string;
  expectedDispatchDate?: string;
  currency?: string;
  lines: Array<{
    productId: string;
    orderedQuantity: number;
    unit: string;
    unitPrice?: number;
    warehouseId?: string;
  }>;
}): Promise<SalesFulfilmentOrder> {
  try {
    const res = await api.post("/api/sales/orders", payload);
    return unwrapEnvelope<SalesFulfilmentOrder>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to create sales order.");
  }
}

export async function executeSalesFulfilmentAction(
  orderId: string,
  payload: FulfilmentActionPayload
): Promise<SalesFulfilmentOrder> {
  try {
    const res = await api.post(
      `/api/sales/orders/${encodeURIComponent(orderId)}/fulfilment`,
      payload
    );
    return unwrapEnvelope<SalesFulfilmentOrder>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to execute fulfilment action.");
  }
}
