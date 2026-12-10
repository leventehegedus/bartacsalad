import { readFileSync } from 'node:fs'
import { connect } from '../server/db/client.js'
import { importFamily } from '../server/repo.js'
import { findDataProblems } from '../src/lib/problems.js'
import { ImportError, parseFamilyFile } from '../src/lib/import.js'

const force = process.argv.includes('--force')
const file = process.argv.find((a) => a.endsWith('.json')) ?? 'seed/family.json'
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

try {
  const data = parseFamilyFile(JSON.parse(readFileSync(file, 'utf8')))
  const problems = findDataProblems(data)
  const counts = await importFamily(connect(url), data, { force })
  console.log('Imported:', counts)
  console.log(`${problems.length} data problem(s) found (reported, not changed):`)
  for (const p of problems) console.log(' -', p)
  process.exit(0)
} catch (e) {
  console.error(e instanceof ImportError ? e.message : e)
  process.exit(1)
}
