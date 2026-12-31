import { defineConfig } from '@playwright/test';

// Uses the Microsoft Edge already installed on Windows, so no browser download is needed.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  use: { channel: 'msedge', baseURL: 'http://localhost:5174' },
  webServer: {
    command: 'npx vite --port 5174 --strictPort',
    url: 'http://localhost:5174',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
