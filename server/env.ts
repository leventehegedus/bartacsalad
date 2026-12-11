import { z } from 'zod'

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_USER: z.string().min(1),
  AUTH_PASSWORD: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  // Invite emails. Without RESEND_API_KEY the admin gets the invite link to send by hand.
  RESEND_API_KEY: z.string().min(1).optional(),
  /** Sender, e.g. "Barta Családfa <csaladfa@example.com>" on a domain verified in Resend. */
  MAIL_FROM: z.string().min(1).optional(),
  /** Base URL for invite links, e.g. https://example.vercel.app. Defaults to the request's origin. */
  APP_URL: z.url().optional(),
})
export type Config = z.infer<typeof envSchema>

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => envSchema.parse(env)
