"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  Info,
  Plus,
  RefreshCw,
  Scale,
  Settings2,
  ShieldAlert,
  Upload,
} from "lucide-react";
import {
  confirmGstFiling,
  correctTds,
  createTaxCreditDebitNote,
  createTaxRule,
  decideItc,
  decideTaxRule,
  fetchGstrReturns,
  fetchItc,
  fetchItcHistory,
  fetchTaxConfig,
  fetchTaxRegisters,
  fetchTdsReport,
  prepareOrValidateGstrReturn,
  reconcileItc,
  recordTdsDeduction,
  saveTaxConfig,
} from "@/lib/api/taxApi";
import { downloadCsvBlob } from "@/lib/api/paymentService";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { FormDialog, type DialogSpec } from "@/components/common/FormDialog";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/lib/constants/permissions";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { submitGstSetup } from "@/lib/utils/taxValidation";
import {
  buildRule,
  describeRule,
  parseSupplierStatement,
  ruleDialogFields,
  RULE_TYPES,
  STATEMENT_COLUMNS,
  SUPPLY_CATEGORIES,
  toCsv,
  type RuleType,
} from "@/lib/utils/taxHelpers";
import { Modal } from "@/components/ui/Modal";
import type {
  AuditEntry,
  GstReturnVersion,
  GstrReturnDataset,
  ItcListResponse,
  TaxConfigResponse,
  TaxRegisterEntry,
  TaxRegistersResponse,
  TaxRule,
  TdsDeductionRecord,
  TdsSummaryResponse,
} from "@/types/tax";

type TaxTab = "OVERVIEW" | "REGISTERS" | "ITC_NOTES" | "GSTR" | "TDS" | "SETUP";
const ruleStatus = (r: TaxRule) => (!r.isActive ? "INACTIVE" : r.approvedAt ? "APPROVED" : "PENDING_APPROVAL");
type LoadError = Error & { status?: number; endpointNotMounted?: boolean };

const ITC_STATUSES = ["ELIGIBLE", "PENDING", "DISPUTED", "INELIGIBLE"];
const RECONCILIATION_STATUSES = ["NOT_RECONCILED", "MATCHED", "MISMATCHED", "SUPPLIER_RECORD_MISSING", "RESOLVED"];
const label = (status: string) => status.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
const today = () => new Date().toISOString().split("T")[0];
const SMALL_BUTTON =
  "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-100";

const REGISTER_HEADER = [
  "Document", "Date", "Type", "Party", "GSTIN", "Place of supply", "Rule", "Taxable", "CGST", "SGST", "IGST", "Total tax",
  "ITC status", "Claimable", "Reconciliation", "Notes",
];
const registerCells = (r: TaxRegisterEntry) => [
  r.sourceInvoiceNumber, r.sourceDate, r.sourceType, r.partyName, r.partyGstin, r.placeOfSupply, r.taxRuleCode, r.taxableValue,
  r.cgstAmount, r.sgstAmount, r.igstAmount, r.totalTax, r.itcStatus === "N/A" ? "" : r.itcStatus, r.itcAmount, r.reconciliationStatus,
  [r.itcExceptionReason, ...(r.validationIssues ?? [])].filter(Boolean).join(" "),
];
const saveCsv = (name: string, rows: Parameters<typeof toCsv>[0]) =>
  downloadCsvBlob(new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8" }), name);

export default function TaxCompliancePage() {
  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.TAX_MANAGE);
  const canApprove = isAdmin || hasPermission(PERMISSIONS.TAX_APPROVE);

  const [tab, setTab] = useState<TaxTab>("OVERVIEW");
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  const [config, setConfig] = useState<TaxConfigResponse | null>(null);
  const [registers, setRegisters] = useState<TaxRegistersResponse | null>(null);
  const [returns, setReturns] = useState<GstrReturnDataset[]>([]);
  const [returnHistory, setReturnHistory] = useState<GstReturnVersion[]>([]);
  const [previewType, setPreviewType] = useState<"GSTR1" | "GSTR3B" | null>(null);
  const [busy, setBusy] = useState(false);
  const [itc, setItc] = useState<ItcListResponse | null>(null);
  const [itcStatus, setItcStatus] = useState("");
  const [itcReconciliation, setItcReconciliation] = useState("");
  const [tds, setTds] = useState<TdsSummaryResponse | null>(null);
  const [tdsSectionFilter, setTdsSectionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<LoadError | null>(null);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [history, setHistory] = useState<{ title: string; entries: AuditEntry[] } | null>(null);

  // GST Setup edit
  const [gstinInput, setGstinInput] = useState("");
  const [legalNameInput, setLegalNameInput] = useState("");
  const [filingFreqInput, setFilingFreqInput] = useState("MONTHLY");
  const [gstSetupError, setGstSetupError] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [newRuleType, setNewRuleType] = useState<RuleType>("GST");

  // Credit/Debit Note modal
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteType, setNoteType] = useState<"CREDIT_NOTE" | "DEBIT_NOTE">("CREDIT_NOTE");
  const [noteScope, setNoteScope] = useState<"SALES" | "PURCHASE">("SALES");
  const [noteSourceId, setNoteSourceId] = useState("");
  const [noteDate, setNoteDate] = useState(today);
  const [noteAmount, setNoteAmount] = useState("");
  const [noteReason, setNoteReason] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // Without figures from the server, show the error alone rather than zeros
  const shownTab = error && !registers && (error.status === 403 || tab === "OVERVIEW") ? null : tab;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, regRes, retRes, tdsRes, itcRes] = await Promise.allSettled([
        fetchTaxConfig(),
        fetchTaxRegisters(period),
        fetchGstrReturns(period),
        fetchTdsReport(period, tdsSectionFilter || undefined),
        fetchItc(period, itcStatus || undefined, itcReconciliation || undefined),
      ]);

      if (cfgRes.status === "fulfilled") {
        setConfig(cfgRes.value);
        setGstinInput(cfgRes.value.gstSetup.gstin || "");
        setLegalNameInput(cfgRes.value.gstSetup.legalName || "");
        setFilingFreqInput(cfgRes.value.gstSetup.filingFrequency || "MONTHLY");
      }
      // Figures of another period must not stay on screen after a failed request
      setRegisters(regRes.status === "fulfilled" ? regRes.value : null);
      setReturns(retRes.status === "fulfilled" ? retRes.value.returns : []);
      setReturnHistory(retRes.status === "fulfilled" ? retRes.value.history : []);
      setTds(tdsRes.status === "fulfilled" ? tdsRes.value : null);
      setItc(itcRes.status === "fulfilled" ? itcRes.value : null);
      const failed = [cfgRes, regRes, retRes, tdsRes, itcRes].find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      if (failed) setError(failed.reason);
    } finally {
      setLoading(false);
    }
  }, [period, tdsSectionFilter, itcStatus, itcReconciliation]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveGstSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGstSetupError(null);
    setSavingConfig(true);
    try {
      const result = await submitGstSetup(
        {
          gstin: gstinInput,
          legalName: legalNameInput,
          filingFrequency: filingFreqInput,
        },
        (normalized) => saveTaxConfig(normalized)
      );
      if (!result.ok) {
        setGstSetupError(result.error);
        toast.error(result.error);
        return;
      }
      setConfig(result.data);
      setGstinInput(result.data.gstSetup.gstin || "");
      setLegalNameInput(result.data.gstSetup.legalName || "");
      setFilingFreqInput(result.data.gstSetup.filingFrequency || "MONTHLY");
      toast.success("GST company setup updated.");
    } finally {
      setSavingConfig(false);
    }
  };

  const openAddRule = () =>
    setDialog({
      title: `Add ${RULE_TYPES[newRuleType]} rule`,
      description: "The rule is used only after a tax reviewer approves it.",
      submitLabel: "Save rule",
      fields: ruleDialogFields(newRuleType),
      submit: async (values) => {
        await createTaxRule(buildRule(newRuleType, values));
        toast.success("Rule saved. It is waiting for approval.");
        await load();
      },
    });

  const openRuleDecision = (rule: TaxRule, action: "APPROVE" | "DEACTIVATE") =>
    setDialog({
      title: `${label(action)} ${rule.code} v${rule.ruleVersion}`,
      description:
        action === "APPROVE"
          ? `${Number(rule.rate)}% · ${describeRule(rule)}. New documents use it from ${formatShortDate(rule.effectiveFrom)}.`
          : "New documents stop using this rule. Documents already issued keep their tax.",
      submitLabel: label(action),
      fields: [{ name: "reference", label: action === "APPROVE" ? "Approval reference" : "Reason", required: true }],
      submit: async (values) => {
        await decideTaxRule(rule.id, action, values.reference.trim());
        toast.success(`${rule.code} v${rule.ruleVersion} ${action === "APPROVE" ? "approved" : "deactivated"}.`);
        await load();
      },
    });

  const openItcDecision = (row: TaxRegisterEntry) =>
    setDialog({
      title: `Input tax credit of ${row.sourceInvoiceNumber}`,
      description: `${row.partyName} · tax ${formatCurrencyAmount(row.totalTax)}`,
      submitLabel: "Save decision",
      fields: [
        { name: "status", label: "Status", type: "select", required: true, value: row.itcStatus, options: ITC_STATUSES.map((s) => ({ value: s, label: label(s) })) },
        { name: "claimableAmount", label: "Claimable amount", type: "number", hint: "Used only for eligible credit. Empty means the full tax" },
        { name: "reason", label: "Reason", type: "textarea", required: true },
      ],
      submit: async (v) => {
        await decideItc(row.id, {
          status: v.status,
          reason: v.reason.trim(),
          ...(v.status === "ELIGIBLE" && v.claimableAmount ? { claimableAmount: Number(v.claimableAmount) } : {}),
        });
        toast.success("Credit updated.");
        await load();
      },
    });

  const openReconcile = () =>
    setDialog({
      title: `Compare with a supplier statement (${period})`,
      description: `Upload a CSV you received from the supplier or saved from the GST portal. Columns: ${STATEMENT_COLUMNS.join(", ")}.`,
      submitLabel: "Compare",
      fields: [
        { name: "source", label: "Where the file comes from", required: true, hint: "For example: GSTR-2B downloaded on 14 January" },
        { name: "file", label: "Statement (CSV)", type: "file", required: true },
      ],
      submit: async (v) => {
        const r = await reconcileItc({ period, source: v.source.trim(), records: parseSupplierStatement(v.file) });
        toast.success(
          `${r.matched} matched, ${r.mismatched} different, ${r.missingFromSupplier} not in the statement, ${r.notInBooks.length} not in your bills.`
        );
        await load();
      },
    });

  const openHistory = async (row: TaxRegisterEntry) => {
    try {
      setHistory({ title: row.sourceInvoiceNumber, entries: await fetchItcHistory(row.id) });
    } catch (err: any) {
      toast.error(err?.message);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(noteAmount);
    if (!noteSourceId || !Number.isFinite(amt) || amt <= 0 || !noteReason.trim()) {
      toast.error("Source document, positive taxable adjustment, and reason are required.");
      return;
    }
    setSavingNote(true);
    try {
      await createTaxCreditDebitNote({
        noteType,
        registerScope: noteScope,
        sourceInvoiceId: noteSourceId,
        noteDate,
        reason: noteReason.trim(),
        taxableAdjustment: amt,
      });
      toast.success(`${noteType.replace("_", " ")} created.`);
      setNoteModalOpen(false);
      setNoteAmount("");
      setNoteReason("");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create credit/debit note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleGstrAction = async (
    returnType: "GSTR1" | "GSTR3B",
    action: "PREPARE" | "VALIDATE" | "EXPORT"
  ) => {
    setBusy(true);
    try {
      const res = await prepareOrValidateGstrReturn({ returnType, period, action });
      if (action === "EXPORT") {
        saveCsv(`${returnType}_${period}_v${res.version}.csv`, [
          REGISTER_HEADER,
          ...res.rows.map(registerCells),
          [],
          ["Output supplies", "Rate %", "Taxable", "CGST", "SGST", "IGST", "Total tax"],
          ...res.byRate.map((g) => [SUPPLY_CATEGORIES[g.category] ?? label(g.category), g.taxRate, g.taxable, g.cgst, g.sgst, g.igst, g.tax]),
          ["Total", "", res.taxableTotal, res.cgstTotal, res.sgstTotal, res.igstTotal, res.outputTaxTotal],
        ]);
      }
      toast.success(
        action === "PREPARE" ? `${returnType} draft prepared.` : action === "VALIDATE" ? `${returnType} is ready for review.` : `${returnType} exported. It has not been filed.`
      );
      await load();
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action.toLowerCase()} ${returnType}.`);
    } finally {
      setBusy(false);
    }
  };

  const openFilingConfirmation = (ds: GstrReturnDataset) =>
    setDialog({
      title: `Record the filing of ${ds.returnType} (${period})`,
      description: "Only for a return you have already filed on the GST portal. Copy the details from its acknowledgement.",
      submitLabel: "Record filing",
      fields: [
        { name: "filingReference", label: "Acknowledgement number (ARN)", required: true },
        { name: "filedAt", label: "Filed on", type: "date", required: true },
        { name: "evidence", label: "Where the acknowledgement is kept", required: true },
      ],
      submit: async (v) => {
        await confirmGstFiling(ds.id!, { filingReference: v.filingReference.trim(), filedAt: v.filedAt, evidence: v.evidence.trim() });
        toast.success("Filing recorded.");
        await load();
      },
    });

  const tdsRules = (config?.rules ?? []).filter((r) => r.taxType === "TDS");
  const tdsSections = Array.from(new Set(tdsRules.filter((r) => r.approvedAt && r.isActive && r.section).map((r) => r.section as string)));

  const openRecordTds = () =>
    setDialog({
      title: "Record TDS on a payment without a bill",
      description: "TDS on vendor bills is recorded when the bill is approved. The approved rule sets the rate and thresholds here too.",
      submitLabel: "Calculate and record",
      fields: [
        { name: "sectionCode", label: "Section", type: "select", required: true, options: tdsSections.map((s) => ({ value: s, label: s })) },
        { name: "deducteeName", label: "Deductee name", required: true },
        { name: "deducteePan", label: "Deductee PAN" },
        { name: "deducteeCategory", label: "Deductee category", hint: "As named in the rule, if the rule depends on it" },
        { name: "sourceBillNumber", label: "Bill number" },
        { name: "grossAmount", label: "Amount", type: "number", required: true },
        { name: "paymentDate", label: "Payment date", type: "date", required: true, value: today() },
      ],
      submit: async (v) => {
        const saved = await recordTdsDeduction({
          sectionCode: v.sectionCode,
          deducteeName: v.deducteeName.trim(),
          deducteePan: v.deducteePan.trim().toUpperCase() || undefined,
          deducteeCategory: v.deducteeCategory.trim() || undefined,
          sourceBillNumber: v.sourceBillNumber.trim() || undefined,
          paymentDate: v.paymentDate,
          grossAmount: Number(v.grossAmount),
        });
        toast.success(saved.tdsAmount > 0 ? `TDS of ${formatCurrencyAmount(saved.tdsAmount)} recorded.` : `No TDS: ${saved.reason}`);
        await load();
      },
    });

  const openCorrectTds = (row: TdsDeductionRecord) =>
    setDialog({
      title: `Correct TDS of ${row.sourceBillNumber || row.deducteeName}`,
      description: `Now ${formatCurrencyAmount(row.tdsAmount)}. The old entry is reversed and kept.`,
      submitLabel: "Correct",
      fields: [
        { name: "tdsAmount", label: "Correct TDS amount", type: "number", required: true, hint: "0 cancels the deduction" },
        { name: "reason", label: "Reason", type: "textarea", required: true },
      ],
      submit: async (v) => {
        await correctTds(row.id, Number(v.tdsAmount), v.reason.trim());
        toast.success("TDS corrected.");
        await load();
      },
    });

  const summary = registers?.summary;
  const gstr1 = returns.find((r) => r.returnType === "GSTR1");
  const gstr3b = returns.find((r) => r.returnType === "GSTR3B");
  const noteSources = (noteScope === "SALES" ? registers?.salesRegister : registers?.purchaseRegister)?.filter(
    (r) => r.status === "ACTIVE" && (r.sourceType === "INVOICE" || r.sourceType === "VENDOR_BILL")
  );
  const previewDataset = previewType && returns.find((r) => r.returnType === previewType);

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            GST, Input Tax Credit (ITC) &amp; TDS Compliance
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Authoritative backend tax registers, credit/debit notes, GSTR-1/GSTR-3B preparation, and statutory TDS reporting.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
          />
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="bg-white border border-gray-200 rounded-2xl p-1.5 shadow-sm overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {(
            [
              { id: "OVERVIEW", label: "Tax Summary", icon: Scale },
              { id: "REGISTERS", label: "Sales & Purchase Registers", icon: FileSpreadsheet },
              { id: "ITC_NOTES", label: "ITC & Credit/Debit Notes", icon: AlertTriangle },
              { id: "GSTR", label: "GSTR-1 & GSTR-3B Prep", icon: FileCheck2 },
              { id: "TDS", label: "TDS Rules & Deductions", icon: Info },
              { id: "SETUP", label: "GST Setup & Rules", icon: Settings2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  tab === t.id
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error?.status === 403 ? (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Access restricted</p>
            <p className="mt-0.5">You do not have permission to view GST and TDS records. Ask an administrator for the tax view right.</p>
          </div>
        </div>
      ) : (
        error && <ErpErrorBanner error={error} endpoint="/api/tax/*" onRetry={load} />
      )}

      {config?.gstSetup?.missingGstinFlag && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-red-800">
          <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Company GSTIN Missing or Unverified</p>
            <p className="mt-0.5">
              Configure your GSTIN in the GST Setup tab before preparing GSTR-1 / GSTR-3B return datasets.
            </p>
          </div>
        </div>
      )}

      {/* OVERVIEW */}
      {shownTab === "OVERVIEW" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Output GST</p>
              <p className="text-xl font-extrabold text-gray-900 mt-1">
                {formatCurrencyAmount(summary?.outputTaxTotal)}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Eligible ITC</p>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">
                {formatCurrencyAmount(summary?.eligibleItcTotal)}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Ineligible ITC</p>
              <p className="text-xl font-extrabold text-amber-600 mt-1">
                {formatCurrencyAmount(summary?.ineligibleItcTotal)}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Net GST Payable</p>
              <p className="text-xl font-extrabold text-blue-600 mt-1">
                {formatCurrencyAmount(summary?.netGstPayable)}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">TDS Deducted</p>
              <p className="text-xl font-extrabold text-indigo-600 mt-1">
                {formatCurrencyAmount(summary?.tdsDeductedTotal ?? tds?.totalTdsDeducted)}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Tax Exceptions</p>
              <p className="text-xl font-extrabold text-red-600 mt-1">
                {summary?.exceptionCount ?? registers?.itcExceptions?.length ?? 0}
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm text-xs space-y-2">
            <h2 className="text-sm font-bold text-gray-900">Period Tax Reconciliation ({period})</h2>
            <p className="text-gray-600">
              All tax amounts, ITC eligibility, and net liabilities above are taken from issued invoices, approved vendor bills, and credit/debit notes. Net GST payable counts only credit marked eligible.
            </p>
            <div className="flex flex-wrap gap-6 pt-2 text-gray-800">
              <span>Credit Note Tax Delta: <strong>{formatCurrencyAmount(summary?.creditNoteTaxDelta)}</strong></span>
              <span>Debit Note Tax Delta: <strong>{formatCurrencyAmount(summary?.debitNoteTaxDelta)}</strong></span>
              <span>Sales Entries: <strong>{registers?.salesRegister?.length || 0}</strong></span>
              <span>Purchase Entries: <strong>{registers?.purchaseRegister?.length || 0}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* SALES & PURCHASE REGISTERS */}
      {shownTab === "REGISTERS" && (
        <div className="space-y-6">
          {[
            { title: "Sales Tax Register (Output Tax)", rows: registers?.salesRegister || [] },
            { title: "Purchase Tax Register (Input Tax)", rows: registers?.purchaseRegister || [] },
          ].map((section) => (
            <div
              key={section.title}
              className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">{section.title}</h2>
                <span className="text-xs text-gray-500">{section.rows.length} record(s)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                      <th className="px-4 py-3">Source Invoice / Date</th>
                      <th className="px-4 py-3">Party &amp; GSTIN</th>
                      <th className="px-4 py-3">Tax Rule &amp; Place</th>
                      <th className="px-4 py-3">Taxable</th>
                      <th className="px-4 py-3">CGST / SGST / IGST</th>
                      <th className="px-4 py-3">Total Tax</th>
                      <th className="px-4 py-3">Flags / ITC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {section.rows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                          No entries for {period}.
                        </td>
                      </tr>
                    ) : (
                      section.rows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-3">
                            <div className="font-bold text-gray-900">{row.sourceInvoiceNumber}</div>
                            <div className="text-[10px] text-gray-500">
                              {formatShortDate(row.sourceDate)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900">{row.partyName}</div>
                            <div
                              className={`text-[10px] font-mono ${
                                row.missingPartyGstin ? "text-red-600 font-bold" : "text-gray-500"
                              }`}
                            >
                              {row.partyGstin || "MISSING GSTIN"}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-gray-700">
                            {row.taxRuleCode ? (
                              <>{row.taxRuleCode} <span className="text-gray-400">v{row.taxRuleVersion}</span></>
                            ) : (
                              "No rule"
                            )}
                            <div className="text-[10px]">{row.placeOfSupply || "Place of supply not known"}</div>
                          </td>
                          <td className="px-4 py-3">{formatCurrencyAmount(row.taxableValue)}</td>
                          <td className="px-4 py-3 text-gray-700">
                            {formatCurrencyAmount(row.cgstAmount)} / {formatCurrencyAmount(row.sgstAmount)} /{" "}
                            {formatCurrencyAmount(row.igstAmount)}
                          </td>
                          <td className="px-4 py-3 font-bold text-gray-900">
                            {formatCurrencyAmount(row.totalTax)}
                          </td>
                          <td className="px-4 py-3 space-y-1">
                            {row.itcStatus && row.itcStatus !== "N/A" && (
                              <ErpStatusBadge status={row.itcStatus} />
                            )}
                            {row.status !== "ACTIVE" && <ErpStatusBadge status={row.status} />}
                            {row.validationIssues?.map((issue) => (
                              <span key={issue} className="block text-[10px] font-bold text-amber-700">
                                {issue}
                              </span>
                            ))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ITC & CREDIT/DEBIT NOTES */}
      {shownTab === "ITC_NOTES" && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Input Tax Credit by Bill</h2>
                <p className="text-xs text-gray-500">
                  Tax {formatCurrencyAmount(itc?.totals.taxAmount)} · claimable {formatCurrencyAmount(itc?.totals.claimable)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Eligibility"
                  value={itcStatus}
                  onChange={(e) => setItcStatus(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
                >
                  <option value="">All eligibility</option>
                  {ITC_STATUSES.map((s) => (
                    <option key={s} value={s}>{label(s)}</option>
                  ))}
                </select>
                <select
                  aria-label="Reconciliation"
                  value={itcReconciliation}
                  onChange={(e) => setItcReconciliation(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
                >
                  <option value="">All reconciliation</option>
                  {RECONCILIATION_STATUSES.map((s) => (
                    <option key={s} value={s}>{label(s)}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!itc?.records.length}
                  onClick={() => saveCsv(`ITC_${period}.csv`, [["Period", ...REGISTER_HEADER], ...(itc?.records ?? []).map((r) => [r.period, ...registerCells(r)])])}
                  className={`${SMALL_BUTTON} disabled:opacity-50`}
                >
                  <Download size={13} /> Export CSV
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={openReconcile}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                  >
                    <Upload size={13} /> Compare Statement
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Bill / Period</th>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Tax</th>
                    <th className="px-4 py-3">Claimable</th>
                    <th className="px-4 py-3">Eligibility</th>
                    <th className="px-4 py-3">Reconciliation</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {!itc?.records.length ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                        {loading ? "Loading…" : `No input tax records for ${period} with these filters.`}
                      </td>
                    </tr>
                  ) : (
                    itc.records.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-gray-900">{r.sourceInvoiceNumber}</div>
                          <div className="text-[10px] text-gray-500">{formatShortDate(r.sourceDate)} · {r.period}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{r.partyName}</div>
                          <div className="text-[10px] font-mono text-gray-500">{r.partyGstin || "No GSTIN"}</div>
                        </td>
                        <td className="px-4 py-3 font-bold">{formatCurrencyAmount(r.totalTax)}</td>
                        <td className="px-4 py-3">{formatCurrencyAmount(r.itcAmount)}</td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={r.status === "ACTIVE" ? r.itcStatus : r.status} />
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={r.reconciliationStatus || "NOT_RECONCILED"} />
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-xs">{r.itcExceptionReason || "—"}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button type="button" onClick={() => openHistory(r)} className={SMALL_BUTTON}>History</button>
                          {canManage && r.status === "ACTIVE" && (
                            <button type="button" onClick={() => openItcDecision(r)} className={SMALL_BUTTON}>Decide</button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-gray-900">Credit &amp; Debit Notes</h2>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Plus size={13} /> Issue Credit / Debit Note
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Note #</th>
                    <th className="px-4 py-3">Type / Scope</th>
                    <th className="px-4 py-3">Party / Reason</th>
                    <th className="px-4 py-3">Tax Adjustment</th>
                    <th className="px-4 py-3">Total Adjustment</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {!registers?.creditDebitNotes?.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                        No credit or debit notes issued in {period}.
                      </td>
                    </tr>
                  ) : (
                    registers.creditDebitNotes.map((n) => (
                      <tr key={n.id}>
                        <td className="px-4 py-3 font-bold text-gray-900">{n.noteNumber}</td>
                        <td className="px-4 py-3">
                          {n.noteType.replace("_", " ")} ({n.registerScope})
                        </td>
                        <td className="px-4 py-3">
                          <div>{n.partyName}</div>
                          <div className="text-[10px] text-gray-500">{n.reason}</div>
                        </td>
                        <td className="px-4 py-3">{formatCurrencyAmount(n.taxAdjustment)}</td>
                        <td className="px-4 py-3 font-bold">
                          {formatCurrencyAmount(n.totalAdjustment)}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={n.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* GSTR-1 & GSTR-3B PREPARATION */}
      {shownTab === "GSTR" && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-3 text-xs text-blue-900">
            <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Preparation &amp; Export vs Government Portal Filing</p>
              <p className="mt-0.5">
                These screens prepare, validate, and export GSTR-1 and GSTR-3B datasets reconciled against source registers. Government GSTN portal filing is not connected: a return shows as filed only after an authorised person records the portal&apos;s acknowledgement number.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {(["GSTR1", "GSTR3B"] as const).map((rtype) => {
              const ds = rtype === "GSTR1" ? gstr1 : gstr3b;
              return (
                <div
                  key={rtype}
                  className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-gray-900">
                        {rtype === "GSTR1" ? "GSTR-1 (Outward Supplies)" : "GSTR-3B (Monthly Summary)"}
                      </h2>
                      <p className="text-gray-500 mt-0.5">Period: {period}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <ErpStatusBadge status={ds?.preparationStatus || "NOT_STARTED"} />
                      <ErpStatusBadge
                        status={ds?.filingStatus || "PORTAL_FILING_NOT_CONNECTED"}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Taxable Value</p>
                      <p className="font-bold text-gray-900 mt-0.5">
                        {formatCurrencyAmount(ds?.taxableTotal)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Transactions</p>
                      <p className="font-bold text-gray-900 mt-0.5">{ds?.transactionCount ?? 0}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">CGST / SGST / IGST</p>
                      <p className="font-semibold text-gray-800 mt-0.5">
                        {formatCurrencyAmount(ds?.cgstTotal)} / {formatCurrencyAmount(ds?.sgstTotal)} /{" "}
                        {formatCurrencyAmount(ds?.igstTotal)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Reconciliation</p>
                      <p className="font-bold mt-0.5 text-gray-900">
                        {!ds ? "Not prepared" : ds.reconciledWithRegisters ? "Agrees with posted documents" : "Differs from posted documents"}
                      </p>
                    </div>
                    {ds?.returnType === "GSTR3B" && (
                      <>
                        <div>
                          <p className="text-[10px] font-bold text-gray-400 uppercase">ITC Claimed</p>
                          <p className="font-bold text-gray-900 mt-0.5">{formatCurrencyAmount(ds.itcClaimedTotal)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-gray-400 uppercase">Net Payable</p>
                          <p className="font-bold text-gray-900 mt-0.5">{formatCurrencyAmount(ds.netPayableTotal)}</p>
                        </div>
                      </>
                    )}
                    {ds?.filingReference && (
                      <p className="col-span-2 font-semibold text-emerald-700">
                        Filed on {formatShortDate(ds.filedAt)} · ARN {ds.filingReference}
                      </p>
                    )}
                  </div>

                  {ds?.validationErrors && ds.validationErrors.length > 0 && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-1 max-h-48 overflow-y-auto">
                      <p className="font-bold text-red-800">
                        Validation Issues ({ds.validationErrors.length})
                      </p>
                      {ds.validationErrors.map((err, i) => (
                        <p key={i} className={err.severity === "ERROR" ? "text-red-700" : "text-amber-700"}>
                          • {err.severity === "ERROR" ? "Must fix" : "Check"}: {err.message}
                          {err.sourceInvoiceNumber ? ` (${err.sourceInvoiceNumber})` : ""}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    {canManage && !ds?.filingReference && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGstrAction(rtype, "PREPARE")}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
                      >
                        {ds ? "Prepare Again" : "Prepare Draft"}
                      </button>
                    )}
                    {canManage && ds?.preparationStatus === "DRAFT" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGstrAction(rtype, "VALIDATE")}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 size={13} /> Validate for Review
                      </button>
                    )}
                    {canManage && ds && ds.preparationStatus !== "DRAFT" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGstrAction(rtype, "EXPORT")}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold disabled:opacity-50"
                      >
                        <Download size={13} /> Export CSV
                      </button>
                    )}
                    {ds && (
                      <button
                        type="button"
                        onClick={() => setPreviewType(rtype)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold"
                      >
                        <Eye size={13} /> Preview
                      </button>
                    )}
                    {canApprove && ds?.preparationStatus === "EXPORTED" && !ds.filingReference && (
                      <button
                        type="button"
                        onClick={() => openFilingConfirmation(ds)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold"
                      >
                        <FileCheck2 size={13} /> Record Filing
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {previewDataset && (
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">
                  {previewDataset.returnType} preview · {period} · version {previewDataset.version}
                </h2>
                <button type="button" onClick={() => setPreviewType(null)} className={SMALL_BUTTON}>Close</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                      {["Output supplies", "Rate", "Taxable", "CGST", "SGST", "IGST", "Total tax"].map((h) => (
                        <th key={h} className="px-4 py-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {previewDataset.byRate.map((g) => (
                      <tr key={`${g.category}-${g.taxRate}`}>
                        <td className="px-4 py-2.5 font-semibold">{SUPPLY_CATEGORIES[g.category] ?? label(g.category)}</td>
                        <td className="px-4 py-2.5">{g.taxRate === null ? "Not set" : `${g.taxRate}%`}</td>
                        {[g.taxable, g.cgst, g.sgst, g.igst, g.tax].map((v, i) => (
                          <td key={i} className="px-4 py-2.5">{formatCurrencyAmount(v)}</td>
                        ))}
                      </tr>
                    ))}
                    <tr className="font-bold bg-gray-50">
                      <td className="px-4 py-2.5" colSpan={2}>Total</td>
                      {[previewDataset.taxableTotal, previewDataset.cgstTotal, previewDataset.sgstTotal, previewDataset.igstTotal, previewDataset.outputTaxTotal].map((v, i) => (
                        <td key={i} className="px-4 py-2.5">{formatCurrencyAmount(v)}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="overflow-x-auto max-h-96 overflow-y-auto border-t border-gray-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                      {["Document", "Date", "Party", "Place of supply", "Taxable", "Tax"].map((h) => (
                        <th key={h} className="px-4 py-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {previewDataset.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-gray-900">{r.sourceInvoiceNumber}</div>
                          <div className="text-[10px] text-gray-500">{label(r.sourceType)}{r.status !== "ACTIVE" && ` · ${label(r.status)}`}</div>
                        </td>
                        <td className="px-4 py-2.5">{formatShortDate(r.sourceDate)}</td>
                        <td className="px-4 py-2.5">{r.partyName || "—"}</td>
                        <td className="px-4 py-2.5">{r.placeOfSupply || "Not known"}</td>
                        <td className="px-4 py-2.5">{formatCurrencyAmount(r.taxableValue)}</td>
                        <td className="px-4 py-2.5 font-bold">{formatCurrencyAmount(r.totalTax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {returnHistory.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm text-xs space-y-1.5">
              <h2 className="text-sm font-bold text-gray-900">Versions prepared for {period}</h2>
              {returnHistory.map((h) => (
                <p key={h.id} className="text-gray-700">
                  {h.returnType} v{h.version} · {label(h.status)} · prepared {formatShortDate(h.preparedAt)}
                  {h.exportedAt && ` · exported ${formatShortDate(h.exportedAt)}`}
                  {h.filingReference && ` · ARN ${h.filingReference}`}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TDS REPORTING */}
      {shownTab === "TDS" && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  TDS Sections, Rates &amp; Thresholds
                </h2>
                <p className="text-xs text-gray-500">
                  Only approved rules in force on the bill date are used.
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={openRecordTds}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Plus size={13} /> Record TDS Deduction
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-2.5">Section</th>
                    <th className="px-4 py-2.5">Deductee Category</th>
                    <th className="px-4 py-2.5">Rate</th>
                    <th className="px-4 py-2.5">Single / Annual Threshold</th>
                    <th className="px-4 py-2.5">In Force</th>
                    <th className="px-4 py-2.5">Rule Version</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {!tdsRules.length ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-gray-400">
                        No TDS rules yet. Add them in GST Setup &amp; Rules with values from your tax reviewer.
                      </td>
                    </tr>
                  ) : (
                    tdsRules.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-mono font-bold text-gray-900">{r.section}</div>
                          <div className="text-[10px] text-gray-500">{r.description}</div>
                        </td>
                        <td className="px-4 py-2.5 text-gray-700">{r.params?.deducteeCategories?.join(", ") || "All"}</td>
                        <td className="px-4 py-2.5 font-bold">{Number(r.rate)}%</td>
                        <td className="px-4 py-2.5">
                          {[r.params?.singleThreshold, r.params?.annualThreshold].map((t) => (t == null ? "None" : formatCurrencyAmount(t))).join(" / ")}
                        </td>
                        <td className="px-4 py-2.5">
                          {formatShortDate(r.effectiveFrom)} – {r.effectiveTo ? formatShortDate(r.effectiveTo) : "open"}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-gray-500">{r.code} v{r.ruleVersion}</td>
                        <td className="px-4 py-2.5"><ErpStatusBadge status={ruleStatus(r)} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  TDS Deduction Report ({period})
                </h2>
                <p className="text-xs text-gray-500">
                  Deducted {formatCurrencyAmount(tds?.totalTdsDeducted)}
                  {tds?.reconciliation && (tds.reconciliation.reconciled ? " · agrees with the vendor bills" : ` · vendor bills show ${formatCurrencyAmount(tds.reconciliation.billTds)}`)}
                </p>
              </div>
              <select
                value={tdsSectionFilter}
                onChange={(e) => setTdsSectionFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
              >
                <option value="">All Sections</option>
                {tdsSections.map((s) => (
                  <option key={s} value={s}>
                    Section {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Deductee &amp; PAN</th>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3">Source Bill / Date</th>
                    <th className="px-4 py-3">Bill Amount</th>
                    <th className="px-4 py-3">Base × Rate / TDS</th>
                    <th className="px-4 py-3">Status &amp; Reason</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {!tds?.deductions?.length ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                        No TDS deductions recorded for {period}.
                      </td>
                    </tr>
                  ) : (
                    tds.deductions.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-gray-900">{d.deducteeName}</div>
                          <div
                            className={`text-[10px] font-mono ${
                              d.missingPanFlag ? "text-red-600 font-bold" : "text-gray-500"
                            }`}
                          >
                            {d.deducteePan || "MISSING PAN"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold">{d.sectionCode}</td>
                        <td className="px-4 py-3">
                          <div>{d.sourceBillNumber || "—"}</div>
                          <div className="text-[10px] text-gray-500">
                            {formatShortDate(d.paymentDate)}
                          </div>
                        </td>
                        <td className="px-4 py-3">{formatCurrencyAmount(d.grossAmount)}</td>
                        <td className="px-4 py-3">
                          <div className="text-gray-700">
                            {formatCurrencyAmount(d.deductionBase)} × {d.tdsRatePercent}%
                          </div>
                          <div className="font-bold text-gray-900">{formatCurrencyAmount(d.tdsAmount)}</div>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <ErpStatusBadge status={d.status} />
                          <div className="text-[10px] text-gray-600 mt-0.5">{d.reason}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canApprove && (d.status === "DEDUCTED" || d.status === "NOT_DEDUCTED") && (
                            <button type="button" onClick={() => openCorrectTds(d)} className={SMALL_BUTTON}>Correct</button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* GST SETUP & TAX CLASSIFICATIONS */}
      {shownTab === "SETUP" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveGstSetup}
            noValidate
            className="lg:col-span-4 bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-4 text-xs"
          >
            <h2 className="text-sm font-bold text-gray-900">Company GST Setup</h2>
            {gstSetupError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium"
              >
                {gstSetupError}
              </div>
            )}
            <div>
              <label className="block font-semibold text-gray-700 mb-1">GSTIN *</label>
              <input
                type="text"
                required
                aria-invalid={Boolean(gstSetupError && /gstin/i.test(gstSetupError))}
                value={gstinInput}
                onChange={(e) => {
                  setGstinInput(e.target.value);
                  if (gstSetupError) setGstSetupError(null);
                }}
                placeholder="29ABCDE1234F1Z5"
                className={`w-full px-3 py-2 rounded-xl border font-mono uppercase ${
                  gstSetupError && /gstin/i.test(gstSetupError)
                    ? "border-red-400 focus:outline-red-500"
                    : "border-gray-200"
                }`}
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Registered Legal Name *</label>
              <input
                type="text"
                required
                aria-invalid={Boolean(gstSetupError && /legal name/i.test(gstSetupError))}
                value={legalNameInput}
                onChange={(e) => {
                  setLegalNameInput(e.target.value);
                  if (gstSetupError) setGstSetupError(null);
                }}
                className={`w-full px-3 py-2 rounded-xl border ${
                  gstSetupError && /legal name/i.test(gstSetupError)
                    ? "border-red-400 focus:outline-red-500"
                    : "border-gray-200"
                }`}
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Filing Frequency</label>
              <select
                value={filingFreqInput}
                onChange={(e) => {
                  setFilingFreqInput(e.target.value);
                  if (gstSetupError) setGstSetupError(null);
                }}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="MONTHLY">MONTHLY</option>
                <option value="QUARTERLY">QUARTERLY (QRMP)</option>
              </select>
            </div>
            <p className="text-gray-500">
              State: <strong>{config?.gstSetup.stateName || "Not known"}</strong> (from the GSTIN or the company address)
            </p>
            {config?.gstSetup.warnings?.map((w) => (
              <p key={w} className="text-amber-700 font-semibold">{w}</p>
            ))}
            <button
              type="submit"
              disabled={savingConfig || !canManage}
              title={canManage ? undefined : "Needs the tax manage right"}
              className="w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
            >
              {savingConfig ? "Saving…" : "Save GST Setup"}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Tax &amp; Payroll Rules</h2>
                <p className="text-xs text-gray-500">A rule is used only after a reviewer with approval rights approves it.</p>
              </div>
              {canManage && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Rule type"
                    value={newRuleType}
                    onChange={(e) => setNewRuleType(e.target.value as RuleType)}
                    className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
                  >
                    {Object.entries(RULE_TYPES).map(([value, text]) => (
                      <option key={value} value={value}>{text}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={openAddRule}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                  >
                    <Plus size={13} /> Add Rule
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Rule / Version</th>
                    <th className="px-4 py-3">Rate</th>
                    <th className="px-4 py-3">Settings</th>
                    <th className="px-4 py-3">In Force</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {!config?.rules?.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                        {loading ? "Loading…" : "No rules configured yet."}
                      </td>
                    </tr>
                  ) : (
                    config.rules.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-gray-900">{r.code} (v{r.ruleVersion})</div>
                          <div className="text-[11px] text-gray-500">
                            {[RULE_TYPES[r.taxType as RuleType] ?? r.taxType, r.section, r.hsnSac && `HSN/SAC ${r.hsnSac}`, r.description].filter(Boolean).join(" · ")}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {["PT", "SALARY_TDS", "PAYROLL_POLICY"].includes(r.taxType) ? "—" : `${Number(r.rate)}%`}
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-xs">{describeRule(r) || "—"}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {formatShortDate(r.effectiveFrom)} – {r.effectiveTo ? formatShortDate(r.effectiveTo) : "open"}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={ruleStatus(r)} />
                          {r.approvalReference && <div className="text-[10px] text-gray-500 mt-0.5">{r.approvalReference}</div>}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          {canApprove && r.isActive && !r.approvedAt && (
                            <button type="button" onClick={() => openRuleDecision(r, "APPROVE")} className={SMALL_BUTTON}>Approve</button>
                          )}
                          {canApprove && r.isActive && (
                            <button type="button" onClick={() => openRuleDecision(r, "DEACTIVATE")} className={SMALL_BUTTON}>Deactivate</button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <FormDialog spec={dialog} onClose={() => setDialog(null)} />

      <Modal
        isOpen={Boolean(history)}
        onClose={() => setHistory(null)}
        title={`History of ${history?.title ?? ""}`}
        className="bg-white max-w-md"
      >
        <div className="space-y-2 text-xs">
          {!history?.entries.length && <p className="text-gray-500">No changes since the bill was approved.</p>}
          {history?.entries.map((h) => (
            <div key={h.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200">
              <p className="font-semibold text-gray-900">
                {label(h.action)} · {formatShortDate(h.createdAt)}
              </p>
              <p className="text-gray-700">
                {[h.metadata?.from, h.metadata?.to].filter(Boolean).map((s) => label(String(s))).join(" → ")}
              </p>
              <p className="text-gray-600">{[h.metadata?.source, h.metadata?.reason].filter(Boolean).join(": ")}</p>
            </div>
          ))}
        </div>
      </Modal>

      {/* Issue Credit / Debit Note Modal */}
      <Modal
        isOpen={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title="Issue Credit / Debit Note"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNoteModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="tax-note-form"
              disabled={savingNote}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl"
            >
              {savingNote ? "Saving…" : "Issue Note"}
            </button>
          </>
        }
      >
        <form id="tax-note-form" onSubmit={handleCreateNote} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Note Type</label>
              <select
                value={noteType}
                onChange={(e) => setNoteType(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="CREDIT_NOTE">CREDIT NOTE</option>
                <option value="DEBIT_NOTE">DEBIT NOTE</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Register Scope</label>
              <select
                value={noteScope}
                onChange={(e) => {
                  setNoteScope(e.target.value as any);
                  setNoteSourceId("");
                }}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="SALES">SALES</option>
                <option value="PURCHASE">PURCHASE</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Source {noteScope === "SALES" ? "Invoice" : "Bill"} *</label>
            <select
              required
              value={noteSourceId}
              onChange={(e) => setNoteSourceId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
            >
              <option value="">Select…</option>
              {noteSources?.map((r) => (
                <option key={r.id} value={r.sourceInvoiceId}>
                  {r.sourceInvoiceNumber} · {r.partyName} · {formatCurrencyAmount(r.taxableValue)}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-gray-500 mt-1">
              Lists documents of {period}. Change the period at the top of the page for older ones. GST follows the source document.
              {noteScope === "PURCHASE" && " A purchase note adjusts input tax only, not the supplier balance."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Note Date *</label>
              <input
                type="date"
                required
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Taxable Adjustment *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={noteAmount}
                onChange={(e) => setNoteAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={noteReason}
              onChange={(e) => setNoteReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>

    </div>
  );
}
