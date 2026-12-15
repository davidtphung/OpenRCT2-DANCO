// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Refuses a dist/ that is not a production build: the hosted sign-in (Supabase) and the market
// backend must be compiled in, otherwise players get the demo sign-in and OFFLINE market data.
// Run before publishing: npm run verify:dist
import { readdirSync, readFileSync, existsSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync('.env.production', 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const need = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_MARKET_API_BASE'].map((k) => [k, env[k]]);
if (!existsSync('dist/assets')) {
  console.error('verify:dist: no dist/assets. Run npm run build first.');
  process.exit(1);
}
const js = readdirSync('dist/assets')
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(`dist/assets/${f}`, 'utf8'))
  .join('\n');
const missing = need.filter(([, v]) => !v || !js.includes(v)).map(([k]) => k);
if (missing.length) {
  console.error(`verify:dist: dist/ is NOT a production build (missing ${missing.join(', ')}). Rebuild with npm run build.`);
  process.exit(1);
}
console.log('verify:dist: production build OK (hosted sign-in and market backend compiled in).');
