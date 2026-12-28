"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "react-toastify";
import { CheckCircle2, Play, RotateCcw, Send, XCircle } from "lucide-react";
import {
  decideCountSession,
  fetchCountSession,
  recordCount,
  startCountSession,
  submitCountSession,
} from "@/lib/api/stockControlApi";
import {
  DataTable,
  Field,
  FormModal,
  HistoryModal,
  InventoryPage,
  StatCard,
  formatDateTime,
  inputClass,
  primaryButton,
  secondaryButton,
  type ApiError,
} from "@/components/inventory/StockControlUI";
import { AttachmentDownloadList, AttachmentUploader, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import type { CountLine, CountSession } from "@/types/stockControl";
import type { AttachmentRef } from "@/types/procurement";

type Dialog =
  | { type: "COUNT"; line: CountLine }
  | { type: "SUBMIT" }
  | { type: "APPROVE" | "REJECT" | "REQUEST_RECOUNT" };

const DIALOG_TEXT = {
  COUNT: { title: "Enter counted quantity", submit: "Save count" },
  SUBMIT: { title: "Submit for approval", submit: "Submit" },
  APPROVE: { title: "Approve count and adjust stock", submit: "Approve and post" },
  REJECT: { title: "Reject count", submit: "Reject" },
  REQUEST_RECOUNT: { title: "Ask for a recount", submit: "Request recount" },
};

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export default function StockCountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.INVENTORY_MANAGE);
  const canApprove = isAdmin || hasPermission(PERMISSIONS.INVENTORY_COUNTS_APPROVE);

  const [session, setSession] = useState<CountSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [quantity, setQuantity] = useState("");
  const [text, setText] = useState("");
  const [evidence, setEvidence] = useState<AttachmentRef[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [history, setHistory] = useState<CountLine | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSession(await fetchCountSession(id));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setSaving(true);
    try {
      await work();
      toast.success(done);
      setDialog(null);
      setSelected([]);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const open = (next: Dialog) => {
    setText(next.type === "COUNT" ? next.line.reason ?? "" : "");
    setQuantity("");
    setEvidence([]);
    setDialog(next);
  };

  const submit = () => {
    if (!dialog) return;
    const comment = text.trim() || undefined;
    if (dialog.type === "COUNT") {
      const { line } = dialog;
      run(
        () => recordCount(id, line.id, { quantity: Number(quantity), reason: comment, evidence }),
        `${line.product.name}: count saved.`
      );
    } else if (dialog.type === "SUBMIT") {
      run(() => submitCountSession(id, { notes: comment, evidence }), "Count submitted for approval.");
    } else {
      run(
        () =>
          decideCountSession(id, {
            action: dialog.type,
            comment,
            lineIds: dialog.type === "REQUEST_RECOUNT" ? selected : undefined,
          }),
        `${DIALOG_TEXT[dialog.type].title}: done.`
      );
    }
  };

  const status = session?.status;
  const counting = status === "IN_PROGRESS" && canManage;
  const deciding = status === "PENDING_APPROVAL" && canApprove;
  const summary = session?.summary;

  return (
    <InventoryPage
      title={session ? `Stock Count ${session.sessionNumber}` : "Stock Count"}
      description="Variance = counted quantity − system quantity. Stock changes only when the count is approved."
      loading={loading}
      error={error}
      endpoint="/api/inventory/counts/:id"
      onRefresh={load}
      actions={
        <>
          {status === "DRAFT" && canManage && (
            <button
              type="button"
              disabled={saving}
              onClick={() => run(() => startCountSession(id), "Count started. System quantities recorded.")}
              className={primaryButton}
            >
              <Play size={14} /> Start count
            </button>
          )}
          {counting && (
            <button type="button" onClick={() => open({ type: "SUBMIT" })} className={primaryButton}>
              <Send size={14} /> Submit for approval
            </button>
          )}
          {deciding && (
            <>
              <button
                type="button"
                disabled={selected.length === 0}
                title={selected.length ? undefined : "Tick the items to recount first"}
                onClick={() => open({ type: "REQUEST_RECOUNT" })}
                className={secondaryButton}
              >
                <RotateCcw size={14} /> Recount selected ({selected.length})
              </button>
              <button type="button" onClick={() => open({ type: "REJECT" })} className={secondaryButton}>
                <XCircle size={14} /> Reject
              </button>
              <button type="button" onClick={() => open({ type: "APPROVE" })} className={primaryButton}>
                <CheckCircle2 size={14} /> Approve
              </button>
            </>
          )}
        </>
      }
    >
      {session && summary && (
        <>
          <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            {(
              [
                ["Status", <ErpStatusBadge key="s" status={session.status} />],
                ["Warehouse", `${session.warehouse.name}${session.locationCode ? ` / ${session.locationCode}` : ""}`],
                ["Count date", formatShortDate(session.countDate)],
                ["Created by", session.createdByName || "—"],
                ["Assigned counter", session.assignedToName || "Anyone"],
                ["Submitted by", session.submittedByName || "—"],
                ["Decided by", session.decidedByName ? `${session.decidedByName}, ${formatDateTime(session.decidedAt)}` : "—"],
                ["Decision comment", session.decisionComment || "—"],
              ] as Array<[string, React.ReactNode]>
            ).map(([label, value]) => (
              <div key={label}>
                <p className="text-[11px] font-bold text-gray-400 uppercase mb-1">{label}</p>
                <div className="font-semibold text-gray-900">{value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <StatCard label="Counted" value={`${summary.counted} of ${summary.items}`} />
            <StatCard label="Exact match" value={summary.matched} tone="text-emerald-600" />
            <StatCard label={`Shortage (${summary.shortageItems} items)`} value={summary.shortageQuantity} tone="text-red-600" />
            <StatCard label={`Surplus (${summary.surplusItems} items)`} value={signed(summary.surplusQuantity)} tone="text-blue-600" />
            <StatCard label="Estimated value effect" value={formatCurrencyAmount(summary.estimatedNetValue)} />
          </div>

          <DataTable
            columns={[
              ...(deciding ? ["Recount?"] : []),
              "Item",
              "Bin",
              "System qty",
              "Counted qty",
              "Recount qty",
              "Variance",
              "Est. value",
              "Reason",
              "",
            ]}
            loading={false}
            isEmpty={session.lines.length === 0}
            empty="This count has no items."
          >
            {session.lines.map((l) => (
              <tr key={l.id} className={l.recountRequested ? "bg-amber-50/60" : undefined}>
                {deciding && (
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Recount ${l.product.name}`}
                      checked={selected.includes(l.id)}
                      onChange={(e) =>
                        setSelected((prev) => (e.target.checked ? [...prev, l.id] : prev.filter((x) => x !== l.id)))
                      }
                    />
                  </td>
                )}
                <td className="px-4 py-3">
                  <div className="font-semibold text-gray-900">{l.product.name}</div>
                  <div className="text-[10px] font-mono text-gray-400">
                    {l.product.sku} · {l.product.unitOfMeasure}
                  </div>
                </td>
                <td className="px-4 py-3 text-gray-700">{l.locationCode || "—"}</td>
                <td className="px-4 py-3">
                  {status === "DRAFT" ? "At start" : l.systemQuantity}
                  {l.countedQuantity !== null && l.systemQuantity !== l.snapshotQuantity && (
                    <div className="text-[11px] text-gray-500">{l.snapshotQuantity} at start; stock moved since</div>
                  )}
                </td>
                <td className="px-4 py-3 font-bold">{l.countedQuantity ?? "—"}</td>
                <td className="px-4 py-3 font-bold">
                  {l.recountQuantity ?? (l.recountRequested ? <span className="text-amber-700">Requested</span> : "—")}
                </td>
                <td
                  className={`px-4 py-3 font-extrabold ${
                    !l.variance ? "text-gray-700" : l.variance < 0 ? "text-red-600" : "text-blue-700"
                  }`}
                >
                  {l.variance === null ? "—" : signed(l.variance)}
                </td>
                <td className="px-4 py-3 text-gray-700">
                  {l.estimatedValue === null ? "—" : formatCurrencyAmount(l.estimatedValue)}
                </td>
                <td className="px-4 py-3 text-gray-700 max-w-[220px]">{l.reason || "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap space-x-3 font-semibold">
                  {counting && (
                    <button type="button" onClick={() => open({ type: "COUNT", line: l })} className="text-blue-600 hover:underline">
                      {l.countedQuantity === null ? "Count" : "Recount"}
                    </button>
                  )}
                  {l.entries.length > 0 && (
                    <button type="button" onClick={() => setHistory(l)} className="text-gray-500 hover:underline">
                      Entries ({l.entries.length})
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>

          {((session.evidence?.length ?? 0) > 0 || session.notes) && (
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm space-y-2 text-xs">
              <p className="font-bold text-gray-900">Notes and evidence</p>
              {session.notes && <p className="text-gray-700">{session.notes}</p>}
              <AttachmentDownloadList attachments={session.evidence ?? []} />
            </div>
          )}
        </>
      )}

      <FormModal
        isOpen={Boolean(dialog)}
        title={dialog ? DIALOG_TEXT[dialog.type].title : ""}
        description={
          dialog?.type === "COUNT"
            ? `${dialog.line.product.name}${dialog.line.locationCode ? ` · bin ${dialog.line.locationCode}` : ""}`
            : dialog?.type === "APPROVE" && summary
              ? `Posts ${summary.shortageItems + summary.surplusItems} adjustment(s) to the stock ledger.`
              : undefined
        }
        submitLabel={dialog ? DIALOG_TEXT[dialog.type].submit : ""}
        saving={saving}
        onClose={() => setDialog(null)}
        onSubmit={submit}
      >
        {dialog?.type === "COUNT" && (
          <Field label="Quantity on the shelf *">
            <input
              type="number"
              min="0"
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        <Field
          label={
            dialog?.type === "COUNT"
              ? "Reason for the difference (needed if it differs from the system)"
              : dialog?.type === "SUBMIT"
                ? "Notes"
                : dialog?.type === "APPROVE"
                  ? "Comment"
                  : "Comment *"
          }
        >
          <textarea
            rows={2}
            required={dialog?.type === "REJECT" || dialog?.type === "REQUEST_RECOUNT"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={inputClass}
          />
        </Field>
        {(dialog?.type === "COUNT" || dialog?.type === "SUBMIT") && (
          <AttachmentUploader label="Evidence" attachments={evidence} onChange={setEvidence} disabled={saving} />
        )}
      </FormModal>

      <HistoryModal
        title={`Count entries: ${history?.product.name ?? ""}`}
        onClose={() => setHistory(null)}
        items={
          history &&
          history.entries.map((e) => ({
            id: e.id,
            title: e.round === 1 ? "Original count" : `Recount ${e.round - 1}`,
            at: e.countedAt,
            by: e.countedByName,
            detail: `Counted ${e.quantity}, system ${e.systemQuantity}, variance ${signed(e.variance)}`,
            notes: e.reason,
            evidence: e.evidence,
          }))
        }
      />
    </InventoryPage>
  );
}
