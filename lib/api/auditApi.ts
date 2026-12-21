import api from "./api";

export interface AuditLogUser {
  id: string;
  name: string;
  email: string;
}

export interface AuditLog {
  id: string;
  action: string;
  metadata: Record<string, any>;
  createdAt: string;
  user: AuditLogUser | null;
}

export interface AuditLogsResponse {
  logs: AuditLog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AuditLogFilters {
  search?: string;
  actor?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: "createdAt" | "action";
  sortOrder?: "asc" | "desc";
}

export const getAuditLogs = async (
  page = 1,
  limit = 20,
  filters: AuditLogFilters = {}
): Promise<AuditLogsResponse> => {
  const params: Record<string, string | number> = { page, limit };
  if (filters.search?.trim()) params.search = filters.search.trim();
  if (filters.actor?.trim()) params.actor = filters.actor.trim();
  if (filters.action?.trim()) params.action = filters.action.trim();
  if (filters.startDate) params.startDate = filters.startDate;
  if (filters.endDate) params.endDate = filters.endDate;
  if (filters.sortBy) params.sortBy = filters.sortBy;
  if (filters.sortOrder) params.sortOrder = filters.sortOrder;

  const res = await api.get<any>("/audit", { params });
  const data = res.data?.data ?? res.data;
  if (Array.isArray(data)) {
    return {
      logs: data,
      pagination: {
        page,
        limit,
        total: data.length,
        totalPages: 1
      }
    };
  }
  return {
    logs: data?.logs || [],
    pagination: data?.pagination || {
      page,
      limit,
      total: 0,
      totalPages: 1
    }
  };
};

export const getAuditLog = async (auditLogId: string): Promise<AuditLog> => {
  const res = await api.get<any>(`/audit/${auditLogId}`);
  return res.data?.data ?? res.data;
};
