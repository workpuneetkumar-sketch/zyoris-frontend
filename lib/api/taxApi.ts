import api from "@/lib/api/api";
import { loadFinanceSettings, saveFinanceSettings } from "@/lib/api/finance/financeSettings";
import { extractApiErrorMessage, unwrapEnvelope, unwrapList } from "@/lib/utils/erpHelpers";
import type {
  AuditEntry,
  GstOptions,
  GstReturnVersion,
  GstrReturnDataset,
  ItcListResponse,
  TaxConfigResponse,
  TaxCreditDebitNote,
  TaxRegisterEntry,
  TaxRegistersResponse,
  TaxRule,
  TdsDeductionRecord,
  TdsSummaryResponse,
} from "@/types/tax";

type RawRecord = Record<string, any>;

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

const is404 = (err: any) => err?.response?.status === 404;

const toNum = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

function adaptTaxRule(raw: RawRecord): TaxRule {
  return {
    id: String(raw.id ?? raw.code ?? raw.ruleCode ?? Math.random()),
    code: String(raw.code ?? raw.ruleCode ?? raw.sectionCode ?? "RULE"),
    taxType: String(raw.taxType ?? raw.type ?? (raw.sectionCode ? "TDS" : "GST")).toUpperCase(),
    rate: raw.rate ?? raw.ratePercent ?? raw.igstRate ?? 0,
    section: raw.section ?? raw.sectionCode ?? null,
    hsnSac: raw.hsnSac ?? raw.hsnOrSac ?? null,
    description: raw.description ?? raw.name ?? null,
    effectiveFrom: String(raw.effectiveFrom ?? raw.createdAt ?? new Date().toISOString()),
    effectiveTo: raw.effectiveTo ?? null,
    ruleVersion: Number(raw.ruleVersion ?? raw.version ?? 1),
    isActive: raw.isActive !== undefined ? Boolean(raw.isActive) : String(raw.status ?? "ACTIVE").toUpperCase() === "ACTIVE",
    approvedAt: raw.approvedAt ?? null,
    approvalReference: raw.approvalReference ?? null,
    params: raw.params ?? null,
  };
}

function adaptGstrDatasetFallback(
  raw: RawRecord,
  returnType: "GSTR1" | "GSTR3B",
  period: string
): GstrReturnDataset {
  const cgstTotal = toNum(raw.cgstTotal ?? raw.cgst ?? raw.outputCgst);
  const sgstTotal = toNum(raw.sgstTotal ?? raw.sgst ?? raw.outputSgst);
  const igstTotal = toNum(raw.igstTotal ?? raw.igst ?? raw.outputIgst);
  const outputTaxTotal =
    raw.outputTaxTotal !== undefined
      ? toNum(raw.outputTaxTotal)
      : Number((cgstTotal + sgstTotal + igstTotal).toFixed(2));

  return {
    id: raw.id,
    version: raw.version,
    returnType,
    period: String(raw.period ?? period),
    preparationStatus: (raw.preparationStatus ?? "DRAFT") as GstrReturnDataset["preparationStatus"],
    filingStatus: (raw.filingStatus ?? "PORTAL_FILING_NOT_CONNECTED") as GstrReturnDataset["filingStatus"],
    filingPortalConnected: Boolean(raw.filingPortalConnected),
    reconciledWithRegisters: Boolean(raw.reconciledWithRegisters ?? true),
    taxableTotal: toNum(raw.taxableTotal ?? raw.totalTaxableValue ?? raw.taxableValue),
    cgstTotal,
    sgstTotal,
    igstTotal,
    outputTaxTotal,
    itcClaimedTotal: raw.itcClaimedTotal !== undefined ? toNum(raw.itcClaimedTotal) : undefined,
    netPayableTotal: raw.netPayableTotal !== undefined ? toNum(raw.netPayableTotal) : undefined,
    transactionCount: toNum(raw.transactionCount ?? raw.invoiceCount ?? raw.count),
    validationErrors: Array.isArray(raw.validationErrors) ? raw.validationErrors : [],
    byRate: Array.isArray(raw.byRate) ? raw.byRate : [],
    rows: Array.isArray(raw.rows) ? raw.rows : [],
    preparedAt: raw.preparedAt,
    exportedAt: raw.exportedAt ?? null,
    filingReference: raw.filingReference ?? null,
    filedAt: raw.filedAt ?? null,
  };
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
    // Fallback to Swagger endpoints (/api/tax/rules + /finance/settings) if /api/tax/config is unmounted (404)
    if (is404(err)) {
      try {
        const [rulesRes, financeSettings] = await Promise.all([
          api.get("/api/tax/rules"),
          loadFinanceSettings().catch(() => null),
        ]);
        const rawRulesEnvelope = unwrapEnvelope<RawRecord | RawRecord[]>(rulesRes.data);
        const rawList = Array.isArray(rawRulesEnvelope)
          ? rawRulesEnvelope
          : unwrapList<RawRecord>(rulesRes.data, ["rules", "items", "data"]);
        const gstin = financeSettings?.gstin || "";
        return {
          gstSetup: {
            gstin,
            legalName: financeSettings?.legalName || "",
            missingGstinFlag: !gstin.trim(),
          },
          rules: rawList.map(adaptTaxRule),
          states: !Array.isArray(rawRulesEnvelope) && Array.isArray(rawRulesEnvelope?.states)
            ? rawRulesEnvelope.states
            : [],
        };
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to load GST & TDS tax configuration.");
      }
    }
    throwNormalized(err, "Failed to load GST & TDS tax configuration.");
  }
}

export async function saveTaxConfig(payload: {
  gstin?: string;
  legalName?: string;
  filingFrequency?: string;
}): Promise<TaxConfigResponse> {
  try {
    const res = await api.post("/api/tax/config", payload);
    return unwrapEnvelope<TaxConfigResponse>(res.data);
  } catch (err) {
    if (is404(err)) {
      try {
        const current = await loadFinanceSettings().catch(() => null);
        if (current) {
          await saveFinanceSettings({
            ...current,
            gstin: payload.gstin ?? current.gstin,
            legalName: payload.legalName ?? current.legalName,
          });
        } else {
          await api.patch("/finance/settings", payload);
        }
        return await fetchTaxConfig();
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to save tax configuration.");
      }
    }
    throwNormalized(err, "Failed to save tax configuration.");
  }
}

export async function updateTaxConfig(payload: {
  gstin?: string;
  legalName?: string;
  filingFrequency?: string;
}): Promise<TaxConfigResponse> {
  try {
    const res = await api.put("/api/tax/config", payload);
    return unwrapEnvelope<TaxConfigResponse>(res.data);
  } catch (err) {
    throwNormalized(err, "Failed to update tax configuration.");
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
    const rawList = Array.isArray(res.data?.rules)
      ? (res.data.rules as TaxRule[])
      : unwrapList<TaxRule>(res.data, ["rules", "items", "data"]);
    const inForce = rawList.filter(
      (r) =>
        r.isActive &&
        r.approvedAt &&
        r.effectiveFrom.slice(0, 10) <= today &&
        (!r.effectiveTo || r.effectiveTo.slice(0, 10) >= today)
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
    const raw = unwrapEnvelope<Partial<TaxRegistersResponse> | TaxRegisterEntry[]>(res.data);
    if (Array.isArray(raw)) {
      const salesRegister = raw.filter((r) => String(r.registerType).toUpperCase() === "SALES");
      const purchaseRegister = raw.filter((r) => String(r.registerType).toUpperCase() !== "SALES");
      const itcExceptions = purchaseRegister.filter((r) => r.itcStatus && r.itcStatus !== "ELIGIBLE");
      const outputTaxTotal = salesRegister.reduce((s, r) => s + toNum(r.totalTax), 0);
      const inputTaxTotal = purchaseRegister.reduce((s, r) => s + toNum(r.totalTax), 0);
      const eligibleItcTotal = purchaseRegister
        .filter((r) => r.itcStatus === "ELIGIBLE")
        .reduce((s, r) => s + toNum(r.totalTax), 0);
      return {
        period,
        summary: {
          period,
          outputTaxTotal,
          inputTaxTotal,
          eligibleItcTotal,
          ineligibleItcTotal: Math.max(0, inputTaxTotal - eligibleItcTotal),
          creditNoteTaxDelta: 0,
          debitNoteTaxDelta: 0,
          netGstPayable: outputTaxTotal - eligibleItcTotal,
          tdsDeductedTotal: 0,
          exceptionCount: itcExceptions.length,
        },
        salesRegister,
        purchaseRegister,
        itcExceptions,
        creditDebitNotes: [],
      };
    }
    const obj = raw || {};
    return {
      period: obj.period || period,
      summary: obj.summary || {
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
      salesRegister: Array.isArray(obj.salesRegister) ? obj.salesRegister : [],
      purchaseRegister: Array.isArray(obj.purchaseRegister) ? obj.purchaseRegister : [],
      itcExceptions: Array.isArray(obj.itcExceptions) ? obj.itcExceptions : [],
      creditDebitNotes: Array.isArray(obj.creditDebitNotes) ? obj.creditDebitNotes : [],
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
    if (is404(err)) {
      try {
        const res = await api.post("/api/tax/calculate", {
          taxType: "GST",
          registerType: payload.registerScope,
          entryType: payload.noteType,
          sourceInvoiceId: payload.sourceInvoiceId,
          date: payload.noteDate,
          reason: payload.reason,
          amount: payload.taxableAdjustment,
          taxableAmount: payload.taxableAdjustment,
          postRegisterEntry: true,
        });
        return unwrapEnvelope<TaxCreditDebitNote>(res.data);
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to issue credit/debit note.");
      }
    }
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
    if (is404(err)) {
      try {
        const res = await api.get("/api/tax/registers", { params: { period, registerType: "ITC" } });
        const records = unwrapList<TaxRegisterEntry>(res.data, ["records", "entries", "purchaseRegister", "items"]);
        const taxAmount = records.reduce((s, r) => s + toNum(r.totalTax), 0);
        const claimable = records
          .filter((r) => r.itcStatus === "ELIGIBLE")
          .reduce((s, r) => s + toNum(r.itcAmount ?? r.totalTax), 0);
        return { records, totals: { taxAmount, claimable } };
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to load input tax credit records.");
      }
    }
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
    if (is404(err)) {
      try {
        const res = await api.get("/api/tax/gstr-summary", { params: { period } });
        const raw = unwrapEnvelope<RawRecord>(res.data) || {};
        return {
          returns: [
            adaptGstrDatasetFallback(raw.gstr1 ?? raw.GSTR1 ?? {}, "GSTR1", period),
            adaptGstrDatasetFallback(raw.gstr3b ?? raw.GSTR3B ?? {}, "GSTR3B", period),
          ],
          history: [],
        };
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to load GSTR-1 / GSTR-3B preparation status.");
      }
    }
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
    if (is404(err)) {
      try {
        const { returns } = await fetchGstrReturns(payload.period);
        return (
          returns.find((r) => r.returnType === payload.returnType) ??
          adaptGstrDatasetFallback({}, payload.returnType, payload.period)
        );
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to prepare/validate GSTR return dataset.");
      }
    }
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
    if (is404(err)) {
      try {
        const res = await api.get("/api/tax/registers", {
          params: { period, registerType: "TDS", ...(sectionCode && { section: sectionCode }) },
        });
        const deductions = unwrapList<TdsDeductionRecord>(res.data, ["deductions", "entries", "records", "items"]);
        return {
          period,
          totalGrossPaid: deductions.reduce((s, d) => s + toNum(d.grossAmount), 0),
          totalTdsDeducted: deductions.reduce((s, d) => s + toNum(d.tdsAmount), 0),
          bySection: [],
          deductions,
        };
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to load TDS deduction report.");
      }
    }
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
    if (is404(err)) {
      try {
        const res = await api.post("/api/tax/calculate", {
          taxType: "TDS",
          registerType: "TDS",
          sectionCode: payload.sectionCode,
          ruleCode: payload.sectionCode,
          partyName: payload.deducteeName,
          partyPan: payload.deducteePan,
          deducteeCategory: payload.deducteeCategory,
          sourceInvoiceNumber: payload.sourceBillNumber,
          date: payload.paymentDate,
          amount: payload.grossAmount,
          grossAmount: payload.grossAmount,
          postRegisterEntry: true,
        });
        return unwrapEnvelope<TdsDeductionRecord>(res.data);
      } catch (fallbackErr) {
        throwNormalized(fallbackErr, "Failed to record TDS deduction.");
      }
    }
    throwNormalized(err, "Failed to record TDS deduction.");
  }
}
