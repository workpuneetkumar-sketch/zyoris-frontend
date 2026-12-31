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

export interface ArNoteGlPostingDto {
  eventId: string;
  status: "PENDING" | "PROCESSED" | "FAILED" | string;
  errorMessage?: string | null;
  retryCount?: number;
  journalEntryId?: string | null;
  journalNumber?: string | null;
  journalStatus?: string | null;
  processedAt?: string | null;
}

export interface GlEventRetryResultDto {
  eventId: string;
  status: string;
  journalEntryId: string | null;
  journalNumber: string | null;
  alreadyProcessed: boolean;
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
  glPosting?: ArNoteGlPostingDto | null;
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
  period?: { startDate: string | null; endDate: string | null };
  summary: {
    openingBalance?: string;
    totalDebits: string;
    totalCredits: string;
    closingBalance: string;
  };
  allocationHistory?: Array<{
    at: string;
    action: "ALLOCATED" | "UNALLOCATED";
    receiptId: string;
    receiptNumber: string;
    invoiceId: string;
    amount: string;
    reason?: string | null;
  }>;
  unmatchedReceipts?: Array<{
    id: string;
    receiptNumber: string;
    receiptDate: string;
    amount: string;
    unallocatedAmount: string;
    currency: string;
  }>;
  reconciliation?: {
    status: "RECONCILED" | "MISMATCH" | "NOT_CONFIGURED";
    statementBalance: string;
    receivableBalance: string | null;
    ledgerBalance: string | null;
    receivableDifference: string | null;
    ledgerDifference: string | null;
    unpostedEvents: Array<{ id: string; eventType: string; status: string; retryCount: number; errorMessage?: string | null }>;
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

export interface OperationalEventDto {
  id: string;
  eventId: string;
  sourceModule: string;
  sourceRecordId: string;
  eventType: string;
  status: "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED" | "DEAD_LETTER" | string;
  retryCount: number;
  lastError?: string | null;
  reconciliationRef?: string | null;
  createdAt: string;
  processedAt?: string | null;
}

export async function listOperationalEvents(status?: string) {
  const res = await api.get("/api/operational-events", { params: status ? { status } : undefined });
  return (res.data?.events ?? []) as OperationalEventDto[];
}

export async function retryOperationalEvent(id: string) {
  const res = await api.post(`/api/operational-events/${encodeURIComponent(id)}/retry`);
  return res.data as { data: OperationalEventDto; alreadyProcessed: boolean };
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
  allocations: Array<{ invoiceId: string; amount: number }>,
  idempotencyKey?: string
) {
  const res = await api.post(`/finance/ar/receipts/${encodeURIComponent(receiptId)}/allocate`, { allocations, idempotencyKey });
  return res.data;
}

export async function unallocateArReceipt(
  receiptId: string,
  payload: { invoiceId: string; amount: number; reason: string; idempotencyKey: string }
) {
  const res = await api.post(`/finance/ar/receipts/${encodeURIComponent(receiptId)}/unallocate`, payload);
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
  idempotencyKey?: string;
}) {
  const res = await api.post("/finance/ar/credit-notes", payload);
  return res.data;
}

export async function issueCreditNote(noteId: string, salesReturnsAccountId?: string) {
  const res = await api.post(`/finance/ar/credit-notes/${encodeURIComponent(noteId)}/issue`, {
    ...(salesReturnsAccountId ? { salesReturnsAccountId } : {}),
  });
  return res.data;
}

export async function cancelCreditNote(noteId: string, reason?: string) {
  const res = await api.post(`/finance/ar/credit-notes/${encodeURIComponent(noteId)}/cancel`, {
    ...(reason ? { reason } : {}),
  });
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
  incomeAccountId?: string;
  reason: string;
  issueImmediately?: boolean;
  idempotencyKey?: string;
}) {
  const res = await api.post("/finance/ar/debit-notes", payload);
  return res.data;
}

export async function issueDebitNote(noteId: string, incomeAccountId?: string) {
  const res = await api.post(`/finance/ar/debit-notes/${encodeURIComponent(noteId)}/issue`, {
    ...(incomeAccountId ? { incomeAccountId } : {}),
  });
  return res.data;
}

export async function cancelDebitNote(noteId: string, reason?: string) {
  const res = await api.post(`/finance/ar/debit-notes/${encodeURIComponent(noteId)}/cancel`, {
    ...(reason ? { reason } : {}),
  });
  return res.data;
}

export async function retryGlAccountingEvent(eventId: string) {
  const res = await api.post(
    `/finance/invoices/gl-events/${encodeURIComponent(eventId)}/retry`
  );
  return res.data as { success: boolean; data: GlEventRetryResultDto };
}

export async function createArRefund(payload: {
  receiptId?: string;
  paymentId?: string;
  creditNoteId?: string;
  refundId?: string;
  idempotencyKey?: string;
  payoutAccountId?: string;
  debitAccountId?: string;
  isAdvance?: boolean;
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

export async function approveWriteOffRequest(
  requestId: string,
  payload: { badDebtAccountId: string; reviewNotes?: string }
) {
  const res = await api.post(
    `/finance/ar/write-off-requests/${encodeURIComponent(requestId)}/approve`,
    payload
  );
  return res.data;
}

export async function rejectWriteOffRequest(requestId: string, reason: string) {
  const res = await api.post(
    `/finance/ar/write-off-requests/${encodeURIComponent(requestId)}/reject`,
    { reason }
  );
  return res.data;
}

export async function cancelWriteOffRequest(requestId: string, reason?: string) {
  const res = await api.post(
    `/finance/ar/write-off-requests/${encodeURIComponent(requestId)}/cancel`,
    { ...(reason ? { reason } : {}) }
  );
  return res.data;
}

export async function getCustomerStatement(customerId: string, period: { startDate?: string; endDate?: string } = {}) {
  const res = await api.get(`/finance/ar/customers/${encodeURIComponent(customerId)}/statement`, {
    params: { startDate: period.startDate || undefined, endDate: period.endDate || undefined },
  });
  return res.data as { success: boolean; data: CustomerStatementDto };
}
