import { GitFork, Maximize2, Minimize2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Tree } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { hu } from '@/content/hu'
import { nameLookup } from '@/lib/people'
import { galleryPhotos } from '@/lib/photos'
import { PhotosTab } from '../photos/PhotosTab'
import { StoriesTab } from '../stories/StoriesTab'
import { DataTab } from './DataTab'
import { RelationsTab } from './RelationsTab'

export function PersonPanel({
  tree,
  personId,
  onSelect,
  onClose,
  lineActive,
  onShowLine,
}: {
  tree: Tree
  personId: string
  onSelect: (id: string | null) => void
  onClose: () => void
  lineActive: boolean
  onShowLine: () => void
}) {
  const byId = useMemo(() => new Map(tree.people.map((p) => [p.id, p])), [tree.people])
  const nameOf = useMemo(() => nameLookup(tree.people, hu.tree.untitled), [tree.people])
  const [wide, setWide] = useState(false)
  const p = byId.get(personId)
  if (!p) return null
  return (
    <aside
      aria-label={p.name || hu.tree.untitled}
      className={`bg-card text-card-foreground fixed inset-x-0 bottom-0 z-20 flex h-[52svh] flex-col overflow-hidden border-t md:absolute md:inset-x-auto md:top-0 md:right-0 md:bottom-0 md:h-auto md:border-t-0 md:border-l ${wide ? 'md:w-[min(48rem,100%)]' : 'md:w-96'}`}
    >
      <div className="flex items-start justify-between gap-2 border-b p-4">
        <h2 className="text-2xl leading-tight break-words">{p.name || hu.tree.untitled}</h2>
        <span className="flex shrink-0 gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={lineActive}
            title={hu.lineage.showTitle}
            onClick={onShowLine}
          >
            <GitFork aria-hidden />
            {hu.lineage.show}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="hidden md:inline-flex"
            aria-pressed={wide}
            title={wide ? hu.panel.collapse : hu.panel.expand}
            aria-label={wide ? hu.panel.collapse : hu.panel.expand}
            onClick={() => setWide((w) => !w)}
          >
            {wide ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {hu.close}
          </Button>
        </span>
      </div>
      <Tabs defaultValue="data" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-4 mt-4 grid w-auto grid-cols-4">
          <TabsTrigger value="data">{hu.panel.tabs.data}</TabsTrigger>
          <TabsTrigger value="stories">{hu.panel.tabs.stories}</TabsTrigger>
          <TabsTrigger value="photos">{hu.panel.tabs.photos}</TabsTrigger>
          <TabsTrigger value="relations">{hu.panel.tabs.relations}</TabsTrigger>
        </TabsList>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <TabsContent value="data">
            <DataTab
              key={p.id}
              person={p}
              fields={tree.fields.filter((f) => f.personId === p.id)}
              unions={tree.unions.filter((u) => u.partners.includes(p.id))}
              nameOf={(id) => byId.get(id)?.name ?? ''}
            />
          </TabsContent>
          <TabsContent value="stories">
            <StoriesTab
              personId={p.id}
              stories={tree.stories.filter((s) => s.personId === p.id || s.people.includes(p.id))}
              photos={tree.photos}
              people={tree.people}
              nameOf={nameOf}
              onSelect={onSelect}
            />
          </TabsContent>
          <TabsContent value="photos">
            <PhotosTab
              person={p}
              photos={galleryPhotos(tree.photos, p.id)}
              ctx={{ people: tree.people, nameOf, onSelect, stories: tree.stories }}
            />
          </TabsContent>
          <TabsContent value="relations">
            <RelationsTab tree={tree} personId={p.id} onSelect={(id) => onSelect(id || null)} />
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  )
}
