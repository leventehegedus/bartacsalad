import type { QueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { personSchema, relativeResult, type Person, type RelativeType, type Tree } from '@shared/schemas'
import { api } from '@/lib/api'

type Undo = () => Promise<void>
export type Op = () => Promise<Undo | void>

export const EDITABLE = [
  'name',
  'sex',
  'birthDate',
  'birthPlace',
  'deathDate',
  'deathPlace',
  'occupation',
  'note',
  'x',
  'y',
  'profilePhotoId',
] as const
export type PersonPatchValues = Partial<Pick<Person, (typeof EDITABLE)[number]>>

const any = z.unknown()
export const treeKey = ['tree'] as const

/** Operations return an undo closure. They read the freshest cached version when they run, so queued edits never conflict with themselves. */
export function createOps(qc: QueryClient) {
  const tree = () => {
    const t = qc.getQueryData<Tree>(treeKey)
    if (!t) throw new Error('tree not loaded')
    return t
  }
  const person = (id: string) => {
    const p = tree().people.find((x) => x.id === id)
    if (!p) throw new Error('person missing')
    return p
  }

  const patchPerson = async (id: string, patch: PersonPatchValues): Promise<Undo> => {
    const p = person(id)
    const before = Object.fromEntries(
      Object.keys(patch).map((k) => [k, p[k as keyof Person]]),
    ) as PersonPatchValues
    const saved = await api('PATCH', `/people/${id}`, personSchema, { ...patch, version: p.version })
    qc.setQueryData<Tree>(
      treeKey,
      (t) => t && { ...t, people: t.people.map((x) => (x.id === id ? saved : x)) },
    )
    return () => patchPerson(id, before).then(() => undefined)
  }

  /** Moves several people at once (multi-select drag); one undo puts them all back. */
  const movePeople = async (moves: { id: string; x: number; y: number }[]): Promise<Undo> => {
    const undos = await Promise.all(moves.map(({ id, x, y }) => patchPerson(id, { x, y })))
    return () => Promise.all(undos.map((u) => u())).then(() => undefined)
  }

  const setFields = async (personId: string, fields: { label: string; value: string }[]): Promise<Undo> => {
    const before = tree()
      .fields.filter((f) => f.personId === personId)
      .map(({ label, value }) => ({ label, value }))
    await api('PUT', `/people/${personId}/fields`, any, { version: person(personId).version, fields })
    await qc.invalidateQueries({ queryKey: treeKey })
    return () => setFields(personId, before).then(() => undefined)
  }

  const setUnionDate = async (unionId: string, dateText: string): Promise<Undo> => {
    const u = tree().unions.find((x) => x.id === unionId)
    if (!u) throw new Error('union missing')
    await api('PATCH', `/unions/${unionId}`, any, { dateText, version: u.version })
    await qc.invalidateQueries({ queryKey: treeKey })
    return () => setUnionDate(unionId, u.dateText).then(() => undefined)
  }

  const deletePersonOnly = (id: string) => api('DELETE', `/people/${id}`, any)

  const addRelative = async (
    anchorId: string,
    input: { type: RelativeType; unionId?: string; existingId?: string; person?: PersonPatchValues },
  ): Promise<{ result: z.infer<typeof relativeResult>; undo: Undo }> => {
    const result = await api('POST', `/people/${anchorId}/relatives`, relativeResult, input)
    const undo: Undo = async () => {
      const m = result.mergedFrom
      if (m) {
        for (const c of m.children) await api('DELETE', `/unions/${result.unionId}/children/${c}`, any)
        await api('POST', '/unions', any, m)
      } else if (result.createdPerson)
        await deletePersonOnly(result.personId) // removes its links; empty unions go with it
      else if (result.createdUnion) await api('DELETE', `/unions/${result.unionId}`, any)
      else if (input.type === 'child' || input.type === 'sibling')
        await api('DELETE', `/unions/${result.unionId}/children/${result.personId}`, any)
      else await api('DELETE', `/unions/${result.unionId}/partners/${result.personId}`, any)
      if (result.createdPerson && result.createdUnion)
        await api('DELETE', `/unions/${result.unionId}`, any).catch(() => undefined)
    }
    await qc.invalidateQueries({ queryKey: treeKey })
    return { result, undo }
  }

  /** Unlink with a snapshot so undo can restore even when the union disappeared. */
  const unlink = async (unionId: string, personId: string, role: 'partner' | 'child'): Promise<Undo> => {
    const snap = tree().unions.find((u) => u.id === unionId)
    if (!snap) throw new Error('union missing')
    await api('DELETE', `/unions/${unionId}/${role === 'partner' ? 'partners' : 'children'}/${personId}`, any)
    await qc.invalidateQueries({ queryKey: treeKey })
    return async () => {
      const exists = tree().unions.some((u) => u.id === unionId)
      if (exists)
        await api('POST', `/unions/${unionId}/${role === 'partner' ? 'partners' : 'children'}`, any, {
          personId,
        })
      else
        await api('POST', '/unions', any, {
          partners: snap.partners,
          children: snap.children,
          dateText: snap.dateText,
        })
      await qc.invalidateQueries({ queryKey: treeKey })
    }
  }

  const createPerson = async (values: PersonPatchValues): Promise<{ id: string; undo: Undo }> => {
    const p = await api('POST', '/people', personSchema, values)
    await qc.invalidateQueries({ queryKey: treeKey })
    return { id: p.id, undo: () => deletePersonOnly(p.id).then(() => undefined) }
  }

  const deletePerson = async (id: string) => {
    await deletePersonOnly(id)
    await qc.invalidateQueries({ queryKey: treeKey })
  }

  return { patchPerson, movePeople, setFields, setUnionDate, addRelative, unlink, createPerson, deletePerson }
}
export type Ops = ReturnType<typeof createOps>
