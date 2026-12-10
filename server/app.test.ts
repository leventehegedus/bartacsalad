import { describe, expect, it } from 'vitest'
import type { Person, Tree } from '../shared/schemas.js'
import { importFamily } from './repo.js'
import { parseFamilyFile } from '../src/lib/import.js'
import { config, testApp } from './test-utils.js'
import { SESSION_MAX_AGE, signSession, verifySession } from './session.js'

const json = async <T>(r: Response) => (await r.json()) as T

describe('session', () => {
  const s = config.SESSION_SECRET
  it('signs and verifies', () => {
    expect(verifySession(s, signSession(s, 'barta'))).toBe('barta')
  })
  it('rejects tampering, wrong secret and expiry', () => {
    const t = signSession(s, 'barta')
    expect(verifySession(s, t.replace('barta', 'admin'))).toBeNull()
    expect(verifySession('y'.repeat(40), t)).toBeNull()
    expect(verifySession(s, t, Date.now() + (SESSION_MAX_AGE + 5) * 1000)).toBeNull()
    expect(verifySession(s, undefined)).toBeNull()
    expect(verifySession(s, 'garbage')).toBeNull()
  })
})

describe('auth', () => {
  it('every route except login returns 401 without a session', async () => {
    const { app } = await testApp()
    const routes = app.routes.filter((r) => r.method !== 'ALL' && r.path !== '/api/auth/login')
    expect(routes.length).toBeGreaterThan(10)
    for (const r of routes) {
      const res = await app.request(r.path.replace(/:\w+/g, 'x'), { method: r.method })
      expect(res.status, `${r.method} ${r.path}`).toBe(401)
    }
  })
  it('logs in, sets a hardened cookie, and rate-limits failures', async () => {
    const { app } = await testApp()
    const login = (password: string) =>
      app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
        body: JSON.stringify({ user: config.AUTH_USER, password }),
      })
    for (let i = 0; i < 5; i++) expect((await login('wrong')).status).toBe(401)
    expect((await login(config.AUTH_PASSWORD)).status).toBe(429)
    const ok = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '9.9.9.9' },
      body: JSON.stringify({ user: config.AUTH_USER, password: config.AUTH_PASSWORD }),
    })
    expect(ok.status).toBe(200)
    const cookie = ok.headers.get('set-cookie')!
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Secure/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).toContain(`Max-Age=${SESSION_MAX_AGE}`)
  })
  it('rejects a mismatching Origin on state changes', async () => {
    const { call } = await testApp()
    const bad = await call('POST', '/people', {}, { origin: 'https://evil.example', host: 'app.example' })
    expect(bad.status).toBe(403)
    const good = await call('POST', '/people', {}, { origin: 'https://app.example', host: 'app.example' })
    expect(good.status).toBe(201)
  })
})

describe('people and versions', () => {
  it('creates, patches, and returns 409 on a stale version', async () => {
    const { call } = await testApp()
    const p = await json<Person>(
      await call('POST', '/people', { name: 'Teszt Elek', birthDate: '197?.??.??' }),
    )
    expect(p.birthDate).toBe('197?.??.??')
    const patched = await call('PATCH', `/people/${p.id}`, { name: 'Új', version: p.version })
    expect(patched.status).toBe(200)
    const stale = await call('PATCH', `/people/${p.id}`, { name: 'Régi', version: p.version })
    expect(stale.status).toBe(409)
    expect((await call('PATCH', '/people/nope', { version: 1 })).status).toBe(404)
  })
  it('rejects invalid input', async () => {
    const { call } = await testApp()
    expect((await call('POST', '/people', { sex: 'x' })).status).toBe(400)
    expect((await call('PATCH', '/people/a', { name: 'x' })).status).toBe(400)
  })
  it('replaces custom fields and bumps the version', async () => {
    const { call } = await testApp()
    const p = await json<Person>(await call('POST', '/people', { name: 'A' }))
    const res = await call('PUT', `/people/${p.id}/fields`, {
      version: p.version,
      fields: [{ label: 'Becenév', value: 'Eli' }],
    })
    expect(res.status).toBe(200)
    expect((await call('PUT', `/people/${p.id}/fields`, { version: p.version, fields: [] })).status).toBe(409)
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.fields).toHaveLength(1)
    expect(tree.people[0]?.version).toBe(2)
  })
})

describe('unions and links', () => {
  async function setup() {
    const t = await testApp()
    const mk = async (name: string) => (await json<Person>(await t.call('POST', '/people', { name }))).id
    return { ...t, mk }
  }
  it('builds a family and enforces link rules over HTTP', async () => {
    const { call, mk } = await setup()
    const [a, b, c, d, x] = [await mk('A'), await mk('B'), await mk('C'), await mk('D'), await mk('X')]
    const u = (await json<{ id: string }>(await call('POST', '/unions', { partners: [a, b], children: [c] })))
      .id
    expect((await call('POST', `/unions/${u}/partners`, { personId: x })).status).toBe(422) // third parent
    const u2 = (await json<{ id: string }>(await call('POST', '/unions', { partners: [c, d] }))).id
    expect((await call('POST', `/unions/${u2}/children`, { personId: a })).status).toBe(422) // cycle
    const u3 = (await json<{ id: string }>(await call('POST', '/unions', { partners: [x] }))).id
    const r = await call('POST', `/unions/${u3}/children`, { personId: c }) // second parent union
    expect(r.status).toBe(422)
    expect((await json<{ error: string }>(r)).error).toBe('second_parent_union')
    expect((await call('POST', `/unions/${u2}/children`, { personId: x })).status).toBe(201)
  })
  it('union date uses versions too', async () => {
    const { call, mk } = await setup()
    const u = (
      await json<{ id: string }>(
        await call('POST', '/unions', { partners: [await mk('A')], dateText: 'első házasság' }),
      )
    ).id
    expect(
      (await call('PATCH', `/unions/${u}`, { dateText: '1994.07.16 - 2003.05.09', version: 1 })).status,
    ).toBe(200)
    expect((await call('PATCH', `/unions/${u}`, { dateText: 'x', version: 1 })).status).toBe(409)
  })
  it('deleting a person removes links, empty unions, and reports blobs', async () => {
    const { call, mk, db, deleted } = await setup()
    const [a, c] = [await mk('A'), await mk('C')]
    await call('POST', '/unions', { partners: [a], children: [c] })
    const { photo } = await import('./db/schema.js')
    await db.insert(photo).values({
      id: 'ph1',
      personId: a,
      blobPath: 'a/full.jpg',
      thumbPath: 'a/thumb.jpg',
      width: 1,
      height: 1,
    })
    expect((await call('DELETE', `/people/${a}`)).status).toBe(200)
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.people.map((p) => p.id)).toEqual([c])
    expect(tree.unions).toEqual([])
    expect(deleted).toEqual([['a/full.jpg', 'a/thumb.jpg']])
  })
})

describe('import', () => {
  const file = parseFamilyFile({
    people: { a: { name: 'A', sex: 'm' }, b: { name: 'B', sex: 'f' }, c: { name: 'C', birth: '1983' } },
    unions: { u1: { partners: ['a', 'b'], date: '1994.07.16 - 2003.05.09', children: ['c'] } },
  })
  it('imports in one go, refuses a non-empty db without force', async () => {
    const { db, call } = await testApp()
    expect(await importFamily(db, file)).toEqual({ people: 3, unions: 1, partners: 2, children: 1 })
    await expect(importFamily(db, file)).rejects.toMatchObject({ status: 409 })
    expect(await importFamily(db, file, { force: true })).toMatchObject({ people: 3 })
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.unions[0]?.children).toEqual(['c'])
    expect(tree.people.find((p) => p.id === 'c')?.birthDate).toBe('1983')
  })
})

describe('relatives', () => {
  async function setup() {
    const t = await testApp()
    const me = (await json<Person>(await t.call('POST', '/people', { name: 'Én', sex: 'm' }))).id
    const add = (id: string, body: object) => t.call('POST', `/people/${id}/relatives`, body)
    return { ...t, me, add }
  }
  type Rel = {
    personId: string
    unionId: string
    createdPerson: boolean
    createdUnion: boolean
    mergedFrom?: unknown
  }
  it('adds father, mother, sibling, partner and child', async () => {
    const { me, add, call } = await setup()
    const f = await json<Rel>(await add(me, { type: 'father' }))
    expect(f).toMatchObject({ createdPerson: true, createdUnion: true })
    const m = await json<Rel>(await add(me, { type: 'mother', person: { name: 'Anya' } }))
    expect(m).toMatchObject({ createdUnion: false, unionId: f.unionId })
    expect((await add(me, { type: 'father' })).status).toBe(422) // third parent
    expect((await add(me, { type: 'sibling' })).status).toBe(201)
    const p = await json<Rel>(await add(me, { type: 'partner' }))
    const c = await json<Rel>(await add(me, { type: 'child' }))
    expect(c.unionId).toBe(p.unionId)
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.people).toHaveLength(6)
    expect(tree.people.find((x) => x.id === f.personId)?.sex).toBe('m')
    expect(tree.people.find((x) => x.id === p.personId)?.sex).toBe('f')
  })
  it('sibling needs parents; links existing people; refuses cycles', async () => {
    const { me, add, call } = await setup()
    expect(await json<{ error: string }>(await add(me, { type: 'sibling' }))).toMatchObject({
      error: 'no_parents',
    })
    const other = (await json<Person>(await call('POST', '/people', { name: 'Más' }))).id
    const r = await json<Rel>(await add(me, { type: 'child', existingId: other }))
    expect(r.createdPerson).toBe(false)
    expect((await add(other, { type: 'child', existingId: me })).status).toBe(422) // cycle
    expect((await add(me, { type: 'partner', existingId: me })).status).toBe(422) // self
    expect((await add(me, { type: 'partner', person: {}, existingId: other })).status).toBe(400)
  })
  it("adding the second parent who is already the first parent's partner reuses that couple; undo data returned", async () => {
    const { me, add, call } = await setup()
    const mom = (await json<Rel>(await add(me, { type: 'mother' }))).personId
    const spouse = (await json<Person>(await call('POST', '/people', { name: 'Férj' }))).id
    await json<{ id: string }>(
      await call('POST', '/unions', { partners: [mom, spouse], children: [], dateText: '1960' }),
    )
    const couple = (await json<Tree>(await call('GET', '/tree'))).unions.find((u) => u.partners.length === 2)!
    const r = await json<Rel>(await add(me, { type: 'father', existingId: spouse }))
    expect(r.unionId).toBe(couple.id)
    expect(r.mergedFrom).toEqual({ partners: [mom], children: [me], dateText: '' })
    const tree = await json<Tree>(await call('GET', '/tree'))
    const pairs = tree.unions.filter((u) => u.partners.includes(mom) && u.partners.includes(spouse))
    expect(pairs).toHaveLength(1)
    expect(pairs[0]!.children).toEqual([me])
    expect(tree.unions.filter((u) => u.partners.includes(mom))).toHaveLength(1)
    // a second marriage of the same couple is refused, and so is marrying one's own parent
    expect(
      await json<{ error: string }>(
        await call('POST', '/unions', { partners: [mom, spouse], children: [], dateText: '' }),
      ),
    ).toMatchObject({ error: 'duplicate' })
    expect(await json<{ error: string }>(await add(me, { type: 'partner', existingId: mom }))).toMatchObject({
      error: 'kin',
    })
  })
  it('exports everything', async () => {
    const { call, me } = await setup()
    const res = await call('GET', '/export')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    expect((await json<Tree>(res)).people[0]?.id).toBe(me)
  })
})

describe('photos', () => {
  async function setup() {
    const t = await testApp()
    const me = (await json<Person>(await t.call('POST', '/people', { name: 'Fotós' }))).id
    const full = `people/${me}/a-full.jpg`
    const thumb = `people/${me}/a-thumb.jpg`
    t.mem.put(full, new Uint8Array([1, 2, 3]), 'image/jpeg')
    t.mem.put(thumb, new Uint8Array([4]), 'image/jpeg')
    const reg = {
      blobPath: full,
      thumbPath: thumb,
      width: 10,
      height: 10,
      year: 1990,
      description: 'Nyaralás',
    }
    return { ...t, me, reg }
  }
  type Ph = { id: string; year: number | null }
  it('registers only existing blobs under the person prefix', async () => {
    const { call, me, reg } = await setup()
    expect(
      (await call('POST', `/people/${me}/photos`, { ...reg, blobPath: 'people/other/x.jpg' })).status,
    ).toBe(400)
    expect(
      (await call('POST', `/people/${me}/photos`, { ...reg, blobPath: `people/${me}/missing.jpg` })).status,
    ).toBe(400)
    expect((await call('POST', `/people/${me}/photos`, { ...reg, year: 1700 })).status).toBe(400)
    expect((await call('POST', `/people/${me}/photos`, reg)).status).toBe(201)
  })
  it('streams the file privately, edits, sets profile photo, deletes blobs', async () => {
    const { call, me, reg, deleted } = await setup()
    const ph = await json<Ph>(await call('POST', `/people/${me}/photos`, reg))
    const file = await call('GET', `/photos/${ph.id}/file?size=thumb`)
    expect(file.headers.get('cache-control')).toMatch(/^private/)
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array([4]))
    expect((await json<Ph>(await call('PATCH', `/photos/${ph.id}`, { year: null }))).year).toBeNull()
    const other = await json<Person>(await call('POST', '/people', { name: 'Más' }))
    expect((await call('PATCH', `/people/${other.id}`, { profilePhotoId: ph.id, version: 1 })).status).toBe(
      400,
    )
    expect((await call('PATCH', `/people/${me}`, { profilePhotoId: ph.id, version: 1 })).status).toBe(200)
    expect((await call('DELETE', `/photos/${ph.id}`)).status).toBe(200)
    expect(deleted).toEqual([[reg.blobPath, reg.thumbPath]])
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.people.find((p) => p.id === me)?.profilePhotoId).toBeNull()
  })
  it('only issues upload tokens for paths of existing people', async () => {
    const { call, me } = await setup()
    const ev = (pathname: string) => ({
      type: 'blob.generate-client-token',
      payload: { pathname, clientPayload: null, multipart: false },
    })
    expect((await call('POST', '/photos/upload-token', ev(`people/${me}/x.jpg`))).status).toBe(200)
    expect((await call('POST', '/photos/upload-token', ev('people/nobody/x.jpg'))).status).toBe(400)
    expect((await call('POST', '/photos/upload-token', ev(`people/${me}/../x.jpg`))).status).toBe(400)
    expect(
      (await call('POST', '/photos/upload-token', { type: 'blob.upload-completed', payload: {} })).status,
    ).toBe(400)
  })
})
