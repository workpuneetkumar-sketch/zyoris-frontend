// lib/api/finance/apApi.ts
// Canonical AP API client: Vendor Ledger (/api/vendors/:id/ledger),
// AP Aging (/finance/ap/aging), and AP-to-GL Reconciliation (/finance/ap/reconciliation).

import api from "@/lib/api/api";
import { extractGLErrorMessage } from "@/lib/api/finance/glApi";
import type {
  AgingBasis,
  ApAgingResponse,
  ApReconciliationResponse,
  VendorLedgerResponse,
} from "@/lib/api/types/ap";

export async function fetchVendorLedger(
  vendorId: string,
  params: {
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<VendorLedgerResponse> {
  const query: Record<string, string | number> = {
    page: params.page ?? 1,
    limit: Math.min(200, params.limit ?? 50),
  };
  if (params.startDate) query.startDate = params.startDate;
  if (params.endDate) query.endDate = params.endDate;

  try {
    const res = await api.get(`/api/vendors/${encodeURIComponent(vendorId)}/ledger`, {
      params: query,
    });
    return (res.data?.data ?? res.data) as VendorLedgerResponse;
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load vendor ledger"));
  }
}

export async function fetchApAging(
  params: {
    asOfDate?: string;
    vendorId?: string;
    agingBasis?: AgingBasis;
    page?: number;
    limit?: number;
  } = {}
): Promise<ApAgingResponse> {
  const query: Record<string, string | number> = {
    page: params.page ?? 1,
    limit: Math.min(200, params.limit ?? 50),
    agingBasis: params.agingBasis ?? "DUE_DATE",
  };
  if (params.asOfDate) query.asOfDate = params.asOfDate;
  if (params.vendorId) query.vendorId = params.vendorId;

  try {
    const res = await api.get("/finance/ap/aging", { params: query });
    return (res.data?.data ?? res.data) as ApAgingResponse;
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load AP aging report"));
  }
}

export async function fetchApReconciliation(
  params: {
    asOfDate?: string;
    vendorId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<ApReconciliationResponse> {
  const query: Record<string, string | number> = {
    page: params.page ?? 1,
    limit: Math.min(200, params.limit ?? 50),
  };
  if (params.asOfDate) query.asOfDate = params.asOfDate;
  if (params.vendorId) query.vendorId = params.vendorId;

  try {
    const res = await api.get("/finance/ap/reconciliation", { params: query });
    return (res.data?.data ?? res.data) as ApReconciliationResponse;
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load AP-to-GL reconciliation"));
  }
}
