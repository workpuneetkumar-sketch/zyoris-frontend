// lib/api/finance/payablesApi.ts
// Vendor Bills & Outgoing Payouts API backed by /finance/payables, plus Receivable Aging helper.

import api from "@/lib/api/api";
import { Invoice, isInvoiceOverdue, getInvoiceReceivable, roundCurrency } from "./invoicesApi";

export type PayableStatus = "UNPAID" | "SCHEDULED" | "PAID";

export interface VendorPayable {
  id: string;
  vendorId?: string;
  vendorName: string;
  billNumber?: string;
  amount: number;
  dueDate: string;
  paymentDate?: string;
  method: "BANK_TRANSFER" | "UPI" | "CHEQUE" | "CASH";
  referenceId?: string;
  status: PayableStatus;
  notes?: string;
  createdAt: string;
  backendPersisted?: boolean;
}

export interface CreateVendorPayableInput {
  vendorId?: string;
  vendorName: string;
  billNumber?: string;
  amount: number;
  dueDate: string;
  paymentDate?: string;
  method: "BANK_TRANSFER" | "UPI" | "CHEQUE" | "CASH";
  referenceId?: string;
  status: PayableStatus;
  notes?: string;
}

export async function fetchVendorPayables(): Promise<{
  payables: VendorPayable[];
  endpointMounted: boolean;
}> {
  try {
    const res = await api.get("/finance/payables");
    const data = res.data?.data ?? res.data;
    const list = Array.isArray(data) ? data : [];
    return { payables: list, endpointMounted: true };
  } catch (err: unknown) {
    const error = err as { response?: { data?: { message?: string } }; message?: string };
    throw new Error(error?.response?.data?.message || error?.message || "Failed to fetch vendor payables");
  }
}

export async function createVendorPayable(
  input: CreateVendorPayableInput
): Promise<{ payable: VendorPayable; endpointMounted: boolean }> {
  try {
    const res = await api.post("/finance/payables", {
      ...input,
      amount: roundCurrency(input.amount),
    });
    const data = res.data?.data ?? res.data;
    return { payable: { ...data, backendPersisted: true }, endpointMounted: true };
  } catch (err: unknown) {
    const error = err as { response?: { data?: { message?: string } }; message?: string };
    throw new Error(error?.response?.data?.message || error?.message || "Failed to record vendor payable");
  }
}

export async function updateVendorPayableStatus(
  id: string,
  status: PayableStatus
): Promise<void> {
  try {
    await api.patch(`/finance/payables/${id}`, { status });
  } catch (err: unknown) {
    const error = err as { response?: { data?: { message?: string } }; message?: string };
    throw new Error(error?.response?.data?.message || error?.message || "Failed to update payable status");
  }
}

export interface AgingBuckets {
  current: number;
  days1to30: number;
  days31to60: number;
  days61to90: number;
  days90plus: number;
  totalReceivable: number;
}

export function computeReceivableAging(
  invoices: Invoice[],
  paidByInvoice: Record<string, number> = {}
): AgingBuckets {
  const buckets: AgingBuckets = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    days90plus: 0,
    totalReceivable: 0,
  };

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  invoices.forEach((inv) => {
    const paid = paidByInvoice[inv.id] || 0;
    const balance = getInvoiceReceivable(inv, paid);
    if (balance <= 0) return;

    buckets.totalReceivable = roundCurrency(buckets.totalReceivable + balance);
    if (!isInvoiceOverdue(inv, paid)) {
      buckets.current = roundCurrency(buckets.current + balance);
      return;
    }

    const due = new Date(inv.dueDate);
    const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const diffDays = Math.max(1, Math.floor((today.getTime() - dueMidnight.getTime()) / (1000 * 60 * 60 * 24)));

    if (diffDays <= 30) buckets.days1to30 = roundCurrency(buckets.days1to30 + balance);
    else if (diffDays <= 60) buckets.days31to60 = roundCurrency(buckets.days31to60 + balance);
    else if (diffDays <= 90) buckets.days61to90 = roundCurrency(buckets.days61to90 + balance);
    else buckets.days90plus = roundCurrency(buckets.days90plus + balance);
  });

  return buckets;
}
