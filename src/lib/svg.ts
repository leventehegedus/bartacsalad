import type { Person, Union } from '../../shared/schemas.js'
import { lifeText } from './people.js'
import { NODE_H, NODE_W } from './placement.js'

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const FILL = { m: ['#22c55e', '#15803d'], f: ['#ffffff', '#171717'], u: ['#ececea', '#a8a8a4'] } as const

function wrap(text: string, n: number, max: number): string[] {
  const out: string[] = []
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const last = out.at(-1)
    if (last !== undefined && `${last} ${w}`.length <= n) out[out.length - 1] = `${last} ${w}`
    else out.push(w)
  }
  if (out.length > max) {
    out.length = max
    out[max - 1] += '…'
  }
  return out
}

/** Printable standalone SVG of the whole tree. All user text is XML-escaped. */
export function treeToSvg(people: Person[], unions: Union[]): string {
  if (!people.length) return '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'
  const byId = new Map(people.map((p) => [p.id, p]))
  const x0 = Math.min(...people.map((p) => p.x)) - 40
  const y0 = Math.min(...people.map((p) => p.y)) - 40
  const w = Math.max(...people.map((p) => p.x + NODE_W)) + 40 - x0
  const h = Math.max(...people.map((p) => p.y + NODE_H)) + 40 - y0
  const lines: string[] = []
  for (const u of unions) {
    const ps = u.partners
      .map((id) => byId.get(id))
      .filter((p): p is Person => !!p)
      .sort((a, b) => a.x - b.x)
    const [a, b] = ps
    if (!a) continue
    let ux = a.x + NODE_W / 2
    let uy = a.y + NODE_H
    if (b) {
      const x1 = a.x + NODE_W,
        y1 = a.y + NODE_H / 2,
        x2 = b.x,
        y2 = b.y + NODE_H / 2
      ux = (x1 + x2) / 2
      uy = (y1 + y2) / 2
      lines.push(`<path class="ln" d="M${x1} ${y1}L${x2} ${y2}"/>`)
      if (u.dateText)
        lines.push(`<text class="sub" x="${ux}" y="${uy - 6}">${esc(u.dateText.slice(0, 24))}</text>`)
    }
    for (const id of u.children) {
      const c = byId.get(id)
      if (!c) continue
      const cx = c.x + NODE_W / 2,
        my = c.y - Math.min(110, Math.max(30, (c.y - uy) / 2))
      lines.push(`<path class="ln" d="M${ux} ${uy}C${ux} ${my} ${cx} ${my - 60} ${cx} ${c.y}"/>`)
    }
  }
  const cards = people.map((p) => {
    const [fill, stroke] = FILL[p.sex]
    const rows = [
      ...wrap(p.name, 22, 2).map((t) => ['nm', t] as const),
      ...(lifeText(p) ? [['', lifeText(p)] as const] : []),
      ...wrap(p.occupation, 28, 3).map((t) => ['sub', t] as const),
    ]
    const top = (NODE_H - rows.length * 17) / 2 + 13
    const texts = rows.map(
      ([c, t], i) => `<text class="${c}" x="${NODE_W / 2}" y="${top + i * 17}">${esc(t)}</text>`,
    )
    return `<g transform="translate(${p.x} ${p.y})"><rect width="${NODE_W}" height="${NODE_H}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>${texts.join('')}</g>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${w}" height="${h}"><style>text{fill:#1f2421;font:12px sans-serif;text-anchor:middle}.nm{font-weight:600;font-size:13px}.sub{fill:#5b615d;font-size:11px}.ln{fill:none;stroke:#8d948e;stroke-width:1.5}</style><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff"/>${lines.join('')}${cards.join('')}</svg>`
}
