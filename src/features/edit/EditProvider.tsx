import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { hu } from '@/content/hu'
import { ApiError } from '@/lib/api'
import { UndoStack } from '@/lib/history'
import { createOps, treeKey, type Ops } from './ops'

type Status =
  | { kind: 'idle' | 'saving' | 'saved' }
  | { kind: 'error'; message: string; conflict: boolean; retry: () => void }

type EditApi = {
  ops: Ops
  /** Queue an edit. Resolves to the op's value, or undefined if it failed (the failure is shown and retryable). */
  run: <T = void>(
    op: () => Promise<{ result?: T; undo?: () => Promise<void> } | (() => Promise<void>) | void>,
  ) => Promise<T | undefined>
  undo: () => void
  canUndo: boolean
  status: Status
  reload: () => void
  /** Admins only; viewers see everything read-only (the API refuses their changes too). */
  canEdit: boolean
}

const Ctx = createContext<EditApi | null>(null)
export const useEdit = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('EditProvider missing')
  return v
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError)
    return (
      (hu.edit.errors as Record<string, string>)[e.code] ??
      (e.status === 409 ? hu.edit.conflict : hu.edit.failed)
    )
  return hu.edit.failed
}

export function EditProvider({ children, canEdit }: { children: ReactNode; canEdit: boolean }) {
  const qc = useQueryClient()
  const ops = useMemo(() => createOps(qc), [qc])
  const stack = useRef(new UndoStack<() => Promise<void>>(20))
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const runRef = useRef<EditApi['run']>(null as never)
  const [size, setSize] = useState(0)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const run = useCallback<EditApi['run']>(
    (op) => {
      const exec = async () => {
        setStatus({ kind: 'saving' })
        try {
          const out = await op()
          let result: unknown
          let undo: (() => Promise<void>) | undefined
          if (typeof out === 'function') undo = out
          else if (out) ({ result, undo } = out)
          if (undo) stack.current.push(undo)
          setSize(stack.current.size)
          setStatus({ kind: 'saved' })
          return result
        } catch (e) {
          // Re-read the server state so the UI never shows something that was not saved.
          void qc.invalidateQueries({ queryKey: treeKey })
          setStatus({
            kind: 'error',
            message: errorMessage(e),
            conflict: e instanceof ApiError && e.status === 409,
            retry: () => void runRef.current(op),
          })
          return undefined
        }
      }
      const next = chain.current.then(exec)
      chain.current = next
      return next as Promise<never>
    },
    [qc],
  )

  useEffect(() => {
    runRef.current = run
  }, [run])

  const undo = useCallback(() => {
    const fn = stack.current.pop()
    setSize(stack.current.size)
    if (fn)
      void run(async () => {
        await fn()
        await qc.invalidateQueries({ queryKey: treeKey })
      })
  }, [run, qc])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName)) {
        e.preventDefault()
        undo()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [undo])

  const api: EditApi = {
    ops,
    run,
    undo,
    canUndo: size > 0,
    status,
    canEdit,
    reload: () => {
      setStatus({ kind: 'idle' })
      void qc.invalidateQueries({ queryKey: treeKey })
    },
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function SaveStatus() {
  const { status, reload } = useEdit()
  if (status.kind === 'idle') return null
  if (status.kind === 'error')
    return (
      <span role="alert" className="text-destructive flex items-center gap-2 text-sm">
        {status.message}
        <button type="button" className="underline" onClick={status.conflict ? reload : status.retry}>
          {status.conflict ? hu.edit.reload : hu.edit.retry}
        </button>
      </span>
    )
  return (
    <span role="status" className="text-muted-foreground text-sm">
      {status.kind === 'saving' ? hu.edit.saving : hu.edit.saved}
    </span>
  )
}
