# Barta Családfa

Private web app where the family views and edits one family tree. UI is Hungarian; code and docs are English.

Stack: React + Vite + Tailwind v4 + shadcn/ui (Radix), `@xyflow/react`, Hono on Vercel Functions, Neon Postgres + Drizzle, Vercel Blob (private).

## Run locally

```sh
pnpm install
cp .env.example .env.local        # set DATABASE_URL to any local/Neon Postgres, and SESSION_SECRET
pnpm db:migrate
pnpm db:seed                       # optional: reads seed/family.json (git-ignored)
pnpm dev:api                       # API on :3000
pnpm dev                           # web on :5173, proxies /api
```

Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e` (Playwright uses an in-memory database and Blob store; run `pnpm exec playwright install chromium` once). Performance check: `E2E_BIG=1 pnpm test:e2e e2e/perf.spec.ts`.

## Deploy (manual steps, in order)

1. Create a Vercel project from this repo (framework: Vite). Production = `main`, previews = PRs.
2. Add **Neon** from the Vercel Marketplace; choose a European region and the same region for Functions. Give Preview a separate Neon branch.
3. Add two **private Blob stores** in `fra1`: one connected to Production, one to Preview and Development (`vercel blob create-store <name> --access private --region fra1 -e ...`).
4. Set env vars (Production and Preview): `DATABASE_URL`, `AUTH_USER`, `AUTH_PASSWORD`, `SESSION_SECRET` (`openssl rand -base64 48`). `BLOB_READ_WRITE_TOKEN` is added by the store connection.
5. Run migrations against each database: `DATABASE_URL=... pnpm db:migrate`.
6. Seed production once: `DATABASE_URL=... pnpm db:seed` (use `--force` only to overwrite).

## Known risks

- **Weak shared password** (`barta` / `barta`) is an explicit choice for the first version. Change `AUTH_PASSWORD` in Vercel at any time, no code change needed.
- One shared account, no per-user audit trail.
- Preview and Development currently share the Production Neon database; create a Neon branch for Preview before relying on preview deployments.
- Concurrent edits are guarded by per-record versions (409 on stale writes), not merged.
