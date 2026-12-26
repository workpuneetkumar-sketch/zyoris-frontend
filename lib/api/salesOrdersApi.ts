import api from "@/lib/api/api";

export type QuoteStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "SENT"
  | "VIEWED"
  | "SIGNED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export type SalesOrderStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "CONFIRMED"
  | "PARTIALLY_FULFILLED"
  | "FULFILLED"
  | "CANCELLED";

export interface QuoteItemDto {
  id?: string;
  productId?: string | null;
  name: string;
  description?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercentage?: number;
  taxRate?: number;
  taxAmount?: number;
  totalPrice?: number;
}

export interface QuoteDto {
  id: string;
  quoteNumber: string;
  version: number;
  status: QuoteStatus;
  customerId?: string | null;
  customer?: { id: string; name: string; email?: string | null } | null;
  currency: string;
  subtotal: number;
  discountPercentage: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  taxRuleCode?: string | null;
  taxRate?: string | number | null;
  notes?: string | null;
  validUntil?: string | null;
  items: QuoteItemDto[];
  createdAt: string;
}

export interface SalesOrderItemDto {
  id?: string;
  productId?: string | null;
  name: string;
  description?: string | null;
  quantity: string | number;
  fulfilledQty?: string | number;
  reservedQty?: string | number;
  unitPrice: string | number;
  discountPercentage?: string | number;
  taxRate?: string | number;
  taxAmount?: string | number;
  lineTotal?: string | number;
}

export interface SalesOrderDto {
  id: string;
  orderNumber: string;
  customerId: string;
  customer?: { id: string; name: string; email?: string | null; creditLimit?: string | null } | null;
  quoteId?: string | null;
  quote?: { id: string; quoteNumber: string; status: string } | null;
  status: SalesOrderStatus;
  currency: string;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  paymentTerms?: string | null;
  taxRuleCode?: string | null;
  taxRate?: string | number | null;
  subtotal: string | number;
  discountAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  notes?: string | null;
  creditCheckPassed: boolean;
  creditCheckMessage?: string | null;
  stockReservationStatus: string;
  items: SalesOrderItemDto[];
  audits?: Array<{
    id: string;
    action: string;
    actorId?: string | null;
    metadata?: any;
    createdAt: string;
  }>;
  createdAt: string;
}

// ── Quotes ───────────────────────────────────────────────────────────────────

export async function listQuotes(params?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<{ data: QuoteDto[]; pagination: any }> {
  const res = await api.get("/api/sales/quotes", { params });
  return res.data;
}

export async function createQuote(payload: {
  customerId?: string;
  currency?: string;
  discountPercentage?: number;
  taxAmount?: number;
  notes?: string;
  items: QuoteItemDto[];
}): Promise<QuoteDto> {
  const res = await api.post("/api/sales/quotes", payload);
  return res.data;
}

export async function getQuote(id: string): Promise<QuoteDto> {
  const res = await api.get(`/api/sales/quotes/${encodeURIComponent(id)}`);
  return res.data;
}

export async function updateQuote(
  id: string,
  payload: {
    customerId?: string | null;
    discountPercentage?: number;
    taxAmount?: number;
    notes?: string | null;
    items?: QuoteItemDto[];
  }
): Promise<QuoteDto> {
  const res = await api.patch(`/api/sales/quotes/${encodeURIComponent(id)}`, payload);
  return res.data;
}

export async function submitQuote(id: string): Promise<QuoteDto> {
  const res = await api.post(`/api/sales/quotes/${encodeURIComponent(id)}/submit`);
  return res.data;
}

export async function confirmQuote(id: string): Promise<QuoteDto> {
  const res = await api.post(`/api/sales/quotes/${encodeURIComponent(id)}/confirm`);
  return res.data;
}

export async function cancelQuote(id: string, reason: string): Promise<QuoteDto> {
  const res = await api.post(`/api/sales/quotes/${encodeURIComponent(id)}/cancel`, { reason });
  return res.data;
}

export async function convertQuoteToOrder(id: string): Promise<SalesOrderDto> {
  const res = await api.post(`/api/sales/quotes/${encodeURIComponent(id)}/convert-to-order`);
  return res.data;
}

// ── Sales Orders ─────────────────────────────────────────────────────────────

export async function listSalesOrders(params?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<{ data: SalesOrderDto[]; pagination: any }> {
  const res = await api.get("/api/sales/sales-orders", { params });
  return res.data;
}

export async function getSalesOrder(id: string): Promise<SalesOrderDto> {
  const res = await api.get(`/api/sales/sales-orders/${encodeURIComponent(id)}`);
  return res.data;
}

export async function createSalesOrder(payload: {
  customerId: string;
  quoteId?: string;
  currency?: string;
  paymentTerms?: string;
  taxRuleCode?: string;
  taxRate?: number;
  notes?: string;
  items: SalesOrderItemDto[];
}): Promise<SalesOrderDto> {
  const res = await api.post("/api/sales/sales-orders", payload);
  return res.data;
}

export async function updateSalesOrder(
  id: string,
  payload: {
    paymentTerms?: string | null;
    taxRuleCode?: string | null;
    taxRate?: number | null;
    notes?: string | null;
    items?: SalesOrderItemDto[];
  }
): Promise<SalesOrderDto> {
  const res = await api.patch(`/api/sales/sales-orders/${encodeURIComponent(id)}`, payload);
  return res.data;
}

export async function submitSalesOrder(id: string): Promise<SalesOrderDto> {
  const res = await api.post(`/api/sales/sales-orders/${encodeURIComponent(id)}/submit`);
  return res.data;
}

export async function confirmSalesOrder(
  id: string
): Promise<{ salesOrder: SalesOrderDto; stockReservation: { reserved: false; status: string; owner: string; message: string } }> {
  const res = await api.post(`/api/sales/sales-orders/${encodeURIComponent(id)}/confirm`);
  return res.data;
}

export async function cancelSalesOrder(id: string, reason: string): Promise<SalesOrderDto> {
  const res = await api.post(`/api/sales/sales-orders/${encodeURIComponent(id)}/cancel`, { reason });
  return res.data;
}
