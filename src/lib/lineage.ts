import type { Tree } from '../../shared/schemas.js'
import { ancestorsOf, descendantsOf, type UnionLinks } from './graph.js'

/** The person, every ancestor and every descendant: blood relatives straight up and down. */
export function bloodLine(unions: UnionLinks[], id: string): Set<string> {
  return new Set([id, ...ancestorsOf(unions, [id]), ...descendantsOf(unions, [id])])
}

/**
 * The tree cut down to `ids`. Unions keep only visible members; a union is dropped when no partner
 * is left, or when a single visible partner has no visible child (nothing to draw).
 */
export function restrictTree(tree: Tree, ids: Set<string>): Tree {
  const unions = tree.unions.flatMap((u) => {
    const partners = u.partners.filter((p) => ids.has(p))
    const children = u.children.filter((c) => ids.has(c))
    return partners.length && (children.length || partners.length === 2) ? [{ ...u, partners, children }] : []
  })
  return { ...tree, people: tree.people.filter((p) => ids.has(p.id)), unions }
}
