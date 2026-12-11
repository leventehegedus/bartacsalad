import type { Person } from '../../shared/schemas.js'

export function lifeText(p: Pick<Person, 'birthDate' | 'deathDate'>): string {
  if (p.birthDate && p.deathDate) return `${p.birthDate} – ${p.deathDate}`
  if (p.birthDate) return p.birthDate // living: no star, only the death gets a mark
  if (p.deathDate) return `† ${p.deathDate}`
  return ''
}

export const personLabel = (p: Pick<Person, 'name' | 'birthDate'>) =>
  p.name + (p.birthDate ? ` (${p.birthDate})` : '')

/** Name lookup that never shows an empty name: unnamed people get `untitled` plus their birth date. */
export function nameLookup(people: Pick<Person, 'id' | 'name' | 'birthDate'>[], untitled: string) {
  const byId = new Map(people.map((p) => [p.id, p]))
  return (id: string) => {
    const p = byId.get(id)
    return p ? personLabel({ ...p, name: p.name || untitled }) : untitled
  }
}

/** Lower-case and strip accents so "Hegedus" finds "Hegedüs". */
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

export function searchPeople<T extends Pick<Person, 'name'>>(people: T[], query: string, limit = 8): T[] {
  const q = normalize(query)
  if (!q) return []
  const terms = q.split(/\s+/)
  return people.filter((p) => terms.every((t) => normalize(p.name).includes(t))).slice(0, limit)
}

/** Only absolute https links, for rendering note URLs as anchors. */
export const noteLinks = (note: string): string[] => note.match(/https:\/\/[^\s]+/g) ?? []
