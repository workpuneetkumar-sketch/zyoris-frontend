"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchPurchaseOrders,
  fetchRequisitions,
  fetchRfqs,
  fetchVendorBills,
  fetchVendorSuggestions,
} from "@/lib/api/procurementApi";
import { ProcurementSubNav } from "@/components/procurement/ProcurementSubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import type {
  PurchaseOrder,
  PurchaseRequisition,
  Rfq,
  VendorBill,
} from "@/types/procurement";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  PackageCheck,
  RefreshCw,
  Scale,
  ShoppingCart,
} from "lucide-react";

export default function ProcurementHubPage() {
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([]);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [bills, setBills] = useState<VendorBill[]>([]);
  const [vendorCount, setVendorCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prRes, rfqRes, poRes, billRes, vendorRes] = await Promise.allSettled([
        fetchRequisitions(),
        fetchRfqs(),
        fetchPurchaseOrders(),
        fetchVendorBills(),
        fetchVendorSuggestions(),
      ]);

      if (prRes.status === "fulfilled") setRequisitions(prRes.value);
      else setError(prRes.reason);

      if (rfqRes.status === "fulfilled") setRfqs(rfqRes.value);
      if (poRes.status === "fulfilled") setOrders(poRes.value);
      if (billRes.status === "fulfilled") setBills(billRes.value);
      if (vendorRes.status === "fulfilled") setVendorCount(vendorRes.value.length);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pendingApprovals = requisitions.filter((r) => r.status === "SUBMITTED").length;
  const approvedReqs = requisitions.filter((r) => r.status === "APPROVED").length;
  const openRfqs = rfqs.filter((r) => ["OPEN", "EVALUATING"].includes(r.status)).length;
  const activePos = orders.filter((o) =>
    ["APPROVED", "ISSUED", "PARTIALLY_RECEIVED"].includes(o.status)
  ).length;
  const matchIssues = bills.filter(
    (b) => b.matchStatus && !["MATCHED", "PENDING_GRN", "PENDING_BILL"].includes(b.matchStatus)
  ).length;

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Procurement &amp; Sourcing
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            End-to-end Procure-to-Pay workflow: Requisitions, RFQs, Purchase Orders, GRNs &amp; Three-Way Match.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <Link
            href="/procurement/requisitions?new=1"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <FilePlus2 size={14} />
            New Purchase Request
          </Link>
        </div>
      </div>

      <ProcurementSubNav />

      {error && <ErpErrorBanner error={error} endpoint="/api/procurement/*" onRetry={load} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <Link
          href="/procurement/requisitions"
          className="bg-white border border-gray-200 rounded-2xl p-4 hover:border-blue-300 transition-all shadow-sm"
        >
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Requisitions</p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">{requisitions.length}</p>
          <p className="text-xs text-emerald-600 font-semibold mt-1">{approvedReqs} ready for RFQ/PO</p>
        </Link>
        <Link
          href="/procurement/approvals"
          className="bg-white border border-gray-200 rounded-2xl p-4 hover:border-blue-300 transition-all shadow-sm"
        >
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Pending Approvals</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{pendingApprovals}</p>
          <p className="text-xs text-gray-500 mt-1">Awaiting review</p>
        </Link>
        <Link
          href="/procurement/rfqs"
          className="bg-white border border-gray-200 rounded-2xl p-4 hover:border-blue-300 transition-all shadow-sm"
        >
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Open RFQs</p>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">{openRfqs}</p>
          <p className="text-xs text-gray-500 mt-1">{rfqs.length} total RFQs</p>
        </Link>
        <Link
          href="/procurement/purchase-orders"
          className="bg-white border border-gray-200 rounded-2xl p-4 hover:border-blue-300 transition-all shadow-sm"
        >
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Active POs</p>
          <p className="text-2xl font-extrabold text-indigo-600 mt-1">{activePos}</p>
          <p className="text-xs text-gray-500 mt-1">{orders.length} total POs</p>
        </Link>
        <Link
          href="/procurement/three-way-match"
          className="bg-white border border-gray-200 rounded-2xl p-4 hover:border-blue-300 transition-all shadow-sm"
        >
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Match Alerts</p>
          <p className="text-2xl font-extrabold text-red-600 mt-1">{matchIssues}</p>
          <p className="text-xs text-gray-500 mt-1">{bills.length} vendor bills</p>
        </Link>
        <Link
          href="/procurement/vendors"
          className="bg-white border border-gray-200 rounded-2xl p-4 hover:border-blue-300 transition-all shadow-sm"
        >
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Vendors</p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">{vendorCount}</p>
          <p className="text-xs text-gray-500 mt-1">Canonical Om IDs</p>
        </Link>
      </div>

      {/* Quick Workflow Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[
          {
            title: "Purchase Requisitions",
            desc: "Create internal buy requests, attach supporting files, save drafts or submit for approval.",
            href: "/procurement/requisitions",
            icon: FilePlus2,
            color: "bg-blue-50 text-blue-600 border-blue-100",
          },
          {
            title: "Approval Inbox",
            desc: "Approve, reject, or request changes on submitted requisitions with full audit history.",
            href: "/procurement/approvals",
            icon: ClipboardCheck,
            color: "bg-amber-50 text-amber-600 border-amber-100",
          },
          {
            title: "RFQs & Quote Comparison",
            desc: "Invite vendors, record quotations with attachments, flag expired quotes, and select winner.",
            href: "/procurement/rfqs",
            icon: FileSpreadsheet,
            color: "bg-violet-50 text-violet-600 border-violet-100",
          },
          {
            title: "Purchase Orders",
            desc: "Issue POs from approved requests or awarded quotes, manage approvals, and track amendments.",
            href: "/procurement/purchase-orders",
            icon: ShoppingCart,
            color: "bg-indigo-50 text-indigo-600 border-indigo-100",
          },
          {
            title: "GRN & Purchase Returns",
            desc: "Record partial/full receipts with accepted vs rejected quantities and raise returns against GRNs.",
            href: "/procurement/grns",
            icon: PackageCheck,
            color: "bg-emerald-50 text-emerald-600 border-emerald-100",
          },
          {
            title: "Vendor Bills & 3-Way Match",
            desc: "Compare PO, GRN accepted quantities, and Om Vendor Bills to flag mismatches before payment.",
            href: "/procurement/three-way-match",
            icon: Scale,
            color: "bg-rose-50 text-rose-600 border-rose-100",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="bg-white border border-gray-200 rounded-2xl p-5 hover:shadow-md hover:border-blue-200 transition-all flex flex-col justify-between gap-4 group"
            >
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl border ${card.color} shrink-0`}>
                  <Icon size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">{card.title}</h2>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">{card.desc}</p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 group-hover:translate-x-0.5 transition-transform">
                <span>Open workspace</span>
                <ArrowRight size={13} />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Recent Requisitions & Purchase Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-900">Recent Purchase Requisitions</h3>
            <Link href="/procurement/requisitions" className="text-xs font-semibold text-blue-600 hover:underline">
              View all
            </Link>
          </div>
          {requisitions.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No purchase requisitions found.</p>
          ) : (
            <div className="space-y-2.5">
              {requisitions.slice(0, 5).map((pr) => (
                <Link
                  key={pr.id}
                  href={`/procurement/requisitions/${pr.id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 truncate">
                      {pr.requisitionNumber} · {pr.department}
                    </p>
                    <p className="text-[11px] text-gray-500 truncate">
                      {pr.requesterName || "Requester"} · Due {formatShortDate(pr.requiredByDate)}
                    </p>
                  </div>
                  <ErpStatusBadge status={pr.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-900">Recent Purchase Orders</h3>
            <Link href="/procurement/purchase-orders" className="text-xs font-semibold text-blue-600 hover:underline">
              View all
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No purchase orders found.</p>
          ) : (
            <div className="space-y-2.5">
              {orders.slice(0, 5).map((po) => (
                <Link
                  key={po.id}
                  href={`/procurement/purchase-orders/${po.id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 truncate">
                      {po.poNumber} · {po.vendorName || po.vendorId}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {formatCurrencyAmount(po.grandTotal, po.currency)} · v{po.version || 1}
                    </p>
                  </div>
                  <ErpStatusBadge status={po.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
