import { del } from '@vercel/blob'

/** Narrow interface so tests can fake the private Blob store. */
export interface BlobStore {
  del(paths: string[]): Promise<void>
}

export const vercelBlob: BlobStore = {
  async del(paths) {
    if (paths.length) await del(paths)
  },
}
