// Dates are free text ("1944.06.05", "197?.??.??", "1975???", "???", "1994.07.16 - 2003.05.09").
// Nothing here rejects or rewrites input; we only derive hints from it.

export type ParsedDate = {
  /** Year usable for sorting; unknown digits ('?') become 0. null if no year. */
  sortYear: number | null
  month: number | null
  day: number | null
  /** true when any digit of the year is unknown */
  approximate: boolean
}

const EMPTY: ParsedDate = { sortYear: null, month: null, day: null, approximate: false }
const RANGE_SPLIT = /\s[-–—]\s/
const DATE_RE = /^\s*(\d{2}[\d?]{2})(?:[.\-/ ]+(\d{2}|\?\?)(?:[.\-/ ]+(\d{2}|\?\?))?)?/

/** For ranges ("1994.07.16 - 2003.05.09") the first part is parsed. */
export function parseDate(text: string): ParsedDate {
  const first = text.split(RANGE_SPLIT)[0] ?? ''
  const m = DATE_RE.exec(first)
  if (!m?.[1]) return EMPTY
  const yearText = m[1]
  const num = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : null)
  return {
    sortYear: Number(yearText.replaceAll('?', '0')),
    month: num(m[2]),
    day: num(m[3]),
    approximate: yearText.includes('?'),
  }
}

export const sortYear = (text: string): number | null => parseDate(text).sortYear

/** Human-readable problems in a date text (reported, never corrected). */
export function dateProblems(text: string): string[] {
  const d = parseDate(text.split(RANGE_SPLIT)[0] ?? '')
  const out: string[] = []
  if (d.month !== null && (d.month < 1 || d.month > 12)) out.push(`impossible month ${d.month}`)
  if (d.day !== null) {
    const max =
      d.month && d.month >= 1 && d.month <= 12 && d.sortYear !== null && !d.approximate
        ? new Date(Date.UTC(d.sortYear, d.month, 0)).getUTCDate()
        : 31
    if (d.day < 1 || d.day > max) out.push(`impossible day ${d.day}`)
  }
  if (d.sortYear !== null && d.sortYear > new Date().getFullYear())
    out.push(`year ${d.sortYear} is in the future`)
  return out
}

export type StoryDate = { year: number | null; month: number | null; day: number | null }

/**
 * Story date from "1975", "1975.06" or "1975.06.12" (also with - or /, trailing dot allowed).
 * Empty means no date. Returns undefined when invalid: unknown format, year outside 1800..now, no such day.
 */
export function parseStoryDate(text: string, now = new Date()): StoryDate | undefined {
  const t = text.trim().replace(/\.$/, '')
  if (!t) return { year: null, month: null, day: null }
  const m = /^(\d{4})(?:[.\-/ ]+(\d{1,2})(?:[.\-/ ]+(\d{1,2}))?)?$/.exec(t)
  if (!m) return undefined
  const year = Number(m[1])
  const month = m[2] ? Number(m[2]) : null
  const day = m[3] ? Number(m[3]) : null
  if (year < 1800 || year > now.getFullYear()) return undefined
  if (month !== null && (month < 1 || month > 12)) return undefined
  if (day !== null && new Date(Date.UTC(year, month! - 1, day)).getUTCDate() !== day) return undefined
  return { year, month, day }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "1975", "1975.06" or "1975.06.12"; empty when there is no year. */
export const formatStoryDate = (d: StoryDate) =>
  d.year === null ? '' : [d.year, d.month && pad(d.month), d.day && pad(d.day)].filter(Boolean).join('.')
