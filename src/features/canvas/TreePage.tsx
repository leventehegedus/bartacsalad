import { ReactFlowProvider } from '@xyflow/react'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { treeSchema } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import { useLogout } from '@/features/auth/useSession'
import { PersonPanel } from '@/features/person-panel/PersonPanel'
import { SearchBox } from '@/features/search/SearchBox'
import { api } from '@/lib/api'
import { TreeCanvas } from './TreeCanvas'

export function TreePage() {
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
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => logout.mutate()}>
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
        {tree.data && tree.data.people.length === 0 && <p className="p-4">{hu.tree.empty}</p>}
        {tree.data && tree.data.people.length > 0 && (
          <ReactFlowProvider>
            <TreeCanvas
              tree={tree.data}
              selectedId={selectedId}
              onSelect={setSelectedId}
              focusTick={focusTick}
            />
            {selectedId && (
              <PersonPanel
                tree={tree.data}
                personId={selectedId}
                onSelect={pick}
                onClose={() => setSelectedId(null)}
              />
            )}
          </ReactFlowProvider>
        )}
      </main>
    </div>
  )
}
