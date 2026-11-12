# Revere QA / UAT Checklist

## Automated checks included
- `npm run typecheck`: TypeScript compile checks for API and web workspaces.
- `npm run test`: service-level CRUD, module validation, search, status filter and pagination tests.
- Test adapter allows tests to run without a live MySQL instance.

## Manual QA (run after MySQL setup)
### Authentication
- [ ] Valid login succeeds; invalid password returns 401.
- [ ] Missing/expired token returns 401.
- [ ] Logout clears browser token.
- [ ] Super admin can access authorized modules.
- [ ] Non-admin cannot delete records.
### Shared resource pages
- [ ] List loads, empty state displays, refresh reloads.
- [ ] Search filters records by text.
- [ ] Status filter filters records.
- [ ] Pagination changes page and total count.
- [ ] Create persists a record after refresh.
- [ ] View shows saved values.
- [ ] Edit persists changes.
- [ ] Delete requires confirmation and removes the record.
- [ ] CSV export downloads current page.
- [ ] Validation prevents required fields from being empty.
### Clinic workflows requiring domain UAT
- [ ] Appointment conflict prevention and doctor schedule validation.
- [ ] Patient/Customer identity linking and duplicate merge.
- [ ] Clinical record finalization and immutable amendment history.
- [ ] Consent gating for before/after photos and marketing communication.
- [ ] Package session redemption and expiry.
- [ ] Inventory receiving, stock movement and expiry alerts.
- [ ] Invoice balance, payment allocation, refund approval and cash close.
### Integrations
- [ ] Verify WhatsApp Business provider account, templates and webhook signatures.
- [ ] Verify email domain and SMS gateway sender ID.
- [ ] Verify Meta/Google permissions and attribution.
- [ ] Verify bKash/Nagad/card merchant credentials, webhook signatures and idempotency.
### Security / production
- [ ] Validate branch isolation with at least two branches.
- [ ] Validate clinical data is not accessible to marketing role.
- [ ] Review exports, audit log, retention and backups.
- [ ] Run dependency audit, DAST, penetration test and restore drill.
