import { useMemo } from 'react'
import type { Tree } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { hu } from '@/content/hu'
import { PhotosTab } from '../photos/PhotosTab'
import { DataTab } from './DataTab'
import { RelationsTab } from './RelationsTab'

export function PersonPanel({
  tree,
  personId,
  onSelect,
  onClose,
}: {
  tree: Tree
  personId: string
  onSelect: (id: string | null) => void
  onClose: () => void
}) {
  const byId = useMemo(() => new Map(tree.people.map((p) => [p.id, p])), [tree.people])
  const p = byId.get(personId)
  if (!p) return null
  return (
    <aside
      aria-label={p.name || hu.tree.untitled}
      className="bg-card text-card-foreground fixed inset-x-2 bottom-2 z-20 flex h-[55svh] flex-col overflow-hidden rounded-3xl border shadow-lg md:absolute md:inset-x-auto md:top-3 md:right-3 md:bottom-3 md:h-auto md:w-80"
    >
      <div className="flex items-start justify-between gap-2 border-b p-3">
        <h2 className="text-base font-semibold break-words">{p.name || hu.tree.untitled}</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {hu.close}
        </Button>
      </div>
      <Tabs defaultValue="data" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-3 mt-3">
          <TabsTrigger value="data">{hu.panel.tabs.data}</TabsTrigger>
          <TabsTrigger value="photos">{hu.panel.tabs.photos}</TabsTrigger>
          <TabsTrigger value="relations">{hu.panel.tabs.relations}</TabsTrigger>
        </TabsList>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <TabsContent value="data">
            <DataTab
              key={p.id}
              person={p}
              fields={tree.fields.filter((f) => f.personId === p.id)}
              unions={tree.unions.filter((u) => u.partners.includes(p.id))}
              nameOf={(id) => byId.get(id)?.name ?? ''}
            />
          </TabsContent>
          <TabsContent value="photos">
            <PhotosTab person={p} photos={tree.photos.filter((ph) => ph.personId === p.id)} />
          </TabsContent>
          <TabsContent value="relations">
            <RelationsTab tree={tree} personId={p.id} onSelect={(id) => onSelect(id || null)} />
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  )
}
