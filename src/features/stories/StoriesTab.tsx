import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { z } from 'zod'
import type { Photo, Story } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { hu } from '@/content/hu'
import { api } from '@/lib/api'
import { parseYear, photoUrl, sortPhotos } from '@/lib/photos'
import { useEdit } from '../edit/EditProvider'
import { Uploader, Viewer, type PeopleCtx } from '../photos/PhotosTab'
import { PeopleLinks, PeoplePicker } from '../search/PeoplePicker'
import { treeKey } from '../edit/ops'

const out = z.unknown()

type Ctx = PeopleCtx & { personId: string; photos: Photo[] }

function StoryForm({
  id,
  ctx,
  story,
  onSave,
  onCancel,
}: {
  id: string
  ctx: Ctx
  story?: Story
  /** Resolves true when saved; the form keeps its text otherwise. */
  onSave: (v: { year: number | null; text: string; people: string[] }) => Promise<boolean | undefined>
  onCancel?: () => void
}) {
  const owner = story?.personId ?? ctx.personId
  const [year, setYear] = useState(story?.year?.toString() ?? '')
  const [text, setText] = useState(story?.text ?? '')
  const [tagged, setTagged] = useState(story?.people ?? [])
  const parsedYear = parseYear(year)
  const ok = parsedYear !== undefined && text.trim() !== ''
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ok) return
        void onSave({ year: parsedYear, text, people: tagged }).then((saved) => {
          if (!saved || story) return
          setYear('')
          setText('')
          setTagged([])
        })
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={`sy-${id}`}>{hu.stories.year}</Label>
        <Input
          id={`sy-${id}`}
          inputMode="numeric"
          className="w-32"
          value={year}
          placeholder={hu.stories.unknownYear}
          onChange={(e) => setYear(e.target.value)}
          aria-invalid={parsedYear === undefined}
        />
        {parsedYear === undefined && <p className="text-destructive text-xs">{hu.photos.yearInvalid}</p>}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`st-${id}`}>{hu.stories.text}</Label>
        <Textarea id={`st-${id}`} rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <PeoplePicker
        people={ctx.people}
        value={tagged}
        onChange={setTagged}
        exclude={owner}
        nameOf={ctx.nameOf}
      />
      <div className="flex gap-1">
        <Button type="submit" size="sm" disabled={!ok}>
          {story ? hu.panel.save : hu.stories.add}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            {hu.panel.cancel}
          </Button>
        )}
      </div>
    </form>
  )
}

function StoryItem({ story, ctx }: { story: Story; ctx: Ctx }) {
  const { run, canEdit } = useEdit()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const photos = sortPhotos(ctx.photos.filter((ph) => ph.storyId === story.id))
  const call = (method: 'PATCH' | 'DELETE', body?: unknown) =>
    run(async () => {
      await api(method, `/stories/${story.id}`, out, body)
      await qc.invalidateQueries({ queryKey: treeKey })
      return { result: true }
    })
  if (editing)
    return (
      <li className="rounded-ui border p-3">
        <StoryForm
          id={story.id}
          ctx={ctx}
          story={story}
          onCancel={() => setEditing(false)}
          onSave={(v) => call('PATCH', v).then((saved) => (saved && setEditing(false), saved))}
        />
      </li>
    )
  return (
    <li className="rounded-ui flex flex-col gap-1 border p-3">
      <span className="text-sm font-medium">{story.year ?? hu.stories.unknownYear}</span>
      <p className="text-sm break-words whitespace-pre-wrap">{story.text}</p>
      <PeopleLinks
        ids={[story.personId, ...story.people]}
        currentId={ctx.personId}
        nameOf={ctx.nameOf}
        onSelect={ctx.onSelect}
      />
      {photos.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1">
          {photos.map((ph, i) => (
            <li key={ph.id}>
              <button
                type="button"
                onClick={() => setOpen(i)}
                aria-label={`${hu.photos.open}: ${ph.description || ph.year || ''}`}
                className="rounded-ui block w-full overflow-hidden"
              >
                <img
                  src={photoUrl(ph.id, 'thumb')}
                  alt={ph.description}
                  loading="lazy"
                  className="aspect-square w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Viewer photos={photos} index={open} onIndex={setOpen} />
      {canEdit && (
        <Uploader personId={story.personId} storyId={story.id} year={story.year} label={hu.stories.addPhotos} />
      )}
      {canEdit && (
        <div className="flex gap-1">
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
            {hu.stories.edit}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)}>
            {hu.stories.delete}
          </Button>
        </div>
      )}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{hu.stories.delete}</DialogTitle>
            <DialogDescription>{hu.stories.deleteBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              {hu.panel.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false)
                void call('DELETE')
              }}
            >
              {hu.stories.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  )
}

/** Stories arrive sorted by the server: by year, unknown year last. */
export function StoriesTab({ stories, ...ctx }: Ctx & { stories: Story[] }) {
  const { personId } = ctx
  const { run, canEdit } = useEdit()
  const qc = useQueryClient()
  return (
    <div className="flex flex-col gap-3">
      {canEdit && (
        <StoryForm
          id={`new-${personId}`}
          key={personId}
          ctx={ctx}
          onSave={(v) =>
            run(async () => {
              await api('POST', `/people/${personId}/stories`, out, v)
              await qc.invalidateQueries({ queryKey: treeKey })
              return { result: true }
            })
          }
        />
      )}
      {stories.length === 0 ? (
        <p className="text-muted-foreground text-sm">{hu.stories.empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {stories.map((s) => (
            <StoryItem key={`${s.id}:${s.year}:${s.text}:${s.people.join()}`} story={s} ctx={ctx} />
          ))}
        </ul>
      )}
    </div>
  )
}
