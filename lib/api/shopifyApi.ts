import api from "@/lib/api/api";
import type {
  ShopifyFinanceResponse,
  ShopifyOrderDetailResponse,
  ShopifyOverviewResponse,
  ShopifyRecordsPage,
  ShopifyWarehouseMapping,
  ShopifyWebhookStatusResponse,
} from "@/types/shopify";

function unwrap<T>(res: { data: any }): T {
  return (res.data?.data ?? res.data) as T;
}

export async function getShopifyOverviewApi(
  integrationId: string
): Promise<ShopifyOverviewResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/overview`
  );
  return unwrap<ShopifyOverviewResponse>(res);
}

export async function getShopifyRecordsApi<T = Record<string, unknown>>(
  integrationId: string,
  entityType: string,
  params?: { page?: number; limit?: number; search?: string; includeDeleted?: boolean }
): Promise<ShopifyRecordsPage<T>> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/records/${encodeURIComponent(entityType)}`,
    { params }
  );
  return unwrap<ShopifyRecordsPage<T>>(res);
}

export async function getShopifyOrderDetailApi(
  integrationId: string,
  externalOrderId: string
): Promise<ShopifyOrderDetailResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/orders/${encodeURIComponent(externalOrderId)}`
  );
  return unwrap<ShopifyOrderDetailResponse>(res);
}

export async function getShopifyWarehousesApi(
  integrationId: string
): Promise<{ locations: ShopifyWarehouseMapping[] }> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/warehouses`
  );
  return unwrap<{ locations: ShopifyWarehouseMapping[] }>(res);
}

export async function getShopifyFinanceApi(
  integrationId: string,
  params?: { page?: number; limit?: number }
): Promise<ShopifyFinanceResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/finance`,
    { params }
  );
  return unwrap<ShopifyFinanceResponse>(res);
}

export async function getShopifyWebhooksApi(
  integrationId: string,
  params?: { limit?: number; status?: string }
): Promise<ShopifyWebhookStatusResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/webhooks`,
    { params }
  );
  return unwrap<ShopifyWebhookStatusResponse>(res);
}

export async function registerShopifyWebhooksApi(
  integrationId: string
): Promise<{
  callbackUrl: string;
  registered: Array<Record<string, unknown>>;
  alreadyPresent: Array<Record<string, unknown>>;
  pruned?: Array<Record<string, unknown>>;
  failed: Array<{ topic: string; error: string }>;
  complianceTopicsNote: string;
}> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/webhooks/register`
  );
  return unwrap(res);
}

export async function retryShopifyWebhookEventApi(
  integrationId: string,
  eventId: string
): Promise<{ webhookEventId: string; status: string; message: string }> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/webhooks/${encodeURIComponent(eventId)}/retry`
  );
  return unwrap(res);
}

export async function deleteShopifyWebhookSubscriptionApi(
  integrationId: string,
  subscriptionId: string
): Promise<{ deleted: boolean; subscriptionId: string }> {
  const res = await api.delete(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/webhooks/${encodeURIComponent(subscriptionId)}`
  );
  return unwrap(res);
}

export async function triggerShopifySyncApi(
  integrationId: string,
  payload?: {
    entityType?: string;
    entities?: string[];
    fullSync?: boolean;
    async?: boolean;
  }
): Promise<Record<string, any>> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/shopify/sync`,
    payload ?? {}
  );
  return unwrap<Record<string, any>>(res);
}
