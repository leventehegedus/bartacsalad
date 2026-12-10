import { del, get, head } from '@vercel/blob'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024

/** Narrow interface so tests can fake the private Blob store. */
export interface BlobStore {
  del(paths: string[]): Promise<void>
  exists(path: string): Promise<boolean>
  read(path: string): Promise<{ stream: ReadableStream<Uint8Array>; contentType: string } | null>
  /** Issues a client upload token restricted to `pathPrefix`, image types and size. */
  uploadToken(
    request: Request,
    body: HandleUploadBody,
    pathPrefixOk: (pathname: string) => Promise<boolean>,
  ): Promise<unknown>
}

export const vercelBlob: BlobStore = {
  async del(paths) {
    if (paths.length) await del(paths)
  },
  async exists(path) {
    try {
      await head(path)
      return true
    } catch {
      return false
    }
  },
  async read(path) {
    const r = await get(path, { access: 'private' })
    if (!r || r.statusCode !== 200) return null
    return { stream: r.stream, contentType: r.blob.contentType }
  },
  uploadToken(request, body, pathOk) {
    return handleUpload({
      request,
      body,
      // No onUploadCompleted: the callback cannot reach localhost; the client registers the photo instead.
      onBeforeGenerateToken: async (pathname) => {
        if (!(await pathOk(pathname))) throw new Error('pathname not allowed')
        return {
          allowedContentTypes: PHOTO_TYPES,
          maximumSizeInBytes: MAX_PHOTO_BYTES,
          addRandomSuffix: true,
        }
      },
    })
  },
}
