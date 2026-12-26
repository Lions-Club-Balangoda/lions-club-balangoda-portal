# Production Database Migration & First Admin Setup (LBW-72)

This guide documents the repeatable procedure to migrate the production database, load club-verified initial data, create the first administrator account, and verify connectivity.

## 1. Prerequisites
- `DATABASE_URL` configured in the production environment (PostgreSQL).
- `NEXTAUTH_SECRET` set to a cryptographically random 32+ character secret.
- No test or fictional seed data in production.

## 2. Run Repeatable Migrations
```bash
npm run db:migrate
```
- Executes all `.sql` files in `database/migrations/` in filename order.
- Tracks applied migrations in `migrations_log` so re-running is safe and idempotent.

## 3. Load Club-Verified Initial Data
- Verify that `database/seeds/001_initial_seed.sql` contains **only** club-approved board terms, officers, and content.
- Run:
```bash
npm run db:seed
```
- Record the load source, date, and operator in the deployment log.

## 4. Create First Administrator Account
```bash
npx tsx scripts/create-first-admin.ts
```
- Generates a 20-character random one-time password (hashed with `bcrypt` cost 12).
- Share the one-time password with the club president/secretary via an encrypted channel.
- Require the administrator to change the password immediately at first login.

## 5. Verify Production Database Connectivity
- Start the production app (`npm run build && npm run start`).
- Confirm `/board`, `/projects`, and `/news` load live records from the database without fallback errors.
- Confirm `/admin/login` authenticates the new `ADMIN` account.
