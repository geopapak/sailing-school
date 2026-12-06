import { defineConfig, devices } from '@playwright/test';

const PORT = 5395;
// Every PR runs Chromium. The release PR sets ALL_BROWSERS=1.
const all = process.env.ALL_BROWSERS === '1';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.out',
  forbidOnly: !!process.env.CI,
  reporter: 'line',
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: { command: `npx vite preview --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    ...(all
      ? [
          { name: 'webkit', use: devices['Desktop Safari'] },
          { name: 'firefox', use: devices['Desktop Firefox'] },
        ]
      : []),
  ],
});
