import type { Tree } from '../../shared/schemas.js'
import { ancestorsOf, descendantsOf, parentsOf, type UnionLinks } from './graph.js'

/** Children of every union a parent of `id` is in: full and half siblings, without `id`. */
function siblingsOf(unions: UnionLinks[], id: string): string[] {
  const parents = new Set(parentsOf(unions, id))
  return unions
    .filter((u) => u.partners.some((p) => parents.has(p)))
    .flatMap((u) => u.children)
    .filter((c) => c !== id)
}

/**
 * One person's family: self, every ancestor and descendant; siblings and their descendants; the
 * siblings of every ancestor (aunts, uncles, great-aunts…, but not their children); and the partners
 * of all of these. A partner's own parents, and children from other unions, stay out.
 */
export function familyLine(unions: UnionLinks[], id: string): Set<string> {
  const ancestors = ancestorsOf(unions, [id])
  const siblings = siblingsOf(unions, id)
  const shown = new Set([
    id,
    ...ancestors,
    ...descendantsOf(unions, [id]),
    ...siblings,
    ...descendantsOf(unions, siblings),
    ...[...ancestors].flatMap((a) => siblingsOf(unions, a)),
  ])
  const partners = unions.filter((u) => u.partners.some((p) => shown.has(p))).flatMap((u) => u.partners)
  return new Set([...shown, ...partners])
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
