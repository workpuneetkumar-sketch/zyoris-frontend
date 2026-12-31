import api from "@/lib/api/api";
import { throwNormalized } from "@/lib/api/inventoryApi";
import { unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import { adaptPurchaseReturn, adaptVendorBill, toVendorBillRequest, toVendorPaymentRequest } from "@/lib/utils/stockAdapters";
import type {
  CreateGrnPayload,
  CreatePurchaseOrderPayload,
  CreatePurchaseReturnPayload,
  CreateRequisitionPayload,
  CreateRfqPayload,
  CreateVendorBillPayload,
  CreateVendorPayload,
  GoodsReceivedNote,
  PurchaseOrder,
  PurchaseOrderAction,
  PurchaseReturn,
  PurchaseRequisition,
  RequisitionAction,
  Rfq,
  SubmitQuotationPayload,
  Vendor,
  VendorBill,
  VendorInvitationStatus,
} from "@/types/procurement";

// ── Vendors (Canonical Vendor Master — /api/vendors) ──────────────────────────

function adaptVendor(raw: Record<string, any>): Vendor {
  const days = typeof raw.paymentTermsDays === "number" ? raw.paymentTermsDays : undefined;
  return {
    ...raw,
    id: String(raw.id ?? ""),
    vendorCode: raw.vendorCode ?? undefined,
    name: String(raw.name ?? ""),
    email: raw.email ?? undefined,
    phone: raw.phone ?? undefined,
    contactPerson: raw.contactPerson ?? undefined,
    gstin: raw.gstin ?? null,
    pan: raw.pan ?? null,
    state: raw.state ?? null,
    tdsSection: raw.tdsSection ?? null,
    deducteeCategory: raw.deducteeCategory ?? null,
    tdsExemption: raw.tdsExemption ?? null,
    address: raw.address ?? raw.addressLine1 ?? undefined,
    paymentTerms:
      raw.paymentTerms ?? (days !== undefined ? (days === 0 ? "Due on receipt" : `Net ${days}`) : undefined),
    currency: raw.currency ?? "INR",
    status: raw.status ?? (raw.isActive === false ? "INACTIVE" : "ACTIVE"),
  } as Vendor;
}

function parsePaymentTermsDays(terms?: string): number | undefined {
  if (!terms) return undefined;
  const trimmed = terms.trim();
  if (/due on receipt/i.test(trimmed)) return 0;
  const m = trimmed.match(/(\d+)/);
  if (!m) return undefined;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? Math.min(365, Math.max(0, n)) : undefined;
}

function toVendorRequest(
  payload: Partial<CreateVendorPayload>,
  isUpdate: boolean
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (payload.vendorCode !== undefined && payload.vendorCode.trim()) body.vendorCode = payload.vendorCode.trim();
  if (payload.name !== undefined) body.name = payload.name.trim();
  if (payload.email !== undefined) body.email = payload.email;
  if (payload.phone !== undefined) body.phone = payload.phone?.trim() || null;
  if (payload.address !== undefined) body.addressLine1 = payload.address?.trim() || null;
  if (payload.state !== undefined) body.state = payload.state || null;
  if (payload.gstin !== undefined) body.gstin = payload.gstin;
  if (payload.pan !== undefined) body.pan = payload.pan;
  if (payload.currency !== undefined && payload.currency.trim()) body.currency = payload.currency.trim().toUpperCase();
  const days = parsePaymentTermsDays(payload.paymentTerms);
  if (days !== undefined) body.paymentTermsDays = days;
  if (payload.contactPerson?.trim()) body.notes = `Contact: ${payload.contactPerson.trim()}`;
  if (payload.tdsSection !== undefined) body.tdsSection = payload.tdsSection;
  if (payload.deducteeCategory !== undefined) body.deducteeCategory = payload.deducteeCategory;
  if (payload.tdsExemption !== undefined) body.tdsExemption = payload.tdsExemption;
  if (isUpdate && payload.status !== undefined) body.isActive = payload.status === "ACTIVE";
  return body;
}

export async function fetchVendors(search?: string): Promise<Vendor[]> {
  try {
    const res = await api.get("/api/vendors", {
      params: search?.trim() ? { search: search.trim() } : undefined,
    });
    return unwrapList<Record<string, any>>(res.data, ["vendors", "items", "records", "data"]).map(
      adaptVendor
    );
  } catch (err) {
    throwNormalized(err, "Failed to load vendors.");
  }
}

export async function createVendor(payload: CreateVendorPayload): Promise<Vendor> {
  try {
    const res = await api.post("/api/vendors", toVendorRequest(payload, false));
    return adaptVendor(unwrapEnvelope<Record<string, any>>(res.data));
  } catch (err) {
    throwNormalized(err, "Failed to create vendor.");
  }
}

export async function updateVendor(id: string, payload: Partial<CreateVendorPayload>): Promise<Vendor> {
  try {
    const res = await api.patch(`/api/vendors/${encodeURIComponent(id)}`, toVendorRequest(payload, true));
    return adaptVendor(unwrapEnvelope<Record<string, any>>(res.data));
  } catch (err) {
    throwNormalized(err, "Failed to update vendor.");
  }
}

// ── Purchase Requisitions & Approval Inbox (Siddhant) ───────────────────────

export async function fetchRequisitions(filters?: {
  status?: string;
  mine?: boolean;
  pendingApproval?: boolean;
  search?: string;
}): Promise<PurchaseRequisition[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.mine) params.mine = "true";
    if (filters?.pendingApproval) params.pendingApproval = "true";
    if (filters?.search?.trim()) params.search = filters.search.trim();
    const res = await api.get("/api/procurement/requisitions", { params });
    return unwrapList<PurchaseRequisition>(res.data, ["requisitions", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load purchase requisitions.");
  }
}

export async function fetchRequisitionById(id: string): Promise<PurchaseRequisition> {
  try {
    const res = await api.get(`/api/procurement/requisitions/${encodeURIComponent(id)}`);
    return unwrapEnvelope<PurchaseRequisition>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to load purchase requisition details.");
  }
}

export async function createRequisition(payload: CreateRequisitionPayload): Promise<PurchaseRequisition> {
  try {
    const res = await api.post("/api/procurement/requisitions", payload);
    return unwrapEnvelope<PurchaseRequisition>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to create purchase requisition.");
  }
}

export async function updateRequisitionDraft(
  id: string,
  payload: Partial<CreateRequisitionPayload>
): Promise<PurchaseRequisition> {
  try {
    const res = await api.patch(`/api/procurement/requisitions/${encodeURIComponent(id)}`, payload);
    return unwrapEnvelope<PurchaseRequisition>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update draft requisition.");
  }
}

export async function transitionRequisition(
  id: string,
  payload: { action: RequisitionAction; comment?: string }
): Promise<PurchaseRequisition> {
  try {
    const res = await api.post(`/api/procurement/requisitions/${encodeURIComponent(id)}/action`, payload);
    return unwrapEnvelope<PurchaseRequisition>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to execute requisition action.");
  }
}

// ── RFQs, Vendor Quotations & Comparison (Siddhant + Om) ────────────────────

export async function fetchRfqs(filters?: { status?: string; search?: string }): Promise<Rfq[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.search?.trim()) params.search = filters.search.trim();
    const res = await api.get("/api/procurement/rfqs", { params });
    return unwrapList<Rfq>(res.data, ["rfqs", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load RFQs.");
  }
}

export async function fetchRfqById(id: string): Promise<Rfq> {
  try {
    const res = await api.get(`/api/procurement/rfqs/${encodeURIComponent(id)}`);
    return unwrapEnvelope<Rfq>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to load RFQ details.");
  }
}

export async function createRfq(payload: CreateRfqPayload): Promise<Rfq> {
  try {
    const res = await api.post("/api/procurement/rfqs", payload);
    return unwrapEnvelope<Rfq>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to create RFQ.");
  }
}

export async function submitVendorQuotation(
  rfqId: string,
  quote: SubmitQuotationPayload
): Promise<Rfq> {
  try {
    const res = await api.post(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/action`, {
      action: "SUBMIT_QUOTE",
      quote,
    });
    return unwrapEnvelope<Rfq>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to record vendor quotation.");
  }
}

export async function updateRfqInvitationStatus(
  rfqId: string,
  vendorId: string,
  status: VendorInvitationStatus
): Promise<Rfq> {
  try {
    const res = await api.post(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/action`, {
      action: "UPDATE_INVITATION",
      vendorId,
      status,
    });
    return unwrapEnvelope<Rfq>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update vendor invitation status.");
  }
}

export async function selectWinningVendorQuote(
  rfqId: string,
  payload: { quoteId: string; vendorId: string; selectionReason: string }
): Promise<Rfq> {
  try {
    const res = await api.post(`/api/procurement/rfqs/${encodeURIComponent(rfqId)}/action`, {
      action: "SELECT_VENDOR",
      ...payload,
    });
    return unwrapEnvelope<Rfq>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to select winning vendor quotation.");
  }
}

// ── Purchase Orders (Siddhant) ──────────────────────────────────────────────

export async function fetchPurchaseOrders(filters?: { status?: string; search?: string }): Promise<PurchaseOrder[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = filters.status;
    if (filters?.search?.trim()) params.search = filters.search.trim();
    const res = await api.get("/api/procurement/purchase-orders", { params });
    return unwrapList<PurchaseOrder>(res.data, ["purchaseOrders", "orders", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load purchase orders.");
  }
}

export async function fetchPurchaseOrderById(id: string): Promise<PurchaseOrder> {
  try {
    const res = await api.get(`/api/procurement/purchase-orders/${encodeURIComponent(id)}`);
    const po = unwrapEnvelope<PurchaseOrder>(res.data);
    return { ...po, vendorBills: (po.vendorBills ?? []).map(adaptVendorBill) };
  } catch (err) {
    throwNormalized(err, "Failed to load purchase order details.");
  }
}

export async function createPurchaseOrder(payload: CreatePurchaseOrderPayload): Promise<PurchaseOrder> {
  try {
    const res = await api.post("/api/procurement/purchase-orders", payload);
    return unwrapEnvelope<PurchaseOrder>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to create purchase order.");
  }
}

export async function updatePurchaseOrderDraft(
  id: string,
  payload: Partial<CreatePurchaseOrderPayload>
): Promise<PurchaseOrder> {
  try {
    const res = await api.patch(`/api/procurement/purchase-orders/${encodeURIComponent(id)}`, payload);
    return unwrapEnvelope<PurchaseOrder>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update draft purchase order.");
  }
}

export async function transitionPurchaseOrder(
  id: string,
  payload: {
    action: PurchaseOrderAction;
    comment?: string;
    reason?: string;
    amendment?: Partial<CreatePurchaseOrderPayload>;
  }
): Promise<PurchaseOrder> {
  try {
    const res = await api.post(`/api/procurement/purchase-orders/${encodeURIComponent(id)}/action`, payload);
    return unwrapEnvelope<PurchaseOrder>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update purchase order lifecycle.");
  }
}

// ── GRN & Purchase Returns (Siddhant) ───────────────────────────────────────

export async function fetchGrns(poId?: string): Promise<GoodsReceivedNote[]> {
  try {
    const res = await api.get("/api/procurement/grns", {
      params: poId ? { poId } : undefined,
    });
    return unwrapList<GoodsReceivedNote>(res.data, ["grns", "items", "records", "data"]);
  } catch (err) {
    throwNormalized(err, "Failed to load GRNs.");
  }
}

export async function createGrn(payload: CreateGrnPayload): Promise<GoodsReceivedNote> {
  try {
    const res = await api.post("/api/procurement/grns", payload);
    return unwrapEnvelope<GoodsReceivedNote>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to record GRN.");
  }
}

export async function fetchPurchaseReturns(poId?: string): Promise<PurchaseReturn[]> {
  try {
    const res = await api.get("/api/procurement/returns", {
      params: poId ? { poId } : undefined,
    });
    return unwrapList<Record<string, unknown>>(res.data, ["returns", "items", "records", "data"]).map(
      adaptPurchaseReturn
    );
  } catch (err) {
    throwNormalized(err, "Failed to load purchase returns.");
  }
}

export async function createPurchaseReturn(payload: CreatePurchaseReturnPayload): Promise<PurchaseReturn> {
  try {
    const res = await api.post("/api/procurement/returns", payload);
    return unwrapEnvelope<PurchaseReturn>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to record purchase return.");
  }
}

// ── Vendor Bills & Three-Way Matching (Om AP + Siddhant PO/GRN) ─────────────

export async function fetchVendorBills(poId?: string): Promise<VendorBill[]> {
  try {
    const res = await api.get("/api/procurement/vendor-bills", {
      params: poId ? { poId } : undefined,
    });
    return unwrapList<Record<string, unknown>>(res.data, ["vendorBills", "bills", "items", "records", "data"]).map(
      adaptVendorBill
    );
  } catch (err) {
    throwNormalized(err, "Failed to load vendor bills & 3-way matches.");
  }
}

export async function fetchVendorBillById(id: string): Promise<VendorBill> {
  try {
    const res = await api.get(`/api/procurement/vendor-bills/${encodeURIComponent(id)}`);
    return adaptVendorBill(unwrapEnvelope<Record<string, unknown>>(res.data));
  } catch (err) {
    throwNormalized(err, "Failed to load vendor bill details.");
  }
}

export async function createVendorBill(payload: CreateVendorBillPayload): Promise<VendorBill> {
  try {
    const res = await api.post("/api/procurement/vendor-bills", toVendorBillRequest(payload));
    return adaptVendorBill(unwrapEnvelope<Record<string, unknown>>(res.data));
  } catch (err) {
    throwNormalized(err, "Failed to record vendor bill.");
  }
}

export async function transitionVendorBill(
  id: string,
  payload: {
    action: "RECHECK_MATCH" | "APPROVE_PAYABLE" | "HOLD" | "REJECT" | "PAY";
    comment?: string;
    overrideMismatch?: boolean;
  }
): Promise<VendorBill> {
  try {
    const res = await api.post(`/api/procurement/vendor-bills/${encodeURIComponent(id)}/action`, payload);
    const result = unwrapEnvelope<Record<string, any>>(res.data);
    return adaptVendorBill(result.bill ?? result);
  } catch (err) {
    throwNormalized(err, "Failed to perform vendor bill action.");
  }
}

export async function recordVendorBillPayment(payload: {
  vendorId: string;
  paymentDate: string;
  amount: number;
  paymentMethod: "BANK_TRANSFER" | "UPI" | "CHEQUE" | "CASH" | string;
  reference?: string;
  notes?: string;
  idempotencyKey?: string;
  allocations: Array<{ billId: string; amount: number }>;
}): Promise<Record<string, unknown>> {
  try {
    const res = await api.post("/api/procurement/vendor-bills/payments", toVendorPaymentRequest(payload));
    return unwrapEnvelope<Record<string, unknown>>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to record vendor bill payment.");
  }
}

/**
 * Loads canonical vendors from /api/vendors, or if /api/vendors is not mounted (404),
 * derives known vendor IDs/names from Swagger-backed POs, Vendor Bills, and Finance Payables.
 */
export async function fetchVendorSuggestions(search?: string): Promise<Vendor[]> {
  try {
    return await fetchVendors(search);
  } catch (err: any) {
    if (err?.status !== 404 && !err?.endpointNotMounted) {
      return [];
    }
    const map = new Map<string, Vendor>();
    const [posRes, billsRes, payablesRes] = await Promise.allSettled([
      fetchPurchaseOrders(),
      fetchVendorBills(),
      api.get("/finance/payables"),
    ]);
    if (posRes.status === "fulfilled") {
      for (const po of posRes.value) {
        if (po.vendorId && !map.has(po.vendorId)) {
          map.set(po.vendorId, {
            id: po.vendorId,
            name: po.vendorName || po.vendorId,
            currency: po.currency || "INR",
            paymentTerms: po.paymentTerms || "Net 30",
            status: "ACTIVE",
          });
        }
      }
    }
    if (billsRes.status === "fulfilled") {
      for (const b of billsRes.value) {
        if (b.vendorId && !map.has(b.vendorId)) {
          map.set(b.vendorId, {
            id: b.vendorId,
            name: b.vendorName || b.vendorId,
            currency: b.currency || "INR",
            status: "ACTIVE",
          });
        }
      }
    }
    if (payablesRes.status === "fulfilled") {
      const payables = unwrapList<Record<string, any>>(payablesRes.value.data, ["payables", "items", "data"]);
      for (const p of payables) {
        const vid = String(p.vendorId || "");
        if (vid && !map.has(vid)) {
          map.set(vid, {
            id: vid,
            name: String(p.vendorName || vid),
            currency: "INR",
            status: "ACTIVE",
          });
        }
      }
    }
    const q = (search || "").trim().toLowerCase();
    return Array.from(map.values()).filter(
      (v) => !q || v.name.toLowerCase().includes(q) || v.id.toLowerCase().includes(q)
    );
  }
}
