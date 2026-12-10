// API for Playwright: in-memory Postgres (PGlite) seeded with the invented family.
import { serve } from '@hono/node-server'
import { createApp } from '../server/app.js'
import { importFamily } from '../server/repo.js'
import { testDb, config } from '../server/test-utils.js'
import { parseFamilyFile } from '../src/lib/import.js'
import { inventedFamily } from './family.js'

const db = await testDb()
await importFamily(db, parseFamilyFile(inventedFamily))
serve({ fetch: createApp({ db, config, blob: { del: async () => {} } }).fetch, port: 3000 })
console.log('e2e API on :3000')
