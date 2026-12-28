import api from "@/lib/api/api";
export * from "./webhooksApi";
import {
  Connector,
  IntegrationInstance,
  CreateIntegrationPayload,
  UpdateIntegrationPayload,
  TestConnectionResponse,
  OAuthConnectResponse,
  DiscoveredSchemaResponse,
  DiscoveredEntity,
  DiscoveredField,
  SyncResponse,
  ReconnectResponse,
  ReconnectPayload,
  StatusToggleResponse,
  RotateCredentialsPayload,
  RotateCredentialsResponse,
  FieldMapping,
  SchemaMappingPayload,
  SchemaMappingResponse,
  DiscoverSchemaPayload,
  DiscoverPreflightPayload,
  IntegrationMapping,
  CreateMappingRequest,
  UpdateMappingRequest,
  MappingListResponse,
  PreviewTransformationPayload,
  PreviewTransformationResponse,
  SyncRun,
  SyncRunListResponse,
  SyncRunResponse,
  SyncErrorItem,
  SyncErrorListResponse,
  SyncErrorDetailResponse,
  RetrySyncErrorResponse,
  AllIntegrationsDashboardResponse,
  IntegrationDashboardResponse,
  MetaAdsAccountsResponse,
  MetaAdsConnectionStatus,
  MetaAdsSelectedAccount,
} from "@/types/integrations";

/**
 * Retrieve Integration Marketplace connector catalog with live organization
 * connection state and configuration schemas.
 * GET /api/v1/integrations/connectors
 */
export async function getConnectorsApi(): Promise<Connector[]> {
  const response = await api.get("/api/v1/integrations/connectors");
  const data = response.data;
  // Handle both array response and wrapped response ({ data: [...] } or { connectors: [...] })
  if (Array.isArray(data)) {
    return data;
  }
  if (Array.isArray(data?.connectors)) {
    return data.connectors;
  }
  if (Array.isArray(data?.data)) {
    return data.data;
  }
  return [];
}

/**
 * Retrieve list of connected integration instances for current organization.
 * GET /api/v1/integrations
 */
export async function getIntegrationsApi(): Promise<IntegrationInstance[]> {
  const response = await api.get("/api/v1/integrations");
  const data = response.data;
  if (Array.isArray(data)) {
    return data;
  }
  if (Array.isArray(data?.integrations)) {
    return data.integrations;
  }
  if (Array.isArray(data?.data)) {
    return data.data;
  }
  return [];
}

/**
 * Create/connect a new integration instance for current organization with encrypted credentials.
 * POST /api/v1/integrations
 */
export async function createIntegrationApi(
  payload: CreateIntegrationPayload
): Promise<IntegrationInstance> {
  const response = await api.post("/api/v1/integrations", payload);
  return response.data?.data || response.data?.integration || response.data;
}

/**
 * Get single integration details scoped to organization (credentials masked/omitted).
 * GET /api/v1/integrations/{id}
 */
export async function getIntegrationByIdApi(
  id: string
): Promise<IntegrationInstance> {
  const response = await api.get(`/api/v1/integrations/${encodeURIComponent(id)}`);
  return response.data?.data || response.data?.integration || response.data;
}

/**
 * Update configuration, status, display name, or credentials of an integration.
 * PATCH /api/v1/integrations/{id}
 */
export async function updateIntegrationApi(
  id: string,
  payload: UpdateIntegrationPayload
): Promise<IntegrationInstance> {
  const response = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(id)}`,
    payload
  );
  return response.data?.data || response.data?.integration || response.data;
}

/**
 * Disconnect and remove an integration instance.
 * DELETE /api/v1/integrations/{id}
 */
export async function deleteIntegrationApi(
  id: string
): Promise<{ success: boolean; message?: string }> {
  const response = await api.delete(`/api/v1/integrations/${encodeURIComponent(id)}`);
  return response.data;
}

/**
 * Initiate connection or generate OAuth authorization URL for a connector.
 * POST /api/v1/integrations/{provider}/connect
 */
export async function connectOAuthApi(
  provider: string,
  payload?: Record<string, any>
): Promise<OAuthConnectResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(provider)}/connect`,
    payload || {}
  );
  const data = response.data?.data || response.data;
  const authUrl =
    data?.authorizationUrl ||
    data?.authUrl ||
    data?.url ||
    data?.redirectUrl ||
    data?.redirect_url;
  return {
    ...data,
    authorizationUrl: authUrl,
    authUrl: authUrl,
    url: authUrl,
  };
}

/**
 * Complete OAuth 2.0 authorization callback.
 * GET /api/v1/integrations/{provider}/callback
 */
export async function callbackOAuthApi(
  provider: string,
  params: Record<string, string | string[] | undefined>
): Promise<any> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(provider)}/callback`,
    { params: { ...params, format: "json" } }
  );
  return response.data;
}

/**
 * Reconnect an integration and re-encrypt updated credentials in the vault.
 * POST /api/v1/integrations/{id}/reconnect
 */
export async function reconnectIntegrationApi(
  id: string,
  payload?: ReconnectPayload | Record<string, any>
): Promise<ReconnectResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/reconnect`,
    payload || {}
  );
  return response.data;
}

/**
 * Rotate and encrypt credentials in the vault for an integration.
 * POST /api/v1/integrations/{id}/rotate-credentials
 */
export async function rotateCredentialsApi(
  id: string,
  payload: RotateCredentialsPayload
): Promise<RotateCredentialsResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/rotate-credentials`,
    payload
  );
  return response.data;
}

export interface UnifiedProviderSyncOutcome {
  provider: "ZOHO" | "HUBSPOT" | "SALESFORCE";
  connected: boolean;
  status: "SUCCESS" | "FAILED" | "CONFLICT" | "SKIPPED" | "PENDING";
  externalId?: string | null;
  created?: number;
  updated?: number;
  skipped?: number;
  failed?: number;
  reason?: string | null;
}

export interface UnifiedCrmSyncResult {
  entityType: string;
  overallStatus: "SUCCESS" | "PARTIAL_SUCCESS" | "FAILED" | "NO_CONNECTED_PROVIDERS";
  connectedProviders: Array<"ZOHO" | "HUBSPOT" | "SALESFORCE">;
  providers: UnifiedProviderSyncOutcome[];
}

export async function getUnifiedCrmRecordStatusesApi(
  entityType: string
): Promise<{
  connected: boolean;
  connectedProviders: Array<"ZOHO" | "HUBSPOT" | "SALESFORCE">;
  statuses: Record<string, ZohoRecordSyncStatus>;
}> {
  const res = await api.get("/api/v1/integrations/crm/record-statuses", {
    params: { entityType },
  });
  return res.data?.data ?? res.data;
}

export async function syncUnifiedCrmModuleApi(
  entityType: string
): Promise<UnifiedCrmSyncResult> {
  const res = await api.post("/api/v1/integrations/crm/sync-module", {
    entityType,
  });
  return res.data?.data ?? res.data;
}

export async function syncUnifiedCrmRecordApi(
  entityType: string,
  internalId: string
): Promise<UnifiedCrmSyncResult> {
  const res = await api.post("/api/v1/integrations/crm/sync-record", {
    entityType,
    internalId,
  });
  return res.data?.data ?? res.data;
}

/**
 * Trigger manual synchronization run for a connected integration.
 * POST /api/v1/integrations/{id}/sync (uses encrypted vault credentials).
 */
export async function triggerSyncApi(
  id: string,
  options?: { entityType?: string; entities?: string[]; direction?: string; fullSync?: boolean }
): Promise<SyncResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync`,
    options
  );
  return response.data;
}

/**
 * Explicit Day 5 HubSpot sync API endpoint.
 * POST /integrations/hubspot/sync
 */
export async function syncHubSpotApi(): Promise<SyncResponse> {
  const response = await api.post("/integrations/hubspot/sync");
  return response.data;
}

/**
 * Normalizes raw schema discovery responses into standard DiscoveredSchemaResponse
 */
function normalizeSchemaResponse(data: any): DiscoveredSchemaResponse {
  if (!data) {
    return { entities: [] };
  }
  if (Array.isArray(data)) {
    return { entities: data, recordCount: data.length };
  }
  const payload =
    data.data &&
    typeof data.data === "object" &&
    !Array.isArray(data.data) &&
    (data.data.entities || data.data.fields || data.data.schema)
      ? data.data
      : data;

  const rawEntities: DiscoveredEntity[] =
    Array.isArray(payload?.entities) && payload.entities.length > 0
      ? payload.entities
      : Array.isArray(payload?.fields) && payload.fields.length > 0
      ? [
          {
            name: payload.name || "DefaultEntity",
            label: payload.label || payload.name || "Entity",
            fields: payload.fields,
            recordCount: payload.recordCount ?? payload.totalRecords,
            pagination: payload.pagination,
            sampleRecords:
              payload.sampleRecords ?? payload.sampleData ?? payload.records,
          },
        ]
      : [];

  return {
    ...payload,
    entities: rawEntities,
    fields: payload.fields,
    recordCount: payload.recordCount ?? payload.totalRecords ?? payload.total,
    pagination: payload.pagination,
    sampleRecords:
      payload.sampleRecords ?? payload.sampleData ?? payload.records,
    sampledAt: payload.sampledAt ?? payload.discoveredAt,
  };
}

/**
 * Discover schema, entities, and fields available from a connected integration.
 * GET /integrations/{id}/schema
 */
export async function getIntegrationSchemaApi(
  id: string
): Promise<DiscoveredSchemaResponse> {
  try {
    const response = await api.get(
      `/integrations/${encodeURIComponent(id)}/schema`
    );
    return normalizeSchemaResponse(response.data);
  } catch (err: any) {
    if (err?.response?.status === 404) {
      const fallback = await api.get(
        `/api/v1/integrations/${encodeURIComponent(id)}/schema`
      );
      return normalizeSchemaResponse(fallback.data);
    }
    throw err;
  }
}

/**
 * Discover and infer schema from live connection or sample payload.
 * POST /integrations/{id}/schema/discover (with fallback to GET /integrations/{id}/schema)
 */
export async function discoverIntegrationSchemaApi(
  id: string,
  payload?: DiscoverSchemaPayload | Record<string, any>
): Promise<DiscoveredSchemaResponse> {
  try {
    const response = await api.post(
      `/integrations/${encodeURIComponent(id)}/schema/discover`,
      payload || {}
    );
    return normalizeSchemaResponse(response.data);
  } catch (err: any) {
    if (err?.response?.status === 404 || err?.response?.status === 405) {
      return await getIntegrationSchemaApi(id);
    }
    throw err;
  }
}

/**
 * Pre-flight schema discovery — infers schema before an integration record exists.
 * POST /api/v1/integrations/schema/discover-preflight
 */
export async function discoverPreflightSchemaApi(
  payload: DiscoverPreflightPayload
): Promise<DiscoveredSchemaResponse> {
  const response = await api.post(
    "/api/v1/integrations/schema/discover-preflight",
    payload
  );
  return normalizeSchemaResponse(response.data);
}

/**
 * Retrieve saved field mappings for an integration.
 * GET /integrations/{id}/schema/mapping
 */
export async function getSchemaMappingApi(
  id: string
): Promise<SchemaMappingResponse> {
  try {
    const response = await api.get(
      `/integrations/${encodeURIComponent(id)}/schema/mapping`
    );
    const data = response.data;
    if (!data) {
      return { mappings: [] };
    }
    if (Array.isArray(data)) {
      return { mappings: data };
    }
    const payload = data.data || data;
    if (Array.isArray(payload)) {
      return { mappings: payload };
    }
    return {
      ...payload,
      mappings: Array.isArray(payload.mappings) ? payload.mappings : [],
    };
  } catch (err: any) {
    if (err?.response?.status === 404) {
      const fallback = await api.get(
        `/api/v1/integrations/${encodeURIComponent(id)}/mappings`
      );
      const data = fallback.data;
      const list = Array.isArray(data) ? data : data?.mappings || data?.data || [];
      return { mappings: list };
    }
    throw err;
  }
}

/**
 * Save or upsert field mappings for an integration.
 * POST /integrations/{id}/schema/mapping
 */
export async function saveSchemaMappingApi(
  id: string,
  payload: SchemaMappingPayload
): Promise<SchemaMappingResponse> {
  const response = await api.post(
    `/integrations/${encodeURIComponent(id)}/schema/mapping`,
    payload
  );
  const data = response.data;
  const resPayload = data?.data || data;
  return {
    ...resPayload,
    mappings: Array.isArray(resPayload?.mappings) ? resPayload.mappings : payload.mappings,
  };
}

/**
 * Test live connectivity, authentication, and credentials against external provider.
 * POST /api/v1/integrations/{id}/test
 */
export async function testIntegrationConnectionApi(
  id: string,
  payload?: Record<string, any>
): Promise<TestConnectionResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/test`,
    payload || {}
  );
  const data = response.data;
  if (data && typeof data === "object") {
    if (data.data && typeof data.data === "object") {
      const isSuccess = data.data.success ?? data.success ?? (response.status >= 200 && response.status < 300);
      return {
        ...data.data,
        success: isSuccess,
        statusCode: data.data.statusCode ?? data.data.httpStatus ?? data.statusCode ?? (isSuccess ? response.status : undefined),
      };
    }
    const isSuccess = data.success ?? (response.status >= 200 && response.status < 300);
    return {
      ...data,
      success: isSuccess,
      statusCode: data.statusCode ?? data.httpStatus ?? (isSuccess ? response.status : undefined),
    };
  }
  const isSuccess = response.status >= 200 && response.status < 300;
  return {
    success: isSuccess,
    statusCode: isSuccess ? response.status : undefined,
  };
}

/**
 * Pause synchronization for an integration.
 * POST /api/v1/integrations/{id}/pause
 */
export async function pauseIntegrationApi(
  id: string
): Promise<StatusToggleResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/pause`
  );
  return response.data;
}

/**
 * Resume synchronization for an integration.
 * POST /api/v1/integrations/{id}/resume
 */
export async function resumeIntegrationApi(
  id: string
): Promise<StatusToggleResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/resume`
  );
  return response.data;
}

/**
 * List all configured field mappings for an integration.
 * GET /api/v1/integrations/{id}/mappings
 */
export async function getIntegrationMappingsApi(
  id: string,
  params?: {
    sourceEntity?: string;
    targetEntity?: string;
    status?: string;
  }
): Promise<IntegrationMapping[]> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/mappings`,
    { params }
  );
  const data = response.data;
  if (Array.isArray(data)) {
    return data;
  }
  if (Array.isArray(data?.mappings)) {
    return data.mappings;
  }
  if (Array.isArray(data?.data)) {
    return data.data;
  }
  return [];
}

/**
 * Create a new field mapping for an integration.
 * POST /api/v1/integrations/{id}/mappings
 */
export async function createIntegrationMappingApi(
  id: string,
  payload: CreateMappingRequest
): Promise<IntegrationMapping> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/mappings`,
    payload
  );
  return response.data?.mapping || response.data?.data || response.data;
}

/**
 * Get single field mapping by ID.
 * GET /api/v1/integrations/{id}/mappings/{mappingId}
 */
export async function getIntegrationMappingByIdApi(
  id: string,
  mappingId: string
): Promise<IntegrationMapping> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/mappings/${encodeURIComponent(mappingId)}`
  );
  return response.data?.mapping || response.data?.data || response.data;
}

/**
 * Update an existing field mapping.
 * PATCH /api/v1/integrations/{id}/mappings/{mappingId}
 */
export async function updateIntegrationMappingApi(
  id: string,
  mappingId: string,
  payload: UpdateMappingRequest
): Promise<IntegrationMapping> {
  const response = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(id)}/mappings/${encodeURIComponent(mappingId)}`,
    payload
  );
  return response.data?.mapping || response.data?.data || response.data;
}

/**
 * Delete a field mapping.
 * DELETE /api/v1/integrations/{id}/mappings/{mappingId}
 */
export async function deleteIntegrationMappingApi(
  id: string,
  mappingId: string
): Promise<{ success: boolean; message?: string }> {
  const response = await api.delete(
    `/api/v1/integrations/${encodeURIComponent(id)}/mappings/${encodeURIComponent(mappingId)}`
  );
  return response.data;
}

/**
 * Preview transformation execution on sample input value.
 * POST /api/v1/integrations/{id}/mappings/preview
 */
export async function previewTransformationApi(
  id: string,
  payload: PreviewTransformationPayload
): Promise<PreviewTransformationResponse> {
  try {
    const response = await api.post(
      `/api/v1/integrations/${encodeURIComponent(id)}/mappings/preview`,
      payload
    );
    return response.data;
  } catch (err: any) {
    // If 404 on /api/v1, try fallback route /integrations/{id}/transform/preview
    if (err?.response?.status === 404) {
      const fallbackResponse = await api.post(
        `/integrations/${encodeURIComponent(id)}/transform/preview`,
        payload
      );
      return fallbackResponse.data;
    }
    throw err;
  }
}

/**
 * List sync runs for an integration with filtering and pagination.
 * GET /api/v1/integrations/{id}/sync-runs
 */
export async function getSyncRunsApi(
  id: string,
  params?: {
    page?: number;
    limit?: number;
    status?: string;
    entityType?: string;
  },
  options?: {
    signal?: AbortSignal;
  }
): Promise<SyncRunListResponse> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-runs`,
    { params, signal: options?.signal }
  );
  const data = response.data;
  const pag = data?.pagination;
  const page = pag?.page ?? data?.page ?? params?.page ?? 1;
  const limit = pag?.limit ?? data?.limit ?? params?.limit ?? 20;

  if (Array.isArray(data)) {
    return { data, total: data.length, page, limit, totalPages: Math.ceil(data.length / limit) };
  }
  const items = Array.isArray(data?.syncRuns)
    ? data.syncRuns
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.runs)
        ? data.runs
        : null;

  if (items) {
    const total = pag?.total ?? data.total ?? items.length;
    const totalPages = pag?.totalPages ?? data.totalPages ?? (total === 0 ? 0 : Math.ceil(total / limit));
    return {
      data: items,
      total,
      page,
      limit,
      totalPages,
    };
  }
  return { data: [], total: 0, page, limit, totalPages: 0 };
}

/**
 * Get detailed information for a specific sync run.
 * GET /api/v1/integrations/{id}/sync-runs/{runId}
 */
export async function getSyncRunByIdApi(
  id: string,
  runId: string
): Promise<SyncRun> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-runs/${encodeURIComponent(runId)}`
  );
  return response.data?.data || response.data?.run || response.data;
}

/**
 * Cancel an ongoing sync run.
 * POST /api/v1/integrations/{id}/sync-runs/{runId}/cancel
 */
export async function cancelSyncRunApi(
  id: string,
  runId: string
): Promise<{ success: boolean; message?: string }> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-runs/${encodeURIComponent(runId)}/cancel`
  );
  return response.data;
}

/**
 * Start an integration background sync job via BullMQ worker.
 * Day 10 Endpoint: POST /integrations/{id}/sync/start
 * Fallbacks: POST /api/v1/integrations/{id}/sync/start, POST /api/v1/integrations/{id}/sync
 */
export async function startIntegrationSyncJobApi(
  id: string,
  payload?: {
    entityType?: string;
    entities?: string[];
    direction?: "INBOUND" | "OUTBOUND" | "BIDIRECTIONAL";
    fullSync?: boolean;
  }
): Promise<{
  success: boolean;
  message?: string;
  data?: {
    jobId?: string;
    integrationId?: string;
    entityType?: string;
    syncRunId?: string;
    status?: string;
    inline?: boolean;
  };
}> {
  try {
    const response = await api.post(
      `/integrations/${encodeURIComponent(id)}/sync/start`,
      payload || { entityType: "ALL" }
    );
    return response.data;
  } catch (err: any) {
    if (err?.response?.status === 404) {
      try {
        const fallback1 = await api.post(
          `/api/v1/integrations/${encodeURIComponent(id)}/sync/start`,
          payload || { entityType: "ALL" }
        );
        return fallback1.data;
      } catch (fErr: any) {
        if (fErr?.response?.status === 404) {
          const fallback2 = await api.post(
            `/api/v1/integrations/${encodeURIComponent(id)}/sync`,
            payload || {}
          );
          return fallback2.data;
        }
        throw fErr;
      }
    }
    throw err;
  }
}

/**
 * Pre-flight connection test — validate credentials without saving.
 * POST /api/integrations/test-connection
 */
export async function testPreflightConnectionApi(
  payload: import("@/types/integrations").PreflightTestPayload
): Promise<import("@/types/integrations").PreflightTestResponse> {
  try {
    const response = await api.post("/api/integrations/test-connection", payload);
    return response.data;
  } catch (err: any) {
    if (err?.response?.status === 404) {
      // Fallback route without /api prefix
      const fallback = await api.post("/integrations/test-connection", payload);
      return fallback.data;
    }
    throw err;
  }
}

/**
 * List sync run history logs for production monitoring.
 * GET /integrations/logs
 */
export async function getIntegrationLogsApi(
  query?: import("@/types/integrations").SyncLogsQuery
): Promise<import("@/types/integrations").SyncLogsResponse> {
  const response = await api.get("/integrations/logs", { params: query });
  return response.data;
}

/**
 * List sync error records for production monitoring and root cause analysis.
 * GET /integrations/errors
 */
export async function getIntegrationErrorsApi(
  query?: import("@/types/integrations").SyncErrorsQuery
): Promise<import("@/types/integrations").SyncErrorsResponse> {
  const response = await api.get("/integrations/errors", { params: query });
  return response.data;
}

/**
 * Get aggregate dashboard statistics for production monitoring.
 * GET /integrations/stats
 */
export async function getIntegrationStatsApi(
  integrationId?: string
): Promise<import("@/types/integrations").IntegrationMonitoringStatsResponse> {
  const response = await api.get("/integrations/stats", {
    params: integrationId ? { integrationId } : undefined,
  });
  return response.data;
}

/**
 * List record-level sync errors for a specific run.
 * GET /api/v1/integrations/{id}/sync-runs/{runId}/errors
 */
export async function getSyncRunErrorsApi(
  id: string,
  runId: string,
  params?: {
    retryable?: boolean;
    page?: number;
    limit?: number;
  }
): Promise<SyncErrorListResponse> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-runs/${encodeURIComponent(runId)}/errors`,
    { params }
  );
  const data = response.data;
  if (Array.isArray(data)) {
    return { data, total: data.length, page: params?.page || 1, limit: params?.limit || 20 };
  }
  if (Array.isArray(data?.data)) {
    return {
      data: data.data,
      total: data.total ?? data.data.length,
      page: data.page ?? params?.page ?? 1,
      limit: data.limit ?? params?.limit ?? 20,
      totalPages: data.totalPages,
    };
  }
  if (Array.isArray(data?.errors)) {
    return {
      data: data.errors,
      total: data.total ?? data.errors.length,
      page: data.page ?? params?.page ?? 1,
      limit: data.limit ?? params?.limit ?? 20,
      totalPages: data.totalPages,
    };
  }
  return { data: [], total: 0, page: 1, limit: 20 };
}

/**
 * List all sync errors across an integration.
 * GET /api/v1/integrations/{id}/sync-errors
 */
export async function getIntegrationSyncErrorsApi(
  id: string,
  params?: {
    retryable?: boolean;
    page?: number;
    limit?: number;
  }
): Promise<SyncErrorListResponse> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-errors`,
    { params }
  );
  const data = response.data;
  if (Array.isArray(data)) {
    return { data, total: data.length, page: params?.page || 1, limit: params?.limit || 20 };
  }
  if (Array.isArray(data?.data)) {
    return {
      data: data.data,
      total: data.total ?? data.data.length,
      page: data.page ?? params?.page ?? 1,
      limit: data.limit ?? params?.limit ?? 20,
      totalPages: data.totalPages,
    };
  }
  if (Array.isArray(data?.errors)) {
    return {
      data: data.errors,
      total: data.total ?? data.errors.length,
      page: data.page ?? params?.page ?? 1,
      limit: data.limit ?? params?.limit ?? 20,
      totalPages: data.totalPages,
    };
  }
  return { data: [], total: 0, page: 1, limit: 20 };
}
/**
 * Retrieve detail of a specific sync error with retryability classification.
 * GET /api/v1/integrations/{id}/sync-errors/{errorId}
 */
export async function getSyncErrorByIdApi(
  id: string,
  errorId: string
): Promise<SyncErrorDetailResponse | SyncErrorItem> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-errors/${encodeURIComponent(errorId)}`
  );
  return response.data?.data || response.data?.error || response.data;
}

/**
 * Retry a sync error with strict backend retryability verification.
 * POST /api/v1/integrations/{id}/sync-errors/{errorId}/retry
 */
export async function retrySyncErrorApi(
  id: string,
  errorId: string
): Promise<RetrySyncErrorResponse> {
  const response = await api.post(
    `/api/v1/integrations/${encodeURIComponent(id)}/sync-errors/${encodeURIComponent(errorId)}/retry`
  );
  return response.data;
}

/**
 * Retrieve organization-wide integration health and aggregate sync counters.
 * GET /api/v1/integrations/dashboard
 */
export async function getIntegrationsDashboardApi(): Promise<AllIntegrationsDashboardResponse> {
  const response = await api.get("/api/v1/integrations/dashboard");
  return response.data?.data || response.data;
}

/**
 * Retrieve health, aggregate counters, and recent history for an integration.
 * GET /api/v1/integrations/{id}/dashboard
 */
export async function getIntegrationDashboardByIdApi(
  id: string
): Promise<IntegrationDashboardResponse> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(id)}/dashboard`
  );
  return response.data?.data || response.data;
}

export interface SyncedIntegrationRecord {
  id: string;
  entityType: string;
  externalId: string;
  targetEntity?: string | null;
  internalId?: string | null;
  direction?: string | null;
  normalizedData?: Record<string, any> | null;
  rawPayload?: Record<string, any> | null;
  externalUpdatedAt?: string | null;
  syncedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SyncedRecordsResponse {
  success: boolean;
  integration: {
    id: string;
    provider: string;
    name: string;
    status: string;
  };
  records: SyncedIntegrationRecord[];
  countsByEntity: {
    customers: number;
    orders: number;
    payments: number;
    refunds: number;
    [key: string]: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function getIntegrationSyncedRecordsApi(
  integrationId: string,
  params?: {
    entityType?: string;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: "externalUpdatedAt" | "syncedAt" | "externalId" | "createdAt";
    sortOrder?: "asc" | "desc";
  }
): Promise<SyncedRecordsResponse> {
  const response = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/records`,
    { params }
  );
  return response.data?.data || response.data;
}

export async function getRazorpayOAuthStatusApi(): Promise<{
  provider: string;
  oauthConfigured: boolean;
  supportedAuthMethods: string[];
}> {
  const res = await api.get("/api/v1/integrations/razorpay/oauth/status");
  return res.data?.data || res.data;
}

export async function createRazorpayCustomerApi(
  integrationId: string,
  payload: { name: string; email?: string; contact?: string },
  idempotencyKey: string
) {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/razorpay/customers`,
    payload,
    { headers: { "Idempotency-Key": idempotencyKey } }
  );
  return res.data?.data || res.data;
}

export async function createRazorpayOrderApi(
  integrationId: string,
  payload: {
    amount: number;
    currency: string;
    receipt?: string;
    customerId?: string;
    notes?: Record<string, string>;
  },
  idempotencyKey: string
) {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/razorpay/orders`,
    payload,
    { headers: { "Idempotency-Key": idempotencyKey } }
  );
  return res.data?.data || res.data;
}

export async function createRazorpayPaymentLinkApi(
  integrationId: string,
  payload: {
    amount: number;
    currency: string;
    description: string;
    customer?: { name?: string; email?: string; contact?: string };
    expireBy?: number;
    notifySms?: boolean;
    notifyEmail?: boolean;
    referenceId?: string;
  },
  idempotencyKey: string
) {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/razorpay/payment-links`,
    payload,
    { headers: { "Idempotency-Key": idempotencyKey } }
  );
  return res.data?.data || res.data;
}

export async function getRazorpayCheckoutConfigApi(
  integrationId: string,
  orderIdOrRecordId: string
): Promise<{
  keyId: string;
  syncedOrderRecordId: string;
  orderId: string;
  amount: number;
  amountPaid?: number;
  amountDue?: number;
  currency: string;
  receipt: string | null;
  status: string;
  customerId?: string | null;
  customerPrefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
}> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/razorpay/orders/${encodeURIComponent(orderIdOrRecordId)}/checkout-config`
  );
  return res.data?.data || res.data;
}

export async function verifyRazorpayCheckoutApi(
  integrationId: string,
  payload: {
    syncedOrderRecordId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }
) {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/razorpay/checkout/verify`,
    payload
  );
  return res.data?.data || res.data;
}

export async function issueRazorpayRefundApi(
  integrationId: string,
  paymentId: string,
  payload: {
    amount?: number;
    speed?: "normal" | "optimum";
    notes?: Record<string, string>;
    confirmed: true;
  },
  idempotencyKey: string
) {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/razorpay/payments/${encodeURIComponent(paymentId)}/refunds`,
    payload,
    { headers: { "Idempotency-Key": idempotencyKey } }
  );
  return res.data?.data || res.data;
}

/**
 * Update error resolution state (resolved vs unresolved).
 * PATCH /integrations/errors/{id} or POST /api/v1/integrations/{id}/sync-errors/{errorId}/resolve
 */
export async function resolveIntegrationErrorApi(
  integrationId: string,
  errorId: string,
  payload: import("@/types/integrations").ErrorResolutionPayload
): Promise<import("@/types/integrations").ErrorResolutionResponse> {
  try {
    const res = await api.patch(`/integrations/errors/${encodeURIComponent(errorId)}`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.status === 404 || err?.response?.status === 405) {
      const fallback = await api.post(
        `/api/v1/integrations/${encodeURIComponent(integrationId)}/sync-errors/${encodeURIComponent(errorId)}/resolve`,
        payload
      );
      return fallback.data;
    }
    throw err;
  }
}

export async function updateIntegrationScheduleApi(
  integrationId: string,
  payload: {
    syncFrequency?: string;
    syncDirection?: "INBOUND" | "OUTBOUND" | "BIDIRECTIONAL";
    syncEntities?: string[];
  }
) {
  const res = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/schedule`,
    payload
  );
  return res.data;
}

export async function getWebhookDeliveriesApi(
  integrationId: string,
  limit = 25
): Promise<{
  inboundEvents: Array<Record<string, any>>;
  outboundDeliveries: Array<Record<string, any>>;
}> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/webhooks/deliveries`,
    { params: { limit } }
  );
  return res.data?.data ?? { inboundEvents: [], outboundDeliveries: [] };
}

export async function testDispatchWebhookApi(
  integrationId: string,
  payload: { targetUrl?: string; eventType?: string; payload?: Record<string, any> }
) {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/webhooks/test-dispatch`,
    payload
  );
  return res.data;
}

/**
 * Retry an individual record sync error.
 * Only executable when retryable === true.
 */
export async function retrySyncErrorRecordApi(
  integrationId: string,
  errorId: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await api.post(
      `/api/v1/integrations/${encodeURIComponent(integrationId)}/sync-errors/${encodeURIComponent(errorId)}/retry`
    );
    return res.data;
  } catch (err: any) {
    if (err?.response?.status === 404) {
      try {
        const fallback = await api.post(`/integrations/errors/${encodeURIComponent(errorId)}/retry`);
        return fallback.data;
      } catch {
        // Enqueue integration sync for the affected record
        await startIntegrationSyncJobApi(integrationId);
        return {
          success: true,
          message: "Sync job enqueued to retry failed record.",
        };
      }
    }
    throw err;
  }
}

/**
 * Retrieve Meta Ads connection health, token expiry, and permission validation.
 * GET /api/v1/integrations/{id}/meta-ads/status
 */
export async function getMetaAdsStatusApi(
  integrationId: string,
  options?: { live?: boolean }
): Promise<MetaAdsConnectionStatus> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/status`,
    options?.live ? { params: { live: "true" } } : undefined
  );
  return res.data?.data ?? res.data;
}

/**
 * Discover accessible Meta Ad Accounts for an organization's connected Meta Ads integration.
 * GET /api/v1/integrations/{id}/meta-ads/accounts
 */
export async function getMetaAdsAccountsApi(
  integrationId: string
): Promise<MetaAdsAccountsResponse> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/accounts`
  );
  return res.data?.data ?? res.data;
}

/**
 * Select and persist an accessible Meta Ad Account for an organization's Meta Ads integration.
 * PATCH /api/v1/integrations/{id}/meta-ads/account
 */
export async function selectMetaAdsAccountApi(
  integrationId: string,
  adAccountId: string
): Promise<{
  success: boolean;
  integrationId: string;
  selectedAdAccount: MetaAdsSelectedAccount;
  message: string;
}> {
  const res = await api.patch(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/meta-ads/account`,
    { adAccountId }
  );
  return res.data?.data ?? res.data;
}

export interface ZohoBidirectionalSummary {
  inbound: { lastSuccessAt: string | null; totalSynced: number };
  outbound: {
    lastSuccessAt: string | null;
    totalSynced: number;
    failedCount: number;
    conflictCount: number;
  };
}

export interface ZohoSyncConflict {
  id: string;
  syncRunId: string;
  entityType: string | null;
  externalId: string | null;
  internalId: string | null;
  errorCode: string | null;
  errorMessage: string;
  conflictingFields: string[];
  localFields: Record<string, unknown>;
  remoteFields: Record<string, unknown>;
  createdAt: string;
}

export async function getZohoBidirectionalSummaryApi(
  integrationId: string
): Promise<ZohoBidirectionalSummary> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/zoho/bidirectional-summary`
  );
  return res.data?.data ?? res.data;
}

export async function getZohoConflictsApi(
  integrationId: string
): Promise<ZohoSyncConflict[]> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/zoho/conflicts`
  );
  const data = res.data?.data ?? res.data;
  return Array.isArray(data?.conflicts) ? data.conflicts : [];
}

export async function resolveZohoConflictApi(
  integrationId: string,
  errorId: string,
  resolution: "KEEP_ZYORIS" | "KEEP_ZOHO" | "MANUAL",
  manualFields?: Record<string, unknown>
): Promise<{ resolved: boolean; strategy: string }> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/zoho/conflicts/${encodeURIComponent(errorId)}/resolve`,
    { resolution, manualFields }
  );
  return res.data?.data ?? res.data;
}

export async function retryZohoOutboundApi(
  integrationId: string
): Promise<{ retried: number; succeeded: number; failed: number }> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/zoho/retry-outbound`
  );
  return res.data?.data ?? res.data;
}

export type ZohoCrmEntityType = "leads" | "contacts" | "accounts" | "deals";

export interface ZohoRecordSyncStatus {
  status: "SYNCED" | "PENDING" | "FAILED" | "CONFLICT";
  externalId: string | null;
  lastSyncedAt: string | null;
  errorMessage?: string | null;
}

export async function getZohoCrmRecordStatusesApi(
  entityType: ZohoCrmEntityType
): Promise<{
  connected: boolean;
  integrationId: string | null;
  statuses: Record<string, ZohoRecordSyncStatus>;
}> {
  const res = await api.get(
    `/api/v1/integrations/zoho/record-statuses`,
    { params: { entityType } }
  );
  return res.data?.data ?? res.data;
}

export async function syncZohoCrmModuleApi(
  entityType: ZohoCrmEntityType
): Promise<{
  syncRunId: string;
  status: string;
  createdRecords?: number;
  updatedRecords?: number;
  skippedRecords?: number;
  failedRecords?: number;
  stats?: { created: number; updated: number; skipped: number; failed: number };
}> {
  const res = await api.post(`/api/v1/integrations/zoho/sync-module`, {
    entityType,
  });
  return res.data?.data ?? res.data;
}

export async function syncZohoCrmRecordApi(
  entityType: ZohoCrmEntityType,
  internalId: string
): Promise<{
  synced: boolean;
  skipped?: boolean;
  conflict?: boolean;
  reason?: string;
  externalId?: string | null;
}> {
  const res = await api.post(`/api/v1/integrations/zoho/sync-record`, {
    entityType,
    internalId,
  });
  return res.data?.data ?? res.data;
}


// ============================================================================
// SLACK INTEGRATION API
// ============================================================================

export interface SlackWorkspaceOverview {
  integrationId: string;
  name: string;
  status: string;
  enabled: boolean;
  lastSyncedAt: string | null;
  workspace: {
    teamId: string;
    teamName: string | null;
    botUserId: string | null;
    appId: string | null;
    defaultChannelId: string | null;
    defaultChannelName: string | null;
    notificationPreferences: {
      enabledEvents?: string[];
      disabledEvents?: string[];
      channelOverrides?: Record<string, string>;
    } | null;
    isActive: boolean;
    lastActivityAt: string | null;
  } | null;
  stats: {
    messagesSent: number;
    failedDeliveries: number;
    eventsReceived: number;
    mappedUsers: number;
  };
  availableEvents: string[];
}

export interface SlackChannelItem {
  id: string;
  name: string;
  isPrivate: boolean;
  isArchived: boolean;
  isMember: boolean;
  numMembers: number;
  topic?: string;
  purpose?: string;
}

export interface SlackUserItem {
  id: string;
  name: string;
  realName: string;
  email: string | null;
  title: string | null;
  isBot: boolean;
  deleted: boolean;
}

export interface SlackUserMappingItem {
  id: string;
  organizationId: string;
  integrationId: string;
  slackUserId: string;
  slackUsername: string | null;
  slackEmail: string | null;
  zyorisUserId: string;
  verifiedAt: string | null;
  createdAt: string;
}

export interface SlackActivityItem {
  id: string;
  direction: string;
  activityType: string;
  channelId: string | null;
  channelName: string | null;
  messageTs: string | null;
  threadTs: string | null;
  eventType: string | null;
  slackUserId: string | null;
  zyorisUserId: string | null;
  status: string;
  summary: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface SlackWebhookEventItem {
  id: string;
  eventId: string | null;
  eventType: string;
  status: string;
  errorMessage: string | null;
  retryCount: number;
  receivedAt: string;
  processedAt: string | null;
}

export async function getSlackOverviewApi(
  integrationId?: string
): Promise<SlackWorkspaceOverview> {
  const path = integrationId
    ? `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/overview`
    : `/api/v1/integrations/slack/overview`;
  const res = await api.get(path);
  return res.data?.data ?? res.data;
}

export async function getSlackChannelsApi(
  integrationId: string,
  options?: { excludeArchived?: boolean; includePrivate?: boolean }
): Promise<{ channels: SlackChannelItem[]; privateChannelsAccessible: boolean }> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/channels`,
    { params: options }
  );
  return res.data?.data ?? res.data;
}

export interface ZyorisOrgUserItem {
  id: string;
  name: string | null;
  email: string;
}

export async function getSlackUsersApi(
  integrationId: string
): Promise<{ users: SlackUserItem[] }> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/users`
  );
  return res.data?.data ?? res.data;
}

export async function getSlackOrganizationUsersApi(
  integrationId: string
): Promise<{ users: ZyorisOrgUserItem[] }> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/organization-users`
  );
  return res.data?.data ?? res.data;
}

export interface SlackAutoSelectChannelResult {
  status:
    | "auto_selected"
    | "preserved"
    | "replaced"
    | "no_eligible_channel"
    | "failed";
  channelId: string | null;
  channelName: string | null;
  reason?: string;
}

export async function autoSelectSlackDefaultChannelApi(
  integrationId: string
): Promise<SlackAutoSelectChannelResult> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/auto-select-channel`
  );
  return res.data?.data ?? res.data;
}

export async function updateSlackPreferencesApi(
  integrationId: string,
  payload: {
    defaultChannelId?: string | null;
    defaultChannelName?: string | null;
    notificationPreferences?: {
      enabledEvents?: string[];
      disabledEvents?: string[];
      channelOverrides?: Record<string, string>;
    };
  }
) {
  const res = await api.put(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/preferences`,
    payload
  );
  return res.data?.data ?? res.data;
}

export async function getSlackUserMappingsApi(
  integrationId: string
): Promise<{ mappings: SlackUserMappingItem[] }> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/user-mappings`
  );
  return res.data?.data ?? res.data;
}

export async function upsertSlackUserMappingApi(
  integrationId: string,
  payload: {
    slackUserId: string;
    slackUsername?: string;
    slackEmail?: string;
    zyorisUserId: string;
  }
): Promise<SlackUserMappingItem> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/user-mappings`,
    payload
  );
  return res.data?.data ?? res.data;
}

export async function deleteSlackUserMappingApi(
  integrationId: string,
  mappingId: string
): Promise<{ deleted: boolean; id: string }> {
  const res = await api.delete(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/user-mappings/${encodeURIComponent(mappingId)}`
  );
  return res.data?.data ?? res.data;
}

export async function sendSlackMessageApi(
  integrationId: string,
  payload: { channel: string; text: string; threadTs?: string }
): Promise<{ ok: boolean; channel: string; ts?: string }> {
  const res = await api.post(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/messages`,
    payload
  );
  return res.data?.data ?? res.data;
}

export async function getSlackActivityApi(
  integrationId: string,
  options?: { limit?: number; status?: string; activityType?: string }
): Promise<{
  activities: SlackActivityItem[];
  webhookEvents: SlackWebhookEventItem[];
}> {
  const res = await api.get(
    `/api/v1/integrations/${encodeURIComponent(integrationId)}/slack/activity`,
    { params: options }
  );
  return res.data?.data ?? res.data;
}
