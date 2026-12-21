# Working offline, and sync with a host server

Every computer runs the whole software: its own web app, API and MySQL. People always work on their own computer's data,
so nothing waits for the internet or the host. In the background each computer exchanges its changes with one **host server**.

```
 Reception PC (own MySQL) ──┐
 Doctor's PC  (own MySQL) ──┼── https ──► Host server (MySQL): the shared copy
 Branch 2 PC  (own MySQL) ──┘
```

| Role | How it is set | What it does |
|---|---|---|
| on its own | nothing set | as before, one computer, no sync |
| host | `SYNC_ROLE=host` in `apps/api/.env` | keeps the shared copy, takes in and hands out changes, runs the shared daily jobs |
| device | by connecting it (Setup → Offline & sync, or the sign-in page of a new computer) | works on its own copy, online and offline |

## Setting it up

### 1. The host server
1. Install Node.js 20+ and MySQL 8 or MariaDB 10.6+, copy the project, run `npm install` and `npm run build`.
2. Fill `apps/api/.env` as in `docs/PRODUCTION-CHECKLIST.md`, and add:
   ```
   SYNC_ROLE=host
   SYNC_HOST_NAME=REVERE host
   BACKUP_DIR=/another/disk/revere-backups
   ```
3. Use a fresh, **empty** database. The clinic's data comes from the first computer.
4. Put it behind HTTPS (`deploy/Caddyfile`). Over the internet a device refuses an address that is not `https://`; inside the clinic's own network `http://192.168.x.x:4000` is allowed.
5. `npm run host:init -w apps/api` makes the tables and prints the first connection code.
6. Start the API.

### 2. The computer that has the clinic's data now
Setup → **Offline & sync** → enter the address (`https://api.example.com`) and the code. It makes a backup, then sends everything to the host. People can go on working meanwhile.

### 3. Every other computer
1. Install the software with an empty database.
2. On the host: Setup → Offline & sync → Devices → **Add a computer** gives a code (works once, for 30 minutes).
3. On the new computer's sign-in page: **New computer? Connect it to the host server**. It receives the data and then works offline too.

### 4. On each computer
- Start with **Start REVERE.cmd**. It starts MySQL, the API and the web app, and starts them again if they stop.
- Setup → Offline & sync → Protection & backups: show the **recovery key** once, write it down, keep it away from the computer.

## What happens when

| Situation | What people see | What the software does |
|---|---|---|
| No internet | amber “Offline”, with the number of changes waiting | everything goes on: sales, purchases, stock, clients, payments, invoices, printing, search, reports |
| Host down or slow | the same | work never waits for the host; it is tried again every 15 seconds, later at longer intervals |
| Back online | “Syncing”, then “Online” | sends the waiting changes in order, then takes in the others' changes |
| Answer lost on the way | nothing | the same change is sent again with the same UUID; the host sees it already has it |
| Computer or MySQL switched off in the middle of a save | nothing half done | one request is one database transaction, together with its line for the host |
| One change cannot be taken in | red “1 not sent” | after 8 tries it is put aside so the others go on; Error log → Try again |
| Longer offline than allowed | a warning days before, then a lock | unlocks as soon as the host is reached once; nothing is lost |

## How two computers' work is put together
- **Every change has a UUID**, and so has every request of the browser. Nothing is counted twice.
- **Stock, money and other counts are added up**, never overwritten: two sales of 4 out of 5 leave −3 and a line under Conflicts, not 1.
- **Numbers cannot clash**: each computer has a letter, `INV-B-00012`.
- **Things that may happen only once** (finalize, refund, use a package session) count once, even when done on two computers.
- **Different fields of one record** are both kept. The **same field** with two values keeps the later one; the other value is listed under Conflicts and can be chosen with one click where that is safe.
- Conflicts that a person must look at (oversold stock, an overpaid invoice, a double booking) are listed there too.

## What needs the host
Making sign-ins, changing roles, permissions and the offline rules. Sending email, SMS and WhatsApp needs the internet as before.

## Security
- Client records, history and photos of a connected computer are encrypted in MySQL and on disk (AES-256-GCM). The key is kept in `apps/api/storage/keys`, tied to the Windows account.
- Sign-in, roles and permissions work offline exactly as online. A sign-in lasts 8 hours offline, a computer 30 days without the host (both can be changed under Offline rules).
- A lost computer: host → Devices → **Remove**.
- Every sync, conflict decision, backup, key view and device change is in the audit log.

## Backups
Made every 6 hours into `BACKUP_DIR` (default `apps/api/storage/backups`), encrypted, and read back to check them. Put them on another disk or a synced folder.

```bash
npm run db:backup  -w apps/api                 # one now
npm run db:backup  -w apps/api -- --list
npm run db:restore -w apps/api -- <file name>  # stop the software first (MySQL stays on; node scripts/clinic.mjs --db starts it); the present data is saved first
npm run db:restore -w apps/api -- <file> --recovery   # on another computer: asks for the recovery key
```
After a restore on the **host**, the computers send again what the backup does not have. After a restore on a **computer**, it takes what is newer from the host.

## Settings in `apps/api/.env`

| Key | Default | |
|---|---|---|
| `SYNC_ROLE` | (empty) | `host` on the host server |
| `SYNC_HOST_NAME` | | the name the computers show |
| `SYNC_EVERY_MS` | 15000 | how often a device looks for news |
| `BACKUP_DIR` | `storage/backups` | |
| `BACKUP_EVERY_HOURS` | 6 | |
| `APP_STORAGE_DIR` | `apps/api/storage` | photos, keys, backups |
| `MYSQLD` | XAMPP | for the launcher, when MySQL is somewhere else |

## Testing
`npm run test:sync -w apps/api` starts its own MariaDB, one host and two computers in a temporary folder and cuts the line, stops the host, kills the software and MySQL, sends things twice, makes conflicts and restores backups. It never touches the clinic's database. It needs `mysqld` (XAMPP, or `MARIADB_BIN`).
