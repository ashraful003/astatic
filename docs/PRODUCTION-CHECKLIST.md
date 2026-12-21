# Going live — checklist

## Must do before real patients and real money
1. **JWT_SECRET** — a random value of 32+ characters (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`). In production the API refuses to start with a weak or example value.
2. **NODE_ENV=production** for the API, and build the web app (`npm run build -w apps/web`, then `npm run start -w apps/web`).
3. **Demo passwords are forced out.** In production, any account still using a published demo password must choose its own at first sign-in; invited users and admin-reset users also get a temporary password they must replace. (Still disable the demo logins you do not need.) Old text: **Change every demo password.** `admin@revere.local / Revere@12345` and the demo staff logins are public in this repository. Create real logins under Users, then disable the demo ones.
4. **Hide the demo sign-in cards.** In production builds they are hidden automatically. Do not set `NEXT_PUBLIC_DEMO_LOGINS=on`.
5. **WEB_ORIGIN** — the exact address people open the app on (CORS only allows this origin).
6. **HTTPS** — put the API and web behind a reverse proxy with a certificate. Ready files: `deploy/Caddyfile` (automatic certificate) or `deploy/nginx.conf.sample`. Set `TRUST_PROXY=1`. Use two sub-domains of the same site (crm.… and api.…) so the sign-in cookie works.
7. **CLINIC_TZ** — keep `Asia/Dhaka` unless the clinic is elsewhere.
8. **VAT rate** — Settings → Organization Setup → billing basics. Applies to every new invoice.
9. **Backups** — made by the app every 6 hours, encrypted and checked. Set `BACKUP_DIR` to another disk, write down the recovery key (Setup → Offline & sync → Protection & backups), and test a restore. See `docs/OFFLINE-SYNC.md`.
10. **Database user** — never run as root: `npm run db:app-user -w apps/api` creates a limited `revere_app` user. In production the API refuses to start as root or with an empty DB password.
11. **Two-step sign-in** — set `REQUIRE_MFA_ROLES=super_admin,clinic_admin`. Those people set up an authenticator app at first sign-in. The Owner can clear a lost device with *Reset Two-Step* on the user.
12. **SMTP** — fill `SMTP_*` to send supplier reorder emails. WhatsApp/SMS/email to customers is only *queued* until a provider is connected.
13. **Several computers, or work without internet** — set up a host server and connect each computer: `docs/OFFLINE-SYNC.md`. Before going live run `npm run test:sync -w apps/api`.

## Sign-in security (built in)
- Session is an httpOnly cookie (not readable by scripts), SameSite=Lax, Secure in production; writes also need the `X-Requested-With: revere` header.
- Sign out revokes the session; changing a password signs out all other devices.
- Sign-ins, failures, password and two-step changes are written to the audit log (action LOGIN_OK, LOGIN_FAIL, LOGOUT, PASSWORD_CHANGE, MFA_ENABLED/DISABLED).
- Uploads accept only PDF, JPG, PNG, WebP, GIF, Word, Excel, text/CSV, up to 8 MB, and the file content must match its type.
- Revoked sessions are remembered in memory: a server restart forgets them (they still expire in 8 hours).

## How money is recorded (so the books are trusted)
- Invoice total = items − discount + VAT. Locked once finalized.
- Selling a product on an invoice takes it out of stock when the invoice is finalized.
- Cash and card/bKash/Nagad/bank payments are recorded on the invoice. Non-cash payments need the transaction ID, and the same ID cannot be entered twice.
- A processed refund lowers both *paid* and the invoice *total*, so the customer never shows as owing it. It is also written to the payment ledger as a negative row; Collected and revenue in every report are net of refunds.
- The cash register's expected balance is live: opening float + cash in − cash out + cash sales − cash refunds.
- Every write is processed one at a time, so two people cannot take the same payment, sell the last item or book the same slot together.

## Roles
Reception can create and finalize invoices, give up to 10% discount and take payments. Verifying non-cash payments, refunds, credit notes, expenses and cash closing belong to Accounts (accountant, branch manager, admin).
