// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Leaderboard: Real-World mode is rejected, entries are validated, ranking is VP desc then net
 * worth desc then fewer days, the local board persists, and (against a fake Supabase client) runs
 * are uploaded for signed-in players, retried after a failure, and never uploaded for guests.
 */
import { describe, expect, it } from 'vitest';
import { LeaderboardError, createLeaderboard, memoryStore, type Leaderboard, type LeaderboardSubmission } from '../../src/platform';
import { DEV_ENV, SUPABASE_ENV, fakeClock, fakeSupabase, sequenceIds } from './helpers';

const SCENARIO = 'scenario-texas-2026';

function run(overrides: Partial<LeaderboardSubmission> = {}): LeaderboardSubmission {
  return {
    scenarioId: SCENARIO,
    seed: 'seed-abc-123',
    mode: 'fixed',
    userId: 'dev-user-a',
    displayName: 'Ada',
    vp: 20,
    netWorth: 5_000_000,
    days: 365,
    footprintPeak: 1200,
    ...overrides,
  };
}

function devBoard(): Leaderboard {
  const clock = fakeClock();
  return createLeaderboard({ store: memoryStore(), env: DEV_ENV, now: () => (clock.advance(1000), clock.now()), newId: sequenceIds('entry') });
}

async function errorOf(rejection: Promise<unknown>): Promise<LeaderboardError> {
  const err = await rejection.then(
    () => {
      throw new Error('expected the call to reject');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(LeaderboardError);
  return err as LeaderboardError;
}

describe('leaderboard', () => {
  it('rejects Real-World mode runs and stores nothing', async () => {
    const board = devBoard();
    const err = await errorOf(board.submit(run({ mode: 'real' })));
    expect(err.code).toBe('real-world-mode-not-eligible');
    expect(await board.top(SCENARIO)).toEqual([]);
    // Anything that is not exactly 'fixed' is refused, even if a caller bypasses the types.
    const sneaky = await errorOf(board.submit(run({ mode: 'FIXED' as 'fixed' })));
    expect(sneaky.code).toBe('real-world-mode-not-eligible');
  });

  it('accepts a Fixed Scenario run and returns the stored entry', async () => {
    const board = devBoard();
    const entry = await board.submit(run({ displayName: '  Ada  ' }));
    expect(entry).toMatchObject({ id: 'entry-1', mode: 'fixed', scenarioId: SCENARIO, displayName: 'Ada', vp: 20, netWorth: 5_000_000, days: 365, footprintPeak: 1200 });
    expect(Number.isNaN(Date.parse(entry.submittedAt))).toBe(false);
    expect(await board.top(SCENARIO)).toEqual([entry]);
  });

  it('orders by VP desc, then net worth desc, then fewer days', async () => {
    const board = devBoard();
    await board.submit(run({ displayName: 'low vp, rich', vp: 10, netWorth: 99_000_000, days: 10 }));
    await board.submit(run({ displayName: 'top vp, poor, slow', vp: 30, netWorth: 1_000_000, days: 900 }));
    await board.submit(run({ displayName: 'top vp, rich, slow', vp: 30, netWorth: 2_000_000, days: 800 }));
    await board.submit(run({ displayName: 'top vp, rich, fast', vp: 30, netWorth: 2_000_000, days: 300 }));
    await board.submit(run({ displayName: 'mid vp', vp: 20, netWorth: 0, days: 1 }));
    await board.submit(run({ displayName: 'negative net worth', vp: 20, netWorth: -5, days: 1 }));

    expect((await board.top(SCENARIO)).map((e) => e.displayName)).toEqual([
      'top vp, rich, fast',
      'top vp, rich, slow',
      'top vp, poor, slow',
      'mid vp',
      'negative net worth',
      'low vp, rich',
    ]);
  });

  it('ranks an exact tie by who submitted first', async () => {
    const board = devBoard();
    await board.submit(run({ displayName: 'first' }));
    await board.submit(run({ displayName: 'second' }));
    expect((await board.top(SCENARIO)).map((e) => e.displayName)).toEqual(['first', 'second']);
  });

  it('filters by scenario and honours the limit (default 10)', async () => {
    const board = devBoard();
    for (let n = 1; n <= 12; n++) await board.submit(run({ vp: n, displayName: `p${n}` }));
    await board.submit(run({ scenarioId: 'another-scenario', vp: 999, displayName: 'elsewhere' }));

    const top = await board.top(SCENARIO);
    expect(top).toHaveLength(10);
    expect(top[0]?.vp).toBe(12);
    expect(top.every((e) => e.scenarioId === SCENARIO)).toBe(true);
    expect((await board.top(SCENARIO, 3)).map((e) => e.vp)).toEqual([12, 11, 10]);
    expect(await board.top(SCENARIO, 50)).toHaveLength(12);
    expect(await board.top(SCENARIO, 0)).toHaveLength(1); // clamped to at least one
    expect((await board.top('another-scenario')).map((e) => e.displayName)).toEqual(['elsewhere']);
    expect(await board.top('unknown-scenario')).toEqual([]);
  });

  it('rejects invalid entries with LeaderboardError("invalid")', async () => {
    const board = devBoard();
    const bad: Array<Partial<LeaderboardSubmission>> = [
      { scenarioId: '' },
      { seed: '   ' },
      { userId: '' },
      { displayName: '' },
      { vp: Number.NaN },
      { netWorth: Number.POSITIVE_INFINITY },
      { days: -1 },
      { footprintPeak: -0.5 },
      { vp: '30' as unknown as number },
    ];
    for (const overrides of bad) {
      expect((await errorOf(board.submit(run(overrides)))).code).toBe('invalid');
    }
    expect(await board.top(SCENARIO)).toEqual([]);
  });

  it('persists in the KeyValueStore and ignores corrupted data', async () => {
    const store = memoryStore();
    const first = createLeaderboard({ store, env: DEV_ENV });
    const entry = await first.submit(run());
    expect(await createLeaderboard({ store, env: DEV_ENV }).top(SCENARIO)).toEqual([entry]);

    store.setItem('plt.leaderboard', JSON.stringify([{ id: 'x', mode: 'real', scenarioId: SCENARIO }, 'junk', null]));
    expect(await createLeaderboard({ store, env: DEV_ENV }).top(SCENARIO)).toEqual([]);
    store.setItem('plt.leaderboard', 'not json');
    expect(await createLeaderboard({ store, env: DEV_ENV }).top(SCENARIO)).toEqual([]);
  });

  it('lets guests use the local board', async () => {
    const board = devBoard();
    const entry = await board.submit(run({ userId: 'guest-123456789012', displayName: 'Guest' }));
    expect(await board.top(SCENARIO)).toEqual([entry]);
  });
});

describe('leaderboard with Supabase (fake client)', () => {
  function setup() {
    const fake = fakeSupabase();
    const logs: string[] = [];
    const store = memoryStore();
    const userId = fake.nextUser.id;
    fake.session = { user: fake.nextUser, access_token: 't' };
    const board = createLeaderboard({
      store,
      env: SUPABASE_ENV,
      newId: sequenceIds('entry'),
      log: (m) => logs.push(m),
      getClient: () => Promise.resolve(fake.client),
    });
    return { fake, logs, store, board, userId };
  }

  it('inserts the run into the leaderboard table with the documented columns', async () => {
    const { fake, board, userId } = setup();
    const entry = await board.submit(run({ userId }));
    expect(fake.db.rows('leaderboard')).toEqual([
      {
        id: entry.id,
        scenario_id: SCENARIO,
        seed: 'seed-abc-123',
        mode: 'fixed',
        user_id: userId,
        display_name: 'Ada',
        vp: 20,
        net_worth: 5_000_000,
        days: 365,
        footprint_peak: 1200,
        submitted_at: entry.submittedAt,
      },
    ]);
  });

  it('never sends a Real-World run to the server', async () => {
    const { fake, board, userId } = setup();
    await errorOf(board.submit(run({ userId, mode: 'real' })));
    expect(fake.db.log).toEqual([]);
    expect(fake.db.rows('leaderboard')).toEqual([]);
  });

  it('merges the global board with this device\'s runs, ranked together', async () => {
    const { fake, board, userId } = setup();
    fake.db.rows('leaderboard').push(
      { id: 'r1', scenario_id: SCENARIO, seed: 's', mode: 'fixed', user_id: 'u-other', display_name: 'Rival', vp: 25, net_worth: 1, days: 100, footprint_peak: 5, submitted_at: '2026-01-01T00:00:00+00:00' },
      { id: 'r2', scenario_id: 'another', seed: 's', mode: 'fixed', user_id: 'u-other', display_name: 'Elsewhere', vp: 99, net_worth: 1, days: 1, footprint_peak: 5, submitted_at: '2026-01-01T00:00:00+00:00' },
      { id: 'r3', scenario_id: SCENARIO, seed: 's', mode: 'real', user_id: 'u-other', display_name: 'Not eligible', vp: 999, net_worth: 1, days: 1, footprint_peak: 5, submitted_at: '2026-01-01T00:00:00+00:00' },
    );
    const mine = await board.submit(run({ userId, vp: 30 }));
    const top = await board.top(SCENARIO);
    expect(top.map((e) => e.displayName)).toEqual(['Ada', 'Rival']);
    expect(top[0]).toEqual(mine);
    expect(top[1]?.submittedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('keeps a run locally when the upload fails and retries it later', async () => {
    const { fake, board, logs, userId } = setup();
    fake.db.failNext.push({ message: 'connection reset' });
    const entry = await board.submit(run({ userId }));
    expect(fake.db.rows('leaderboard')).toEqual([]);
    expect(logs.some((l) => l.includes('connection reset'))).toBe(true);

    // Still visible to the player, and uploaded on the next call.
    expect(await board.top(SCENARIO)).toEqual([entry]);
    expect(fake.db.rows('leaderboard').map((r) => r.id)).toEqual([entry.id]);

    // Not uploaded twice.
    await board.top(SCENARIO);
    await board.submit(run({ userId, vp: 1 }));
    expect(fake.db.rows('leaderboard')).toHaveLength(2);
  });

  it('treats "already inserted" as success when retrying', async () => {
    const { fake, board, store, userId } = setup();
    const entry = await board.submit(run({ userId }));
    // Simulate a lost response: the row is in the table but still flagged as pending locally.
    const stored = JSON.parse(store.getItem('plt.leaderboard') ?? '[]') as Array<Record<string, unknown>>;
    store.setItem('plt.leaderboard', JSON.stringify(stored.map((e) => ({ ...e, pending: true }))));
    expect(await board.top(SCENARIO)).toEqual([entry]);
    expect(fake.db.rows('leaderboard')).toHaveLength(1);
    expect((JSON.parse(store.getItem('plt.leaderboard') ?? '[]') as Array<{ pending: boolean }>)[0]?.pending).toBe(false);
  });

  it('does not upload guest runs or another account\'s pending runs', async () => {
    const { fake, board } = setup();
    await board.submit(run({ userId: 'guest-123456789012', displayName: 'Guest' }));
    await board.submit(run({ userId: 'someone-else-on-this-device', displayName: 'Sibling' }));
    expect(fake.db.rows('leaderboard')).toEqual([]);
    expect((await board.top(SCENARIO)).map((e) => e.displayName).sort()).toEqual(['Guest', 'Sibling']);
  });

  it('falls back to the local board when the server cannot be reached', async () => {
    const { fake, board, logs, userId } = setup();
    const entry = await board.submit(run({ userId }));
    fake.db.failAlways = { message: 'offline' };
    expect(await board.top(SCENARIO)).toEqual([entry]);
    expect(logs.some((l) => l.includes('offline'))).toBe(true);
  });
});
