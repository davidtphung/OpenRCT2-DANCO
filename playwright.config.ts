// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1366, height: 820 }, trace: 'off' },
  // The smoke test runs the demo sign-in, so blank out the hosted Supabase settings from .env.production
  // (variables already set when Vite starts take priority over .env files). It builds into dist-e2e so the
  // demo build can never be mistaken for the production build in dist/.
  webServer: { command: 'npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 4173', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 180_000, env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_MARKET_API_BASE: '' } },
});
