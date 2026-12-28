"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  SlidersHorizontal,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  fetchGLSettings,
  saveGLSettings,
  listGLAccounts,
} from "@/lib/api/finance/glApi";
import type { GLAccount, GLSettings } from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";

const DEFAULT_SETTINGS: GLSettings = {
  requireJournalApproval: true,
  allowBackdatedPosting: false,
  autoPostInvoices: false,
  autoPostExpenses: false,
  autoPostPayables: false,
  autoPostInventory: false,
};

const ACCOUNT_MAPPINGS: Array<{
  key: keyof Pick<
    GLSettings,
    | "defaultCashAccountId"
    | "defaultBankAccountId"
    | "defaultAccountsReceivableId"
    | "defaultAccountsPayableId"
    | "defaultSalesRevenueId"
    | "defaultTaxPayableAccountId"
    | "defaultTaxInputAccountId"
  >;
  label: string;
  helper: string;
}> = [
  { key: "defaultCashAccountId", label: "Default Cash Account", helper: "Used for cash receipts & petty cash" },
  { key: "defaultBankAccountId", label: "Default Bank Account", helper: "Primary operating bank GL account" },
  { key: "defaultAccountsReceivableId", label: "Accounts Receivable (AR)", helper: "Control account for customer invoices" },
  { key: "defaultAccountsPayableId", label: "Accounts Payable (AP)", helper: "Control account for vendor bills" },
  { key: "defaultSalesRevenueId", label: "Default Sales Revenue", helper: "Default income account on invoices" },
  { key: "defaultTaxPayableAccountId", label: "Output Tax / GST Payable", helper: "Tax collected on sales invoices" },
  { key: "defaultTaxInputAccountId", label: "Input Tax / GST Credit", helper: "Tax paid on vendor bills & expenses" },
];

/** Stored under `mappings`; inventory journals need all four. */
const INVENTORY_MAPPINGS = [
  { key: "inventoryAccountId", label: "Inventory", helper: "Asset account holding the value of stock", type: "ASSET" },
  { key: "cogsAccountId", label: "Cost of Goods Sold", helper: "Expense recorded when stock is dispatched", type: "EXPENSE" },
  { key: "grniAccountId", label: "Goods Received, Not Invoiced", helper: "Liability between the receipt and the vendor bill", type: "LIABILITY" },
  { key: "inventoryAdjustmentAccountId", label: "Inventory Adjustments", helper: "Count differences and write-offs", type: "EXPENSE" },
];

export default function GLSettingsPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const canView = isAdmin || hasAnyPermission(["ledger:settings:view", "finance.view"]);
  const canManage = isAdmin || hasAnyPermission(["ledger:settings:update", "finance.manage"]);

  const [settings, setSettings] = useState<GLSettings>(DEFAULT_SETTINGS);
  const [accounts, setAccounts] = useState<GLAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (permissionsLoaded && !canView) return;
    setLoading(true);
    setError(null);
    try {
      const [settingsRes, accountsRes] = await Promise.all([
        fetchGLSettings(),
        listGLAccounts({ status: "ACTIVE", page: 1, limit: 300 }),
      ]);
      setSettings({ ...DEFAULT_SETTINGS, ...settingsRes });
      setAccounts(accountsRes.items);
    } catch (err: any) {
      setError(err?.message || "Failed to load GL settings");
    } finally {
      setLoading(false);
    }
  }, [canView, permissionsLoaded]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (permissionsLoaded && !canView) {
    return (
      <FinanceAccessDenied
        title="GL Settings Restricted"
        message="You do not have permission to view General Ledger settings."
      />
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const updated = await saveGLSettings(settings);
      setSettings({ ...DEFAULT_SETTINGS, ...updated });
      setSavedNotice("GL settings saved successfully.");
    } catch (err: any) {
      setError(err?.message || "Failed to save GL settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <SlidersHorizontal size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">GL Settings</h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Configure default General Ledger account mappings and posting governance rules.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      <FinanceSubNav />

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center gap-2.5 text-sm">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 flex items-center gap-2.5 text-sm">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Default Account Mappings */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">Default Account Mappings</h2>
            <p className="text-xs text-gray-500">
              Control accounts used when generating automated or sub-ledger journal entries.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ACCOUNT_MAPPINGS.map((item) => (
              <div key={item.key}>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {item.label}
                </label>
                <select
                  disabled={!canManage || loading}
                  value={settings[item.key] ?? ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      [item.key]: e.target.value || null,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white disabled:bg-gray-50"
                >
                  <option value="">Not configured</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} - {acc.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">{item.helper}</p>
              </div>
            ))}
            {INVENTORY_MAPPINGS.map((item) => (
              <div key={item.key}>
                <label htmlFor={item.key} className="block font-semibold text-gray-800 mb-1">
                  {item.label}
                </label>
                <select
                  id={item.key}
                  disabled={!canManage || loading}
                  value={settings.mappings?.[item.key] || ""}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      mappings: { ...prev.mappings, [item.key]: e.target.value || null },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm"
                >
                  <option value="">Not configured</option>
                  {accounts
                    .filter((acc) => acc.type === item.type)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.code} - {acc.name}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">{item.helper}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Posting Governance Rules */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">Posting & Control Rules</h2>
            <p className="text-xs text-gray-500">
              Server-enforced controls for journal approval, backdated posting, and sub-ledger automation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {[
              {
                key: "requireJournalApproval" as const,
                title: "Require Journal Approval Before Posting",
                desc: "Drafts must be submitted and approved before impacting ledger balances.",
              },
              {
                key: "allowBackdatedPosting" as const,
                title: "Allow Backdated Posting",
                desc: "Permit posting into earlier open periods (still blocked for closed/locked periods).",
              },
              {
                key: "autoPostInvoices" as const,
                title: "Auto-Post Customer Invoices",
                desc: "Automatically create and post AR/Revenue journal entries when invoices are sent.",
              },
              {
                key: "autoPostExpenses" as const,
                title: "Auto-Post Approved Expenses",
                desc: "Automatically create and post Expense journal entries on reimbursement.",
              },
              {
                key: "autoPostPayables" as const,
                title: "Auto-Post Vendor Payables",
                desc: "Automatically create and post AP journal entries when vendor bills are recorded.",
              },
              {
                key: "autoPostInventory" as const,
                title: "Auto-Post Inventory Movements",
                desc: "Create journals for receipts, dispatches, returns, and adjustments. Needs finance approval of the valuation method and the four inventory accounts saved first.",
              },
            ].map((rule) => (
              <label
                key={rule.key}
                className="flex items-start gap-3 p-3.5 rounded-xl border border-gray-200 hover:bg-gray-50/70 cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={!canManage || loading}
                  checked={Boolean(settings[rule.key])}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [rule.key]: e.target.checked }))
                  }
                  className="mt-1 rounded border-gray-300 text-blue-600"
                />
                <div>
                  <span className="font-semibold text-gray-900 block">{rule.title}</span>
                  <span className="text-xs text-gray-500">{rule.desc}</span>
                </div>
              </label>
            ))}
          </div>
        </div>

        {canManage && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Save size={16} />
              <span>{saving ? "Saving..." : "Save GL Settings"}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
