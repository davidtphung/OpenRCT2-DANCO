// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Supabase Edge Function entry for the market backend. Bundled into
// supabase/functions/api/market.js by `npm run build:edge`, so Deno never sees our
// Node-style `.js` import paths. Serves the same routes as /api/market/* on other hosts.
import regions from '../data/regions.json';
import commodities from '../data/commodities.json';
import { handleMarketRequest } from './market/handler.js';
import { setSeedData } from './market/seedData.js';

declare const Deno: { serve(h: (r: Request) => Response | Promise<Response>): void; env: { toObject(): Record<string, string> } };

setSeedData(regions, commodities);

Deno.serve((request: Request) => {
  const url = new URL(request.url);
  // Supabase may pass /api/market/... or /functions/v1/api/market/...; the handler wants /api/market/...
  const at = url.pathname.indexOf('/api/market');
  url.pathname = at >= 0 ? url.pathname.slice(at) : '/api/market';
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
  }
  const forward = async () => new Request(url, { method: request.method, headers: request.headers, body: request.method === 'POST' ? await request.text() : undefined });
  return forward().then((r) => handleMarketRequest(r, Deno.env.toObject()));
});
