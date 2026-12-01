// lib/api/finance/financeSettings.ts
// Finance organization settings persisted via /finance/settings API + localStorage read-through cache for synchronous invoice preview/print.

import api from "@/lib/api/api";

export interface FinanceSettings {
  legalName: string;
  gstin: string;
  registeredAddress: string;
  supportEmail: string;
  defaultCurrency: string;
  invoicePrefix: string;
  nextSequence: number;
  defaultPaymentTerms: string;
  bankAccountDetails: string;
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  legalName: "Zyoris Technologies Pvt. Ltd.",
  gstin: "",
  registeredAddress: "Noida, India",
  supportEmail: "billing@zyoris.com",
  defaultCurrency: "INR ₹",
  invoicePrefix: "INV-",
  nextSequence: 1,
  defaultPaymentTerms: "Net 15",
  bankAccountDetails: "",
};

const STORAGE_KEY = "zyoris_finance_settings_v1";

export function getFinanceSettings(): FinanceSettings {
  if (typeof window === "undefined") return DEFAULT_FINANCE_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FINANCE_SETTINGS;
    return { ...DEFAULT_FINANCE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_FINANCE_SETTINGS;
  }
}

export function cacheFinanceSettings(settings: FinanceSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export async function loadFinanceSettings(): Promise<FinanceSettings> {
  const res = await api.get("/finance/settings");
  const raw = res.data?.data ?? res.data;
  if (raw && typeof raw === "object") {
    const merged = { ...DEFAULT_FINANCE_SETTINGS, ...raw };
    cacheFinanceSettings(merged);
    return merged;
  }
  return getFinanceSettings();
}

export async function saveFinanceSettings(settings: FinanceSettings): Promise<FinanceSettings> {
  const normalized: FinanceSettings = {
    ...DEFAULT_FINANCE_SETTINGS,
    ...settings,
    nextSequence: Math.max(1, Number(settings.nextSequence) || 1),
  };
  const res = await api.put("/finance/settings", normalized);
  const raw = res.data?.data ?? res.data;
  const saved = raw && typeof raw === "object" ? { ...normalized, ...raw } : normalized;
  cacheFinanceSettings(saved);
  return saved;
}
