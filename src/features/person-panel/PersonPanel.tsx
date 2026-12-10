import { useMemo } from 'react'
import type { Tree } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { hu } from '@/content/hu'
import { parentsOf } from '@/lib/graph'
import { noteLinks, personLabel } from '@/lib/people'

function Row({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm break-words whitespace-pre-wrap">{value}</dd>
    </div>
  )
}

export function PersonPanel({
  tree,
  personId,
  onSelect,
  onClose,
}: {
  tree: Tree
  personId: string
  onSelect: (id: string) => void
  onClose: () => void
}) {
  const byId = useMemo(() => new Map(tree.people.map((p) => [p.id, p])), [tree.people])
  const p = byId.get(personId)
  if (!p) return null
  const fields = tree.fields.filter((f) => f.personId === personId)
  const parents = parentsOf(tree.unions, personId)
  const parentUnion = tree.unions.find((u) => u.children.includes(personId))
  const siblings = parentUnion?.children.filter((c) => c !== personId) ?? []
  const mine = tree.unions.filter((u) => u.partners.includes(personId))
  const partners = mine.flatMap((u) => u.partners.filter((x) => x !== personId))
  const children = mine.flatMap((u) => u.children)

  const group = (title: string, ids: string[]) =>
    ids.length > 0 && (
      <section key={title}>
        <h3 className="text-muted-foreground mb-1 text-xs font-medium uppercase">{title}</h3>
        <div className="flex flex-wrap gap-1.5">
          {ids.map((id) => {
            const o = byId.get(id)
            return (
              o && (
                <Button key={id} variant="outline" size="sm" onClick={() => onSelect(id)}>
                  {personLabel(o)}
                </Button>
              )
            )
          })}
        </div>
      </section>
    )
  const hasRelations = parents.length + siblings.length + partners.length + children.length > 0

  return (
    <aside
      aria-label={p.name}
      className="bg-card text-card-foreground fixed inset-x-2 bottom-2 z-20 flex h-[55svh] flex-col overflow-hidden rounded-xl border shadow-lg md:absolute md:inset-x-auto md:top-3 md:right-3 md:bottom-3 md:h-auto md:w-80"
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
            <dl className="flex flex-col gap-2">
              <Row label={hu.panel.name} value={p.name} />
              <Row label={hu.panel.birth} value={[p.birthDate, p.birthPlace].filter(Boolean).join(', ')} />
              <Row label={hu.panel.death} value={[p.deathDate, p.deathPlace].filter(Boolean).join(', ')} />
              <Row label={hu.panel.job} value={p.occupation} />
              <Row label={hu.panel.sex} value={hu.panel.sexLabels[p.sex]} />
              <Row label={hu.panel.note} value={p.note} />
              {noteLinks(p.note).map((u) => (
                <a
                  key={u}
                  href={u}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary text-xs break-all underline"
                >
                  {u}
                </a>
              ))}
              {mine.map((u) => {
                const other = u.partners.find((x) => x !== personId)
                const o = other ? byId.get(other) : undefined
                return o && u.dateText ? (
                  <Row key={u.id} label={`${hu.panel.marriage}: ${o.name}`} value={u.dateText} />
                ) : null
              })}
              {fields.map((f) => (
                <Row key={f.id} label={f.label} value={f.value} />
              ))}
            </dl>
          </TabsContent>
          <TabsContent value="photos">
            <p className="text-muted-foreground text-sm">{hu.panel.photosLater}</p>
          </TabsContent>
          <TabsContent value="relations" className="flex flex-col gap-3">
            {group(hu.panel.parents, parents)}
            {group(hu.panel.siblings, siblings)}
            {group(hu.panel.partners, partners)}
            {group(hu.panel.children, children)}
            {!hasRelations && <p className="text-muted-foreground text-sm">{hu.panel.noRelations}</p>}
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  )
}
