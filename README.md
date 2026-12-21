# REVERE Clinic Growth & Management System

Full-stack starter implementation aligned with `REVERE_Full_SRS_v1.0`:
- Frontend: Next.js App Router + TypeScript + Tailwind CSS
- Backend: Node.js + Express + TypeScript
- Database: MySQL 8+
- Authentication: JWT + bcrypt
- Data model: organization/branch-scoped records, role permissions, audit trail
- Seed data: ~920 demo records across 55 data sources (`npm run db:seed -w apps/api -- --reset` rebuilds demo data)
- Modules, sub-modules, page buttons and their behaviour are defined once in `apps/api/src/modules/registry.ts` (from the SRS §6/§7) and
  executed by `apps/api/src/services/action.service.ts`; the web app loads the same definitions from `GET /api/modules`.

## Important scope note
This is a runnable, extensible MVP foundation, not a certified production clinical/financial system.
WhatsApp/Meta/Google/SMS/payment providers require Revere-owned credentials and approved accounts.
Their adapters are represented by integration configuration/status endpoints; no real message or payment is
sent by the demo. Clinical forms, consent wording, tax/VAT rules, refund thresholds and legal retention policy
must be approved by Revere before production use.

## Modules
1. Leads & Calls
2. Customers & CRM
3. Follow-ups & Tasks
4. Appointments
5. Patients
6. EMR & Clinical Records
7. Doctors
8. Services
9. Packages & Memberships
10. Inventory & Pharmacy
11. Suppliers & Purchase Orders
12. Billing (invoices, payments, refunds, Accounts day book)
13. Reports & Analytics
14. Users & Roles
15. Settings (organization setup, social channels, integrations)

Every operational module uses the shared searchable/filterable/sortable/paginated data grid and working
Create, View, Edit, Delete, Export CSV, Refresh and status update actions. The UI renders the submodule
navigation and uses one reusable resource engine to avoid duplicated, inconsistent CRUD code.

## Requirements
- Node.js 20+
- MySQL 8+
- npm

## Setup
### 1. Database
Create a MySQL database (or let the API create it if your DB user has permission):
```sql
CREATE DATABASE revere_clinic CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
Copy `apps/api/.env.example` to `apps/api/.env` and set DB credentials and JWT secret.

### 2. Install
```bash
npm install
```

### 3. Initialize schema and demo data
```bash
npm run db:setup
npm run db:seed
```
Demo login:
- Email: `admin@revere.local`
- Password: `Revere@12345`

### 4. Run
```bash
npm run dev
```
Frontend: http://localhost:3000
API: http://localhost:4000/api
Health: http://localhost:4000/api/system/health

On a clinic computer use **Start REVERE.cmd** (after `npm run build`): it starts MySQL, the API and the web app and keeps them running.

## Working offline and sync
Every computer has its own copy of the data and goes on without internet; changes are exchanged with a host server in the background. Setup, rules, security, backups and tests: `docs/OFFLINE-SYNC.md`.

## Social Media Integration (Meta)
Module **Social Media Integration** + **Communication Center → Unified Inbox** bring Facebook Lead Ads, Messenger, Instagram DM and WhatsApp (Cloud API) into the CRM through one engine.
- Public webhooks: `GET/POST /api/webhooks/{facebook|messenger|instagram|whatsapp}` (Meta verification via `hub.challenge`; every POST must carry a valid `X-Hub-Signature-256`, so `META_APP_SECRET` is required; events are de-duplicated and logged in *Webhook Events*).
- Facebook leads: `leadgen_id` → Graph API → CRM lead (name, phone, email, campaign, ad, form, source). Messages create a lead + Unified Inbox conversation; repeat contacts reuse the existing lead.
- Replies go back through the Meta APIs and follow the 24-hour messaging window (WhatsApp outside it needs an approved template). Messenger/Instagram usually give no phone number: use **Customer Info** in the inbox.
- Aliases for the spec: `/api/inbox/conversations`, `/api/inbox/messages`, `/api/inbox/reply`, `/api/crm/leads`, `/api/integrations/meta/connect`, `/api/integrations/meta/callback`.
- Setup: copy the `META_*` / `PUBLIC_API_URL` variables from `apps/api/.env.example`, expose the API over public HTTPS (e.g. ngrok), paste the callback URL + verify token from *Webhook Status* into the Meta App dashboard, and complete Meta App Review for the permissions.
- **Without Meta credentials** use *Connect Account → demo mode* and *Send Test Event*: it runs the same pipeline with realistic Meta payloads (records are tagged `test`, nothing is sent to Meta).
- Not verified against live Meta here (needs your Meta app, review and accounts). Access tokens are stored in the database and masked in the API; use a secrets manager in production. Voice calls on Messenger/Instagram are not delivered as webhooks: log them as a manual lead / call.

## Selling, printing and accounts
- Sell a service, product or package from an invoice (package sale creates its own invoice). **Print / PDF** gives a proper invoice (items, VAT, payments, balance); **Print Receipt** on Payments; a "Print now?" prompt appears after a sale.
- **Billing → Accounts** is the day book: money in, refunds, expenses, profit, what customers still owe, with filters and CSV.
- **Bulk upload:** Import Excel on Leads, Customers, Patients, Services, Products, Suppliers, Expenses and Campaigns. Each has a downloadable `.xlsx` sample with 5 example rows and a "How to fill" sheet; files are saved in small batches and the same file imported twice does not duplicate people, products, services or suppliers.
- Go-live steps: see `docs/PRODUCTION-CHECKLIST.md`.

## Reports & Analytics
79 reports in 9 groups on one Reports page (Business overview, Leads & calls, Customers, Appointments, Patients & treatments, Doctors, Services & packages, Inventory & purchases, Sales & payments). Each report is computed live from the module data (`apps/api/src/services/reports/*`), has its own chart (bar / line / pie), shows definitions/assumptions, and supports date presets, branch / employee / doctor / service / package / keyword filters, summary cards, sortable tables, PDF (print), Excel (.xls) and CSV export. The dashboard reads the same reports, so the numbers always match. An expense counts once it is approved or paid.
- API: `GET /api/system/reports/catalog`, `/reports/options`, `/reports/run/:key?from&to&branch&employee&doctor&service&package&q&days` (permission-checked per report).
- Commission uses the settings `commission_rate_doctor`; VAT uses `vat_rate`. 

## QA
```bash
npm run typecheck
npm run test
```
The API service test suite uses a test-mode in-memory adapter when `NODE_ENV=test`; it checks CRUD,
module validation, search/filter/pagination, status changes and delete behavior. Full browser-to-MySQL
end-to-end QA is a deployment/UAT step and is not represented as completed here. Run the manual UAT checklist in
`docs/QA-CHECKLIST.md` against a configured MySQL environment before production.

## Security checklist before production
- Change demo admin password and JWT secret.
- Use HTTPS, secure cookies/token strategy and managed secrets.
- Configure backups, restore drills, monitoring and rate limits.
- Complete MFA, password reset/email verification and session revocation.
- Review role permissions and branch scopes with Revere.
- Restrict EMR and patient attachments; implement private object storage and signed URLs.
- Have clinical lead approve EMR, consent, amendments and photo access.
- Configure and verify real providers, webhooks, signatures and idempotency.
- Complete penetration test, privacy/legal review and UAT.
