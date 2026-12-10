/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** e2e only: upload to the in-memory test API instead of Vercel Blob. */
  readonly VITE_E2E_FAKE_BLOB?: string
}
