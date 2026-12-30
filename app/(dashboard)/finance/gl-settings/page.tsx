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
import type { AccountType, GLAccount, GLSettings } from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";

const DEFAULT_SETTINGS: GLSettings = {
  baseCurrency: "INR",
  fiscalYearStartMonth: 4,
  requireJournalApproval: true,
  allowBackdatedPosting: false,
  autoPostInvoices: false,
  autoPostPayments: true,
  autoPostExpenses: false,
  autoPostPayables: false,
  autoPostInventory: false,
  makerCheckerThreshold: null,
  mappings: {},
};

interface MappingField {
  key: string;
  label: string;
  helper: string;
  types: AccountType[];
}

const MAPPING_SECTIONS: Array<{
  title: string;
  subtitle: string;
  fields: MappingField[];
}> = [
  {
    title: "Receivables, Cash, Bank & Gateway",
    subtitle: "Accounts used for sales invoices, customer receipts, advances, and refunds.",
    fields: [
      { key: "arAccountId", label: "Accounts Receivable (AR)", helper: "Control account for customer invoices & debit/credit notes", types: ["ASSET"] },
      { key: "defaultSalesAccountId", label: "Default Sales Revenue", helper: "Default income account on invoices, credit & debit notes", types: ["REVENUE"] },
      { key: "defaultCashAccountId", label: "Default Cash Account", helper: "Used for cash receipts & cash refunds", types: ["ASSET"] },
      { key: "defaultBankAccountId", label: "Default Bank Account", helper: "Used for bank/UPI/cheque receipts, refunds & payouts", types: ["ASSET"] },
      { key: "gatewayClearingAccountId", label: "Razorpay / Gateway Clearing", helper: "Clearing asset for Razorpay captures, settlements & refunds", types: ["ASSET"] },
      { key: "customerAdvanceAccountId", label: "Customer Advance Liability", helper: "Liability account for unallocated advances & advance refunds", types: ["LIABILITY"] },
    ],
  },
  {
    title: "GST Output Tax (Sales & Debit/Credit Notes)",
    subtitle: "Separate CGST, SGST, and IGST liability accounts selected by place of supply.",
    fields: [
      { key: "outputCgstAccountId", label: "Output CGST Payable", helper: "Intra-state sales CGST liability", types: ["LIABILITY"] },
      { key: "outputSgstAccountId", label: "Output SGST Payable", helper: "Intra-state sales SGST liability", types: ["LIABILITY"] },
      { key: "outputIgstAccountId", label: "Output IGST Payable", helper: "Inter-state sales IGST liability", types: ["LIABILITY"] },
    ],
  },
  {
    title: "GST Input Tax & TDS (Purchases & Vendor Bills)",
    subtitle: "Input tax credit asset accounts and TDS payable liability account.",
    fields: [
      { key: "inputCgstAccountId", label: "Input CGST Credit", helper: "Intra-state vendor bill CGST asset", types: ["ASSET"] },
      { key: "inputSgstAccountId", label: "Input SGST Credit", helper: "Intra-state vendor bill SGST asset", types: ["ASSET"] },
      { key: "inputIgstAccountId", label: "Input IGST Credit", helper: "Inter-state vendor bill IGST asset", types: ["ASSET"] },
      { key: "apAccountId", label: "Accounts Payable (AP)", helper: "Control account for vendor bills & payments", types: ["LIABILITY"] },
      { key: "tdsPayableAccountId", label: "TDS Payable", helper: "Withheld TDS liability on vendor bills", types: ["LIABILITY"] },
    ],
  },
  {
    title: "Banking & Inventory",
    subtitle: "Accounts for bank classification journals, settlements, and stock movements.",
    fields: [
      { key: "bankChargesAccountId", label: "Bank & Gateway Charges", helper: "Fees from bank statements & Razorpay settlements", types: ["EXPENSE"] },
      { key: "interestIncomeAccountId", label: "Bank Interest Income", helper: "Interest credits classified from bank statements", types: ["REVENUE"] },
      { key: "inventoryAccountId", label: "Inventory", helper: "Asset account holding the value of stock", types: ["ASSET"] },
      { key: "cogsAccountId", label: "Cost of Goods Sold", helper: "Expense recorded when stock is dispatched", types: ["EXPENSE"] },
      { key: "grniAccountId", label: "Goods Received, Not Invoiced", helper: "Liability between the receipt and the vendor bill", types: ["LIABILITY"] },
      { key: "inventoryAdjustmentAccountId", label: "Inventory Adjustments", helper: "Count differences and write-offs", types: ["EXPENSE"] },
    ],
  },
];

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April (India FY)" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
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
      setSettings({
        ...DEFAULT_SETTINGS,
        ...settingsRes,
        mappings: { ...(settingsRes.mappings || {}) },
      });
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

  const updateMapping = (key: string, value: string) => {
    setSettings((prev) => ({
      ...prev,
      mappings: {
        ...(prev.mappings || {}),
        [key]: value || null,
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      // Send only canonical policy fields + explicit `mappings` so legacy alias fields never overwrite changes.
      const payload: GLSettings = {
        baseCurrency: settings.baseCurrency || "INR",
        fiscalYearStartMonth: Number(settings.fiscalYearStartMonth) || 4,
        requireJournalApproval: Boolean(settings.requireJournalApproval),
        requireMakerChecker: Boolean(settings.requireJournalApproval),
        makerCheckerThreshold:
          settings.makerCheckerThreshold === "" || settings.makerCheckerThreshold === undefined
            ? null
            : settings.makerCheckerThreshold,
        allowBackdatedPosting: Boolean(settings.allowBackdatedPosting),
        autoPostInvoices: Boolean(settings.autoPostInvoices),
        autoPostPayments: Boolean(settings.autoPostPayments),
        autoPostExpenses: Boolean(settings.autoPostExpenses),
        autoPostPayables: Boolean(settings.autoPostPayables),
        autoPostInventory: Boolean(settings.autoPostInventory),
        mappings: settings.mappings || {},
      };
      const updated = await saveGLSettings(payload);
      setSettings({
        ...DEFAULT_SETTINGS,
        ...updated,
        mappings: { ...(updated.mappings || {}) },
      });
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
              Configure General Ledger account mappings (including GST, Cash/Bank, Gateway &amp; Advances) and posting governance rules.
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
        {!loading && accounts.length === 0 && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-sm">
            No active Chart of Accounts entries exist for this organization yet. Create or seed your Chart of Accounts before mapping GL accounts.
          </div>
        )}

        {MAPPING_SECTIONS.map((section) => (
          <div
            key={section.title}
            className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-gray-900">{section.title}</h2>
              <p className="text-xs text-gray-500">{section.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {section.fields.map((item) => {
                const eligibleAccounts = accounts.filter((acc) => item.types.includes(acc.type));
                const currentVal = settings.mappings?.[item.key] ?? "";
                const missingSelected =
                  Boolean(currentVal) && !eligibleAccounts.some((a) => a.id === currentVal);
                return (
                  <div key={item.key}>
                    <label htmlFor={item.key} className="block text-xs font-semibold text-gray-700 mb-1">
                      {item.label}{" "}
                      <span className="font-normal text-gray-400">({item.types.join("/")})</span>
                    </label>
                    <select
                      id={item.key}
                      disabled={!canManage || loading}
                      value={currentVal}
                      onChange={(e) => updateMapping(item.key, e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white disabled:bg-gray-50"
                    >
                      <option value="">Not configured</option>
                      {missingSelected && (
                        <option value={currentVal}>Invalid / inactive account ({currentVal})</option>
                      )}
                      {eligibleAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} - {acc.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-gray-400 mt-1">{item.helper}</p>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {/* Posting Governance Rules */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">Posting &amp; Control Rules</h2>
            <p className="text-xs text-gray-500">
              Server-enforced controls for fiscal calendar, maker-checker approval, backdated posting, and sub-ledger automation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-2">
            <div>
              <label htmlFor="baseCurrency" className="block text-xs font-semibold text-gray-700 mb-1">
                Base Currency (ISO)
              </label>
              <input
                id="baseCurrency"
                type="text"
                maxLength={3}
                disabled={!canManage || loading}
                value={settings.baseCurrency || "INR"}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, baseCurrency: e.target.value.toUpperCase() }))
                }
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white disabled:bg-gray-50"
              />
            </div>
            <div>
              <label htmlFor="fiscalYearStartMonth" className="block text-xs font-semibold text-gray-700 mb-1">
                Fiscal Year Start Month
              </label>
              <select
                id="fiscalYearStartMonth"
                disabled={!canManage || loading}
                value={settings.fiscalYearStartMonth ?? 4}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, fiscalYearStartMonth: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white disabled:bg-gray-50"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="makerCheckerThreshold" className="block text-xs font-semibold text-gray-700 mb-1">
                Maker-Checker Threshold (blank = all amounts)
              </label>
              <input
                id="makerCheckerThreshold"
                type="number"
                min="0"
                step="0.01"
                placeholder="No threshold (enforce all)"
                disabled={!canManage || loading}
                value={settings.makerCheckerThreshold ?? ""}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    makerCheckerThreshold: e.target.value === "" ? null : Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white disabled:bg-gray-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {[
              {
                key: "requireJournalApproval" as const,
                title: "Require Maker-Checker Approval",
                desc: "Prevents creators/requesters from approving their own journals, credit/debit notes, and write-offs.",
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
                key: "autoPostPayments" as const,
                title: "Auto-Post Customer Payments",
                desc: "Automatically post receipt/payment journals when payments settle.",
              },
              {
                key: "autoPostExpenses" as const,
                title: "Auto-Post Approved Expenses",
                desc: "Automatically create and post Expense journal entries on reimbursement.",
              },
              {
                key: "autoPostPayables" as const,
                title: "Auto-Post Vendor Payables",
                desc: "Automatically create and post AP journal entries when vendor bills are approved.",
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
