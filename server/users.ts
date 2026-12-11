import { randomUUID } from 'node:crypto'
import { asc, eq } from 'drizzle-orm'
import type { Role } from '../shared/schemas.js'
import type { Db } from './db/client.js'
import { appUser } from './db/schema.js'
import { AppError } from './errors.js'
import { hashPassword, hashToken, newToken, verifyPassword } from './password.js'

export const INVITE_DAYS = 7

export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export async function listUsers(db: Db) {
  const rows = await db.select().from(appUser).orderBy(asc(appUser.email))
  return rows.map((u) => ({ id: u.id, email: u.email, role: u.role, pending: u.passwordHash === null }))
}

export async function getUser(db: Db, id: string) {
  const [u] = await db
    .select({ id: appUser.id, email: appUser.email, role: appUser.role })
    .from(appUser)
    .where(eq(appUser.id, id))
  return u ?? null
}

/** Creates the user, or renews the invite of one who has not set a password yet. Returns the raw token. */
export async function inviteUser(db: Db, emailIn: string, role: Role, now = new Date()) {
  const email = normalizeEmail(emailIn)
  const token = newToken()
  const invite = {
    inviteHash: hashToken(token),
    inviteExpiresAt: new Date(now.getTime() + INVITE_DAYS * 864e5),
  }
  const [existing] = await db.select().from(appUser).where(eq(appUser.email, email))
  if (existing?.passwordHash) throw new AppError(409, 'user_exists', 'user already has an account')
  const id = existing?.id ?? randomUUID()
  if (existing)
    await db
      .update(appUser)
      .set({ role, ...invite })
      .where(eq(appUser.id, id))
  else await db.insert(appUser).values({ id, email, role, ...invite })
  return { id, email, role, token }
}

/** Sets the password from a valid invite token; the token cannot be used again. */
export async function acceptInvite(db: Db, token: string, password: string, now = new Date()) {
  const [u] = await db
    .select()
    .from(appUser)
    .where(eq(appUser.inviteHash, hashToken(token)))
  if (!u?.inviteExpiresAt || u.inviteExpiresAt <= now) throw new AppError(400, 'invite_invalid')
  await db
    .update(appUser)
    .set({ passwordHash: await hashPassword(password), inviteHash: null, inviteExpiresAt: null })
    .where(eq(appUser.id, u.id))
  return { id: u.id, email: u.email, role: u.role }
}

/** The user for these credentials, or null. Takes the same time for unknown emails. */
export async function checkLogin(db: Db, emailIn: string, password: string) {
  const [u] = await db
    .select()
    .from(appUser)
    .where(eq(appUser.email, normalizeEmail(emailIn)))
  const ok = await verifyPassword(password, u?.passwordHash ?? null)
  return ok && u ? { id: u.id, email: u.email, role: u.role } : null
}

export async function setRole(db: Db, id: string, role: Role) {
  const r = await db.update(appUser).set({ role }).where(eq(appUser.id, id)).returning({ id: appUser.id })
  if (!r.length) throw new AppError(404, 'not_found')
}

export async function deleteUser(db: Db, id: string) {
  const r = await db.delete(appUser).where(eq(appUser.id, id)).returning({ id: appUser.id })
  if (!r.length) throw new AppError(404, 'not_found')
}
