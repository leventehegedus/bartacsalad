import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = 'session'
export const SESSION_DAYS = 30
export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 3600

const mac = (secret: string, payload: string) =>
  createHmac('sha256', secret).update(payload).digest('base64url')

/** Token = "<user>.<expiryMs>.<hmac>". User names containing '.' are encoded. */
export function signSession(secret: string, user: string, now = Date.now()): string {
  const payload = `${encodeURIComponent(user)}.${now + SESSION_MAX_AGE * 1000}`
  return `${payload}.${mac(secret, payload)}`
}

export function verifySession(secret: string, token: string | undefined, now = Date.now()): string | null {
  if (!token) return null
  const i = token.lastIndexOf('.')
  if (i < 0) return null
  const payload = token.slice(0, i)
  const given = Buffer.from(token.slice(i + 1))
  const expected = Buffer.from(mac(secret, payload))
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  const [user, exp] = payload.split('.')
  if (!user || !exp || Number(exp) <= now) return null
  return decodeURIComponent(user)
}

/** Constant-time string compare (hashes first so lengths do not leak). */
export function safeEqual(a: string, b: string): boolean {
  const h = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(h(a), h(b))
}
