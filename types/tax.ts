export interface GstCompanySetup {
  gstin?: string;
  legalName?: string;
  stateCode?: string;
  stateName?: string | null;
  registrationType?: "REGULAR" | "UNREGISTERED" | string;
  filingFrequency?: "MONTHLY" | "QUARTERLY" | string;
  missingGstinFlag?: boolean;
  warnings?: string[];
}

export type SupplyCategory = "TAXABLE" | "EXEMPT" | "NIL_RATED" | "ZERO_RATED" | "NON_GST";

/** One version of a tax or payroll rule. It is used only once `approvedAt` is set. */
export interface TaxRule {
  id: string;
  code: string;
  taxType: string;
  rate: string | number;
  section?: string | null;
  hsnSac?: string | null;
  description?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  ruleVersion: number;
  isActive: boolean;
  approvedAt?: string | null;
  approvalReference?: string | null;
  params?: Record<string, any> | null;
}

export interface GstState {
  code: string;
  name: string;
}

/** Approved GST rules and states, for the pickers on invoices and bills. */
export interface GstOptions {
  rules: TaxRule[];
  supplierState: string | null;
  states: GstState[];
}

/** GST saved with an invoice, bill or note when it was calculated. */
export interface TaxBreakdown {
  supplierState: string | null;
  placeOfSupply: string | null;
  supplyType: "INTRA_STATE" | "INTER_STATE" | null;
  pricesIncludeTax: boolean;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  lines: Array<{ category: SupplyCategory | null; taxRate: number | null; taxCode: string | null; taxable: number; tax: number }>;
  flags: string[];
}

export interface TaxConfigResponse {
  gstSetup: GstCompanySetup;
  rules: TaxRule[];
  states: GstState[];
}

export interface TaxRegisterEntry {
  id: string;
  registerType: "SALES" | "PURCHASE";
  sourceType: "INVOICE" | "VENDOR_BILL" | "CREDIT_NOTE" | "DEBIT_NOTE" | "MANUAL";
  period: string;
  sourceInvoiceId: string;
  sourceInvoiceNumber: string;
  sourceDate: string;
  partyName: string;
  partyGstin?: string;
  missingPartyGstin?: boolean;
  validationIssues?: string[];
  taxRuleCode: string;
  taxRuleVersion: string;
  placeOfSupply?: string | null;
  supplyType?: "INTRA_STATE" | "INTER_STATE" | null;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  totalTax: number;
  grossTotal: number;
  status: "ACTIVE" | "REVERSED" | "REVERSAL";
  itcStatus?: ItcStatus | "N/A";
  itcAmount: number;
  itcExceptionReason?: string;
  reconciliationStatus?: ReconciliationStatus | null;
}

export type ItcStatus = "ELIGIBLE" | "PENDING" | "DISPUTED" | "INELIGIBLE";
export type ReconciliationStatus = "NOT_RECONCILED" | "MATCHED" | "MISMATCHED" | "SUPPLIER_RECORD_MISSING" | "RESOLVED";

export interface ItcListResponse {
  records: TaxRegisterEntry[];
  totals: { taxAmount: number; claimable: number };
}

export interface AuditEntry {
  id: string;
  action: string;
  userId?: string | null;
  createdAt: string;
  metadata?: Record<string, any> | null;
}

export interface TaxCreditDebitNote {
  id: string;
  noteNumber: string;
  noteType: "CREDIT_NOTE" | "DEBIT_NOTE";
  registerScope: "SALES" | "PURCHASE";
  sourceInvoiceId: string;
  sourceInvoiceNumber: string;
  partyName: string;
  noteDate: string;
  reason: string;
  taxRuleCode?: string;
  taxRuleVersion?: string;
  taxableAdjustment: number;
  taxAdjustment: number;
  totalAdjustment: number;
  status: "ISSUED" | "APPLIED" | "CANCELLED";
}

export interface TaxPeriodSummary {
  period: string;
  outputTaxTotal: number;
  inputTaxTotal: number;
  eligibleItcTotal: number;
  ineligibleItcTotal: number;
  creditNoteTaxDelta: number;
  debitNoteTaxDelta: number;
  netGstPayable: number;
  tdsDeductedTotal: number;
  exceptionCount: number;
}

export interface TaxRegistersResponse {
  period: string;
  summary: TaxPeriodSummary;
  salesRegister: TaxRegisterEntry[];
  purchaseRegister: TaxRegisterEntry[];
  itcExceptions: TaxRegisterEntry[];
  creditDebitNotes: TaxCreditDebitNote[];
}

export interface GstrReturnDataset {
  id?: string;
  version?: number;
  returnType: "GSTR1" | "GSTR3B";
  period: string;
  preparationStatus: "DRAFT" | "READY_FOR_REVIEW" | "EXPORTED";
  filingStatus:
    | "PORTAL_FILING_NOT_CONNECTED"
    | "READY_FOR_MANUAL_PORTAL_UPLOAD"
    | "FILED_VERIFIED";
  filingPortalConnected: boolean;
  reconciledWithRegisters: boolean;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  outputTaxTotal: number;
  itcClaimedTotal?: number;
  netPayableTotal?: number;
  transactionCount: number;
  validationErrors: Array<{
    code: string;
    message: string;
    sourceInvoiceNumber?: string;
    severity: "ERROR" | "WARNING";
  }>;
  byRate: Array<{ category: string; taxRate: number | null; taxable: number; cgst: number; sgst: number; igst: number; tax: number }>;
  rows: TaxRegisterEntry[];
  preparedAt?: string;
  exportedAt?: string | null;
  filingReference?: string | null;
  filedAt?: string | null;
}

export interface GstReturnVersion {
  id: string;
  returnType: "GSTR1" | "GSTR3B";
  version: number;
  status: string;
  preparedAt: string;
  exportedAt?: string | null;
  filingReference?: string | null;
}

export interface TdsDeductionRecord {
  id: string;
  period: string;
  sectionCode: string;
  ruleVersion?: string;
  deducteeId?: string;
  deducteeName: string;
  deducteePan?: string;
  deducteeCategory?: string;
  missingPanFlag?: boolean;
  sourceBillNumber?: string;
  paymentDate: string;
  grossAmount: number;
  deductionBase: number;
  singleThreshold: number | null;
  annualThreshold: number | null;
  tdsRatePercent: number;
  tdsAmount: number;
  netPayableAmount: number;
  status: "DEDUCTED" | "NOT_DEDUCTED" | "REVERSED" | "REVERSAL";
  reason: string;
}

export interface TdsSummaryResponse {
  period: string;
  totalGrossPaid: number;
  totalTdsDeducted: number;
  bySection: Array<{
    sectionCode: string;
    description?: string;
    deductionCount: number;
    grossAmount: number;
    tdsAmount: number;
  }>;
  deductions: TdsDeductionRecord[];
  reconciliation?: { billTds: number; registerTds: number; reconciled: boolean };
}
