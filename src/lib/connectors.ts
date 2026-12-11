import type { Point } from './placement.js'

/** Straight connector paths (SVG `d`), shared by the canvas edges and the SVG export. */
const line = (a: Point, b: Point) => `M${a.x} ${a.y}L${b.x} ${b.y}`

/** Partner line: straight from one partner's side to the other's. */
export const partnerPath = line

/** Child line: straight from the union dot to the top centre of the child. */
export const childPath = line
