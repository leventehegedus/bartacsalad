import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { sessionSchema, type Role } from '@shared/schemas'
import { api, ApiError } from '@/lib/api'

const okSchema = z.object({ ok: z.boolean() })

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      try {
        return await api('GET', '/auth/me', sessionSchema)
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
  })
}

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { user: string; password: string }) => api('POST', '/auth/login', sessionSchema, v),
    onSuccess: (d) => qc.setQueryData(['session'], d),
  })
}

export function useAcceptInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { token: string; password: string }) =>
      api('POST', '/auth/invite/accept', sessionSchema, v),
    onSuccess: (d) => qc.setQueryData(['session'], d),
  })
}

/** Role of the logged-in user; only admins may edit. */
export function useRole(): Role {
  return useSession().data?.role ?? 'viewer'
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api('POST', '/auth/logout', okSchema),
    onSuccess: () => {
      qc.setQueryData(['session'], null)
      qc.removeQueries({ queryKey: ['tree'] })
    },
  })
}
