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
  capabilities: Record<string, boolean>;
  settings: MarketingSettingsData;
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
  data: MarketingSpendEntry[];
  summary?: {
    totalsByCurrency?: Record<string, number>;
  };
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

export async function getMarketingSpend(): Promise<MarketingSpendResponse> {
  const res = await api.get("/marketing/spend");
  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  return { data: list, summary: res.data?.summary ?? res.data?.meta?.summary };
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