import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.ts',
  // All specs share one in-memory API, so run them one at a time.
  workers: 1,
  use: { baseURL: 'http://localhost:5190', locale: 'hu-HU' },
  webServer: [
    {
      command: 'pnpm tsx e2e/server.ts',
      url: 'http://localhost:3099/api/auth/me',
      reuseExistingServer: !process.env.CI,
      ignoreHTTPSErrors: true,
      timeout: 60_000,
      stdout: 'pipe',
    },
    {
      command: 'pnpm dev --port 5190 --strictPort --bypass-lock',
      url: 'http://localhost:5190',
      reuseExistingServer: !process.env.CI,
      env: { VITE_E2E_FAKE_BLOB: '1', API_PORT: '3099' },
    },
  ],
})
