import type { SyncedIntegrationRecord } from "@/lib/api/integrationsApi";

export type ZohoTabKey = "accounts" | "contacts" | "leads" | "deals";

export const ZOHO_SYNC_ENTITY_ORDER: readonly ZohoTabKey[] = [
  "accounts",
  "contacts",
  "leads",
  "deals",
] as const;

export const ZOHO_SUPPORTED_DATA_CENTERS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "United States (.com)", value: "com" },
  { label: "Europe (.eu)", value: "eu" },
  { label: "India (.in)", value: "in" },
  { label: "Australia (.com.au)", value: "com.au" },
  { label: "Japan (.jp)", value: "jp" },
  { label: "United Kingdom (.uk)", value: "uk" },
  { label: "Canada (.ca)", value: "ca" },
  { label: "Saudi Arabia (.sa)", value: "sa" },
  { label: "China (.com.cn)", value: "com.cn" },
];

export interface ZohoAccountRow {
  id: string;
  accountId: string;
  name: string;
  website: string;
  industry: string;
  phone: string;
  employees: string;
  location: string;
  description: string;
  modifiedAt: string | null;
}

export interface ZohoContactRow {
  id: string;
  contactId: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  companyExternalId: string | null;
  companyName: string | null;
  location: string;
  modifiedAt: string | null;
}

export interface ZohoLeadRow {
  id: string;
  leadId: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  designation: string;
  status: string;
  location: string;
  modifiedAt: string | null;
}

export interface ZohoDealRow {
  id: string;
  dealId: string;
  name: string;
  amount: number;
  currency: string;
  stage: string;
  closeDate: string | null;
  companyExternalId: string | null;
  companyName: string | null;
  contactExternalId: string | null;
  contactName: string | null;
  modifiedAt: string | null;
}

function extractLookupInfo(rawLookup: unknown): { id: string | null; name: string | null } {
  if (!rawLookup) return { id: null, name: null };
  if (typeof rawLookup === "string" && rawLookup.trim()) {
    return { id: rawLookup.trim(), name: null };
  }
  if (typeof rawLookup === "object" && !Array.isArray(rawLookup)) {
    const obj = rawLookup as Record<string, unknown>;
    const id = obj.id !== undefined && obj.id !== null && String(obj.id).trim() ? String(obj.id).trim() : null;
    const name = obj.name !== undefined && obj.name !== null && String(obj.name).trim() ? String(obj.name).trim() : null;
    return { id, name };
  }
  return { id: null, name: null };
}

function formatLocation(...parts: unknown[]): string {
  const cleaned = parts
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned.join(", ") : "—";
}

function resolveZohoTimestamp(record: SyncedIntegrationRecord): string | null {
  if (record.externalUpdatedAt) return record.externalUpdatedAt;
  const mod = record.rawPayload?.Modified_Time;
  if (typeof mod === "string" && mod.trim()) return mod;
  return record.syncedAt || record.createdAt || null;
}

export function formatZohoDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatZohoAmount(amount: number | null | undefined, currency = "INR"): string {
  const numeric = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  const code = (currency || "INR").trim().toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${code} ${numeric.toFixed(2)}`;
  }
}

export function mapZohoAccountRow(record: SyncedIntegrationRecord): ZohoAccountRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  return {
    id: record.id,
    accountId: String(raw.id || record.externalId || "—"),
    name: String(raw.Account_Name || norm.name || "—"),
    website: String(raw.Website || norm.website || "—"),
    industry: String(raw.Industry || norm.industry || "—"),
    phone: String(raw.Phone || norm.phone || "—"),
    employees:
      raw.Employees !== undefined && raw.Employees !== null
        ? String(raw.Employees)
        : norm.companySize
          ? String(norm.companySize)
          : "—",
    location: formatLocation(
      raw.Billing_City ?? norm.city,
      raw.Billing_State ?? norm.state,
      raw.Billing_Country ?? norm.country,
    ),
    description: String(raw.Description || norm.description || "—"),
    modifiedAt: resolveZohoTimestamp(record),
  };
}

export function mapZohoContactRow(record: SyncedIntegrationRecord): ZohoContactRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  const lookup = extractLookupInfo(raw.Account_Name);
  const fullName =
    String(
      norm.name ||
        raw.Full_Name ||
        [raw.First_Name, raw.Last_Name].filter(Boolean).join(" ") ||
        raw.Email ||
        "—",
    );
  return {
    id: record.id,
    contactId: String(raw.id || record.externalId || "—"),
    name: fullName,
    email: String(raw.Email || norm.email || "—"),
    phone: String(raw.Phone || norm.phone || "—"),
    title: String(raw.Title || norm.jobTitle || "—"),
    companyExternalId: (norm.companyExternalId ? String(norm.companyExternalId) : null) || lookup.id,
    companyName: lookup.name,
    location: formatLocation(
      raw.Mailing_City ?? norm.city,
      raw.Mailing_State ?? norm.state,
      raw.Mailing_Country ?? norm.country,
    ),
    modifiedAt: resolveZohoTimestamp(record),
  };
}

export function mapZohoLeadRow(record: SyncedIntegrationRecord): ZohoLeadRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  const fullName =
    String(
      norm.name ||
        raw.Full_Name ||
        [raw.First_Name, raw.Last_Name].filter(Boolean).join(" ") ||
        raw.Email ||
        "—",
    );
  return {
    id: record.id,
    leadId: String(raw.id || record.externalId || "—"),
    name: fullName,
    email: String(raw.Email || norm.email || "—"),
    phone: String(raw.Phone || norm.phone || "—"),
    company: String(raw.Company || norm.company || "—"),
    designation: String(raw.Designation || norm.jobTitle || "—"),
    status: String(raw.Lead_Status || "SYNCED").toUpperCase(),
    location: formatLocation(
      raw.City ?? norm.city,
      raw.State ?? norm.state,
      raw.Country ?? norm.country,
    ),
    modifiedAt: resolveZohoTimestamp(record),
  };
}

export function mapZohoDealRow(record: SyncedIntegrationRecord): ZohoDealRow {
  const raw = record.rawPayload || {};
  const norm = record.normalizedData || {};
  const accLookup = extractLookupInfo(raw.Account_Name);
  const conLookup = extractLookupInfo(raw.Contact_Name);
  return {
    id: record.id,
    dealId: String(raw.id || record.externalId || "—"),
    name: String(raw.Deal_Name || norm.name || "—"),
    amount: Number(raw.Amount ?? norm.amount ?? 0) || 0,
    currency: String(raw.Currency || norm.currency || "INR").toUpperCase(),
    stage: String(raw.Stage || norm.stage || "NEW").toUpperCase(),
    closeDate: (raw.Closing_Date || norm.closeDate || null) as string | null,
    companyExternalId: (norm.companyExternalId ? String(norm.companyExternalId) : null) || accLookup.id,
    companyName: accLookup.name,
    contactExternalId: (norm.contactExternalId ? String(norm.contactExternalId) : null) || conLookup.id,
    contactName: conLookup.name,
    modifiedAt: resolveZohoTimestamp(record),
  };
}
