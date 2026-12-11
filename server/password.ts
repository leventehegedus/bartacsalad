import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const KEY_LEN = 64

/** Stored as "scrypt$<salt>$<key>" (base64url), so the scheme can change later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, KEY_LEN)
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [scheme, salt, key] = stored?.split('$') ?? []
  if (scheme !== 'scrypt' || !salt || !key) {
    // Same work as a real check, so an unknown email takes as long as a wrong password.
    await scrypt(password, Buffer.alloc(16), KEY_LEN)
    return false
  }
  const expected = Buffer.from(key, 'base64url')
  const given = await scrypt(password, Buffer.from(salt, 'base64url'), expected.length)
  return timingSafeEqual(given, expected)
}

/** A random single-use token for links; only its hash is stored. */
export const newToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url')
