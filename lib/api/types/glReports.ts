// lib/api/types/glReports.ts
// TypeScript contracts for GL-backed Trial Balance, GL P&L, Balance Sheet, and Financial Exports.

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  accountSubType?: string | null;
  normalBalance: string;
  isActive: boolean;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
  netBalance: number;
  ledgerUrl: string;
}

export interface TrialBalanceResponse {
  filters: {
    startDate?: string | null;
    endDate?: string | null;
    asOfDate?: string | null;
    periodId?: string | null;
    fiscalYearId?: string | null;
    includeZeroBalances: boolean;
  };
  rows: TrialBalanceRow[];
  openingTotals: { debit: number; credit: number };
  periodTotals: { debit: number; credit: number };
  totalDebit: number;
  totalCredit: number;
  difference: number;
  isBalanced: boolean;
}

export interface GlPnLAccountRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountSubType?: string | null;
  debit: number;
  credit: number;
  amount: number;
  ledgerUrl: string;
}

export interface GlPnLComparison {
  startDate: string;
  endDate: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  revenueVariance: number;
  revenueVariancePct: number | null;
  expenseVariance: number;
  expenseVariancePct: number | null;
  netProfitVariance: number;
  netProfitVariancePct: number | null;
}

export interface GlPnLResponse {
  source: string;
  filters: {
    startDate?: string | null;
    endDate?: string | null;
    periodId?: string | null;
    fiscalYearId?: string | null;
  };
  revenueAccounts: GlPnLAccountRow[];
  expenseAccounts: GlPnLAccountRow[];
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  isProfit: boolean;
  comparison: GlPnLComparison | null;
}

export interface BalanceSheetAccountRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountSubType?: string | null;
  normalBalance: string;
  amount: number;
  ledgerUrl: string;
}

export interface BalanceSheetResponse {
  source: string;
  filters: {
    asOfDate?: string | null;
    periodId?: string | null;
    fiscalYearId?: string | null;
  };
  assets: BalanceSheetAccountRow[];
  liabilities: BalanceSheetAccountRow[];
  equity: BalanceSheetAccountRow[];
  currentPeriodNetIncome: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  difference: number;
  isBalanced: boolean;
}

export type ExportableReportType =
  | "ACCOUNT_LEDGER"
  | "TRIAL_BALANCE"
  | "GL_PNL"
  | "BALANCE_SHEET"
  | "AP_AGING"
  | "AR_AGING"
  | "AP_RECONCILIATION"
  | "AR_RECONCILIATION";

export type ReportExportFormat = "csv" | "xlsx" | "pdf";
