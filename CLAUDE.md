# Barta Családfa

Private family tree app. See README.md, docs/DECISIONS.md, docs/DATA.md.

## Layout

`api/` Hono entry · `server/` routes, auth, db, repo · `shared/` Zod schemas · `src/lib/` pure domain logic · `src/features/` UI by feature · `src/content/hu.ts` all Hungarian copy · `drizzle/` migrations · `reference/` read-only prototype · `seed/` git-ignored family data.

## Commands

`pnpm dev` / `pnpm dev:api` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm build` · `pnpm test:e2e` · `pnpm db:generate|migrate|seed`

## Rules

- Domain logic lives in `src/lib/` or `server/` as tested functions, not in components.
- Every API input validated with Zod; every route authenticated except login.
- No secrets or real family data in git, tests, fixtures, logs or screenshots. Tests use an invented family.
- Never edit `reference/`. No user text rendered as HTML.
- Schema changes only through migrations. Keep dependencies lean. No `any` without a justified comment.
- UI copy Hungarian; code, comments, commits, docs English.
