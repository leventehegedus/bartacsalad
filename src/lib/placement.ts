export type Point = { x: number; y: number }
export type Direction = 'up' | 'down' | 'left' | 'right'

export const NODE_W = 176
export const NODE_H = 128
const GAP = 40

const overlaps = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < NODE_W + GAP / 2 && Math.abs(a.y - b.y) < NODE_H + GAP / 2

/** First free slot next to `anchor`: one step in `dir`, then fanning out sideways (0, +1, -1, +2, ...). */
export function findFreeSlot(anchor: Point, occupied: Point[], dir: Direction): Point {
  const vertical = dir === 'up' || dir === 'down'
  const stepMain = vertical ? NODE_H + GAP * 2 : NODE_W + GAP
  const stepSide = vertical ? NODE_W + GAP : NODE_H + GAP
  const sign = dir === 'up' || dir === 'left' ? -1 : 1
  for (let ring = 1; ring <= 20; ring++) {
    for (let i = 0; i < 40; i++) {
      const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * stepSide
      const main = sign * ring * stepMain
      const p = vertical
        ? { x: anchor.x + side, y: anchor.y + main }
        : { x: anchor.x + main, y: anchor.y + side }
      if (!occupied.some((o) => overlaps(o, p))) return p
    }
  }
  return { x: anchor.x + sign * 21 * stepMain, y: anchor.y }
}

export type RelativeKind = 'father' | 'mother' | 'sibling' | 'partner' | 'child'

/** Where a new relative of `anchor` should appear. */
export function relativePosition(kind: RelativeKind, anchor: Point, occupied: Point[]): Point {
  const round = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) })
  switch (kind) {
    case 'father':
      return round(findFreeSlot({ x: anchor.x - 112, y: anchor.y }, occupied, 'up'))
    case 'mother':
      return round(findFreeSlot({ x: anchor.x + 112, y: anchor.y }, occupied, 'up'))
    case 'child':
      return round(findFreeSlot(anchor, occupied, 'down'))
    default:
      return round(findFreeSlot(anchor, occupied, 'right'))
  }
}

export const GRID = 20

/** True when two cards placed at `a` and `b` would cover each other (touching edges is fine). */
export const cardsOverlap = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < NODE_W && Math.abs(a.y - b.y) < NODE_H

/**
 * Snaps a dragged card to the canvas grid. If that cell would cover another card, the nearest free
 * grid cell is used instead. Returns null only when nothing is free within `maxRings` cells.
 */
export function snapToFreeCell(raw: Point, others: Point[], maxRings = 40): Point | null {
  const cx = Math.round(raw.x / GRID)
  const cy = Math.round(raw.y / GRID)
  const free = (p: Point) => !others.some((o) => cardsOverlap(o, p))
  for (let r = 0; r <= maxRings; r++) {
    let best: Point | null = null
    let bestD = Infinity
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const p = { x: (cx + dx) * GRID, y: (cy + dy) * GRID }
        const d = (p.x - raw.x) ** 2 + (p.y - raw.y) ** 2
        if (d < bestD && free(p)) {
          best = p
          bestD = d
        }
      }
    }
    if (best) return best
  }
  return null
}
