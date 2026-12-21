# Zyoris Marketing Analytics & CRM Attribution — Handover & Sign-Off Notes (3–6 Dec 2026)

**Owner:** Sakshi (Full Stack Developer)  
**Partners:** Siddhant (Schema, API contracts, permissions), Atul (Grounded AI insights), Nitin (Ad platform metric definitions & mapping), Ayush (Social campaign source identifiers)  
**Scope:** Zyoris Marketing OS — Marketing Analytics, CRM Conversion/Revenue Attribution, Validation, Permissions, Regression & Release Sign-Off

---

## 1. Completed Scope (3–6 Dec 2026)

### Thu 3 Dec — Edge Cases, Permissions, Validation, Responsive States & Tests
- **Attribution Edge Cases (`lib/utils/marketingAttribution.ts`)**:
  - **Missing UTM / Unattributed Leads:** Tracked honestly under `Direct / Unattributed` (`missingUtmCount`) without invented campaign attribution.
  - **Duplicate Leads:** Deduplicated by normalized `email`, `phone` (≥ 6 digits), and `externalId` (`duplicateLeadsRemoved`).
  - **Offline Conversions:** Closed/won leads or direct WON deals from offline channels (`Cold Call`, `Cold Outreach`, `Referral`, `Event`, `Offline`, `Direct`, or missing UTM) tracked in `offlineConversionsCount`.
  - **Delayed Revenue:** Leads created before the active date filter whose linked `WON` deal closed within the active range are included in revenue & conversion totals without inflating in-window lead counts (`delayedRevenueCount`).
  - **Unlinked Campaigns:** UTM campaign strings without a matching Zyoris `Campaign` record are grouped under `Unlinked Campaign` (`isUnlinked: true`, `unlinkedCampaignsCount`).
- **Permissions (`components/marketing/analytics/MarketingAnalyticsTab.tsx`, `lib/api/marketingAnalyticsApi.ts`)**:
  - Enforces RBAC via `useRBAC().hasAnyPermission(["marketing.view", "campaigns.view"])` and renders an explicit Access Restricted notice if denied.
  - Handles HTTP `403` responses gracefully without crashing when optional sources (Finance, Meta Ads, Leads, Deals) are restricted for a user role.
- **Validation (`validateCustomDateRange` in `lib/utils/marketingAttribution.ts`)**:
  - Validates `YYYY-MM-DD` custom date inputs and blocks inverted ranges (`Start date must be on or before end date.`) before making API calls.
  - Math safety via `safeDivide` prevents `NaN` or `Infinity` for `CPL`, `CPA`, and `ROAS` (`null` → `"Unavailable"`).
- **Responsive UI & Reconciliation (`MarketingAnalyticsTab.tsx`)**:
  - Responsive filter bar, KPI grid (`grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5`), scrollable tables, `Invoiced Paid` vs `WON Deal` revenue split subtitle, retry button on errors, and a **Source Reconciliation** totals footer row.
- **Automated Tests (`tests/marketing_analytics_attribution.test.ts`)**:
  - **8/8** unit & integration-contract assertions covering all 10 MVP glossary metrics, nested `Lead.customFields.attribution`, deduplication, delayed revenue, offline conversions, unlinked campaigns, date-range validation, backend payload merging, and 1:1 revenue reconciliation.

### Fri 4 Dec – Sun 6 Dec — Freeze, Regression/UAT & Handover
- **Backend–Frontend Alignment:** Aligned `lib/api/marketingAnalyticsApi.ts` with `Zyoris-Backend` (`GET /marketing/analytics/overview`, `Lead.customFields.attribution`, `dataFreshness`, `availability.metricAvailability`, `invoicedPaidRevenue`, `wonDealRevenue`).
- **Regression Verification:** Full `Zyoris-frontend` suite passed (**1,174 / 1,174** tests across **85 suites**), `npx tsc --noEmit` passed (0 errors), and production build verified.

---

## 2. MVP Metric Glossary

| Metric | Key | Formula / Source | When Unavailable |
|---|---|---|---|
| Spend | `spend` | Meta Ads Insights or `MarketingSpend` / `Campaign.spent` | No spend records or ad platform connected |
| Impressions | `impressions` | Meta Ads Insights (`ads_read`) | No ad platform integration connected (`null`) |
| Clicks | `clicks` | Meta Ads Insights (`ads_read`) | No ad platform integration connected (`null`) |
| Leads | `leads` | Unique deduplicated CRM leads in range | Always available (0 if none) |
| Qualified Leads | `qualifiedLeads` | Attributed leads in `WARM`, `HOT`, `WON`, `QUALIFIED`, `PROPOSAL`, `NEGOTIATION`, `CLOSED` | Always available |
| Conversions | `conversions` | Unique leads with `WON`/`CLOSED` status or linked `WON` CRM Deal | Always available |
| Revenue | `revenue` | Paid Finance Invoices on linked Deals + linked `WON` Deal amounts | Never invented; `$0` if no valid linked records |
| CPL | `cpl` | `Spend ÷ Leads` | `Spend` missing or `Leads === 0` |
| CPA | `cpa` | `Spend ÷ Conversions` | `Spend` missing or `Conversions === 0` |
| ROAS | `roas` | `Revenue ÷ Spend` | `Spend <= 0` or `Revenue` unavailable |

---

## 3. Sample Demo & Reconciliation Test Scenarios

1. **Attributed Lead → Paid Invoice Revenue:**
   - Lead (`utm_source=meta_ads`, `campaignId=camp-1`, `status=WON`) → Deal (`stage=WON`, `amount=15000`) → Paid Invoice (`12000`).
   - Result: `leads +1`, `qualifiedLeads +1`, `conversions +1`, `invoicedPaidRevenue = 12000`, `wonDealRevenue = 0` (avoids double-counting Deal amount on top of Paid Invoice).
2. **Delayed Revenue Across Date Windows:**
   - Lead created 60 days ago (`2026-10-01`), linked Deal won inside the last 30 days (`2026-11-29`, `amount=3000`).
   - Result under `Last 30 Days`: `leads` excludes old lead, `conversions +1`, `revenue +3000`, `delayedRevenueCount = 1`, `Source Reconciliation` tags row `Delayed Rev.`.
3. **Duplicate & Unattributed Leads:**
   - Two leads with matching normalized email + one lead with no UTM (`Cold Call`, `status=CLOSED`).
   - Result: `duplicateLeadsRemoved = 1`, `missingUtmCount = 1`, `offlineConversionsCount = 1`, unlinked lead grouped under `Direct / Unattributed` / `Unlinked Campaign`.
4. **Invalid Custom Date Range:**
   - Setting `start > end` (e.g. `2026-12-05` to `2026-12-01`) displays inline validation error on frontend (`Start date must be on or before end date.`) and returns HTTP `400` on backend.

---

## 4. Known Limitations & Backend Notes (For Release Support)

1. **Ad Platform Impressions & Clicks:** `impressions` and `clicks` show `Unavailable` until a Meta Ads (or future ad platform) integration is connected with `ads_read` permission and an ad account selected.
2. **Backend Delayed-Revenue Date Filter (`Zyoris-Backend`):** In `Zyoris-Backend/src/services/marketing/marketingAnalytics.service.ts` (`getMarketingAnalyticsOverview`), `prisma.lead.findMany` currently filters by `createdAt: dateFilter` when `startDate`/`endDate` are passed, which omits leads created *before* `startDate` whose deals closed *inside* `[startDate, endDate]`. Client-side reconciliation handles this cleanly; backend query can be widened with an `OR` clause on `deals.some.updatedAt` in a follow-up patch.
3. **Backend Lead Deduplication:** `marketingAnalytics.service.ts` counts every `Lead` row returned for the org, whereas the frontend attribution utility (`deduplicateLeads`) deduplicates matching email/phone/`externalId` rows before reconciliation.
4. **Prisma Client Sync on Fresh Backend Pulls:** When pulling Stage 9B General Ledger changes in `Zyoris-Backend`, run `npx prisma generate` (and `npx prisma migrate deploy`) before `npm run dev` so `@prisma/client` enums (`AccountType`, `NormalBalance`) are present.
