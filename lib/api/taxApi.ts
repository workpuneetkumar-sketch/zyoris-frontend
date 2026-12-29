import api from "@/lib/api/api";
import { extractApiErrorMessage, unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import type {
  GstrReturnDataset,
  TaxConfigResponse,
  TaxCreditDebitNote,
  TaxRegistersResponse,
  TdsDeductionRecord,
  TdsSummaryResponse,
} from "@/types/tax";

export type TaxApiError = Error & {
  status?: number;
  endpointNotMounted?: boolean;
};

function throwNormalized(err: unknown, fallback: string): never {
  const parsed = extractApiErrorMessage(err, fallback);
  const error = new Error(parsed.message) as TaxApiError;
  error.status = parsed.status;
  error.endpointNotMounted = parsed.endpointNotMounted;
  throw error;
}

export interface SaveTaxConfigPayload {
  gstSetup?: TaxConfigResponse["gstSetup"];
  classification?: {
    ruleCode: string;
    hsnOrSac: string;
    description: string;
    cgstRate: number;
    sgstRate: number;
    igstRate: number;
    cessRate?: number;
    itcEligible: boolean;
  };
  tdsRule?: {
    sectionCode: string;
    description?: string;
    ratePercent: number;
    singleThreshold?: number | null;
    annualThreshold?: number | null;
  };
}

export async function fetchTaxConfig(): Promise<TaxConfigResponse> {
  try {
    const res = await api.get("/api/tax/config");
    const raw = unwrapEnvelope<Partial<TaxConfigResponse>>(res.data);
    if (!raw || typeof raw !== "object") {
      throw new Error("Invalid tax configuration response from server.");
    }
    return {
      gstSetup: raw.gstSetup || {},
      classifications: Array.isArray(raw.classifications) ? raw.classifications : [],
      tdsRules: Array.isArray(raw.tdsRules) ? raw.tdsRules : [],
    };
  } catch (err) {
    throwNormalized(err, "Failed to load GST & TDS tax configuration.");
  }
}

export async function saveTaxConfig(payload: SaveTaxConfigPayload): Promise<TaxConfigResponse> {
  try {
    const res = await api.post("/api/tax/config", payload);
    return unwrapEnvelope<TaxConfigResponse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to save tax configuration.");
  }
}

export async function updateTaxConfig(payload: SaveTaxConfigPayload): Promise<TaxConfigResponse> {
  try {
    const res = await api.put("/api/tax/config", payload);
    return unwrapEnvelope<TaxConfigResponse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update tax configuration.");
  }
}

export async function fetchTaxRegisters(period: string): Promise<TaxRegistersResponse> {
  try {
    const res = await api.get("/api/tax/registers", { params: { period } });
    const raw = unwrapEnvelope<Partial<TaxRegistersResponse>>(res.data);
    if (!raw || typeof raw !== "object" || !raw.summary) {
      throw new Error("Invalid tax registers response from server.");
    }
    return {
      period: raw.period || period,
      summary: raw.summary,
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

export async function fetchGstrReturns(period: string): Promise<GstrReturnDataset[]> {
  try {
    const res = await api.get("/api/tax/returns", { params: { period } });
    return unwrapList<GstrReturnDataset>(res.data, ["returns", "items", "data"]);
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

export async function fetchTdsReport(
  period: string,
  sectionCode?: string
): Promise<TdsSummaryResponse> {
  try {
    const params: Record<string, string> = { period };
    if (sectionCode) params.section = sectionCode;
    const res = await api.get("/api/tax/tds", { params });
    const raw = unwrapEnvelope<Partial<TdsSummaryResponse>>(res.data);
    if (
      !raw ||
      typeof raw !== "object" ||
      typeof raw.totalGrossPaid !== "number" ||
      typeof raw.totalTdsDeducted !== "number"
    ) {
      throw new Error("Invalid TDS deduction response from server.");
    }
    return {
      period: raw.period || period,
      totalGrossPaid: raw.totalGrossPaid,
      totalTdsDeducted: raw.totalTdsDeducted,
      bySection: Array.isArray(raw.bySection) ? raw.bySection : [],
      deductions: Array.isArray(raw.deductions) ? raw.deductions : [],
    };
  } catch (err) {
    throwNormalized(err, "Failed to load TDS deduction report.");
  }
}

export async function recordTdsDeduction(payload: {
  period: string;
  sectionCode: string;
  deducteeName: string;
  deducteePan?: string;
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
