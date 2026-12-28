"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import {
  getUnifiedCrmRecordStatusesApi,
  syncUnifiedCrmModuleApi,
  syncUnifiedCrmRecordApi,
  type UnifiedProviderSyncOutcome,
  type ZohoCrmEntityType,
  type ZohoRecordSyncStatus,
} from "@/lib/api/integrationsApi";

type UnifiedCrmProvider = "ZOHO" | "HUBSPOT" | "SALESFORCE";

function formatProviderLabel(provider: UnifiedCrmProvider): string {
  if (provider === "ZOHO") return "Zoho";
  if (provider === "HUBSPOT") return "HubSpot";
  return "Salesforce";
}

function summarizeProviderOutcomes(providers: UnifiedProviderSyncOutcome[]): string {
  return providers
    .map((p) => {
      const label = formatProviderLabel(p.provider);
      if (p.status === "SUCCESS") {
        if (typeof p.created === "number" || typeof p.updated === "number") {
          return `${label}: Successful (+${p.created ?? 0} / ~${p.updated ?? 0})`;
        }
        return `${label}: Successful`;
      }
      if (p.status === "PENDING") return `${label}: Pending`;
      if (p.status === "SKIPPED") return `${label}: Skipped${p.reason ? ` (${p.reason})` : ""}`;
      if (p.status === "CONFLICT") return `${label}: Conflict${p.reason ? ` — ${p.reason}` : ""}`;
      return `${label}: Failed${p.reason ? ` — ${p.reason}` : ""}`;
    })
    .join(" · ");
}

export function useZohoCrmSync(
  entityType: ZohoCrmEntityType,
  onAfterInboundSync?: () => Promise<void> | void,
) {
  const [connected, setConnected] = useState(false);
  const [connectedProviders, setConnectedProviders] = useState<UnifiedCrmProvider[]>([]);
  const [statuses, setStatuses] = useState<Record<string, ZohoRecordSyncStatus>>({});
  const [syncingModule, setSyncingModule] = useState(false);
  const [syncingRecordId, setSyncingRecordId] = useState<string | null>(null);

  const loadStatuses = useCallback(async () => {
    try {
      const data = await getUnifiedCrmRecordStatusesApi(entityType);
      setConnected(Boolean(data?.connected));
      setConnectedProviders(data?.connectedProviders ?? []);
      setStatuses(data?.statuses ?? {});
    } catch {
      setConnected(false);
      setConnectedProviders([]);
    }
  }, [entityType]);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  const handleSyncFromZoho = useCallback(async () => {
    if (syncingModule) return;
    setSyncingModule(true);
    try {
      const res = await syncUnifiedCrmModuleApi(entityType);
      const summary = summarizeProviderOutcomes(res.providers ?? []);
      if (res.overallStatus === "SUCCESS") {
        toast.success(`Sync complete — ${summary}`);
      } else if (res.overallStatus === "PARTIAL_SUCCESS") {
        toast.warning(`Partial sync — ${summary}`);
      } else if (res.overallStatus === "NO_CONNECTED_PROVIDERS") {
        toast.error("Connect Zoho CRM, HubSpot, or Salesforce in Integrations before syncing.");
      } else {
        toast.error(`Sync failed — ${summary}`);
      }
      await loadStatuses();
      if (onAfterInboundSync) {
        await onAfterInboundSync();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : `Failed to sync ${entityType}.`);
    } finally {
      setSyncingModule(false);
    }
  }, [entityType, loadStatuses, onAfterInboundSync, syncingModule]);

  const handleSyncToZoho = useCallback(
    async (internalId: string) => {
      if (!internalId || syncingRecordId) return;
      setSyncingRecordId(internalId);
      try {
        const res = await syncUnifiedCrmRecordApi(entityType, internalId);
        const summary = summarizeProviderOutcomes(res.providers ?? []);
        if (res.overallStatus === "SUCCESS") {
          toast.success(`Sync complete — ${summary}`);
        } else if (res.overallStatus === "PARTIAL_SUCCESS") {
          toast.warning(`Partial sync — ${summary}`);
        } else if (res.overallStatus === "NO_CONNECTED_PROVIDERS") {
          toast.error("Connect Zoho CRM or HubSpot in Integrations before syncing.");
        } else {
          toast.error(`Sync failed — ${summary}`);
        }
        await loadStatuses();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Failed to sync record.");
      } finally {
        setSyncingRecordId(null);
      }
    },
    [entityType, loadStatuses, syncingRecordId],
  );

  return {
    connected,
    connectedProviders,
    statuses,
    syncingModule,
    syncingRecordId,
    handleSyncFromZoho,
    handleSyncToZoho,
    refreshStatuses: loadStatuses,
  };
}

export function ZohoSyncFromToolbarButton({
  connected,
  syncing,
  onClick,
}: {
  connected: boolean;
  syncing: boolean;
  onClick: () => void;
}) {
  if (!connected) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={syncing}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
      title="Sync latest records from connected CRM integrations (Zoho CRM / HubSpot / Salesforce)"
    >
      {syncing ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <RefreshCw className="w-3.5 h-3.5" />
      )}
      <span>{syncing ? "Syncing..." : "Sync"}</span>
    </button>
  );
}

export function ZohoRecordSyncAction({
  connected,
  statusInfo,
  syncing,
  onSync,
}: {
  connected: boolean;
  statusInfo?: ZohoRecordSyncStatus;
  syncing: boolean;
  onSync: () => void;
}) {
  if (!connected) return null;

  const badge = (() => {
    if (!statusInfo) {
      return (
        <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-surface-hover text-text-muted">
          Not synced
        </span>
      );
    }
    if (statusInfo.status === "CONFLICT") {
      return (
        <span
          title={statusInfo.errorMessage ?? "Sync conflict"}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400"
        >
          <AlertTriangle className="w-2.5 h-2.5" />
          Conflict
        </span>
      );
    }
    if (statusInfo.status === "FAILED") {
      return (
        <span
          title={statusInfo.errorMessage ?? "Sync failed"}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-rose-500/15 text-rose-600 dark:text-rose-400"
        >
          <AlertTriangle className="w-2.5 h-2.5" />
          Failed
        </span>
      );
    }
    if (statusInfo.status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-sky-500/15 text-sky-600 dark:text-sky-400">
          <Clock className="w-2.5 h-2.5" />
          Pending
        </span>
      );
    }
    return (
      <span
        title={
          statusInfo.lastSyncedAt
            ? `Synced ${new Date(statusInfo.lastSyncedAt).toLocaleString()}`
            : "Synced"
        }
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
      >
        <CheckCircle2 className="w-2.5 h-2.5" />
        Synced
      </span>
    );
  })();

  return (
    <div
      className="inline-flex items-center gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {badge}
      <button
        type="button"
        onClick={onSync}
        disabled={syncing}
        title="Sync record to connected CRM integrations (Zoho CRM / HubSpot / Salesforce)"
        className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
      >
        {syncing ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <UploadCloud className="w-3 h-3" />
        )}
        <span>Sync</span>
      </button>
    </div>
  );
}
