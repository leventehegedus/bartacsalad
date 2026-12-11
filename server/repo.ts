import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import {
  validateAddChild,
  validateAddPartner,
  validateNewUnion,
  type LinkError,
  type UnionLinks,
} from '../src/lib/graph.js'
import type { FamilyFile } from '../src/lib/import.js'
import type { Photo, Story, Tree } from '../shared/schemas.js'
import type { z } from 'zod'
import type {
  fieldsInput,
  personCreateInput,
  relativeInput,
  personPatchInput,
  photoPatchInput,
  photoRegisterInput,
  storyInput,
  storyPatchInput,
} from '../shared/schemas.js'
import { schema, type Db } from './db/client.js'
import { AppError } from './errors.js'

const {
  person,
  field,
  union,
  unionPartner,
  unionChild,
  photo,
  photoPerson,
  story,
  storyPerson,
  loginAttempt,
} = schema
const newId = () => crypto.randomUUID()

const personCols = {
  id: person.id,
  name: person.name,
  sex: person.sex,
  birthDate: person.birthDate,
  birthPlace: person.birthPlace,
  deathDate: person.deathDate,
  deathPlace: person.deathPlace,
  occupation: person.occupation,
  note: person.note,
  x: person.x,
  y: person.y,
  profilePhotoId: person.profilePhotoId,
  version: person.version,
}
const photoCols = {
  id: photo.id,
  personId: photo.personId,
  width: photo.width,
  height: photo.height,
  year: photo.year,
  description: photo.description,
  position: photo.position,
  storyId: photo.storyId,
}
const storyCols = {
  id: story.id,
  personId: story.personId,
  title: story.title,
  year: story.year,
  month: story.month,
  day: story.day,
  text: story.text,
}

/** Tag rows grouped by what they tag: key -> person ids. */
function groupTags<T>(rows: T[], key: (r: T) => string, person: (r: T) => string) {
  const m = new Map<string, string[]>()
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), person(r)])
  return m
}

// ---------- reads ----------

export async function loadUnionLinks(db: Db): Promise<UnionLinks[]> {
  const [unions, partners, children] = await Promise.all([
    db.select({ id: union.id }).from(union),
    db.select().from(unionPartner),
    db.select().from(unionChild),
  ])
  return unions.map((u) => ({
    id: u.id,
    partners: partners.filter((p) => p.unionId === u.id).map((p) => p.personId),
    children: children.filter((c) => c.unionId === u.id).map((c) => c.personId),
  }))
}

export async function getTree(db: Db): Promise<Tree> {
  const [people, fields, unions, photoRows, photoTags, storyRows, storyTags, links] = await Promise.all([
    db.select(personCols).from(person).orderBy(asc(person.createdAt), asc(person.id)),
    db.select().from(field).orderBy(asc(field.position)),
    db.select().from(union).orderBy(asc(union.id)),
    db.select(photoCols).from(photo).orderBy(asc(photo.position), asc(photo.createdAt)),
    db.select().from(photoPerson),
    // Chronological; stories without a year come last.
    db
      .select(storyCols)
      .from(story)
      .orderBy(
        sql`${story.year} asc nulls last, ${story.month} asc nulls first, ${story.day} asc nulls first`,
        asc(story.createdAt),
      ),
    db.select().from(storyPerson),
    loadUnionLinks(db),
  ])
  const byId = new Map(links.map((l) => [l.id, l]))
  const byStory = groupTags(
    storyTags,
    (t) => t.storyId,
    (t) => t.personId,
  )
  const byPhoto = groupTags(
    photoTags,
    (t) => t.photoId,
    (t) => t.personId,
  )
  const stories = storyRows.map((s) => ({ ...s, people: byStory.get(s.id) ?? [] }))
  const photos = photoRows.map((p) => ({ ...p, people: byPhoto.get(p.id) ?? [] }))
  return {
    people,
    fields,
    unions: unions.map((u) => ({
      ...u,
      partners: byId.get(u.id)?.partners ?? [],
      children: byId.get(u.id)?.children ?? [],
    })),
    photos,
    stories,
  }
}

export async function listPhotoPaths(db: Db, personId: string): Promise<string[]> {
  const rows = await db.select().from(photo).where(eq(photo.personId, personId))
  return rows.flatMap((r) => [r.blobPath, r.thumbPath])
}

// ---------- people ----------

export async function createPerson(db: Db, input: z.infer<typeof personCreateInput>) {
  const [row] = await db
    .insert(person)
    .values({ ...input, id: newId() })
    .returning(personCols)
  return row!
}

async function conflictOrMissing(db: Db, id: string): Promise<never> {
  const [row] = await db.select({ id: person.id }).from(person).where(eq(person.id, id))
  throw row ? new AppError(409, 'conflict', 'stale version') : new AppError(404, 'not_found')
}

export async function updatePerson(db: Db, id: string, patch: z.infer<typeof personPatchInput>) {
  const { version, ...values } = patch
  if (values.profilePhotoId) {
    const [ph] = await db
      .select({ personId: photo.personId })
      .from(photo)
      .where(eq(photo.id, values.profilePhotoId))
    if (ph?.personId !== id) throw new AppError(400, 'invalid', 'profile photo must belong to the person')
  }
  const [row] = await db
    .update(person)
    .set({ ...values, version: sql`${person.version} + 1`, updatedAt: new Date() })
    .where(and(eq(person.id, id), eq(person.version, version)))
    .returning(personCols)
  return row ?? (await conflictOrMissing(db, id))
}

/** Deletes a person and everything hanging off them. Returns blob paths the caller must delete. */
export async function deletePerson(db: Db, id: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    const [exists] = await tx.select({ id: person.id }).from(person).where(eq(person.id, id))
    if (!exists) throw new AppError(404, 'not_found')
    const paths = await listPhotoPaths(tx, id)
    await tx.update(person).set({ profilePhotoId: null }).where(eq(person.id, id))
    await tx.delete(person).where(eq(person.id, id))
    await tx
      .delete(union)
      .where(sql`${union.id} not in (select ${unionPartner.unionId} from ${unionPartner})`)
    return paths
  })
}

export async function setFields(db: Db, personId: string, input: z.infer<typeof fieldsInput>) {
  return db.transaction(async (tx) => {
    const [bumped] = await tx
      .update(person)
      .set({ version: sql`${person.version} + 1`, updatedAt: new Date() })
      .where(and(eq(person.id, personId), eq(person.version, input.version)))
      .returning({ id: person.id })
    if (!bumped) return conflictOrMissing(tx, personId)
    await tx.delete(field).where(eq(field.personId, personId))
    if (input.fields.length)
      await tx.insert(field).values(
        input.fields.map((f, position) => ({
          id: newId(),
          personId,
          label: f.label,
          value: f.value,
          position,
        })),
      )
    return tx.select().from(field).where(eq(field.personId, personId)).orderBy(asc(field.position))
  })
}

// ---------- unions ----------

const linkError = (e: LinkError) => new AppError(422, e)

async function requirePeople(db: Db, ids: string[]) {
  if (!ids.length) return
  const found = await db.select({ id: person.id }).from(person).where(inArray(person.id, ids))
  if (found.length !== new Set(ids).size) throw new AppError(404, 'not_found', 'unknown person')
}

async function loadUnion(db: Db, id: string) {
  const [u] = await db.select().from(union).where(eq(union.id, id))
  if (!u) throw new AppError(404, 'not_found')
  return u
}

export async function createUnion(
  db: Db,
  input: { partners: string[]; children: string[]; dateText: string },
) {
  return db.transaction(async (tx) => {
    await requirePeople(tx, [...input.partners, ...input.children])
    const err = validateNewUnion(await loadUnionLinks(tx), input.partners, input.children)
    if (err) throw linkError(err)
    const id = newId()
    await tx.insert(union).values({ id, dateText: input.dateText })
    await tx.insert(unionPartner).values(input.partners.map((personId) => ({ unionId: id, personId })))
    if (input.children.length)
      await tx.insert(unionChild).values(input.children.map((personId) => ({ unionId: id, personId })))
    return id
  })
}

export async function updateUnion(db: Db, id: string, input: { dateText: string; version: number }) {
  const [row] = await db
    .update(union)
    .set({ dateText: input.dateText, version: sql`${union.version} + 1` })
    .where(and(eq(union.id, id), eq(union.version, input.version)))
    .returning()
  if (row) return row
  await loadUnion(db, id)
  throw new AppError(409, 'conflict', 'stale version')
}

export async function deleteUnion(db: Db, id: string) {
  await loadUnion(db, id)
  await db.delete(union).where(eq(union.id, id))
}

export async function addPartner(db: Db, unionId: string, personId: string) {
  await db.transaction(async (tx) => {
    await loadUnion(tx, unionId)
    await requirePeople(tx, [personId])
    const err = validateAddPartner(await loadUnionLinks(tx), unionId, personId)
    if (err) throw linkError(err)
    await tx.insert(unionPartner).values({ unionId, personId })
  })
}

export async function removePartner(db: Db, unionId: string, personId: string) {
  await db.transaction(async (tx) => {
    const del = await tx
      .delete(unionPartner)
      .where(and(eq(unionPartner.unionId, unionId), eq(unionPartner.personId, personId)))
      .returning()
    if (!del.length) throw new AppError(404, 'not_found')
    const left = await tx.select().from(unionPartner).where(eq(unionPartner.unionId, unionId))
    if (!left.length) await tx.delete(union).where(eq(union.id, unionId)) // a union without partners is meaningless
  })
}

export async function addChild(db: Db, unionId: string, personId: string) {
  await db.transaction(async (tx) => {
    await loadUnion(tx, unionId)
    await requirePeople(tx, [personId])
    const err = validateAddChild(await loadUnionLinks(tx), unionId, personId)
    if (err) throw linkError(err)
    await tx.insert(unionChild).values({ unionId, personId })
  })
}

export async function removeChild(db: Db, unionId: string, personId: string) {
  const del = await db
    .delete(unionChild)
    .where(and(eq(unionChild.unionId, unionId), eq(unionChild.personId, personId)))
    .returning()
  if (!del.length) throw new AppError(404, 'not_found')
}

/** Adds a new person or links an existing one as father/mother/sibling/partner/child of `anchorId`, all in one transaction. */
export async function addRelative(db: Db, anchorId: string, input: z.infer<typeof relativeInput>) {
  return db.transaction(async (tx) => {
    const [anchor] = await tx
      .select({ id: person.id, sex: person.sex })
      .from(person)
      .where(eq(person.id, anchorId))
    if (!anchor) throw new AppError(404, 'not_found')
    const links = await loadUnionLinks(tx)
    const { type } = input
    const defaultSex =
      type === 'father'
        ? 'm'
        : type === 'mother'
          ? 'f'
          : type === 'partner'
            ? anchor.sex === 'm'
              ? 'f'
              : anchor.sex === 'f'
                ? 'm'
                : 'u'
            : 'u'
    let personId: string
    let createdPerson = false
    if (input.existingId) {
      await requirePeople(tx, [input.existingId])
      personId = input.existingId
      if (personId === anchorId) throw linkError('self')
    } else {
      personId = (await createPerson(tx, { sex: defaultSex, name: '', ...input.person })).id
      createdPerson = true
    }
    const mineAsPartner = links.filter((u) => u.partners.includes(anchorId))
    const parentUnion = links.find((u) => u.children.includes(anchorId))
    let unionId: string
    let createdUnion = false
    let mergedFrom: { partners: string[]; children: string[]; dateText: string } | undefined
    const newUnion = async (partners: string[], children: string[]) => {
      const err = validateNewUnion(links, partners, children)
      if (err) throw linkError(err)
      unionId = newId()
      createdUnion = true
      await tx.insert(union).values({ id: unionId })
      await tx.insert(unionPartner).values(partners.map((p) => ({ unionId, personId: p })))
      if (children.length) await tx.insert(unionChild).values(children.map((c) => ({ unionId, personId: c })))
    }
    const target = (id: string | undefined) => {
      const u = links.find((x) => x.id === id)
      if (!u) throw new AppError(404, 'not_found', 'unknown union')
      return u
    }
    if (type === 'partner') {
      if (mineAsPartner.some((u) => u.partners.includes(personId))) throw linkError('duplicate')
      const u = input.unionId ? target(input.unionId) : mineAsPartner.find((x) => x.partners.length === 1)
      if (u && !u.partners.includes(anchorId))
        throw new AppError(400, 'invalid', 'anchor is not in that union')
      if (u) {
        const err = validateAddPartner(links, u.id, personId)
        if (err) throw linkError(err)
        await tx.insert(unionPartner).values({ unionId: u.id, personId })
        unionId = u.id
      } else await newUnion([anchorId, personId], [])
    } else if (type === 'child') {
      const u = input.unionId ? target(input.unionId) : mineAsPartner.at(-1)
      if (u && !u.partners.includes(anchorId))
        throw new AppError(400, 'invalid', 'anchor is not in that union')
      if (u) {
        const err = validateAddChild(links, u.id, personId)
        if (err) throw linkError(err)
        await tx.insert(unionChild).values({ unionId: u.id, personId })
        unionId = u.id
      } else await newUnion([anchorId], [personId])
    } else if (type === 'sibling') {
      if (!parentUnion) throw new AppError(422, 'no_parents')
      const err = validateAddChild(links, parentUnion.id, personId)
      if (err) throw linkError(err)
      await tx.insert(unionChild).values({ unionId: parentUnion.id, personId })
      unionId = parentUnion.id
    } else if (
      parentUnion &&
      parentUnion.partners.length === 1 &&
      links.some(
        (u) =>
          u.partners.length === 2 &&
          u.partners.includes(personId) &&
          u.partners.includes(parentUnion.partners[0]!),
      )
    ) {
      // The new parent already forms a couple with the existing one: move the children into that
      // couple instead of creating the same couple twice.
      const lone = parentUnion
      const couple = links.find(
        (u) =>
          u.partners.length === 2 && u.partners.includes(personId) && u.partners.includes(lone.partners[0]!),
      )!
      const rest = links.filter((u) => u.id !== lone.id)
      for (const c of lone.children) {
        const err = validateAddChild(rest, couple.id, c)
        if (err) throw linkError(err)
        couple.children.push(c)
      }
      const [old] = await tx.select({ dateText: union.dateText }).from(union).where(eq(union.id, lone.id))
      await tx.update(unionChild).set({ unionId: couple.id }).where(eq(unionChild.unionId, lone.id))
      await tx.delete(union).where(eq(union.id, lone.id))
      mergedFrom = { partners: lone.partners, children: lone.children, dateText: old?.dateText ?? '' }
      unionId = couple.id
    } else if (parentUnion) {
      const err = validateAddPartner(links, parentUnion.id, personId)
      if (err) throw linkError(err)
      await tx.insert(unionPartner).values({ unionId: parentUnion.id, personId })
      unionId = parentUnion.id
    } else await newUnion([personId], [anchorId])
    return { personId, unionId: unionId!, createdPerson, createdUnion, mergedFrom }
  })
}

// ---------- photos ----------

export const personExists = (db: Db, id: string) =>
  db.select({ id: person.id }).from(person).where(eq(person.id, id))

export async function addPhoto(
  db: Db,
  personId: string,
  input: z.infer<typeof photoRegisterInput>,
): Promise<Photo> {
  await requirePeople(db, [personId])
  let year = input.year
  if (input.storyId) {
    const [st] = await db
      .select({ personId: story.personId, year: story.year })
      .from(story)
      .where(eq(story.id, input.storyId))
    if (st?.personId !== personId) throw new AppError(400, 'invalid', 'story must belong to the person')
    year = st.year // a story's photo takes the story's date
  }
  const [{ next } = { next: 0 }] = await db
    .select({ next: sql<number>`coalesce(max(${photo.position}), -1) + 1` })
    .from(photo)
    .where(eq(photo.personId, personId))
  const [row] = await db
    .insert(photo)
    .values({ ...input, year, id: newId(), personId, position: next })
    .returning(photoCols)
  return { ...row!, people: [] }
}

export async function updatePhoto(
  db: Db,
  id: string,
  patch: z.infer<typeof photoPatchInput>,
): Promise<Photo> {
  const { people, ...values } = patch
  return db.transaction(async (tx) => {
    // A story's photo keeps the story's year; only free photos take a new one.
    if (values.year !== undefined) {
      const [cur] = await tx.select({ storyId: photo.storyId }).from(photo).where(eq(photo.id, id))
      if (cur?.storyId) delete values.year
    }
    const [row] = Object.keys(values).length
      ? await tx.update(photo).set(values).where(eq(photo.id, id)).returning(photoCols)
      : await tx.select(photoCols).from(photo).where(eq(photo.id, id))
    if (!row) throw new AppError(404, 'not_found')
    const tagged = people
      ? await replaceTags(tx, null, people, {
          clear: () => tx.delete(photoPerson).where(eq(photoPerson.photoId, id)),
          add: (ids) => tx.insert(photoPerson).values(ids.map((personId) => ({ photoId: id, personId }))),
        })
      : (await tx.select().from(photoPerson).where(eq(photoPerson.photoId, id))).map((t) => t.personId)
    return { ...row, people: tagged }
  })
}

export async function getPhotoRow(db: Db, id: string) {
  const [row] = await db.select().from(photo).where(eq(photo.id, id))
  if (!row) throw new AppError(404, 'not_found')
  return row
}

/** Deletes the photo row (clearing the profile photo if needed). Returns blob paths to delete. */
export async function deletePhoto(db: Db, id: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    const row = await getPhotoRow(tx, id)
    await tx.update(person).set({ profilePhotoId: null }).where(eq(person.profilePhotoId, id))
    await tx.delete(photo).where(eq(photo.id, id))
    return [row.blobPath, row.thumbPath]
  })
}

// ---------- stories ----------

/**
 * Replaces the people tagged on a story or photo; duplicates are dropped, and so is `ownerId`
 * when given (a story's owner is always part of it; a photo's owner is in it only if tagged).
 */
async function replaceTags(
  db: Db,
  ownerId: string | null,
  ids: string[],
  to: { clear: () => Promise<unknown>; add: (people: string[]) => Promise<unknown> },
): Promise<string[]> {
  const people = [...new Set(ids)].filter((id) => id !== ownerId)
  await requirePeople(db, people)
  await to.clear()
  if (people.length) await to.add(people)
  return people
}

const setStoryPeople = (db: Db, storyId: string, ownerId: string, ids: string[]) =>
  replaceTags(db, ownerId, ids, {
    clear: () => db.delete(storyPerson).where(eq(storyPerson.storyId, storyId)),
    add: (people) => db.insert(storyPerson).values(people.map((personId) => ({ storyId, personId }))),
  })

export async function addStory(db: Db, personId: string, input: z.infer<typeof storyInput>): Promise<Story> {
  const { people, ...values } = input
  return db.transaction(async (tx) => {
    await requirePeople(tx, [personId])
    const [row] = await tx
      .insert(story)
      .values({ ...values, id: newId(), personId })
      .returning(storyCols)
    return { ...row!, people: await setStoryPeople(tx, row!.id, personId, people) }
  })
}

export async function updateStory(
  db: Db,
  id: string,
  patch: z.infer<typeof storyPatchInput>,
): Promise<Story> {
  const { people, ...values } = patch
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(story)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(story.id, id))
      .returning(storyCols)
    if (!row) throw new AppError(404, 'not_found')
    if (values.year !== undefined) await tx.update(photo).set({ year: row.year }).where(eq(photo.storyId, id))
    const tagged = people
      ? await setStoryPeople(tx, id, row.personId, people)
      : (await tx.select().from(storyPerson).where(eq(storyPerson.storyId, id))).map((t) => t.personId)
    return { ...row, people: tagged }
  })
}

/** Deletes the story and its photos (the database cascades). Returns the photos' blob paths to delete. */
export async function deleteStory(db: Db, id: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    const photos = await tx.select().from(photo).where(eq(photo.storyId, id))
    const [row] = await tx.delete(story).where(eq(story.id, id)).returning({ id: story.id })
    if (!row) throw new AppError(404, 'not_found')
    return photos.flatMap((p) => [p.blobPath, p.thumbPath])
  })
}

// ---------- login rate limit ----------

const WINDOW_MS = 15 * 60 * 1000
export const MAX_FAILED_LOGINS = 5

export async function tooManyFailures(db: Db, ip: string, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - WINDOW_MS)
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(loginAttempt)
    .where(and(eq(loginAttempt.ip, ip), gt(loginAttempt.at, since)))
  return (r?.n ?? 0) >= MAX_FAILED_LOGINS
}

export async function recordFailure(db: Db, ip: string, now = new Date()) {
  await db.insert(loginAttempt).values({ ip, at: now })
  await db.delete(loginAttempt).where(sql`${loginAttempt.at} < ${new Date(now.getTime() - WINDOW_MS)}`)
}

// ---------- import ----------

export async function importFamily(db: Db, data: FamilyFile, opts: { force?: boolean } = {}) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ n: sql<number>`count(*)::int` }).from(person)
    if ((existing?.n ?? 0) > 0) {
      if (!opts.force) throw new AppError(409, 'conflict', 'database is not empty; use --force to overwrite')
      await tx.delete(union)
      await tx.delete(person)
    }
    const people = Object.entries(data.people)
    for (let i = 0; i < people.length; i += 500)
      await tx.insert(person).values(
        people.slice(i, i + 500).map(([id, p]) => ({
          id,
          name: p.name,
          sex: p.sex,
          birthDate: p.birth,
          deathDate: p.death,
          occupation: p.job,
          note: p.note,
          x: p.x,
          y: p.y,
        })),
      )
    const unions = Object.entries(data.unions)
    if (unions.length) await tx.insert(union).values(unions.map(([id, u]) => ({ id, dateText: u.date })))
    const partners = unions.flatMap(([unionId, u]) => u.partners.map((personId) => ({ unionId, personId })))
    const children = unions.flatMap(([unionId, u]) => u.children.map((personId) => ({ unionId, personId })))
    if (partners.length) await tx.insert(unionPartner).values(partners)
    if (children.length) await tx.insert(unionChild).values(children)
    return {
      people: people.length,
      unions: unions.length,
      partners: partners.length,
      children: children.length,
    }
  })
}
