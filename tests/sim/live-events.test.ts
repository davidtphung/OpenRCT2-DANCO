// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { describe, expect, it } from 'vitest';
import { newGame, region, seedBaseline } from '../../src/sim';

describe('live hazards at game start', () => {
  it('starts the matching event card and says where it came from', () => {
    const baseline = { ...seedBaseline(region('texas'), 'real'), liveEvents: [{ event: 'heat-wave', label: 'Excessive Heat Warning', source: 'NWS' }, { event: 'not-a-card', label: 'x', source: 'NWS' }] };
    const s = newGame({ seed: 1, regionId: 'texas', scenarioId: 'open-charter', companyName: 'T', baseline });
    expect(s.events.map((e) => e.id)).toContain('heat-wave');
    expect(s.log.some((l) => l.text.includes('Excessive Heat Warning'))).toBe(true);
  });
});
