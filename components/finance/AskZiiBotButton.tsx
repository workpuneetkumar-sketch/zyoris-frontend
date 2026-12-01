"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";

export type FinanceAIEntityType =
  | "finance-overview"
  | "invoice"
  | "expense"
  | "payment"
  | "customer";

export interface FinanceAIContextPayload {
  entityType: FinanceAIEntityType;
  entityId?: string;
  label: string;
  status?: string;
  currency?: string;
  summary: Record<string, string | number | boolean | null | undefined>;
  suggestedPrompts?: string[];
}

interface AskZiiBotButtonProps {
  context: FinanceAIContextPayload;
  requiredPermission?: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

const ALLOWED_SUMMARY_KEYS = new Set([
  "activePage",
  "period",
  "totalRevenue",
  "totalExpenses",
  "netProfit",
  "receivables",
  "payables",
  "overdue",
  "collections",
  "invoiceNumber",
  "clientName",
  "totalAmount",
  "balanceDue",
  "dueDate",
  "category",
  "amount",
  "expenseDate",
  "submitter",
  "linkedInvoiceId",
  "method",
  "direction",
  "totalBilled",
  "totalPaid",
  "overdueBalance",
  "openInvoiceCount",
]);

export function buildSanitizedFinanceContext(
  payload: FinanceAIContextPayload
): FinanceAIContextPayload & { seedMessage: string } {
  const safeSummary: Record<string, string | number | boolean | null | undefined> = {};
  for (const [key, val] of Object.entries(payload.summary || {})) {
    if (ALLOWED_SUMMARY_KEYS.has(key) && val !== undefined) {
      safeSummary[key] = val;
    }
  }

  const currency = payload.currency || "INR";
  const summaryLines = Object.entries(safeSummary)
    .filter(([, v]) => v !== null && v !== "")
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");

  const promptsText = payload.suggestedPrompts?.length
    ? `\n\nSuggested questions:\n${payload.suggestedPrompts.map((p) => `• ${p}`).join("\n")}`
    : "";

  const seedMessage = [
    `Finance Context (${payload.entityType}): **${payload.label}**`,
    payload.entityId ? `Record ID: \`${payload.entityId}\`` : null,
    payload.status ? `Status: **${payload.status}**` : null,
    `Currency: **${currency} (₹)**`,
    summaryLines ? `\nSummary:\n${summaryLines}` : null,
    promptsText,
    `\nPlease summarize key insights or risks for this record in INR (₹).`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    entityType: payload.entityType,
    entityId: payload.entityId,
    label: payload.label,
    status: payload.status,
    currency,
    summary: safeSummary,
    suggestedPrompts: payload.suggestedPrompts,
    seedMessage,
  };
}

export const AskZiiBotButton: React.FC<AskZiiBotButtonProps> = ({
  context,
  requiredPermission = "finance.view",
  label = "Ask ZiiBot",
  compact = false,
  className = "",
}) => {
  const { isAuthenticated, sessionStatus } = useAuth();
  const { hasPermission, isAdmin } = useRBAC();

  if (sessionStatus === "checking" || !isAuthenticated) return null;

  const permitted =
    isAdmin ||
    hasPermission(requiredPermission) ||
    hasPermission("finance.view");

  if (!permitted) return null;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const detail = buildSanitizedFinanceContext(context);
    window.dispatchEvent(new CustomEvent("zii:open-with-context", { detail }));
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        title={`${label} about ${context.label}`}
        aria-label={`${label} about ${context.label}`}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-[#4f46e5] border border-indigo-200/80 hover:bg-indigo-100 text-[11px] font-semibold transition-colors ${className}`}
      >
        <Sparkles className="w-3 h-3 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`${label} about ${context.label}`}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 bg-indigo-50 text-[#4f46e5] border border-indigo-200 hover:bg-indigo-100 rounded-xl transition-colors ${className}`}
    >
      <Sparkles className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
};
