import { drizzle } from 'drizzle-orm/node-postgres'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import pg from 'pg'
import * as schema from './schema.js'

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>
export { schema }

export function connect(url: string): Db {
  return drizzle(new pg.Pool({ connectionString: url, max: 5 }), { schema })
}
