"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  AlertCircle,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  getInvoices,
  updateInvoice,
  Invoice,
} from "@/lib/api/finance/invoicesApi";
import { listPayments } from "@/lib/api/paymentService";
import { CreateInvoiceModal, InvoiceDetailModal } from "@/components/finance/invoices/InvoiceModals";
import { RecordPaymentModal } from "@/components/finance/invoices/RecordPaymentModal";
import { StatsCards } from "@/components/finance/invoices/InvoiceStats";
import { InvoiceTable } from "@/components/finance/invoices/InvoiceTable";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { FinanceAccessDenied } from "@/components/finance/FinanceAccessDenied";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { useRBAC } from "@/hooks/useRBAC";
import { InvoicePreviewModal } from "@/components/finance/invoices/InvoicePreviewModal";
import { usePayment } from "@/context/PaymentContext";
import { getInvoiceReceivable } from "@/lib/api/finance/invoicesApi";
import * as XLSX from "xlsx";

// ── Types ─────────────────────────────────────────────────

type StatusFilter = "ALL" | "DRAFT" | "SENT" | "PAID" | "OVERDUE" | "UNPAID";

interface ToastMessage {
  type: "success" | "error" | "info";
  message: string;
}

// ── Toast Component ──────────────────────────────────────

function Toast({ toast, onClose }: { toast: ToastMessage; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const getIcon = () => {
    if (toast.type === "success") return <CheckCircle2 size={18} className="text-green-600" />;
    if (toast.type === "error") return <XCircle size={18} className="text-red-600" />;
    return <AlertCircle size={18} className="text-blue-600" />;
  };

  const getStyles = () => {
    if (toast.type === "success") return "bg-green-50 border-green-200 text-green-800";
    if (toast.type === "error") return "bg-red-50 border-red-200 text-red-800";
    return "bg-blue-50 border-blue-200 text-blue-800";
  };

  return (
    <div
      className={`fixed top-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-lg border ${getStyles()} animate-slide-in`}
    >
      <div className="w-8 h-8 rounded-full bg-white/50 flex items-center justify-center">
        {getIcon()}
      </div>
      <p className="text-sm font-medium">{toast.message}</p>
      <button onClick={onClose} className="ml-2 p-1 hover:bg-black/5 rounded-lg transition-colors">
        <X size={14} />
      </button>
    </div>
  );
}

// ── Main Page Component ──────────────────────────────────

export default function InvoicesPage() {
  const router = useRouter();
  const { hasPermission, isAdmin, permissionsLoaded } = useRBAC();
  const canViewInvoices = isAdmin || hasPermission("invoices.view") || hasPermission("finance.view");
  const searchParams = useSearchParams();
  const { getPayments } = usePayment();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [apiPaidByInvoice, setApiPaidByInvoice] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [recordPaymentInvoice, setRecordPaymentInvoice] = useState<Invoice | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [upcomingSortAsc, setUpcomingSortAsc] = useState(false);
  const [pendingRecordAction, setPendingRecordAction] = useState(false);

  const handlePayNow = (invoiceId: string) => {
    router.push(`/payment/${invoiceId}`);
  };

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const filters: any = {};
      if (statusFilter !== "ALL" && statusFilter !== "UNPAID") filters.status = statusFilter;
      if (searchQuery) filters.search = searchQuery;
      const [data, payments] = await Promise.all([
        getInvoices(filters),
        listPayments().catch(() => []),
      ]);
      const paidMap: Record<string, number> = {};
      payments.forEach((p) => {
        if (p.status === "PAID" || p.status === "AUTHORIZED") {
          paidMap[p.invoiceId] = (paidMap[p.invoiceId] || 0) + (Number(p.amount) || 0);
        }
      });
      setApiPaidByInvoice(paidMap);
      setInvoices(data);
    } catch (err: any) {
      setError(err.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  // Refresh when returning from a successful payment (?refresh=1)
  useEffect(() => {
    if (searchParams?.get("refresh") === "1") {
      loadInvoices();
      // Remove the query param without re-triggering the effect
      router.replace("/finance/invoices", { scroll: false });
    }
  }, [searchParams, loadInvoices, router]);

  // Sync URL query params (?status=unpaid|overdue|paid|sent|draft, ?view=upcoming, ?action=create|record-payment)
  useEffect(() => {
    if (!searchParams) return;
    const statusParam = searchParams.get("status")?.toUpperCase();
    if (
      statusParam === "UNPAID" ||
      statusParam === "OVERDUE" ||
      statusParam === "PAID" ||
      statusParam === "SENT" ||
      statusParam === "DRAFT"
    ) {
      setStatusFilter(statusParam);
      setCurrentPage(1);
    }

    const viewParam = searchParams.get("view")?.toLowerCase();
    if (viewParam === "upcoming") {
      setStatusFilter("UNPAID");
      setUpcomingSortAsc(true);
      setCurrentPage(1);
    }

    const actionParam = searchParams.get("action")?.toLowerCase();
    if (actionParam === "create" && hasPermission("invoices.create")) {
      setShowCreateModal(true);
    } else if (actionParam === "record-payment") {
      setStatusFilter("UNPAID");
      setPendingRecordAction(true);
    }
  }, [searchParams, hasPermission]);

  useEffect(() => {
    if (!pendingRecordAction || loading) return;
    setPendingRecordAction(false);
    const canRecord =
      hasPermission("invoices.update") ||
      hasPermission("payments.create") ||
      hasPermission("finance.update");
    if (!canRecord) return;
    const firstUnpaid = invoices.find((inv) => inv.status !== "PAID");
    if (firstUnpaid) {
      setRecordPaymentInvoice(firstUnpaid);
    } else {
      setToast({ type: "info", message: "No unpaid invoices available to record payment." });
    }
  }, [pendingRecordAction, loading, invoices, hasPermission]);

  const handleCreateSuccess = (newInvoice: Invoice) => { 
    setInvoices(prev => [newInvoice, ...prev]); 
    setToast({ type: "success", message: "Invoice created successfully!" }); 
  };

  const handleStatusChange = () => { 
    loadInvoices(); 
    setToast({ type: "success", message: "Invoice status updated!" }); 
  };

  const handleStatusUpdate = async (id: string, newStatus: "SENT" | "PAID") => {
    try {
      await updateInvoice(id, { status: newStatus });
      loadInvoices();
      setToast({ type: "success", message: `Invoice marked as ${newStatus}` });
    } catch (err: any) {
      setToast({ type: "error", message: err.message });
    }
  };

  const handleExportExcel = () => {
    if (invoices.length === 0) {
      setToast({ type: "error", message: "No data to export" });
      return;
    }
    
    const formatDate = (dateStr: string): string => {
      if (!dateStr) return "—";
      return new Date(dateStr).toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      });
    };

    const exportData = invoices.map(inv => ({ 
      "Invoice #": inv.invoiceNumber, 
      "Client": inv.clientName, 
      "Amount": inv.totalAmount, 
      "Status": inv.status, 
      "Due Date": formatDate(inv.dueDate) 
    }));
    
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Invoices");
    XLSX.writeFile(wb, `Invoices_${new Date().toISOString().split('T')[0]}.xlsx`);
    setToast({ type: "success", message: `Exported ${invoices.length} invoices successfully!` });
  };

  const handleResetFilters = () => {
    setStatusFilter("ALL");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const paidByInvoice = React.useMemo(() => {
    const combined: Record<string, number> = { ...apiPaidByInvoice };
    invoices.forEach((inv) => {
      const localPayments = getPayments(inv.id);
      if (localPayments.length > 0) {
        const localSum = localPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
        combined[inv.id] = (combined[inv.id] || 0) + localSum;
      }
    });
    return combined;
  }, [apiPaidByInvoice, invoices, getPayments]);

  if (permissionsLoaded && !canViewInvoices) {
    return (
      <FinanceAccessDenied
        title="Invoices Access Restricted"
        message="You do not have permission to view or manage invoices."
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa]">
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
      {showCreateModal && <CreateInvoiceModal onClose={() => setShowCreateModal(false)} onSuccess={handleCreateSuccess} setToast={setToast} />}
      {selectedInvoiceId && (
        <InvoiceDetailModal
          invoiceId={selectedInvoiceId}
          onClose={() => setSelectedInvoiceId(null)}
          onStatusChange={handleStatusChange}
          setToast={setToast}
          paidAmount={paidByInvoice[selectedInvoiceId] || 0}
          onRecordPayment={(inv) => {
            setSelectedInvoiceId(null);
            setRecordPaymentInvoice(inv);
          }}
        />
      )}
      {previewInvoiceId && (
        <InvoicePreviewModal
          invoiceId={previewInvoiceId}
          onClose={() => setPreviewInvoiceId(null)}
          setToast={setToast}
        />
      )}
      <RecordPaymentModal
        isOpen={Boolean(recordPaymentInvoice)}
        onClose={() => setRecordPaymentInvoice(null)}
        invoice={recordPaymentInvoice}
        balanceDue={
          recordPaymentInvoice
            ? getInvoiceReceivable(recordPaymentInvoice, paidByInvoice[recordPaymentInvoice.id] || 0)
            : 0
        }
        onSuccess={({ amount, isFullPayment }) => {
          setToast({
            type: "success",
            message: isFullPayment
              ? `Recorded ₹${amount.toLocaleString("en-IN")} — Invoice marked Paid!`
              : `Recorded partial payment of ₹${amount.toLocaleString("en-IN")}!`,
          });
          loadInvoices();
        }}
        onError={(msg) => setToast({ type: "error", message: msg })}
      />

      <div className="px-6 py-6 max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
            <p className="text-sm text-gray-500 mt-0.5">Manage and track all your invoices</p>
          </div>
          <div className="flex items-center gap-3">
            <PermissionGuard permission="invoices.view">
              <button onClick={handleExportExcel} className="flex items-center gap-2 px-4 py-2.5 border border-[#dde2ee] bg-white rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-all">
                <FileSpreadsheet size={16} className="text-green-600" /> Export
              </button>
            </PermissionGuard>
            <PermissionGuard permission="invoices.create">
              <button onClick={() => setShowCreateModal(true)} className="flex items-center gap-2 px-5 py-2.5 bg-[#4f46e5] hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-all">
                <Plus size={16} /> Create Invoice
              </button>
            </PermissionGuard>
          </div>
        </div>

        <div className="mb-6">
          <FinanceSubNav />
        </div>

        {/* Stats Cards */}
        {!loading && !error && (
          <StatsCards
            invoices={invoices}
            onViewOverdue={() => {
              setStatusFilter("OVERDUE");
              setCurrentPage(1);
            }}
          />
        )}

        {/* Invoice Table */}
        <InvoiceTable
          invoices={invoices}
          paidByInvoice={paidByInvoice}
          loading={loading}
          error={error}
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          currentPage={currentPage}
          onSearchChange={setSearchQuery}
          onStatusFilterChange={setStatusFilter}
          onPageChange={setCurrentPage}
          onResetFilters={handleResetFilters}
          onRefresh={loadInvoices}
          onViewInvoice={setSelectedInvoiceId}
          onStatusUpdate={handleStatusUpdate}
          onCreateClick={() => setShowCreateModal(true)}
          onExportExcel={handleExportExcel}
          onPreviewInvoice={setPreviewInvoiceId}
          onPayNow={handlePayNow}
          onRecordPayment={setRecordPaymentInvoice}
          initialSortDir={upcomingSortAsc ? "asc" : "desc"}
        />
      </div>

      <style jsx>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-slide-in {
          animation: slideIn 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}