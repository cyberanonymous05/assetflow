import { defineConfig } from '@playwright/test';

/**
 * E2E tests — require the full stack:
 *   pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
