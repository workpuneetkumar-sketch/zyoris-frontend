"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Info,
  Plus,
  RefreshCw,
  Scale,
  Settings2,
} from "lucide-react";
import {
  createTaxCreditDebitNote,
  fetchGstrReturns,
  fetchTaxConfig,
  fetchTaxRegisters,
  fetchTdsReport,
  prepareOrValidateGstrReturn,
  recordTdsDeduction,
  saveTaxConfig,
} from "@/lib/api/taxApi";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import { submitGstSetup } from "@/lib/utils/taxValidation";
import { Modal } from "@/components/ui/Modal";
import type {
  GstrReturnDataset,
  TaxConfigResponse,
  TaxRegistersResponse,
  TdsSummaryResponse,
} from "@/types/tax";

type TaxTab = "OVERVIEW" | "REGISTERS" | "ITC_NOTES" | "GSTR" | "TDS" | "SETUP";

export default function TaxCompliancePage() {
  const [tab, setTab] = useState<TaxTab>("OVERVIEW");
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  const [config, setConfig] = useState<TaxConfigResponse | null>(null);
  const [registers, setRegisters] = useState<TaxRegistersResponse | null>(null);
  const [returns, setReturns] = useState<GstrReturnDataset[]>([]);
  const [tds, setTds] = useState<TdsSummaryResponse | null>(null);
  const [tdsSectionFilter, setTdsSectionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);
  const [registersError, setRegistersError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);
  const [returnsError, setReturnsError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);
  const [tdsError, setTdsError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Add Classification modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleCode, setRuleCode] = useState("");
  const [hsnOrSac, setHsnOrSac] = useState("");
  const [ruleDesc, setRuleDesc] = useState("");
  const [cgstRate, setCgstRate] = useState("9");
  const [sgstRate, setSgstRate] = useState("9");
  const [igstRate, setIgstRate] = useState("18");
  const [itcEligible, setItcEligible] = useState(true);

  // GST Setup edit
  const [gstinInput, setGstinInput] = useState("");
  const [legalNameInput, setLegalNameInput] = useState("");
  const [filingFreqInput, setFilingFreqInput] = useState("MONTHLY");
  const [gstSetupError, setGstSetupError] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Credit/Debit Note modal
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteType, setNoteType] = useState<"CREDIT_NOTE" | "DEBIT_NOTE">("CREDIT_NOTE");
  const [noteScope, setNoteScope] = useState<"SALES" | "PURCHASE">("SALES");
  const [noteSourceId, setNoteSourceId] = useState("");
  const [noteDate, setNoteDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [noteAmount, setNoteAmount] = useState("");
  const [noteReason, setNoteReason] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // Record TDS modal
  const [tdsModalOpen, setTdsModalOpen] = useState(false);
  const [tdsSection, setTdsSection] = useState("");
  const [tdsDeductee, setTdsDeductee] = useState("");
  const [tdsPan, setTdsPan] = useState("");
  const [tdsBillNo, setTdsBillNo] = useState("");
  const [tdsGross, setTdsGross] = useState("");
  const [tdsPayDate, setTdsPayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [savingTds, setSavingTds] = useState(false);

  // Add TDS Statutory Rule modal
  const [tdsRuleModalOpen, setTdsRuleModalOpen] = useState(false);
  const [newTdsSectionCode, setNewTdsSectionCode] = useState("");
  const [newTdsDesc, setNewTdsDesc] = useState("");
  const [newTdsRate, setNewTdsRate] = useState("10");
  const [newTdsSingleThreshold, setNewTdsSingleThreshold] = useState("");
  const [newTdsAnnualThreshold, setNewTdsAnnualThreshold] = useState("");

  const load = useCallback(async () => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      setLoading(false);
      setRegistersError(new Error("Please select a valid tax period (YYYY-MM)."));
      return;
    }

    setLoading(true);
    setConfigError(null);
    setRegistersError(null);
    setReturnsError(null);
    setTdsError(null);

    try {
      const [cfgRes, regRes, retRes, tdsRes] = await Promise.allSettled([
        fetchTaxConfig(),
        fetchTaxRegisters(period),
        fetchGstrReturns(period),
        fetchTdsReport(period, tdsSectionFilter || undefined),
      ]);

      if (cfgRes.status === "fulfilled") {
        setConfig(cfgRes.value);
        setGstinInput(cfgRes.value.gstSetup.gstin || "");
        setLegalNameInput(cfgRes.value.gstSetup.legalName || "");
        setFilingFreqInput(cfgRes.value.gstSetup.filingFrequency || "MONTHLY");
        setTdsSection((prev) => prev || cfgRes.value.tdsRules[0]?.sectionCode || "");
      } else {
        setConfig(null);
        setConfigError(cfgRes.reason);
      }

      if (regRes.status === "fulfilled") {
        setRegisters(regRes.value);
      } else {
        setRegisters(null);
        setRegistersError(regRes.reason);
      }

      if (retRes.status === "fulfilled") {
        setReturns(retRes.value);
      } else {
        setReturns([]);
        setReturnsError(retRes.reason);
      }

      if (tdsRes.status === "fulfilled") {
        setTds(tdsRes.value);
      } else {
        setTds(null);
        setTdsError(tdsRes.reason);
      }
    } finally {
      setLoading(false);
    }
  }, [period, tdsSectionFilter]);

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
        (normalized) => saveTaxConfig({ gstSetup: normalized })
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

  const handleAddClassification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleCode.trim() || !hsnOrSac.trim()) return;
    setSavingConfig(true);
    try {
      const updated = await saveTaxConfig({
        classification: {
          ruleCode: ruleCode.trim().toUpperCase(),
          hsnOrSac: hsnOrSac.trim(),
          description: ruleDesc.trim(),
          cgstRate: Number(cgstRate) || 0,
          sgstRate: Number(sgstRate) || 0,
          igstRate: Number(igstRate) || 0,
          itcEligible,
        },
      });
      setConfig(updated);
      setRuleModalOpen(false);
      setRuleCode("");
      setHsnOrSac("");
      setRuleDesc("");
      toast.success("Tax classification rule saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to add tax classification.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddTdsRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTdsSectionCode.trim()) return;
    setSavingConfig(true);
    try {
      const updated = await saveTaxConfig({
        tdsRule: {
          sectionCode: newTdsSectionCode.trim().toUpperCase(),
          description: newTdsDesc.trim() || undefined,
          ratePercent: Number(newTdsRate) || 0,
          singleThreshold: newTdsSingleThreshold ? Number(newTdsSingleThreshold) : null,
          annualThreshold: newTdsAnnualThreshold ? Number(newTdsAnnualThreshold) : null,
        },
      });
      setConfig(updated);
      setTdsSection((prev) => prev || newTdsSectionCode.trim().toUpperCase());
      setTdsRuleModalOpen(false);
      setNewTdsSectionCode("");
      setNewTdsDesc("");
      setNewTdsSingleThreshold("");
      setNewTdsAnnualThreshold("");
      toast.success("TDS statutory rule saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to add TDS rule.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(noteAmount);
    if (!noteSourceId.trim() || !Number.isFinite(amt) || amt <= 0 || !noteReason.trim()) {
      toast.error("Source invoice/bill ID, positive taxable adjustment, and reason are required.");
      return;
    }
    setSavingNote(true);
    try {
      await createTaxCreditDebitNote({
        noteType,
        registerScope: noteScope,
        sourceInvoiceId: noteSourceId.trim(),
        noteDate,
        reason: noteReason.trim(),
        taxableAdjustment: amt,
      });
      toast.success(`${noteType.replace("_", " ")} created.`);
      setNoteModalOpen(false);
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
    try {
      const res = await prepareOrValidateGstrReturn({ returnType, period, action });
      if (action === "EXPORT") {
        if (res.exportUrl) {
          window.open(res.exportUrl, "_blank", "noopener,noreferrer");
        } else {
          const blob = new Blob([JSON.stringify(res, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `${returnType.toLowerCase()}-${period}.json`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        }
      }
      toast.success(`${returnType} ${action.toLowerCase()} completed (Preparation only — not portal filed).`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action.toLowerCase()} ${returnType}.`);
    }
  };

  const handleRecordTds = async (e: React.FormEvent) => {
    e.preventDefault();
    const gross = Number(tdsGross);
    if (!tdsSection || !tdsDeductee.trim() || !Number.isFinite(gross) || gross <= 0) {
      toast.error("Approved statutory section, deductee name, and gross amount > 0 are required.");
      return;
    }
    setSavingTds(true);
    try {
      await recordTdsDeduction({
        period,
        sectionCode: tdsSection,
        deducteeName: tdsDeductee.trim(),
        deducteePan: tdsPan.trim().toUpperCase() || undefined,
        sourceBillNumber: tdsBillNo.trim() || undefined,
        paymentDate: tdsPayDate,
        grossAmount: gross,
      });
      toast.success("TDS deduction calculated & recorded by backend statutory engine.");
      setTdsModalOpen(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to record TDS deduction.");
    } finally {
      setSavingTds(false);
    }
  };

  const activeError =
    tab === "SETUP"
      ? configError
      : tab === "REGISTERS" || tab === "ITC_NOTES"
        ? registersError
        : tab === "GSTR"
          ? returnsError
          : tab === "TDS"
            ? tdsError || configError
            : configError || registersError || returnsError || tdsError;

  const formatMetric = (val: number | undefined | null, failed: boolean) => {
    if (failed) return "Unavailable";
    if (loading && val === undefined) return "…";
    if (val === undefined || val === null) return "—";
    return formatCurrencyAmount(val);
  };

  const summary = registers?.summary;
  const gstr1 = returns.find((r) => r.returnType === "GSTR1");
  const gstr3b = returns.find((r) => r.returnType === "GSTR3B");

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

      {activeError && <ErpErrorBanner error={activeError} endpoint="/api/tax/*" onRetry={load} />}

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
      {tab === "OVERVIEW" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Output GST</p>
              <p className="text-xl font-extrabold text-gray-900 mt-1">
                {formatMetric(summary?.outputTaxTotal, Boolean(registersError))}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Eligible ITC</p>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">
                {formatMetric(summary?.eligibleItcTotal, Boolean(registersError))}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Ineligible ITC</p>
              <p className="text-xl font-extrabold text-amber-600 mt-1">
                {formatMetric(summary?.ineligibleItcTotal, Boolean(registersError))}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Net GST Payable</p>
              <p className="text-xl font-extrabold text-blue-600 mt-1">
                {formatMetric(summary?.netGstPayable, Boolean(registersError))}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">TDS Deducted</p>
              <p className="text-xl font-extrabold text-indigo-600 mt-1">
                {formatMetric(
                  summary?.tdsDeductedTotal ?? tds?.totalTdsDeducted,
                  Boolean(registersError && tdsError)
                )}
              </p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold text-gray-400 uppercase">Tax Exceptions</p>
              <p className="text-xl font-extrabold text-red-600 mt-1">
                {registersError
                  ? "Unavailable"
                  : loading && !summary
                    ? "…"
                    : (summary?.exceptionCount ?? registers?.itcExceptions?.length ?? "—")}
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm text-xs space-y-2">
            <h2 className="text-sm font-bold text-gray-900">Period Tax Reconciliation ({period})</h2>
            <p className="text-gray-600">
              All tax amounts, ITC eligibility, and net liabilities above are calculated by the backend tax engine from persisted tax register entries and credit/debit notes.
            </p>
            <div className="flex flex-wrap gap-6 pt-2 text-gray-800">
              <span>Credit Note Tax Delta: <strong>{formatMetric(summary?.creditNoteTaxDelta, Boolean(registersError))}</strong></span>
              <span>Debit Note Tax Delta: <strong>{formatMetric(summary?.debitNoteTaxDelta, Boolean(registersError))}</strong></span>
              <span>Sales Entries: <strong>{registersError ? "Unavailable" : (registers?.salesRegister?.length ?? (loading ? "…" : 0))}</strong></span>
              <span>Purchase Entries: <strong>{registersError ? "Unavailable" : (registers?.purchaseRegister?.length ?? (loading ? "…" : 0))}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* SALES & PURCHASE REGISTERS */}
      {tab === "REGISTERS" && (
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
                      <th className="px-4 py-3">Tax Rule &amp; Version</th>
                      <th className="px-4 py-3">Taxable</th>
                      <th className="px-4 py-3">CGST / SGST / IGST</th>
                      <th className="px-4 py-3">Total Tax</th>
                      <th className="px-4 py-3">Flags / ITC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {registersError ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-red-600 font-medium">
                          Unable to load register data: {registersError.message}
                        </td>
                      </tr>
                    ) : section.rows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                          {loading ? "Loading entries…" : `No entries for ${period}.`}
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
                            {row.taxRuleCode} <span className="text-gray-400">v{row.taxRuleVersion}</span>
                            {row.hsnOrSac && <div className="text-[10px]">HSN/SAC {row.hsnOrSac}</div>}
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
                            {row.invalidTaxClassification && (
                              <span className="block text-[10px] font-bold text-red-600">
                                Invalid Tax Classification
                              </span>
                            )}
                            {row.missingPartyGstin && (
                              <span className="block text-[10px] font-bold text-amber-700">
                                Missing Party GSTIN
                              </span>
                            )}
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
      {tab === "ITC_NOTES" && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-gray-900">ITC Exceptions &amp; Ineligible Credits</h2>
              <span className="text-xs text-red-600 font-bold">
                {registers?.itcExceptions?.length || 0} exception(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Bill #</th>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Tax Amount</th>
                    <th className="px-4 py-3">ITC Status</th>
                    <th className="px-4 py-3">Exception Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {registersError ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-red-600 font-medium">
                        Unable to load ITC exceptions: {registersError.message}
                      </td>
                    </tr>
                  ) : !registers?.itcExceptions?.length ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                        {loading ? "Loading ITC exceptions…" : `No ITC exceptions detected for ${period}.`}
                      </td>
                    </tr>
                  ) : (
                    registers.itcExceptions.map((ex) => (
                      <tr key={ex.id}>
                        <td className="px-4 py-3 font-bold text-gray-900">{ex.sourceInvoiceNumber}</td>
                        <td className="px-4 py-3">{ex.partyName}</td>
                        <td className="px-4 py-3 font-bold">{formatCurrencyAmount(ex.totalTax)}</td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={ex.itcStatus} />
                        </td>
                        <td className="px-4 py-3 text-red-700">
                          {ex.itcExceptionReason || ex.validationIssues?.join(", ") || "—"}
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
              <button
                type="button"
                onClick={() => setNoteModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <Plus size={13} /> Issue Credit / Debit Note
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Note #</th>
                    <th className="px-4 py-3">Type / Scope</th>
                    <th className="px-4 py-3">Source Invoice</th>
                    <th className="px-4 py-3">Tax Adjustment</th>
                    <th className="px-4 py-3">Total Adjustment</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {registersError ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-red-600 font-medium">
                        Unable to load credit/debit notes: {registersError.message}
                      </td>
                    </tr>
                  ) : !registers?.creditDebitNotes?.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                        {loading ? "Loading notes…" : `No credit or debit notes issued in ${period}.`}
                      </td>
                    </tr>
                  ) : (
                    registers.creditDebitNotes.map((n) => (
                      <tr key={n.id}>
                        <td className="px-4 py-3 font-bold text-gray-900">{n.noteNumber}</td>
                        <td className="px-4 py-3">
                          {n.noteType.replace("_", " ")} ({n.registerScope})
                        </td>
                        <td className="px-4 py-3">{n.sourceInvoiceNumber}</td>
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
      {tab === "GSTR" && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-3 text-xs text-blue-900">
            <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Preparation &amp; Export vs Government Portal Filing</p>
              <p className="mt-0.5">
                These screens prepare, validate, and export GSTR-1 and GSTR-3B datasets reconciled against source registers. Government GSTN portal filing is never marked complete unless a verified portal integration returns a filing ARN.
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
                        {formatMetric(ds?.taxableTotal, Boolean(returnsError))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Transactions</p>
                      <p className="font-bold text-gray-900 mt-0.5">
                        {returnsError ? "Unavailable" : (ds?.transactionCount ?? (loading ? "…" : "—"))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">CGST / SGST / IGST</p>
                      <p className="font-semibold text-gray-800 mt-0.5">
                        {returnsError
                          ? "Unavailable"
                          : `${formatMetric(ds?.cgstTotal, false)} / ${formatMetric(ds?.sgstTotal, false)} / ${formatMetric(ds?.igstTotal, false)}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Reconciliation</p>
                      <p className="font-bold mt-0.5 text-gray-900">
                        {returnsError
                          ? "Unavailable"
                          : ds?.reconciledWithRegisters
                            ? "Reconciled"
                            : "Pending Check"}
                      </p>
                    </div>
                  </div>

                  {ds?.validationErrors && ds.validationErrors.length > 0 && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-1">
                      <p className="font-bold text-red-800">
                        Validation Issues ({ds.validationErrors.length})
                      </p>
                      {ds.validationErrors.map((err, i) => (
                        <p key={i} className="text-red-700">
                          • [{err.code}] {err.message}
                          {err.sourceInvoiceNumber ? ` (${err.sourceInvoiceNumber})` : ""}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleGstrAction(rtype, "PREPARE")}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                    >
                      Prepare Dataset
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGstrAction(rtype, "VALIDATE")}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold"
                    >
                      <CheckCircle2 size={13} /> Validate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGstrAction(rtype, "EXPORT")}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-semibold"
                    >
                      <Download size={13} /> Export JSON
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TDS REPORTING */}
      {tab === "TDS" && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  Approved Statutory TDS Sections &amp; Thresholds
                </h2>
                <p className="text-xs text-gray-500">
                  Loaded from backend statutory rule table — rates and thresholds are never guessed locally.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setTdsRuleModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 text-xs font-semibold"
                >
                  <Plus size={13} /> Add TDS Rule
                </button>
                <button
                  type="button"
                  onClick={() => setTdsModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Plus size={13} /> Record TDS Deduction
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-2.5">Section</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5">Rate</th>
                    <th className="px-4 py-2.5">Single / Annual Threshold</th>
                    <th className="px-4 py-2.5">Rule Version</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {configError ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-red-600 font-medium">
                        Unable to load TDS rules: {configError.message}
                      </td>
                    </tr>
                  ) : !config?.tdsRules?.length ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-gray-400">
                        {loading ? "Loading TDS rules…" : "No approved TDS statutory rules configured yet."}
                      </td>
                    </tr>
                  ) : (
                    config.tdsRules.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-gray-900">{r.sectionCode}</td>
                        <td className="px-4 py-2.5 text-gray-700">{r.description}</td>
                        <td className="px-4 py-2.5 font-bold">{r.ratePercent}%</td>
                        <td className="px-4 py-2.5">
                          {r.singleThreshold !== null && r.singleThreshold !== undefined
                            ? formatCurrencyAmount(r.singleThreshold)
                            : "—"}{" "}
                          /{" "}
                          {r.annualThreshold !== null && r.annualThreshold !== undefined
                            ? formatCurrencyAmount(r.annualThreshold)
                            : "—"}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-gray-500">{r.ruleVersion || "v1"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-gray-900">
                TDS Deduction Report ({period})
              </h2>
              <select
                value={tdsSectionFilter}
                onChange={(e) => setTdsSectionFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
              >
                <option value="">All Sections</option>
                {(config?.tdsRules || []).map((r) => (
                  <option key={r.sectionCode} value={r.sectionCode}>
                    Section {r.sectionCode}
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
                    <th className="px-4 py-3">Gross Paid</th>
                    <th className="px-4 py-3">Rate / TDS</th>
                    <th className="px-4 py-3">Challan &amp; Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {tdsError ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-red-600 font-medium">
                        Unable to load TDS deductions: {tdsError.message}
                      </td>
                    </tr>
                  ) : !tds?.deductions?.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                        {loading ? "Loading TDS deductions…" : `No TDS deductions recorded for ${period}.`}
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
                        <td className="px-4 py-3 font-bold text-gray-900">
                          {d.tdsRatePercent}% · {formatCurrencyAmount(d.tdsAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={d.status} />
                          {d.challanNumber && (
                            <div className="text-[10px] font-mono text-gray-500 mt-0.5">
                              {d.challanNumber}
                            </div>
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
      {tab === "SETUP" && (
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
            <button
              type="submit"
              disabled={savingConfig}
              className="w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
            >
              {savingConfig ? "Saving…" : "Save GST Setup"}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-gray-900">Tax Classifications (HSN/SAC Rules)</h2>
              <button
                type="button"
                onClick={() => setRuleModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <Plus size={13} /> Add Classification
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                    <th className="px-4 py-3">Rule / Version</th>
                    <th className="px-4 py-3">HSN / SAC</th>
                    <th className="px-4 py-3">CGST / SGST / IGST</th>
                    <th className="px-4 py-3">ITC Eligible</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {configError ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-red-600 font-medium">
                        Unable to load tax classifications: {configError.message}
                      </td>
                    </tr>
                  ) : !config?.classifications?.length ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                        {loading ? "Loading classifications…" : "No tax classifications configured yet."}
                      </td>
                    </tr>
                  ) : (
                    config.classifications.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-gray-900">
                            {c.ruleCode} (v{c.ruleVersion})
                          </div>
                          <div className="text-[11px] text-gray-500">{c.description}</div>
                        </td>
                        <td className="px-4 py-3 font-mono">{c.hsnOrSac}</td>
                        <td className="px-4 py-3">
                          {c.cgstRate}% / {c.sgstRate}% / {c.igstRate}%
                        </td>
                        <td className="px-4 py-3">{c.itcEligible ? "Yes" : "Blocked"}</td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge status={c.status} />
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

      {/* Add Tax Classification Modal */}
      <Modal
        isOpen={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title="Add Tax Classification Rule"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRuleModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-tax-rule-form"
              disabled={savingConfig}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl"
            >
              Save Rule
            </button>
          </>
        }
      >
        <form id="add-tax-rule-form" onSubmit={handleAddClassification} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Rule Code *</label>
              <input
                type="text"
                required
                value={ruleCode}
                onChange={(e) => setRuleCode(e.target.value)}
                placeholder="GST_18_GOODS"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">HSN / SAC *</label>
              <input
                type="text"
                required
                value={hsnOrSac}
                onChange={(e) => setHsnOrSac(e.target.value)}
                placeholder="8471"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Description</label>
            <input
              type="text"
              value={ruleDesc}
              onChange={(e) => setRuleDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">CGST %</label>
              <input
                type="number"
                step="any"
                value={cgstRate}
                onChange={(e) => setCgstRate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">SGST %</label>
              <input
                type="number"
                step="any"
                value={sgstRate}
                onChange={(e) => setSgstRate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">IGST %</label>
              <input
                type="number"
                step="any"
                value={igstRate}
                onChange={(e) => setIgstRate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={itcEligible}
              onChange={(e) => setItcEligible(e.target.checked)}
              className="rounded border-gray-300 text-blue-600"
            />
            Eligible for Input Tax Credit (ITC)
          </label>
        </form>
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
                onChange={(e) => setNoteScope(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="SALES">SALES (AR Credit/Debit Note)</option>
                <option value="PURCHASE" disabled>PURCHASE (Unsupported — schema pending)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Source Invoice / Bill ID *</label>
            <input
              type="text"
              required
              value={noteSourceId}
              onChange={(e) => setNoteSourceId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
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

      {/* Add TDS Rule Modal */}
      <Modal
        isOpen={tdsRuleModalOpen}
        onClose={() => setTdsRuleModalOpen(false)}
        title="Add TDS Statutory Rule"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTdsRuleModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-tds-rule-form"
              disabled={savingConfig}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl"
            >
              Save TDS Rule
            </button>
          </>
        }
      >
        <form id="add-tds-rule-form" onSubmit={handleAddTdsRule} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Section Code *</label>
              <input
                type="text"
                required
                value={newTdsSectionCode}
                onChange={(e) => setNewTdsSectionCode(e.target.value)}
                placeholder="194J"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Rate % *</label>
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                required
                value={newTdsRate}
                onChange={(e) => setNewTdsRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Description</label>
            <input
              type="text"
              value={newTdsDesc}
              onChange={(e) => setNewTdsDesc(e.target.value)}
              placeholder="Professional or technical services"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Single Threshold</label>
              <input
                type="number"
                min="0"
                step="any"
                value={newTdsSingleThreshold}
                onChange={(e) => setNewTdsSingleThreshold(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Annual Threshold</label>
              <input
                type="number"
                min="0"
                step="any"
                value={newTdsAnnualThreshold}
                onChange={(e) => setNewTdsAnnualThreshold(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Record TDS Deduction Modal */}
      <Modal
        isOpen={tdsModalOpen}
        onClose={() => setTdsModalOpen(false)}
        title="Record Statutory TDS Deduction"
        description="Backend applies approved statutory rate and threshold for the selected section"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTdsModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="record-tds-form"
              disabled={savingTds}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl"
            >
              {savingTds ? "Calculating…" : "Record TDS"}
            </button>
          </>
        }
      >
        <form id="record-tds-form" onSubmit={handleRecordTds} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Statutory Section *</label>
            <select
              required
              value={tdsSection}
              onChange={(e) => setTdsSection(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
            >
              <option value="">Select approved section…</option>
              {(config?.tdsRules || []).map((r) => (
                <option key={r.sectionCode} value={r.sectionCode}>
                  {r.sectionCode} — {r.description} ({r.ratePercent}%)
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Deductee Name *</label>
              <input
                type="text"
                required
                value={tdsDeductee}
                onChange={(e) => setTdsDeductee(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Deductee PAN</label>
              <input
                type="text"
                value={tdsPan}
                onChange={(e) => setTdsPan(e.target.value)}
                placeholder="ABCDE1234F"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono uppercase"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bill #</label>
              <input
                type="text"
                value={tdsBillNo}
                onChange={(e) => setTdsBillNo(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Gross Amount *</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={tdsGross}
                onChange={(e) => setTdsGross(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Payment Date *</label>
              <input
                type="date"
                required
                value={tdsPayDate}
                onChange={(e) => setTdsPayDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200"
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
