// API for Playwright: in-memory Postgres (PGlite) and Blob store, seeded with the invented family.
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { createApp } from '../server/app.js'
import { memoryBlob } from '../server/memory-blob.js'
import { importFamily } from '../server/repo.js'
import { config, E2E_ADMIN, testDb } from '../server/test-utils.js'
import { acceptInvite, inviteUser } from '../server/users.js'
import { parseFamilyFile } from '../src/lib/import.js'
import { bigFamily } from './bigFamily.js'
import { inventedFamily } from './family.js'

const db = await testDb()
await importFamily(db, parseFamilyFile(process.env.E2E_BIG ? bigFamily(500) : inventedFamily))
await acceptInvite(db, (await inviteUser(db, E2E_ADMIN.email, 'admin')).token, E2E_ADMIN.password)
const mem = memoryBlob()
const outer = new Hono()
// Test-only stand-in for the direct browser-to-Blob upload (see src/features/photos/upload.ts).
outer.put('/api/__test/blob', async (c) => {
  const path = c.req.query('path') ?? ''
  mem.put(
    path,
    new Uint8Array(await c.req.arrayBuffer()),
    c.req.header('content-type') ?? 'application/octet-stream',
  )
  return c.json({ pathname: path })
})
outer.route('/', createApp({ db, config, blob: mem.store }))
serve({ fetch: outer.fetch, port: 3099 }) // not 3000, so a running `pnpm dev:api` (real database) is never reused
console.log('e2e API on :3099')
