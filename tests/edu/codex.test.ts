// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// M8 acceptance: every educational claim is sourced or flagged simplified, and every codex link in the game resolves.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import codex from '../../data/codex.json';
import { EVENTS, REGIONS, SCENARIOS, TECHS } from '../../src/sim';

const sources = readFileSync(new URL('../../docs/SOURCES.md', import.meta.url), 'utf8');
const ids = new Set(codex.entries.map((e) => e.id));
const glossary = new Set(codex.glossary.map((g) => g.id));

describe('Learn codex', () => {
  it('has unique ids and a glossary line for every entry', () => {
    expect(ids.size).toBe(codex.entries.length);
    for (const id of ids) expect(glossary.has(id), `glossary for ${id}`).toBe(true);
  });

  it('every claim cites a listed source or is flagged simplified', () => {
    for (const e of codex.entries) {
      expect(e.claims.length, e.id).toBeGreaterThanOrEqual(2);
      for (const c of e.claims) {
        if (c.simplified) continue;
        expect(c.sources.length, `${e.id}: "${c.text}"`).toBeGreaterThan(0);
        for (const s of c.sources) expect(sources.includes(s), `source ${s} in docs/SOURCES.md`).toBe(true);
      }
    }
  });

  it('every technology entry lists both strengths and limits (no source is magic)', () => {
    for (const e of codex.entries.filter((x) => x.category === 'technology')) {
      expect(e.strengths.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.limits.length, e.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('every "learn" link used by events and research points at a real entry', () => {
    for (const ev of EVENTS) expect(ids.has(ev.learn), `event ${ev.id} -> ${ev.learn}`).toBe(true);
    for (const t of TECHS) expect(ids.has(t.codex), `tech ${t.id} -> ${t.codex}`).toBe(true);
  });

  it('does not use other games\' trademarks', () => {
    const text = JSON.stringify(codex).toLowerCase();
    for (const word of ['catan', 'simcity', 'rollercoaster']) expect(text.includes(word)).toBe(false);
  });
});

describe('scenario and region data', () => {
  it('has the eleven regions with explainers and the teacher labs with questions', () => {
    expect(REGIONS).toHaveLength(11);
    for (const r of REGIONS) {
      expect(r.whyPrice.length).toBeGreaterThanOrEqual(2);
      const mix = Object.values(r.gridMix).reduce((a, b) => a + b, 0);
      expect(mix).toBeGreaterThan(0.97);
      expect(mix).toBeLessThan(1.03);
    }
    const labs = SCENARIOS.filter((s) => s.kind === 'teacher');
    expect(labs.length).toBeGreaterThanOrEqual(3);
    for (const l of labs) {
      expect(l.fixed).toBe(true);
      expect(l.questions!.length).toBeGreaterThanOrEqual(3);
    }
  });
});
