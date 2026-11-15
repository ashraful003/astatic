# Going live — checklist

## Must do before real patients and real money
1. **JWT_SECRET** — a random value of 32+ characters (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`). In production the API refuses to start with a weak or example value.
2. **NODE_ENV=production** for the API, and build the web app (`npm run build -w apps/web`, then `npm run start -w apps/web`).
3. **Change every demo password.** `admin@revere.local / Revere@12345` and the demo staff logins are public in this repository. Create real logins under Users, then disable the demo ones.
4. **Hide the demo sign-in cards.** In production builds they are hidden automatically. Do not set `NEXT_PUBLIC_DEMO_LOGINS=on`.
5. **WEB_ORIGIN** — the exact address people open the app on (CORS only allows this origin).
6. **HTTPS** — put the API and web behind a reverse proxy (Nginx / Caddy) with a certificate. The app itself speaks plain HTTP.
7. **CLINIC_TZ** — keep `Asia/Dhaka` unless the clinic is elsewhere.
8. **VAT rate** — Settings → Organization Setup → billing basics. Applies to every new invoice.
9. **Backups** — back up the MySQL database every night and test a restore. Nothing in the app does this for you.
10. **SMTP** — fill `SMTP_*` to send supplier reorder emails. WhatsApp/SMS/email to customers is only *queued* until a provider is connected.

## How money is recorded (so the books are trusted)
- Invoice total = items − discount + VAT. Locked once finalized.
- Selling a product on an invoice takes it out of stock when the invoice is finalized.
- Cash and card/bKash/Nagad/bank payments are recorded on the invoice. Non-cash payments need the transaction ID, and the same ID cannot be entered twice.
- A processed refund lowers both *paid* and the invoice *total*, so the customer never shows as owing it. It is also written to the payment ledger as a negative row; Collected and revenue in every report are net of refunds.
- The cash register's expected balance is live: opening float + cash in − cash out + cash sales − cash refunds.
- Every write is processed one at a time, so two people cannot take the same payment, sell the last item or book the same slot together.

## Roles
Reception can create and finalize invoices, give up to 10% discount and take payments. Verifying non-cash payments, refunds, credit notes, expenses and cash closing belong to Accounts (accountant, branch manager, admin).
