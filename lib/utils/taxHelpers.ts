// lib/utils/taxHelpers.ts
// Pure helpers for the tax and payroll screens. Rates and limits are always typed in by the user, never suggested.

export interface DialogField {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "month" | "textarea" | "select" | "file";
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  value?: string;
  hint?: string;
}
export type FormValues = Record<string, string>;
export type RuleType = "GST" | "TDS" | "PF" | "ESI" | "PT" | "SALARY_TDS" | "PAYROLL_POLICY";

export const RULE_TYPES: Record<RuleType, string> = {
  GST: "GST",
  TDS: "TDS",
  PF: "Provident Fund",
  ESI: "ESI",
  PT: "Professional Tax",
  SALARY_TDS: "Salary TDS",
  PAYROLL_POLICY: "Payroll policy",
};
export const SUPPLY_CATEGORIES: Record<string, string> = {
  TAXABLE: "Taxable",
  EXEMPT: "Exempt",
  NIL_RATED: "Nil-rated",
  ZERO_RATED: "Zero-rated",
  NON_GST: "Non-GST",
};
const DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const LEAVE_TYPES = ["SICK", "CASUAL", "EARNED"];

const yesNo = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];
const opts = (map: Record<string, string>) => Object.entries(map).map(([value, label]) => ({ value, label }));
const rounding: DialogField = {
  name: "rounding",
  label: "Rounding",
  type: "select",
  options: opts({ NONE: "To the paisa", NEAREST_RUPEE: "Nearest rupee", UP_TO_RUPEE: "Up to the next rupee" }),
  required: true,
};
const contribution: DialogField[] = [
  { name: "rate", label: "Employee rate %", type: "number", required: true },
  { name: "employerRate", label: "Employer rate %", type: "number" },
  { name: "wageBase", label: "Calculated on", type: "select", options: opts({ BASIC: "Basic pay", GROSS: "Gross pay" }), required: true },
  { name: "wageCeiling", label: "Wage ceiling", type: "number", hint: "Empty means no ceiling" },
  { name: "eligibilityMaxGross", label: "Applies up to monthly gross", type: "number", hint: "Empty means no limit" },
  rounding,
];

/** What a reviewer decides for each kind of rule. */
export const RULE_FIELDS: Record<RuleType, DialogField[]> = {
  GST: [
    { name: "category", label: "Tax category", type: "select", options: opts(SUPPLY_CATEGORIES), required: true },
    { name: "rate", label: "GST rate % (CGST + SGST, or IGST)", type: "number", required: true, hint: "Enter 0 for every category except taxable" },
    { name: "hsnSac", label: "HSN / SAC" },
    { name: "itcEligible", label: "Input tax can be claimed", type: "select", options: yesNo, required: true },
  ],
  TDS: [
    { name: "section", label: "Section", required: true },
    { name: "rate", label: "Rate %", type: "number", required: true },
    { name: "singleThreshold", label: "Single bill threshold", type: "number", hint: "Empty means none" },
    { name: "annualThreshold", label: "Yearly threshold", type: "number", hint: "Empty means none" },
    {
      name: "thresholdBasis",
      label: "Once the yearly threshold is passed, deduct on",
      type: "select",
      options: opts({ FULL_AMOUNT: "The full amount of the year", EXCESS_ONLY: "Only the excess" }),
    },
    { name: "amountBasis", label: "Amount used", type: "select", options: opts({ EXCLUDING_GST: "Without GST", INCLUDING_GST: "With GST" }), required: true },
    { name: "deducteeCategories", label: "Deductee categories", hint: "Separate with commas. Empty means all" },
    { name: "noPanRate", label: "Rate % without PAN", type: "number" },
  ],
  PF: contribution,
  ESI: contribution,
  PT: [
    { name: "states", label: "GST state codes", required: true, hint: "Two digits each, separated by commas" },
    { name: "slabs", label: "Monthly slabs", type: "textarea", required: true, hint: "One per line, as limit : amount. Write the last line as above : amount" },
    { name: "monthAmounts", label: "Different amount in some months", type: "textarea", hint: "One per line, as month number : amount" },
  ],
  SALARY_TDS: [
    { name: "slabs", label: "Yearly income slabs", type: "textarea", required: true, hint: "One per line, as limit : rate %. Write the last line as above : rate" },
    { name: "standardDeduction", label: "Standard deduction", type: "number" },
    { name: "cessRate", label: "Cess %", type: "number" },
    { name: "rebateMaxIncome", label: "Rebate up to income", type: "number" },
    { name: "rebateMaxTax", label: "Maximum rebate", type: "number" },
    rounding,
  ],
  PAYROLL_POLICY: [
    { name: "dayBasis", label: "Salary is divided by", type: "select", options: opts({ CALENDAR_DAYS: "Calendar days", WORKING_DAYS: "Working days" }), required: true },
    { name: "weeklyOffDays", label: "Weekly off days", hint: "For example: Saturday, Sunday" },
    { name: "paidLeaveTypes", label: "Paid leave types", hint: `Any of ${LEAVE_TYPES.join(", ")}` },
    { name: "unmarkedDays", label: "Working days without attendance are", type: "select", options: opts({ PAID: "Paid", UNPAID: "Unpaid" }), required: true },
  ],
};

export function ruleDialogFields(type: RuleType): DialogField[] {
  return [
    { name: "code", label: "Code", required: true, hint: "Using an existing code adds a new version of it" },
    { name: "description", label: "Description" },
    ...RULE_FIELDS[type],
    { name: "effectiveFrom", label: "In force from", type: "date", required: true },
    { name: "effectiveTo", label: "In force until", type: "date" },
  ];
}

const list = (text?: string) => (text ?? "").split(",").map((v) => v.trim()).filter(Boolean);
const numberOf = (text: string | undefined, label: string): number | null => {
  if (!text?.trim()) return null;
  const n = Number(text.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be a number of 0 or more.`);
  return n;
};

/** Reads "limit : value" lines; the last line has no limit. */
export function parseSlabs(text: string, key: "amount" | "rate") {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) throw new Error("Enter at least one slab.");
  let previous = 0;
  return lines.map((line, i) => {
    const [limit, value, ...rest] = line.split(":").map((v) => v.trim());
    const last = i === lines.length - 1;
    const open = /^above$/i.test(limit);
    if (value === undefined || value === "" || rest.length || open !== last) {
      throw new Error(`Slab line ${i + 1} is not clear. Write limit : value, and "above" only on the last line.`);
    }
    const upTo = open ? null : numberOf(limit, `Slab line ${i + 1}`);
    if (upTo !== null) {
      if (upTo <= previous) throw new Error(`Slab line ${i + 1} must be higher than the line before it.`);
      previous = upTo;
    }
    return { upTo, [key]: numberOf(value, `Slab line ${i + 1}`) as number };
  });
}

/** Turns the rule form into the request body. */
export function buildRule(type: RuleType, v: FormValues) {
  const num = (name: string) => numberOf(v[name], RULE_FIELDS[type].find((f) => f.name === name)?.label ?? name);
  const missing = RULE_FIELDS[type].find((f) => f.required && !v[f.name]?.trim());
  if (missing) throw new Error(`Enter: ${missing.label}.`);
  const params: Record<string, unknown> = {};
  if (type === "GST") {
    params.category = v.category;
    params.itcEligible = v.itcEligible === "yes";
  } else if (type === "TDS") {
    params.singleThreshold = num("singleThreshold");
    params.annualThreshold = num("annualThreshold");
    if (params.annualThreshold !== null && !v.thresholdBasis) {
      throw new Error("Choose what is deducted once the yearly threshold is passed.");
    }
    if (v.thresholdBasis) params.thresholdBasis = v.thresholdBasis;
    params.amountBasis = v.amountBasis;
    params.noPanRate = num("noPanRate");
    if (list(v.deducteeCategories).length) params.deducteeCategories = list(v.deducteeCategories);
  } else if (type === "PF" || type === "ESI") {
    for (const key of ["wageCeiling", "eligibilityMaxGross", "employerRate"]) params[key] = num(key);
    params.wageBase = v.wageBase;
    params.rounding = v.rounding;
  } else if (type === "PT") {
    params.states = list(v.states);
    params.slabs = parseSlabs(v.slabs ?? "", "amount");
    if (v.monthAmounts?.trim()) {
      params.monthAmounts = Object.fromEntries(
        v.monthAmounts.split(/\r?\n/).filter((l) => l.trim()).map((line) => {
          const [month, amount] = line.split(":").map((x) => x.trim());
          if (!/^([1-9]|1[0-2])$/.test(month) || !amount) throw new Error("Write other months as month number : amount.");
          return [month, numberOf(amount, `Month ${month}`)];
        })
      );
    }
  } else if (type === "SALARY_TDS") {
    params.slabs = parseSlabs(v.slabs ?? "", "rate");
    params.rounding = v.rounding;
    for (const key of ["standardDeduction", "cessRate"]) if (num(key) !== null) params[key] = num(key);
    const maxIncome = num("rebateMaxIncome");
    const maxTax = num("rebateMaxTax");
    if ((maxIncome === null) !== (maxTax === null)) throw new Error("Enter both rebate values, or neither.");
    if (maxIncome !== null) params.rebate = { maxIncome, maxTax };
  } else {
    params.dayBasis = v.dayBasis;
    params.unmarkedDays = v.unmarkedDays;
    params.weeklyOffDays = list(v.weeklyOffDays).map((d) => {
      const i = DAYS.indexOf(d.toUpperCase());
      if (i < 0) throw new Error(`"${d}" is not a day of the week.`);
      return i;
    });
    params.paidLeaveTypes = list(v.paidLeaveTypes).map((t) => {
      if (!LEAVE_TYPES.includes(t.toUpperCase())) throw new Error(`"${t}" is not a leave type.`);
      return t.toUpperCase();
    });
  }
  return {
    code: v.code.trim(),
    taxType: type,
    rate: num("rate") ?? 0,
    section: v.section?.trim() || undefined,
    hsnSac: v.hsnSac?.trim() || undefined,
    description: v.description?.trim() || undefined,
    effectiveFrom: v.effectiveFrom,
    effectiveTo: v.effectiveTo || undefined,
    params,
  };
}

/** One-line summary of a rule's settings for the rules table. */
export function describeRule(rule: { taxType: string; params?: Record<string, any> | null }): string {
  const p = rule.params ?? {};
  const amount = (n: unknown) => Number(n).toLocaleString("en-IN");
  const parts: string[] = [];
  if (p.category) parts.push(SUPPLY_CATEGORIES[p.category] ?? p.category);
  if (typeof p.itcEligible === "boolean") parts.push(p.itcEligible ? "input tax claimable" : "input tax not claimable");
  if (p.singleThreshold != null) parts.push(`single bill above ${amount(p.singleThreshold)}`);
  if (p.annualThreshold != null) parts.push(`yearly above ${amount(p.annualThreshold)} (${p.thresholdBasis === "EXCESS_ONLY" ? "excess only" : "full amount"})`);
  if (p.amountBasis) parts.push(p.amountBasis === "EXCLUDING_GST" ? "without GST" : "with GST");
  if (p.deducteeCategories?.length) parts.push(`for ${p.deducteeCategories.join(", ")}`);
  if (p.noPanRate != null) parts.push(`${p.noPanRate}% without PAN`);
  if (p.wageBase) parts.push(`on ${p.wageBase === "BASIC" ? "basic" : "gross"} pay`);
  if (p.wageCeiling != null) parts.push(`ceiling ${amount(p.wageCeiling)}`);
  if (p.eligibilityMaxGross != null) parts.push(`up to gross ${amount(p.eligibilityMaxGross)}`);
  if (p.employerRate != null) parts.push(`employer ${p.employerRate}%`);
  if (p.states) parts.push(`states ${p.states.join(", ")}`);
  if (p.slabs) parts.push(p.slabs.map((s: any) => `${s.upTo === null ? "above" : `to ${amount(s.upTo)}`}: ${s.rate ?? s.amount}${s.rate !== undefined ? "%" : ""}`).join("; "));
  if (p.dayBasis) parts.push(p.dayBasis === "CALENDAR_DAYS" ? "calendar days" : "working days");
  if (p.weeklyOffDays?.length) parts.push(`off: ${p.weeklyOffDays.map((d: number) => DAYS[d]?.slice(0, 3)).join(", ")}`);
  if (p.paidLeaveTypes?.length) parts.push(`paid leave: ${p.paidLeaveTypes.join(", ")}`);
  if (p.unmarkedDays) parts.push(`unmarked days ${p.unmarkedDays.toLowerCase()}`);
  return parts.join(" · ");
}

/** CSV text. Text that a spreadsheet would run as a formula is neutralised. */
export function toCsv(rows: Array<Array<string | number | null | undefined>>): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          if (typeof cell === "number") return String(cell);
          const text = String(cell ?? "");
          const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
          return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        })
        .join(",")
    )
    .join("\r\n");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows[rows.length - 1].push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

export const STATEMENT_COLUMNS = ["supplier_gstin", "invoice_number", "taxable_amount", "tax_amount"] as const;

/** Rows of a supplier or portal statement the user saved as CSV. Every row must be readable, or none is used. */
export function parseSupplierStatement(text: string) {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((h) => h.toLowerCase().replace(/[\s-]+/g, "_"));
  const at = Object.fromEntries(STATEMENT_COLUMNS.map((c) => [c, names.indexOf(c)]));
  const missing = STATEMENT_COLUMNS.filter((c) => c !== "taxable_amount" && at[c] < 0);
  if (missing.length) throw new Error(`The file needs the column(s) ${missing.join(", ")}.`);
  if (rows.length === 0) throw new Error("The file has no rows.");
  return rows.map((row, i) => {
    const amount = (column: string) => {
      const raw = at[column] >= 0 ? row[at[column]] : "";
      if (!raw) return undefined;
      const n = Number(raw.replace(/,/g, ""));
      if (!Number.isFinite(n)) throw new Error(`Row ${i + 2}: "${raw}" is not an amount.`);
      return n;
    };
    const supplierGstin = (row[at.supplier_gstin] ?? "").toUpperCase();
    const invoiceNumber = row[at.invoice_number] ?? "";
    const taxAmount = amount("tax_amount");
    if (supplierGstin.length !== 15 || !invoiceNumber || taxAmount === undefined) {
      throw new Error(`Row ${i + 2} needs a 15-character GSTIN, an invoice number and a tax amount.`);
    }
    return { supplierGstin, invoiceNumber, taxAmount, taxableAmount: amount("taxable_amount") };
  });
}

// ── Payroll ──────────────────────────────────────────────

export interface PayBreakdown {
  days?: { daysInMonth: number; periodDays: number; employedDays: number; payableDays: number; paidLeaveDays: number; unpaidLeaveDays: number; absentDays: number } | null;
  monthlyGross?: number;
  grossPay?: number;
  earnings?: Array<{ code: string; name: string; amount: number }>;
  adjustments?: Array<{ id?: string; type: string; reason: string; amount: number }>;
  structureDeductions?: Array<{ code: string; name: string; amount: number }>;
  /** A final settlement lists every deduction here instead */
  deductions?: Array<{ code: string; name: string; amount: number }>;
  statutory?: Array<{
    kind: string;
    name: string;
    status: "APPLIED" | "NOT_APPLICABLE" | "NOT_RECORDED" | "NOT_CONFIGURED";
    reason: string;
    amount: number;
    employerAmount?: number;
    ruleCode?: string | null;
    ruleVersion?: number | null;
  }>;
  issues?: string[];
  warnings?: string[];
}

export const ADJUSTMENT_TYPES: Record<string, string> = {
  ARREARS: "Arrears",
  BONUS: "Bonus",
  INCENTIVE: "Incentive",
  REIMBURSEMENT: "Reimbursement",
  OTHER_EARNING: "Other earning",
  OTHER_DEDUCTION: "Other deduction",
};

export const SETTLEMENT_LINES: Array<{ code: string; type: "EARNING" | "DEDUCTION"; label: string }> = [
  { code: "LEAVE_ENCASHMENT", type: "EARNING", label: "Leave encashment" },
  { code: "GRATUITY", type: "EARNING", label: "Gratuity" },
  { code: "NOTICE_PAY", type: "EARNING", label: "Notice pay" },
  { code: "NOTICE_RECOVERY", type: "DEDUCTION", label: "Notice period recovery" },
  { code: "ASSET_RECOVERY", type: "DEDUCTION", label: "Asset recovery" },
  { code: "LOAN_RECOVERY", type: "DEDUCTION", label: "Loan recovery" },
];

const KIND_NAMES: Record<string, string> = { PF: "PF", ESI: "ESI", PT: "Professional Tax", SALARY_TDS: "Salary TDS" };
const PAY_ISSUES: Record<string, string> = {
  PAYROLL_POLICY_NOT_APPROVED: "Approve a payroll policy rule. Payable days cannot be counted without it.",
  BASIC_NOT_DEFINED: "The salary structure has no basic pay (component code BASIC).",
  COMPONENTS_EXCEED_GROSS: "The salary components add up to more than the monthly gross.",
  DEDUCTIONS_EXCEED_EARNINGS: "Deductions are higher than earnings.",
  ZERO_OR_NEGATIVE_SALARY: "No salary is recorded.",
  NO_SALARY_STRUCTURE_ASSIGNED: "No salary structure is assigned.",
  LEAVER_WITHOUT_FINAL_SETTLEMENT: "Leaves this month without a final settlement.",
  UAN_MISSING: "UAN is missing.",
  ESIC_NUMBER_MISSING: "ESIC number is missing.",
  PAN_MISSING: "PAN is missing.",
};

/** Plain words for a payroll exception code. */
export function explainPayIssue(code: string): string {
  if (PAY_ISSUES[code]) return PAY_ISSUES[code];
  const kind = Object.keys(KIND_NAMES).find((k) => code.startsWith(`${k}_`));
  if (kind && code.endsWith("_NOT_CONFIGURED")) return `${KIND_NAMES[kind]} applies, but no approved rule is in force.`;
  if (kind && code.endsWith("_APPLICABILITY_NOT_RECORDED")) return `Record whether ${KIND_NAMES[kind]} applies. Nothing is deducted until then.`;
  return code.replace(/_/g, " ").toLowerCase();
}

export interface PayLine {
  label: string;
  amount: number;
  note?: string;
}

/** Earning and deduction lines of a payslip, run item or settlement. Statutory lines stay visible at zero, with the reason. */
export function payLines(b: PayBreakdown): { earnings: PayLine[]; deductions: PayLine[] } {
  const adjustment = (a: { type: string; reason: string; amount: number }): PayLine => ({
    label: ADJUSTMENT_TYPES[a.type] ?? a.type,
    amount: a.amount,
    note: a.reason,
  });
  const plain = (l: { name: string; amount: number }): PayLine => ({ label: l.name, amount: l.amount });
  const statutory = (b.statutory ?? []).map((s) => ({
    label: s.name,
    amount: s.amount,
    note: s.reason + (s.ruleCode ? ` (rule ${s.ruleCode} v${s.ruleVersion})` : ""),
  }));
  const adjustments = b.adjustments ?? [];
  const statutoryKinds = new Set((b.statutory ?? []).map((s) => s.kind));
  return {
    earnings: [...(b.earnings ?? []).map(plain), ...adjustments.filter((a) => a.type !== "OTHER_DEDUCTION").map(adjustment)],
    deductions: [
      ...statutory,
      ...(b.structureDeductions ?? []).map(plain),
      ...(b.deductions ?? []).filter((d) => !statutoryKinds.has(d.code)).map(plain),
      ...adjustments.filter((a) => a.type === "OTHER_DEDUCTION").map(adjustment),
    ],
  };
}

/** Salary components, one per line: CODE, name, EARNING or DEDUCTION, FIXED or % of BASIC or GROSS, value. */
export function parseComponents(text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Enter at least one component.");
  const components = lines.map((line, i) => {
    const [code, name, type, calcType, value, ...rest] = line.split(",").map((v) => v.trim());
    const amount = Number(value);
    const kind = type?.toUpperCase();
    const calc = calcType?.toUpperCase();
    if (
      !code || !name || rest.length || !value || !Number.isFinite(amount) || amount < 0 ||
      !["EARNING", "DEDUCTION"].includes(kind) || !["FIXED", "PERCENT_OF_BASIC", "PERCENT_OF_GROSS"].includes(calc)
    ) {
      throw new Error(`Line ${i + 1} is not clear. Write: code, name, EARNING or DEDUCTION, FIXED or PERCENT_OF_BASIC or PERCENT_OF_GROSS, value.`);
    }
    return { code: code.toUpperCase(), name, type: kind, calcType: calc, value: amount };
  });
  if (!components.some((c) => c.code === "BASIC")) throw new Error("One component must have the code BASIC.");
  return components;
}

export const STATUTORY_KINDS = ["PF", "ESI", "PT", "SALARY_TDS"] as const;

/** Fields of the employee statutory setup dialog, filled from the saved profile. */
export function profileFields(e: { workState?: string | null; pan?: string | null; uan?: string | null; esicNumber?: string | null; statutoryProfile?: any }, states: Array<{ code: string; name: string }>): DialogField[] {
  return [
    { name: "workState", label: "Work state", type: "select", value: e.workState ?? "", options: states.map((s) => ({ value: s.code, label: s.name })) },
    { name: "pan", label: "PAN", value: e.pan ?? "" },
    { name: "uan", label: "UAN", value: e.uan ?? "" },
    { name: "esicNumber", label: "ESIC number", value: e.esicNumber ?? "" },
    ...STATUTORY_KINDS.flatMap((kind): DialogField[] => {
      const p = e.statutoryProfile?.[kind];
      return [
        {
          name: `${kind}_applies`,
          label: `${KIND_NAMES[kind]} applies`,
          type: "select",
          value: p?.applicable === true ? "YES" : p?.applicable === false ? "NO" : "",
          options: [{ value: "YES", label: "Yes" }, { value: "NO", label: "No" }],
        },
        { name: `${kind}_reason`, label: `${KIND_NAMES[kind]} reason`, value: p?.reason ?? "", hint: "Required when it does not apply" },
      ];
    }),
    { name: "annualExemptions", label: "Approved yearly exemptions for salary TDS", type: "number", value: String(e.statutoryProfile?.SALARY_TDS?.annualExemptions ?? "") },
  ];
}

export function buildProfile(v: FormValues) {
  const statutoryProfile = Object.fromEntries(
    STATUTORY_KINDS.map((kind) => {
      const applies = v[`${kind}_applies`];
      const reason = v[`${kind}_reason`]?.trim();
      if (applies === "NO" && !reason) throw new Error(`Give the reason why ${KIND_NAMES[kind]} does not apply.`);
      return [
        kind,
        {
          applicable: applies === "YES" ? true : applies === "NO" ? false : null,
          ...(reason ? { reason } : {}),
          ...(kind === "SALARY_TDS" && v.annualExemptions ? { annualExemptions: Number(v.annualExemptions) } : {}),
        },
      ];
    })
  );
  return {
    workState: v.workState || null,
    pan: v.pan?.trim().toUpperCase() || null,
    uan: v.uan?.trim() || null,
    esicNumber: v.esicNumber?.trim() || null,
    statutoryProfile,
  };
}
