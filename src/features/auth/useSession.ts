import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api, ApiError } from '@/lib/api'

const userSchema = z.object({ user: z.string() })
const okSchema = z.object({ ok: z.boolean() })

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      try {
        return (await api('GET', '/auth/me', userSchema)).user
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
    mutationFn: (v: { user: string; password: string }) => api('POST', '/auth/login', userSchema, v),
    onSuccess: (d) => qc.setQueryData(['session'], d.user),
  })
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
