import api from "@/lib/api/api";

export interface ArReceiptDto {
  id: string;
  receiptNumber: string;
  customerId: string;
  customer?: { id: string; name: string; email?: string | null } | null;
  paymentId?: string | null;
  receiptDate: string;
  amount: string | number;
  unallocatedAmount: string | number;
  currency: string;
  paymentMethod: string;
  reference?: string | null;
  isAdvance: boolean;
  status: string;
  allocations?: Array<{
    id: string;
    invoiceId: string;
    allocatedAmount: string | number;
    invoice?: { id: string; status: string; totalAmount?: any } | null;
  }>;
}

export interface ArNoteDto {
  id: string;
  noteNumber: string;
  customerId: string;
  customer?: { id: string; name: string } | null;
  invoiceId?: string | null;
  status: string;
  currency: string;
  subtotal: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  reason: string;
  createdAt: string;
}

export interface ArWriteOffRequestDto {
  id: string;
  requestNumber: string;
  customerId: string;
  customer?: { id: string; name: string } | null;
  invoiceId: string;
  amount: string | number;
  reason: string;
  status: string;
  createdAt: string;
}

export interface CustomerStatementDto {
  customer: {
    id: string;
    name: string;
    email?: string | null;
    gstin?: string | null;
    paymentTerms?: string | null;
    creditLimit?: string | null;
  };
  summary: {
    totalDebits: string;
    totalCredits: string;
    closingBalance: string;
  };
  entries: Array<{
    date: string;
    type: "INVOICE" | "RECEIPT" | "CREDIT_NOTE" | "DEBIT_NOTE" | "REFUND";
    reference: string;
    debit: string;
    credit: string;
    runningBalance: string;
  }>;
}

export async function listArReceipts(customerId?: string) {
  const res = await api.get("/finance/ar/receipts", { params: customerId ? { customerId } : undefined });
  return res.data as { success: boolean; data: ArReceiptDto[] };
}

export async function createArReceipt(payload: {
  customerId: string;
  amount: number;
  paymentMethod: string;
  reference?: string;
  isAdvance?: boolean;
  notes?: string;
  allocations?: Array<{ invoiceId: string; amount: number }>;
}) {
  const res = await api.post("/finance/ar/receipts", payload);
  return res.data;
}

export async function allocateArReceipt(
  receiptId: string,
  allocations: Array<{ invoiceId: string; amount: number }>
) {
  const res = await api.post(`/finance/ar/receipts/${encodeURIComponent(receiptId)}/allocate`, { allocations });
  return res.data;
}

export async function listCreditNotes(customerId?: string) {
  const res = await api.get("/finance/ar/credit-notes", { params: customerId ? { customerId } : undefined });
  return res.data as { success: boolean; data: ArNoteDto[] };
}

export async function createCreditNote(payload: {
  customerId: string;
  invoiceId?: string;
  subtotal: number;
  taxAmount?: number;
  reason: string;
  issueImmediately?: boolean;
}) {
  const res = await api.post("/finance/ar/credit-notes", payload);
  return res.data;
}

export async function listDebitNotes(customerId?: string) {
  const res = await api.get("/finance/ar/debit-notes", { params: customerId ? { customerId } : undefined });
  return res.data as { success: boolean; data: ArNoteDto[] };
}

export async function createDebitNote(payload: {
  customerId: string;
  invoiceId?: string;
  subtotal: number;
  taxAmount?: number;
  reason: string;
  issueImmediately?: boolean;
}) {
  const res = await api.post("/finance/ar/debit-notes", payload);
  return res.data;
}

export async function createArRefund(payload: {
  receiptId?: string;
  paymentId?: string;
  amount?: number;
  reason: string;
}) {
  const res = await api.post("/finance/ar/refunds", payload);
  return res.data;
}

export async function listWriteOffRequests(status?: string) {
  const res = await api.get("/finance/ar/write-off-requests", { params: status ? { status } : undefined });
  return res.data as { success: boolean; data: ArWriteOffRequestDto[] };
}

export async function createWriteOffRequest(payload: {
  customerId: string;
  invoiceId: string;
  amount: number;
  reason: string;
}) {
  const res = await api.post("/finance/ar/write-off-requests", payload);
  return res.data;
}

export async function getCustomerStatement(customerId: string) {
  const res = await api.get(`/finance/ar/customers/${encodeURIComponent(customerId)}/statement`);
  return res.data as { success: boolean; data: CustomerStatementDto };
}
