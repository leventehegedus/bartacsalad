import type { Photo, Story } from '../../shared/schemas.js'
import { formatStoryDate } from './dates.js'

export const FULL_MAX = 2400
export const THUMB_MAX = 320
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

/** Scale (w, h) so the longest side is at most `max`; never upscales. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

/** By year ascending, unknown year last, then by position. */
export function sortPhotos<T extends Pick<Photo, 'year' | 'position'>>(photos: T[]): T[] {
  return [...photos].sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || a.position - b.position)
}

/** Empty string means "unknown". Returns undefined if invalid. */
export function parseYear(text: string, now = new Date()): number | null | undefined {
  const t = text.trim()
  if (!t) return null
  if (!/^\d{4}$/.test(t)) return undefined
  const y = Number(t)
  return y >= 1800 && y <= now.getFullYear() ? y : undefined
}

/** A person's gallery: their own photos outside stories, plus every photo they are tagged on. */
export const galleryPhotos = <T extends Pick<Photo, 'personId' | 'storyId' | 'people'>>(
  photos: T[],
  personId: string,
) => photos.filter((ph) => (ph.personId === personId && !ph.storyId) || ph.people.includes(personId))

export const isHeic = (f: { type: string; name: string }) =>
  /image\/hei[cf]/.test(f.type) || /\.hei[cf]$/i.test(f.name)
export const isAcceptedFile = (f: { type: string; name: string }) =>
  ACCEPTED_TYPES.includes(f.type) || isHeic(f)
export const photoUrl = (id: string, size: 'thumb' | 'full') => `/api/photos/${id}/file?size=${size}`

/** A story's photo shows the story's full date; other photos only their year. Empty when unknown. */
export function photoDate(photo: Pick<Photo, 'year' | 'storyId'>, stories: Story[] = []): string {
  const st = photo.storyId ? stories.find((s) => s.id === photo.storyId) : undefined
  return st ? formatStoryDate(st) : (photo.year?.toString() ?? '')
}
