import { z } from 'zod'

// Format produced by the prototype's "JSON mentése" button.
const personSchema = z.object({
  name: z.string().default(''),
  birth: z.string().default(''),
  death: z.string().default(''),
  job: z.string().default(''),
  note: z.string().default(''),
  sex: z.enum(['m', 'f', 'u']).default('u'),
  x: z.number().default(0),
  y: z.number().default(0),
})
const unionSchema = z.object({
  partners: z.array(z.string()),
  date: z.string().default(''),
  children: z.array(z.string()).default([]),
})
export const familyFileSchema = z.object({
  people: z.record(z.string(), personSchema),
  unions: z.record(z.string(), unionSchema),
})
export type FamilyFile = z.infer<typeof familyFileSchema>

export class ImportError extends Error {
  readonly problems: string[]
  constructor(problems: string[]) {
    super(`Import refused:\n- ${problems.join('\n- ')}`)
    this.problems = problems
  }
}

/** Validates shape and references. Collects every structural problem before throwing. */
export function parseFamilyFile(raw: unknown): FamilyFile {
  const parsed = familyFileSchema.safeParse(raw)
  if (!parsed.success)
    throw new ImportError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))
  const { people, unions } = parsed.data
  const problems: string[] = []
  const childOf = new Map<string, string>()
  for (const [uid, u] of Object.entries(unions)) {
    if (u.partners.length < 1 || u.partners.length > 2)
      problems.push(`union ${uid}: needs 1 or 2 partners, has ${u.partners.length}`)
    if (new Set(u.partners).size !== u.partners.length) problems.push(`union ${uid}: duplicate partner`)
    for (const p of u.partners) if (!(p in people)) problems.push(`union ${uid}: unknown partner ${p}`)
    for (const c of u.children) {
      if (!(c in people)) problems.push(`union ${uid}: unknown child ${c}`)
      const prev = childOf.get(c)
      if (prev !== undefined) problems.push(`person ${c} is a child of both union ${prev} and union ${uid}`)
      childOf.set(c, uid)
    }
  }
  if (problems.length) throw new ImportError(problems)
  return parsed.data
}
