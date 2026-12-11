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
import { formatStoryDate, parseStoryDate, type StoryDate } from '@/lib/dates'
import { photoUrl, sortPhotos } from '@/lib/photos'
import { excerpt } from '@/lib/text'
import { useEdit } from '../edit/EditProvider'
import { Uploader, Viewer, type PeopleCtx } from '../photos/PhotosTab'
import { PeopleLinks, PeoplePicker } from '../search/PeoplePicker'
import { treeKey } from '../edit/ops'

const out = z.unknown()

type Ctx = PeopleCtx & { personId: string; photos: Photo[] }
type StoryValues = StoryDate & { title: string; text: string; people: string[] }

type CardCtx = PeopleCtx & { photos: Photo[]; personId?: string }

function StoryForm({
  id,
  ctx,
  story,
  onSave,
  onCancel,
}: {
  id: string
  ctx: CardCtx
  story?: Story
  /** Resolves true when saved; the form keeps its text otherwise. */
  onSave: (v: StoryValues) => Promise<boolean | undefined>
  onCancel?: () => void
}) {
  const owner = story?.personId ?? ctx.personId ?? ''
  const [title, setTitle] = useState(story?.title ?? '')
  const [date, setDate] = useState(story ? formatStoryDate(story) : '')
  const [text, setText] = useState(story?.text ?? '')
  const [tagged, setTagged] = useState(story?.people ?? [])
  const parsedDate = parseStoryDate(date)
  const ok = parsedDate !== undefined && title.trim() !== ''
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ok) return
        void onSave({ ...parsedDate, title, text, people: tagged }).then((saved) => {
          if (!saved || story) return
          setTitle('')
          setDate('')
          setText('')
          setTagged([])
        })
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={`sn-${id}`}>{hu.stories.title}</Label>
        <Input id={`sn-${id}`} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`sy-${id}`}>{hu.stories.date}</Label>
        <Input
          id={`sy-${id}`}
          className="w-60 max-w-full"
          value={date}
          placeholder={hu.stories.datePlaceholder}
          onChange={(e) => setDate(e.target.value)}
          aria-invalid={parsedDate === undefined}
        />
        {parsedDate === undefined && <p className="text-destructive text-xs">{hu.stories.dateInvalid}</p>}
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

/** Hero layout by photo count: one wide, or a large photo with one or two beside it. */
const HERO = [
  '',
  'grid-cols-1',
  'grid-cols-[2fr_1fr]',
  'grid-cols-[2fr_1fr] grid-rows-2 [&>li:first-child]:row-span-2',
]

/**
 * The full story laid out like an editorial page: date on top, up to three photos,
 * a large title, the text, the people, then every photo in a grid.
 */
export function StoryView({
  story,
  ctx,
}: {
  story: Story
  ctx: PeopleCtx & { photos: Photo[]; personId?: string }
}) {
  const [open, setOpen] = useState<number | null>(null)
  const photos = sortPhotos(ctx.photos.filter((ph) => ph.storyId === story.id))
  const hero = photos.slice(0, 3)
  const date = formatStoryDate(story)
  const photoButton = (ph: Photo, i: number, size: 'thumb' | 'full', img: string) => (
    <button
      type="button"
      onClick={() => setOpen(i)}
      aria-label={`${hu.photos.open}: ${ph.description || date}`}
      className="block size-full overflow-hidden"
    >
      <img
        src={photoUrl(ph.id, size)}
        alt={ph.description}
        loading="lazy"
        className={`w-full object-cover transition-transform duration-300 hover:scale-[1.02] ${img}`}
      />
    </button>
  )
  return (
    <article className="flex flex-col gap-6">
      <span className="label-mono text-muted-foreground border-b pb-3">{date || hu.stories.unknownYear}</span>
      {hero.length > 0 && (
        <ul className={`grid h-[min(50svh,28rem)] gap-2 ${HERO[hero.length]}`}>
          {hero.map((ph, i) => (
            <li key={ph.id} className="min-h-0">
              {photoButton(ph, i, 'full', 'h-full')}
            </li>
          ))}
        </ul>
      )}
      <h3 className="text-4xl leading-[1.05] font-medium tracking-tight break-words sm:text-6xl">
        {story.title}
      </h3>
      {story.text && (
        <p className="max-w-prose text-sm leading-relaxed break-words whitespace-pre-wrap hyphens-auto sm:text-justify">
          {story.text}
        </p>
      )}
      <div className="border-y py-3">
        <PeopleLinks
          ids={[story.personId, ...story.people]}
          currentId={ctx.personId}
          people={ctx.people}
          nameOf={ctx.nameOf}
          onSelect={ctx.onSelect}
        />
      </div>
      {photos.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2">
          {photos.map((ph, i) => (
            <li key={ph.id}>{photoButton(ph, i, 'thumb', 'aspect-square')}</li>
          ))}
        </ul>
      )}
      <Viewer photos={photos} index={open} onIndex={setOpen} ctx={{ ...ctx, stories: [story] }} />
    </article>
  )
}

/** A story with its edit, delete and photo upload controls; used in profiles and the timeline. */
export function StoryCard({ story, ctx }: { story: Story; ctx: CardCtx }) {
  const { run, canEdit } = useEdit()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const call = (method: 'PATCH' | 'DELETE', body?: unknown) =>
    run(async () => {
      await api(method, `/stories/${story.id}`, out, body)
      await qc.invalidateQueries({ queryKey: treeKey })
      return { result: true }
    })
  if (editing)
    return (
      <StoryForm
        id={story.id}
        ctx={ctx}
        story={story}
        onCancel={() => setEditing(false)}
        onSave={(v) => call('PATCH', v).then((saved) => (saved && setEditing(false), saved))}
      />
    )
  return (
    <div className="flex flex-col gap-2">
      <StoryView story={story} ctx={ctx} />
      {canEdit && (
        <Uploader
          personId={story.personId}
          storyId={story.id}
          year={story.year}
          label={hu.stories.addPhotos}
        />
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
    </div>
  )
}

/** The whole story, editable, in a large centred dialog; a name link closes it first. */
export function StoryDialog({
  story,
  ctx,
  open,
  onOpenChange,
}: {
  story: Story
  ctx: CardCtx
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto p-6 sm:max-w-[min(96vw,56rem)]">
        <DialogTitle className="sr-only">{story.title}</DialogTitle>
        <DialogDescription className="sr-only">{hu.timeline.story}</DialogDescription>
        <StoryCard
          story={story}
          ctx={{
            ...ctx,
            onSelect: (id) => {
              onOpenChange(false)
              ctx.onSelect(id)
            },
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

/** A story in the profile list: title, date, a short preview and names; a click opens the whole story. */
function StorySummary({ story, ctx }: { story: Story; ctx: CardCtx }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-lg leading-tight font-medium break-words">
        <button
          type="button"
          title={hu.stories.open}
          className="text-left underline-offset-2 after:absolute after:inset-0 hover:underline"
          onClick={() => setOpen(true)}
        >
          {story.title}
        </button>
      </h3>
      <span className="text-muted-foreground font-mono text-xs">
        {formatStoryDate(story) || hu.stories.unknownYear}
      </span>
      {story.text && <p className="text-sm break-words whitespace-pre-wrap">{excerpt(story.text)}</p>}
      <PeopleLinks
        ids={[story.personId, ...story.people]}
        currentId={ctx.personId}
        people={ctx.people}
        nameOf={ctx.nameOf}
        onSelect={ctx.onSelect}
      />
      <StoryDialog story={story} ctx={ctx} open={open} onOpenChange={setOpen} />
    </div>
  )
}

/** Stories arrive sorted by the server: by date, no date last. */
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
            <li key={s.id} className="rounded-ui hover:bg-muted/50 relative border p-3">
              <StorySummary story={s} ctx={ctx} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
