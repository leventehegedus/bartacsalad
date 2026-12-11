import type { Point } from './placement'

/** Ray casting: is `p` inside the closed polygon `poly`? */
export function insidePolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!
    const b = poly[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Ids of the cards (top-left at x/y, size w×h) whose centre lies inside the lasso. */
export function lassoPick(
  cards: readonly { id: string; x: number; y: number }[],
  lasso: readonly Point[],
  w: number,
  h: number,
): string[] {
  if (lasso.length < 3) return []
  return cards.filter((c) => insidePolygon({ x: c.x + w / 2, y: c.y + h / 2 }, lasso)).map((c) => c.id)
}
