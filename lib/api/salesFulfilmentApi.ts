import api from "@/lib/api/api";
import {
  createReservation,
  dispatchInventoryStock,
  fetchReservations,
  recordInventoryCustomerReturn,
  releaseReservation,
} from "@/lib/api/stockControlApi";
import { extractApiErrorMessage, unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import { newIdempotencyKey } from "@/lib/utils/stockAdapters";
import type {
  FulfilmentActionPayload,
  SalesFulfilmentOrder,
  SalesOrderFulfilmentStatus,
} from "@/types/salesFulfilment";
import type { SalesOrderDto } from "@/lib/api/salesOrdersApi";
import type { StockReservation } from "@/types/stockControl";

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

function adaptSalesOrderDto(
  dto: SalesOrderDto,
  reservations: StockReservation[] = []
): SalesFulfilmentOrder {
  const mappedStatus = (dto.status === "FULFILLED"
    ? "DISPATCHED"
    : dto.status === "PARTIALLY_FULFILLED"
    ? "PARTIALLY_DISPATCHED"
    : dto.status) as SalesOrderFulfilmentStatus;

  const resByProduct = new Map<string, number>();
  for (const r of reservations) {
    if (r.product?.id) {
      resByProduct.set(r.product.id, (resByProduct.get(r.product.id) ?? 0) + (r.heldQuantity ?? 0));
    }
  }

  return {
    id: dto.id,
    orderNumber: dto.orderNumber,
    customerId: dto.customerId,
    customerName: dto.customer?.name || dto.customerId,
    customerEmail: dto.customer?.email || undefined,
    shippingAddress: "—",
    orderDate: dto.orderDate || dto.createdAt,
    expectedDispatchDate: dto.expectedDeliveryDate || undefined,
    currency: dto.currency || "INR",
    totalAmount: Number(dto.totalAmount ?? 0),
    status: mappedStatus,
    agreedDeductionTrigger: "CONFIRMED_DISPATCH",
    lines: (dto.items || []).map((item, idx) => {
      const ordered = Number(item.quantity ?? 0);
      const dispatched = Number(item.fulfilledQty ?? 0);
      const reserved =
        item.productId && resByProduct.has(item.productId)
          ? resByProduct.get(item.productId)!
          : Number(item.reservedQty ?? 0);
      return {
        id: item.id || `${dto.id}-line-${idx}`,
        productId: item.productId || "",
        productName: item.name,
        unit: "PCS",
        orderedQuantity: ordered,
        availableStock: 0,
        reservedQuantity: reserved,
        pickedQuantity: 0,
        packedQuantity: 0,
        dispatchedQuantity: dispatched,
        remainingQuantity: Math.max(0, ordered - dispatched),
        backorderQuantity: 0,
        unitPrice: Number(item.unitPrice ?? 0),
      };
    }),
    dispatches: [],
    createdAt: dto.createdAt,
  };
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
  } catch (err: any) {
    if (err?.response?.status === 404) {
      try {
        const params: Record<string, string> = {};
        if (filters?.status) params.status = filters.status;
        if (filters?.search?.trim()) params.search = filters.search.trim();
        const fallback = await api.get("/api/sales/sales-orders", { params });
        const list = unwrapList<SalesOrderDto>(fallback.data, ["orders", "data", "items"]);
        return list.map((o) => adaptSalesOrderDto(o));
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to load sales fulfilment orders.");
      }
    }
    throwNormalized(err, "Failed to load sales fulfilment orders.");
  }
}

export async function fetchSalesFulfilmentOrderById(
  orderId: string
): Promise<SalesFulfilmentOrder> {
  try {
    const res = await api.get(`/api/sales/orders/${encodeURIComponent(orderId)}`);
    return unwrapEnvelope<SalesFulfilmentOrder>(res.data);
  } catch (err: any) {
    if (err?.response?.status === 404) {
      try {
        const [orderRes, reservations] = await Promise.all([
          api.get(`/api/sales/sales-orders/${encodeURIComponent(orderId)}`),
          fetchReservations({ orderId }).catch(() => [] as StockReservation[]),
        ]);
        const dto = unwrapEnvelope<SalesOrderDto>(orderRes.data);
        return adaptSalesOrderDto(dto, reservations);
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to load sales order fulfilment details.");
      }
    }
    throwNormalized(err, "Failed to load sales order fulfilment details.");
  }
}

export async function createSalesOrder(payload: {
  customerId: string;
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
  } catch (err: any) {
    if (err?.response?.status === 404) {
      try {
        const fallback = await api.post("/api/sales/sales-orders", {
          customerId: payload.customerId,
          currency: payload.currency || "INR",
          notes: `Shipping: ${payload.shippingAddress}`,
          items: payload.lines.map((l) => ({
            productId: l.productId,
            name: l.productId,
            quantity: l.orderedQuantity,
            unitPrice: l.unitPrice ?? 0,
          })),
        });
        return adaptSalesOrderDto(unwrapEnvelope<SalesOrderDto>(fallback.data));
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to create sales order.");
      }
    }
    throwNormalized(err, "Failed to create sales order.");
  }
}

/** Bills one delivery at the order's prices. Asking twice returns the invoice that already exists. */
export async function createDispatchInvoice(salesDispatchId: string): Promise<{ alreadyInvoiced: boolean }> {
  try {
    const res = await api.post("/finance/invoices/create", { salesDispatchId, status: "SENT" });
    return { alreadyInvoiced: Boolean(res.data?.alreadyInvoiced) };
  } catch (err) {
    throwNormalized(err, "Failed to create the invoice for this delivery.");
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
  } catch (err: any) {
    // If /api/sales/orders/:id/fulfilment is unmounted (404), fall back to Swagger's /api/inventory/* fulfilment endpoints
    if (err?.response?.status === 404) {
      try {
        const order = await fetchSalesFulfilmentOrderById(orderId);
        if (payload.action === "RESERVE_STOCK") {
          await createReservation({
            orderId: order.id,
            orderNumber: order.orderNumber,
            warehouseId: payload.warehouseId,
            expiresAt: payload.expiresAt,
            idempotencyKey: newIdempotencyKey(),
            lines: (order.lines || [])
              .filter((l) => l.productId && l.remainingQuantity > 0)
              .map((l) => ({
                orderLineId: l.id,
                productId: l.productId,
                quantity: Math.max(0, l.remainingQuantity - l.reservedQuantity),
              }))
              .filter((l) => l.quantity > 0),
          });
        } else if (payload.action === "CONFIRM_DISPATCH") {
          await dispatchInventoryStock({
            orderId: order.id,
            warehouseId: payload.warehouseId,
            deliveryChallanNumber: payload.deliveryChallanNumber,
            idempotencyKey: newIdempotencyKey(),
            lines: payload.lines.map((l) => ({
              orderLineId: l.orderLineId,
              productId: l.productId,
              quantity: l.dispatchedQuantity,
              batchNumber: l.batchNumber,
              serialNumbers: l.serialNumbers,
            })),
          });
        } else if (payload.action === "RECORD_RETURN") {
          await recordInventoryCustomerReturn({
            orderId: order.id,
            dispatchId: payload.dispatchId,
            reason: payload.reason,
            idempotencyKey: newIdempotencyKey(),
            lines: payload.lines.map((l) => ({
              orderLineId: l.orderLineId,
              productId: l.productId,
              quantity: l.returnedQuantity,
            })),
          });
        } else if (payload.action === "CANCEL_BEFORE_DISPATCH") {
          await releaseReservation({
            orderId: order.id,
            reason: payload.reason,
          });
        } else {
          throw err;
        }
        return await fetchSalesFulfilmentOrderById(orderId);
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to execute fulfilment action.");
      }
    }
    throwNormalized(err, "Failed to execute fulfilment action.");
  }
}
