import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { inviteResult, roleSchema, usersSchema, type Role } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { hu } from '@/content/hu'
import { api, ApiError } from '@/lib/api'
import { useSession } from '../auth/useSession'

const usersKey = ['users']
const ok = z.object({ ok: z.boolean() })
const selectClass = 'border-input bg-background h-9 rounded-ui border px-2 text-sm'

const errorText = (e: unknown) =>
  (e instanceof ApiError && (hu.users.errors as Record<string, string>)[e.code]) || hu.edit.failed

function RoleSelect({
  id,
  value,
  onChange,
  disabled,
  label,
}: {
  id: string
  value: Role
  onChange: (r: Role) => void
  disabled?: boolean
  label: string
}) {
  return (
    <select
      id={id}
      aria-label={label}
      className={selectClass}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(roleSchema.parse(e.target.value))}
    >
      {roleSchema.options.map((r) => (
        <option key={r} value={r}>
          {hu.users.roles[r]}
        </option>
      ))}
    </select>
  )
}

/** Admin-only: invite people by email and change or remove their access. */
export function UsersDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={hu.users.open} title={hu.users.open}>
          <Users aria-hidden />
          <span className="hidden sm:inline">{hu.users.open}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{hu.users.title}</DialogTitle>
          <DialogDescription>{hu.users.description}</DialogDescription>
        </DialogHeader>
        <UsersBody />
      </DialogContent>
    </Dialog>
  )
}

function UsersBody() {
  const qc = useQueryClient()
  const me = useSession().data?.user
  const list = useQuery({ queryKey: usersKey, queryFn: () => api('GET', '/users', usersSchema) })
  const refresh = () => qc.invalidateQueries({ queryKey: usersKey })
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('admin')
  const [confirming, setConfirming] = useState<string | null>(null)

  const invite = useMutation({
    mutationFn: (v: { email: string; role: Role }) => api('POST', '/users', inviteResult, v),
    onSuccess: () => {
      setEmail('')
      void refresh()
    },
  })
  const change = useMutation({
    mutationFn: (v: { id: string; role: Role }) => api('PATCH', `/users/${v.id}`, ok, { role: v.role }),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api('DELETE', `/users/${id}`, ok),
    onSettled: refresh,
  })
  const error = invite.error ?? change.error ?? remove.error

  return (
    <div className="flex flex-col gap-5">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          invite.mutate({ email, role })
        }}
      >
        <Label htmlFor="invite-email">{hu.users.email}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="invite-email"
            type="email"
            required
            className="min-w-0 flex-1"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <RoleSelect id="invite-role" label={hu.users.role} value={role} onChange={setRole} />
          <Button type="submit" disabled={invite.isPending}>
            {hu.users.invite}
          </Button>
        </div>
        {invite.data && <InviteOutcome email={invite.data.user.email} link={invite.data.link} />}
      </form>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {errorText(error)}
        </p>
      )}

      {list.isError && <p role="alert">{hu.users.loadError}</p>}
      {list.data?.length === 0 && <p className="text-muted-foreground text-sm">{hu.users.empty}</p>}
      <ul className="flex flex-col">
        {list.data?.map((u) => {
          const self = u.email === me
          return (
            <li key={u.id} className="flex flex-wrap items-center gap-2 border-b py-2">
              <span className="min-w-0 flex-1 break-all">
                {u.email}
                {self && <span className="text-muted-foreground"> ({hu.users.you})</span>}
                {u.pending && (
                  <span className="text-muted-foreground block text-xs italic">{hu.users.pending}</span>
                )}
              </span>
              <RoleSelect
                id={`role-${u.id}`}
                label={`${hu.users.role}: ${u.email}`}
                value={u.role}
                disabled={self || change.isPending}
                onChange={(r) => change.mutate({ id: u.id, role: r })}
              />
              {u.pending && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={invite.isPending}
                  onClick={() => invite.mutate({ email: u.email, role: u.role })}
                >
                  {hu.users.resend}
                </Button>
              )}
              {!self &&
                (confirming === u.id ? (
                  <span className="flex w-full flex-wrap items-center gap-2 text-sm">
                    {hu.users.removeConfirm(u.email)}
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setConfirming(null)
                        remove.mutate(u.id)
                      }}
                    >
                      {hu.users.remove}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setConfirming(null)}>
                      {hu.panel.cancel}
                    </Button>
                  </span>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`${hu.users.remove}: ${u.email}`}
                    onClick={() => setConfirming(u.id)}
                  >
                    {hu.users.remove}
                  </Button>
                ))}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function InviteOutcome({ email, link }: { email: string; link?: string }) {
  const [copied, setCopied] = useState(false)
  if (!link)
    return (
      <p role="status" className="text-sm">
        {hu.users.sent(email)}
      </p>
    )
  return (
    <div role="status" className="flex flex-col gap-1 text-sm">
      <p>{hu.users.notSent}</p>
      <div className="flex gap-2">
        <Input readOnly value={link} aria-label={hu.users.copy} onFocus={(e) => e.target.select()} />
        <Button
          type="button"
          variant="outline"
          onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}
        >
          {copied ? hu.users.copied : hu.users.copy}
        </Button>
      </div>
    </div>
  )
}
