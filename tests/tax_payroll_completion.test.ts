import test from "node:test";
import assert from "node:assert/strict";
import { generateInvoiceHTML, invoiceTaxRows, previewInvoice, type Invoice } from "../lib/api/finance/invoiceUtils.ts";
import {
  buildProfile,
  buildRule,
  explainPayIssue,
  parseComponents,
  parseSlabs,
  parseSupplierStatement,
  payLines,
  toCsv,
} from "../lib/utils/taxHelpers.ts";
import { toVendorBillRequest } from "../lib/utils/stockAdapters.ts";

// Rates below are made-up test values, not statutory ones.

test("invoice preview splits GST by place of supply and keeps the odd paisa", () => {
  const lines = [{ quantity: 1, price: 100.1, taxRate: 7 }];
  const intra = previewInvoice(lines, false, false);
  assert.deepEqual([intra.subtotal, intra.tax, intra.cgst, intra.sgst, intra.igst, intra.grandTotal], [100.1, 7.01, 3.51, 3.5, 0, 107.11]);
  const inter = previewInvoice(lines, false, true);
  assert.deepEqual([inter.cgst, inter.sgst, inter.igst], [0, 0, 7.01]);
  const unknown = previewInvoice(lines, false, null);
  assert.deepEqual([unknown.tax, unknown.cgst, unknown.igst], [7.01, 0, 0]);
});

test("inclusive prices take the tax out of the line total", () => {
  const p = previewInvoice([{ quantity: 1, price: 107, taxRate: 7 }], true, true);
  assert.deepEqual([p.subtotal, p.tax, p.grandTotal], [100, 7, 107]);
});

test("a missing rate is reported and never replaced by a default", () => {
  const p = previewInvoice([{ quantity: 1, price: 100, taxRate: null }], false, false);
  assert.equal(p.rateMissing, true);
  assert.equal(p.tax, 0);
});

const invoice = {
  id: "1", invoiceNumber: "INV-1", clientName: "A", items: [{ description: "x", quantity: 1, price: 100 }], subtotal: 100, taxRate: 7,
  taxAmount: 7, totalAmount: 107, status: "SENT", dueDate: "2030-01-01", createdAt: "2030-01-01",
  taxBreakdown: { placeOfSupply: "27", supplyType: "INTRA_STATE", taxable: 100, cgst: 3.5, sgst: 3.5, igst: 0, tax: 7 },
} as unknown as Invoice;

test("saved invoices show the saved split, in the document too", () => {
  assert.deepEqual(invoiceTaxRows(invoice), [{ label: "CGST", amount: 3.5 }, { label: "SGST", amount: 3.5 }]);
  const html = generateInvoiceHTML(invoice);
  assert.match(html, /CGST/);
  assert.match(html, /SGST/);
  assert.doesNotMatch(html, /18%/);
  assert.equal(invoiceTaxRows({ taxAmount: 0, taxRate: null, taxBreakdown: null })[0].label, "GST (rate not recorded)");
});

test("rules need their values typed in", () => {
  assert.throws(() => buildRule("GST", { code: "X", effectiveFrom: "2030-01-01", rate: "" }));
  assert.throws(() => parseSlabs("above : 5\n100 : 3", "rate"));
  assert.deepEqual(parseSlabs("100 : 0\nabove : 5", "rate"), [{ upTo: 100, rate: 0 }, { upTo: null, rate: 5 }]);
});

test("exports cannot carry spreadsheet formulas", () => {
  assert.equal(toCsv([["=1+1", -5, 'a"b']]), `'=1+1,-5,"a""b"`);
});

test("supplier statements need their columns", () => {
  assert.throws(() => parseSupplierStatement("a,b\n1,2"));
});

test("bill lines carry the chosen GST rule", () => {
  const body = toVendorBillRequest({
    billNumber: "B1", poId: "p", vendorId: "v", billDate: "2030-01-01", dueDate: "2030-01-02", placeOfSupply: "27", tdsSection: "T1",
    lines: [{ description: "x", quantity: 1, unitPrice: 10, taxRate: 7, taxCode: "G7" }],
  });
  assert.equal(body.vendorInvoiceNumber, "B1");
  assert.equal(body.placeOfSupply, "27");
  assert.equal(body.tdsSection, "T1");
  assert.equal(body.lines[0].taxCode, "G7");
});

test("pay lines show zero statutory deductions with their reason", () => {
  const lines = payLines({
    earnings: [{ code: "BASIC", name: "Basic", amount: 500 }],
    adjustments: [{ type: "BONUS", reason: "Diwali", amount: 50 }, { type: "OTHER_DEDUCTION", reason: "Laptop", amount: 20 }],
    statutory: [
      { kind: "PF", name: "Provident Fund", status: "APPLIED", reason: "10% of 500", amount: 50, ruleCode: "PF", ruleVersion: 2 },
      { kind: "ESI", name: "ESI", status: "NOT_APPLICABLE", reason: "Above the limit", amount: 0 },
    ],
  });
  assert.deepEqual(lines.earnings.map((l) => [l.label, l.amount]), [["Basic", 500], ["Bonus", 50]]);
  assert.deepEqual(lines.deductions.map((l) => [l.label, l.amount]), [["Provident Fund", 50], ["ESI", 0], ["Other deduction", 20]]);
  assert.equal(lines.deductions[0].note, "10% of 500 (rule PF v2)");
  assert.equal(lines.deductions[1].note, "Above the limit");
});

test("a settlement does not list a statutory deduction twice", () => {
  const lines = payLines({
    deductions: [{ code: "PF", name: "Provident Fund", amount: 50 }, { code: "LOAN_RECOVERY", name: "Loan recovery", amount: 30 }],
    statutory: [{ kind: "PF", name: "Provident Fund", status: "APPLIED", reason: "", amount: 50 }],
  });
  assert.equal(lines.deductions.reduce((s, l) => s + l.amount, 0), 80);
});

test("employee setup keeps unanswered deductions as not recorded", () => {
  const p = buildProfile({ PF_applies: "YES", ESI_applies: "NO", ESI_reason: "Above the limit" });
  assert.equal(p.statutoryProfile.PF.applicable, true);
  assert.equal(p.statutoryProfile.ESI.applicable, false);
  assert.equal(p.statutoryProfile.PT.applicable, null);
  assert.throws(() => buildProfile({ PF_applies: "NO" }), /PF does not apply/);
});

test("salary components need basic pay", () => {
  assert.throws(() => parseComponents("HRA, Rent, EARNING, FIXED, 10"), /BASIC/);
  assert.throws(() => parseComponents("BASIC, Basic, EARNING, HALF, 10"), /Line 1/);
  assert.equal(parseComponents("basic, Basic, earning, percent_of_gross, 50")[0].code, "BASIC");
});

test("payroll exceptions are explained in words", () => {
  assert.match(explainPayIssue("SALARY_TDS_NOT_CONFIGURED"), /Salary TDS applies/);
  assert.match(explainPayIssue("PT_APPLICABILITY_NOT_RECORDED"), /Professional Tax/);
});
