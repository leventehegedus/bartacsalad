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
    <main className="paper-sky flex min-h-svh flex-col items-center justify-center gap-8 p-4">
      <div className="text-center">
        <h1 className="text-5xl sm:text-7xl">
          {hu.appNameLead} <span className="accent-word">{hu.appNameAccent}</span>
        </h1>
        <p className="text-muted-foreground mt-3 text-lg">{hu.tagline}</p>
      </div>
      <Card className="w-full max-w-sm rounded-3xl shadow-lg">
        <CardHeader>
          <CardTitle className="font-serif text-2xl">{hu.login.title}</CardTitle>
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
    </main>
  )
}
