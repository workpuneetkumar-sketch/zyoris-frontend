"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Landmark,
  Plus,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Link2,
  Unlink,
  Tag,
  Eye,
  Lock,
  Unlock,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  listBankAccounts,
  createBankAccount,
  updateBankAccount,
  previewBankStatementFile,
  importBankStatementFile,
  listStatementImports,
  getStatementImport,
  listBankTransactions,
  getReconcileCandidates,
  matchBankTransaction,
  unmatchBankTransaction,
  classifyBankTransaction,
  listReconciliationSessions,
  createReconciliationSession,
  getReconciliationDifferences,
  finalizeReconciliationSession,
  reopenReconciliationSession,
} from "@/lib/api/finance/bankingApi";
import { listGLAccounts } from "@/lib/api/finance/glApi";
import type {
  BankAccount,
  BankClassificationType,
  BankReconciliationSession,
  BankReconciliationSessionStatus,
  BankStatementImportRecord,
  BankTransaction,
  BankTransactionMatchStatus,
  ReconciliationCandidate,
  ReconciliationDifferencesResponse,
  StatementColumnMapping,
  StatementImportResult,
  StatementPreviewResponse,
} from "@/lib/api/types/banking";
import type { GLAccount } from "@/lib/api/types/gl";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { useRBAC } from "@/hooks/useRBAC";
import { useConfirm } from "@/components/common/ConfirmProvider";
import { formatCurrencyAmount } from "@/utils/currencyFormat";

type BankingTab = "accounts" | "import" | "transactions" | "sessions";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".csv", ".xlsx", ".xls"];

export default function BankReconciliationPage() {
  const { hasAnyPermission, isAdmin, permissionsLoaded } = useRBAC();
  const requestConfirmation = useConfirm();

  const canViewAccounts = isAdmin || hasAnyPermission(["banking:accounts:view", "finance.view"]);
  const canCreateAccount = isAdmin || hasAnyPermission(["banking:accounts:create", "finance.manage"]);
  const canUpdateAccount = isAdmin || hasAnyPermission(["banking:accounts:update", "finance.manage"]);
  const canViewStatements = isAdmin || hasAnyPermission(["banking:statements:view", "finance.view"]);
  const canImportStatements = isAdmin || hasAnyPermission(["banking:statements:import", "finance.manage"]);
  const canViewReconcile = isAdmin || hasAnyPermission(["banking:reconcile:view", "finance.view"]);
  const canManageReconcile = isAdmin || hasAnyPermission(["banking:reconcile:manage", "finance.manage"]);
  const canReopenSession = isAdmin || hasAnyPermission(["banking:reconcile:reopen"]);

  const [tab, setTab] = useState<BankingTab>("accounts");
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [glAccounts, setGlAccounts] = useState<GLAccount[]>([]);
  const [assetGlAccounts, setAssetGlAccounts] = useState<GLAccount[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Account modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [accCode, setAccCode] = useState("");
  const [bankName, setBankName] = useState("");
  const [accName, setAccName] = useState("");
  const [accNumber, setAccNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [glAccountId, setGlAccountId] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [savingAcc, setSavingAcc] = useState(false);

  // Statement import state
  const [importBankId, setImportBankId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StatementPreviewResponse | null>(null);
  const [mapping, setMapping] = useState<StatementColumnMapping>({
    date: "",
    description: "",
    reference: "",
    debit: "",
    credit: "",
    amount: "",
    direction: "",
    balance: "",
  });
  const [importResult, setImportResult] = useState<StatementImportResult | null>(null);
  const [importsHistory, setImportsHistory] = useState<BankStatementImportRecord[]>([]);
  const [importDetail, setImportDetail] = useState<BankStatementImportRecord | null>(null);

  // Transactions state
  const [txBankId, setTxBankId] = useState("");
  const [txMatchStatus, setTxMatchStatus] = useState<BankTransactionMatchStatus | "ALL">("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);

  // Match / Classify modals
  const [matchTx, setMatchTx] = useState<BankTransaction | null>(null);
  const [candidates, setCandidates] = useState<ReconciliationCandidate[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [matchComment, setMatchComment] = useState("");
  const [matchError, setMatchError] = useState<string | null>(null);
  const [unmatchTx, setUnmatchTx] = useState<BankTransaction | null>(null);
  const [unmatchReason, setUnmatchReason] = useState("");
  const [classifyTx, setClassifyTx] = useState<BankTransaction | null>(null);
  const [classification, setClassification] = useState<BankClassificationType>("BANK_FEE");
  const [counterAccountId, setCounterAccountId] = useState("");
  const [narration, setNarration] = useState("");

  // Sessions state
  const [sessionBankId, setSessionBankId] = useState("");
  const [sessionStatusFilter, setSessionStatusFilter] = useState<BankReconciliationSessionStatus | "ALL">("ALL");
  const [sessions, setSessions] = useState<BankReconciliationSession[]>([]);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [newSessBankId, setNewSessBankId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [stmtOpenBal, setStmtOpenBal] = useState("0");
  const [stmtCloseBal, setStmtCloseBal] = useState("0");
  const [differences, setDifferences] = useState<ReconciliationDifferencesResponse | null>(null);
  const [reopenSessionTarget, setReopenSessionTarget] = useState<BankReconciliationSession | null>(null);
  const [reopenReason, setReopenReason] = useState("");

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const loadAccountsAndGl = useCallback(async () => {
    if (permissionsLoaded && !canViewAccounts) return;
    try {
      const [accRes, glRes] = await Promise.all([
        listBankAccounts({ page: 1, limit: 100 }),
        listGLAccounts({ status: "ACTIVE", page: 1, limit: 200 }),
      ]);
      setAccounts(accRes.items);
      setGlAccounts(glRes.items);
      setAssetGlAccounts(glRes.items.filter((a) => a.type === "ASSET"));
      if (!importBankId && accRes.items[0]) setImportBankId(accRes.items[0].id);
      if (!newSessBankId && accRes.items[0]) setNewSessBankId(accRes.items[0].id);
    } catch (err: any) {
      setError(err?.message || "Failed to load bank accounts");
    }
  }, [canViewAccounts, permissionsLoaded, importBankId, newSessBankId]);

  const loadTabData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      if (tab === "accounts") {
        await loadAccountsAndGl();
      } else if (tab === "import" && canViewStatements) {
        const res = await listStatementImports({
          bankAccountId: importBankId || undefined,
          page: 1,
          limit: 20,
        });
        setImportsHistory(res.items);
      } else if (tab === "transactions" && canViewStatements) {
        const res = await listBankTransactions({
          bankAccountId: txBankId || undefined,
          matchStatus: txMatchStatus,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          page: txPage,
          limit: 50,
        });
        setTransactions(res.items);
        setTxTotalPages(res.totalPages);
      } else if (tab === "sessions" && canViewReconcile) {
        const res = await listReconciliationSessions({
          bankAccountId: sessionBankId || undefined,
          status: sessionStatusFilter,
          page: 1,
          limit: 20,
        });
        setSessions(res.items);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load banking data");
    } finally {
      setLoading(false);
    }
  }, [
    tab,
    loadAccountsAndGl,
    canViewStatements,
    canViewReconcile,
    importBankId,
    txBankId,
    txMatchStatus,
    dateFrom,
    dateTo,
    txPage,
    sessionBankId,
    sessionStatusFilter,
  ]);

  useEffect(() => {
    loadAccountsAndGl();
  }, [loadAccountsAndGl]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  if (
    permissionsLoaded &&
    !canViewAccounts &&
    !canViewStatements &&
    !canViewReconcile
  ) {
    return (
      <FinanceAccessDenied
        title="Bank Reconciliation Restricted"
        message="You do not have permission to access Bank Accounts or Bank Reconciliation."
      />
    );
  }

  // ── Bank Account Handlers ──────────────────────────────
  const openCreateAccount = () => {
    setEditingAccount(null);
    setAccCode("");
    setBankName("");
    setAccName("");
    setAccNumber("");
    setIfscCode("");
    setCurrency("INR");
    setOpeningBalance("0");
    setGlAccountId(assetGlAccounts[0]?.id || "");
    setIsDefault(false);
    setAccountModalOpen(true);
  };

  const openEditAccount = (a: BankAccount) => {
    setEditingAccount(a);
    setBankName(a.bankName);
    setAccName(a.accountName);
    setIfscCode(a.ifscCode || "");
    setGlAccountId(a.glAccountId);
    setIsDefault(a.isDefault);
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcc(true);
    try {
      if (editingAccount) {
        await updateBankAccount(editingAccount.id, {
          bankName: bankName.trim(),
          accountName: accName.trim(),
          ifscCode: ifscCode.trim() || null,
          glAccountId,
          isDefault,
        });
        showToast("success", "Bank account updated.");
      } else {
        await createBankAccount({
          accountCode: accCode.trim() || undefined,
          bankName: bankName.trim(),
          accountName: accName.trim(),
          accountNumber: accNumber.trim(),
          ifscCode: ifscCode.trim() || undefined,
          currency: currency.trim().toUpperCase() || "INR",
          openingBalance: Number(openingBalance) || 0,
          glAccountId,
          isDefault,
        });
        showToast("success", "Bank account created.");
      }
      setAccountModalOpen(false);
      loadAccountsAndGl();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to save bank account.");
    } finally {
      setSavingAcc(false);
    }
  };

  const handleToggleAccountActive = async (a: BankAccount) => {
    try {
      await updateBankAccount(a.id, { isActive: !a.isActive });
      showToast("success", `${a.accountName} marked ${!a.isActive ? "Active" : "Inactive"}.`);
      loadAccountsAndGl();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to update status.");
    }
  };

  // ── Statement Preview / Import Handlers ────────────────
  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setPreview(null);
    setImportResult(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      showToast("error", "Unsupported file type. Please upload .csv, .xlsx, or .xls.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showToast("error", "Maximum file size is 10 MB.");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    try {
      const prev = await previewBankStatementFile(file);
      setPreview(prev);
      setMapping({
        date: prev.suggestedMapping?.date || prev.headers[0] || "",
        description: prev.suggestedMapping?.description || prev.headers[1] || "",
        reference: prev.suggestedMapping?.reference || "",
        debit: prev.suggestedMapping?.debit || "",
        credit: prev.suggestedMapping?.credit || "",
        amount: prev.suggestedMapping?.amount || "",
        direction: prev.suggestedMapping?.direction || "",
        balance: prev.suggestedMapping?.balance || "",
      });
    } catch (err: any) {
      showToast("error", err?.message || "Failed to preview file.");
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !importBankId) {
      showToast("error", "Select a bank account and statement file.");
      return;
    }
    if (!mapping.date || !mapping.description) {
      showToast("error", "Date and Description column mappings are required.");
      return;
    }

    const cleanMapping: StatementColumnMapping = {
      date: mapping.date,
      description: mapping.description,
      ...(mapping.reference ? { reference: mapping.reference } : {}),
      ...(mapping.debit ? { debit: mapping.debit } : {}),
      ...(mapping.credit ? { credit: mapping.credit } : {}),
      ...(mapping.amount ? { amount: mapping.amount } : {}),
      ...(mapping.direction ? { direction: mapping.direction } : {}),
      ...(mapping.balance ? { balance: mapping.balance } : {}),
    };

    setLoading(true);
    try {
      const res = await importBankStatementFile({
        file: selectedFile,
        bankAccountId: importBankId,
        columnMapping: cleanMapping,
      });
      setImportResult(res);
      showToast(
        res.status === "FAILED" ? "error" : "success",
        `Import ${res.status}: ${res.importedRows} imported, ${res.duplicateRows} duplicates, ${res.errorRows} errors.`
      );
      loadTabData();
    } catch (err: any) {
      showToast("error", err?.message || "Statement import failed.");
    } finally {
      setLoading(false);
    }
  };

  // ── Matching & Classify Handlers ───────────────────────
  const openMatchModal = async (tx: BankTransaction) => {
    setMatchTx(tx);
    setMatchComment("");
    setMatchError(null);
    setCandidates([]);
    setCandidatesLoading(true);
    try {
      const res = await getReconcileCandidates(tx.id);
      setCandidates(res.candidates || []);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to load candidates.");
    } finally {
      setCandidatesLoading(false);
    }
  };

  const handleConfirmMatch = async (cand: ReconciliationCandidate) => {
    if (!matchTx) return;
    try {
      await matchBankTransaction(matchTx.id, {
        matchedType: cand.matchedType,
        matchedId: cand.matchedId,
        comment: matchComment.trim() || undefined,
      });
      showToast("success", "Bank transaction matched.");
      setMatchTx(null);
      loadTabData();
    } catch (err: any) {
      setMatchError(err?.message || "Failed to match transaction.");
    }
  };

  const handleUnmatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unmatchTx) return;
    try {
      await unmatchBankTransaction(unmatchTx.id, unmatchReason.trim());
      showToast("success", "Transaction unmatched.");
      setUnmatchTx(null);
      loadTabData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to unmatch transaction.");
    }
  };

  const handleClassifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classifyTx) return;
    try {
      const res = await classifyBankTransaction(classifyTx.id, {
        classification,
        counterAccountId: classification === "BANK_TRANSFER" ? counterAccountId : undefined,
        narration: narration.trim() || undefined,
      });
      showToast(
        "success",
        `Classified and posted journal ${res.journalNumber || res.journalEntryId || ""}.`
      );
      setClassifyTx(null);
      loadTabData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to classify transaction.");
    }
  };

  // ── Session Handlers ───────────────────────────────────
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createReconciliationSession({
        bankAccountId: newSessBankId,
        periodStart,
        periodEnd,
        statementOpeningBalance: Number(stmtOpenBal) || 0,
        statementClosingBalance: Number(stmtCloseBal) || 0,
      });
      showToast("success", "Reconciliation session created.");
      setSessionModalOpen(false);
      loadTabData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to create session.");
    }
  };

  const handleFinalize = async (s: BankReconciliationSession) => {
    const ok = await requestConfirmation({
      title: "Finalize Reconciliation Session?",
      message:
        s.difference !== 0
          ? `Difference is ${formatCurrencyAmount(s.difference, "INR")}. Finalizing will lock matching/classification for transactions in this period.`
          : "Finalizing locks matching/classification for transactions in this period.",
      confirmText: "Finalize Session",
      variant: s.difference !== 0 ? "warning" : "primary",
    });
    if (!ok) return;

    try {
      await finalizeReconciliationSession(s.id);
      showToast("success", "Reconciliation session finalized.");
      loadTabData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to finalize session.");
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenSessionTarget || !reopenReason.trim()) return;
    try {
      await reopenReconciliationSession(reopenSessionTarget.id, reopenReason.trim());
      showToast("success", "Reconciliation session reopened.");
      setReopenSessionTarget(null);
      setReopenReason("");
      loadTabData();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to reopen session.");
    }
  };

  return (
    <div className="p-4 md:p-6 bg-[#f8fafc] min-h-screen space-y-6">
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <Landmark size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
              Bank Reconciliation
            </h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Manage company bank accounts, import CSV/Excel statements, match transactions, and finalize sessions.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadTabData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      <FinanceSubNav />

      {/* Sub-tabs */}
      <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs w-fit overflow-x-auto">
        {[
          { id: "accounts" as const, label: "Bank Accounts" },
          { id: "import" as const, label: "Statement Import & History" },
          { id: "transactions" as const, label: "Transactions & Matching" },
          { id: "sessions" as const, label: "Reconciliation Sessions" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
              tab === item.id
                ? "bg-blue-600 text-white shadow-sm"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center gap-2.5 text-sm">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: BANK ACCOUNTS */}
      {tab === "accounts" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            {canCreateAccount && (
              <button
                type="button"
                onClick={openCreateAccount}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Plus size={16} />
                <span>Add Bank Account</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Bank & Account Name</th>
                    <th className="py-3 px-4">Account Number</th>
                    <th className="py-3 px-4">IFSC</th>
                    <th className="py-3 px-4">Currency</th>
                    <th className="py-3 px-4 text-right">Opening Balance</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {accounts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-500">
                        No bank accounts configured yet.
                      </td>
                    </tr>
                  ) : (
                    accounts.map((a) => (
                      <tr key={a.id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-900">
                            {a.accountName}
                            {a.isDefault && (
                              <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-blue-50 text-blue-700 border border-blue-200">
                                Default
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500">{a.bankName}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-gray-700">
                          {a.accountNumberMasked}
                        </td>
                        <td className="py-3 px-4 font-mono text-gray-600">{a.ifscCode || "—"}</td>
                        <td className="py-3 px-4 text-gray-700">{a.currency}</td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(a.openingBalance, a.currency)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              a.isActive
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-gray-100 text-gray-600 border border-gray-200"
                            }`}
                          >
                            {a.isActive ? "ACTIVE" : "INACTIVE"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canUpdateAccount && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditAccount(a)}
                                className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                                title="Edit Bank Account"
                              >
                                <Edit2 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleAccountActive(a)}
                                className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                              >
                                {a.isActive ? "Deactivate" : "Activate"}
                              </button>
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

      {/* TAB 2: STATEMENT IMPORT & HISTORY */}
      {tab === "import" && (
        <div className="space-y-6">
          {canImportStatements && (
            <form
              onSubmit={handleImportSubmit}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 md:p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-gray-900">Import Bank Statement</h2>
                <p className="text-xs text-gray-500">
                  Accepted formats: .csv, .xlsx, .xls (max 10 MB). Duplicate rows are automatically skipped.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Bank Account *
                  </label>
                  <select
                    value={importBankId}
                    onChange={(e) => setImportBankId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                    required
                  >
                    <option value="">Select bank account...</option>
                    {accounts.filter((a) => a.isActive).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} - {a.accountName} ({a.accountNumberMasked})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Statement File (.csv, .xlsx, .xls) *
                  </label>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleFilePick}
                    className="w-full text-sm text-gray-700 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>
              </div>

              {preview && (
                <div className="space-y-4 pt-2 border-t border-gray-100">
                  <div className="text-xs font-semibold text-gray-700">
                    Previewed {preview.rowCount} rows — Map Columns:
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {(
                      [
                        ["date", "Date *"],
                        ["description", "Description *"],
                        ["reference", "Reference"],
                        ["debit", "Debit"],
                        ["credit", "Credit"],
                        ["amount", "Amount (if single col)"],
                        ["direction", "Direction (if single col)"],
                        ["balance", "Running Balance"],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                          {label}
                        </label>
                        <select
                          value={mapping[key] || ""}
                          onChange={(e) =>
                            setMapping((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-white"
                        >
                          <option value="">(None)</option>
                          {preview.headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <Upload size={15} />
                      <span>{loading ? "Importing..." : "Confirm & Import Statement"}</span>
                    </button>
                  </div>
                </div>
              )}

              {importResult && (
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2 text-xs">
                  <div className="font-bold text-gray-900">
                    Import Result: {importResult.status} — Imported {importResult.importedRows} /{" "}
                    {importResult.totalRows} (Duplicates: {importResult.duplicateRows}, Errors:{" "}
                    {importResult.errorRows})
                  </div>
                  {importResult.errors.length > 0 && (
                    <ul className="list-disc pl-5 text-rose-700 space-y-0.5">
                      {importResult.errors.slice(0, 10).map((err, i) => (
                        <li key={i}>
                          Row {err.row}: {err.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </form>
          )}

          {/* Import History */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-gray-100">
              <h2 className="text-sm font-bold text-gray-900">Import History</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">File Name</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Imported</th>
                    <th className="py-3 px-4 text-right">Duplicates</th>
                    <th className="py-3 px-4 text-right">Errors</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {importsHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-gray-500">
                        No statement imports found.
                      </td>
                    </tr>
                  ) : (
                    importsHistory.map((imp) => (
                      <tr key={imp.id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 font-medium text-gray-900">{imp.fileName}</td>
                        <td className="py-3 px-4 text-xs font-semibold">{imp.status}</td>
                        <td className="py-3 px-4 text-right font-mono">{imp.totalRows}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700">
                          {imp.importedRows}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-amber-700">
                          {imp.duplicateRows}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-rose-700">
                          {imp.errorRows}
                        </td>
                        <td className="py-3 px-4 text-xs text-gray-500">
                          {new Date(imp.createdAt).toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const detail = await getStatementImport(imp.id);
                                setImportDetail(detail);
                              } catch (err: any) {
                                showToast("error", err?.message || "Failed to load details.");
                              }
                            }}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                          >
                            <Eye size={15} />
                          </button>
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

      {/* TAB 3: TRANSACTIONS & MATCHING */}
      {tab === "transactions" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Bank Account</label>
              <select
                value={txBankId}
                onChange={(e) => {
                  setTxBankId(e.target.value);
                  setTxPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
              >
                <option value="">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.bankName} - {a.accountName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Match Status</label>
              <select
                value={txMatchStatus}
                onChange={(e) => {
                  setTxMatchStatus(e.target.value as BankTransactionMatchStatus | "ALL");
                  setTxPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="UNMATCHED">UNMATCHED</option>
                <option value="MATCHED">MATCHED</option>
                <option value="CLASSIFIED">CLASSIFIED</option>
                <option value="EXCLUDED">EXCLUDED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Date From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setTxPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Date To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setTxPage(1);
                }}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Direction</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-500">
                        No imported bank transactions found.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 whitespace-nowrap text-gray-600">
                          {new Date(tx.transactionDate).toLocaleDateString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-gray-900">{tx.description}</td>
                        <td className="py-3 px-4 font-mono text-xs text-gray-600">
                          {tx.reference || "—"}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span
                            className={
                              tx.direction === "CREDIT" ? "text-emerald-700" : "text-rose-700"
                            }
                          >
                            {tx.direction}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          {formatCurrencyAmount(tx.amount, "INR")}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                            {tx.matchStatus}
                          </span>
                          {tx.possibleDuplicate && (
                            <span
                              title="Another line has the same date, amount and direction"
                              className="ml-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700"
                            >
                              Possible duplicate
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canManageReconcile && (
                            <div className="inline-flex items-center gap-1">
                              {tx.matchStatus === "UNMATCHED" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openMatchModal(tx)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                                  >
                                    <Link2 size={13} /> Match
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setClassifyTx(tx);
                                      setClassification("BANK_FEE");
                                      setCounterAccountId("");
                                      setNarration(tx.description);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-semibold cursor-pointer"
                                  >
                                    <Tag size={13} /> Classify
                                  </button>
                                </>
                              )}
                              {(tx.matchStatus === "MATCHED" ||
                                tx.matchStatus === "CLASSIFIED") && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUnmatchReason("");
                                    setUnmatchTx(tx);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                                >
                                  <Unlink size={13} /> Unmatch
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
              <span>
                Page {txPage} of {txTotalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={txPage <= 1}
                  onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  disabled={txPage >= txTotalPages}
                  onClick={() => setTxPage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RECONCILIATION SESSIONS */}
      {tab === "sessions" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={sessionBankId}
                onChange={(e) => setSessionBankId(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
              >
                <option value="">All Bank Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.bankName} - {a.accountName}
                  </option>
                ))}
              </select>
              <select
                value={sessionStatusFilter}
                onChange={(e) =>
                  setSessionStatusFilter(e.target.value as BankReconciliationSessionStatus | "ALL")
                }
                className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="OPEN">OPEN</option>
                <option value="FINALIZED">FINALIZED</option>
                <option value="REOPENED">REOPENED</option>
              </select>
            </div>
            {canManageReconcile && (
              <button
                type="button"
                onClick={() => setSessionModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Plus size={16} />
                <span>New Reconciliation Session</span>
              </button>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4 text-right">Stmt Opening</th>
                    <th className="py-3 px-4 text-right">Stmt Closing</th>
                    <th className="py-3 px-4 text-right">Book Balance</th>
                    <th className="py-3 px-4 text-right">Difference</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {sessions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-500">
                        No reconciliation sessions found.
                      </td>
                    </tr>
                  ) : (
                    sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-gray-50/70">
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-gray-900">
                          {new Date(s.periodStart).toLocaleDateString("en-IN")} –{" "}
                          {new Date(s.periodEnd).toLocaleDateString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(s.statementOpeningBalance, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(s.statementClosingBalance, "INR")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrencyAmount(s.bookBalance, "INR")}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold ${
                            s.difference === 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {formatCurrencyAmount(s.difference, "INR")}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const d = await getReconciliationDifferences(s.id);
                                  setDifferences(d);
                                } catch (err: any) {
                                  showToast("error", err?.message || "Failed to load differences.");
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                            >
                              Differences
                            </button>
                            {canManageReconcile && s.status !== "FINALIZED" && (
                              <button
                                type="button"
                                onClick={() => handleFinalize(s)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                              >
                                <Lock size={12} /> Finalize
                              </button>
                            )}
                            {canReopenSession && s.status === "FINALIZED" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReopenReason("");
                                  setReopenSessionTarget(s);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                              >
                                <Unlock size={12} /> Reopen
                              </button>
                            )}
                          </div>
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

      {/* Bank Account Create/Edit Modal */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                {editingAccount ? "Edit Bank Account" : "Add Bank Account"}
              </h2>
              <button type="button" onClick={() => setAccountModalOpen(false)} className="p-1.5">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Bank Name *</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Account Display Name *</label>
                  <input
                    type="text"
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
              </div>
              {!editingAccount && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Account Number *</label>
                    <input
                      type="text"
                      minLength={4}
                      value={accNumber}
                      onChange={(e) => setAccNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Opening Balance</label>
                    <input
                      type="number"
                      step="0.01"
                      value={openingBalance}
                      onChange={(e) => setOpeningBalance(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl font-mono"
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Linked ASSET GL Account *
                  </label>
                  <select
                    value={glAccountId}
                    onChange={(e) => setGlAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                    required
                  >
                    <option value="">Select GL account...</option>
                    {assetGlAccounts.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.code} - {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />
                <span>Set as default bank account</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAcc}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingAcc ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Match Candidates Modal */}
      {matchTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                Match Transaction ({formatCurrencyAmount(matchTx.amount, "INR")})
              </h2>
              <button type="button" onClick={() => setMatchTx(null)} className="p-1.5">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-gray-500">{matchTx.description}</p>
            {candidates.length > 0 && (
              <input
                value={matchComment}
                onChange={(e) => setMatchComment(e.target.value)}
                placeholder="Comment (needed when the amounts differ or the dates are over 30 days apart)"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
              />
            )}
            {matchError && <p className="text-xs text-rose-700">{matchError}</p>}
            {candidatesLoading ? (
              <p className="text-sm text-gray-500">Searching Zyoris candidates...</p>
            ) : candidates.length === 0 ? (
              <p className="text-sm text-gray-500 py-4">
                No matching Zyoris transactions found. You can classify this row instead (Bank Fee / Interest / Transfer).
              </p>
            ) : (
              <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl max-h-80 overflow-y-auto">
                {candidates.map((c) => (
                  <div
                    key={`${c.matchedType}-${c.matchedId}`}
                    className="p-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-gray-900">
                        {c.matchedType} — {c.reference || c.matchedId}
                      </div>
                      <div className="text-xs text-gray-500">
                        {new Date(c.date).toLocaleDateString("en-IN")}{c.confidence ? ` · ${c.confidence.charAt(0)}${c.confidence.slice(1).toLowerCase()} confidence` : ` · Score: ${c.score}`}
                      </div>
                      {(c.reasons ?? []).length > 0 && (
                        <div className="text-xs text-gray-500">{c.reasons!.join(" · ")}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold">
                        {formatCurrencyAmount(c.amount, "INR")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleConfirmMatch(c)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Select Match
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Classify Modal */}
      {classifyTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Classify Bank Transaction</h2>
              <button type="button" onClick={() => setClassifyTx(null)} className="p-1.5">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleClassifySubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Classification *
                </label>
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as BankClassificationType)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                >
                  <option value="BANK_FEE">BANK_FEE</option>
                  <option value="BANK_INTEREST">BANK_INTEREST</option>
                  <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                </select>
              </div>
              {classification === "BANK_TRANSFER" && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Counter GL Account *
                  </label>
                  <select
                    value={counterAccountId}
                    onChange={(e) => setCounterAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                    required
                  >
                    <option value="">Select counter account...</option>
                    {glAccounts.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.code} - {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Narration</label>
                <input
                  type="text"
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClassifyTx(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold"
                >
                  Classify & Post GL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Detail Modal */}
      {importDetail && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">{importDetail.fileName}</h2>
              <button type="button" onClick={() => setImportDetail(null)} className="p-1.5">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-gray-600">
              Status: {importDetail.status} · Imported: {importDetail.importedRows} · Duplicates:{" "}
              {importDetail.duplicateRows} · Errors: {importDetail.errorRows}
            </p>
            {importDetail.errors && importDetail.errors.length > 0 && (
              <div className="max-h-60 overflow-y-auto bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 space-y-1">
                {importDetail.errors.map((e, i) => (
                  <div key={i}>
                    Row {e.row}: {e.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Session Modal */}
      {sessionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">New Reconciliation Session</h2>
              <button type="button" onClick={() => setSessionModalOpen(false)} className="p-1.5">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateSession} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Bank Account *</label>
                <select
                  value={newSessBankId}
                  onChange={(e) => setNewSessBankId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white"
                  required
                >
                  {accounts.filter((a) => a.isActive).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.bankName} - {a.accountName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Period Start *</label>
                  <input
                    type="date"
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Period End *</label>
                  <input
                    type="date"
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Stmt Opening Balance *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={stmtOpenBal}
                    onChange={(e) => setStmtOpenBal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Stmt Closing Balance *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={stmtCloseBal}
                    onChange={(e) => setStmtCloseBal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl font-mono"
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSessionModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                >
                  Create Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Differences Modal */}
      {differences && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Reconciliation Differences</h2>
              <button type="button" onClick={() => setDifferences(null)} className="p-1.5">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-gray-600">
              {differences.matchedCount ?? 0} matched, {differences.classifiedCount ?? 0} classified,{" "}
              {differences.unmatchedCount} unmatched. Difference:{" "}
              <strong className={differences.difference === 0 ? "text-emerald-700" : "text-rose-700"}>
                {formatCurrencyAmount(differences.difference, "INR")}
              </strong>
            </p>
            <div className="grid grid-cols-3 gap-3 text-xs bg-gray-50 p-3 rounded-xl">
              <div>
                <span className="text-gray-500 block">Statement Closing</span>
                <strong className="font-mono">
                  {formatCurrencyAmount(differences.statementClosingBalance, "INR")}
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Book Balance</span>
                <strong className="font-mono">
                  {formatCurrencyAmount(differences.bookBalance, "INR")}
                </strong>
              </div>
              <div>
                <span className="text-gray-500 block">Unmatched ({differences.unmatchedCount})</span>
                <strong className="font-mono text-rose-700">
                  {formatCurrencyAmount(differences.unmatchedNetAmount, "INR")}
                </strong>
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl text-xs">
              {differences.unmatchedTransactions.length === 0 ? (
                <p className="p-4 text-center text-emerald-700">All transactions matched!</p>
              ) : (
                differences.unmatchedTransactions.map((t) => (
                  <div key={t.id} className="p-3 flex justify-between gap-2">
                    <div>
                      <div className="font-semibold text-gray-900">{t.description}</div>
                      <div className="text-gray-500">
                        {new Date(t.transactionDate).toLocaleDateString("en-IN")} · {t.direction}
                      </div>
                    </div>
                    <span className="font-mono font-bold">
                      {formatCurrencyAmount(t.amount, "INR")}
                    </span>
                  </div>
                ))
              )}
            </div>
            {(differences.unmatchedLedgerEntries ?? []).length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-gray-900">In the books but not on the bank statement</h3>
                <div className="max-h-40 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl text-xs">
                  {differences.unmatchedLedgerEntries!.map((l) => (
                    <div key={l.journalLineId} className="p-3 flex justify-between gap-2">
                      <span>
                        {l.journalNumber || l.reference || l.journalLineId} · {new Date(l.entryDate).toLocaleDateString("en-IN")}
                        {l.description ? ` · ${l.description}` : ""}
                      </span>
                      <span className="font-mono font-bold">{formatCurrencyAmount(l.amount, "INR")}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unmatch Reason Modal */}
      {unmatchTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Unmatch Bank Transaction</h2>
            {unmatchTx.matchStatus === "CLASSIFIED" && (
              <p className="text-xs text-amber-700">The journal this classification posted will be reversed.</p>
            )}
            <form onSubmit={handleUnmatchSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Reason *</label>
                <textarea
                  rows={3}
                  value={unmatchReason}
                  onChange={(e) => setUnmatchReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setUnmatchTx(null)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold">
                  Unmatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reopen Reason Modal */}
      {reopenSessionTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Reopen Reconciliation Session</h2>
            <form onSubmit={handleReopenSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Reason *</label>
                <textarea
                  rows={3}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReopenSessionTarget(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold"
                >
                  Confirm Reopen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
