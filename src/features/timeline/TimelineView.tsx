import { ArrowDownWideNarrow, ArrowUpNarrowWide, BookOpen, ImageIcon } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { Person, Photo, Story, Union } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { hu } from '@/content/hu'
import { sexClass } from '@/features/canvas/sexClass'
import { parentsOf } from '@/lib/graph'
import { formatStoryDate } from '@/lib/dates'
import { nameLookup } from '@/lib/people'
import { photoDate, photoUrl, sortPhotos } from '@/lib/photos'
import { newestFirst, timelineGroups, withEvents } from '@/lib/timeline'
import { Viewer, type PeopleCtx } from '../photos/PhotosTab'
import { PeopleLinks } from '../search/PeoplePicker'
import { StoryCard } from '../stories/StoriesTab'
import { cn } from '@/lib/utils'

type Props = {
  people: Person[]
  unions: Union[]
  stories: Story[]
  photos: Photo[]
  /** Show only these people (estimates still use the whole family). */
  only?: Set<string> | null
  selectedId: string | null
  onSelect: (id: string) => void
}

type Event = { kind: 'story'; story: Story } | { kind: 'photo'; photo: Photo }

export function TimelineView({ people, unions, stories, photos, only, selectedId, onSelect }: Props) {
  const [show, setShow] = useState({ stories: false, photos: false })
  const [newest, setNewest] = useState(false)
  const groups = useMemo(() => {
    const all = timelineGroups(people, unions)
    const shown = (ids: string[]) => !only || ids.some((id) => only.has(id))
    const shownStories = show.stories ? stories.filter((s) => shown([s.personId, ...s.people])) : []
    const inShownStory = new Set(shownStories.map((s) => s.id))
    const events: { year: number | null; event: Event }[] = [
      ...shownStories.map((story) => ({ year: story.year, event: { kind: 'story' as const, story } })),
      // a shown story's photos sit under the story, not on rows of their own
      ...(show.photos ? photos : [])
        .filter((p) => !(p.storyId && inShownStory.has(p.storyId)) && shown([p.personId, ...p.people]))
        .map((photo) => ({ year: photo.year, event: { kind: 'photo' as const, photo } })),
    ]
    const sections = withEvents(
      only
        ? all
            .map((g) => ({ ...g, people: g.people.filter((e) => only.has(e.person.id)) }))
            .filter((g) => g.people.length)
        : all,
      events,
    )
    return newest ? newestFirst(sections) : sections
  }, [people, unions, stories, photos, only, show, newest])
  const nameOfPerson = useMemo(() => nameLookup(people, hu.tree.untitled), [people])
  const photosByStory = useMemo(() => {
    const m = new Map<string, Photo[]>()
    for (const ph of sortPhotos(photos)) if (ph.storyId) m.set(ph.storyId, [...(m.get(ph.storyId) ?? []), ph])
    return m
  }, [photos])
  // Parent link: select, then (after the render that opens the panel) scroll to the parent's row.
  const root = useRef<HTMLDivElement>(null)
  const [jump, setJump] = useState<{ id: string } | null>(null)
  useEffect(() => {
    if (!jump) return
    const li = root.current?.querySelector<HTMLElement>(`li[data-id="${CSS.escape(jump.id)}"]`)
    li?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    li?.querySelector('button')?.focus({ preventScroll: true })
  }, [jump])
  const nameOf = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people])
  const parentsWithName = (id: string) =>
    parentsOf(unions, id).flatMap((pid) => {
      const name = nameOf.get(pid)
      return name ? [{ id: pid, name }] : []
    })
  return (
    <div ref={root} className={cn('h-full overflow-y-auto', selectedId && 'pb-[52svh] md:pr-96 md:pb-0')}>
      <section aria-label={hu.timeline.title} className="mx-auto max-w-3xl px-4 pb-6 sm:px-6">
        <div
          role="group"
          aria-label={hu.timeline.show}
          className="bg-background sticky top-0 z-10 -mx-4 mb-6 flex flex-wrap items-center gap-2 border-b px-4 py-3 sm:-mx-6 sm:px-6"
        >
          <span className="label-mono text-muted-foreground">{hu.timeline.show}</span>
          {(['stories', 'photos'] as const).map((k) => (
            <Button
              key={k}
              size="sm"
              variant={show[k] ? 'default' : 'outline'}
              className={cn(show[k] && 'border-primary')}
              aria-pressed={show[k]}
              onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
            >
              {k === 'stories' ? <BookOpen aria-hidden /> : <ImageIcon aria-hidden />}
              {hu.timeline[k]}
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            title={hu.timeline.order}
            onClick={() => setNewest((n) => !n)}
          >
            {newest ? <ArrowDownWideNarrow aria-hidden /> : <ArrowUpNarrowWide aria-hidden />}
            {newest ? hu.timeline.newestFirst : hu.timeline.oldestFirst}
          </Button>
        </div>
        {groups.some((g) => g.rows.some((r) => r.kind === 'person' && r.entry.estimated)) && (
          <p className="text-muted-foreground mb-6 border border-dashed px-3 py-2 font-mono text-xs">
            ≈ {hu.timeline.estimated}: {hu.timeline.estimatedTitle}
          </p>
        )}
        {groups.map((g) => (
          <div key={g.decade ?? 'unknown'} className="mb-8">
            <h2 className="display border-b pb-2 text-4xl sm:text-5xl">
              {g.decade === null ? hu.timeline.unknown : `${g.decade}–${g.decade + 9}`}
            </h2>
            <ol className="mt-2">
              {g.rows.map((row) => {
                if (row.kind === 'event')
                  return (
                    <EventRow
                      key={row.event.kind === 'story' ? `s-${row.event.story.id}` : `p-${row.event.photo.id}`}
                      year={row.year}
                      event={row.event}
                      ctx={{ people, photos, stories, nameOf: nameOfPerson, onSelect }}
                      storyPhotos={
                        (show.photos &&
                          row.event.kind === 'story' &&
                          photosByStory.get(row.event.story.id)) ||
                        []
                      }
                    />
                  )
                const { person: p, estimated } = row.entry
                const parents = parentsWithName(p.id)
                return (
                  <li
                    key={p.id}
                    data-id={p.id}
                    className="grid grid-cols-[6.5rem_1fr] items-stretch gap-3 sm:grid-cols-[8rem_1fr]"
                  >
                    <span className="self-center text-right font-mono text-xs leading-snug">
                      {estimated ? (
                        <span
                          className="text-muted-foreground block truncate italic"
                          title={hu.timeline.estimatedTitle}
                        >
                          ≈ {hu.timeline.estimated}
                        </span>
                      ) : (
                        <span className="text-muted-foreground block truncate">
                          <span className="sr-only">{hu.timeline.born} </span>
                          {p.deathDate ? '* ' : ''}
                          {p.birthDate || hu.timeline.noBirth}
                        </span>
                      )}
                      {p.deathDate && (
                        <span className="block truncate">
                          <span className="sr-only">{hu.timeline.died} </span>† {p.deathDate}
                        </span>
                      )}
                    </span>
                    {/* The name button stretches over the whole row; parent buttons sit above it. */}
                    <div
                      className={cn(
                        'hover:bg-accent relative flex items-center gap-3 border-l py-2 pl-4',
                        estimated && 'border-dashed',
                        p.id === selectedId && 'bg-accent',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn('size-3 shrink-0 border', sexClass[p.sex], estimated && 'opacity-50')}
                      />
                      <span className="min-w-0">
                        <span className="block truncate">
                          <button
                            type="button"
                            onClick={() => onSelect(p.id)}
                            aria-current={p.id === selectedId || undefined}
                            className="focus-visible:after:ring-ring text-left font-medium tracking-[-0.02em] underline-offset-2 outline-none hover:underline after:absolute after:inset-0 focus-visible:after:ring-2"
                          >
                            {p.name || hu.tree.untitled}
                          </button>
                          {parents.length > 0 && (
                            <span className="text-muted-foreground text-xs italic">
                              {' ('}
                              {parents.map((pa, i) => (
                                <Fragment key={pa.id}>
                                  {i > 0 && ', '}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelect(pa.id)
                                      setJump({ id: pa.id })
                                    }}
                                    aria-label={`${hu.timeline.parent}: ${pa.name}`}
                                    className="focus-visible:ring-ring hover:text-foreground relative z-10 italic outline-none hover:underline focus-visible:ring-2"
                                  >
                                    {pa.name}
                                  </button>
                                </Fragment>
                              ))}
                              {')'}
                            </span>
                          )}
                        </span>
                        <span className="text-muted-foreground block truncate font-mono text-[11px]">
                          {p.occupation}
                        </span>
                      </span>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        ))}
      </section>
    </div>
  )
}

function EventRow({
  year,
  event,
  ctx,
  storyPhotos,
}: {
  year: number
  event: Event
  ctx: PeopleCtx & { photos: Photo[] }
  /** Thumbnails under a story (when photos are switched on). */
  storyPhotos: Photo[]
}) {
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)
  return (
    <li className="grid grid-cols-[6.5rem_1fr] items-stretch gap-3 sm:grid-cols-[8rem_1fr]">
      <span className="text-muted-foreground self-center text-right font-mono text-xs">
        {event.kind === 'story' ? formatStoryDate(event.story) : photoDate(event.photo, ctx.stories) || year}
      </span>
      <div className="flex items-start gap-3 border-l py-2 pl-4">
        {event.kind === 'story' ? (
          <BookOpen aria-label={hu.timeline.story} className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        ) : (
          <button
            type="button"
            onClick={() => setViewing(0)}
            aria-label={`${hu.photos.open}: ${event.photo.description || year}`}
            className="rounded-ui shrink-0 overflow-hidden"
          >
            <img
              src={photoUrl(event.photo.id, 'thumb')}
              alt={event.photo.description || hu.timeline.photo}
              loading="lazy"
              className="size-16 object-cover"
            />
          </button>
        )}
        <span className="flex min-w-0 flex-col gap-1">
          {event.kind === 'story' ? (
            <>
              <button
                type="button"
                onClick={() => setOpen(true)}
                title={hu.stories.open}
                className="text-left text-sm font-medium break-words underline-offset-2 hover:underline"
              >
                {event.story.title}
              </button>
              {storyPhotos.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {storyPhotos.map((ph, i) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setViewing(i)}
                      aria-label={`${hu.photos.open}: ${ph.description || ph.year || ''}`}
                      className="rounded-ui overflow-hidden"
                    >
                      <img
                        src={photoUrl(ph.id, 'thumb')}
                        alt={ph.description || hu.timeline.photo}
                        loading="lazy"
                        className="size-16 object-cover"
                      />
                    </button>
                  ))}
                </span>
              )}
              <PeopleLinks
                ids={[event.story.personId, ...event.story.people]}
                people={ctx.people}
                nameOf={ctx.nameOf}
                onSelect={ctx.onSelect}
              />
            </>
          ) : (
            event.photo.description && <span className="text-sm">{event.photo.description}</span>
          )}
        </span>
      </div>
      <Viewer
        photos={event.kind === 'photo' ? [event.photo] : storyPhotos}
        index={viewing}
        onIndex={setViewing}
        ctx={ctx}
      />
      {event.kind === 'story' && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
            <DialogTitle className="sr-only">{event.story.title}</DialogTitle>
            <DialogDescription className="sr-only">{hu.timeline.story}</DialogDescription>
            <StoryCard
              story={event.story}
              ctx={{
                ...ctx,
                onSelect: (id) => {
                  setOpen(false)
                  ctx.onSelect(id)
                },
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </li>
  )
}
