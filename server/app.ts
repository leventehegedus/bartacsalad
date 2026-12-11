import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { z } from 'zod'
import {
  acceptInviteInput,
  fieldsInput,
  INVITE_PARAM,
  inviteInput,
  roleInput,
  type Role,
  loginInput,
  personCreateInput,
  personPatchInput,
  personRefInput,
  photoPatchInput,
  photoRegisterInput,
  storyInput,
  storyPatchInput,
  uploadTokenInput,
  relativeInput,
  unionCreateInput,
  unionPatchInput,
} from '../shared/schemas.js'
import { vercelBlob, type BlobStore } from './blob.js'
import type { Db } from './db/client.js'
import type { Config } from './env.js'
import { AppError } from './errors.js'
import { resendMailer, noMailer, type Mailer } from './mail.js'
import * as repo from './repo.js'
import * as users from './users.js'
import { hu } from '../src/content/hu.js'
import { SESSION_COOKIE, SESSION_MAX_AGE, safeEqual, signSession, verifySession } from './session.js'

export type AppDeps = { db: Db; config: Config; blob?: BlobStore; mail?: Mailer }
/** Who is logged in. `id` is set for personal accounts, not for the shared viewer login. */
type Who = { user: string; role: Role; id?: string }
// '~' is never URL-encoded, so the signed cookie value survives encode/decode as is.
const USER_PREFIX = '~'
// Resend's shared test sender: delivers only to the Resend account's own address.
const DEFAULT_FROM = 'Barta Családfa <onboarding@resend.dev>'

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const json: unknown = await c.req.json().catch(() => undefined)
  const r = schema.safeParse(json)
  if (!r.success)
    throw new AppError(
      400,
      'invalid',
      r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    )
  return r.data
}

const clientIp = (c: Context) =>
  c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'unknown'

export function createApp({ db, config, blob = vercelBlob, mail }: AppDeps) {
  const app = new Hono().basePath('/api')
  const send =
    mail ??
    (config.RESEND_API_KEY ? resendMailer(config.RESEND_API_KEY, config.MAIL_FROM ?? DEFAULT_FROM) : noMailer)

  const startSession = (c: Context, subject: string) =>
    setCookie(c, SESSION_COOKIE, signSession(config.SESSION_SECRET, subject), {
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    })

  /** Resolves the session subject on every request, so role changes and removals apply at once. */
  const resolve = async (subject: string | null): Promise<Who | null> => {
    if (subject?.startsWith(USER_PREFIX)) {
      const u = await users.getUser(db, subject.slice(USER_PREFIX.length))
      return u && { user: u.email, role: u.role, id: u.id }
    }
    return subject === config.AUTH_USER ? { user: subject, role: 'viewer' } : null
  }
  const who = (c: Context) => c.get('who' as never) as Who

  app.onError((err, c) => {
    if (err instanceof AppError) return c.json({ error: err.code, message: err.message }, err.status)
    console.error(err)
    return c.json({ error: 'internal' }, 500)
  })

  // Reject cross-origin state changes. Requests without Origin (non-browser clients) rely on SameSite=Lax.
  app.use('*', async (c, next) => {
    const origin = c.req.header('origin')
    if (origin && STATE_CHANGING.has(c.req.method)) {
      const host = c.req.header('x-forwarded-host') ?? c.req.header('host')
      let originHost: string | null = null
      try {
        originHost = new URL(origin).host
      } catch {
        /* malformed origin is rejected below */
      }
      if (originHost !== host) throw new AppError(403, 'forbidden', 'origin mismatch')
    }
    await next()
  })

  app.post('/auth/login', async (c) => {
    const ip = clientIp(c)
    if (await repo.tooManyFailures(db, ip)) throw new AppError(429, 'rate_limited')
    const input = await body(c, loginInput)
    // The shared login only reads; personal accounts log in with their email.
    const shared = safeEqual(input.user, config.AUTH_USER) && safeEqual(input.password, config.AUTH_PASSWORD)
    const account = shared ? null : await users.checkLogin(db, input.user, input.password)
    if (!shared && !account) {
      await repo.recordFailure(db, ip)
      throw new AppError(401, 'unauthorized', 'bad credentials')
    }
    startSession(c, account ? USER_PREFIX + account.id : config.AUTH_USER)
    return c.json(
      account ? { user: account.email, role: account.role } : { user: config.AUTH_USER, role: 'viewer' },
    )
  })

  app.post('/auth/invite/accept', async (c) => {
    const ip = clientIp(c)
    if (await repo.tooManyFailures(db, ip)) throw new AppError(429, 'rate_limited')
    const input = await body(c, acceptInviteInput)
    const u = await users.acceptInvite(db, input.token, input.password).catch(async (e: unknown) => {
      if (e instanceof AppError && e.code === 'invite_invalid') await repo.recordFailure(db, ip)
      throw e
    })
    startSession(c, USER_PREFIX + u.id)
    return c.json({ user: u.email, role: u.role })
  })

  // Everything below needs a valid session.
  app.use('*', async (c, next) => {
    const w = await resolve(verifySession(config.SESSION_SECRET, getCookie(c, SESSION_COOKIE)))
    if (!w) throw new AppError(401, 'unauthorized')
    c.set('who' as never, w as never)
    await next()
  })

  // Only admins change anything (logging out excepted) or see the accounts.
  app.use('*', async (c, next) => {
    const changes = STATE_CHANGING.has(c.req.method) && c.req.path !== '/api/auth/logout'
    if ((changes || c.req.path.startsWith('/api/users')) && who(c).role !== 'admin')
      throw new AppError(403, 'forbidden', 'admin only')
    await next()
  })

  app.post('/auth/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true })
    return c.json({ ok: true })
  })
  app.get('/auth/me', (c) => c.json({ user: who(c).user, role: who(c).role }))

  // ---- accounts (admin only, see above) ----
  app.get('/users', async (c) => c.json(await users.listUsers(db)))

  app.post('/users', async (c) => {
    const input = await body(c, inviteInput)
    const u = await users.inviteUser(db, input.email, input.role)
    const base = config.APP_URL ?? c.req.header('origin') ?? new URL(c.req.url).origin
    const link = `${base.replace(/\/$/, '')}/?${INVITE_PARAM}=${u.token}`
    const sent = await send({
      to: u.email,
      subject: hu.invite.mailSubject,
      text: hu.invite.mailBody(u.email, hu.users.roles[u.role], link, users.INVITE_DAYS),
    }).catch((e: unknown) => {
      console.error('invite mail failed', e)
      return false
    })
    const user = { id: u.id, email: u.email, role: u.role, pending: true }
    return c.json(sent ? { user, sent } : { user, sent, link }, 201)
  })

  // Admins cannot demote or remove themselves, so there is always at least one admin.
  const notSelf = (c: Context) => {
    if (c.req.param('id') === who(c).id) throw new AppError(400, 'self', 'cannot change own account')
    return c.req.param('id')!
  }
  app.patch('/users/:id', async (c) => {
    const id = notSelf(c)
    await users.setRole(db, id, (await body(c, roleInput)).role)
    return c.json({ ok: true })
  })
  app.delete('/users/:id', async (c) => {
    await users.deleteUser(db, notSelf(c))
    return c.json({ ok: true })
  })

  app.get('/tree', async (c) => c.json(await repo.getTree(db)))

  app.post('/people', async (c) => c.json(await repo.createPerson(db, await body(c, personCreateInput)), 201))
  app.patch('/people/:id', async (c) =>
    c.json(await repo.updatePerson(db, c.req.param('id'), await body(c, personPatchInput))),
  )
  app.put('/people/:id/fields', async (c) =>
    c.json(await repo.setFields(db, c.req.param('id'), await body(c, fieldsInput))),
  )
  app.delete('/people/:id', async (c) => {
    const paths = await repo.deletePerson(db, c.req.param('id'))
    await blob.del(paths).catch((e) => console.error('blob cleanup failed', e))
    return c.json({ ok: true })
  })

  app.post('/people/:id/relatives', async (c) =>
    c.json(await repo.addRelative(db, c.req.param('id'), await body(c, relativeInput)), 201),
  )

  app.get('/export', async (c) => {
    c.header('content-disposition', 'attachment; filename="barta-csaladfa.json"')
    return c.json({ exportedAt: new Date().toISOString(), ...(await repo.getTree(db)) })
  })

  // ---- photos ----
  const photoPrefix = (personId: string) => `people/${personId}/`

  app.post('/photos/upload-token', async (c) => {
    const input = await body(c, uploadTokenInput)
    const ok = async (pathname: string) => {
      const m = /^people\/([^/]+)\/[\w.-]+$/.exec(pathname)
      if (!m?.[1]) return false
      const [p] = await repo.personExists(db, m[1])
      return !!p
    }
    if (!(await ok(input.payload.pathname))) throw new AppError(400, 'invalid', 'pathname not allowed')
    return c.json(await blob.uploadToken(c.req.raw, input as never, ok))
  })

  app.post('/people/:id/photos', async (c) => {
    const id = c.req.param('id')
    const input = await body(c, photoRegisterInput)
    for (const path of [input.blobPath, input.thumbPath]) {
      if (!path.startsWith(photoPrefix(id))) throw new AppError(400, 'invalid', 'blob path not allowed')
      if (!(await blob.exists(path))) throw new AppError(400, 'invalid', 'blob not found')
    }
    return c.json(await repo.addPhoto(db, id, input), 201)
  })

  app.patch('/photos/:id', async (c) =>
    c.json(await repo.updatePhoto(db, c.req.param('id'), await body(c, photoPatchInput))),
  )

  app.delete('/photos/:id', async (c) => {
    const paths = await repo.deletePhoto(db, c.req.param('id'))
    await blob.del(paths).catch((e) => console.error('blob cleanup failed', e))
    return c.json({ ok: true })
  })

  app.get('/photos/:id/file', async (c) => {
    const row = await repo.getPhotoRow(db, c.req.param('id'))
    const file = await blob.read(c.req.query('size') === 'thumb' ? row.thumbPath : row.blobPath)
    if (!file) throw new AppError(404, 'not_found')
    return new Response(file.stream, {
      // Paths carry a random suffix and never change, so the browser may keep them; never shared caches.
      headers: { 'content-type': file.contentType, 'cache-control': 'private, max-age=31536000, immutable' },
    })
  })

  // ---- stories ----
  app.post('/people/:id/stories', async (c) =>
    c.json(await repo.addStory(db, c.req.param('id'), await body(c, storyInput)), 201),
  )
  app.patch('/stories/:id', async (c) =>
    c.json(await repo.updateStory(db, c.req.param('id'), await body(c, storyPatchInput))),
  )
  app.delete('/stories/:id', async (c) => {
    const paths = await repo.deleteStory(db, c.req.param('id'))
    await blob.del(paths).catch((e) => console.error('blob cleanup failed', e))
    return c.json({ ok: true })
  })

  app.post('/unions', async (c) =>
    c.json({ id: await repo.createUnion(db, await body(c, unionCreateInput)) }, 201),
  )
  app.patch('/unions/:id', async (c) =>
    c.json(await repo.updateUnion(db, c.req.param('id'), await body(c, unionPatchInput))),
  )
  app.delete('/unions/:id', async (c) => {
    await repo.deleteUnion(db, c.req.param('id'))
    return c.json({ ok: true })
  })
  app.post('/unions/:id/partners', async (c) => {
    await repo.addPartner(db, c.req.param('id'), (await body(c, personRefInput)).personId)
    return c.json({ ok: true }, 201)
  })
  app.delete('/unions/:id/partners/:personId', async (c) => {
    await repo.removePartner(db, c.req.param('id'), c.req.param('personId'))
    return c.json({ ok: true })
  })
  app.post('/unions/:id/children', async (c) => {
    await repo.addChild(db, c.req.param('id'), (await body(c, personRefInput)).personId)
    return c.json({ ok: true }, 201)
  })
  app.delete('/unions/:id/children/:personId', async (c) => {
    await repo.removeChild(db, c.req.param('id'), c.req.param('personId'))
    return c.json({ ok: true })
  })

  return app
}
export type App = ReturnType<typeof createApp>
