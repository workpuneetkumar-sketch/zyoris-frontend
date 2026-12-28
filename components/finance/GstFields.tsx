"use client";

import React, { useEffect, useState } from "react";
import { fetchGstOptions } from "@/lib/api/taxApi";
import { SUPPLY_CATEGORIES } from "@/lib/utils/taxHelpers";
import type { GstOptions } from "@/types/tax";

/** GST rules and states for invoice and bill forms. The forms still work with a typed rate if they cannot be loaded. */
export function useGstOptions() {
  const [options, setOptions] = useState<GstOptions>({ rules: [], supplierState: null, states: [] });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchGstOptions().then(setOptions).catch(() => setFailed(true));
  }, []);
  return { ...options, failed };
}

/** Reads the value of LineTaxSelect. No rate means "use the typed rate". */
export function lineTax(tax: string, options: GstOptions): { taxCode?: string; taxCategory?: string; rate?: number } {
  const [kind, value] = tax.split(":");
  if (kind === "rule") return { taxCode: value, rate: Number(options.rules.find((r) => r.code === value)?.rate ?? 0) };
  if (kind === "cat") return { taxCategory: value, rate: 0 };
  return {};
}

interface SelectProps {
  value: string;
  onChange: (v: string) => void;
  options: GstOptions;
  className: string;
  emptyLabel: string;
}

export function LineTaxSelect({ value, onChange, options, className, emptyLabel }: SelectProps) {
  return (
    <select aria-label="GST for this line" value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">{emptyLabel}</option>
      {value.startsWith("rule:") && !options.rules.some((r) => `rule:${r.code}` === value) && <option value={value}>{value.slice(5)}</option>}
      {options.rules.map((r) => (
        <option key={r.id} value={`rule:${r.code}`}>
          {r.code} ({Number(r.rate)}%)
        </option>
      ))}
      {Object.entries(SUPPLY_CATEGORIES)
        .filter(([key]) => key !== "TAXABLE")
        .map(([key, text]) => (
          <option key={key} value={`cat:${key}`}>
            {text} (0%)
          </option>
        ))}
    </select>
  );
}

export function PlaceOfSupplySelect({ value, onChange, options, className, emptyLabel }: SelectProps) {
  return (
    <select aria-label="Place of supply" value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">{emptyLabel}</option>
      {options.states.map((s) => (
        <option key={s.code} value={s.code}>
          {s.code} {s.name}
        </option>
      ))}
    </select>
  );
}
