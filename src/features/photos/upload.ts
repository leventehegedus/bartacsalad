import { upload } from '@vercel/blob/client'
import { z } from 'zod'
import { photoSchema } from '@shared/schemas'
import { api } from '@/lib/api'
import { FULL_MAX, THUMB_MAX, fitWithin, isAcceptedFile, isHeic } from '@/lib/photos'

export class PhotoError extends Error {
  readonly reason: 'type' | 'heic' | 'decode'
  constructor(reason: 'type' | 'heic' | 'decode') {
    super(reason)
    this.reason = reason
  }
}

async function decode(file: File): Promise<ImageBitmap> {
  if (!isAcceptedFile(file)) throw new PhotoError('type')
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError(isHeic(file) ? 'heic' : 'decode')
  }
}

/** Redraw to JPEG: resizes, and drops EXIF/GPS metadata because only pixels are copied. */
async function encode(bmp: ImageBitmap, max: number, quality: number) {
  const { width, height } = fitWithin(bmp.width, bmp.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // transparent PNG areas become white in JPEG
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bmp, 0, 0, width, height)
  const blob = await new Promise<Blob>((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new PhotoError('decode'))), 'image/jpeg', quality),
  )
  return { blob, width, height }
}

export async function processImage(file: File) {
  const bmp = await decode(file)
  try {
    return { full: await encode(bmp, FULL_MAX, 0.85), thumb: await encode(bmp, THUMB_MAX, 0.8) }
  } finally {
    bmp.close()
  }
}

type Progress = (fraction: number) => void

async function putBlob(pathname: string, blob: Blob, onProgress: Progress): Promise<string> {
  if (import.meta.env.VITE_E2E_FAKE_BLOB === '1') {
    // e2e only: the in-memory API stands in for Vercel Blob (see e2e/server.ts).
    const r = await fetch(`/api/__test/blob?path=${encodeURIComponent(pathname)}`, {
      method: 'PUT',
      body: blob,
      headers: { 'content-type': 'image/jpeg' },
    })
    onProgress(1)
    return z.object({ pathname: z.string() }).parse(await r.json()).pathname
  }
  const res = await upload(pathname, blob, {
    access: 'private',
    contentType: 'image/jpeg',
    handleUploadUrl: '/api/photos/upload-token',
    onUploadProgress: (e) => onProgress(e.percentage / 100),
  })
  return res.pathname
}

/** Processes, uploads both sizes directly to Blob, then registers the photo with the API (which checks both blobs exist). */
export async function uploadPhoto(
  personId: string,
  file: File,
  onProgress: Progress,
  /** Attach to a story, and start from its year. */
  extra: { storyId?: string; year?: number | null } = {},
) {
  const { full, thumb } = await processImage(file)
  const base = `people/${personId}/${crypto.randomUUID()}`
  const thumbPath = await putBlob(`${base}-thumb.jpg`, thumb.blob, (f) => onProgress(f * 0.15))
  const blobPath = await putBlob(`${base}-full.jpg`, full.blob, (f) => onProgress(0.15 + f * 0.8))
  const photo = await api('POST', `/people/${personId}/photos`, photoSchema, {
    blobPath,
    thumbPath,
    width: full.width,
    height: full.height,
    ...extra,
  })
  onProgress(1)
  return photo
}
