import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { fileBlob } from './file-blob.js'

it('stores, reads and deletes photos, and refuses paths outside people/<id>/', async () => {
  const b = fileBlob(await mkdtemp(join(tmpdir(), 'blob-')))
  await b.put('people/p1/a.jpg', new Uint8Array([1, 2]))
  expect(await b.store.exists('people/p1/a.jpg')).toBe(true)
  const r = await b.store.read('people/p1/a.jpg')
  expect(new Uint8Array(await new Response(r!.stream).arrayBuffer())).toEqual(new Uint8Array([1, 2]))
  await b.store.del(['people/p1/a.jpg'])
  expect(await b.store.exists('people/p1/a.jpg')).toBe(false)
  await expect(b.put('../x.jpg', new Uint8Array([1]))).rejects.toThrow()
  await expect(b.put('people/../../x.jpg', new Uint8Array([1]))).rejects.toThrow()
})
