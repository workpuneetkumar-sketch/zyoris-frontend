"use client";

import Link from "next/link";
import { CircleDollarSign, ArrowUpRight } from "lucide-react";
import type { CustomerFinancials } from "@/types/customer360";
import { provenanceOf, unwrap } from "@/types/customer360";
import { SectionCard } from "../SectionCard";
import { SectionEmpty } from "../SectionStates";
import { StatTile, formatDate, formatMoney } from "../primitives";
import { computeReceivableAging } from "@/lib/api/finance/payablesApi";
import type { Invoice } from "@/lib/api/finance/invoicesApi";
import { AskZiiBotButton } from "@/components/finance/AskZiiBotButton";

export function FinancialsSection({
  financials,
  invoices = [],
  customerId,
}: {
  financials?: CustomerFinancials | null;
  invoices?: Invoice[];
  customerId?: string;
}) {
  const currency = financials?.currency ?? null;
  const arr = unwrap(financials?.arr ?? null);
  const mrr = unwrap(financials?.mrr ?? null);
  const ltv = unwrap(financials?.lifetimeValue ?? null);
  const open = unwrap(financials?.openInvoicesTotal ?? null);
  const overdue = unwrap(financials?.overdueInvoicesTotal ?? null);

  const aging = computeReceivableAging(invoices);
  const totalBilled = invoices.reduce((s, i) => s + i.totalAmount, 0);
  const totalPaid = invoices.filter((i) => i.status === "PAID").reduce((s, i) => s + i.totalAmount, 0);
  const balanceDue = invoices.length > 0 ? aging.totalReceivable : open ?? 0;

  const hasContent =
    invoices.length > 0 ||
    (financials != null &&
      [arr, mrr, ltv, open, overdue, financials.lastPaymentAt, financials.nextRenewalDate].some(
        (v) => v != null
      ));

  return (
    <SectionCard
      id="financials"
      title="Financials"
      icon={CircleDollarSign}
      description="Recurring revenue, invoices and renewals"
    >
      {!hasContent ? (
        <SectionEmpty
          title="No financial data linked"
          description="Revenue and invoice figures from billing will appear here once connected."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile
              label="ARR"
              value={arr != null ? formatMoney(arr, currency) : null}
              provenance={provenanceOf(financials?.arr ?? null)}
            />
            <StatTile
              label="MRR"
              value={mrr != null ? formatMoney(mrr, currency) : null}
              provenance={provenanceOf(financials?.mrr ?? null)}
            />
            <StatTile
              label="Lifetime value"
              value={ltv != null ? formatMoney(ltv, currency) : null}
              provenance={provenanceOf(financials?.lifetimeValue ?? null)}
            />
            <StatTile
              label="Open invoices"
              value={open != null ? formatMoney(open, currency) : null}
              provenance={provenanceOf(financials?.openInvoicesTotal ?? null)}
            />
            <StatTile
              label="Overdue"
              value={overdue != null ? formatMoney(overdue, currency) : null}
              provenance={provenanceOf(financials?.overdueInvoicesTotal ?? null)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-xl border border-border-light p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Last payment
              </div>
              <div className="mt-1 text-text">
                {financials?.lastPaymentAmount != null
                  ? formatMoney(financials.lastPaymentAmount, currency)
                  : "—"}
                <span className="text-text-secondary">
                  {financials?.lastPaymentAt ? ` on ${formatDate(financials.lastPaymentAt)}` : ""}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-border-light p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Next renewal
              </div>
              <div className="mt-1 text-text">
                {financials?.nextRenewalDate ? formatDate(financials.nextRenewalDate) : "—"}
                <span className="text-text-secondary">
                  {financials?.nextRenewalAmount != null
                    ? ` · ${formatMoney(financials.nextRenewalAmount, currency)}`
                    : ""}
                </span>
              </div>
            </div>
          </div>

          {/* Customer Statement & Receivable Aging Buckets */}
          <div className="rounded-xl border border-border-light p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Customer Statement &amp; Aging
              </div>
              <div className="flex items-center gap-2">
                <AskZiiBotButton
                  compact
                  requiredPermission="customers.view"
                  context={{
                    entityType: "customer",
                    entityId: customerId,
                    label: customerId ? `Customer ${customerId}` : "Customer Financials",
                    currency: currency || "INR",
                    summary: {
                      totalBilled: `₹${Number(totalBilled || (ltv ?? 0)).toLocaleString("en-IN")}`,
                      totalPaid: `₹${Number(totalPaid).toLocaleString("en-IN")}`,
                      overdueBalance: `₹${Number(overdue ?? aging.totalReceivable - aging.current).toLocaleString("en-IN")}`,
                      openInvoiceCount: invoices.filter((i) => i.status !== "PAID").length,
                    },
                    suggestedPrompts: [
                      "Analyze this customer's payment behavior and overdue risk",
                      "Draft a collections follow-up for overdue balance",
                    ],
                  }}
                />
                <Link
                  href={customerId ? `/finance/invoices?search=${encodeURIComponent(customerId)}` : "/finance/invoices"}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f46e5] hover:underline"
                >
                  View Invoices <ArrowUpRight size={12} />
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-gray-50 rounded-lg p-2.5">
                <span className="text-gray-500 block">Total Billed</span>
                <span className="font-bold text-gray-900 tabular-nums">
                  {formatMoney(totalBilled || (ltv ?? 0), currency)}
                </span>
              </div>
              <div className="bg-emerald-50/70 rounded-lg p-2.5">
                <span className="text-emerald-700 block">Paid</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatMoney(totalPaid, currency)}
                </span>
              </div>
              <div className="bg-amber-50/70 rounded-lg p-2.5">
                <span className="text-amber-700 block">Balance Due</span>
                <span className="font-bold text-amber-800 tabular-nums">
                  {formatMoney(balanceDue, currency)}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-[11px] text-center">
              {[
                { label: "Current", value: aging.current || Math.max(0, (open ?? 0) - (overdue ?? 0)) },
                { label: "1–30d", value: aging.days1to30 },
                { label: "31–60d", value: aging.days31to60 },
                { label: "61–90d", value: aging.days61to90 },
                { label: "90+d", value: aging.days90plus },
              ].map((b) => (
                <div key={b.label} className="rounded-lg border border-gray-100 bg-white p-2">
                  <span className="text-gray-400 block">{b.label}</span>
                  <span className="font-semibold text-gray-800 tabular-nums">
                    {formatMoney(b.value, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
