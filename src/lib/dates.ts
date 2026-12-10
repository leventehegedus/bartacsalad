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
