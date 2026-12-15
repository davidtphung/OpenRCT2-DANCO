// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Cloudflare Pages Function: serves /api/market/* with the same handler Vercel and the dev
// server use. Cloudflare has no file system, so the seed data is bundled here.
import regions from '../../../data/regions.json';
import commodities from '../../../data/commodities.json';
import { handleMarketRequest } from '../../../server/market/handler.js';
import { setSeedData } from '../../../server/market/seedData.js';

setSeedData(regions, commodities);

interface Context {
  request: Request;
  /** Environment variables and secrets set in the Cloudflare dashboard (EIA_API_KEY and so on). */
  env: Record<string, string | undefined>;
}

export function onRequest(context: Context): Promise<Response> {
  return handleMarketRequest(context.request, context.env);
}
