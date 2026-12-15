// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Timelapse cuts must land on the song's beat grid for any number of captured frames.
import { describe, expect, it } from 'vitest';
import { CLIP_LENGTHS, frameAt, planCuts } from '../../src/ui/timelapse';
import { TRACKS } from '../../src/game/audio';

describe('beat-synced timelapse', () => {
  it('offers 30 seconds to 4 minutes', () => {
    expect(CLIP_LENGTHS[0]).toBe(30);
    expect(CLIP_LENGTHS[CLIP_LENGTHS.length - 1]).toBe(240);
  });

  it('every track has a measured tempo', () => {
    for (const t of TRACKS) {
      expect(t.bpm).toBeGreaterThanOrEqual(70);
      expect(t.bpm).toBeLessThanOrEqual(170);
      expect(t.beat).toBeGreaterThanOrEqual(0);
    }
  });

  it('cuts on beat subdivisions and walks through every part of the recording', () => {
    for (const frames of [3, 40, 250, 600]) {
      for (const seconds of CLIP_LENGTHS) {
        const bpm = 123.05;
        const offset = 0.4;
        const plan = planCuts(frames, seconds, bpm, offset);
        const beat = 60 / bpm;
        expect(plan.cut / beat).toBeCloseTo(plan.beatsPerCut);
        expect(plan.cut).toBeGreaterThanOrEqual(0.16);
        // The frame only changes exactly at cut boundaries.
        let last = frameAt(0, frames, plan, offset);
        for (let t = 0; t < seconds; t += 0.01) {
          const f = frameAt(t, frames, plan, offset);
          if (f !== last) {
            const k = (t - offset) / plan.cut;
            expect(Math.abs(k - Math.round(k))).toBeLessThan(0.01 / plan.cut + 1e-6);
            expect(f).toBeGreaterThan(last);
            last = f;
          }
        }
        expect(frameAt(seconds - 0.01, frames, plan, offset)).toBeGreaterThan(frames * 0.5 - 1);
      }
    }
  });
});
