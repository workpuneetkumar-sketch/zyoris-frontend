# Zyoris Finance UI Audit & Non-Duplication Architecture

**Branch:** `fix/finance-module-audit` (`zyoris-frontend`)  
**Date:** 2026-12-01  

---

## 1. Existing Route & Surface Inventory (No-Duplicate Guarantee)

| Surface | Canonical Route | Purpose |
| --- | --- | --- |
| Finance Overview | `/finance` | Consolidated Receivables, Payables, Cash Flow, Recent Transactions, and Quick Actions |
| Invoices | `/finance/invoices` | Invoice CRUD, Draft editing, GST/Discount calculations, Preview/Print/PDF, `RecordPaymentModal`, Void audit |
| Expenses | `/finance/expenses` | Expense requests, filters, receipt/proof attachment UI, approve/reject/reimburse workflows |
| Payment History & Payables | `/payment/history` | Incoming invoice payments + Outgoing Vendor Payables (`RecordVendorPayoutModal`) |
| Reports & P&L | `/reports` | Unified P&L, Receivable Aging, Cash Flow & Exportable Finance Reports |
| CFO Dashboard | `/cfo` | Executive `INR ₹` KPIs, Expense Breakdown, Marketing ROI, Pending Approvals |
| Finance Organization Settings | `/settings` | Legal Name, GSTIN, Address, Support Email, Currency, Invoice Prefix, Payment Terms (`/finance/settings`) |
| Employee Self-Service Payslips | `/hr/payroll?tab=my-payslips` | Employee/CFO self-service payslip listing & PDF download (`/hr/payslips/my-payslips`) |

### Non-Duplication Verification
- **No `/finance/reports` route** exists in `app/(dashboard)/finance/`.
- **No second standalone Finance dashboard** or **standalone AI chat route** was created (`AskZiiBotButton` delegates to the shared ZiiBot drawer/panel).
- **8 Finance Widgets** are registered in `components/dashboard-builder/WidgetRegistry.tsx` and RBAC-guarded in `components/dashboard-builder/widgetRbac.ts` (`finance-receivables`, `finance-payables`, `finance-overdue`, `finance-income`, `finance-expenses`, `finance-transactions`, `finance-upcoming`, `finance-actions`).

---

## 2. Backend-Wired API Modules (`lib/api/finance/`)
- `invoicesApi.ts` — `/finance/invoices/*` (sequential `INV-YYYY-XXXXX`, GST/discount totals, overdue end-of-day boundary, partial payments, void reason audit).
- `payablesApi.ts` — `/finance/payables` (`GET`, `POST`, `PATCH`, `/aging`) with `localStorage`-only mock fallback removed.
- `financeSettings.ts` — `/finance/settings` (`GET`, `PUT`) with read-through cache for synchronous invoice HTML preview/print.
