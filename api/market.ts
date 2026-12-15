// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Vercel Function entry for /api/market/* (Web signature). All logic lives in server/market.
import { handleMarketRequest } from '../server/market/handler.js';

export default {
  fetch(request: Request) {
    return handleMarketRequest(request, process.env);
  },
};
