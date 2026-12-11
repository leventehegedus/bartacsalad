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
    const open = ['/api/auth/login', '/api/auth/invite/accept']
    const routes = app.routes.filter((r) => r.method !== 'ALL' && !open.includes(r.path))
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

describe('roles and invites', () => {
  const login = (app: Awaited<ReturnType<typeof testApp>>['app'], user: string, password: string) =>
    app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user, password }),
    })
  const cookieOf = (r: Response) => r.headers.get('set-cookie')!.split(';')[0]!

  it('the shared login is a read-only viewer', async () => {
    const { call, viewerCookie } = await testApp()
    const me = await call('GET', '/auth/me', undefined, { cookie: viewerCookie })
    expect(await json(me)).toEqual({ user: config.AUTH_USER, role: 'viewer' })
    expect((await call('GET', '/tree', undefined, { cookie: viewerCookie })).status).toBe(200)
    expect((await call('GET', '/export', undefined, { cookie: viewerCookie })).status).toBe(200)
    expect((await call('POST', '/people', {}, { cookie: viewerCookie })).status).toBe(403)
    expect((await call('GET', '/users', undefined, { cookie: viewerCookie })).status).toBe(403)
    expect((await call('POST', '/auth/logout', undefined, { cookie: viewerCookie })).status).toBe(200)
  })

  it('every state-changing route is admin only', async () => {
    const { app, viewerCookie } = await testApp()
    const open = ['/api/auth/login', '/api/auth/invite/accept', '/api/auth/logout']
    const routes = app.routes.filter(
      (r) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method) && !open.includes(r.path),
    )
    expect(routes.length).toBeGreaterThan(10)
    for (const r of routes) {
      const res = await app.request(r.path.replace(/:\w+/g, 'x'), {
        method: r.method,
        headers: { cookie: viewerCookie, 'content-type': 'application/json' },
        body: '{}',
      })
      expect(res.status, `${r.method} ${r.path}`).toBe(403)
    }
  })

  it('invites by email; the link sets a password once, then email login works', async () => {
    const { app, call, mails } = await testApp()
    const r = await call(
      'POST',
      '/users',
      { email: ' Anna@Example.com ', role: 'admin' },
      { origin: 'http://localhost', host: 'localhost' },
    )
    expect(r.status).toBe(201)
    const out = await json<{ user: { email: string; pending: boolean }; sent: boolean; link?: string }>(r)
    expect(out).toMatchObject({ user: { email: 'anna@example.com', pending: true }, sent: true })
    expect(out.link).toBeUndefined() // the token only travels by email
    expect(mails).toHaveLength(1)
    expect(mails[0]!.to).toBe('anna@example.com')
    const token = /meghivo=([\w-]+)/.exec(mails[0]!.text)![1]!
    expect(mails[0]!.text).toContain(`http://localhost/?meghivo=${token}`)

    const accept = (password: string) =>
      app.request('/api/auth/invite/accept', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
    expect((await accept('short')).status).toBe(400)
    const ok = await accept('a-long-password')
    expect(ok.status).toBe(200)
    expect(await json(ok)).toEqual({ user: 'anna@example.com', role: 'admin' })
    expect((await call('POST', '/people', {}, { cookie: cookieOf(ok) })).status).toBe(201)
    expect((await accept('a-long-password')).status).toBe(400) // single use

    expect((await login(app, 'anna@example.com', 'wrong-password')).status).toBe(401)
    const again = await login(app, 'ANNA@example.com', 'a-long-password')
    expect(again.status).toBe(200)
    expect(await json(again)).toEqual({ user: 'anna@example.com', role: 'admin' })
    // an account with a password cannot be invited again
    expect((await call('POST', '/users', { email: 'anna@example.com', role: 'viewer' })).status).toBe(409)
  })

  it('returns the link when no email could be sent; expired invites are refused', async () => {
    const { call, setMailWorks, db } = await testApp()
    setMailWorks(false)
    const out = await json<{ sent: boolean; link: string }>(
      await call('POST', '/users', { email: 'bela@example.com', role: 'viewer' }),
    )
    expect(out.sent).toBe(false)
    const token = new URL(out.link).searchParams.get('meghivo')!
    const { acceptInvite } = await import('./users.js')
    await expect(
      acceptInvite(db, token, 'a-long-password', new Date(Date.now() + 8 * 864e5)),
    ).rejects.toMatchObject({
      code: 'invite_invalid',
    })
  })

  it('role changes and removal apply to live sessions; admins cannot change themselves', async () => {
    const { call } = await testApp()
    const out = await json<{ user: { id: string }; link?: string }>(
      await call('POST', '/users', { email: 'cili@example.com', role: 'admin' }),
    )
    const id = out.user.id
    const list = await json<{ email: string; role: string; pending: boolean }[]>(await call('GET', '/users'))
    expect(list.map((u) => u.email)).toEqual(['admin@example.com', 'cili@example.com'])
    const session = `session=${signSession(config.SESSION_SECRET, `~${id}`)}`
    expect((await call('POST', '/people', {}, { cookie: session })).status).toBe(201)
    expect((await call('PATCH', `/users/${id}`, { role: 'viewer' })).status).toBe(200)
    expect((await call('POST', '/people', {}, { cookie: session })).status).toBe(403)
    expect((await call('DELETE', `/users/${id}`)).status).toBe(200)
    expect((await call('GET', '/tree', undefined, { cookie: session })).status).toBe(401)
    expect((await call('PATCH', '/users/admin-1', { role: 'viewer' })).status).toBe(400)
    expect((await call('DELETE', '/users/admin-1')).status).toBe(400)
    expect((await call('POST', '/users', { email: 'not-an-email', role: 'admin' })).status).toBe(400)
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
  it('tags people on a photo, the owner included; it shows in the tree with the tags', async () => {
    const { call, me, reg } = await setup()
    const sis = (await json<Person>(await call('POST', '/people', { name: 'Nővér' }))).id
    const ph = await json<Ph>(await call('POST', `/people/${me}/photos`, reg))
    expect((await call('PATCH', `/photos/${ph.id}`, { people: ['nobody'] })).status).toBe(404)
    const tagged = await json<Ph & { people: string[] }>(
      await call('PATCH', `/photos/${ph.id}`, { people: [sis, me, sis] }),
    )
    expect(tagged.people).toEqual([sis, me]) // the owner is in it only when tagged
    expect(
      (await json<Ph & { people: string[] }>(await call('PATCH', `/photos/${ph.id}`, { year: 2000 }))).people,
    ).toEqual([sis, me])
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.photos).toMatchObject([{ id: ph.id, people: [sis, me], storyId: null }])
  })
  it('attaches photos to a story of the same person; deleting the story deletes them', async () => {
    const { call, me, reg, deleted } = await setup()
    const other = (await json<Person>(await call('POST', '/people', { name: 'Más' }))).id
    const st = await json<{ id: string }>(await call('POST', `/people/${other}/stories`, { title: 'Másé' }))
    expect((await call('POST', `/people/${me}/photos`, { ...reg, storyId: st.id })).status).toBe(400)
    const mine = await json<{ id: string }>(
      await call('POST', `/people/${me}/stories`, { title: 'Enyém', year: 1975 }),
    )
    const ph = await json<Ph & { storyId: string; year: number | null }>(
      await call('POST', `/people/${me}/photos`, { ...reg, year: 1990, storyId: mine.id }),
    )
    expect(ph).toMatchObject({ storyId: mine.id, year: 1975 }) // takes the story's year
    const yearOf = async () => (await json<Tree>(await call('GET', '/tree'))).photos[0]?.year
    await call('PATCH', `/photos/${ph.id}`, { year: 2000 })
    expect(await yearOf()).toBe(1975)
    await call('PATCH', `/stories/${mine.id}`, { year: 1980, month: null, day: null })
    expect(await yearOf()).toBe(1980)
    expect((await call('PATCH', `/people/${me}`, { profilePhotoId: ph.id, version: 1 })).status).toBe(200)
    expect((await call('DELETE', `/stories/${mine.id}`)).status).toBe(200)
    expect(deleted).toEqual([[reg.blobPath, reg.thumbPath]])
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.photos).toEqual([])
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

describe('stories', () => {
  type St = { id: string; title: string; year: number | null; text: string }
  it('adds, lists by date, edits and deletes stories; viewers cannot write', async () => {
    const { call, viewerCookie } = await testApp()
    const me = (await json<Person>(await call('POST', '/people', { name: 'Mesélő' }))).id
    const url = `/people/${me}/stories`
    expect((await call('POST', url, { title: '   ' })).status).toBe(400)
    expect((await call('POST', url, { title: 'x', year: 1700 })).status).toBe(400)
    expect((await call('POST', url, { title: 'x', year: 1980, month: 2, day: 30 })).status).toBe(400)
    expect((await call('POST', url, { title: 'x', day: 3 })).status).toBe(400)
    expect((await call('POST', '/people/nobody/stories', { title: 'x' })).status).toBe(404)
    const late = await json<St>(
      await call('POST', url, { title: 'Később', text: 'Hosszú leírás', year: 1980, month: 6, day: 12 }),
    )
    expect(late).toMatchObject({ title: 'Később', text: 'Hosszú leírás', year: 1980, month: 6, day: 12 })
    await call('POST', url, { title: 'Év nélkül' })
    await call('POST', url, { title: 'Korábban', year: 1950 })
    await call('POST', url, { title: 'Ugyanaz az év, korábbi hónap', year: 1980, month: 1 })
    await call('POST', url, { title: '1980, csak év', year: 1980 })
    const order = async () => (await json<Tree>(await call('GET', '/tree'))).stories.map((s) => s.title)
    expect(await order()).toEqual([
      'Korábban',
      '1980, csak év',
      'Ugyanaz az év, korábbi hónap',
      'Később',
      'Év nélkül',
    ])
    expect((await call('PATCH', `/stories/${late.id}`, { year: 1981 })).status).toBe(400)
    const edited = await json<St>(
      await call('PATCH', `/stories/${late.id}`, { year: null, month: null, day: null, title: 'Átírva' }),
    )
    expect(edited).toMatchObject({ year: null, title: 'Átírva', text: 'Hosszú leírás' })
    expect((await call('DELETE', `/stories/${late.id}`, undefined, { cookie: viewerCookie })).status).toBe(
      403,
    )
    expect((await call('DELETE', `/stories/${late.id}`)).status).toBe(200)
    expect((await call('DELETE', `/stories/${late.id}`)).status).toBe(404)
    await call('DELETE', `/people/${me}`)
    expect(await order()).toEqual([])
  })
  it('tags other people, ignores the owner, drops tags when a tagged person is deleted', async () => {
    const { call } = await testApp()
    const add = async (name: string) => (await json<Person>(await call('POST', '/people', { name }))).id
    const [me, sis, bro] = [await add('Mesélő'), await add('Nővér'), await add('Öcs')]
    const url = `/people/${me}/stories`
    expect((await call('POST', url, { title: 'x', people: ['nobody'] })).status).toBe(404)
    const st = await json<St & { people: string[] }>(
      await call('POST', url, { title: 'Közös nyár', people: [sis, sis, me] }),
    )
    expect(st.people).toEqual([sis])
    const moved = await json<St & { people: string[] }>(
      await call('PATCH', `/stories/${st.id}`, { people: [bro] }),
    )
    expect(moved.people).toEqual([bro])
    expect(
      (await json<St & { people: string[] }>(await call('PATCH', `/stories/${st.id}`, { title: 'Új cím' })))
        .people,
    ).toEqual([bro])
    await call('DELETE', `/people/${bro}`)
    const tree = await json<Tree>(await call('GET', '/tree'))
    expect(tree.stories).toMatchObject([{ id: st.id, personId: me, people: [] }])
  })
})
