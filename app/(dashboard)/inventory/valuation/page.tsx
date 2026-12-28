"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { approveValuationMethod, fetchInventoryValuation } from "@/lib/api/stockControlApi";
import { fetchWarehouses } from "@/lib/api/inventoryApi";
import {
  DataTable,
  Field,
  FormModal,
  InventoryPage,
  StatCard,
  filterClass,
  inputClass,
  primaryButton,
  type ApiError,
} from "@/components/inventory/StockControlUI";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import type { InventoryValuation } from "@/types/stockControl";
import type { Warehouse } from "@/types/inventory";

const ACCOUNT_NAMES: Record<string, string> = {
  inventoryAccountId: "Inventory",
  cogsAccountId: "Cost of goods sold",
  grniAccountId: "Goods received, not invoiced",
  inventoryAdjustmentAccountId: "Inventory adjustments",
};

const methodName = (m: string) => m.charAt(0) + m.slice(1).toLowerCase().replace(/_/g, " ");

export default function InventoryValuationPage() {
  const { hasPermission, isAdmin } = useRBAC();
  const canApprove = isAdmin || hasPermission(PERMISSIONS.INVENTORY_VALUATION_APPROVE);

  const [data, setData] = useState<InventoryValuation | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchInventoryValuation({ warehouseId }));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [warehouseId]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    fetchWarehouses().then(setWarehouses).catch(() => setWarehouses([]));
  }, []);

  const approve = async () => {
    if (!data) return;
    setSaving(true);
    try {
      await approveValuationMethod({ method: data.valuationMethod, reference: reference.trim() });
      toast.success("Valuation method approved.");
      setOpen(false);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const gl = data?.generalLedger;

  return (
    <InventoryPage
      title="Inventory Valuation & GL"
      description="What stock is worth, item by item, and whether the ledgers agree."
      loading={loading}
      error={error}
      endpoint="/api/inventory/valuation"
      onRefresh={load}
      actions={
        data && !data.approval.approved && canApprove ? (
          <button type="button" onClick={() => setOpen(true)} className={primaryButton}>
            <CheckCircle2 size={14} /> Record finance approval
          </button>
        ) : undefined
      }
    >
      {data && gl && (
        <>
          {!data.approval.approved && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <p>
                Finance has not approved the valuation method yet. Stock is valued at{" "}
                {methodName(data.valuationMethod).toLowerCase()}, and inventory journals cannot be switched on until it is approved.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Method" value={methodName(data.valuationMethod)} />
            <StatCard label="Total stock value" value={formatCurrencyAmount(data.totalStockValue)} />
            <StatCard
              label="Balances vs movements"
              value={data.balancesMatchLedger ? "Quantities agree" : "Differences found"}
              tone={data.balancesMatchLedger ? "text-emerald-600" : "text-red-600"}
            />
            <StatCard label="Inventory journals" value={gl.autoPostInventory ? "On" : "Off"} />
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm text-xs space-y-3">
            <p className="font-bold text-gray-900">General ledger, all warehouses</p>
            {gl.accountBalance === null || gl.accountBalance === undefined ? (
              <p className="text-gray-600">No inventory account is mapped, so stock value cannot be compared with the ledger.</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {(
                  [
                    ["Stock value", formatCurrencyAmount(gl.stockValue)],
                    ["Inventory account balance", formatCurrencyAmount(gl.accountBalance)],
                    ["Difference", formatCurrencyAmount(gl.difference)],
                    ["Movements without a journal", gl.unpostedMovements ?? 0],
                    ["Journals not posted yet", gl.pendingJournals ?? 0],
                  ] as Array<[string, React.ReactNode]>
                ).map(([label, value]) => (
                  <div key={label}>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">{label}</p>
                    <p className="font-bold text-gray-900 mt-0.5">{value}</p>
                  </div>
                ))}
              </div>
            )}
            {Boolean(gl.difference) && (
              <p className="text-gray-600">
                Stock recorded before inventory journals were switched on has no journal. Finance needs to post an opening balance for it.
              </p>
            )}
            {gl.missingAccounts.length > 0 && (
              <p className="text-gray-600">
                Accounts still to map: {gl.missingAccounts.map((k) => ACCOUNT_NAMES[k] ?? k).join(", ")}.{" "}
                <Link href="/finance/gl-settings" className="text-blue-600 font-semibold hover:underline">
                  Open GL settings
                </Link>
              </p>
            )}
            {data.approval.approved && (
              <p className="text-gray-600">
                Method approved {formatShortDate(data.approval.approvedAt)}, reference {data.approval.reference}.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.warehouses.map((w) => (
              <StatCard key={w.warehouseId} label={w.warehouseName} value={formatCurrencyAmount(w.stockValue)} />
            ))}
          </div>
        </>
      )}

      <select
        aria-label="Warehouse"
        value={warehouseId}
        onChange={(e) => setWarehouseId(e.target.value)}
        className={filterClass}
      >
        <option value="">All warehouses</option>
        {warehouses.map((w) => (
          <option key={w.id} value={w.id}>
            {w.code} — {w.name}
          </option>
        ))}
      </select>

      <DataTable
        columns={["Item", "Warehouse", "Quantity", "Unit cost", "Stock value", "Qty per movements", "Value per movements", "Difference"]}
        loading={loading}
        isEmpty={!data?.items.length}
        empty="No stock to value."
      >
        {data?.items.map((i) => (
          <tr key={`${i.productId}-${i.warehouseId}`}>
            <td className="px-4 py-3">
              <Link href={`/inventory/movements?productId=${encodeURIComponent(i.productId)}&view=1`} className="font-semibold text-blue-600 hover:underline">
                {i.productName}
              </Link>
              <div className="text-[10px] font-mono text-gray-400">{i.sku}</div>
            </td>
            <td className="px-4 py-3 text-gray-700">{i.warehouseName}</td>
            <td className="px-4 py-3 font-bold">
              {i.quantity} {i.unitOfMeasure}
            </td>
            <td className="px-4 py-3">{formatCurrencyAmount(i.unitCost)}</td>
            <td className="px-4 py-3 font-bold">{formatCurrencyAmount(i.stockValue)}</td>
            <td className="px-4 py-3">{i.ledgerQuantity}</td>
            <td className="px-4 py-3">{formatCurrencyAmount(i.ledgerValue)}</td>
            <td className={`px-4 py-3 font-semibold ${i.quantityDifference || i.valueDifference ? "text-red-600" : "text-emerald-700"}`}>
              {i.quantityDifference || i.valueDifference
                ? `${i.quantityDifference} / ${formatCurrencyAmount(i.valueDifference)}`
                : "None"}
            </td>
          </tr>
        ))}
      </DataTable>

      <FormModal
        isOpen={open}
        title="Record finance approval"
        description={data ? `Approves ${methodName(data.valuationMethod).toLowerCase()} for this organization. It cannot be undone here.` : undefined}
        submitLabel="Record approval"
        saving={saving}
        onClose={() => setOpen(false)}
        onSubmit={approve}
      >
        <Field label="Approval reference *">
          <input
            required
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Memo, minutes, or ticket that records the decision"
            className={inputClass}
          />
        </Field>
      </FormModal>
    </InventoryPage>
  );
}
