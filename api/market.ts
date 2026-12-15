// SPDX-License-Identifier: GPL-3.0-or-later
// Vercel Function entry for /api/market/* (Web signature). All logic lives in server/market.
import { handleMarketRequest } from '../server/market/handler.js';

export default {
  fetch(request: Request) {
    return handleMarketRequest(request, process.env);
  },
};
