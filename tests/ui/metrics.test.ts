// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
import { describe, expect, it } from 'vitest';
import { computeMetrics, type EventRow } from '../../src/platform/metrics';

const row = (user: string, session: string, event: string, props: Record<string, unknown>, at = '2026-12-15T10:00:00Z'): EventRow => ({ created_at: at, user_id: user, session_id: session, event, props });

describe('dashboard metrics', () => {
  it('counts players, playtime, funnel, drop-off and features', () => {
    const rows: EventRow[] = [
      row('a', 's1', 'session_start', { touch: true }),
      row('a', 's1', 'game_start', { region: 'texas', mode: 'real', level: 'simple' }),
      row('a', 's1', 'tutorial', { step: 0 }),
      row('a', 's1', 'tutorial', { step: 3 }),
      row('a', 's1', 'play', { sec: 60, day: 10 }),
      row('a', 's1', 'play', { sec: 60, day: 40 }),
      row('a', 's1', 'build', { type: 'hall_air' }),
      row('a', 's1', 'checkpoint', { day: 90, cash: 1e8, vp: 2, town: 60, opinion: 55 }),
      row('b', 's2', 'session_start', { touch: false }, '2026-12-16T10:00:00Z'),
      row('b', 's2', 'tutorial', { step: 0 }, '2026-12-16T10:00:00Z'),
      row('b', 's2', 'play', { sec: 60, day: 2 }, '2026-12-16T10:01:00Z'),
      row('b', 's2', 'chief', { kind: 'ask' }, '2026-12-16T10:02:00Z'),
      row('a', 's3', 'play', { sec: 60, day: 200 }, '2026-12-17T10:00:00Z'),
      row('a', 's3', 'game_end', { outcome: 'won' }, '2026-12-17T10:05:00Z'),
    ];
    const m = computeMetrics(rows);
    expect(m.players).toBe(2);
    expect(m.sessions).toBe(3);
    expect(m.playMinutes).toBe(4);
    expect(m.returningPlayers).toBe(1);
    expect(m.tutorialFunnel[0]!.n).toBe(2);
    expect(m.tutorialFunnel[3]!.n).toBe(1);
    expect(m.tutorialFunnel[4]!.n).toBe(0);
    expect(m.stopDay.find((b) => b.key === '0-30 days')!.n).toBe(1);
    expect(m.stopDay.find((b) => b.key === '90-180')!.n).toBe(1);
    expect(m.stopDay.find((b) => b.key === '180-360')!.n).toBe(1);
    expect(m.builds[0]).toEqual({ key: 'hall_air', n: 1 });
    expect(m.outcomes[0]).toEqual({ key: 'won', n: 1 });
    expect(m.balance.find((b) => b.day === 90)!.n).toBe(1);
    expect(m.touchShare).toBeCloseTo(0.5);
    expect(m.dailyPlayers.length).toBe(3);
  });
});
