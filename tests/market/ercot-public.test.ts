// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Parser test from the layout of ERCOT's public real-time page (checked live 2026-12-15).
import { describe, expect, it } from 'vitest';
import { parseErcotPublic } from '../../server/market/providers/ercotPublic';

const PAGE = `<table><tr><th class="headerValueClass">Oper Day</th><th>Interval Ending</th><th>HB_HOUSTON</th><th>HB_NORTH</th></tr>
<tr><td class="labelClassCenter">12/15/2026</td><td>0400</td><td>39.50</td><td>40.10</td></tr>
<tr><td class="labelClassCenter">12/15/2026</td><td>0415</td><td>39.98</td><td>41.06</td></tr></table>`;

describe('ERCOT public real-time page', () => {
  it('reads the hub column and converts Central time to UTC', () => {
    const rows = parseErcotPublic(PAGE, 'HB_NORTH');
    expect(rows.map((r) => r.price)).toEqual([40.1, 41.06]);
    // 04:15 Central Standard Time (UTC-6) is 10:15 UTC.
    expect(new Date(rows[1]!.ms).toISOString()).toBe('2026-12-15T10:15:00.000Z');
  });
  it('returns nothing for an unknown hub', () => {
    expect(parseErcotPublic(PAGE, 'HB_NOPE')).toEqual([]);
  });
});
