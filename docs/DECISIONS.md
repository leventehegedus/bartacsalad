# Decisions

- **Reference prototype missing.** The prompt says `reference/csaladfa-prototype.html` exists; the repo was empty. Data shape came from the prompt (section 8). Card look, connector drawing and Hungarian copy are pending the file.
- **TypeScript 7 / Vite 8 / zod 4 / hono 5** are what `latest` resolved to; majors pinned via `^`.
- **Domain logic in `src/lib/`**, imported by the server with relative paths (one tested implementation for both sides).
- **IDs are text.** Seeded people keep their prototype ids; new ones are UUIDs.
- **Extra column `photo.thumb_path`.** The 320 px thumbnail needs its own blob; added now so release 3 needs no migration.
- **`login_attempt` table** stores failed logins (5 per 15 min per IP) as required.
- **Tests use PGlite** (in-process Postgres) with the real migrations; no external DB needed in CI.
- **Origin check** rejects a mismatching `Origin` on POST/PUT/PATCH/DELETE; requests without `Origin` pass (non-browser clients; cookie is `SameSite=Lax`).
- **Union with no partners** is deleted automatically (removing the last partner, or deleting that person); its children become unlinked.
- **Link ops are not version-checked**, only person and union data edits are. Races on links are caught by DB constraints (one parent union per child).
- **Import rejects** broken references, a child in two unions, and unions without 1-2 partners. Soft problems (impossible dates, cycles, implausible ages) are reported by `pnpm db:seed`, never changed.
- **API entry** is `api/index.ts` (`export default { fetch }`) with a rewrite `/api/:path*` → `/api/index`.
