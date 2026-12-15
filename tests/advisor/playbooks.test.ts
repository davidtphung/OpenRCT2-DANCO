// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// "Fix the global footprint" and other goals become a plan and orders built from the game's state.
import { describe, expect, it } from 'vitest';
import { playbookFor } from '../../src/advisor/playbooks';
import { newGame, region, seedBaseline } from '../../src/sim';

const start = () => newGame({ seed: 5, regionId: 'ohio', scenarioId: 'open-charter', companyName: 'T', baseline: seedBaseline(region('ohio'), 'fixed'), level: 'simple' });

describe('goal playbooks', () => {
  it('plans for the global footprint with research and a pact', () => {
    const p = playbookFor(start(), 'fix the global footprint')!;
    expect(p.goal).toMatch(/Footprint/);
    expect(p.plan).toMatch(/Global Footprint is \d+/);
    expect(p.actions).toContainEqual({ do: 'research', tech: 'ccs' });
    expect(p.actions).toContainEqual({ do: 'pact' });
  });

  it('recognises other goals and ignores plain questions', () => {
    const s = start();
    expect(playbookFor(s, 'help me raise public opinion')!.goal).toMatch(/opinion/);
    expect(playbookFor(s, 'make more money')!.goal).toMatch(/money/);
    expect(playbookFor(s, 'stop the blackouts')!.goal).toMatch(/blackouts/);
    expect(playbookFor(s, 'what is the footprint?')).toBeNull();
  });
});
