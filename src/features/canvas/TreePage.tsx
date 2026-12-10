import { LogOut, Undo2 } from 'lucide-react'
import { ReactFlowProvider } from '@xyflow/react'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { treeSchema } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import { EditProvider, SaveStatus, useEdit } from '@/features/edit/EditProvider'
import { ExportMenu } from '@/features/export/ExportMenu'
import { useLogout } from '@/features/auth/useSession'
import { PersonPanel } from '@/features/person-panel/PersonPanel'
import { SearchBox } from '@/features/search/SearchBox'
import { api } from '@/lib/api'
import { TreeCanvas } from './TreeCanvas'

export function TreePage() {
  return (
    <EditProvider>
      <TreeView />
    </EditProvider>
  )
}

function TreeView() {
  const { undo, canUndo, run, ops } = useEdit()
  const tree = useQuery({ queryKey: ['tree'], queryFn: () => api('GET', '/tree', treeSchema) })
  const logout = useLogout()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const pick = useCallback((id: string) => {
    setSelectedId(id)
    setFocusTick((t) => t + 1)
  }, [])

  return (
    <div className="paper-sky flex h-svh flex-col p-2 sm:p-3">
      <header className="bg-card flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-3xl border px-3 py-1.5 shadow-md sm:rounded-full sm:px-4 sm:py-2">
        <h1 className="mr-1 text-xl sm:mr-2 sm:text-2xl">
          {hu.appNameLead} <span className="accent-word">{hu.appNameAccent}</span>
        </h1>
        {tree.data && (
          <div className="order-last w-full sm:order-none sm:w-auto">
            <SearchBox people={tree.data.people} onPick={pick} />
          </div>
        )}
        <span className="ml-auto flex items-center gap-2">
          <SaveStatus />
          <Button
            variant="outline"
            size="sm"
            disabled={!canUndo}
            onClick={undo}
            aria-label={hu.edit.undo}
            title={hu.edit.undo}
          >
            <Undo2 aria-hidden />
            <span className="hidden sm:inline">{hu.edit.undo}</span>
          </Button>
          {tree.data && <ExportMenu tree={tree.data} />}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => logout.mutate()}
          aria-label={hu.logout}
          title={hu.logout}
        >
          <LogOut aria-hidden />
          <span className="hidden sm:inline">{hu.logout}</span>
        </Button>
      </header>
      <main className="relative mt-2 min-h-0 flex-1 overflow-hidden rounded-3xl border shadow-md">
        {tree.isPending && <p className="p-4">{hu.loading}</p>}
        {tree.isError && (
          <div role="alert" className="flex flex-col items-start gap-2 p-4">
            <p>{hu.tree.loadError}</p>
            <Button onClick={() => void tree.refetch()}>{hu.retry}</Button>
          </div>
        )}
        {tree.data && tree.data.people.length === 0 && (
          <div className="flex flex-col items-start gap-2 p-4">
            <p>{hu.tree.empty}</p>
            <Button
              onClick={async () => {
                const id = await run(async () => {
                  const r = await ops.createPerson({ name: hu.panel.newPersonName, x: 0, y: 0 })
                  return { result: r.id, undo: r.undo }
                })
                if (id) pick(id)
              }}
            >
              {hu.edit.newPerson}
            </Button>
          </div>
        )}
        {tree.data && tree.data.people.length > 0 && (
          <ReactFlowProvider>
            <TreeCanvas
              tree={tree.data}
              selectedId={selectedId}
              onSelect={setSelectedId}
              focusTick={focusTick}
              onNewPerson={pick}
            />
            {selectedId && (
              <PersonPanel
                tree={tree.data}
                personId={selectedId}
                onSelect={(id) => (id ? pick(id) : setSelectedId(null))}
                onClose={() => setSelectedId(null)}
              />
            )}
          </ReactFlowProvider>
        )}
      </main>
    </div>
  )
}
