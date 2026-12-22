import { defineConfig, devices } from '@playwright/test';

// It is wiped and re-seeded every time `npx playwright test` starts the backend.
const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/leave_management_e2e?schema=public';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: 0,
  reporter: 'html',

  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: [
    {
      command: 'npm run start:e2e',
      cwd: '../../backend',
      url: 'http://localhost:3000/api/docs',
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        SLACK_WEBHOOK_ENCRYPTION_KEY: '0'.repeat(64),
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'npm start',
      url: 'http://localhost:4200',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
