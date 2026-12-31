// lib/api/types/banking.ts
// TypeScript contracts for Bank Accounts, Statement Import, Matching, and Reconciliation Sessions.

export type BankTransactionDirection = "DEBIT" | "CREDIT";
export type BankTransactionMatchStatus =
  | "UNMATCHED"
  | "MATCHED"
  | "CLASSIFIED"
  | "EXCLUDED";
export type BankReconciliationSessionStatus = "OPEN" | "FINALIZED" | "REOPENED";
export type BankMatchTargetType =
  | "PAYMENT"
  | "VENDOR_PAYMENT"
  | "JOURNAL_LINE"
  | "TRANSFER"
  | "FEE"
  | "INTEREST";
export type BankStatementImportStatus = "COMPLETED" | "PARTIAL" | "FAILED";
export type BankClassificationType =
  | "BANK_FEE"
  | "BANK_INTEREST"
  | "BANK_TRANSFER";

export interface BankAccount {
  id: string;
  organizationId?: string;
  accountCode?: string | null;
  bankName: string;
  accountName: string;
  accountNumberMasked: string;
  ifscCode?: string | null;
  currency: string;
  openingBalance: number;
  glAccountId: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateBankAccountInput {
  accountCode?: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode?: string;
  currency?: string;
  openingBalance?: number;
  glAccountId: string;
  isDefault?: boolean;
}

export interface UpdateBankAccountInput {
  bankName?: string;
  accountName?: string;
  ifscCode?: string | null;
  glAccountId?: string;
  isDefault?: boolean;
  isActive?: boolean;
}

export interface StatementColumnMapping {
  date: string;
  description: string;
  reference?: string;
  debit?: string;
  credit?: string;
  amount?: string;
  direction?: string;
  balance?: string;
}

export interface StatementPreviewResponse {
  headers: string[];
  rowCount: number;
  suggestedMapping: Partial<StatementColumnMapping>;
  sampleRows: Array<Record<string, unknown>>;
}

export interface StatementImportResult {
  importId: string;
  status: BankStatementImportStatus;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  errorRows: number;
  errors: Array<{ row: number; reason: string }>;
}

export interface BankStatementImportRecord {
  id: string;
  bankAccountId: string;
  fileName: string;
  status: BankStatementImportStatus;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  errorRows: number;
  errors?: Array<{ row: number; reason: string }>;
  transactionCount?: number;
  bankAccount?: {
    id: string;
    accountCode?: string | null;
    bankName: string;
    accountName: string;
    currency: string;
  };
  createdAt: string;
}

export interface BankReconciliationMatch {
  id: string;
  bankTransactionId: string;
  matchedType: BankMatchTargetType;
  matchedId?: string | null;
  glJournalId?: string | null;
  comment?: string | null;
  createdAt?: string;
}

export interface BankTransaction {
  id: string;
  bankAccountId: string;
  importId?: string;
  transactionDate: string;
  description: string;
  reference?: string | null;
  direction: BankTransactionDirection;
  amount: number;
  runningBalance?: number | null;
  matchStatus: BankTransactionMatchStatus;
  /** Another line has the same date, amount and direction */
  possibleDuplicate?: boolean;
  match?: BankReconciliationMatch | null;
}

export interface ReconciliationCandidate {
  matchedType: BankMatchTargetType;
  matchedId: string;
  amount: number;
  date: string;
  reference?: string | null;
  description?: string | null;
  score: number;
  confidence?: "HIGH" | "MEDIUM" | "LOW";
  reasons?: string[];
}

export interface BankReconciliationSession {
  id: string;
  bankAccountId: string;
  periodStart: string;
  periodEnd: string;
  statementOpeningBalance: number;
  statementClosingBalance: number;
  bookBalance: number;
  difference: number;
  status: BankReconciliationSessionStatus;
  openingBalanceApplied?: boolean;
  finalizedAt?: string | null;
  reopenedAt?: string | null;
  reopenReason?: string | null;
  createdAt?: string;
}

export interface ReconciliationDifferencesResponse {
  sessionId: string;
  bankAccountId: string;
  periodStart: string;
  periodEnd: string;
  status: BankReconciliationSessionStatus;
  statementClosingBalance: number;
  bookBalance: number;
  difference: number;
  matchedCount?: number;
  classifiedCount?: number;
  /** Ledger entries on this bank account that no bank line explains */
  unmatchedLedgerEntries?: Array<{
    journalLineId: string;
    journalNumber?: string | null;
    entryDate: string;
    reference?: string | null;
    description?: string | null;
    amount: number;
  }>;
  unmatchedCount: number;
  unmatchedNetAmount: number;
  unmatchedTransactions: BankTransaction[];
}
