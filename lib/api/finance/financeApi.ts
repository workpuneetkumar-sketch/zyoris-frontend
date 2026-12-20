import api from "@/lib/api/api";
import { getInvoices, isInvoiceOverdue, getInvoiceReceivable } from './invoicesApi';   // for dashboard & chart
export { mergeRazorpaySyncedPaymentsIntoTransactions } from '@/lib/razorpay/razorpayFinanceMerge';
// import type { Invoice } from './invoicesApi';

// ── Types ────────────────────────────────────────────────
export type ExpenseCategory = 'TRAVEL' | 'OFFICE' | 'MARKETING' | 'SALARY' | 'OTHER';

export interface Expense {
  id: string;
  organizationId: string;
  submittedById: string;
  category: ExpenseCategory;
  status: "PENDING" | "APPROVED" | "REIMBURSED";
  amount: number;
  description: string;
  expenseDate: string;
  createdAt: string;
  updatedAt: string;
  submittedBy?: {
    id: string;
    name: string;
    email: string;
    department?: string;
    avatar?: string;
  };
  user?: {
    id: string;
    name: string;
    email: string;
    department?: string;
    avatar?: string;
  };
  employee?: {
    id: string;
    name: string;
    email: string;
    department?: string;
    avatar?: string;
    user?: {
      id: string;
      name: string;
      email: string;
      department?: string;
      avatar?: string;
    };
  };
}
export interface UpcomingPayment {
  id: string;
  vendor: string;      
  amount: string;     
  dueDate: string;    
  priority: 'High' | 'Medium' | 'Low';
  isOverdue?: boolean;
  overdueDays?: number;
  invoiceNumber?: string;
  clientId?: string;
}
export interface Transaction {
  id: string;
  date: string;
  isoDate?: string;
  client: string;         
  category: string;      
  amount: number;
  status: 'Received' | 'Paid' | 'Approved' | 'Pending';
  direction?: 'inflow' | 'outflow';
  sourceType?: 'Invoice' | 'Expense' | 'Payable';
  href?: string;
}
export interface CreateExpenseData {
  category: ExpenseCategory;
  amount: number;
  description: string;
  expenseDate: string;
}
export interface ExpenseBreakdownPoint {
  name: string;
  value: number;
  color: string;
  percentage: string;
}

export interface UpdateExpenseData {
  category?: ExpenseCategory;
  amount?: number;
  description?: string;
  expenseDate?: string;
  status?: "PENDING" | "APPROVED" | "REIMBURSED";
}

export interface StatCardData {
  title: string;
  value: string;
  change: string;
  subtext: string;
  type: 'revenue' | 'expense' | 'profit' | 'invoice' | 'cashflow' | 'receivables' | 'payables' | 'overdue' | 'collections';
}
export interface CashFlowDataPoint {
  month: string;
  inflow: number;
  outflow: number;
}

export interface ChartDataPoint {
  month: string;    // e.g. "Jan"
  revenue: number;  // in Crores
  expenses: number; // in Crores
}

// ── Helper: extract expense data from API response ──────
function extractExpenseFromResponse(res: any): Expense {
  let data = res.data?.data || res.data?.expense || res.data;
  if (data?.data) data = data.data;
  if (data?.expense) data = data.expense;

  if (!data || typeof data !== 'object') {
    throw new Error('Invalid response from server');
  }

  if (!data.submittedBy && (data.user || data.employee)) {
    data.submittedBy = data.user || data.employee;
  }

  return data;
}

// Helper to extract user info
export function extractUserInfo(expense: any): { name: string; department: string; avatar: string | null; email: string } {
  const name = expense?.submittedBy?.name ||
    expense?.submittedBy?.user?.name ||
    expense?.user?.name ||
    expense?.employee?.name ||
    expense?.employee?.user?.name ||
    "Unknown User";

  const department = expense?.submittedBy?.department ||
    expense?.submittedBy?.user?.department ||
    expense?.user?.department ||
    expense?.employee?.department ||
    expense?.employee?.user?.department ||
    "";

  const avatar = expense?.submittedBy?.avatar ||
    expense?.submittedBy?.user?.avatar ||
    expense?.user?.avatar ||
    expense?.employee?.avatar ||
    null;

  const email = expense?.submittedBy?.email ||
    expense?.submittedBy?.user?.email ||
    expense?.user?.email ||
    expense?.employee?.email ||
    "";

  return { name, department, avatar, email };
}

// ── Expense CRUD ────────────────────────────────────────
export async function fetchExpenses(filters?: {
  category?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}): Promise<Expense[]> {
  try {
    const params: Record<string, string> = {};
    if (filters?.category && filters.category !== "ALL") params.category = filters.category;
    if (filters?.status && filters.status !== "ALL") params.status = filters.status;
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;

    const res = await api.get("/finance/expenses/get-expenses", { params });
    let data = res.data?.data || res.data;

    if (data?.expenses && Array.isArray(data.expenses)) {
      return data.expenses.map((exp: any) => ({
        ...exp,
        submittedBy: exp.submittedBy || exp.user || exp.employee || null
      }));
    }

    if (Array.isArray(data)) {
      return data.map((exp: any) => ({
        ...exp,
        submittedBy: exp.submittedBy || exp.user || exp.employee || null
      }));
    }

    return [];
  } catch (error: any) {
    throw new Error(error.response?.data?.message || 'Failed to fetch expenses');
  }
}
export function computeUpcomingPayments(
  invoices: Invoice[]
): UpcomingPayment[] {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const priorityFromInvoice = (
    overdue: boolean,
    dueDateStr: string
  ): 'High' | 'Medium' | 'Low' => {
    if (overdue) return 'High';
    const due = new Date(dueDateStr);
    const diffDays = (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays <= 7) return 'Medium';
    return 'Low';
  };

  // Keep only invoices that are not PAID
  const pending = invoices.filter(inv => inv.status !== 'PAID');

  // Sort by due date ascending (overdue first)
  pending.sort(
    (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
  );

  return pending.map(inv => {
    const due = new Date(inv.dueDate);
    const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const overdue = isInvoiceOverdue(inv);
    const overdueDays = overdue
      ? Math.max(1, Math.floor((todayMidnight.getTime() - dueMidnight.getTime()) / (1000 * 60 * 60 * 24)))
      : 0;

    const formattedDue = due.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const formatAmount = (amount: number) => {
      if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
      if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
      return `₹${amount.toLocaleString('en-IN')}`;
    };

    return {
      id: inv.id,
      vendor: inv.clientName,
      amount: formatAmount(inv.totalAmount),
      dueDate: formattedDue,
      priority: priorityFromInvoice(overdue, inv.dueDate),
      isOverdue: overdue,
      overdueDays,
      invoiceNumber: inv.invoiceNumber,
      clientId: inv.clientId,
    };
  });
}
export function computeCashFlowData(
  expenses: Expense[],
  invoices: Invoice[]
): CashFlowDataPoint[] {
  const monthlyMap: Record<string, { inflow: number; outflow: number }> = {};

  const toMonth = (dateStr: string): string => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', { month: 'short' }); // "Jan", "Feb" …
  };

  // Inflow = revenue from paid invoices
  invoices
    .filter(inv => inv.status === 'PAID')
    .forEach(inv => {
      const month = toMonth(inv.createdAt);   // or dueDate
      if (!monthlyMap[month]) monthlyMap[month] = { inflow: 0, outflow: 0 };
      monthlyMap[month].inflow += inv.totalAmount;
    });

  // Outflow = approved/reimbursed expenses
  expenses
    .filter(exp => exp.status === 'APPROVED' || exp.status === 'REIMBURSED')
    .forEach(exp => {
      const month = toMonth(exp.expenseDate);
      if (!monthlyMap[month]) monthlyMap[month] = { inflow: 0, outflow: 0 };
      monthlyMap[month].outflow += exp.amount;
    });

  const monthOrder = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return monthOrder
    .filter(m => monthlyMap[m])
    .map(month => ({
      month,
      inflow: monthlyMap[month].inflow,
      outflow: monthlyMap[month].outflow,
    }));
}
export async function createExpense(data: CreateExpenseData): Promise<Expense> {
  try {
    const payload = {
      category: data.category,
      amount: Number(data.amount),
      description: data.description.trim(),
      expenseDate: data.expenseDate,
    };

    const res = await api.post("/finance/expenses/create", payload);
    return extractExpenseFromResponse(res);
  } catch (error: any) {
    throw new Error(error.response?.data?.message || 'Failed to create expense');
  }
}

export function computeRecentTransactions(
  expenses: Expense[],
  invoices: Invoice[]
): Transaction[] {
  const txns: Transaction[] = [];

  // 1. Paid invoices → "Received" (Inflow)
  invoices
    .filter(inv => inv.status === 'PAID')
    .forEach(inv => {
      const iso = inv.updatedAt || inv.createdAt;
      const d = new Date(iso);
      const dateStr = d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      txns.push({
        id: inv.id,
        date: dateStr,
        isoDate: iso,
        client: inv.clientName || 'Unknown Client',
        category: 'Invoice',
        amount: inv.totalAmount,
        status: 'Received',
        direction: 'inflow',
        sourceType: 'Invoice',
        href: inv.clientId ? `/customers/${inv.clientId}` : '/finance/invoices',
      });
    });

  // 2. Expenses (APPROVED / REIMBURSED) → "Paid" (Outflow)
  expenses
    .filter(exp => exp.status === 'APPROVED' || exp.status === 'REIMBURSED')
    .forEach(exp => {
      const iso = exp.expenseDate || exp.createdAt;
      const d = new Date(iso);
      const dateStr = d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      txns.push({
        id: exp.id,
        date: dateStr,
        isoDate: iso,
        client: exp.description || 'Expense',
        category: exp.category,
        amount: exp.amount,
        status: 'Paid',
        direction: 'outflow',
        sourceType: 'Expense',
        href: '/finance/expenses',
      });
    });

  // Sort by ISO date descending (most recent first)
  txns.sort((a, b) => {
    const da = new Date(a.isoDate || a.date);
    const db = new Date(b.isoDate || b.date);
    return db.getTime() - da.getTime();
  });

  return txns;
}
export function computeExpenseBreakdown(expenses: Expense[]): ExpenseBreakdownPoint[] {
  const categoryColors: Record<string, string> = {
    TRAVEL: '#f59e0b',       // Amber
    OFFICE: '#3b82f6',       // Blue
    MARKETING: '#8b5cf6',    // Purple
    SOFTWARE: '#06b6d4',     // Cyan
    SERVICES: '#ec4899',     // Pink
    SALARY: '#10b981',       // Emerald
    SUBSCRIPTIONS: '#6366f1',// Indigo
    UTILITIES: '#14b8a6',    // Teal
    EQUIPMENT: '#f97316',    // Orange
    OTHER: '#64748b',        // Slate
  };

  const formatCategoryName = (cat: string): string => {
    if (!cat) return 'Other';
    return cat
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const categoryTotals: Record<string, number> = {};
  const totalAmount = expenses
    .filter(exp => exp.status === 'APPROVED' || exp.status === 'REIMBURSED')
    .reduce((sum, exp) => {
      const cat = exp.category || 'OTHER';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + exp.amount;
      return sum + exp.amount;
    }, 0);

  if (totalAmount === 0) return [];

  return Object.entries(categoryTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      name: formatCategoryName(category),
      value: amount,
      color: categoryColors[category] || categoryColors[category.toUpperCase()] || '#64748b',
      percentage: `${((amount / totalAmount) * 100).toFixed(1)}%`,
    }));
}

export async function fetchExpenseById(id: string): Promise<Expense> {
  try {
    const res = await api.get(`/finance/expenses/get-expense/${id}`);
    return extractExpenseFromResponse(res);
  } catch (error: any) {
    if (error.response?.status === 404) {
      throw new Error('Expense not found');
    }
    throw new Error(error.response?.data?.message || 'Failed to fetch expense');
  }
}

export async function updateExpense(id: string, data: UpdateExpenseData): Promise<Expense> {
  try {
    const payload: Record<string, any> = {};

    if (data.category !== undefined) payload.category = data.category;
    if (data.amount !== undefined) payload.amount = Number(data.amount);
    if (data.description !== undefined) payload.description = data.description;
    if (data.expenseDate !== undefined) payload.expenseDate = data.expenseDate;
    if (data.status !== undefined) payload.status = data.status;

    const res = await api.patch(`/finance/expenses/update-expense/${id}`, payload);
    return extractExpenseFromResponse(res);
  } catch (error: any) {
    throw new Error(error.response?.data?.message || 'Failed to update expense');
  }
}

export async function deleteExpense(id: string): Promise<void> {
  try {
    await api.delete(`/finance/expenses/delete-expense/${id}`);
  } catch (error: any) {
    throw new Error(error.response?.data?.message || 'Failed to delete expense');
  }
}

export async function approveExpense(id: string): Promise<Expense> {
  try {
    const res = await api.patch(`/finance/expenses/approve/${id}`);
    return extractExpenseFromResponse(res);
  } catch (error: any) {
    throw new Error(error.response?.data?.message || 'Failed to approve expense');
  }
}

export async function reimburseExpense(id: string): Promise<Expense> {
  try {
    const res = await api.patch(`/finance/expenses/reimburse/${id}`);
    return extractExpenseFromResponse(res);
  } catch (error: any) {
    throw new Error(error.response?.data?.message || 'Failed to reimburse expense');
  }
}

// ── Dashboard Computation (no dedicated API) ────────────
export async function fetchFinanceDashboardData(): Promise<StatCardData[]> {
  // 1. Fetch all expenses and invoices
  const [expenses, invoices] = await Promise.all([
    fetchExpenses(),
    getInvoices(),
  ]);

  // 2. Collections (PAID invoices)
  const paidInvoices = invoices.filter(inv => inv.status === 'PAID');
  const totalCollections = paidInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);

  // 3. Receivables (unpaid invoices) & Overdue
  const unpaidInvoices = invoices.filter(inv => inv.status !== 'PAID');
  const totalReceivables = unpaidInvoices.reduce((sum, inv) => sum + getInvoiceReceivable(inv, 0), 0);
  const overdueInvoices = unpaidInvoices.filter(inv => isInvoiceOverdue(inv));
  const totalOverdue = overdueInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);

  // 4. Expenses / Payables: realised vs pending approval
  const realisedExpenses = expenses.filter(
    exp => exp.status === 'APPROVED' || exp.status === 'REIMBURSED'
  );
  const pendingExpenses = expenses.filter(exp => exp.status === 'PENDING');
  const totalExpenses = realisedExpenses.reduce((sum, exp) => sum + exp.amount, 0);
  const totalPayables = pendingExpenses.reduce((sum, exp) => sum + exp.amount, 0);

  // 5. Net Profit (accrual-style billed minus realised expenses) vs Net Cash Flow (inflow minus outflow)
  const netProfit = totalCollections - totalExpenses;
  const netCashFlow = totalCollections - totalExpenses;

  return [
    {
      title: 'Collections',
      value: `₹${totalCollections.toLocaleString('en-IN')}`,
      change: '+Inflow',
      subtext: `${paidInvoices.length} paid invoices`,
      type: 'collections',
    },
    {
      title: 'Receivables',
      value: `₹${totalReceivables.toLocaleString('en-IN')}`,
      change: '',
      subtext: `${unpaidInvoices.length} open invoices`,
      type: 'receivables',
    },
    {
      title: 'Overdue',
      value: `₹${totalOverdue.toLocaleString('en-IN')}`,
      change: overdueInvoices.length > 0 ? `${overdueInvoices.length} past due` : '',
      subtext: overdueInvoices.length > 0 ? 'Action required' : 'No overdue invoices',
      type: 'overdue',
    },
    {
      title: 'Payables & Outflows',
      value: `₹${(totalExpenses + totalPayables).toLocaleString('en-IN')}`,
      change: '-Outflow',
      subtext: `${pendingExpenses.length} pending, ${realisedExpenses.length} settled`,
      type: 'payables',
    },
    {
      title: 'Net Profit / Cash Flow',
      value: `₹${netProfit.toLocaleString('en-IN')}`,
      change: netCashFlow >= 0 ? '+Surplus' : '-Deficit',
      subtext: `Inflow ₹${totalCollections.toLocaleString('en-IN')} vs Outflow ₹${totalExpenses.toLocaleString('en-IN')}`,
      type: 'profit',
    },
  ];
}

// ── Monthly Trend for Chart ─────────────────────────────
export function computeMonthlyTrend(
  expenses: Expense[],
  invoices: Invoice[]
): ChartDataPoint[] {
  const monthlyMap: Record<string, { revenue: number; expenses: number }> = {};

  const toMonth = (dateStr: string): string => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', { month: 'short' }); // "Jan", "Feb", ...
  };

  // Revenue from paid invoices (using createdAt or dueDate)
  invoices
    .filter(inv => inv.status === 'PAID')
    .forEach(inv => {
      const month = toMonth(inv.createdAt);  // you can change to dueDate
      if (!monthlyMap[month]) monthlyMap[month] = { revenue: 0, expenses: 0 };
      monthlyMap[month].revenue += inv.totalAmount;
    });

  // Expenses from approved/reimbursed
  expenses
    .filter(exp => exp.status === 'APPROVED' || exp.status === 'REIMBURSED')
    .forEach(exp => {
      const month = toMonth(exp.expenseDate);
      if (!monthlyMap[month]) monthlyMap[month] = { revenue: 0, expenses: 0 };
      monthlyMap[month].expenses += exp.amount;
    });

  // Order by calendar month
  const monthOrder = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return monthOrder
    .filter(m => monthlyMap[m])
    .map(month => ({
      month,
      revenue: monthlyMap[month].revenue || 0,
      expenses: monthlyMap[month].expenses || 0,
    }));
}

// (Invoice type is needed here, so we import it from invoicesApi)
import type { Invoice } from './invoicesApi';