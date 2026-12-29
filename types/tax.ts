export interface GstCompanySetup {
  gstin?: string;
  legalName?: string;
  stateCode?: string;
  registrationType?: "REGULAR" | "COMPOSITION" | "UNREGISTERED" | string;
  filingFrequency?: "MONTHLY" | "QUARTERLY" | string;
  missingGstinFlag?: boolean;
  warnings?: string[];
}

export interface TaxClassificationRule {
  id: string;
  ruleCode: string;
  ruleVersion: string;
  hsnOrSac: string;
  description: string;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  cessRate?: number;
  itcEligible: boolean;
  status: "ACTIVE" | "INACTIVE";
  effectiveFrom?: string;
}

export interface TdsStatutoryRule {
  id: string;
  sectionCode: string;
  description: string;
  ratePercent: number;
  singleThreshold: number | null;
  annualThreshold: number | null;
  ruleVersion?: string;
  effectiveFrom?: string;
  status: "ACTIVE" | "INACTIVE";
}

export interface TaxConfigResponse {
  gstSetup: GstCompanySetup;
  classifications: TaxClassificationRule[];
  tdsRules: TdsStatutoryRule[];
}

export interface TaxRegisterEntry {
  id: string;
  registerType: "SALES" | "PURCHASE";
  sourceInvoiceId: string;
  sourceInvoiceNumber: string;
  sourceDate: string;
  partyName: string;
  partyGstin?: string;
  missingPartyGstin?: boolean;
  invalidTaxClassification?: boolean;
  validationIssues?: string[];
  taxRuleCode: string;
  taxRuleVersion: string;
  hsnOrSac?: string;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  totalTax: number;
  grossTotal: number;
  itcStatus?: "ELIGIBLE" | "INELIGIBLE" | "BLOCKED" | "REVERSAL_REQUIRED" | "N/A";
  itcExceptionReason?: string;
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
  returnType: "GSTR1" | "GSTR3B";
  period: string;
  preparationStatus: "NOT_STARTED" | "PREPARED" | "VALIDATED" | "EXPORTED";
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
  itcClaimedTotal?: number;
  netPayableTotal?: number;
  transactionCount: number;
  validationErrors: Array<{
    code: string;
    message: string;
    sourceInvoiceNumber?: string;
    severity: "ERROR" | "WARNING";
  }>;
  preparedAt?: string;
  exportUrl?: string;
}

export interface TdsDeductionRecord {
  id: string;
  period: string;
  sectionCode: string;
  ruleVersion?: string;
  deducteeId?: string;
  deducteeName: string;
  deducteePan?: string;
  missingPanFlag?: boolean;
  sourceBillNumber?: string;
  paymentDate: string;
  grossAmount: number;
  thresholdApplied: number;
  tdsRatePercent: number;
  tdsAmount: number;
  netPayableAmount: number;
  status: "DEDUCTED" | "DEPOSITED" | "PENDING_CHALLAN";
  challanNumber?: string;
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
}
