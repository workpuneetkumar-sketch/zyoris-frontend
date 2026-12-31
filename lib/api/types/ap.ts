// lib/api/types/ap.ts
// TypeScript contracts for Vendor Ledger, AP Aging, and AP-to-GL Reconciliation.

export type VendorLedgerTransactionType =
  | "VENDOR_BILL"
  | "TDS_DEDUCTED"
  | "VENDOR_PAYMENT"
  | "VENDOR_ADVANCE"
  | "VENDOR_REFUND";

export interface VendorLedgerEntry {
  transactionDate: string;
  transactionType: VendorLedgerTransactionType;
  sourceId: string;
  sourceReference: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  unappliedAmount: number;
  glJournalId?: string | null;
  allocatedBillIds: string[];
  allocations?: Array<{ vendorBillId: string; vendorInvoiceNumber?: string | null; amount: number }>;
}

export interface VendorPaymentRow {
  id: string;
  paymentNumber?: string | null;
  vendorId: string;
  paidAt: string;
  method: string;
  reference: string;
  currency: string;
  amount: number;
  unallocatedAmount: number;
  refundedAmount: number;
  status: "ALLOCATED" | "PARTIALLY_ALLOCATED" | "UNALLOCATED" | "REFUNDED" | "REVERSED";
  allocations: Array<{ vendorBillId: string; vendorInvoiceNumber: string; billStatus: string; amount: number }>;
  refunds: Array<{ id: string; kind: "REFUND" | "REVERSAL"; amount: number; reference: string; reason: string; refundedAt: string }>;
  history: Array<{ action: string; at: string; vendorInvoiceNumber?: string | null; amount?: string | number | null; reason?: string | null }>;
}

export interface VendorLedgerResponse {
  vendor: {
    id: string;
    vendorCode: string;
    name: string;
    currency: string;
    isActive: boolean;
  };
  filters: {
    startDate?: string | null;
    endDate?: string | null;
  };
  openingBalance: number;
  pageOpeningBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  unappliedAdvancesTotal: number;
  entries: VendorLedgerEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type AgingBasis = "DUE_DATE" | "BILL_DATE";

export interface ApAgingVendorRow {
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  current: number;
  days1to30: number;
  days31to60: number;
  days61to90: number;
  days90plus: number;
  total: number;
  unappliedAdvances: number;
  billCount: number;
}

export interface ApAgingBillRow {
  billId: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  vendorInvoiceNumber: string;
  billDate: string;
  dueDate: string;
  status: string;
  currency: string;
  totalAmount: number;
  paidAsOfDate: number;
  balanceDue: number;
  agingBucket: "current" | "days1to30" | "days31to60" | "days61to90" | "days90plus";
  daysPastBasis: number;
  glJournalId?: string | null;
}

export interface ApAgingResponse {
  asOfDate: string;
  agingBasis: AgingBasis;
  summary: {
    current: number;
    days1to30: number;
    days31to60: number;
    days61to90: number;
    days90plus: number;
    totalPayable: number;
    unappliedAdvancesTotal: number;
  };
  vendors: ApAgingVendorRow[];
  bills: ApAgingBillRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApReconciliationMismatch {
  type: "SUBLEDGER_GL_VARIANCE" | "UNPOSTED_VENDOR_BILL" | string;
  billId?: string;
  vendorId?: string;
  vendorName?: string;
  vendorInvoiceNumber?: string;
  amount?: number;
  message?: string;
}

export interface ApReconciliationResponse {
  asOfDate: string;
  apControlAccountId: string;
  apControlAccount: {
    id: string;
    code: string;
    name: string;
    type: string;
  };
  openBillsTotal?: number;
  subledgerTotal: number;
  glControlBalance: number;
  unappliedAdvancesTotal: number;
  variance: number;
  difference: number;
  isReconciled: boolean;
  status: "RECONCILED" | "UNRECONCILED" | string;
  mismatches: ApReconciliationMismatch[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
