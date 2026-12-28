import type { SearchModule } from "./universalSearchHelpers";

export type ResultCategoryKey =
  | "pages"
  | "features"
  | "integrations"
  | "records"
  | "communications"
  | "documents"
  | "automation";

export const RESULT_CATEGORY_ORDER: readonly ResultCategoryKey[] = [
  "pages",
  "features",
  "integrations",
  "records",
  "communications",
  "documents",
  "automation",
];

export const RESULT_CATEGORY_LABELS: Record<ResultCategoryKey, string> = {
  pages: "Pages & Navigation",
  features: "Features & Tools",
  integrations: "Integrations",
  records: "Business Records",
  communications: "Communications",
  documents: "Documents & Knowledge",
  automation: "Automation",
};

export interface PlatformNavEntry {
  id: string;
  title: string;
  description: string;
  module: SearchModule;
  category: "pages" | "features" | "integrations" | "automation";
  route: string;
  keywords: string[];
  /** Empty = accessible to any authenticated org user. Otherwise user must hold at least one (or be admin). */
  requiredPermissions: readonly string[];
  adminOnly?: boolean;
}

/**
 * Complete verified registry of Zyoris dashboard pages, subsections, integrations,
 * settings, reports, and tools (every route verified against app/(dashboard)/).
 */
export const PLATFORM_NAVIGATION_REGISTRY: readonly PlatformNavEntry[] = [
  // ── Core Dashboards & Executive ──
  {
    id: "nav-dashboard",
    title: "Dashboard",
    description: "Main business overview, KPIs, and activity feed",
    module: "admin",
    category: "pages",
    route: "/dashboard",
    keywords: ["home", "overview", "kpi", "metrics", "main", "dashboard"],
    requiredPermissions: [],
  },
  {
    id: "nav-dashboard-builder",
    title: "Dashboard Builder",
    description: "Customize widgets and layouts on your dashboard",
    module: "admin",
    category: "features",
    route: "/dashboard/builder",
    keywords: ["widget", "layout", "customize", "dashboard builder"],
    requiredPermissions: ["dashboard.view"],
  },
  {
    id: "nav-reminders",
    title: "Reminders",
    description: "Personal and lead follow-up reminders",
    module: "projects",
    category: "features",
    route: "/dashboard/reminders",
    keywords: ["reminder", "reminders", "alert", "follow up", "due"],
    requiredPermissions: [],
  },
  {
    id: "nav-ceo",
    title: "CEO Dashboard",
    description: "Executive summary across revenue, sales, and operations",
    module: "admin",
    category: "pages",
    route: "/ceo",
    keywords: ["ceo", "executive", "leadership", "summary"],
    requiredPermissions: ["dashboard.view"],
    adminOnly: true,
  },
  {
    id: "nav-cfo",
    title: "CFO Dashboard",
    description: "Executive financial performance, cash flow, and margin overview",
    module: "finance",
    category: "pages",
    route: "/cfo",
    keywords: ["cfo", "executive finance", "cash flow", "margin"],
    requiredPermissions: ["finance.view"],
  },
  {
    id: "nav-operations",
    title: "Operations Dashboard",
    description: "Operational metrics, delivery, and team execution",
    module: "projects",
    category: "pages",
    route: "/operations",
    keywords: ["ops", "operations", "execution", "delivery"],
    requiredPermissions: ["dashboard.view"],
  },
  {
    id: "nav-procurement",
    title: "Procurement & Sourcing",
    description: "Purchase requisitions, approvals, RFQs, POs, GRNs, and 3-way match",
    module: "finance",
    category: "pages",
    route: "/procurement",
    keywords: ["procurement", "purchase", "requisition", "rfq", "po", "grn", "sourcing"],
    requiredPermissions: ["procurement.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-requisitions",
    title: "Purchase Requisitions",
    description: "Create internal purchase requests, save drafts, and submit for approval",
    module: "finance",
    category: "pages",
    route: "/procurement/requisitions",
    keywords: ["purchase requisition", "pr", "buy request", "requisitions"],
    requiredPermissions: ["procurement.view", "requisitions.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-approvals",
    title: "Procurement Approval Inbox",
    description: "Approve, reject, or request changes on purchase requisitions",
    module: "finance",
    category: "pages",
    route: "/procurement/approvals",
    keywords: ["procurement approval", "approve requisition", "approval inbox"],
    requiredPermissions: ["procurement.approve", "requisitions.approve", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-rfqs",
    title: "RFQs & Vendor Quotations",
    description: "Issue RFQs, enter vendor quotes, compare pricing, and select winner",
    module: "finance",
    category: "pages",
    route: "/procurement/rfqs",
    keywords: ["rfq", "quotation", "quote comparison", "sourcing", "vendors"],
    requiredPermissions: ["procurement.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-pos",
    title: "Purchase Orders",
    description: "Create, approve, issue, amend, and close supplier purchase orders",
    module: "finance",
    category: "pages",
    route: "/procurement/purchase-orders",
    keywords: ["purchase order", "po", "amend po", "issue po"],
    requiredPermissions: ["procurement.view", "purchase_orders.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-grns",
    title: "GRN & Purchase Returns",
    description: "Record partial or full goods receipts and supplier purchase returns",
    module: "finance",
    category: "pages",
    route: "/procurement/grns",
    keywords: ["grn", "goods received", "receiving", "purchase return"],
    requiredPermissions: ["procurement.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-3way",
    title: "Three-Way Matching & Vendor Bills",
    description: "Compare PO, GRN, and Vendor Bills to verify quantities, prices, and taxes",
    module: "finance",
    category: "pages",
    route: "/procurement/three-way-match",
    keywords: ["three way match", "3 way match", "vendor bill", "accounts payable"],
    requiredPermissions: ["procurement.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-procurement-vendors",
    title: "Vendor Master",
    description: "Canonical vendor directory aligned with Accounts Payable",
    module: "finance",
    category: "pages",
    route: "/procurement/vendors",
    keywords: ["vendor", "vendors", "supplier", "suppliers"],
    requiredPermissions: ["procurement.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory",
    title: "Inventory & Warehouse Overview",
    description: "Stock balances, batches, serials, expiry tracking, and valuation",
    module: "projects",
    category: "pages",
    route: "/inventory",
    keywords: ["inventory", "stock", "warehouse", "valuation", "batches"],
    requiredPermissions: ["inventory.view", "warehouses.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-products",
    title: "Products & SKUs",
    description: "Canonical product catalog, unit of measure, tax class, and reorder levels",
    module: "projects",
    category: "pages",
    route: "/inventory/products",
    keywords: ["products", "sku", "catalog", "reorder", "uom"],
    requiredPermissions: ["inventory.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-warehouses",
    title: "Warehouses & Bins",
    description: "Manage warehouses, storage zones, quarantine bins, and stock locations",
    module: "projects",
    category: "pages",
    route: "/inventory/warehouses",
    keywords: ["warehouse", "warehouses", "bins", "locations", "zones"],
    requiredPermissions: ["inventory.view", "warehouses.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-movements",
    title: "Stock Movements & Operations",
    description: "Stock ledger history, transfers, adjustments, damage, quarantine, and release",
    module: "projects",
    category: "pages",
    route: "/inventory/movements",
    keywords: ["stock movement", "transfer", "adjustment", "quarantine", "damage", "ledger"],
    requiredPermissions: ["inventory.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-reservations",
    title: "Stock Reservations",
    description: "Stock held for sales orders, expiry, release, and extension approval",
    module: "projects",
    category: "pages",
    route: "/inventory/reservations",
    keywords: ["reservation", "reserved stock", "hold", "expiry"],
    requiredPermissions: ["inventory.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-restricted-stock",
    title: "Restricted Stock",
    description: "Damaged, expired, rejected, quarantined, and blocked stock",
    module: "projects",
    category: "pages",
    route: "/inventory/restricted-stock",
    keywords: ["quarantine", "damaged", "expired", "blocked", "write off"],
    requiredPermissions: ["inventory.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-counts",
    title: "Physical Stock Counts",
    description: "Count sessions, recounts, variances, and adjustment approval",
    module: "projects",
    category: "pages",
    route: "/inventory/counts",
    keywords: ["stock count", "physical count", "cycle count", "variance"],
    requiredPermissions: ["inventory.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-inventory-valuation",
    title: "Inventory Valuation & GL",
    description: "Stock value by item and warehouse, reconciled to the general ledger",
    module: "projects",
    category: "pages",
    route: "/inventory/valuation",
    keywords: ["valuation", "stock value", "average cost", "inventory ledger"],
    requiredPermissions: ["inventory.view", "finance.view", "dashboard.view"],
  },
  {
    id: "nav-sales-fulfilment",
    title: "Sales Fulfilment & Dispatch",
    description: "Stock reservation, pick/pack, confirmed dispatch, partial shipments, and returns",
    module: "crm",
    category: "pages",
    route: "/sales/fulfilment",
    keywords: ["sales fulfilment", "dispatch", "pick list", "pack", "challan", "backorder", "shipment"],
    requiredPermissions: ["sales.fulfilment.view", "deals.view", "crm.view", "dashboard.view"],
  },
  {
    id: "nav-finance-tax",
    title: "GST, ITC & TDS Compliance",
    description: "GST setup, sales/purchase tax registers, ITC exceptions, GSTR-1/3B prep, and TDS",
    module: "finance",
    category: "pages",
    route: "/finance/tax",
    keywords: ["gst", "itc", "gstr-1", "gstr-3b", "tds", "tax register", "credit note", "debit note"],
    requiredPermissions: ["tax.view", "finance.view", "invoices.view"],
  },
  {
    id: "nav-revops",
    title: "RevOps Dashboard",
    description: "Revenue operations, funnel health, and conversion intelligence",
    module: "crm",
    category: "pages",
    route: "/revops",
    keywords: ["revops", "revenue operations", "funnel", "conversion"],
    requiredPermissions: ["analytics.view", "crm.view"],
  },
  {
    id: "nav-analytics",
    title: "Analytics",
    description: "Cross-module performance charts and pipeline analytics",
    module: "crm",
    category: "pages",
    route: "/analytics",
    keywords: ["analytics", "charts", "insights", "pipeline analytics", "stats"],
    requiredPermissions: ["analytics.view"],
  },
  {
    id: "nav-reports",
    title: "Reports",
    description: "Generate, view, and export business reports",
    module: "admin",
    category: "pages",
    route: "/reports",
    keywords: ["report", "reports", "export", "csv", "pdf", "summary"],
    requiredPermissions: ["reports.view"],
  },

  // ── CRM & Sales ──
  {
    id: "nav-leads",
    title: "Leads",
    description: "Manage, qualify, and assign incoming sales leads",
    module: "crm",
    category: "pages",
    route: "/leads",
    keywords: ["lead", "leads", "prospect", "prospects", "crm", "pipeline", "sales"],
    requiredPermissions: ["leads.view", "crm.view"],
  },
  {
    id: "feat-lead-new",
    title: "Create New Lead",
    description: "Add a new sales lead to the CRM",
    module: "crm",
    category: "features",
    route: "/leads/new",
    keywords: ["new lead", "add lead", "create lead"],
    requiredPermissions: ["leads.create"],
  },
  {
    id: "feat-lead-ingest",
    title: "Lead Ingestion & Import",
    description: "Import leads in bulk from CSV or spreadsheets",
    module: "crm",
    category: "features",
    route: "/leads/ingest",
    keywords: ["import leads", "csv", "ingest", "upload leads", "bulk"],
    requiredPermissions: ["leads.create"],
  },
  {
    id: "nav-deals",
    title: "Deals",
    description: "Sales pipeline, Kanban stages, and deal tracking",
    module: "crm",
    category: "pages",
    route: "/deals",
    keywords: ["deal", "deals", "opportunity", "opportunities", "pipeline", "kanban", "crm", "sales"],
    requiredPermissions: ["deals.view", "crm.view"],
  },
  {
    id: "nav-deals-forecast",
    title: "Deals Forecast",
    description: "Revenue forecasting and win-probability projections",
    module: "crm",
    category: "features",
    route: "/deals/forecast",
    keywords: ["forecast", "revenue forecast", "win probability", "projection", "deals"],
    requiredPermissions: ["deals.view", "crm.view"],
  },
  {
    id: "nav-customers",
    title: "Customers",
    description: "Customer 360 directory, lifecycle, and timelines",
    module: "crm",
    category: "pages",
    route: "/customers",
    keywords: ["customer", "customers", "client", "clients", "360", "account", "crm"],
    requiredPermissions: ["customers.view", "crm.view"],
  },
  {
    id: "feat-customer-new",
    title: "Create New Customer",
    description: "Add a new customer profile",
    module: "crm",
    category: "features",
    route: "/customers/new",
    keywords: ["new customer", "add customer", "create customer"],
    requiredPermissions: ["customers.create"],
  },
  {
    id: "nav-contacts",
    title: "Contacts",
    description: "Business contacts and stakeholder directory",
    module: "crm",
    category: "pages",
    route: "/contacts",
    keywords: ["contact", "contacts", "people", "address book", "crm"],
    requiredPermissions: ["contacts.view", "crm.view"],
  },
  {
    id: "nav-companies",
    title: "Companies",
    description: "Accounts and organization profiles",
    module: "crm",
    category: "pages",
    route: "/companies",
    keywords: ["company", "companies", "organization", "accounts", "b2b", "crm"],
    requiredPermissions: ["companies.view", "crm.view"],
  },
  {
    id: "nav-activities",
    title: "Activities",
    description: "Unified CRM activity stream and logs",
    module: "crm",
    category: "pages",
    route: "/activities",
    keywords: ["activity", "activities", "timeline", "history", "crm"],
    requiredPermissions: ["crm.view", "leads.view", "deals.view"],
  },
  {
    id: "nav-sales",
    title: "Sales Home",
    description: "Sales workspace, targets, and execution overview",
    module: "crm",
    category: "pages",
    route: "/sales",
    keywords: ["sales", "quota", "targets", "crm"],
    requiredPermissions: ["crm.view", "deals.view", "leads.view"],
  },
  {
    id: "nav-sales-execution",
    title: "Sales Execution",
    description: "Outreach sequences, playbooks, and follow-up cadence",
    module: "crm",
    category: "features",
    route: "/sales/execution",
    keywords: ["sales execution", "sequences", "cadence", "playbooks", "outreach"],
    requiredPermissions: ["crm.view", "deals.view"],
  },

  // ── Finance & Payments ──
  {
    id: "nav-finance",
    title: "Finance Overview",
    description: "Financial health, revenue, expenses, and Razorpay synced tab",
    module: "finance",
    category: "pages",
    route: "/finance",
    keywords: ["finance", "money", "accounting", "revenue", "overview", "ledger"],
    requiredPermissions: ["finance.view"],
  },
  {
    id: "nav-finance-razorpay",
    title: "Finance — Razorpay Synced Data",
    description: "View synced Razorpay customers, orders, payments, and refunds inside Finance",
    module: "finance",
    category: "integrations",
    route: "/finance?tab=razorpay",
    keywords: ["razorpay", "rzp", "finance razorpay", "payments", "refunds", "orders", "synced"],
    requiredPermissions: ["finance.view"],
  },
  {
    id: "nav-finance-invoices",
    title: "Invoices",
    description: "Create, manage, and track customer invoices",
    module: "finance",
    category: "pages",
    route: "/finance/invoices",
    keywords: ["invoice", "invoices", "billing", "receivables", "finance"],
    requiredPermissions: ["invoices.view", "finance.view"],
  },
  {
    id: "nav-finance-expenses",
    title: "Expenses",
    description: "Submit, review, and approve company expenses",
    module: "finance",
    category: "pages",
    route: "/finance/expenses",
    keywords: ["expense", "expenses", "spending", "reimbursement", "finance"],
    requiredPermissions: ["expenses.view", "finance.view"],
  },
  {
    id: "nav-payment-dashboard",
    title: "Payment Dashboard",
    description: "Payment collections, settlement status, and gateway overview",
    module: "finance",
    category: "pages",
    route: "/payment/dashboard",
    keywords: ["payment", "payments", "collection", "settlement", "gateway", "razorpay"],
    requiredPermissions: ["finance.view", "invoices.view"],
  },
  {
    id: "nav-payment-history",
    title: "Payment History",
    description: "Historical log of all transactions and payment attempts",
    module: "finance",
    category: "features",
    route: "/payment/history",
    keywords: ["payment history", "transactions", "receipts", "razorpay"],
    requiredPermissions: ["finance.view", "invoices.view"],
  },
  {
    id: "nav-payment-analytics",
    title: "Payment Analytics",
    description: "Trends, success rates, and collection breakdowns",
    module: "finance",
    category: "features",
    route: "/payment/analytics",
    keywords: ["payment analytics", "collection metrics", "finance"],
    requiredPermissions: ["finance.view", "analytics.view"],
  },
  {
    id: "nav-payment-health",
    title: "Payment Health",
    description: "Monitor gateway errors, webhook status, and reconciliation",
    module: "finance",
    category: "features",
    route: "/payment/health",
    keywords: ["payment health", "reconciliation", "webhook health", "razorpay"],
    requiredPermissions: ["finance.view"],
  },

  // ── Projects, Tasks, Workspace & Docs ──
  {
    id: "nav-projects",
    title: "Projects",
    description: "Track project milestones, owners, and delivery status",
    module: "projects",
    category: "pages",
    route: "/projects",
    keywords: ["project", "projects", "milestone", "delivery"],
    requiredPermissions: ["projects.view"],
  },
  {
    id: "nav-tasks",
    title: "Tasks",
    description: "My tasks, team board, priorities, and due dates",
    module: "projects",
    category: "pages",
    route: "/tasks",
    keywords: ["task", "tasks", "todo", "board", "kanban", "my tasks"],
    requiredPermissions: ["tasks.view"],
  },
  {
    id: "nav-workspace",
    title: "Workspace",
    description: "Collaborative wiki pages, databases, and project hubs",
    module: "workspace",
    category: "pages",
    route: "/workspace",
    keywords: ["workspace", "wiki", "notion", "pages", "hub"],
    requiredPermissions: [],
  },
  {
    id: "nav-workspace-databases",
    title: "Workspace Databases",
    description: "Structured tables and custom views inside Workspace",
    module: "workspace",
    category: "features",
    route: "/workspace/databases",
    keywords: ["database", "databases", "table", "workspace"],
    requiredPermissions: [],
  },
  {
    id: "nav-workspace-files",
    title: "Workspace Files",
    description: "Files attached across Workspace pages and projects",
    module: "workspace",
    category: "features",
    route: "/workspace/files",
    keywords: ["files", "attachments", "workspace files", "uploads"],
    requiredPermissions: [],
  },
  {
    id: "nav-workspace-trash",
    title: "Workspace Trash",
    description: "Restore or permanently delete archived Workspace pages",
    module: "workspace",
    category: "features",
    route: "/workspace/trash",
    keywords: ["trash", "archived", "deleted pages", "restore"],
    requiredPermissions: [],
  },
  {
    id: "nav-documents",
    title: "Documents",
    description: "Organization documents, uploads, and linked files",
    module: "workspace",
    category: "pages",
    route: "/documents",
    keywords: ["document", "documents", "docs", "files", "pdf", "upload"],
    requiredPermissions: ["documents.view", "projects.view", "tasks.view"],
  },
  {
    id: "nav-knowledge-base",
    title: "Knowledge Base",
    description: "Internal SOPs, articles, guides, and FAQs",
    module: "workspace",
    category: "pages",
    route: "/knowledge-base",
    keywords: ["knowledge", "knowledge base", "kb", "sop", "articles", "help", "docs"],
    requiredPermissions: ["knowledge.view"],
  },
  {
    id: "nav-notes",
    title: "Personal Notes",
    description: "Your private quick notes and scratchpad",
    module: "workspace",
    category: "pages",
    route: "/notes",
    keywords: ["note", "notes", "scratchpad", "memo", "personal"],
    requiredPermissions: [],
  },

  // ── HR & Team ──
  {
    id: "nav-hr",
    title: "HR Overview",
    description: "Human resources dashboard and workforce summary",
    module: "hr",
    category: "pages",
    route: "/hr",
    keywords: ["hr", "human resources", "people", "workforce"],
    requiredPermissions: ["employees.view", "hr.view"],
  },
  {
    id: "nav-hr-employees",
    title: "Employees",
    description: "Employee directory, departments, and profiles",
    module: "hr",
    category: "pages",
    route: "/hr/employees",
    keywords: ["employee", "employees", "staff", "hr", "directory"],
    requiredPermissions: ["employees.view"],
  },
  {
    id: "nav-hr-attendance",
    title: "Attendance & Shifts",
    description: "Daily check-ins, attendance tracking, and shift schedules",
    module: "hr",
    category: "pages",
    route: "/hr/attendance",
    keywords: ["attendance", "shift", "shifts", "check in", "hr", "schedule"],
    requiredPermissions: ["attendance.view", "shifts.view", "employees.view"],
  },
  {
    id: "nav-hr-leaves",
    title: "Leave Requests",
    description: "Apply for leave and review team leave approvals",
    module: "hr",
    category: "pages",
    route: "/hr/leaves",
    keywords: ["leave", "leaves", "pto", "time off", "vacation", "hr"],
    requiredPermissions: ["leaves.view"],
  },
  {
    id: "nav-hr-payroll",
    title: "Payroll & Payslips",
    description: "Payroll management and employee payslips",
    module: "hr",
    category: "pages",
    route: "/hr/payroll",
    keywords: ["payroll", "payslip", "payslips", "salary", "hr"],
    requiredPermissions: ["payslips.view"],
  },
  {
    id: "nav-team",
    title: "Team Directory",
    description: "Organization members and roles",
    module: "admin",
    category: "pages",
    route: "/team",
    keywords: ["team", "members", "users", "colleagues", "directory"],
    requiredPermissions: ["users.view"],
  },

  // ── Communications ──
  {
    id: "nav-communications",
    title: "Communication Hub",
    description: "Unified inbox across channels, email, calls, and chats",
    module: "communications",
    category: "pages",
    route: "/communications",
    keywords: ["communication", "communications", "inbox", "hub", "comms"],
    requiredPermissions: ["communication.access", "messages.access"],
  },
  {
    id: "nav-messages",
    title: "Messages & Connect",
    description: "Internal channels, direct messages, and threads",
    module: "communications",
    category: "pages",
    route: "/messages",
    keywords: ["message", "messages", "chat", "dm", "connect", "channels"],
    requiredPermissions: ["communication.access", "messages.access"],
  },
  {
    id: "nav-email",
    title: "Email",
    description: "Send, sync, and manage emails",
    module: "communications",
    category: "pages",
    route: "/email",
    keywords: ["email", "mail", "gmail", "inbox", "sent", "outreach"],
    requiredPermissions: ["email.access"],
  },
  {
    id: "nav-whatsapp",
    title: "WhatsApp Inbox",
    description: "WhatsApp Cloud API conversations, templates, and broadcasts",
    module: "communications",
    category: "integrations",
    route: "/whatsapp",
    keywords: ["whatsapp", "wa", "meta whatsapp", "broadcast", "templates", "chat"],
    requiredPermissions: ["whatsapp.access"],
  },
  {
    id: "nav-calls",
    title: "Calls",
    description: "Call logs, recordings, outcomes, and AI transcripts",
    module: "communications",
    category: "pages",
    route: "/calls",
    keywords: ["call", "calls", "phone", "dialer", "transcript", "recording"],
    requiredPermissions: ["calls.access"],
  },
  {
    id: "nav-meetings",
    title: "Meetings",
    description: "Scheduled meetings, prep briefs, and AI intelligence",
    module: "communications",
    category: "pages",
    route: "/meetings",
    keywords: ["meeting", "meetings", "zoom", "google meet", "video", "summary"],
    requiredPermissions: ["meetings.access"],
  },
  {
    id: "nav-calendar",
    title: "Calendar",
    description: "View and schedule meetings, tasks, and events",
    module: "communications",
    category: "pages",
    route: "/calendar",
    keywords: ["calendar", "schedule", "events", "appointments"],
    requiredPermissions: ["meetings.access"],
  },
  {
    id: "nav-notifications",
    title: "Notifications",
    description: "All system, CRM, Finance, and team alerts",
    module: "communications",
    category: "pages",
    route: "/notifications",
    keywords: ["notification", "notifications", "alerts", "bell", "updates"],
    requiredPermissions: [],
  },
  {
    id: "nav-support",
    title: "Support",
    description: "Customer support workspace and tickets",
    module: "communications",
    category: "pages",
    route: "/support",
    keywords: ["support", "help", "tickets", "helpdesk"],
    requiredPermissions: [],
  },

  // ── Marketing ──
  {
    id: "nav-marketing",
    title: "Marketing Suite",
    description: "Campaigns, analytics, Meta Ads, social drafts, and AI Studio",
    module: "marketing",
    category: "pages",
    route: "/marketing",
    keywords: ["marketing", "campaign", "campaigns", "meta ads", "ads", "social", "ai studio"],
    requiredPermissions: ["marketing.view", "campaigns.view"],
  },

  // ── Integrations ──
  {
    id: "nav-integrations",
    title: "Integrations Marketplace",
    description: "Connect and monitor Slack, Razorpay, Zoho, WhatsApp, and APIs",
    module: "integrations",
    category: "integrations",
    route: "/integrations",
    keywords: ["integration", "integrations", "marketplace", "connect", "apps", "webhooks", "sync"],
    requiredPermissions: ["integrations.view"],
  },
  {
    id: "nav-integration-razorpay",
    title: "Razorpay Integration",
    description: "Manage Razorpay connection, payment links, orders, refunds, and sync history",
    module: "integrations",
    category: "integrations",
    route: "/integrations/razorpay",
    keywords: ["razorpay", "rzp", "payment gateway", "payments", "orders", "refunds", "integration", "checkout"],
    requiredPermissions: ["integrations.view"],
  },
  {
    id: "nav-integration-slack",
    title: "Slack Integration",
    description: "Connect Slack workspace, auto-select default channel, manage notifications & slash commands",
    module: "integrations",
    category: "integrations",
    route: "/integrations/slack",
    keywords: ["slack", "workspace", "channel", "notifications", "slash command", "bot", "integration", "alerts"],
    requiredPermissions: ["integrations.view"],
  },
  {
    id: "nav-integration-zoho",
    title: "Zoho CRM Integration",
    description: "Manage Zoho OAuth connection, bidirectional sync, and mapped CRM records",
    module: "integrations",
    category: "integrations",
    route: "/integrations/zoho",
    keywords: ["zoho", "zoho crm", "sync", "bidirectional", "oauth", "integration"],
    requiredPermissions: ["integrations.view"],
  },

  // ── Automation & AI ──
  {
    id: "nav-automation",
    title: "Automation Workflows",
    description: "Create and manage automated triggers, reminders, and actions",
    module: "automation",
    category: "automation",
    route: "/automation",
    keywords: ["automation", "workflow", "workflows", "rules", "trigger", "action"],
    requiredPermissions: ["automation.view", "automation.manage"],
  },
  {
    id: "nav-workflow-drafts",
    title: "Workflow Drafts",
    description: "Review AI-suggested workflow drafts before activation",
    module: "automation",
    category: "automation",
    route: "/workflows/drafts",
    keywords: ["workflow draft", "drafts", "automation", "review"],
    requiredPermissions: ["automation.view", "automation.manage"],
  },
  {
    id: "nav-agents",
    title: "AI Agents",
    description: "Configure and monitor Zyoris AI agents",
    module: "automation",
    category: "automation",
    route: "/agents",
    keywords: ["agent", "agents", "ai", "bot", "copilot", "automation"],
    requiredPermissions: ["ai_copilot.access"],
  },
  {
    id: "nav-ai-insights",
    title: "AI Insights",
    description: "AI analysis sessions, forecasts, and recommendations",
    module: "automation",
    category: "automation",
    route: "/ai-insights",
    keywords: ["ai", "insights", "analysis", "forecast", "ziibot", "proposals"],
    requiredPermissions: ["ai_copilot.access"],
  },
  {
    id: "nav-approvals",
    title: "Agent Approvals",
    description: "Review and approve pending AI agent actions",
    module: "automation",
    category: "automation",
    route: "/approvals",
    keywords: ["approval", "approvals", "agent approvals", "review", "ai"],
    requiredPermissions: [],
    adminOnly: true,
  },
  {
    id: "nav-executions",
    title: "Executions Ledger",
    description: "Inspect agent and workflow execution history",
    module: "automation",
    category: "automation",
    route: "/executions",
    keywords: ["execution", "executions", "runs", "ledger", "logs", "ai"],
    requiredPermissions: [],
    adminOnly: true,
  },
  {
    id: "nav-memory",
    title: "Agent Memory",
    description: "Inspect stored AI agent memory entries",
    module: "automation",
    category: "automation",
    route: "/memory",
    keywords: ["memory", "agent memory", "ai"],
    requiredPermissions: [],
    adminOnly: true,
  },
  {
    id: "nav-data-quality",
    title: "Data Quality",
    description: "Review duplicate, missing, or conflicting CRM records",
    module: "automation",
    category: "features",
    route: "/data-quality",
    keywords: ["data quality", "duplicates", "cleanup", "hygiene", "issues"],
    requiredPermissions: ["crm.view"],
  },
  {
    id: "nav-tools",
    title: "Tools & Policies",
    description: "Manage AI tool definitions and safety policies",
    module: "automation",
    category: "automation",
    route: "/tools",
    keywords: ["tools", "tool policy", "ai tools", "policies"],
    requiredPermissions: [],
    adminOnly: true,
  },

  // ── Admin, RBAC & Settings ──
  {
    id: "nav-settings",
    title: "Settings",
    description: "Organization profile, preferences, and general settings",
    module: "admin",
    category: "pages",
    route: "/settings",
    keywords: ["settings", "preferences", "config", "configuration", "organization", "profile"],
    requiredPermissions: ["settings.manage", "settings.view"],
  },
  {
    id: "nav-settings-templates",
    title: "Email & Message Templates",
    description: "Manage reusable email and communication templates",
    module: "admin",
    category: "features",
    route: "/settings/templates",
    keywords: ["templates", "email templates", "settings", "slack", "whatsapp"],
    requiredPermissions: ["settings.manage", "email.access"],
  },
  {
    id: "nav-admin",
    title: "Admin Console",
    description: "System administration, security, and organization management",
    module: "admin",
    category: "pages",
    route: "/admin",
    keywords: ["admin", "administration", "console", "system"],
    requiredPermissions: [],
    adminOnly: true,
  },
  {
    id: "nav-admin-audit",
    title: "Audit Log",
    description: "Track security, RBAC, and business action history",
    module: "admin",
    category: "features",
    route: "/admin/audit",
    keywords: ["audit", "audit log", "history", "security", "compliance"],
    requiredPermissions: ["audit.view"],
  },
  {
    id: "nav-admin-rbac",
    title: "RBAC & Roles",
    description: "Manage roles, permission matrix, and user role assignments",
    module: "admin",
    category: "features",
    route: "/admin/rbac",
    keywords: ["rbac", "roles", "permissions", "access control", "security", "admin"],
    requiredPermissions: ["roles.view"],
  },
  {
    id: "nav-admin-permission-matrix",
    title: "Permission Matrix",
    description: "Compare granted permissions across all roles",
    module: "admin",
    category: "features",
    route: "/admin/permission-matrix",
    keywords: ["permission matrix", "permissions", "roles", "rbac"],
    requiredPermissions: ["roles.view"],
  },
];

export interface NavSearchAccessContext {
  isAdmin: boolean;
  hasAnyPermission: (perms: readonly string[]) => boolean;
}

export interface NavSearchMatch {
  entry: PlatformNavEntry;
  score: number;
}

function normalizeSingularPlural(term: string): string[] {
  const lower = term.toLowerCase().trim();
  const out = new Set<string>([lower]);
  if (lower.length >= 4 && lower.endsWith("ies")) {
    out.add(lower.slice(0, -3) + "y");
  } else if (lower.length >= 4 && lower.endsWith("es")) {
    out.add(lower.slice(0, -2));
    out.add(lower.slice(0, -1));
  } else if (lower.length >= 4 && lower.endsWith("s") && !lower.endsWith("ss")) {
    out.add(lower.slice(0, -1));
  } else if (lower.length >= 3 && !lower.endsWith("s")) {
    out.add(`${lower}s`);
  }
  return Array.from(out);
}

/**
 * Permission-aware client-side search across verified Zyoris pages, features,
 * settings, and integrations. Works instantaneously even when backend record search is unavailable.
 */
export function searchPlatformNavigation(
  rawQuery: string,
  access: NavSearchAccessContext,
  options?: { moduleFilter?: SearchModule | "ALL"; limit?: number }
): NavSearchMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];

  const qVariants = normalizeSingularPlural(q);
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const moduleFilter = options?.moduleFilter ?? "ALL";
  const maxResults = options?.limit ?? 12;

  const matches: NavSearchMatch[] = [];

  for (const entry of PLATFORM_NAVIGATION_REGISTRY) {
    if (moduleFilter !== "ALL" && entry.module !== moduleFilter) continue;
    if (entry.adminOnly && !access.isAdmin) continue;
    if (
      entry.requiredPermissions.length > 0 &&
      !access.isAdmin &&
      !access.hasAnyPermission(entry.requiredPermissions)
    ) {
      continue;
    }

    const title = entry.title.toLowerCase();
    const desc = entry.description.toLowerCase();
    const kwList = entry.keywords.map((k) => k.toLowerCase());

    let score = 0;

    if (qVariants.some((v) => title === v)) {
      score = 120;
    } else if (qVariants.some((v) => title.startsWith(v))) {
      score = 105;
    } else if (qVariants.some((v) => kwList.includes(v))) {
      score = 98;
    } else if (qVariants.some((v) => title.includes(v))) {
      score = 90;
    } else if (qVariants.some((v) => kwList.some((k) => k.includes(v)))) {
      score = 80;
    } else if (qVariants.some((v) => desc.includes(v))) {
      score = 65;
    } else if (tokens.length > 1) {
      const haystack = `${title} ${desc} ${kwList.join(" ")}`;
      const matchedTokens = tokens.filter((t) =>
        normalizeSingularPlural(t).some((v) => haystack.includes(v))
      );
      if (matchedTokens.length === tokens.length) {
        score = 72;
      } else if (matchedTokens.length > 0) {
        score = Math.round(45 * (matchedTokens.length / tokens.length));
      }
    }

    if (score > 0) {
      matches.push({ entry, score });
    }
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.title.localeCompare(b.entry.title);
  });

  return matches.slice(0, maxResults);
}
