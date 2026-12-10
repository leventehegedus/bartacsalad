import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { createApp } from './app.js'
import type { BlobStore } from './blob.js'
import { schema, type Db } from './db/client.js'
import type { Config } from './env.js'
import { signSession } from './session.js'

export const config: Config = {
  DATABASE_URL: 'unused',
  AUTH_USER: 'tester',
  AUTH_PASSWORD: 'secret-pw',
  SESSION_SECRET: 'x'.repeat(40),
}

export async function testDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: './drizzle' })
  return db as unknown as Db
}

export async function testApp() {
  const db = await testDb()
  const deleted: string[][] = []
  const blob: BlobStore = { del: async (p) => void deleted.push(p) }
  const app = createApp({ db, config, blob })
  const cookie = `session=${signSession(config.SESSION_SECRET, config.AUTH_USER)}`
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(`/api${path}`, {
      method,
      headers: { cookie, 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  return { app, db, call, deleted, cookie }
}
