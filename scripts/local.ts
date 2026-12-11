// Everything on this machine, no cloud service: Postgres in a folder (PGlite), photos in a folder,
// web on :5180, API on :3001 (other ports than the e2e servers, so tests never reuse this one).
// Data lives in .data/ (git-ignored). Delete that folder to start over.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createServer as createNetServer } from 'node:net'
import { PGlite } from '@electric-sql/pglite'
import { serve } from '@hono/node-server'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { Hono } from 'hono'
import { createServer } from 'vite'
import { inventedFamily } from '../e2e/family.js'
import { createApp } from '../server/app.js'
import { schema, type Db } from '../server/db/client.js'
import { person } from '../server/db/schema.js'
import { fileBlob } from '../server/file-blob.js'
import { importFamily } from '../server/repo.js'
import { acceptInvite, inviteUser, listUsers } from '../server/users.js'
import { parseFamilyFile } from '../src/lib/import.js'

const API_PORT = 3001
const WEB_PORT = 5180

// A second copy must not open the same database folder; stop here with a clear message instead.
const portBusy = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createNetServer()
      .once('error', () => resolve(true))
      .once('listening', () => probe.close(() => resolve(false)))
      .listen(port, 'localhost')
  })
for (const port of [API_PORT, WEB_PORT])
  if (await portBusy(port)) {
    console.error(
      `Port ${port} is in use: \`pnpm local\` is probably already running (http://localhost:${WEB_PORT}).\n` +
        `Stop the other one (Ctrl+C in its terminal, or: lsof -ti tcp:${port} | xargs kill) and try again.`,
    )
    process.exit(1)
  }

mkdirSync('.data', { recursive: true })
const pg = drizzle(new PGlite('.data/db'), { schema })
await migrate(pg, { migrationsFolder: './drizzle' })
const db = pg as unknown as Db // PGlite speaks the same Postgres dialect as node-postgres

const seedFile = 'seed/family.json' // git-ignored; the invented test family when missing
if (!(await db.select({ id: person.id }).from(person).limit(1)).length) {
  const fromSeed = existsSync(seedFile)
  await importFamily(
    db,
    parseFamilyFile(fromSeed ? JSON.parse(readFileSync(seedFile, 'utf8')) : inventedFamily),
  )
  console.log(`seeded from ${fromSeed ? seedFile : 'the invented test family'}`)
}

// A local admin account so editing works out of the box; the shared barta login only reads.
const LOCAL_ADMIN = { email: 'admin@local.test', password: 'local-admin' }
if (!(await listUsers(db)).length)
  await acceptInvite(db, (await inviteUser(db, LOCAL_ADMIN.email, 'admin')).token, LOCAL_ADMIN.password)

const blob = fileBlob('.data/blobs')
const api = new Hono()
// Stand-in for the direct browser-to-Blob upload (the client uses it when VITE_E2E_FAKE_BLOB=1).
api.put('/api/__test/blob', async (c) => {
  const path = c.req.query('path') ?? ''
  await blob.put(path, new Uint8Array(await c.req.arrayBuffer()))
  return c.json({ pathname: path })
})
api.route(
  '/',
  createApp({
    db,
    blob: blob.store,
    config: {
      DATABASE_URL: 'pglite:.data/db',
      AUTH_USER: 'barta',
      AUTH_PASSWORD: 'barta',
      SESSION_SECRET: 'local-only-not-a-secret-local-only-not-a-secret', // never used outside this machine
    },
  }),
)
serve({ fetch: api.fetch, port: API_PORT, hostname: 'localhost' })

process.env.VITE_E2E_FAKE_BLOB = '1'
process.env.API_PORT = String(API_PORT)
const web = await createServer({ server: { port: WEB_PORT, strictPort: true } })
await web.listen()
console.log(
  `\n  Local: http://localhost:${WEB_PORT}` +
    `\n  Login: ${LOCAL_ADMIN.email} / ${LOCAL_ADMIN.password} (admin), barta / barta (view only)` +
    `\n  Data:  .data/  (delete it to start over)\n`,
)
