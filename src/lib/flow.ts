import type { Person, Union } from '../../shared/schemas.js'
import { kinSet, type UnionLinks } from './graph.js'
import { personLabel } from './people.js'
import { NODE_H, NODE_W } from './placement.js'

export type PersonNodeData = { person: Person; dim: boolean; selected: boolean }
export type UnionNodeData = { date: string; dim: boolean }
export type FlowNode =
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
export type FlowEdge = {
  id: string
  source: string
  target: string
  sourceHandle: string
  targetHandle: string
  type: 'straight' | 'default'
  className: string
  selectable: false
}

export const unionNodeId = (id: string) => `u:${id}`
const DOT = 8

/** Pure: stored people/unions -> React Flow nodes and edges. `selectedId` dims everything outside the kin set. */
export function buildFlow(people: Person[], unions: Union[], selectedId: string | null) {
  const byId = new Map(people.map((p) => [p.id, p]))
  const links: UnionLinks[] = unions
  const kin = selectedId && byId.has(selectedId) ? kinSet(links, selectedId) : null
  const nodes: FlowNode[] = people.map((p) => ({
    id: p.id,
    type: 'person',
    position: { x: p.x, y: p.y },
    selected: p.id === selectedId,
    draggable: p.id === selectedId,
    ariaLabel: personLabel(p),
    ariaRole: 'button',
    data: { person: p, dim: !!kin && !kin.has(p.id), selected: p.id === selectedId },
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
    const ux = b ? (a.x + NODE_W + b.x) / 2 : a.x + NODE_W / 2
    const uy = b ? (a.y + b.y) / 2 + NODE_H / 2 : a.y + NODE_H
    const allIn = !kin || ps.every((p) => kin.has(p.id))
    const id = unionNodeId(u.id)
    nodes.push({
      id,
      type: 'union',
      position: { x: ux - DOT / 2, y: uy - DOT / 2 },
      data: { date: b ? u.dateText : '', dim: !allIn },
      selectable: false,
      draggable: false,
      focusable: false,
    })
    if (b) {
      edges.push(
        edge({
          id: `${id}:a`,
          source: a.id,
          sourceHandle: 'r',
          target: id,
          targetHandle: 'in',
          type: 'straight',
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
          type: 'straight',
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
          type: 'default',
          className: 'child-line',
          dim: !active,
          hot: !!kin && active,
        }),
      )
    }
  }
  return { nodes, edges }
}
