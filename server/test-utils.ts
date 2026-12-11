import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { createApp } from './app.js'
import { memoryBlob } from './memory-blob.js'
import { schema, type Db } from './db/client.js'
import { appUser } from './db/schema.js'
import type { Config } from './env.js'
import type { Mail } from './mail.js'
import { signSession } from './session.js'

export const config: Config = {
  DATABASE_URL: 'unused',
  AUTH_USER: 'tester',
  AUTH_PASSWORD: 'secret-pw',
  SESSION_SECRET: 'x'.repeat(40),
}

/** The admin account the e2e API starts with (invented, test only). */
export const E2E_ADMIN = { email: 'admin@example.com', password: 'admin-secret-pw' }

export async function testDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: './drizzle' })
  return db as unknown as Db
}

export async function testApp() {
  const db = await testDb()
  const mem = memoryBlob()
  const { deleted } = mem
  const mails: Mail[] = []
  let mailWorks = true
  const app = createApp({
    db,
    config,
    blob: mem.store,
    mail: async (m) => (mailWorks ? (mails.push(m), true) : false),
  })
  // Most tests act as an admin; the shared login is a read-only viewer.
  await db.insert(appUser).values({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })
  const cookie = `session=${signSession(config.SESSION_SECRET, '~admin-1')}`
  const viewerCookie = `session=${signSession(config.SESSION_SECRET, config.AUTH_USER)}`
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(`/api${path}`, {
      method,
      headers: { cookie, 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const setMailWorks = (v: boolean) => (mailWorks = v)
  return { app, db, call, deleted, cookie, viewerCookie, mem, mails, setMailWorks }
}
