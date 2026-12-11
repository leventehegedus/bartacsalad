import type { Person } from '../../shared/schemas.js'
import { parseDate } from './dates.js'
import type { UnionLinks } from './graph.js'

type TimelinePerson = Pick<Person, 'id' | 'name' | 'birthDate' | 'deathDate'>
export type TimelineEntry<T> = { person: T; estimated: boolean; year: number | null }
export type TimelineGroup<T> = { decade: number | null; people: TimelineEntry<T>[] }

// shortcut: fixed rules of thumb, good enough to place someone in a decade; not a genealogical estimate.
const GENERATION = 28
const LIFESPAN = 70

/**
 * Birth years for people without one, guessed from relatives: parent +28, child −28, partner and
 * sibling the same. Guesses spread outwards ring by ring, so the nearest known relatives decide.
 * Someone with no usable relative but a death year gets death −70.
 */
export function estimateBirthYears(people: TimelinePerson[], unions: UnionLinks[]): Map<string, number> {
  const known = new Map<string, number>()
  for (const p of people) {
    const y = parseDate(p.birthDate).sortYear
    if (y !== null) known.set(p.id, y)
  }
  const hints = new Map<string, [string, number][]>() // person -> [relative, offset added to the relative's year]
  const hint = (a: string, b: string, offset: number) => hints.set(a, [...(hints.get(a) ?? []), [b, offset]])
  for (const u of unions) {
    for (const a of u.partners) {
      for (const b of u.partners) if (a !== b) hint(a, b, 0)
      for (const c of u.children) {
        hint(c, a, GENERATION)
        hint(a, c, -GENERATION)
      }
    }
    for (const a of u.children) for (const b of u.children) if (a !== b) hint(a, b, 0)
  }
  const estimated = new Map<string, number>()
  const year = (id: string) => known.get(id) ?? estimated.get(id)
  for (;;) {
    const ring = new Map<string, number>()
    for (const p of people) {
      if (year(p.id) !== undefined) continue
      const ys = (hints.get(p.id) ?? []).flatMap(([r, off]) => {
        const y = year(r)
        return y === undefined ? [] : [y + off]
      })
      if (ys.length) ring.set(p.id, Math.round(ys.reduce((s, y) => s + y, 0) / ys.length))
    }
    if (!ring.size) break
    for (const [id, y] of ring) estimated.set(id, y)
  }
  for (const p of people) {
    const death = parseDate(p.deathDate).sortYear
    if (year(p.id) === undefined && death !== null) estimated.set(p.id, death - LIFESPAN)
  }
  return estimated
}

/**
 * People in birth order, grouped by decade. Unknown month/day sort first within a year; estimated
 * years sort after real ones of the same year; people with no year and no estimate come last, by name.
 */
export function timelineGroups<T extends TimelinePerson>(
  people: T[],
  unions: UnionLinks[],
): TimelineGroup<T>[] {
  const guesses = estimateBirthYears(people, unions)
  const keyed = people.map((p) => {
    const d = parseDate(p.birthDate)
    const guess = d.sortYear === null ? guesses.get(p.id) : undefined
    return {
      entry: { person: p, estimated: guess !== undefined, year: d.sortYear ?? guess ?? null },
      year: d.sortYear ?? guess ?? null,
      month: d.month ?? 0,
      day: d.day ?? 0,
    }
  })
  keyed.sort((a, b) => {
    if (a.year === null || b.year === null) {
      if (a.year !== b.year) return a.year === null ? 1 : -1
    } else if (a.year !== b.year) return a.year - b.year
    return (
      Number(a.entry.estimated) - Number(b.entry.estimated) ||
      a.month - b.month ||
      a.day - b.day ||
      a.entry.person.name.localeCompare(b.entry.person.name, 'hu')
    )
  })
  const groups: TimelineGroup<T>[] = []
  for (const k of keyed) {
    const decade = k.year === null ? null : Math.floor(k.year / 10) * 10
    const last = groups.at(-1)
    if (last && last.decade === decade) last.people.push(k.entry)
    else groups.push({ decade, people: [k.entry] })
  }
  return groups
}

export type TimelineRow<T, E> =
  { kind: 'person'; entry: TimelineEntry<T> } | { kind: 'event'; year: number; event: E }
export type TimelineSection<T, E> = { decade: number | null; rows: TimelineRow<T, E>[] }

/**
 * Adds dated events (stories, photos) to the decade groups. Within a decade rows sort by year,
 * events after the people born that year; events without a year are left out.
 */
export function withEvents<T, E>(
  groups: TimelineGroup<T>[],
  events: { year: number | null; event: E }[],
): TimelineSection<T, E>[] {
  const sections = new Map<number | null, TimelineRow<T, E>[]>(
    groups.map((g) => [g.decade, g.people.map((entry) => ({ kind: 'person' as const, entry }))]),
  )
  for (const { year, event } of events) {
    if (year === null) continue
    const decade = Math.floor(year / 10) * 10
    sections.set(decade, [...(sections.get(decade) ?? []), { kind: 'event', year, event }])
  }
  const rowYear = (r: TimelineRow<T, E>) => (r.kind === 'event' ? r.year : (r.entry.year ?? Infinity))
  return [...sections]
    .map(([decade, rows]) => ({
      decade,
      // stable sort: people keep their order, and come before events of the same year
      rows: rows.toSorted(
        (a, b) => rowYear(a) - rowYear(b) || Number(a.kind === 'event') - Number(b.kind === 'event'),
      ),
    }))
    .toSorted((a, b) => (a.decade ?? Infinity) - (b.decade ?? Infinity))
}

/** Newest first: decades and their rows reversed; the unknown-date section stays last. */
export function newestFirst<S extends { decade: number | null; rows: unknown[] }>(sections: S[]): S[] {
  const known = sections.filter((s) => s.decade !== null)
  return [
    ...known.toReversed().map((s) => ({ ...s, rows: s.rows.toReversed() })),
    ...sections.filter((s) => s.decade === null),
  ]
}
