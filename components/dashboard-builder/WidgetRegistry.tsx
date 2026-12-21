// components/dashboard-builder/WidgetRegistry.tsx
// Central registry of all dashboard widget definitions.
// Add new widgets here — the builder auto-discovers them.

import React from "react";
import { WidgetDefinition, WidgetInstance } from "@/types/dashboard-builder";

// ── Widget component imports ───────────────────────────────────────────────
import { PipelineWidget } from "./widgets/PipelineWidget";
import { ConversionRateWidget } from "./widgets/ConversionRateWidget";
import { CashFlowWidget } from "./widgets/CashFlowWidget";
import { RevenueWidget } from "./widgets/RevenueWidget";
import {
  ReceivablesWidget,
  PayablesWidget,
  OverdueWidget,
  CollectionsWidget,
  ExpensesWidget,
  RecentTransactionsWidget,
  UpcomingPaymentsWidget,
  FinanceQuickActionsWidget,
} from "./widgets/FinanceWidgets";
import { InventoryRiskWidget } from "./widgets/InventoryRiskWidget";
import { AttendanceWidget } from "./widgets/AttendanceWidget";
import { ExecutiveDashboardWidget } from "./widgets/ExecutiveDashboardWidget";
import { AnalyticsWidget } from "./widgets/AnalyticsWidget";
import { CRMWidget } from "./widgets/CRMWidget";
import { HRWidget } from "./widgets/HRWidget";
import { ProjectsWidget } from "./widgets/ProjectsWidget";
import { TasksWidget } from "./widgets/TasksWidget";
import { ActivitiesWidget } from "./widgets/ActivitiesWidget";
import { CommunicationsWidget } from "./widgets/CommunicationsWidget";
import { MarketingWidget } from "./widgets/MarketingWidget";
import {
  MetaAdsSpendGuardrailsWidget,
  AiStudioSocialWidget,
  MarketingAttributionWidget,
} from "./widgets/MarketingSuiteWidgets";
import { AIInsightsWidget } from "./widgets/AIInsightsWidget";

// ── Registry entry type ────────────────────────────────────────────────────

export interface WidgetRegistryEntry {
  id: string;
  title: string;
  module: string;
  icon: string;
  description: string;
  href?: string;
  minW: number;
  minH: number;
  defaultW: number;
  defaultH: number;
  requiredPermissions: string[];
  component: React.ComponentType<{ isPreview?: boolean; onForbidden?: () => void }>;
}

// ── Full widget registry ───────────────────────────────────────────────────

const REGISTRY: WidgetRegistryEntry[] = [
  // ── Executive ─────────────────────────────────────────────────────────
  {
    id: "executive-dashboard",
    title: "Executive Dashboard",
    module: "Executive",
    icon: "👑",
    description: "High-level KPIs, revenue, deals, and performance trend",
    href: "/dashboard",
    minW: 4,
    minH: 4,
    defaultW: 6,
    defaultH: 5,
    requiredPermissions: ["dashboard.view"],
    component: ExecutiveDashboardWidget,
  },

  // ── Analytics ─────────────────────────────────────────────────────────
  {
    id: "analytics",
    title: "Analytics Overview",
    module: "Analytics",
    icon: "📈",
    description: "Visitor and conversion analytics with trend chart",
    href: "/analytics",
    minW: 3,
    minH: 3,
    defaultW: 5,
    defaultH: 4,
    requiredPermissions: ["analytics.view"],
    component: AnalyticsWidget,
  },

  // ── CRM ───────────────────────────────────────────────────────────────
  {
    id: "crm",
    title: "CRM Funnel",
    module: "CRM",
    icon: "🏆",
    description: "Lead pipeline funnel and recent CRM activity",
    href: "/leads",
    minW: 2,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["crm.view", "leads.view"],
    component: CRMWidget,
  },
  {
    id: "pipeline",
    title: "Pipeline",
    module: "Sales",
    icon: "🔥",
    description: "Visual sales pipeline with stage breakdown",
    href: "/deals",
    minW: 2,
    minH: 2,
    defaultW: 4,
    defaultH: 3,
    requiredPermissions: ["deals.view", "crm.view"],
    component: PipelineWidget,
  },
  {
    id: "conversion-rate",
    title: "Conversion Rate",
    module: "Sales",
    icon: "⚡",
    description: "Lead-to-deal conversion rate tracking",
    href: "/analytics",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 3,
    requiredPermissions: ["analytics.view", "deals.view"],
    component: ConversionRateWidget,
  },

  // ── Finance ───────────────────────────────────────────────────────────
  {
    id: "revenue",
    title: "Revenue",
    module: "Finance",
    icon: "💰",
    description: "Total billed revenue, collections, and net profit in INR",
    href: "/finance",
    minW: 2,
    minH: 2,
    defaultW: 4,
    defaultH: 3,
    requiredPermissions: ["finance.view"],
    component: RevenueWidget,
  },
  {
    id: "cash-flow",
    title: "Cash Flow",
    module: "Finance",
    icon: "💵",
    description: "Inflow vs outflow cash flow visualization",
    href: "/finance",
    minW: 2,
    minH: 2,
    defaultW: 4,
    defaultH: 3,
    requiredPermissions: ["finance.view"],
    component: CashFlowWidget,
  },
  {
    id: "finance-receivables",
    title: "Receivables",
    module: "Finance",
    icon: "🧾",
    description: "Unpaid receivables, open invoices, and aging buckets",
    href: "/finance/invoices?status=unpaid",
    minW: 2,
    minH: 2,
    defaultW: 4,
    defaultH: 3,
    requiredPermissions: ["finance.view", "invoices.view"],
    component: ReceivablesWidget,
  },
  {
    id: "finance-payables",
    title: "Payables",
    module: "Finance",
    icon: "🏦",
    description: "Outgoing vendor payables due and pending bills",
    href: "/payment/history?direction=outgoing&status=unpaid",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 3,
    requiredPermissions: ["finance.view", "payments.view"],
    component: PayablesWidget,
  },
  {
    id: "finance-overdue",
    title: "Overdue Invoices",
    module: "Finance",
    icon: "⚠️",
    description: "Overdue invoice count and total balance at risk",
    href: "/finance/invoices?status=overdue",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 2,
    requiredPermissions: ["finance.view", "invoices.view"],
    component: OverdueWidget,
  },
  {
    id: "finance-collections",
    title: "Income / Collections",
    module: "Finance",
    icon: "✅",
    description: "Period collections and settled payment count",
    href: "/payment/history?status=paid",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 3,
    requiredPermissions: ["finance.view", "payments.view"],
    component: CollectionsWidget,
  },
  {
    id: "finance-expenses",
    title: "Expenses",
    module: "Finance",
    icon: "💳",
    description: "Period expenses and top category breakdown",
    href: "/finance/expenses",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 3,
    requiredPermissions: ["finance.view", "expenses.view"],
    component: ExpensesWidget,
  },
  {
    id: "finance-recent-transactions",
    title: "Recent Transactions",
    module: "Finance",
    icon: "📑",
    description: "Latest 5 ledger inflows and outflows",
    href: "/finance#transactions",
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["finance.view"],
    component: RecentTransactionsWidget,
  },
  {
    id: "finance-upcoming-payments",
    title: "Upcoming Payments",
    module: "Finance",
    icon: "📅",
    description: "Upcoming receivables & payables sorted by due date",
    href: "/finance/invoices?view=upcoming",
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["finance.view", "invoices.view"],
    component: UpcomingPaymentsWidget,
  },
  {
    id: "finance-quick-actions",
    title: "Finance Quick Actions",
    module: "Finance",
    icon: "⚡",
    description: "Permission-aware shortcuts for invoices, expenses, payments & reports",
    href: "/finance",
    minW: 2,
    minH: 2,
    defaultW: 4,
    defaultH: 3,
    requiredPermissions: ["finance.view", "invoices.view", "expenses.view", "reports.view"],
    component: FinanceQuickActionsWidget,
  },

  // ── HR ────────────────────────────────────────────────────────────────
  {
    id: "hr",
    title: "HR Overview",
    module: "HR",
    icon: "👥",
    description: "Headcount, attendance, and department breakdown",
    href: "/hr",
    minW: 2,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["employees.view", "hr.view"],
    component: HRWidget,
  },
  {
    id: "attendance",
    title: "Attendance",
    module: "HR",
    icon: "📋",
    description: "Daily attendance tracking and absence rates",
    href: "/hr/attendance",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 3,
    requiredPermissions: ["attendance.view", "hr.view"],
    component: AttendanceWidget,
  },

  // ── Projects ──────────────────────────────────────────────────────────
  {
    id: "projects",
    title: "Projects",
    module: "Projects",
    icon: "📁",
    description: "Active project progress and status overview",
    href: "/projects",
    minW: 2,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["projects.view"],
    component: ProjectsWidget,
  },

  // ── Tasks ─────────────────────────────────────────────────────────────
  {
    id: "tasks",
    title: "My Tasks",
    module: "Tasks",
    icon: "✅",
    description: "Pending and completed tasks with priority",
    href: "/tasks",
    minW: 2,
    minH: 3,
    defaultW: 3,
    defaultH: 4,
    requiredPermissions: ["tasks.view"],
    component: TasksWidget,
  },

  // ── Activities ────────────────────────────────────────────────────────
  {
    id: "activities",
    title: "Recent Activities",
    module: "Activities",
    icon: "🗂️",
    description: "Recent CRM activity feed across all channels",
    href: "/activities",
    minW: 2,
    minH: 3,
    defaultW: 3,
    defaultH: 4,
    requiredPermissions: ["crm.view", "leads.view", "activities.view"],
    component: ActivitiesWidget,
  },

  // ── Operations ────────────────────────────────────────────────────────
  {
    id: "inventory-risk",
    title: "Inventory Risk",
    module: "Operations",
    icon: "📦",
    description: "Inventory health and risk indicators",
    href: "/operations",
    minW: 2,
    minH: 2,
    defaultW: 3,
    defaultH: 3,
    requiredPermissions: ["analytics.view"],
    component: InventoryRiskWidget,
  },

  // ── Communications ────────────────────────────────────────────────────
  {
    id: "communications",
    title: "Communications",
    module: "Communications",
    icon: "📡",
    description: "Multi-channel outreach stats and reply rates",
    href: "/communications",
    minW: 2,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["communication.access"],
    component: CommunicationsWidget,
  },

  // ── Marketing ─────────────────────────────────────────────────────────
  {
    id: "marketing",
    title: "Marketing",
    module: "Marketing",
    icon: "🎯",
    description: "Lead generation, CAC, ROI, and campaign trends",
    href: "/marketing",
    minW: 2,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["marketing.view", "campaigns.view"],
    component: MarketingWidget,
  },
  {
    id: "marketing-meta-ads",
    title: "Meta Ads & Spend Guardrails",
    module: "Marketing",
    icon: "📣",
    description: "Meta Ads campaigns, ad sets, and monthly spend cap guardrails",
    href: "/marketing?tab=meta-ads",
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["marketing.view", "campaigns.view"],
    component: MetaAdsSpendGuardrailsWidget,
  },
  {
    id: "marketing-ai-social",
    title: "AI Studio & Social Drafts",
    module: "Marketing",
    icon: "✨",
    description: "AI Marketing Assistant, Content Studio credits, and Social Drafts",
    href: "/marketing?tab=studio",
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["marketing.view", "campaigns.view", "ai_copilot.access"],
    component: AiStudioSocialWidget,
  },
  {
    id: "marketing-attribution",
    title: "Marketing Analytics & Attribution",
    module: "Marketing",
    icon: "📊",
    description: "Attributed revenue, blended ROI, leads, and top channel performance",
    href: "/marketing?tab=analytics",
    minW: 3,
    minH: 3,
    defaultW: 4,
    defaultH: 4,
    requiredPermissions: ["marketing.view", "campaigns.view", "analytics.view"],
    component: MarketingAttributionWidget,
  },

  // ── AI & Insights ─────────────────────────────────────────────────────
  {
    id: "ai-insights",
    title: "AI Insights",
    module: "AI & Insights",
    icon: "🧠",
    description: "AI-powered suggestions, risks, and opportunities",
    href: "/ai-insights",
    minW: 2,
    minH: 3,
    defaultW: 4,
    defaultH: 5,
    requiredPermissions: ["ai_copilot.access", "crm.view"],
    component: AIInsightsWidget,
  },
];

// ── Lookup helpers ─────────────────────────────────────────────────────────

const REGISTRY_MAP = new Map(REGISTRY.map((e) => [e.id, e]));

const WIDGET_ID_ALIASES: Record<string, string> = {
  "revenue-kpi": "revenue",
};

/** Get a single registry entry by widget ID */
export function getWidgetEntry(id: string): WidgetRegistryEntry | undefined {
  return REGISTRY_MAP.get(WIDGET_ID_ALIASES[id] ?? id);
}

import {
  isWidgetPermitted,
  compactLayout,
  WIDGET_PERMISSION_MAP,
  KPI_PERMISSION_MAP,
  isKpiPermitted,
} from "./widgetRbac";

export {
  isWidgetPermitted,
  compactLayout,
  WIDGET_PERMISSION_MAP,
  KPI_PERMISSION_MAP,
  isKpiPermitted,
};

/** Get all widget definitions (for the catalog), optionally filtered by user permissions */
export function getAllWidgetDefinitions(
  userPermissions?: Record<string, boolean>,
  isAdmin?: boolean
): WidgetDefinition[] {
  const entries = userPermissions
    ? REGISTRY.filter((e) => isWidgetPermitted(e.id, userPermissions, isAdmin))
    : REGISTRY;

  return entries.map((e) => ({
    id: e.id,
    title: e.title,
    module: e.module,
    icon: e.icon,
    description: e.description,
    minW: e.minW,
    minH: e.minH,
    defaultW: e.defaultW,
    defaultH: e.defaultH,
  }));
}

/** Group widget definitions by module, optionally filtered by user permissions */
export function getWidgetCatalogGroups(
  userPermissions?: Record<string, boolean>,
  isAdmin?: boolean
): Array<{ module: string; widgets: WidgetDefinition[] }> {
  const groups = new Map<string, WidgetDefinition[]>();
  const entries = userPermissions
    ? REGISTRY.filter((e) => isWidgetPermitted(e.id, userPermissions, isAdmin))
    : REGISTRY;

  for (const entry of entries) {
    const def: WidgetDefinition = {
      id: entry.id,
      title: entry.title,
      module: entry.module,
      icon: entry.icon,
      description: entry.description,
      minW: entry.minW,
      minH: entry.minH,
      defaultW: entry.defaultW,
      defaultH: entry.defaultH,
    };
    const arr = groups.get(entry.module) ?? [];
    arr.push(def);
    groups.set(entry.module, arr);
  }
  return Array.from(groups.entries()).map(([module, widgets]) => ({ module, widgets }));
}

export default REGISTRY;
