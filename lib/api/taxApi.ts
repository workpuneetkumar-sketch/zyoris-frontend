import api from "@/lib/api/api";
import { extractApiErrorMessage, unwrapEnvelope } from "@/lib/utils/erpHelpers";
import type {
  AuditEntry,
  GstOptions,
  GstReturnVersion,
  GstrReturnDataset,
  ItcListResponse,
  TaxConfigResponse,
  TaxCreditDebitNote,
  TaxRegistersResponse,
  TaxRule,
  TdsDeductionRecord,
  TdsSummaryResponse,
} from "@/types/tax";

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

export async function fetchTaxConfig(): Promise<TaxConfigResponse> {
  try {
    const res = await api.get("/api/tax/config");
    const raw = unwrapEnvelope<Partial<TaxConfigResponse>>(res.data) || {};
    return {
      gstSetup: raw.gstSetup || {},
      rules: Array.isArray(raw.rules) ? raw.rules : [],
      states: Array.isArray(raw.states) ? raw.states : [],
    };
  } catch (err) {
    throwNormalized(err, "Failed to load GST & TDS tax configuration.");
  }
}

export async function saveTaxConfig(payload: { gstin?: string; legalName?: string }): Promise<TaxConfigResponse> {
  try {
    const res = await api.post("/api/tax/config", payload);
    return unwrapEnvelope<TaxConfigResponse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to save tax configuration.");
  }
}

export async function createTaxRule(payload: object): Promise<TaxRule> {
  try {
    const res = await api.post("/api/tax/rules", payload);
    return unwrapEnvelope<TaxRule>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to add the rule.");
  }
}

export async function decideTaxRule(id: string, action: "APPROVE" | "DEACTIVATE", reference: string): Promise<void> {
  try {
    await api.post(`/api/tax/rules/${encodeURIComponent(id)}/decision`, { action, reference });
  } catch (err) {
    throwNormalized(err, "Failed to update the rule.");
  }
}

/** Approved GST rules in force today, with the states for place of supply. */
export async function fetchGstOptions(): Promise<GstOptions> {
  try {
    const res = await api.get("/api/tax/rules", { params: { taxType: "GST" } });
    const today = new Date().toISOString().slice(0, 10);
    const inForce = ((res.data?.rules ?? []) as TaxRule[]).filter(
      (r) =>
        r.isActive && r.approvedAt && r.effectiveFrom.slice(0, 10) <= today && (!r.effectiveTo || r.effectiveTo.slice(0, 10) >= today)
    );
    // Newest version first, so the first of each code is the one the backend uses
    const rules = inForce.filter((r, i) => inForce.findIndex((x) => x.code === r.code) === i);
    return { rules, supplierState: res.data?.supplierState ?? null, states: res.data?.states ?? [] };
  } catch (err) {
    throwNormalized(err, "Failed to load GST rules.");
  }
}

export async function fetchTaxRegisters(period: string): Promise<TaxRegistersResponse> {
  try {
    const res = await api.get("/api/tax/registers", { params: { period } });
    const raw = unwrapEnvelope<Partial<TaxRegistersResponse>>(res.data) || {};
    return {
      period: raw.period || period,
      summary: raw.summary || {
        period,
        outputTaxTotal: 0,
        inputTaxTotal: 0,
        eligibleItcTotal: 0,
        ineligibleItcTotal: 0,
        creditNoteTaxDelta: 0,
        debitNoteTaxDelta: 0,
        netGstPayable: 0,
        tdsDeductedTotal: 0,
        exceptionCount: 0,
      },
      salesRegister: Array.isArray(raw.salesRegister) ? raw.salesRegister : [],
      purchaseRegister: Array.isArray(raw.purchaseRegister) ? raw.purchaseRegister : [],
      itcExceptions: Array.isArray(raw.itcExceptions) ? raw.itcExceptions : [],
      creditDebitNotes: Array.isArray(raw.creditDebitNotes) ? raw.creditDebitNotes : [],
    };
  } catch (err) {
    throwNormalized(err, "Failed to load GST registers and ITC summary.");
  }
}

export async function createTaxCreditDebitNote(payload: {
  noteType: "CREDIT_NOTE" | "DEBIT_NOTE";
  registerScope: "SALES" | "PURCHASE";
  sourceInvoiceId: string;
  noteDate: string;
  reason: string;
  taxableAdjustment: number;
}): Promise<TaxCreditDebitNote> {
  try {
    const res = await api.post("/api/tax/notes", payload);
    return unwrapEnvelope<TaxCreditDebitNote>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to issue credit/debit note.");
  }
}

export async function fetchItc(period: string, status?: string, reconciliation?: string): Promise<ItcListResponse> {
  try {
    const res = await api.get("/api/tax/itc", {
      params: { period, ...(status && { status }), ...(reconciliation && { reconciliation }) },
    });
    return unwrapEnvelope<ItcListResponse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to load input tax credit records.");
  }
}

export async function decideItc(id: string, payload: { status: string; reason: string; claimableAmount?: number }): Promise<void> {
  try {
    await api.patch(`/api/tax/itc/${encodeURIComponent(id)}`, payload);
  } catch (err) {
    throwNormalized(err, "Failed to update the credit.");
  }
}

export async function fetchItcHistory(id: string): Promise<AuditEntry[]> {
  try {
    const res = await api.get(`/api/tax/itc/${encodeURIComponent(id)}/history`);
    return unwrapEnvelope<AuditEntry[]>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to load the history.");
  }
}

export async function reconcileItc(payload: {
  period: string;
  source: string;
  records: Array<{ supplierGstin: string; invoiceNumber: string; taxAmount: number; taxableAmount?: number }>;
}): Promise<{ matched: number; mismatched: number; missingFromSupplier: number; notInBooks: Array<{ invoiceNumber: string }> }> {
  try {
    const res = await api.post("/api/tax/itc/reconcile", payload);
    return unwrapEnvelope(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to reconcile the statement.");
  }
}

export async function fetchGstrReturns(
  period: string
): Promise<{ returns: GstrReturnDataset[]; history: GstReturnVersion[] }> {
  try {
    const res = await api.get("/api/tax/returns", { params: { period } });
    const raw = unwrapEnvelope<{ returns?: GstrReturnDataset[]; history?: GstReturnVersion[] }>(res.data);
    return { returns: raw?.returns ?? [], history: raw?.history ?? [] };
  } catch (err) {
    throwNormalized(err, "Failed to load GSTR-1 / GSTR-3B preparation status.");
  }
}

export async function prepareOrValidateGstrReturn(payload: {
  returnType: "GSTR1" | "GSTR3B";
  period: string;
  action: "PREPARE" | "VALIDATE" | "EXPORT";
}): Promise<GstrReturnDataset> {
  try {
    const res = await api.post("/api/tax/returns/prepare", payload);
    return unwrapEnvelope<GstrReturnDataset>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to prepare/validate GSTR return dataset.");
  }
}

export async function confirmGstFiling(
  id: string,
  payload: { filingReference: string; filedAt: string; evidence: string }
): Promise<void> {
  try {
    await api.post(`/api/tax/returns/${encodeURIComponent(id)}/filing-confirmation`, payload);
  } catch (err) {
    throwNormalized(err, "Failed to record the filing.");
  }
}

export async function correctTds(id: string, tdsAmount: number, reason: string): Promise<void> {
  try {
    await api.post(`/api/tax/tds/${encodeURIComponent(id)}/correct`, { tdsAmount, reason });
  } catch (err) {
    throwNormalized(err, "Failed to correct the deduction.");
  }
}

export async function fetchTdsReport(
  period: string,
  sectionCode?: string
): Promise<TdsSummaryResponse> {
  try {
    const params: Record<string, string> = { period };
    if (sectionCode) params.section = sectionCode;
    const res = await api.get("/api/tax/tds", { params });
    const raw = unwrapEnvelope<Partial<TdsSummaryResponse>>(res.data) || {};
    return {
      period: raw.period || period,
      totalGrossPaid: typeof raw.totalGrossPaid === "number" ? raw.totalGrossPaid : 0,
      totalTdsDeducted: typeof raw.totalTdsDeducted === "number" ? raw.totalTdsDeducted : 0,
      bySection: Array.isArray(raw.bySection) ? raw.bySection : [],
      deductions: Array.isArray(raw.deductions) ? raw.deductions : [],
      reconciliation: raw.reconciliation,
    };
  } catch (err) {
    throwNormalized(err, "Failed to load TDS deduction report.");
  }
}

export async function recordTdsDeduction(payload: {
  sectionCode: string;
  deducteeName: string;
  deducteePan?: string;
  deducteeCategory?: string;
  sourceBillNumber?: string;
  paymentDate: string;
  grossAmount: number;
}): Promise<TdsDeductionRecord> {
  try {
    const res = await api.post("/api/tax/tds", payload);
    return unwrapEnvelope<TdsDeductionRecord>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to record TDS deduction.");
  }
}
