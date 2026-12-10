import type { BlobStore } from './blob.js'

/** In-memory Blob store for tests and the e2e server. */
export function memoryBlob() {
  const files = new Map<string, { bytes: Uint8Array; type: string }>()
  const deleted: string[][] = []
  const store: BlobStore = {
    del: async (paths) => {
      deleted.push(paths)
      for (const p of paths) files.delete(p)
    },
    exists: async (path) => files.has(path),
    read: async (path) => {
      const f = files.get(path)
      return f ? { stream: new Response(new Uint8Array(f.bytes)).body!, contentType: f.type } : null
    },
    uploadToken: async () => ({ type: 'blob.generate-client-token', clientToken: 'fake' }),
  }
  return {
    store,
    files,
    deleted,
    put: (path: string, bytes: Uint8Array, type: string) => void files.set(path, { bytes, type }),
  }
}
