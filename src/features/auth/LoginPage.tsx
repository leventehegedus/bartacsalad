import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { hu } from '@/content/hu'
import { ApiError } from '@/lib/api'
import { useLogin } from './useSession'

export function LoginPage() {
  const login = useLogin()
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const err = login.error
  const message = !err
    ? null
    : err instanceof ApiError && err.status === 401
      ? hu.login.wrong
      : err instanceof ApiError && err.status === 429
        ? hu.login.tooMany
        : hu.login.failed

  return (
    <main className="dark bg-background text-foreground flex min-h-svh flex-col">
      <header className="flex h-16 items-center border-b px-6 sm:px-12">
        <span className="font-heading text-lg font-medium uppercase">{hu.appName}</span>
      </header>
      <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-12 sm:px-12 md:grid-cols-[1.2fr_1fr]">
        <div>
          <h1 className="display text-5xl sm:text-7xl lg:text-[5.8rem]">
            {hu.appNameLead}
            <br />
            <span className="accent-word">{hu.appNameAccent}.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed md:text-lg">{hu.tagline}</p>
        </div>
        <Card className="crosshair w-full max-w-md justify-self-end rounded-none bg-[#fbf3e9] text-[#17255a] shadow-none ring-0 [--background:#fbf3e9] [--border:rgb(23_37_90/0.3)] [--card-foreground:#17255a] [--foreground:#17255a] [--input:rgb(23_37_90/0.4)] [--muted-foreground:#4e5476] [--destructive:#bd1e1e] [--ring:#18206f]">
          <CardHeader>
            <CardTitle className="label-mono">{hu.login.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                login.mutate({ user, password })
              }}
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="user">{hu.login.user}</Label>
                <Input
                  id="user"
                  autoComplete="username"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">{hu.login.password}</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {message && (
                <p role="alert" className="text-destructive text-sm">
                  {message}
                </p>
              )}
              <Button type="submit" disabled={login.isPending}>
                {hu.login.submit}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
