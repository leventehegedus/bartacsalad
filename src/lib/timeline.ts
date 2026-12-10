import type { Person } from '../../shared/schemas.js'
import { parseDate } from './dates.js'

export type TimelineGroup<T> = { decade: number | null; people: T[] }

/**
 * People in birth order, grouped by decade. Unknown month/day sort first within a year;
 * people without a birth year come last, by name.
 */
export function timelineGroups<T extends Pick<Person, 'name' | 'birthDate'>>(
  people: T[],
): TimelineGroup<T>[] {
  const keyed = people.map((p) => {
    const d = parseDate(p.birthDate)
    return { p, year: d.sortYear, month: d.month ?? 0, day: d.day ?? 0 }
  })
  keyed.sort((a, b) => {
    if (a.year === null || b.year === null) {
      if (a.year !== b.year) return a.year === null ? 1 : -1
    } else if (a.year !== b.year) return a.year - b.year
    return a.month - b.month || a.day - b.day || a.p.name.localeCompare(b.p.name, 'hu')
  })
  const groups: TimelineGroup<T>[] = []
  for (const k of keyed) {
    const decade = k.year === null ? null : Math.floor(k.year / 10) * 10
    const last = groups.at(-1)
    if (last && last.decade === decade) last.people.push(k.p)
    else groups.push({ decade, people: [k.p] })
  }
  return groups
}
