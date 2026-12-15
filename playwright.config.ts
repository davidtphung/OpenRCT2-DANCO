// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1366, height: 820 }, trace: 'off' },
  // The smoke test runs the demo sign-in, so blank out the hosted Supabase settings from .env.production
  // (variables already set when Vite starts take priority over .env files).
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 180_000, env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_MARKET_API_BASE: '' } },
});
