// lib/api/types/gl.ts
// Canonical TypeScript contracts for General Ledger (GL) modules.
// Agreed contract target for Om's backend GL APIs (/finance/gl/*).

export type AccountType =
  | "ASSET"
  | "LIABILITY"
  | "EQUITY"
  | "REVENUE"
  | "EXPENSE";

export type AccountStatus = "ACTIVE" | "INACTIVE";

export type NormalBalance = "DEBIT" | "CREDIT";

export interface GLAccount {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  category?: string;
  normalBalance?: NormalBalance;
  parentAccountId?: string | null;
  parentAccount?: {
    id: string;
    code: string;
    name: string;
  } | null;
  description?: string;
  isSystem?: boolean;
  allowManualPosting?: boolean;
  status: AccountStatus;
  currentBalance?: number;
  transactionCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface GLAccountListParams {
  search?: string;
  type?: AccountType | "ALL";
  status?: AccountStatus | "ALL";
  page?: number;
  limit?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateGLAccountInput {
  code: string;
  name: string;
  type: AccountType;
  category?: string;
  parentAccountId?: string | null;
  description?: string;
  allowManualPosting?: boolean;
  status?: AccountStatus;
}

export interface UpdateGLAccountInput extends Partial<CreateGLAccountInput> {}

// ── Journal Entries ──────────────────────────────────────

export type JournalStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "POSTED"
  | "REJECTED"
  | "REVERSED";

export interface JournalLine {
  id?: string;
  lineNumber?: number;
  accountId: string;
  accountCode?: string;
  accountName?: string;
  description?: string;
  debit: number;
  credit: number;
}

export interface JournalHistoryItem {
  id?: string;
  action: string;
  fromStatus?: JournalStatus | null;
  toStatus?: JournalStatus;
  actorName?: string;
  actorId?: string;
  reason?: string | null;
  timestamp: string;
}

export interface JournalEntry {
  id: string;
  journalNumber: string;
  entryDate: string;
  reference?: string;
  description: string;
  status: JournalStatus;
  totalDebit: number;
  totalCredit: number;
  fiscalYearId?: string;
  accountingPeriodId?: string;
  accountingPeriodName?: string;
  rejectionReason?: string | null;
  reversalOfId?: string | null;
  reversedById?: string | null;
  lines: JournalLine[];
  history?: JournalHistoryItem[];
  createdByName?: string;
  postedByName?: string;
  postedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface JournalListParams {
  search?: string;
  status?: JournalStatus | "ALL";
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface CreateJournalInput {
  entryDate: string;
  reference?: string;
  description: string;
  lines: Array<{
    accountId: string;
    description?: string;
    debit: number;
    credit: number;
  }>;
}

export interface UpdateJournalInput extends Partial<CreateJournalInput> {}

// ── Account Ledger ───────────────────────────────────────

export interface AccountLedgerEntry {
  id: string;
  entryDate: string;
  journalId: string;
  journalNumber: string;
  reference?: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface AccountLedgerResponse {
  account: Pick<GLAccount, "id" | "code" | "name" | "type" | "normalBalance">;
  startDate?: string;
  endDate?: string;
  openingBalance: number;
  closingBalance: number;
  totalDebit: number;
  totalCredit: number;
  entries: AccountLedgerEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AccountLedgerParams {
  accountId: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

// ── Fiscal Years & Accounting Periods ────────────────────

export type FiscalYearStatus = "OPEN" | "CLOSED";
export type AccountingPeriodStatus = "OPEN" | "CLOSED" | "LOCKED";

export interface AccountingPeriod {
  id: string;
  fiscalYearId: string;
  name: string;
  periodNumber?: number;
  startDate: string;
  endDate: string;
  status: AccountingPeriodStatus;
  lockReason?: string | null;
  closedAt?: string | null;
  closedByName?: string | null;
}

export interface FiscalYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: FiscalYearStatus;
  isCurrent?: boolean;
  periods?: AccountingPeriod[];
  createdAt?: string;
}

export interface CreateFiscalYearInput {
  name: string;
  startDate: string;
  endDate: string;
  autoGeneratePeriods?: boolean;
}

export interface UpdateFiscalYearInput {
  name?: string;
  startDate?: string;
  endDate?: string;
  status?: FiscalYearStatus;
  isClosed?: boolean;
}

// ── GL Settings ──────────────────────────────────────────

export interface GLSettings {
  baseCurrency?: string;
  fiscalYearStartMonth?: number;
  defaultCashAccountId?: string | null;
  defaultBankAccountId?: string | null;
  defaultAccountsReceivableId?: string | null;
  defaultAccountsPayableId?: string | null;
  defaultSalesRevenueId?: string | null;
  defaultTaxPayableAccountId?: string | null;
  defaultTaxInputAccountId?: string | null;
  customerAdvanceAccountId?: string | null;
  gatewayClearingAccountId?: string | null;
  outputCgstAccountId?: string | null;
  outputSgstAccountId?: string | null;
  outputIgstAccountId?: string | null;
  inputCgstAccountId?: string | null;
  inputSgstAccountId?: string | null;
  inputIgstAccountId?: string | null;
  tdsPayableAccountId?: string | null;
  bankChargesAccountId?: string | null;
  interestIncomeAccountId?: string | null;
  requireJournalApproval: boolean;
  requireMakerChecker?: boolean;
  makerCheckerThreshold?: number | string | null;
  allowBackdatedPosting: boolean;
  autoPostInvoices: boolean;
  autoPostPayments?: boolean;
  autoPostExpenses: boolean;
  autoPostPayables: boolean;
  autoPostInventory?: boolean;
  mappings?: Record<string, string | null>;
  updatedAt?: string;
}
