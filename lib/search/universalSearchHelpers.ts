export type SearchModule =
  | "crm"
  | "finance"
  | "projects"
  | "hr"
  | "workspace"
  | "communications"
  | "marketing"
  | "integrations"
  | "automation"
  | "admin";

export type SearchEntityType =
  | "lead"
  | "contact"
  | "company"
  | "customer"
  | "deal"
  | "pipeline"
  | "lead_note"
  | "deal_note"
  | "invoice"
  | "payment"
  | "expense"
  | "quote"
  | "product"
  | "legal_entity"
  | "account"
  | "project"
  | "task"
  | "task_comment"
  | "employee"
  | "leave_request"
  | "shift"
  | "workspace_page"
  | "workspace_block"
  | "workspace_database"
  | "knowledge"
  | "note"
  | "document"
  | "channel"
  | "message"
  | "email"
  | "whatsapp_conversation"
  | "whatsapp_message"
  | "call"
  | "meeting"
  | "campaign"
  | "campaign_template"
  | "social_post_draft"
  | "integration"
  | "synced_record"
  | "workflow"
  | "agent"
  | "user"
  | "audit_log"
  | "reminder"
  | "lead_followup"
  | "email_template"
  | "whatsapp_template"
  | "notification";

export interface SearchResultItem {
  id: string;
  entityType: SearchEntityType;
  module: SearchModule;
  title: string;
  subtitle: string | null;
  snippet: string | null;
  matchedField: string;
  route: string;
  score: number;
}

export interface SearchProviderStatus {
  entityType: SearchEntityType;
  module: SearchModule;
  status: "ok" | "timeout" | "error";
  count: number;
  tookMs: number;
}

export interface UniversalSearchData {
  query: string;
  results: SearchResultItem[];
  groups: Partial<Record<SearchModule, number>>;
  total: number;
  totalMatchedBeforeLimit: number;
  tookMs: number;
  providers: {
    executed: number;
    succeeded: number;
    failed: number;
    timedOut: number;
    statuses: SearchProviderStatus[];
  };
}

export interface UniversalSearchApiResponse {
  success: boolean;
  data: UniversalSearchData;
}

export interface UniversalSearchParams {
  q: string;
  modules?: SearchModule[];
  types?: SearchEntityType[];
  limit?: number;
  perTypeLimit?: number;
}

export const MODULE_ORDER: readonly SearchModule[] = [
  "crm",
  "finance",
  "projects",
  "hr",
  "workspace",
  "communications",
  "marketing",
  "integrations",
  "automation",
  "admin",
];

export const MODULE_LABELS: Record<SearchModule, string> = {
  crm: "CRM",
  finance: "Finance",
  projects: "Projects",
  hr: "HR",
  workspace: "Workspace",
  communications: "Communications",
  marketing: "Marketing",
  integrations: "Integrations",
  automation: "Automation & AI",
  admin: "Admin",
};

export const ENTITY_LABELS: Record<SearchEntityType, string> = {
  lead: "Lead",
  contact: "Contact",
  company: "Company",
  customer: "Customer",
  deal: "Deal",
  pipeline: "Pipeline",
  lead_note: "Lead Note",
  deal_note: "Deal Note",
  invoice: "Invoice",
  payment: "Payment",
  expense: "Expense",
  quote: "Quote",
  product: "Product",
  legal_entity: "Legal Entity",
  account: "GL Account",
  project: "Project",
  task: "Task",
  task_comment: "Task Comment",
  employee: "Employee",
  leave_request: "Leave Request",
  shift: "Shift",
  workspace_page: "Workspace Page",
  workspace_block: "Page Content",
  workspace_database: "Database",
  knowledge: "Knowledge Base",
  note: "Personal Note",
  document: "Document",
  channel: "Channel",
  message: "Message",
  email: "Email",
  whatsapp_conversation: "WhatsApp Chat",
  whatsapp_message: "WhatsApp Message",
  call: "Call",
  meeting: "Meeting",
  campaign: "Campaign",
  campaign_template: "Campaign Template",
  social_post_draft: "Social Draft",
  integration: "Integration",
  synced_record: "Synced Record",
  workflow: "Workflow",
  agent: "AI Agent",
  user: "Team Member",
  audit_log: "Audit Log",
  reminder: "Reminder",
  lead_followup: "Lead Follow-up",
  email_template: "Email Template",
  whatsapp_template: "WhatsApp Template",
  notification: "Notification",
};

export function mapRecordModuleToCategory(
  module: SearchModule
): "records" | "communications" | "documents" | "integrations" | "automation" {
  switch (module) {
    case "communications":
      return "communications";
    case "workspace":
      return "documents";
    case "integrations":
      return "integrations";
    case "automation":
      return "automation";
    default:
      return "records";
  }
}

const ALLOWED_ROUTE_PREFIXES = [
  "/dashboard",
  "/ceo",
  "/cfo",
  "/operations",
  "/revops",
  "/analytics",
  "/reports",
  "/leads",
  "/contacts",
  "/companies",
  "/customers",
  "/deals",
  "/activities",
  "/finance",
  "/payment",
  "/projects",
  "/tasks",
  "/hr",
  "/workspace",
  "/knowledge-base",
  "/notes",
  "/documents",
  "/communications",
  "/connect",
  "/messages",
  "/email",
  "/whatsapp",
  "/calls",
  "/meetings",
  "/calendar",
  "/notifications",
  "/support",
  "/marketing",
  "/integrations",
  "/automation",
  "/workflows",
  "/agents",
  "/ai-insights",
  "/approvals",
  "/executions",
  "/memory",
  "/data-quality",
  "/tools",
  "/settings",
  "/team",
  "/admin",
  "/sales",
];

/**
 * Validates that a backend-provided route is a safe internal dashboard path.
 * Blocks protocol-relative URLs, external origins, javascript:/data: schemes, and unknown prefixes.
 */
export function isSafeInternalRoute(route: string | null | undefined): boolean {
  if (!route || typeof route !== "string") return false;
  const trimmed = route.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return false;
  if (trimmed.includes("\\") || /[\u0000-\u001f]/.test(trimmed)) return false;
  const pathname = trimmed.split(/[?#]/)[0];
  if (pathname.includes(":")) return false;
  return ALLOWED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function groupResultsByModule(
  results: SearchResultItem[]
): Array<{ module: SearchModule; label: string; items: SearchResultItem[] }> {
  const map = new Map<SearchModule, SearchResultItem[]>();
  for (const item of results) {
    const existing = map.get(item.module);
    if (existing) existing.push(item);
    else map.set(item.module, [item]);
  }
  return MODULE_ORDER.filter((mod) => map.has(mod)).map((mod) => ({
    module: mod,
    label: MODULE_LABELS[mod] || mod,
    items: map.get(mod) || [],
  }));
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/**
 * Splits text safely into matched and non-matched segments for React <mark> rendering
 * (never uses dangerouslySetInnerHTML).
 */
export function findHighlightParts(text: string, query: string): HighlightPart[] {
  const q = query.trim();
  if (!text || q.length < 2) return [{ text, match: false }];

  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: HighlightPart[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQ, cursor);
    if (idx === -1) {
      parts.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      parts.push({ text: text.slice(cursor, idx), match: false });
    }
    parts.push({ text: text.slice(idx, idx + q.length), match: true });
    cursor = idx + q.length;
  }

  return parts.length > 0 ? parts : [{ text, match: false }];
}
