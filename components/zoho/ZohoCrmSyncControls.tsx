"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import {
  getZohoCrmRecordStatusesApi,
  syncZohoCrmModuleApi,
  syncZohoCrmRecordApi,
  type ZohoCrmEntityType,
  type ZohoRecordSyncStatus,
} from "@/lib/api/integrationsApi";

export function useZohoCrmSync(
  entityType: ZohoCrmEntityType,
  onAfterInboundSync?: () => Promise<void> | void,
) {
  const [connected, setConnected] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, ZohoRecordSyncStatus>>({});
  const [syncingModule, setSyncingModule] = useState(false);
  const [syncingRecordId, setSyncingRecordId] = useState<string | null>(null);

  const loadStatuses = useCallback(async () => {
    try {
      const data = await getZohoCrmRecordStatusesApi(entityType);
      setConnected(Boolean(data?.connected));
      setStatuses(data?.statuses ?? {});
    } catch {
      setConnected(false);
    }
  }, [entityType]);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  const handleSyncFromZoho = useCallback(async () => {
    if (syncingModule) return;
    setSyncingModule(true);
    try {
      const res = await syncZohoCrmModuleApi(entityType);
      const created = res.stats?.created ?? res.createdRecords ?? 0;
      const updated = res.stats?.updated ?? res.updatedRecords ?? 0;
      const skipped = res.stats?.skipped ?? res.skippedRecords ?? 0;
      const failed = res.stats?.failed ?? res.failedRecords ?? 0;
      if (failed > 0) {
        toast.warning(
          `Zoho ${entityType} sync finished with warnings — Created: ${created}, Updated: ${updated}, Skipped: ${skipped}, Failed: ${failed}`,
        );
      } else {
        toast.success(
          `Synced ${entityType} from Zoho — Created: ${created}, Updated: ${updated}, Skipped: ${skipped}`,
        );
      }
      await loadStatuses();
      if (onAfterInboundSync) {
        await onAfterInboundSync();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : `Failed to sync ${entityType} from Zoho.`);
    } finally {
      setSyncingModule(false);
    }
  }, [entityType, loadStatuses, onAfterInboundSync, syncingModule]);

  const handleSyncToZoho = useCallback(
    async (internalId: string) => {
      if (!internalId || syncingRecordId) return;
      setSyncingRecordId(internalId);
      try {
        const res = await syncZohoCrmRecordApi(entityType, internalId);
        if (res.conflict) {
          toast.warning(
            `Sync conflict detected (${res.reason ?? "conflicting changes"}). Resolve it in Integrations → Zoho CRM.`,
          );
        } else if (res.synced) {
          toast.success(`Record synced to Zoho (${res.externalId ?? "OK"}).`);
        } else if (res.skipped) {
          toast.info(`No changes to sync (${res.reason ?? "up to date"}).`);
        } else {
          toast.error(res.reason ?? "Failed to sync record to Zoho.");
        }
        await loadStatuses();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Failed to sync record to Zoho.");
      } finally {
        setSyncingRecordId(null);
      }
    },
    [entityType, loadStatuses, syncingRecordId],
  );

  return {
    connected,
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
      title="Fetch latest records from Zoho CRM"
    >
      {syncing ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <RefreshCw className="w-3.5 h-3.5" />
      )}
      <span>{syncing ? "Syncing Zoho..." : "Sync from Zoho"}</span>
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
            : "Synced to Zoho"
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
        title={
          statusInfo?.status === "CONFLICT"
            ? "Unresolved conflict — resolve in Integrations → Zoho CRM"
            : statusInfo?.externalId
              ? "Update mapped record in Zoho CRM"
              : "Push record to Zoho CRM"
        }
        className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text-primary hover:bg-surface-hover disabled:opacity-50"
      >
        {syncing ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <UploadCloud className="w-3 h-3" />
        )}
        <span>Sync to Zoho</span>
      </button>
    </div>
  );
}
