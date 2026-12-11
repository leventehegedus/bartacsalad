import { Position, type NodeHandle } from '@xyflow/react'
import type { Person, Union } from '../../shared/schemas.js'
import { kinSet, type UnionLinks } from './graph.js'
import { personLabel } from './people.js'
import { NODE_H, NODE_W } from './placement.js'

export type PersonNodeData = { person: Person; dim: boolean; selected: boolean }
export type UnionNodeData = { date: string; dim: boolean }
export type FlowNode = Fixed &
  (
    | {
        id: string
        type: 'person'
        position: { x: number; y: number }
        data: PersonNodeData
        selected: boolean
        draggable: boolean
        ariaLabel: string
        ariaRole: 'button'
      }
    | {
        id: string
        type: 'union'
        position: { x: number; y: number }
        data: UnionNodeData
        selectable: false
        draggable: false
        focusable: false
      }
  )
// Known size and handle points: React Flow then never re-measures a rebuilt node object.
// Without them every new node object is hidden and loses its edges until measured (flicker).
type Fixed = { measured: { width: number; height: number }; handles: NodeHandle[] }
const h = (id: string, type: NodeHandle['type'], position: Position, x: number, y: number): NodeHandle => ({
  id,
  type,
  position,
  x,
  y,
  width: 0,
  height: 0,
})
const PERSON_FIXED: Fixed = {
  measured: { width: NODE_W, height: NODE_H },
  handles: [
    h('t', 'target', Position.Top, NODE_W / 2, 0),
    h('l', 'target', Position.Left, 0, NODE_H / 2),
    h('r', 'source', Position.Right, NODE_W, NODE_H / 2),
  ],
}

export type FlowEdge = {
  id: string
  source: string
  target: string
  sourceHandle: string
  targetHandle: string
  type: 'partner' | 'child'
  className: string
  selectable: false
}

export const unionNodeId = (id: string) => `u:${id}`
const DOT = 8
const UNION_FIXED: Fixed = {
  measured: { width: DOT, height: DOT },
  handles: [
    h('in', 'target', Position.Left, 0, DOT / 2),
    h('out', 'source', Position.Right, DOT, DOT / 2),
    h('down', 'source', Position.Bottom, DOT / 2, DOT),
  ],
}

/** Where a union's dot sits for its partners (left-to-right sorted, at least one). */
function unionPosition([a, b]: [Person, ...Person[]]) {
  const ux = b ? (a.x + NODE_W + b.x) / 2 : a.x + NODE_W / 2
  const uy = b ? (a.y + b.y) / 2 + NODE_H / 2 : a.y + NODE_H
  return { x: ux - DOT / 2, y: uy - DOT / 2 }
}

/**
 * Pure: moves one person node (mid-drag) and the dots of its unions. Every other node keeps its
 * object identity, so React Flow re-renders only the moved ones.
 */
export function dragFlow(
  nodes: FlowNode[],
  people: Person[],
  unions: Union[],
  /** New positions of the people being dragged (one, or all selected ones). */
  moves: ReadonlyMap<string, { x: number; y: number }>,
): FlowNode[] {
  const byId = new Map(people.map((p) => [p.id, p]))
  for (const [id, pos] of moves) {
    const p = byId.get(id)
    if (p) byId.set(id, { ...p, ...pos })
  }
  const hit = new Map(
    unions.filter((u) => u.partners.some((id) => moves.has(id))).map((u) => [unionNodeId(u.id), u]),
  )
  return nodes.map((n) => {
    const pos = moves.get(n.id)
    if (pos) return { ...n, position: pos }
    const u = hit.get(n.id)
    if (!u) return n
    const ps = u.partners
      .map((id) => byId.get(id))
      .filter((p): p is Person => !!p)
      .sort((a, b) => a.x - b.x)
    return ps[0] ? { ...n, position: unionPosition([ps[0], ...ps.slice(1)]) } : n
  })
}

/**
 * Pure: stored people/unions -> React Flow nodes and edges. `selectedId` (the open person) dims everything
 * outside its kin set; it and the `picked` cards (multi-selection) are selected and draggable.
 */
export function buildFlow(
  people: Person[],
  unions: Union[],
  selectedId: string | null,
  picked: ReadonlySet<string> = new Set(),
) {
  const byId = new Map(people.map((p) => [p.id, p]))
  const links: UnionLinks[] = unions
  const kin = selectedId && byId.has(selectedId) ? kinSet(links, selectedId) : null
  const nodes: FlowNode[] = people.map((p) => ({
    id: p.id,
    type: 'person',
    position: { x: p.x, y: p.y },
    selected: p.id === selectedId || picked.has(p.id),
    draggable: p.id === selectedId || picked.has(p.id),
    ariaLabel: personLabel(p),
    ariaRole: 'button',
    ...PERSON_FIXED,
    data: { person: p, dim: !!kin && !kin.has(p.id), selected: p.id === selectedId || picked.has(p.id) },
  }))
  const edges: FlowEdge[] = []
  const edge = (e: Omit<FlowEdge, 'selectable'> & { dim: boolean; hot?: boolean }): FlowEdge => {
    const { dim, hot, ...rest } = e
    return {
      ...rest,
      className: `${rest.className}${dim ? ' dim' : ''}${hot ? ' hot' : ''}`,
      selectable: false,
    }
  }
  for (const u of unions) {
    const ps = u.partners
      .map((id) => byId.get(id))
      .filter((p): p is Person => !!p)
      .sort((a, b) => a.x - b.x)
    const [a, b] = ps
    if (!a) continue
    const allIn = !kin || ps.every((p) => kin.has(p.id))
    const id = unionNodeId(u.id)
    nodes.push({
      id,
      type: 'union',
      position: unionPosition([a, ...ps.slice(1)]),
      data: { date: b ? u.dateText : '', dim: !allIn },
      selectable: false,
      draggable: false,
      focusable: false,
      ...UNION_FIXED,
    })
    if (b) {
      edges.push(
        edge({
          id: `${id}:a`,
          source: a.id,
          sourceHandle: 'r',
          target: id,
          targetHandle: 'in',
          type: 'partner',
          className: 'union-line',
          dim: !allIn,
        }),
      )
      edges.push(
        edge({
          id: `${id}:b`,
          source: id,
          sourceHandle: 'out',
          target: b.id,
          targetHandle: 'l',
          type: 'partner',
          className: 'union-line',
          dim: !allIn,
        }),
      )
    }
    for (const c of u.children) {
      if (!byId.has(c)) continue
      const active = !kin || (kin.has(c) && u.partners.some((p) => kin.has(p)))
      edges.push(
        edge({
          id: `${id}>${c}`,
          source: id,
          sourceHandle: 'down',
          target: c,
          targetHandle: 't',
          type: 'child',
          className: 'child-line',
          dim: !active,
          hot: !!kin && active,
        }),
      )
    }
  }
  return { nodes, edges }
}
