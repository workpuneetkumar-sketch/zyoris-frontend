"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { FormDialog, type DialogSpec } from "@/components/common/FormDialog";
import { useGstOptions } from "@/components/finance/GstFields";
import { ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { Modal } from "@/components/ui/Modal";
import { useRBAC } from "@/hooks/useRBAC";
import { payrollRequest } from "@/lib/api/payrollApi";
import { PERMISSIONS } from "@/lib/constants/permissions";
import { formatCurrencyAmount, formatShortDate } from "@/lib/utils/erpHelpers";
import {
  ADJUSTMENT_TYPES,
  SETTLEMENT_LINES,
  buildProfile,
  explainPayIssue,
  parseComponents,
  payLines,
  profileFields,
  type PayBreakdown,
} from "@/lib/utils/taxHelpers";

type Row = Record<string, any>;
type Section = "runs" | "employees" | "adjustments" | "settlements";
const SECTIONS: Array<[Section, string]> = [
  ["runs", "Payroll Runs"],
  ["employees", "Employee Setup"],
  ["adjustments", "Adjustments"],
  ["settlements", "Final Settlements"],
];
const PRIMARY = "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-50";
const SECONDARY = "px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";
const period = (month: number, year: number) => `${String(month).padStart(2, "0")}/${year}`;
// The API sends decimals as text
const money = (value: unknown) => formatCurrencyAmount(Number(value ?? 0));
const nameOf = (e?: Row) => e?.user?.name || e?.user?.email || "—";
const done = (action: string) => `${action.charAt(0)}${action.slice(1).toLowerCase()} completed.`;

/** Days, earnings and deductions with the reason for each statutory line. */
export function PayDetails({ breakdown }: { breakdown: PayBreakdown }) {
  const { days } = breakdown;
  const lines = payLines(breakdown);
  return (
    <div className="space-y-3 text-xs">
      {days && (
        <p className="text-gray-600">
          Payable days <strong>{days.payableDays}</strong> of {days.periodDays} · employed {days.employedDays} · approved paid leave{" "}
          {days.paidLeaveDays} · unpaid leave {days.unpaidLeaveDays} · absent {days.absentDays}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {([["Earnings", lines.earnings], ["Deductions", lines.deductions]] as const).map(([title, rows]) => (
          <div key={title} className="border border-gray-200 rounded-xl divide-y divide-gray-100">
            <p className="px-3 py-2 font-semibold text-gray-500 uppercase">{title}</p>
            {rows.length === 0 && <p className="px-3 py-2 text-gray-400">None</p>}
            {rows.map((l, i) => (
              <div key={i} className="px-3 py-2 flex justify-between gap-3">
                <div>
                  <p className="text-gray-800">{l.label}</p>
                  {l.note && <p className="text-[11px] text-gray-500">{l.note}</p>}
                </div>
                <p className="font-medium text-gray-900 tabular-nums">{money(l.amount)}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
      {[...(breakdown.issues ?? []), ...(breakdown.warnings ?? [])].map((code) => (
        <p key={code} className={breakdown.issues?.includes(code) ? "text-red-700" : "text-amber-700"}>
          {breakdown.issues?.includes(code) ? "Must fix: " : "Check: "}
          {explainPayIssue(code)}
        </p>
      ))}
    </div>
  );
}

export default function PayrollRunsPanel({ onChanged }: { onChanged: () => void }) {
  const { hasPermission, isAdmin } = useRBAC();
  const canManage = isAdmin || hasPermission(PERMISSIONS.PAYROLL_MANAGE);
  const canApprove = isAdmin || hasPermission(PERMISSIONS.PAYROLL_APPROVE);
  const { states } = useGstOptions();

  const [section, setSection] = useState<Section>("runs");
  const [rows, setRows] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Row[]>([]);
  const [structures, setStructures] = useState<Row[]>([]);
  const [run, setRun] = useState<Row | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [history, setHistory] = useState<Row[] | null>(null);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, people, salary] = await Promise.all([
        section === "employees" ? [] : payrollRequest<Row[]>("get", section),
        payrollRequest<Row[]>("get", "employees"),
        payrollRequest<Row[]>("get", "structures"),
      ]);
      setRows(list);
      setEmployees(people);
      setStructures(salary);
    } catch (err: any) {
      setRows([]);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    await load();
    onChanged();
  };
  const openRun = async (id: string) => setRun(await payrollRequest<Row>("get", `runs/${id}`));
  const attempt = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (err: any) {
      toast.error(err?.message);
    }
  };

  const now = new Date();
  const employeeOptions = employees.map((e) => ({ value: e.id, label: nameOf(e) }));
  const monthField = { name: "period", label: "Month", type: "month" as const, required: true, value: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}` };
  const readMonth = (value: string) => {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) throw new Error("Choose a month.");
    return { month, year };
  };

  const newRun = () =>
    setDialog({
      title: "Prepare a payroll run",
      description: "Uses approved attendance, leave, adjustments and rules. Nothing is paid until the run is approved.",
      submitLabel: "Prepare",
      fields: [monthField],
      submit: async (v) => {
        const created = await payrollRequest<Row>("post", "runs", readMonth(v.period));
        await openRun(created.id);
        await refresh();
      },
    });

  const RUN_TEXT: Record<string, string> = {
    APPROVE: "Issues the payslips of this month. The figures cannot change afterwards unless the run is reversed.",
    LOCK: "Closes the run before payment.",
    PAY: "Records that the salaries were paid at the bank. No money is moved here.",
    REVERSE: "Withdraws the payslips so the run can be corrected and approved again. The earlier figures stay in the history.",
  };
  const runAction = (action: string) => {
    const apply = async (extra: Row = {}) => {
      await payrollRequest("post", `runs/${run!.id}/action`, { action, ...extra });
      toast.success(done(action));
      await openRun(run!.id);
      await refresh();
    };
    if (action === "RECALCULATE") return attempt(apply);
    setDialog({
      title: `${action.charAt(0)}${action.slice(1).toLowerCase()} payroll ${period(run!.month, run!.year)}`,
      description: RUN_TEXT[action],
      submitLabel: done(action).replace(" completed.", ""),
      fields:
        action === "PAY"
          ? [{ name: "paymentBatchRef", label: "Bank or batch reference", required: true }]
          : action === "REVERSE"
          ? [{ name: "reason", label: "Reason", type: "textarea", required: true }]
          : [],
      submit: (v) => apply(v),
    });
  };

  const editProfile = (e: Row) =>
    setDialog({
      title: `Statutory setup of ${nameOf(e)}`,
      description: "Nothing is deducted until you record that a deduction applies.",
      submitLabel: "Save",
      fields: profileFields(e, states),
      submit: async (v) => {
        await payrollRequest("put", `employees/${e.id}/profile`, buildProfile(v));
        toast.success("Employee setup saved.");
        await load();
      },
    });

  const assignSalary = (e: Row) =>
    setDialog({
      title: `Salary of ${nameOf(e)}`,
      description: "A new salary keeps the old one. A change inside a month is split at its start date.",
      submitLabel: "Assign",
      fields: [
        { name: "salaryStructureId", label: "Salary structure", type: "select", required: true, value: e.salaryAssignments?.[0]?.salaryStructure?.id ?? "", options: structures.map((s) => ({ value: s.id, label: s.name })) },
        { name: "monthlyGross", label: "Monthly gross", type: "number", required: true, value: String(e.salaryAssignments?.[0]?.monthlyGross ?? "") },
        { name: "effectiveFrom", label: "Effective from", type: "date", required: true },
      ],
      submit: async (v) => {
        await payrollRequest("post", "assignments", { ...v, employeeId: e.id, monthlyGross: Number(v.monthlyGross) });
        toast.success("Salary assigned.");
        await load();
      },
    });

  const addStructure = () =>
    setDialog({
      title: "Add a salary structure",
      submitLabel: "Save",
      fields: [
        { name: "name", label: "Name", required: true },
        {
          name: "components",
          label: "Components, one per line",
          type: "textarea",
          required: true,
          hint: "code, name, EARNING or DEDUCTION, FIXED or PERCENT_OF_BASIC or PERCENT_OF_GROSS, value. One line needs the code BASIC. PF, ESI, professional tax and TDS come from the approved rules, not from here.",
        },
      ],
      submit: async (v) => {
        await payrollRequest("post", "structures", { name: v.name.trim(), components: parseComponents(v.components) });
        toast.success("Salary structure saved.");
        await load();
      },
    });

  const addAdjustment = () =>
    setDialog({
      title: "Add an adjustment",
      description: "It is paid in the run of its month, after someone with approval rights approves it.",
      submitLabel: "Save",
      fields: [
        { name: "employeeId", label: "Employee", type: "select", required: true, options: employeeOptions },
        monthField,
        { name: "type", label: "Type", type: "select", required: true, options: Object.entries(ADJUSTMENT_TYPES).map(([value, label]) => ({ value, label })) },
        { name: "amount", label: "Amount", type: "number", required: true },
        { name: "reason", label: "Reason", type: "textarea", required: true },
      ],
      submit: async (v) => {
        await payrollRequest("post", "adjustments", { employeeId: v.employeeId, type: v.type, reason: v.reason.trim(), amount: Number(v.amount), ...readMonth(v.period) });
        toast.success("Adjustment saved. It is waiting for approval.");
        await load();
      },
    });

  const decideAdjustment = (id: string, decision: string) =>
    attempt(async () => {
      await payrollRequest("post", `adjustments/${id}/decision`, { decision });
      toast.success(`Adjustment ${decision.toLowerCase()}.`);
      await load();
    });

  const editSettlement = (s?: Row) => {
    const saved = (code: string, type: string) => s?.inputs?.find((l: Row) => l.code === code && l.type === type);
    setDialog({
      title: s ? `Final settlement of ${nameOf(s.employee)}` : "Prepare a final settlement",
      description: "Salary to the exit date, open adjustments and statutory deductions are added automatically.",
      submitLabel: "Calculate",
      fields: [
        ...(s ? [] : [{ name: "employeeId", label: "Employee", type: "select" as const, required: true, options: employeeOptions }]),
        { name: "exitDate", label: "Last working day", type: "date", required: true, value: s?.exitDate?.slice(0, 10) ?? "" },
        ...SETTLEMENT_LINES.map((l) => ({ name: l.code, label: l.label, type: "number" as const, value: String(saved(l.code, l.type)?.amount ?? "") })),
        { name: "OTHER_EARNING", label: "Other amount to pay", type: "number", value: String(saved("OTHER", "EARNING")?.amount ?? "") },
        { name: "OTHER_DEDUCTION", label: "Other amount to recover", type: "number", value: String(saved("OTHER", "DEDUCTION")?.amount ?? "") },
        { name: "note", label: "Note for the other amounts", value: (saved("OTHER", "EARNING") ?? saved("OTHER", "DEDUCTION"))?.note ?? "" },
      ],
      submit: async (v) => {
        const other = (["EARNING", "DEDUCTION"] as const).map((type) => ({ code: "OTHER", type, amount: Number(v[`OTHER_${type}`]), note: v.note?.trim() || undefined }));
        const lines = [
          ...SETTLEMENT_LINES.map((l) => ({ code: l.code, type: l.type, amount: Number(v[l.code]), note: l.label })),
          ...other,
        ].filter((l) => l.amount > 0);
        if (other.some((l) => l.amount > 0 && !l.note)) throw new Error("Add a note for the other amounts.");
        const result = await payrollRequest<Row>("post", "settlements", { employeeId: s?.employeeId ?? v.employeeId, exitDate: v.exitDate, lines });
        toast.success("Settlement calculated.");
        setOpenId(result.id);
        await load();
      },
    });
  };

  const settlementAction = (s: Row, action: string) =>
    setDialog({
      title: `${action.charAt(0)}${action.slice(1).toLowerCase()} the settlement of ${nameOf(s.employee)}`,
      description: `Net ${money(s.netPayable)}.${action === "PAY" ? " Records a payment already made. No money is moved here." : ""}`,
      submitLabel: done(action).replace(" completed.", ""),
      fields:
        action === "PAY"
          ? [{ name: "paymentReference", label: "Payment reference", required: true }]
          : action === "REVERSE"
          ? [{ name: "reason", label: "Reason", type: "textarea", required: true }]
          : [],
      submit: async (v) => {
        await payrollRequest("post", `settlements/${s.id}/action`, { action, ...v });
        toast.success(done(action));
        await load();
      },
    });

  if (error) {
    const denied = error.status === 403;
    return (
      <div className={`bg-white rounded-2xl border p-10 text-center ${denied ? "border-amber-200" : "border-red-200"}`}>
        {denied ? <ShieldAlert size={36} className="text-amber-500 mx-auto mb-3" /> : <AlertCircle size={36} className="text-red-500 mx-auto mb-3" />}
        <h2 className="text-lg font-bold text-gray-900">{denied ? "Access Restricted" : "Failed to Load Payroll"}</h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">{error.message}</p>
        {!denied && (
          <button type="button" onClick={load} className={PRIMARY}>
            <RefreshCw size={14} /> Try Again
          </button>
        )}
      </div>
    );
  }

  const head = (labels: string[]) => (
    <thead>
      <tr className="border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase">
        {labels.map((l, i) => (
          <th key={l || i} className="py-3 px-4">{l}</th>
        ))}
      </tr>
    </thead>
  );
  const empty = (columns: number, text: string) => (
    <tr>
      <td colSpan={columns} className="py-10 text-center text-sm text-gray-400">{loading ? "Loading…" : text}</td>
    </tr>
  );
  const toggle = (id: string) => setOpenId(openId === id ? null : id);
  const chevron = (id: string) => (openId === id ? <ChevronDown size={14} /> : <ChevronRight size={14} />);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SECTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSection(id);
                setRows([]);
                setRun(null);
                setOpenId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                section === id ? "border-indigo-200 bg-indigo-50 text-indigo-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {canManage && (
          <button
            type="button"
            onClick={section === "runs" ? newRun : section === "employees" ? addStructure : section === "adjustments" ? addAdjustment : () => editSettlement()}
            className={PRIMARY}
          >
            <Plus size={14} />
            {{ runs: "Prepare Run", employees: "Salary Structure", adjustments: "Add Adjustment", settlements: "New Settlement" }[section]}
          </button>
        )}
      </div>

      {section === "runs" && !run && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            {head(["Month", "Gross", "Deductions", "Net", "Status", "Payment reference", ""])}
            <tbody className="divide-y divide-gray-100">
              {!rows.length
                ? empty(7, "No payroll runs yet.")
                : rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-medium">{period(r.month, r.year)}</td>
                      <td className="py-3 px-4">{money(r.totalGross)}</td>
                      <td className="py-3 px-4">{money(r.totalDeductions)}</td>
                      <td className="py-3 px-4 font-semibold">{money(r.totalNet)}</td>
                      <td className="py-3 px-4"><ErpStatusBadge status={r.status} /></td>
                      <td className="py-3 px-4 text-gray-600">{r.paymentBatchRef || "—"}</td>
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => attempt(() => openRun(r.id))} className={SECONDARY}>Open</button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}

      {section === "runs" && run && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setRun(null)} className={SECONDARY}>All runs</button>
            <h2 className="text-sm font-bold text-gray-900">
              {period(run.month, run.year)} · net {money(run.totalNet)}
            </h2>
            <ErpStatusBadge status={run.status} />
            <div className="ml-auto flex flex-wrap gap-1.5">
              {canManage && ["DRAFT", "PREVIEW", "REVERSED"].includes(run.status) && (
                <button type="button" onClick={() => runAction("RECALCULATE")} className={SECONDARY}>Recalculate</button>
              )}
              {canApprove &&
                ({ DRAFT: ["APPROVE"], PREVIEW: ["APPROVE"], APPROVED: ["LOCK", "PAY", "REVERSE"], LOCKED: ["PAY", "REVERSE"] } as Record<string, string[]>)[run.status]?.map((a) => (
                  <button key={a} type="button" onClick={() => runAction(a)} className={SECONDARY}>
                    {{ APPROVE: "Approve", LOCK: "Lock", PAY: "Mark Paid", REVERSE: "Reverse" }[a]}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => attempt(async () => setHistory(await payrollRequest<Row[]>("get", `runs/${run.id}/history`)))}
                className={SECONDARY}
              >
                History
              </button>
            </div>
          </div>
          <div className="border border-gray-100 rounded-xl divide-y divide-gray-100">
            {!run.items?.length && <p className="p-6 text-center text-sm text-gray-400">No employees in this month.</p>}
            {run.items?.map((i: Row) => (
              <div key={i.id}>
                <button type="button" onClick={() => toggle(i.id)} className="w-full px-4 py-3 flex flex-wrap items-center gap-3 text-sm text-left hover:bg-gray-50">
                  {chevron(i.id)}
                  <span className="font-medium text-gray-900 flex-1">{nameOf(i.employee)}</span>
                  {i.exceptions?.length > 0 && (
                    <span className={`text-xs ${i.breakdown?.issues?.length ? "text-red-700" : "text-amber-700"}`}>{i.exceptions.length} to check</span>
                  )}
                  <span className="text-gray-600">Gross {money(i.grossPay)}</span>
                  <span className="text-gray-600">Deductions {money(i.deductions)}</span>
                  <span className="font-semibold">Net {money(i.netPay)}</span>
                </button>
                {openId === i.id && (
                  <div className="px-4 pb-4 space-y-2">
                    <PayDetails breakdown={i.breakdown ?? {}} />
                    {(i.exceptions ?? [])
                      .filter((c: string) => !i.breakdown?.issues?.includes(c) && !i.breakdown?.warnings?.includes(c))
                      .map((c: string) => (
                        <p key={c} className="text-xs text-amber-700">Check: {explainPayIssue(c)}</p>
                      ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "employees" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            {head(["Employee", "Salary", "Work state", "PF", "ESI", "Prof. Tax", "Salary TDS", "Missing", ""])}
            <tbody className="divide-y divide-gray-100">
              {!employees.length
                ? empty(9, "No employees yet.")
                : employees.map((e) => {
                    const profile = e.statutoryProfile ?? {};
                    const missing = [
                      !e.salaryAssignments?.length && "salary structure",
                      !e.workState && "work state",
                      !e.pan && "PAN",
                      profile.PF?.applicable && !e.uan && "UAN",
                      profile.ESI?.applicable && !e.esicNumber && "ESIC number",
                    ].filter(Boolean);
                    return (
                      <tr key={e.id}>
                        <td className="py-3 px-4">
                          <p className="font-medium text-gray-900">{nameOf(e)}</p>
                          <p className="text-xs text-gray-500">
                            {e.department || "—"} · joined {formatShortDate(e.joinDate)}
                            {e.exitDate && ` · leaves ${formatShortDate(e.exitDate)}`}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          {e.salaryAssignments?.[0] ? (
                            <>
                              {money(e.salaryAssignments[0].monthlyGross)}
                              <p className="text-xs text-gray-500">{e.salaryAssignments[0].salaryStructure?.name}</p>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3 px-4">{states.find((s) => s.code === e.workState)?.name || e.workState || "—"}</td>
                        {["PF", "ESI", "PT", "SALARY_TDS"].map((k) => (
                          <td key={k} className="py-3 px-4" title={profile[k]?.reason}>
                            {profile[k]?.applicable === true ? "Applies" : profile[k]?.applicable === false ? "No" : <span className="text-amber-700">Not recorded</span>}
                          </td>
                        ))}
                        <td className="py-3 px-4 text-xs text-amber-700">{missing.join(", ") || "—"}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          {canManage && (
                            <>
                              <button type="button" onClick={() => editProfile(e)} className={SECONDARY}>Setup</button>
                              <button type="button" onClick={() => assignSalary(e)} className={SECONDARY}>Salary</button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      )}

      {section === "adjustments" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            {head(["Employee", "Month", "Type", "Amount", "Reason", "Status", ""])}
            <tbody className="divide-y divide-gray-100">
              {!rows.length
                ? empty(7, "No adjustments yet.")
                : rows.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 font-medium">{nameOf(a.employee)}</td>
                      <td className="py-3 px-4">{period(a.month, a.year)}</td>
                      <td className="py-3 px-4">{ADJUSTMENT_TYPES[a.type] ?? a.type}</td>
                      <td className="py-3 px-4">{money(a.amount)}</td>
                      <td className="py-3 px-4 text-gray-600">{a.reason}</td>
                      <td className="py-3 px-4"><ErpStatusBadge status={a.appliedTo ? "APPLIED" : a.status} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {canApprove && !a.appliedTo && a.status === "PENDING" && (
                          <button type="button" onClick={() => decideAdjustment(a.id, "APPROVED")} className={SECONDARY}>Approve</button>
                        )}
                        {canApprove && !a.appliedTo && a.status !== "REJECTED" && (
                          <button type="button" onClick={() => decideAdjustment(a.id, "REJECTED")} className={SECONDARY}>Reject</button>
                        )}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}

      {section === "settlements" && (
        <div className="border border-gray-100 rounded-xl divide-y divide-gray-100">
          {!rows.length && <p className="p-8 text-center text-sm text-gray-400">{loading ? "Loading…" : "No final settlements yet."}</p>}
          {rows.map((s) => (
            <div key={s.id}>
              <div className="px-4 py-3 flex flex-wrap items-center gap-3 text-sm">
                <button type="button" onClick={() => toggle(s.id)} className="flex items-center gap-2 flex-1 text-left font-medium text-gray-900">
                  {chevron(s.id)} {nameOf(s.employee)}
                  <span className="text-xs font-normal text-gray-500">last day {formatShortDate(s.exitDate)}</span>
                </button>
                <span className="font-semibold">
                  {Number(s.netPayable) < 0 ? "To recover" : "Net"} {money(Math.abs(Number(s.netPayable)))}
                </span>
                <ErpStatusBadge status={s.status} />
                {canManage && ["DRAFT", "REVERSED"].includes(s.status) && (
                  <button type="button" onClick={() => editSettlement(s)} className={SECONDARY}>Edit</button>
                )}
                {canApprove &&
                  ({ DRAFT: ["APPROVE"], APPROVED: ["PAY", "REVERSE"] } as Record<string, string[]>)[s.status]?.map((a) => (
                    <button key={a} type="button" onClick={() => settlementAction(s, a)} className={SECONDARY}>
                      {{ APPROVE: "Approve", PAY: "Mark Paid", REVERSE: "Reverse" }[a]}
                    </button>
                  ))}
              </div>
              {openId === s.id && (
                <div className="px-4 pb-4 space-y-2">
                  {s.breakdown?.salaryAlreadyPaidInRun && (
                    <p className="text-xs text-gray-600">The salary of the exit month was already paid in its payroll run.</p>
                  )}
                  {s.paymentReference && <p className="text-xs text-gray-600">Paid {formatShortDate(s.paidAt)} · {s.paymentReference}</p>}
                  <PayDetails breakdown={s.breakdown ?? {}} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <FormDialog spec={dialog} onClose={() => setDialog(null)} />
      <Modal isOpen={Boolean(history)} onClose={() => setHistory(null)} title="Run history" className="bg-white max-w-md">
        <div className="space-y-2 text-xs">
          {!history?.length && <p className="text-gray-500">No changes recorded yet.</p>}
          {history?.map((h) => (
            <div key={h.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200">
              <p className="font-semibold text-gray-900">
                {h.action.replace("PAYROLL_RUN_", "").toLowerCase().replace(/_/g, " ").replace(/^./, (c: string) => c.toUpperCase())} · {formatShortDate(h.createdAt)}
              </p>
              {h.metadata?.totalNet !== undefined && <p className="text-gray-700">Net {money(h.metadata.totalNet)}</p>}
              {(h.metadata?.reason || h.metadata?.paymentReference) && <p className="text-gray-600">{h.metadata.reason || h.metadata.paymentReference}</p>}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
