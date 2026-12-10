import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { BlobStore } from './blob.js'

/** Same shape the upload-token route allows; also keeps paths inside the folder. */
export const LOCAL_BLOB_PATH = /^people\/[^/]+\/[\w.-]+$/

/** Blob store in a local folder, for `pnpm local`. Uploads are always JPEG (see src/features/photos/upload.ts). */
export function fileBlob(root: string) {
  const file = (path: string) => {
    if (!LOCAL_BLOB_PATH.test(path) || path.includes('..')) throw new Error(`bad blob path: ${path}`)
    return join(root, path)
  }
  const store: BlobStore = {
    del: async (paths) => {
      for (const p of paths) await rm(file(p), { force: true })
    },
    exists: async (path) =>
      stat(file(path)).then(
        () => true,
        () => false,
      ),
    read: async (path) => {
      const bytes = await readFile(file(path)).catch(() => null)
      return bytes ? { stream: new Response(new Uint8Array(bytes)).body!, contentType: 'image/jpeg' } : null
    },
    uploadToken: async () => ({ type: 'blob.generate-client-token', clientToken: 'local' }),
  }
  const put = async (path: string, bytes: Uint8Array) => {
    await mkdir(dirname(file(path)), { recursive: true })
    await writeFile(file(path), bytes)
  }
  return { store, put }
}
