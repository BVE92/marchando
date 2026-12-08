import { defineConfig, devices } from '@playwright/test'

const API_PORT = 3101
const WEB_PORT = 5273
const DB_PORT = 5434
const isCI = !!process.env.CI

/**
 * Boots a throwaway stack: in-memory Postgres (PGlite), the real API with the simulator off so
 * the run is deterministic, and the Vite dev server proxying to it.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: 'retain-on-failure',
    viewport: { width: 1366, height: 860 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 860 }, ...(isCI ? {} : { channel: 'msedge' }) } }],
  webServer: [
    {
      command: `pnpm exec pglite-server --db=memory:// --port=${DB_PORT} --max-connections=10 --include-database-url --run="node server/index.ts"`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env: { PORT: String(API_PORT), SIMULATION_INTERVAL_MS: '0', NODE_ENV: 'test' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm exec vite --port ${WEB_PORT} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      env: { API_URL: `http://127.0.0.1:${API_PORT}` },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
