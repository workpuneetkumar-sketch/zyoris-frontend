// lib/api/finance/glApi.ts
// General Ledger API client wired to Om's /finance/gl/* backend endpoints.
// Never sends client-supplied organizationId; relies on authenticated tenant context.

import api from "@/lib/api/api";
import type {
  GLAccount,
  GLAccountListParams,
  CreateGLAccountInput,
  UpdateGLAccountInput,
  PaginatedResponse,
  JournalEntry,
  JournalListParams,
  CreateJournalInput,
  UpdateJournalInput,
  AccountLedgerParams,
  AccountLedgerResponse,
  FiscalYear,
  CreateFiscalYearInput,
  UpdateFiscalYearInput,
  AccountingPeriod,
  GLSettings,
} from "@/lib/api/types/gl";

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
  if (Array.isArray(raw)) {
    const total = Number(resBody?.total ?? pagination?.total ?? raw.length) || 0;
    const resolvedLimit = Number(pagination?.limit ?? limit) || limit;
    const resolvedPage = Number(pagination?.page ?? page) || page;
    const totalPages =
      Number(pagination?.totalPages) || Math.max(1, Math.ceil(total / resolvedLimit));
    return { items: raw, total, page: resolvedPage, limit: resolvedLimit, totalPages };
  }
  const items: T[] = raw?.items ?? raw?.data ?? raw?.records ?? [];
  const total = Number(raw?.total ?? pagination?.total ?? items.length) || 0;
  const resolvedLimit = Number(raw?.limit ?? pagination?.limit ?? limit) || limit;
  const resolvedPage = Number(raw?.page ?? pagination?.page ?? page) || page;
  const totalPages =
    Number(raw?.totalPages ?? pagination?.totalPages) ||
    Math.max(1, Math.ceil(total / resolvedLimit));
  return { items, total, page: resolvedPage, limit: resolvedLimit, totalPages };
}

export function extractGLErrorMessage(err: unknown, fallback: string): string {
  const e = err as {
    response?: {
      status?: number;
      data?: {
        message?: string | string[];
        error?: string;
        requiredPermission?: string;
        requiredPermissions?: string[];
        details?: Array<{ field?: string; message?: string }>;
        errors?:
          | Array<{ field?: string; message?: string }>
          | Record<string, string[] | string>;
      };
    };
    message?: string;
  };

  if (e?.response?.status === 404) {
    return "GL backend endpoint is not mounted yet (/finance/gl/*). Please confirm the endpoint path with Om.";
  }

  const data = e?.response?.data;
  if (e?.response?.status === 403 && data?.requiredPermission) {
    return `${data.message || "Permission denied"} (Requires: ${data.requiredPermission})`;
  }
  if (e?.response?.status === 403 && Array.isArray(data?.requiredPermissions) && data.requiredPermissions.length > 0) {
    return `${data.message || "Permission denied"} (Requires one of: ${data.requiredPermissions.join(", ")})`;
  }

  if (Array.isArray(data?.details) && data.details.length > 0) {
    const formatted = data.details
      .map((item) => (item.field ? `${item.field}: ${item.message}` : item.message))
      .filter(Boolean)
      .join("; ");
    if (formatted) return formatted;
  }

  if (data?.errors) {
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      return data.errors
        .map((item) => (item.field ? `${item.field}: ${item.message}` : item.message))
        .filter(Boolean)
        .join("; ");
    }
    if (typeof data.errors === "object") {
      const formatted = Object.entries(data.errors)
        .map(([field, msgs]) => {
          const text = Array.isArray(msgs) ? msgs.join(", ") : String(msgs);
          return text ? `${field}: ${text}` : "";
        })
        .filter(Boolean)
        .join("; ");
      if (formatted) return formatted;
    }
  }
  if (Array.isArray(data?.message)) {
    return data.message.join("; ");
  }
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message;
  }
  if (typeof data?.error === "string" && data.error.trim()) {
    return data.error;
  }
  return e?.message || fallback;
}

// ── Chart of Accounts ────────────────────────────────────

export async function listGLAccounts(
  params: GLAccountListParams = {}
): Promise<PaginatedResponse<GLAccount>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const query: Record<string, string | number> = { page, limit };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.type && params.type !== "ALL") query.type = params.type;
  if (params.status && params.status !== "ALL") query.status = params.status;

  try {
    const res = await api.get("/finance/gl/accounts", { params: query });
    return normalizePaginated<GLAccount>(res.data, page, limit);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load Chart of Accounts"));
  }
}

export async function seedDefaultGLAccounts(): Promise<{ created?: number; message?: string }> {
  try {
    const res = await api.post("/finance/gl/accounts/seed-default");
    return unwrap<{ created?: number; message?: string }>(res) ?? {};
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to seed default Chart of Accounts"));
  }
}

export async function getGLAccount(id: string): Promise<GLAccount> {
  try {
    const res = await api.get(`/finance/gl/accounts/${id}`);
    return unwrap<GLAccount>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load account details"));
  }
}

export async function createGLAccount(
  input: CreateGLAccountInput
): Promise<GLAccount> {
  try {
    const res = await api.post("/finance/gl/accounts", input);
    return unwrap<GLAccount>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to create account"));
  }
}

export async function updateGLAccount(
  id: string,
  input: UpdateGLAccountInput
): Promise<GLAccount> {
  try {
    const res = await api.patch(`/finance/gl/accounts/${id}`, input);
    return unwrap<GLAccount>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to update account"));
  }
}

export async function deleteGLAccount(id: string): Promise<void> {
  try {
    await api.delete(`/finance/gl/accounts/${id}`);
  } catch (err) {
    throw new Error(
      extractGLErrorMessage(err, "Failed to delete account. It may be used in transactions.")
    );
  }
}

// ── Journal Entries ──────────────────────────────────────

export async function listJournalEntries(
  params: JournalListParams = {}
): Promise<PaginatedResponse<JournalEntry>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const query: Record<string, string | number> = { page, limit };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.status && params.status !== "ALL") query.status = params.status;
  if (params.startDate) query.startDate = params.startDate;
  if (params.endDate) query.endDate = params.endDate;

  try {
    const res = await api.get("/finance/gl/journals", { params: query });
    return normalizePaginated<JournalEntry>(res.data, page, limit);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load journal entries"));
  }
}

export async function getJournalEntry(id: string): Promise<JournalEntry> {
  try {
    const res = await api.get(`/finance/gl/journals/${id}`);
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load journal entry"));
  }
}

export async function createJournalEntry(
  input: CreateJournalInput
): Promise<JournalEntry> {
  try {
    const res = await api.post("/finance/gl/journals", input);
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to create journal draft"));
  }
}

export async function updateJournalEntry(
  id: string,
  input: UpdateJournalInput
): Promise<JournalEntry> {
  try {
    const res = await api.patch(`/finance/gl/journals/${id}`, input);
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to update journal draft"));
  }
}

export async function submitJournalEntry(id: string): Promise<JournalEntry> {
  try {
    const res = await api.post(`/finance/gl/journals/${id}/submit`);
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to submit journal entry"));
  }
}

export async function approveJournalEntry(id: string): Promise<JournalEntry> {
  try {
    const res = await api.post(`/finance/gl/journals/${id}/approve`);
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to approve journal entry"));
  }
}

export async function postJournalEntry(
  id: string,
  idempotencyKey?: string
): Promise<JournalEntry> {
  try {
    const res = await api.post(
      `/finance/gl/journals/${id}/post`,
      {},
      idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined
    );
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to post journal entry"));
  }
}

export async function rejectJournalEntry(
  id: string,
  reason: string
): Promise<JournalEntry> {
  try {
    const res = await api.post(`/finance/gl/journals/${id}/reject`, { reason });
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to reject journal entry"));
  }
}

export async function reverseJournalEntry(
  id: string,
  reason: string,
  reversalDate?: string
): Promise<JournalEntry> {
  try {
    const res = await api.post(`/finance/gl/journals/${id}/reverse`, {
      reason,
      ...(reversalDate ? { reversalDate } : {}),
    });
    return unwrap<JournalEntry>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to reverse journal entry"));
  }
}

// ── Account Ledger ───────────────────────────────────────

export async function fetchAccountLedger(
  params: AccountLedgerParams
): Promise<AccountLedgerResponse> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 25;
  const query: Record<string, string | number> = {
    accountId: params.accountId,
    page,
    limit,
  };
  if (params.startDate) query.startDate = params.startDate;
  if (params.endDate) query.endDate = params.endDate;

  try {
    const res = await api.get("/finance/gl/ledger", { params: query });
    return unwrap<AccountLedgerResponse>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load account ledger"));
  }
}

// ── Fiscal Years & Accounting Periods ────────────────────

export async function listFiscalYears(): Promise<FiscalYear[]> {
  try {
    const res = await api.get("/finance/gl/fiscal-years");
    const data = unwrap<FiscalYear[] | { items?: FiscalYear[] }>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load fiscal years"));
  }
}

export async function createFiscalYear(
  input: CreateFiscalYearInput
): Promise<FiscalYear> {
  try {
    const res = await api.post("/finance/gl/fiscal-years", input);
    return unwrap<FiscalYear>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to create fiscal year"));
  }
}

export async function updateFiscalYear(
  id: string,
  input: UpdateFiscalYearInput
): Promise<FiscalYear> {
  try {
    const res = await api.patch(`/finance/gl/fiscal-years/${id}`, input);
    return unwrap<FiscalYear>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to update fiscal year"));
  }
}

export async function listAccountingPeriods(
  fiscalYearId?: string
): Promise<AccountingPeriod[]> {
  try {
    const res = await api.get("/finance/gl/periods", {
      params: fiscalYearId ? { fiscalYearId } : undefined,
    });
    const data = unwrap<AccountingPeriod[] | { items?: AccountingPeriod[] }>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load accounting periods"));
  }
}

export async function generateAccountingPeriods(
  fiscalYearId: string
): Promise<AccountingPeriod[]> {
  try {
    const res = await api.post("/finance/gl/periods/generate", { fiscalYearId });
    const data = unwrap<AccountingPeriod[] | { items?: AccountingPeriod[] }>(res);
    return Array.isArray(data) ? data : data?.items ?? [];
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to generate accounting periods"));
  }
}

export async function closeAccountingPeriod(
  id: string,
  reason?: string
): Promise<AccountingPeriod> {
  try {
    const res = await api.post(`/finance/gl/periods/${id}/close`, reason ? { reason } : {});
    return unwrap<AccountingPeriod>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to close accounting period"));
  }
}

export async function reopenAccountingPeriod(id: string): Promise<AccountingPeriod> {
  try {
    const res = await api.post(`/finance/gl/periods/${id}/reopen`);
    return unwrap<AccountingPeriod>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to reopen accounting period"));
  }
}

export async function lockAccountingPeriod(
  id: string,
  reason?: string
): Promise<AccountingPeriod> {
  try {
    const res = await api.post(`/finance/gl/periods/${id}/lock`, reason ? { reason } : {});
    return unwrap<AccountingPeriod>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to lock accounting period"));
  }
}

// ── GL Settings ──────────────────────────────────────────

export async function fetchGLSettings(): Promise<GLSettings> {
  try {
    const res = await api.get("/finance/gl/settings");
    return unwrap<GLSettings>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load GL settings"));
  }
}

export async function saveGLSettings(input: GLSettings): Promise<GLSettings> {
  try {
    const res = await api.put("/finance/gl/settings", input);
    return unwrap<GLSettings>(res);
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to save GL settings"));
  }
}
