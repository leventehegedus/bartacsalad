import { z } from 'zod'

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_USER: z.string().min(1),
  AUTH_PASSWORD: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
})
export type Config = z.infer<typeof envSchema>

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => envSchema.parse(env)
