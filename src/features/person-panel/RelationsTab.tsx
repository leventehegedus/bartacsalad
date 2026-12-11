import { useState } from 'react'
import type { RelativeType, Tree } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { hu } from '@/content/hu'
import { personLabel } from '@/lib/people'
import { relativePosition } from '@/lib/placement'
import { SearchBox } from '../search/SearchBox'
import { useEdit } from '../edit/EditProvider'

const TYPES: RelativeType[] = ['father', 'mother', 'sibling', 'partner', 'child']

export function RelationsTab({
  tree,
  personId,
  onSelect,
}: {
  tree: Tree
  personId: string
  onSelect: (id: string) => void
}) {
  const { run, ops, canEdit } = useEdit()
  const [confirming, setConfirming] = useState(false)
  const [pendingUnlink, setPendingUnlink] = useState<{ text: string; go: () => void } | null>(null)
  const [linkType, setLinkType] = useState<RelativeType>('partner')
  const [unionId, setUnionId] = useState('')
  const byId = new Map(tree.people.map((p) => [p.id, p]))
  const me = byId.get(personId)!
  const parentUnion = tree.unions.find((u) => u.children.includes(personId))
  const mine = tree.unions.filter((u) => u.partners.includes(personId))
  const chosenUnion = mine.some((u) => u.id === unionId) ? unionId : (mine.at(-1)?.id ?? '')
  const needsUnion = mine.length > 1

  const add = async (type: RelativeType, existingId?: string) => {
    const person = existingId
      ? undefined
      : { name: hu.panel.newPersonName, ...relativePosition(type, me, tree.people) }
    const out = await run(async () => {
      const r = await ops.addRelative(personId, {
        type,
        existingId,
        person,
        unionId: type === 'child' && needsUnion ? chosenUnion : undefined, // a partner gets a new union
      })
      return { result: r.result, undo: r.undo }
    })
    if (out) onSelect(out.personId)
  }

  const chip = (id: string, unlinkFn?: (otherName: string) => void) => {
    const unlink = canEdit ? unlinkFn : undefined
    const o = byId.get(id)
    if (!o) return null
    return (
      <span key={id} className="inline-flex">
        <Button
          variant="outline"
          size="sm"
          className={unlink ? 'rounded-r-none' : ''}
          onClick={() => onSelect(id)}
        >
          {personLabel(o)}
        </Button>
        {unlink && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-l-none border-l-0"
            aria-label={`${hu.panel.unlink}: ${o.name}`}
            title={hu.panel.unlink}
            onClick={() => unlink(o.name)}
          >
            ×
          </Button>
        )}
      </span>
    )
  }
  const group = (title: string, items: React.ReactNode[]) =>
    items.some(Boolean) && (
      <section>
        <h3 className="label-mono text-muted-foreground mb-2 border-b pb-1">{title}</h3>
        <div className="flex flex-wrap gap-1.5">{items}</div>
      </section>
    )
  const unlink =
    (uid: string, pid: string, role: 'partner' | 'child', title: string) => (otherName: string) =>
      setPendingUnlink({
        text: `${me.name} – ${otherName} (${title.toLowerCase()})`,
        go: () => void run(() => ops.unlink(uid, pid, role)),
      })

  return (
    <div className="flex flex-col gap-4">
      {group(
        hu.panel.parents,
        (parentUnion?.partners ?? []).map((id) =>
          chip(id, unlink(parentUnion!.id, id, 'partner', hu.panel.parents)),
        ),
      )}
      {group(
        hu.panel.siblings,
        (parentUnion?.children ?? [])
          .filter((c) => c !== personId)
          .map((id) => chip(id, unlink(parentUnion!.id, id, 'child', hu.panel.siblings))),
      )}
      {group(
        hu.panel.partners,
        mine.flatMap((u) =>
          u.partners
            .filter((p) => p !== personId)
            .map((id) => chip(id, unlink(u.id, id, 'partner', hu.panel.partners))),
        ),
      )}
      {group(
        hu.panel.children,
        mine.flatMap((u) => u.children.map((id) => chip(id, unlink(u.id, id, 'child', hu.panel.children)))),
      )}

      {canEdit && (
        <>
          <section className="flex flex-col gap-2">
            <h3 className="label-mono text-muted-foreground border-b pb-1">{hu.panel.addRelative}</h3>
            {needsUnion && (
              <div className="flex flex-col gap-1">
                <Label htmlFor="rel-union">{hu.panel.withPartner}</Label>
                <select
                  id="rel-union"
                  className="border-input bg-background h-10 rounded-ui border px-2 text-sm"
                  value={chosenUnion}
                  onChange={(e) => setUnionId(e.target.value)}
                >
                  {mine.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.partners
                        .filter((p) => p !== personId)
                        .map((p) => byId.get(p)?.name)
                        .join(', ') || '—'}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {TYPES.map((t) => (
                <Button key={t} variant="outline" size="sm" onClick={() => void add(t)}>
                  {hu.panel.relTypes[t]}
                </Button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="label-mono text-muted-foreground border-b pb-1">{hu.panel.linkExisting}</h3>
            <div className="flex flex-col gap-1">
              <Label htmlFor="link-type">{hu.panel.linkAs}</Label>
              <select
                id="link-type"
                className="border-input bg-background h-10 rounded-ui border px-2 text-sm"
                value={linkType}
                onChange={(e) => setLinkType(e.target.value as RelativeType)}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {hu.panel.relTypes[t]}
                  </option>
                ))}
              </select>
            </div>
            <SearchBox
              people={tree.people.filter((p) => p.id !== personId)}
              onPick={(id) => void add(linkType, id)}
            />
          </section>

          <Button variant="destructive" size="sm" className="self-start" onClick={() => setConfirming(true)}>
            {hu.panel.deletePerson}
          </Button>
        </>
      )}
      <Dialog open={pendingUnlink !== null} onOpenChange={(open) => !open && setPendingUnlink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{hu.panel.unlinkTitle}</DialogTitle>
            <DialogDescription>{`${pendingUnlink?.text ?? ''}. ${hu.panel.unlinkBody}`}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingUnlink(null)}>
              {hu.panel.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                pendingUnlink?.go()
                setPendingUnlink(null)
              }}
            >
              {hu.panel.unlink}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{hu.panel.deleteTitle}</DialogTitle>
            <DialogDescription>{`${me.name}: ${hu.panel.deleteBody}`}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              {hu.panel.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false)
                void run(async () => {
                  await ops.deletePerson(personId)
                }).then(() => onSelect(''))
              }}
            >
              {hu.panel.deletePerson}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
