import { dateProblems, parseDate } from './dates.js'
import { ancestorsOf, type UnionLinks } from './graph.js'
import type { FamilyFile } from './import.js'

/** Data-quality report for a family file. Reports only; never changes data. */
export function findDataProblems(f: FamilyFile): string[] {
  const out: string[] = []
  const label = (id: string) => `${f.people[id]?.name || '(no name)'} [${id}]`
  for (const [id, p] of Object.entries(f.people)) {
    for (const [field, v] of [
      ['birth', p.birth],
      ['death', p.death],
    ] as const)
      for (const msg of dateProblems(v)) out.push(`${label(id)}: ${field} "${v}": ${msg}`)
    const b = parseDate(p.birth).sortYear
    const d = parseDate(p.death).sortYear
    if (b !== null && d !== null && d < b) out.push(`${label(id)}: died (${d}) before birth (${b})`)
    if (!p.name.trim()) out.push(`${label(id)}: empty name`)
  }
  const links: UnionLinks[] = Object.entries(f.unions).map(([id, u]) => ({
    id,
    partners: u.partners,
    children: u.children,
  }))
  const inUnion = new Set(links.flatMap((u) => [...u.partners, ...u.children]))
  for (const id of Object.keys(f.people))
    if (!inUnion.has(id)) out.push(`${label(id)}: not connected to anyone`)
  for (const u of links) {
    const parentYears = u.partners
      .map((p) => parseDate(f.people[p]?.birth ?? '').sortYear)
      .filter((y) => y !== null)
    for (const c of u.children) {
      if (ancestorsOf(links, [c]).has(c)) out.push(`${label(c)}: is their own ancestor (cycle)`)
      const cy = parseDate(f.people[c]?.birth ?? '').sortYear
      if (cy !== null && parentYears.some((py) => cy < py + 12))
        out.push(`${label(c)}: born (${cy}) less than 12 years after a parent`)
    }
  }
  return out
}
