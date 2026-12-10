import type { Tree } from '../../shared/schemas.js'
import { ancestorsOf, descendantsOf, parentsOf, type UnionLinks } from './graph.js'

/**
 * One person's family: self, every ancestor and descendant, siblings (half-siblings too), and the
 * partners of all of these. A partner's own parents, and children from other unions, stay out.
 */
export function familyLine(unions: UnionLinks[], id: string): Set<string> {
  const shown = new Set([id, ...ancestorsOf(unions, [id]), ...descendantsOf(unions, [id])])
  const parents = new Set(parentsOf(unions, id))
  for (const u of unions) if (u.partners.some((p) => parents.has(p))) u.children.forEach((c) => shown.add(c))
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
