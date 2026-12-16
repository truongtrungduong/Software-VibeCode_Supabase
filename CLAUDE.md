# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Customer-management web app (login, user management, customer management, sales opportunities):
`frontend/` (React 19 + Vite + TypeScript + Ant Design 6, deployed on Vercel) → `supabase/functions/api/` (Supabase Edge Function: Deno + Hono) → Supabase PostgreSQL (`supabase/migrations/`). UI text, API error messages and code comments are in Vietnamese; keep new user-facing strings in Vietnamese.

The original ASP.NET Core back-end was removed on 2026-12-15. Do not reintroduce it or add .NET-specific files.

## Commands

```powershell
# Front-end (from frontend/)
npm run dev        # http://localhost:6201 (strictPort); /api is proxied to API_PROXY_TARGET (see vite.config.ts)
npm run build      # tsc -b && vite build  (use as the type check)
npm run lint       # oxlint

# Edge Function (from supabase/functions/api/)
deno check index.ts     # type check
deno task dev           # http://localhost:8000/api, reads supabase/functions/.env (needs DATABASE_URL + JWT_KEY)
# or, with Docker: npx supabase start; npx supabase functions serve api --env-file supabase/functions/.env

# Local PostgreSQL (from database/)
.\setup-db.ps1           # create customer_mgmt if missing, apply supabase/migrations/*.sql, load 02_test_data.sql
.\setup-db.ps1 -Reset    # DROP + recreate customer_mgmt first (00_reset.sql)

# Manual deploy, from the repo root (normally a push to main deploys; see Deployment below and DEPLOY.md)
npx supabase db push                                  # migrations
npx supabase functions deploy api --no-verify-jwt     # API
npx vercel deploy --prod                              # front-end (not from frontend/: Root Directory is already set)
```

Deno is not on PATH on this machine; `npm i deno` in a temp folder gives a usable binary. psql is not on PATH: `C:\Program Files\PostgreSQL\18\bin\psql.exe`. When sending Vietnamese JSON from Git Bash with curl, the body is not UTF-8; use Python (`-X utf8`) or PowerShell for such requests.

There are no automated test projects; verify with HTTP calls against a running API.

## Deployment

One GitHub repo, production branch `main`. A push to `main` goes straight to production, so develop on a branch and merge.
- **Vercel** (project `customer-mgmt`, https://customer-mgmt-beta.vercel.app) builds `frontend/` on every push.
- **Supabase** (project `customer-mgmt`) uses the GitHub integration with working directory `.`: it applies new files in `supabase/migrations/` and deploys the functions declared in `supabase/config.toml`. It does not load test data or set secrets.
- Never edit a migration that has already been applied; add a new one.
- Both sides deploy in parallel with no fixed order, so keep API changes backward compatible with the previous front-end build.

## API (`supabase/functions/api/`)

- `index.ts`: Hono app with `basePath('/api')` (the function name is part of the path), CORS from `CORS_ORIGINS` (comma list, `*` wildcards), and stripping of a `/functions/v1` prefix.
- `routes/auth.ts`, `routes/users.ts`, `routes/customers.ts`, `routes/opportunities.ts`: request handling and business rules. `users` requires Admin; `customers` and `opportunities` allow any authenticated user.
- `lib/db.ts`: `postgres` (postgres.js) client from `DATABASE_URL` or the platform-provided `SUPABASE_DB_URL`. `prepare: false` keeps it usable with the transaction pooler. Compose dynamic WHERE/ORDER BY from `sql` fragments (`where()`, `ORDER` maps); never interpolate strings into SQL.
- `lib/security.ts`: BCrypt and JWT (HS256 with `JWT_KEY`, claims `sub`, `name`, `role`). `requireAuth` reloads the user from the database on every request and rejects the token if the user was deleted, locked or changed role.
- `lib/validation.ts`: the `Fields` reader collects per-field errors from a JSON body or query string. Keys are PascalCase (`FullName`); the front-end's `applyFormErrors` lower-cases the first letter to map them onto form fields. The regexes are duplicated in `frontend/src/constants.ts` (`PATTERNS`/`MESSAGES`); keep both in sync.
- `lib/errors.ts`: throw `notFound`/`conflict`/`unauthorized`/`forbidden`/`validationError`; `toProblem` turns them into ProblemDetails. A Postgres unique violation (23505) becomes 409.

Business rules to preserve:
- **Customers:** soft delete (`is_deleted`; every query filters it). Codes `KH000001` come from sequence `customer_code_seq`. A `Business` customer requires `taxCode`; tax codes are unique among non-deleted customers (filtered unique index). Individual-only fields are blanked for businesses, `contactPerson` for individuals. Addresses are ward + province (34 provinces since 2025); there is deliberately no district.
- **Opportunities:** soft delete; codes `CH000001` come from `opportunity_code_seq`. `Won`/`Lost` force probability to 100/0 and set `closed_at` (cleared when reopened); `Lost` requires `lostReason`. The customer and owner are validated only when they change, so old records stay editable. A customer with open opportunities cannot be deleted (409). `owner_id` becomes NULL when the user is deleted. Staff cannot call `/users`, so the form gets names from `/opportunities/owners`. `STAGE_PROBABILITY` is duplicated in `frontend/src/constants.ts`; keep both in sync.
- **Users:** usernames and emails are stored lower-cased. Users cannot delete, lock or change the role of their own account. The last active Admin cannot be removed (`ensureNotLastAdmin`).

Function secrets: `JWT_KEY` (≥ 32 chars), `CORS_ORIGINS`, optional `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRES_MINUTES`, `DATABASE_URL`. `verify_jwt = false` in `supabase/config.toml` because the API issues its own JWTs.

## Database

- `supabase/migrations/` is the single source of the schema. Write migrations to be re-runnable (`IF NOT EXISTS`, `IF EXISTS`): `setup-db.ps1` re-applies all of them to the local DB. File versions must match the remote migration history (`npx supabase migration list`).
- RLS is enabled with no policies, and `anon`/`authenticated` have no grants: data is reachable only through the Edge Function, which connects as `postgres`. Enable RLS on every new table.
- The initial migration seeds `admin / Admin@123`. `database/02_test_data.sql` (idempotent) adds 5 users, 50 customers and 15 opportunities; all test passwords are `Test@123` except admin's. The cloud database deliberately keeps these default passwords while the app is in testing; change them before any real customer data is entered.
- `setup-db.ps1` is saved as UTF-8 with BOM so that Windows PowerShell 5.1 shows Vietnamese text correctly.

## Front-end architecture

- `src/api/client.ts`: an Axios instance whose base URL is `VITE_API_BASE_URL` (set on Vercel) or `/api` (local Vite proxy). It attaches the JWT from `localStorage` (`cm_token`) and calls a global 401 handler, which `AuthProvider` registers to log the user out. It also provides `getErrorMessage` and `applyFormErrors` for ProblemDetails responses.
- `src/api/services.ts` and `src/api/types.ts`: typed API calls. The types mirror the API's JSON, with enums as string unions.
- `src/auth/AuthContext.tsx` restores the session through `/auth/me`. `RequireAuth` guards routes; with `adminOnly` it also blocks the `/users` route. `MainLayout` hides the Users menu for Staff.
- Pages load data server-side: the `query` state holds page, size, sort and filters, and changing it re-fetches. Table sorter keys must match the `ORDER` keys in the API routes (case-insensitive).
- TypeScript settings: `erasableSyntaxOnly` forbids TS `enum`s, and `verbatimModuleSyntax` requires `import type`. Use Ant Design v6 prop names, for example `destroyOnHidden`, `Alert title`, `Divider titlePlacement`, `Drawer size`.
- `vercel.json` rewrites all paths to `index.html` (SPA). The Vercel Root Directory is `frontend`.
