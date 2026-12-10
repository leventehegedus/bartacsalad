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
    <div className="flex h-svh flex-col">
      <header className="bg-card flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <h1 className="mr-2 font-serif text-lg font-semibold">{hu.appName}</h1>
        {tree.data && <SearchBox people={tree.data.people} onPick={pick} />}
        <span className="ml-auto flex items-center gap-2">
          <SaveStatus />
          <Button variant="outline" size="sm" disabled={!canUndo} onClick={undo}>
            {hu.edit.undo}
          </Button>
          {tree.data && <ExportMenu tree={tree.data} />}
        </span>
        <Button variant="outline" size="sm" onClick={() => logout.mutate()}>
          {hu.logout}
        </Button>
      </header>
      <main className="relative min-h-0 flex-1">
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
