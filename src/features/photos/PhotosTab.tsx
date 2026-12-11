import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { z } from 'zod'
import type { Person, Photo } from '@shared/schemas'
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
import { hu } from '@/content/hu'
import { api } from '@/lib/api'
import { ACCEPTED_TYPES, parseYear, photoUrl, sortPhotos } from '@/lib/photos'
import { useEdit } from '../edit/EditProvider'
import { treeKey } from '../edit/ops'
import { PeopleLinks, PeoplePicker } from '../search/PeoplePicker'
import { PhotoError, uploadPhoto } from './upload'

type Job = { key: string; file: File; state: 'working' | 'done' | 'error'; progress: number; error?: string }

function errorText(e: unknown) {
  return e instanceof PhotoError ? hu.photos[e.reason] : hu.photos.failed
}

export type PeopleCtx = {
  people: Person[]
  nameOf: (id: string) => string
  onSelect: (id: string) => void
}

export function Uploader({
  personId,
  storyId,
  year,
  label = hu.photos.upload,
}: {
  personId: string
  storyId?: string
  year?: number | null
  label?: string
}) {
  const qc = useQueryClient()
  const inputId = useId()
  const [jobs, setJobs] = useState<Job[]>([])
  const input = useRef<HTMLInputElement>(null)
  const patch = (key: string, p: Partial<Job>) =>
    setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)))

  const start = async (job: Job) => {
    patch(job.key, { state: 'working', progress: 0, error: undefined })
    try {
      await uploadPhoto(personId, job.file, (f) => patch(job.key, { progress: f }), { storyId, year })
      patch(job.key, { state: 'done', progress: 1 })
      await qc.invalidateQueries({ queryKey: treeKey })
    } catch (e) {
      console.error('photo upload failed', e)
      patch(job.key, { state: 'error', error: errorText(e) })
    }
  }

  const onFiles = (files: FileList | null) => {
    const next = [...(files ?? [])].map((file): Job => ({
      key: crypto.randomUUID(),
      file,
      state: 'working',
      progress: 0,
    }))
    setJobs((js) => [...js.filter((j) => j.state !== 'done'), ...next])
    // One at a time keeps memory low on phones when decoding big images.
    void next.reduce((p, j) => p.then(() => start(j)), Promise.resolve())
    if (input.current) input.current.value = ''
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        id={inputId}
        type="file"
        multiple
        accept={[...ACCEPTED_TYPES, '.heic', '.heif'].join(',')}
        className="sr-only"
        onChange={(e) => onFiles(e.target.files)}
      />
      <Button type="button" variant={storyId ? 'outline' : 'default'} onClick={() => input.current?.click()}>
        {label}
      </Button>
      {jobs.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.key} className="rounded-ui flex flex-col gap-1 border border-dashed p-2">
              <span className="truncate">{j.file.name}</span>
              {j.state === 'working' && (
                <progress
                  className="accent-primary h-2 w-full"
                  max={1}
                  value={j.progress}
                  aria-label={`${hu.photos.uploading}: ${j.file.name}`}
                />
              )}
              {j.state === 'done' && <span className="text-muted-foreground">{hu.photos.done}</span>}
              {j.state === 'error' && (
                <span role="alert" className="text-destructive flex items-center justify-between gap-2">
                  {j.error}
                  <Button type="button" size="sm" variant="outline" onClick={() => void start(j)}>
                    {hu.photos.retry}
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const photoOut = z.unknown()

function PhotoCard({
  photo,
  person,
  ctx,
  onOpen,
}: {
  photo: Photo
  person: Person
  ctx: PeopleCtx
  onOpen: () => void
}) {
  const { run, ops, canEdit } = useEdit()
  const qc = useQueryClient()
  const [year, setYear] = useState(photo.year?.toString() ?? '')
  const [desc, setDesc] = useState(photo.description)
  const [tagged, setTagged] = useState(photo.people)
  const [confirming, setConfirming] = useState(false)
  const parsedYear = parseYear(year)
  const dirty =
    parsedYear !== photo.year || desc !== photo.description || tagged.join() !== photo.people.join()
  const isProfile = person.profilePhotoId === photo.id
  const isOwner = photo.personId === person.id
  const everyone = [photo.personId, ...photo.people]
  if (!canEdit)
    return (
      <li className="rounded-ui flex flex-col gap-1 border p-2">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${hu.photos.open}: ${photo.description || photo.year || ''}`}
          className="overflow-hidden"
        >
          <img
            src={photoUrl(photo.id, 'thumb')}
            alt={photo.description}
            loading="lazy"
            className="aspect-[4/3] w-full object-cover"
          />
        </button>
        <span className="text-sm font-medium">{photo.year ?? hu.photos.unknownYear}</span>
        {photo.description && <span className="text-sm">{photo.description}</span>}
        <PeopleLinks
          ids={everyone}
          currentId={person.id}
          people={ctx.people}
          nameOf={ctx.nameOf}
          onSelect={ctx.onSelect}
        />
      </li>
    )
  const save = () =>
    void run(async () => {
      await api('PATCH', `/photos/${photo.id}`, photoOut, {
        year: parsedYear,
        description: desc,
        people: tagged,
      })
      await qc.invalidateQueries({ queryKey: treeKey })
    })
  return (
    <li className="rounded-ui flex flex-col gap-2 border p-2">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${hu.photos.open}: ${photo.description || photo.year || ''}`}
        className="overflow-hidden"
      >
        <img
          src={photoUrl(photo.id, 'thumb')}
          alt={photo.description}
          loading="lazy"
          className="aspect-[4/3] w-full object-cover"
        />
      </button>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`py-${photo.id}`}>{hu.photos.year}</Label>
        <Input
          id={`py-${photo.id}`}
          inputMode="numeric"
          value={year}
          placeholder={hu.photos.unknownYear}
          onChange={(e) => setYear(e.target.value)}
          aria-invalid={parsedYear === undefined}
        />
        {parsedYear === undefined && <p className="text-destructive text-xs">{hu.photos.yearInvalid}</p>}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`pd-${photo.id}`}>{hu.photos.description}</Label>
        <Input id={`pd-${photo.id}`} value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>
      {!isOwner && (
        <PeopleLinks ids={[photo.personId]} people={ctx.people} nameOf={ctx.nameOf} onSelect={ctx.onSelect} />
      )}
      <PeoplePicker
        label={hu.photos.people}
        people={ctx.people}
        value={tagged}
        onChange={setTagged}
        exclude={photo.personId}
        nameOf={ctx.nameOf}
      />
      <div className="flex flex-wrap gap-1">
        <Button type="button" size="sm" disabled={!dirty || parsedYear === undefined} onClick={save}>
          {hu.panel.save}
        </Button>
        {isProfile ? (
          <span className="text-muted-foreground self-center px-2 text-xs">{hu.photos.isProfile}</span>
        ) : !isOwner ? null : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void run(() => ops.patchPerson(person.id, { profilePhotoId: photo.id }))}
          >
            {hu.photos.setProfile}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)}>
          {hu.photos.delete}
        </Button>
      </div>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{hu.photos.delete}</DialogTitle>
            <DialogDescription>{hu.photos.deleteBody}</DialogDescription>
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
                  await api('DELETE', `/photos/${photo.id}`, photoOut)
                  await qc.invalidateQueries({ queryKey: treeKey })
                })
              }}
            >
              {hu.photos.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  )
}

/** Who is in the photo: editors tag people right here (saved at once), viewers see links. */
function PhotoPeople({ photo, ctx, onLeave }: { photo: Photo; ctx: PeopleCtx; onLeave: () => void }) {
  const { run, canEdit } = useEdit()
  const qc = useQueryClient()
  if (!canEdit)
    return photo.people.length ? (
      <PeopleLinks
        ids={photo.people}
        label={hu.photos.people}
        people={ctx.people}
        nameOf={ctx.nameOf}
        onSelect={(id) => {
          onLeave()
          ctx.onSelect(id)
        }}
      />
    ) : null
  return (
    <PeoplePicker
      label={hu.photos.people}
      people={ctx.people}
      value={photo.people}
      exclude={photo.personId}
      nameOf={ctx.nameOf}
      onChange={(people) =>
        void run(async () => {
          await api('PATCH', `/photos/${photo.id}`, photoOut, { people })
          await qc.invalidateQueries({ queryKey: treeKey })
        })
      }
    />
  )
}

export function Viewer({
  photos,
  index,
  onIndex,
  ctx,
}: {
  photos: Photo[]
  index: number | null
  onIndex: (i: number | null) => void
  ctx: PeopleCtx
}) {
  const photo = index === null ? undefined : photos[index]
  useEffect(() => {
    if (index === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return // typing a name
      if (e.key === 'ArrowRight') onIndex(Math.min(photos.length - 1, index + 1))
      if (e.key === 'ArrowLeft') onIndex(Math.max(0, index - 1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [index, photos.length, onIndex])
  return (
    <Dialog open={!!photo} onOpenChange={(o) => !o && onIndex(null)}>
      <DialogContent className="max-w-[min(96vw,1200px)] sm:max-w-[min(96vw,1200px)]">
        {photo && index !== null && (
          <>
            <DialogHeader>
              <DialogTitle>{photo.year ?? hu.photos.unknownYear}</DialogTitle>
              <DialogDescription>{photo.description}</DialogDescription>
            </DialogHeader>
            <img
              src={photoUrl(photo.id, 'full')}
              alt={photo.description}
              className="max-h-[65svh] w-full object-contain"
            />
            <PhotoPeople photo={photo} ctx={ctx} onLeave={() => onIndex(null)} />
            <DialogFooter>
              <Button variant="outline" disabled={index === 0} onClick={() => onIndex(index - 1)}>
                {hu.photos.prev}
              </Button>
              <Button
                variant="outline"
                disabled={index === photos.length - 1}
                onClick={() => onIndex(index + 1)}
              >
                {hu.photos.next}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function PhotosTab({ person, photos, ctx }: { person: Person; photos: Photo[]; ctx: PeopleCtx }) {
  const sorted = sortPhotos(photos)
  const [open, setOpen] = useState<number | null>(null)
  const { canEdit } = useEdit()
  return (
    <div className="flex flex-col gap-3">
      {canEdit && <Uploader personId={person.id} />}
      {sorted.length === 0 ? (
        <p className="text-muted-foreground text-sm">{hu.photos.empty}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          {sorted.map((p, i) => (
            <PhotoCard
              key={`${p.id}:${p.year}:${p.description}:${p.people.join()}`}
              photo={p}
              person={person}
              ctx={ctx}
              onOpen={() => setOpen(i)}
            />
          ))}
        </ul>
      )}
      <Viewer photos={sorted} index={open} onIndex={setOpen} ctx={ctx} />
    </div>
  )
}
