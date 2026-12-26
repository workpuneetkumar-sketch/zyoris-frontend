// lib/api/marketingApi.ts

import api from "@/lib/api/api"; // Pre‑configured Axios instance
import { AxiosResponse } from "axios";

// ── Types ────────────────────────────────────────────────

export type CampaignChannel = "Facebook" | "Google Ads" | "LinkedIn" | "Twitter" | "Email" | "Other";
export type CampaignStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED";

export interface Campaign {
  id: string;
  organizationId: string;
  name: string;
  budget: number;
  spent?: number;
  channel: CampaignChannel;
  startDate: string;
  endDate: string;
  status: CampaignStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCampaignPayload {
  name: string;
  budget: number;
  channel: CampaignChannel;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: CampaignStatus;
}

export type UpdateCampaignPayload = Partial<CreateCampaignPayload>;

export interface PerformanceData {
  date?: string;
  campaignId?: string;
  campaignName?: string;
  spend?: number;
  spent?: number;
  budget?: number;
  remaining?: number;
  leads?: number;
  qualifiedLeads?: number;
  conversions?: number;
  revenue?: number;
}

export interface MarketingSettingsData {
  currency: string;
  maxCampaignBudget: number | null;
  maxDailyBudget: number | null;
  updatedAt?: string;
}

export interface MarketingIntegrationStatusItem {
  provider: string;
  state: string;
  canManage: boolean;
  integrationId?: string | null;
  adAccountName?: string | null;
  selectedAdAccountId?: string | null;
  errorMessage?: string | null;
}

export interface MarketingContextData {
  userId?: string;
  organizationId?: string;
  role?: string;
  permissions?: string[];
  capabilities: Record<string, boolean>;
  settings: MarketingSettingsData;
  connections?: MarketingConnection[];
  platforms?: MarketingIntegrationStatusItem[];
  integrations?: MarketingIntegrationStatusItem[];
}

export interface MarketingSpendEntry {
  id: string;
  date: string;
  amount: number;
  currency: string;
  channel: string;
  campaignId?: string | null;
  campaignName?: string | null;
  sourceSystem?: string;
  createdAt?: string;
}

export interface MarketingSpendResponse {
  success?: boolean;
  data: MarketingSpendEntry[];
  summary?: {
    totalsByCurrency?: Record<string, number>;
    totals?: MarketingSpendCurrencyTotal[];
  };
  meta?: MarketingListMeta;
}

export interface MarketingAuditEntry {
  id: string;
  action: string;
  entityType?: string;
  entityId?: string;
  actorName?: string | null;
  actorEmail?: string | null;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

// ── Helper ──────────────────────────────────────────────

function extractData<T>(res: AxiosResponse<any>): T {
  if (res.data?.data) return res.data.data as T;
  return res.data as T;
}

// ── API Methods ─────────────────────────────────────────

export async function getCampaigns(): Promise<Campaign[]> {
  const res = await api.get("/marketing/campaigns");
  const data = extractData<Campaign[]>(res);
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && 'campaigns' in data) {
    return (data as any).campaigns;
  }
  return [];
}

export async function getCampaignById(id: string): Promise<Campaign> {
  const res = await api.get(`/marketing/campaigns/${id}`);
  return extractData<Campaign>(res);
}

export async function createCampaign(payload: CreateCampaignPayload): Promise<Campaign> {
  const res = await api.post("/marketing/campaigns/create", payload);
  return extractData<Campaign>(res);
}

export async function updateCampaign(
  id: string,
  payload: UpdateCampaignPayload
): Promise<Campaign> {
  const res = await api.patch(`/marketing/campaigns/${id}`, payload);
  return extractData<Campaign>(res);
}

export async function deleteCampaign(id: string): Promise<void> {
  await api.delete(`/marketing/campaigns/${id}`);
}

export async function getCampaignPerformance(id: string): Promise<PerformanceData[]> {
  const res = await api.get(`/marketing/campaigns/${id}/performance`);
  const data = extractData<PerformanceData | PerformanceData[]>(res);
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    if ("performance" in data && Array.isArray((data as { performance?: unknown }).performance)) {
      return (data as { performance: PerformanceData[] }).performance;
    }
    return [data as PerformanceData];
  }
  return [];
}

// ── Verified Marketing Context, Spend, Leads & Conversions ──

export type MarketingConnectionState =
  | "CONNECTED"
  | "EXPIRING_SOON"
  | "REAUTH_REQUIRED"
  | "ERROR"
  | "PAUSED"
  | "DISCONNECTED"
  | "NOT_CONNECTED";

export interface MarketingConnection {
  provider: string;
  integrationId: string | null;
  name: string | null;
  state: MarketingConnectionState;
  integrationStatus: string | null;
  enabled: boolean;
  canRead: boolean;
  canManage: boolean;
  grantedScopes: string[];
  missingScopes: string[];
  tokenExpiresAt: string | null;
  daysRemaining: number | null;
  reauthReason: string | null;
  lastError: string | null;
  lastSyncedAt: string | null;
  selectedAdAccount?: {
    id: string;
    name: string;
    currency: string;
  } | null;
}

export interface MarketingListMeta {
  state: "READY" | "EMPTY";
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface MarketingSpendCurrencyTotal {
  currency: string;
  amount: number;
  entries: number;
}

export interface MarketingLeadItem {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  contactRedacted: boolean;
  status: string;
  source: string | null;
  attribution?: Record<string, unknown> | null;
  campaign?: {
    id: string;
    name: string;
    channel: string;
  } | null;
  channel: string | null;
  platform: string | null;
  isAttributed: boolean;
  isQualified: boolean;
  isConverted: boolean;
  convertedAt: string | null;
  revenue: number;
  invoicedPaidRevenue: number;
  wonDealRevenue: number;
  wonDeals?: Array<{
    id: string;
    amount: number;
    currency: string;
    closeDate: string | null;
  }>;
  createdAt: string;
}

export interface MarketingLeadsResponse {
  success: boolean;
  data: MarketingLeadItem[];
  summary: {
    leads: number;
    qualified: number;
    converted: number;
    attributed: number;
    unattributed: number;
  };
  meta: MarketingListMeta;
}

export interface MarketingConversionsResponse {
  success: boolean;
  data: MarketingLeadItem[];
  summary: {
    conversions: number;
    revenue: number;
    invoicedPaidRevenue: number;
    wonDealRevenue: number;
  };
  meta: MarketingListMeta;
}

export interface MarketingChannelMetric {
  channel: string;
  campaigns?: number;
  spend?: number;
  currency?: string;
  leads?: number;
  qualified?: number;
  conversions?: number;
  revenue?: number;
}

export async function getMarketingContext(): Promise<MarketingContextData> {
  const res = await api.get("/marketing/context");
  return extractData<MarketingContextData>(res);
}

export async function getMarketingIntegrationsStatus(): Promise<MarketingIntegrationStatusItem[]> {
  const res = await api.get("/marketing/integrations/status");
  const data = extractData<MarketingIntegrationStatusItem[] | { platforms?: MarketingIntegrationStatusItem[] }>(res);
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && Array.isArray(data.platforms)) return data.platforms;
  return [];
}

export async function getMarketingSettings(): Promise<MarketingSettingsData> {
  const res = await api.get("/marketing/settings");
  return extractData<MarketingSettingsData>(res);
}

export async function updateMarketingSettings(payload: {
  currency?: string;
  maxCampaignBudget?: number | null;
  maxDailyBudget?: number | null;
}): Promise<MarketingSettingsData> {
  const res = await api.put("/marketing/settings", payload);
  return extractData<MarketingSettingsData>(res);
}

export async function getMarketingSpend(params?: {
  startDate?: string;
  endDate?: string;
  channel?: string;
  campaignId?: string;
  sourceSystem?: string;
  page?: number;
  limit?: number;
}): Promise<MarketingSpendResponse> {
  const res = await api.get("/marketing/spend", { params });
  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  return {
    success: res.data?.success,
    data: list,
    summary: res.data?.summary ?? res.data?.meta?.summary,
    meta: res.data?.meta,
  };
}

export async function createMarketingSpend(
  payload: {
    date: string;
    amount: number;
    currency?: string;
    channel?: string;
    campaignId?: string;
  },
  idempotencyKey?: string
): Promise<MarketingSpendEntry> {
  const res = await api.post("/marketing/spend", payload, {
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
  return extractData<MarketingSpendEntry>(res);
}

export async function deleteMarketingSpend(id: string): Promise<void> {
  await api.delete(`/marketing/spend/${id}`);
}

export async function getMarketingAudit(limit = 15): Promise<MarketingAuditEntry[]> {
  const res = await api.get("/marketing/audit", { params: { limit } });
  const data = extractData<MarketingAuditEntry[]>(res);
  return Array.isArray(data) ? data : [];
}

export async function getMarketingLeads(params?: {
  startDate?: string;
  endDate?: string;
  campaignId?: string;
  channel?: string;
  platform?: string;
  stage?: "all" | "qualified" | "converted";
  attributed?: "true" | "false";
  page?: number;
  limit?: number;
}): Promise<MarketingLeadsResponse> {
  const res = await api.get("/marketing/leads", { params });
  return res.data as MarketingLeadsResponse;
}

export async function getMarketingConversions(params?: {
  startDate?: string;
  endDate?: string;
  campaignId?: string;
  channel?: string;
  platform?: string;
  attributed?: "true" | "false";
  page?: number;
  limit?: number;
}): Promise<MarketingConversionsResponse> {
  const res = await api.get("/marketing/conversions", { params });
  return res.data as MarketingConversionsResponse;
}

export async function getMarketingChannelAnalytics(): Promise<MarketingChannelMetric[]> {
  const res = await api.get("/marketing/analytics/channels");
  const raw = res.data?.data ?? res.data;
  if (Array.isArray(raw)) return raw as MarketingChannelMetric[];
  if (raw && typeof raw === "object" && Array.isArray((raw as any).channels)) {
    return (raw as any).channels as MarketingChannelMetric[];
  }
  return [];
}

// ── Verified Marketing Context, Spend, Leads & Conversions ──

export type MarketingConnectionState =
  | "CONNECTED"
  | "EXPIRING_SOON"
  | "REAUTH_REQUIRED"
  | "ERROR"
  | "PAUSED"
  | "DISCONNECTED"
  | "NOT_CONNECTED";

export interface MarketingConnection {
  provider: string;
  integrationId: string | null;
  name: string | null;
  state: MarketingConnectionState;
  integrationStatus: string | null;
  enabled: boolean;
  canRead: boolean;
  canManage: boolean;
  grantedScopes: string[];
  missingScopes: string[];
  tokenExpiresAt: string | null;
  daysRemaining: number | null;
  reauthReason: string | null;
  lastError: string | null;
  lastSyncedAt: string | null;
  selectedAdAccount?: {
    id: string;
    name: string;
    currency: string;
  } | null;
}

export interface MarketingSettings {
  currency: string;
  maxCampaignBudget: number | null;
  maxDailyBudget: number | null;
  configured: boolean;
  updatedAt: string | null;
  updatedById: string | null;
}

export interface MarketingContextData {
  userId: string;
  organizationId: string;
  role: string;
  permissions: string[];
  capabilities: Record<string, boolean>;
  connections: MarketingConnection[];
  settings: MarketingSettings;
}

export interface MarketingListMeta {
  state: "READY" | "EMPTY";
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface MarketingSpendItem {
  id: string;
  date: string;
  amount: number;
  currency: string;
  channel: string;
  sourceSystem: string;
  isManual: boolean;
  externalId: string | null;
  campaign?: {
    id: string;
    name: string;
    channel: string;
    status: string;
  } | null;
  campaignName: string | null;
  createdAt: string;
}

export interface MarketingSpendCurrencyTotal {
  currency: string;
  amount: number;
  entries: number;
}

export interface MarketingSpendResponse {
  success: boolean;
  data: MarketingSpendItem[];
  summary: {
    totals: MarketingSpendCurrencyTotal[];
  };
  meta: MarketingListMeta;
}

export interface MarketingLeadItem {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  contactRedacted: boolean;
  status: string;
  source: string | null;
  attribution?: Record<string, unknown> | null;
  campaign?: {
    id: string;
    name: string;
    channel: string;
  } | null;
  channel: string | null;
  platform: string | null;
  isAttributed: boolean;
  isQualified: boolean;
  isConverted: boolean;
  convertedAt: string | null;
  revenue: number;
  invoicedPaidRevenue: number;
  wonDealRevenue: number;
  wonDeals?: Array<{
    id: string;
    amount: number;
    currency: string;
    closeDate: string | null;
  }>;
  createdAt: string;
}

export interface MarketingLeadsResponse {
  success: boolean;
  data: MarketingLeadItem[];
  summary: {
    leads: number;
    qualified: number;
    converted: number;
    attributed: number;
    unattributed: number;
  };
  meta: MarketingListMeta;
}

export interface MarketingConversionsResponse {
  success: boolean;
  data: MarketingLeadItem[];
  summary: {
    conversions: number;
    revenue: number;
    invoicedPaidRevenue: number;
    wonDealRevenue: number;
  };
  meta: MarketingListMeta;
}

export interface MarketingIntegrationsStatusResponse {
  success: boolean;
  data: MarketingConnection[];
  meta?: {
    anyConnected?: boolean;
  };
}

export interface MarketingChannelMetric {
  channel: string;
  campaigns?: number;
  spend?: number;
  currency?: string;
  leads?: number;
  qualified?: number;
  conversions?: number;
  revenue?: number;
}

export async function getMarketingContext(): Promise<MarketingContextData> {
  const res = await api.get("/marketing/context");
  return extractData<MarketingContextData>(res);
}

export async function getMarketingSpend(params?: {
  startDate?: string;
  endDate?: string;
  channel?: string;
  campaignId?: string;
  sourceSystem?: string;
  page?: number;
  limit?: number;
}): Promise<MarketingSpendResponse> {
  const res = await api.get("/marketing/spend", { params });
  return res.data as MarketingSpendResponse;
}

export async function getMarketingLeads(params?: {
  startDate?: string;
  endDate?: string;
  campaignId?: string;
  channel?: string;
  platform?: string;
  stage?: "all" | "qualified" | "converted";
  attributed?: "true" | "false";
  page?: number;
  limit?: number;
}): Promise<MarketingLeadsResponse> {
  const res = await api.get("/marketing/leads", { params });
  return res.data as MarketingLeadsResponse;
}

export async function getMarketingConversions(params?: {
  startDate?: string;
  endDate?: string;
  campaignId?: string;
  channel?: string;
  platform?: string;
  attributed?: "true" | "false";
  page?: number;
  limit?: number;
}): Promise<MarketingConversionsResponse> {
  const res = await api.get("/marketing/conversions", { params });
  return res.data as MarketingConversionsResponse;
}

export async function getMarketingIntegrationsStatus(): Promise<MarketingIntegrationsStatusResponse> {
  const res = await api.get("/marketing/integrations/status");
  return res.data as MarketingIntegrationsStatusResponse;
}

export async function getMarketingChannelAnalytics(): Promise<MarketingChannelMetric[]> {
  const res = await api.get("/marketing/analytics/channels");
  const raw = res.data?.data ?? res.data;
  if (Array.isArray(raw)) return raw as MarketingChannelMetric[];
  if (raw && typeof raw === "object" && Array.isArray((raw as any).channels)) {
    return (raw as any).channels as MarketingChannelMetric[];
  }
  return [];
}