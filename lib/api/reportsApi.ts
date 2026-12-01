import api from "@/lib/api/api";
import { fetchLeads } from "@/lib/api/leadsApi";
import { fetchDeals } from "@/lib/api/dealsApi";
import { getProjects, getProjectById } from "@/lib/api/projectsApi";
import { getInvoices, isInvoiceOverdue, getInvoiceReceivable } from "@/lib/api/finance/invoicesApi";
import { fetchExpenses } from "@/lib/api/finance/expenseApi";
import { computeCashFlowData, computeRecentTransactions } from "@/lib/api/finance/financeApi";
import { fetchVendorPayables } from "@/lib/api/finance/payablesApi";

// ─── Types ──────────────────────────────────────────────────────────────

export type ReportEntityType = 
  | "LEADS" 
  | "DEALS" 
  | "PROJECTS" 
  | "INVOICES" 
  | "EXPENSES" 
  | "CAMPAIGNS"
  | "FINANCE_PNL"
  | "FINANCE_RECEIVABLE_AGING"
  | "FINANCE_VENDOR_PAYABLES"
  | "FINANCE_TRANSACTION_LEDGER"
  | "FINANCE_CASH_FLOW";

export interface ReportFilters {
  entityType: ReportEntityType;
  startDate?: string;
  endDate?: string;
  status?: string;
  search?: string;
}

export interface ReportData {
  columns: string[];
  rows: Record<string, any>[];
  total: number;
  entityType: ReportEntityType;
}

// ─── Campaign Types ────────────────────────────────────────────────────

export interface Campaign {
  id: string;
  name: string;
  channel: string;
  budget: number;
  status: string;
  startDate: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Campaign API ─────────────────────────────────────────────────────

export async function getCampaigns(filters?: {
  status?: string;
  search?: string;
}): Promise<Campaign[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.status && filters.status !== "ALL") params.status = filters.status;
    if (filters?.search) params.search = filters.search;

    const res = await api.get("/marketing/campaigns", { params });
    let data = res.data?.data || res.data;

    if (data?.campaigns && Array.isArray(data.campaigns)) {
      return data.campaigns;
    }
    if (Array.isArray(data)) {
      return data;
    }
    return [];
  } catch (error: any) {
    console.error("Campaign API Error:", error);
    return [];
  }
}

// ─── Report Data Fetchers ────────────────────────────────────────────

export async function fetchReportData(filters: ReportFilters): Promise<ReportData> {
  const { entityType, startDate, endDate, status, search } = filters;

  let rawData: any[] = [];
  let columns: string[] = [];

  try {
    switch (entityType) {
      case "LEADS": {
        const response = await fetchLeads(1, {
          status: status || "All Status",
          source: "All Sources",
          owner: "All Owners",
          search: search || "",
        });
        rawData = response.leads || [];
        columns = ["name", "email", "company", "status", "source", "createdAt", "assignedTo"];
        break;
      }

      case "DEALS": {
        const deals = await fetchDeals();
        rawData = deals || [];
        columns = ["name", "stage", "amount", "owner", "closeDate", "createdAt", "companyName"];
        break;
      }

      case "PROJECTS": {
        const projects = await getProjects();
        if (!projects || projects.length === 0) {
          rawData = [];
          columns = ["name", "client", "status", "startDate", "endDate", "memberCount"];
          break;
        }

        const detailedProjects = await Promise.all(
          projects.map(async (project) => {
            try {
              const detail = await getProjectById(project.id);
              return {
                ...project,
                members: detail.members || [],
              };
            } catch (e) {
              return { ...project, members: [] };
            }
          })
        );

        rawData = detailedProjects;
        columns = ["name", "client", "status", "startDate", "endDate", "memberCount"];
        break;
      }

      case "INVOICES": {
        const invoices = await getInvoices({ 
          status: status !== "ALL" ? status : undefined,
          search: search || undefined 
        });
        rawData = invoices || [];
        columns = ["invoiceNumber", "clientName", "totalAmount", "status", "dueDate", "createdAt"];
        break;
      }

    case "EXPENSES": {
  const expenses = await fetchExpenses({
    status: status !== "ALL" ? status : undefined,
    startDate,
    endDate,
  });
  rawData = expenses || [];
  columns = ["category", "amount", "description", "status", "expenseDate", "createdAt"]; // changed
  break;
}

      case "CAMPAIGNS": {
        const campaigns = await getCampaigns({ 
          status: status !== "ALL" ? status : undefined,
          search: search || undefined 
        });
        rawData = campaigns || [];
        columns = ["name", "channel", "budget", "status", "startDate", "endDate"];
        break;
      }

      case "FINANCE_PNL": {
        let pnlBackend: any = null;
        try {
          const pnlRes = await api.get("/finance/reports/pnl");
          pnlBackend = pnlRes.data?.data ?? pnlRes.data;
        } catch {
          pnlBackend = null;
        }
        const [invoices, expenses] = await Promise.all([getInvoices(), fetchExpenses()]);
        const paidTotal = invoices.filter((i) => i.status === "PAID").reduce((s, i) => s + i.totalAmount, 0);
        const billedTotal = invoices.reduce((s, i) => s + i.totalAmount, 0);
        const approvedExp = expenses.filter((e) => e.status === "APPROVED" || e.status === "REIMBURSED").reduce((s, e) => s + e.amount, 0);
        const revenue = Number(pnlBackend?.totalRevenue ?? paidTotal);
        const totalExp = Number(pnlBackend?.totalExpenses ?? approvedExp);
        const net = revenue - totalExp;
        rawData = [
          { metric: "Total Billed (All Invoices)", category: "Billing", amount: billedTotal, status: "RECORDED" },
          { metric: "Collected Revenue (Paid Invoices)", category: "Inflow", amount: revenue, status: "PAID" },
          { metric: "Realised Operating Expenses", category: "Outflow", amount: totalExp, status: "APPROVED" },
          { metric: "Net Profit / Loss", category: net >= 0 ? "Surplus" : "Deficit", amount: net, status: net >= 0 ? "PAID" : "OVERDUE" },
        ];
        columns = ["metric", "category", "amount", "status"];
        break;
      }

      case "FINANCE_RECEIVABLE_AGING": {
        const invoices = await getInvoices();
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        rawData = invoices
          .filter((inv) => getInvoiceReceivable(inv, 0) > 0)
          .map((inv) => {
            const overdue = isInvoiceOverdue(inv);
            const due = new Date(inv.dueDate);
            const dueMid = new Date(due.getFullYear(), due.getMonth(), due.getDate());
            const daysPast = overdue ? Math.max(1, Math.floor((today.getTime() - dueMid.getTime()) / (1000 * 60 * 60 * 24))) : 0;
            const bucket = !overdue
              ? "Current"
              : daysPast <= 30
              ? "1-30 Days"
              : daysPast <= 60
              ? "31-60 Days"
              : daysPast <= 90
              ? "61-90 Days"
              : "90+ Days";
            return {
              invoiceNumber: inv.invoiceNumber,
              clientName: inv.clientName,
              agingBucket: bucket,
              daysOverdue: daysPast,
              totalAmount: inv.totalAmount,
              dueDate: inv.dueDate,
              status: overdue ? "OVERDUE" : inv.status,
            };
          });
        columns = ["invoiceNumber", "clientName", "agingBucket", "daysOverdue", "totalAmount", "dueDate", "status"];
        break;
      }

      case "FINANCE_VENDOR_PAYABLES": {
        const { payables } = await fetchVendorPayables();
        rawData = payables.map((p) => ({
          billNumber: p.billNumber || p.id,
          vendorName: p.vendorName,
          amount: p.amount,
          dueDate: p.dueDate,
          method: p.method,
          status: p.status,
        }));
        columns = ["billNumber", "vendorName", "amount", "dueDate", "method", "status"];
        break;
      }

      case "FINANCE_TRANSACTION_LEDGER": {
        const [invoices, expenses] = await Promise.all([getInvoices(), fetchExpenses()]);
        const txns = computeRecentTransactions(expenses, invoices);
        rawData = txns.map((t) => ({
          date: t.isoDate || t.date,
          client: t.client,
          sourceType: t.sourceType || t.category,
          direction: t.direction === "inflow" ? "Inflow (+)" : "Outflow (-)",
          amount: t.amount,
          status: t.status,
        }));
        columns = ["date", "client", "sourceType", "direction", "amount", "status"];
        break;
      }

      case "FINANCE_CASH_FLOW": {
        const [invoices, expenses] = await Promise.all([getInvoices(), fetchExpenses()]);
        const points = computeCashFlowData(expenses, invoices);
        rawData = points.map((pt) => ({
          month: pt.month,
          inflow: pt.inflow,
          outflow: pt.outflow,
          netCashFlow: pt.inflow - pt.outflow,
        }));
        columns = ["month", "inflow", "outflow", "netCashFlow"];
        break;
      }

      default: {
        rawData = [];
        columns = [];
      }
    }

    // Apply client-side search for entities that don't support it
    if (search && !["LEADS", "INVOICES", "CAMPAIGNS"].includes(entityType)) {
      const searchLower = search.toLowerCase();
      rawData = rawData.filter((item) => {
        return Object.values(item).some((value) => {
          if (value === null || value === undefined) return false;
          return String(value).toLowerCase().includes(searchLower);
        });
      });
    }

    // Apply date range filter (client-side)
    if (startDate || endDate) {
      rawData = rawData.filter((item) => {
        const dateField = item.createdAt || item.startDate || item.expenseDate || item.dueDate || item.closeDate;
        if (!dateField) return true;
        const itemDate = new Date(dateField);
        if (startDate && itemDate < new Date(startDate)) return false;
        if (endDate && itemDate > new Date(endDate)) return false;
        return true;
      });
    }

    // Normalize data for display
    const normalizedRows = rawData.map((item) => {
      const row: Record<string, any> = {};
      columns.forEach((col) => {
        if (col === "submittedBy") {
          if (item.submittedBy) {
            row[col] = typeof item.submittedBy === "object" 
              ? item.submittedBy.name || item.submittedBy.email || "—"
              : item.submittedBy;
          } else if (item.user) {
            row[col] = item.user.name || item.user.email || "—";
          } else if (item.employee) {
            row[col] = item.employee.name || item.employee.email || "—";
          } else {
            row[col] = "—";
          }
        } else if (col === "assignedTo") {
          row[col] = item.assignedTo?.name || item.assignedTo?.email || "—";
        } else if (col === "client") {
          row[col] = item.client?.name || item.clientId || "—";
        } else if (col === "memberCount") {
          row[col] = item.members?.length || item.memberCount || 0;
        } else if (col === "totalAmount" || col === "amount" || col === "budget" || col === "inflow" || col === "outflow" || col === "netCashFlow") {
          const value = item[col] ?? 0;
          row[col] = typeof value === 'number' ? `₹${value.toLocaleString('en-IN')}` : value;
        } else if (col === "progress") {
          row[col] = item[col] !== undefined && item[col] !== null ? `${item[col]}%` : "—";
        } else if (col === "createdAt" || col === "startDate" || col === "endDate" || 
                   col === "dueDate" || col === "closeDate" || col === "expenseDate" || col === "date") {
          row[col] = item[col] ? new Date(item[col]).toLocaleDateString() : "—";
        } else {
          row[col] = item[col] !== undefined && item[col] !== null ? item[col] : "—";
        }
      });
      return row;
    });

    return {
      columns,
      rows: normalizedRows,
      total: normalizedRows.length,
      entityType,
    };
  } catch (error: any) {
    console.error("Error fetching report data:", error);
    return {
      columns: [],
      rows: [],
      total: 0,
      entityType,
    };
  }
}

// ─── Helper: Get column display names ─────────────────────────────────

export function getColumnDisplayName(column: string): string {
  const displayNames: Record<string, string> = {
    name: "Name",
    email: "Email",
    company: "Company",
    status: "Status",
    source: "Source",
    createdAt: "Created Date",
    assignedTo: "Assigned To",
    stage: "Stage",
    amount: "Amount",
    owner: "Owner",
    closeDate: "Close Date",
    companyName: "Company",
    client: "Client",
    progress: "Progress",
    startDate: "Start Date",
    endDate: "End Date",
    memberCount: "Members",
    invoiceNumber: "Invoice #",
    clientName: "Client",
    totalAmount: "Total Amount",
    dueDate: "Due Date",
    category: "Category",
    description: "Description",
    expenseDate: "Date",
    submittedBy: "Submitted By",
    channel: "Channel",
    budget: "Budget",
    metric: "Line Item",
    agingBucket: "Aging Bucket",
    daysOverdue: "Days Overdue",
    billNumber: "Bill #",
    vendorName: "Vendor",
    method: "Method",
    date: "Date",
    sourceType: "Source",
    direction: "Direction",
    month: "Month",
    inflow: "Inflow",
    outflow: "Outflow",
    netCashFlow: "Net Cash Flow",
  };
  return displayNames[column] || column.charAt(0).toUpperCase() + column.slice(1);
}

// ─── Helper: Get entity display name ──────────────────────────────────

export function getEntityDisplayName(entityType: ReportEntityType): string {
  const names: Record<ReportEntityType, string> = {
    LEADS: "Leads",
    DEALS: "Deals",
    PROJECTS: "Projects",
    INVOICES: "Invoices",
    EXPENSES: "Expenses",
    CAMPAIGNS: "Campaigns",
    FINANCE_PNL: "Profit & Loss (P&L)",
    FINANCE_RECEIVABLE_AGING: "Receivable Aging",
    FINANCE_VENDOR_PAYABLES: "Vendor Payables",
    FINANCE_TRANSACTION_LEDGER: "Transaction Ledger",
    FINANCE_CASH_FLOW: "Cash Flow Summary",
  };
  return names[entityType];
}