// lib/api/finance/bankingApi.ts
// Bank Reconciliation API client (/finance/banking/*).

import api from "@/lib/api/api";
import { extractGLErrorMessage } from "@/lib/api/finance/glApi";
import type { PaginatedResponse } from "@/lib/api/types/gl";
import type {
  BankAccount,
  BankClassificationType,
  BankMatchTargetType,
  BankReconciliationSession,
  BankReconciliationSessionStatus,
  BankStatementImportRecord,
  BankTransaction,
  BankTransactionMatchStatus,
  CreateBankAccountInput,
  ReconciliationCandidate,
  ReconciliationDifferencesResponse,
  StatementColumnMapping,
  StatementImportResult,
  StatementPreviewResponse,
  UpdateBankAccountInput,
} from "@/lib/api/types/banking";

function unwrap<T>(res: any): T {
  return (res?.data?.data ?? res?.data) as T;
}

function normalizePaginated<T>(
  resBody: any,
  page: number,
  limit: number
): PaginatedResponse<T> {
  const raw = resBody?.data ?? resBody;
  const pagination = resBody?.pagination ?? raw?.pagination;
  const items: T[] = Array.isArray(raw) ? raw : raw?.items ?? [];
  const total = Number(pagination?.total ?? resBody?.total ?? items.length) || 0;
  const resolvedLimit = Number(pagination?.limit ?? limit) || limit;
  const resolvedPage = Number(pagination?.page ?? page) || page;
  const totalPages =
    Number(pagination?.totalPages) || Math.max(1, Math.ceil(total / resolvedLimit));
  return { items, total, page: resolvedPage, limit: resolvedLimit, totalPages };
}

// ── Bank Accounts ────────────────────────────────────────

export async function listBankAccounts(
  params: { isActive?: boolean; page?: number; limit?: number } = {}
): Promise<PaginatedResponse<BankAccount>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 50;
  const query: Record<string, string | number | boolean> = { page, limit };
  if (params.isActive !== undefined) query.isActive = params.isActive;

  try {
    const res = await api.get("/finance/banking/accounts", { params: query });
    return normalizePaginated<BankAccount>(res.data, page, limit);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load bank accounts"));
  }
}

export async function createBankAccount(
  input: CreateBankAccountInput
): Promise<BankAccount> {
  try {
    const res = await api.post("/finance/banking/accounts", input);
    return unwrap<BankAccount>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to create bank account"));
  }
}

export async function updateBankAccount(
  id: string,
  input: UpdateBankAccountInput
): Promise<BankAccount> {
  try {
    const res = await api.patch(`/finance/banking/accounts/${encodeURIComponent(id)}`, input);
    return unwrap<BankAccount>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to update bank account"));
  }
}

// ── Statement Preview & Import ───────────────────────────

export async function previewBankStatementFile(
  file: File
): Promise<StatementPreviewResponse> {
  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await api.post("/finance/banking/statements/preview", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return unwrap<StatementPreviewResponse>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to preview bank statement"));
  }
}

export async function importBankStatementFile(params: {
  file: File;
  bankAccountId: string;
  columnMapping: StatementColumnMapping;
}): Promise<StatementImportResult> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("bankAccountId", params.bankAccountId);
  formData.append("columnMapping", JSON.stringify(params.columnMapping));

  try {
    const res = await api.post("/finance/banking/statements/import", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return unwrap<StatementImportResult>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to import bank statement"));
  }
}

export async function listStatementImports(
  params: { bankAccountId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedResponse<BankStatementImportRecord>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const query: Record<string, string | number> = { page, limit };
  if (params.bankAccountId) query.bankAccountId = params.bankAccountId;

  try {
    const res = await api.get("/finance/banking/statements/imports", { params: query });
    return normalizePaginated<BankStatementImportRecord>(res.data, page, limit);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load statement imports"));
  }
}

export async function getStatementImport(
  id: string
): Promise<BankStatementImportRecord> {
  try {
    const res = await api.get(`/finance/banking/statements/imports/${encodeURIComponent(id)}`);
    return unwrap<BankStatementImportRecord>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load import details"));
  }
}

// ── Transactions & Matching ──────────────────────────────

export async function listBankTransactions(
  params: {
    bankAccountId?: string;
    matchStatus?: BankTransactionMatchStatus | "ALL";
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedResponse<BankTransaction>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 50;
  const query: Record<string, string | number> = { page, limit };
  if (params.bankAccountId) query.bankAccountId = params.bankAccountId;
  if (params.matchStatus && params.matchStatus !== "ALL") {
    query.matchStatus = params.matchStatus;
  }
  // Backend reads dateFrom / dateTo (not startDate / endDate)
  if (params.dateFrom) query.dateFrom = params.dateFrom;
  if (params.dateTo) query.dateTo = params.dateTo;

  try {
    const res = await api.get("/finance/banking/transactions", { params: query });
    return normalizePaginated<BankTransaction>(res.data, page, limit);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load bank transactions"));
  }
}

export async function getReconcileCandidates(transactionId: string): Promise<{
  transactionId: string;
  amount: number;
  direction: string;
  candidates: ReconciliationCandidate[];
}> {
  try {
    const res = await api.get(
      `/finance/banking/transactions/${encodeURIComponent(transactionId)}/candidates`
    );
    return unwrap(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load matching candidates"));
  }
}

export async function matchBankTransaction(
  transactionId: string,
  payload: { matchedType: BankMatchTargetType; matchedId: string; comment?: string }
): Promise<void> {
  try {
    await api.post(
      `/finance/banking/transactions/${encodeURIComponent(transactionId)}/match`,
      payload
    );
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to match transaction"));
  }
}

export async function unmatchBankTransaction(transactionId: string, reason: string): Promise<void> {
  try {
    await api.post(
      `/finance/banking/transactions/${encodeURIComponent(transactionId)}/unmatch`,
      { reason }
    );
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to unmatch transaction"));
  }
}

export async function classifyBankTransaction(
  transactionId: string,
  payload: {
    classification: BankClassificationType;
    counterAccountId?: string;
    narration?: string;
  }
): Promise<{ journalEntryId?: string; journalNumber?: string }> {
  try {
    const res = await api.post(
      `/finance/banking/transactions/${encodeURIComponent(transactionId)}/classify`,
      payload
    );
    return unwrap(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to classify transaction"));
  }
}

// ── Reconciliation Sessions ──────────────────────────────

export async function listReconciliationSessions(
  params: {
    bankAccountId?: string;
    status?: BankReconciliationSessionStatus | "ALL";
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedResponse<BankReconciliationSession>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const query: Record<string, string | number> = { page, limit };
  if (params.bankAccountId) query.bankAccountId = params.bankAccountId;
  if (params.status && params.status !== "ALL") query.status = params.status;

  try {
    const res = await api.get("/finance/banking/reconciliations", { params: query });
    return normalizePaginated<BankReconciliationSession>(res.data, page, limit);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load reconciliation sessions"));
  }
}

export async function createReconciliationSession(payload: {
  bankAccountId: string;
  periodStart: string;
  periodEnd: string;
  statementOpeningBalance: number;
  statementClosingBalance: number;
}): Promise<BankReconciliationSession> {
  try {
    const res = await api.post("/finance/banking/reconciliations", payload);
    return unwrap<BankReconciliationSession>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to create reconciliation session"));
  }
}

export async function getReconciliationDifferences(
  sessionId: string
): Promise<ReconciliationDifferencesResponse> {
  try {
    const res = await api.get(
      `/finance/banking/reconciliations/${encodeURIComponent(sessionId)}/differences`
    );
    return unwrap<ReconciliationDifferencesResponse>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load reconciliation differences"));
  }
}

export async function finalizeReconciliationSession(sessionId: string): Promise<void> {
  try {
    await api.post(
      `/finance/banking/reconciliations/${encodeURIComponent(sessionId)}/finalize`
    );
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to finalize reconciliation session"));
  }
}

export async function reopenReconciliationSession(
  sessionId: string,
  reason: string
): Promise<void> {
  try {
    await api.post(
      `/finance/banking/reconciliations/${encodeURIComponent(sessionId)}/reopen`,
      { reason }
    );
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to reopen reconciliation session"));
  }
}
