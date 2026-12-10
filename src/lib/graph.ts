// Pure family-graph rules. A union has 1-2 partners and any number of children.
// A person is a child of at most one union.

export type UnionLinks = { id: string; partners: string[]; children: string[] }

export type LinkError = 'self' | 'cycle' | 'third_parent' | 'second_parent_union' | 'duplicate' | 'kin'

export function parentsOf(unions: UnionLinks[], personId: string): string[] {
  return unions.find((u) => u.children.includes(personId))?.partners ?? []
}

function walk(start: string[], next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>()
  const stack = [...start]
  while (stack.length) {
    const id = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    stack.push(...next(id))
  }
  return seen
}

/** Ancestors of the given people, excluding the starting people unless reachable through a cycle. */
export function ancestorsOf(unions: UnionLinks[], ids: string[]): Set<string> {
  return walk(
    ids.flatMap((id) => parentsOf(unions, id)),
    (id) => parentsOf(unions, id),
  )
}

export function descendantsOf(unions: UnionLinks[], ids: string[]): Set<string> {
  const kids = (id: string) => unions.filter((u) => u.partners.includes(id)).flatMap((u) => u.children)
  return walk(ids.flatMap(kids), kids)
}

/** Couples that appear twice, and couples where one partner descends from the other. */
function problems(unions: UnionLinks[]): Map<string, LinkError> {
  const out = new Map<string, LinkError>()
  const seen = new Set<string>()
  for (const u of unions) {
    if (u.partners.length !== 2) continue
    const [a, b] = [...u.partners].sort() as [string, string]
    const key = `${a}\0${b}`
    if (seen.has(key)) out.set(`dup:${key}`, 'duplicate')
    seen.add(key)
    if (ancestorsOf(unions, [a]).has(b) || ancestorsOf(unions, [b]).has(a)) out.set(`kin:${key}`, 'kin')
  }
  return out
}

/** Only problems the change introduces count, so bad imported data never blocks unrelated edits. */
function introduced(before: UnionLinks[], after: UnionLinks[]): LinkError | null {
  const old = problems(before)
  for (const [key, err] of problems(after)) if (!old.has(key)) return err
  return null
}

const withUnion = (unions: UnionLinks[], id: string, change: (u: UnionLinks) => UnionLinks) =>
  unions.map((u) => (u.id === id ? change(u) : u))

export function validateAddChild(unions: UnionLinks[], unionId: string, childId: string): LinkError | null {
  const u = unions.find((x) => x.id === unionId)
  if (!u) return null
  if (u.partners.includes(childId)) return 'self'
  if (u.children.includes(childId)) return 'duplicate'
  if (unions.some((x) => x.children.includes(childId))) return 'second_parent_union'
  const lineage = ancestorsOf(unions, u.partners)
  if (lineage.has(childId)) return 'cycle'
  return introduced(
    unions,
    withUnion(unions, unionId, (x) => ({ ...x, children: [...x.children, childId] })),
  )
}

export function validateAddPartner(
  unions: UnionLinks[],
  unionId: string,
  personId: string,
): LinkError | null {
  const u = unions.find((x) => x.id === unionId)
  if (!u) return null
  if (u.partners.includes(personId)) return 'duplicate'
  if (u.children.includes(personId)) return 'self'
  if (u.partners.length >= 2) return 'third_parent'
  if (descendantsOf(unions, u.children).has(personId)) return 'cycle'
  return introduced(
    unions,
    withUnion(unions, unionId, (x) => ({ ...x, partners: [...x.partners, personId] })),
  )
}

/** Checks a brand-new union (partners and initial children) against the existing graph. */
export function validateNewUnion(
  unions: UnionLinks[],
  partners: string[],
  children: string[],
): LinkError | null {
  if (partners.length < 1 || partners.length > 2) return 'third_parent'
  if (new Set(partners).size !== partners.length || new Set(children).size !== children.length)
    return 'duplicate'
  const draft: UnionLinks = { id: '\0new', partners: [], children: [] }
  const all = [...unions, draft]
  for (const p of partners) {
    const err = validateAddPartner(all, draft.id, p)
    if (err) return err
    draft.partners.push(p)
  }
  for (const c of children) {
    const err = validateAddChild(all, draft.id, c)
    if (err) return err
    draft.children.push(c)
  }
  return null
}

/** People to keep highlighted when `id` is selected: self, ancestors, descendants and the partners of self and descendants. */
export function kinSet(unions: UnionLinks[], id: string): Set<string> {
  const descendants = descendantsOf(unions, [id])
  const set = new Set<string>([id, ...ancestorsOf(unions, [id]), ...descendants])
  for (const u of unions)
    if (u.partners.some((p) => p === id || descendants.has(p))) u.partners.forEach((p) => set.add(p))
  return set
}
