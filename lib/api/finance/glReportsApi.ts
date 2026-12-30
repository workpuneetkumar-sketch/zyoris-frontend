// lib/api/finance/glReportsApi.ts
// GL-backed Financial Statements (Trial Balance, GL P&L, Balance Sheet) & Export client.

import api from "@/lib/api/api";
import { extractGLErrorMessage } from "@/lib/api/finance/glApi";
import type {
  BalanceSheetResponse,
  ExportableReportType,
  GlPnLResponse,
  ReportExportFormat,
  TrialBalanceResponse,
} from "@/lib/api/types/glReports";

export interface FinancialReportFilterParams {
  asOfDate?: string;
  startDate?: string;
  endDate?: string;
  periodId?: string;
  fiscalYearId?: string;
  includeZeroBalances?: boolean;
  compareStartDate?: string;
  compareEndDate?: string;
}

function buildReportQuery(params: FinancialReportFilterParams): Record<string, string> {
  const q: Record<string, string> = {};
  if (params.asOfDate) q.asOfDate = params.asOfDate;
  if (params.startDate) q.startDate = params.startDate;
  if (params.endDate) q.endDate = params.endDate;
  if (params.periodId) q.periodId = params.periodId;
  if (params.fiscalYearId) q.fiscalYearId = params.fiscalYearId;
  if (params.includeZeroBalances !== undefined) {
    q.includeZeroBalances = params.includeZeroBalances ? "true" : "false";
  }
  if (params.compareStartDate) q.compareStartDate = params.compareStartDate;
  if (params.compareEndDate) q.compareEndDate = params.compareEndDate;
  return q;
}

export async function fetchTrialBalance(
  params: FinancialReportFilterParams = {}
): Promise<TrialBalanceResponse> {
  try {
    const res = await api.get("/finance/reports/trial-balance", {
      params: buildReportQuery(params),
    });
    return (res.data?.data ?? res.data) as TrialBalanceResponse;
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load Trial Balance"));
  }
}

export async function fetchGlPnL(
  params: FinancialReportFilterParams = {}
): Promise<GlPnLResponse> {
  try {
    const res = await api.get("/finance/reports/gl/pnl", {
      params: buildReportQuery(params),
    });
    return (res.data?.data ?? res.data) as GlPnLResponse;
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load GL Profit & Loss"));
  }
}

export async function fetchBalanceSheet(
  params: FinancialReportFilterParams = {}
): Promise<BalanceSheetResponse> {
  try {
    const res = await api.get("/finance/reports/balance-sheet", {
      params: buildReportQuery(params),
    });
    return (res.data?.data ?? res.data) as BalanceSheetResponse;
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to load Balance Sheet"));
  }
}

export async function exportFinancialReport(
  params: FinancialReportFilterParams & {
    report: ExportableReportType;
    format: ReportExportFormat;
    accountId?: string;
    vendorId?: string;
    customerId?: string;
    agingBasis?: string;
  }
): Promise<{
  blob: Blob;
  filename: string;
  rowCount: number | null;
  truncated: boolean;
}> {
  const query: Record<string, string> = {
    ...buildReportQuery(params),
    report: params.report,
    format: params.format,
  };
  if (params.accountId) query.accountId = params.accountId;
  if (params.vendorId) query.vendorId = params.vendorId;
  if (params.customerId) query.customerId = params.customerId;
  if (params.agingBasis) query.agingBasis = params.agingBasis;

  try {
    const res = await api.get("/finance/reports/export", {
      params: query,
      responseType: "blob",
    });

    const disposition = String(res.headers?.["content-disposition"] || "");
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename =
      match?.[1] || `${params.report.toLowerCase()}.${params.format}`;
    const rawCount = res.headers?.["x-export-row-count"];
    const rowCount = rawCount !== undefined ? Number(rawCount) : null;
    const truncated =
      String(res.headers?.["x-export-truncated"] || "").toLowerCase() === "true";

    return { blob: res.data as Blob, filename, rowCount, truncated };
  } catch (err) {
    throw new Error(extractGLErrorMessage(err, "Failed to export financial report"));
  }
}

/**
 * Normalizes backend ledgerUrl (/finance/gl/ledger?...) to frontend route (/finance/ledger?...).
 */
export function normalizeFrontendLedgerUrl(ledgerUrl?: string | null): string {
  if (!ledgerUrl) return "/finance/ledger";
  return ledgerUrl.replace(/^\/finance\/gl\/ledger/, "/finance/ledger");
}
