// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Every change a firm can make to the world goes through one command object.
// That keeps the simulation deterministic (state + commands = replay), lets the
// rival AI and the player share the same rules, and gives undo/redo one place
// to hook in.

import { doBid, doBuild, doDemolish, doInterconnect, doRoad, doSellParcel, doToggle, doUndo } from './build';
import { doCommunity, doWaterDeal } from './community';
import { doRush } from './build';
import { TECH, scenario as scenarioOf } from './data';
import { derived } from './derived';
import { doLoan } from './economy';
import { doBuyGpus, doGpuContract, doSellGpus } from './gpus';
import { doRivalOp } from './rivalry';
import { doBuyListing } from './land';
import { doCloseFuture, doContract, doFuture, doPpa, doTrade } from './market';
import { doAlliance, doAnswerOffer, doEmbargo, doOffer, doPact } from './trade';
import type { CmdResult, Command, GameState } from './types';

const fail = (msg: string): CmdResult => ({ ok: false, msg });

export function applyCommand(state: GameState, cmd: Command): CmdResult {
  if (state.outcome.status !== 'playing' && !state.flags.freePlay && cmd.t !== 'tutorial') return fail('The game is over.');
  const res = run(state, cmd);
  // A fresh action invalidates the redo stack.
  if (res.ok && 'firm' in cmd && cmd.firm === 0 && cmd.t !== 'undo' && cmd.t !== 'redo' && (cmd.t === 'build' || cmd.t === 'road' || cmd.t === 'demolish')) {
    if (!state.flags.redoing) state.redo = [];
  }
  return res;
}

function run(state: GameState, cmd: Command): CmdResult {
  switch (cmd.t) {
    case 'build':
      return doBuild(state, cmd.firm, cmd.type, cmd.x, cmd.y);
    case 'road':
      return doRoad(state, cmd.firm, cmd.tiles);
    case 'demolish':
      return doDemolish(state, cmd.firm, cmd.x, cmd.y);
    case 'toggle':
      return doToggle(state, cmd.firm, cmd.uid);
    case 'bid':
      return doBid(state, cmd.firm, cmd.parcel, cmd.amount);
    case 'sellParcel':
      return doSellParcel(state, cmd.firm, cmd.parcel);
    case 'interconnect':
      return doInterconnect(state, cmd.firm, cmd.parcel, cmd.mw);
    case 'loan':
      return doLoan(state, cmd.firm, cmd.amount);
    case 'research': {
      const firm = state.firms[cmd.firm];
      if (!firm) return fail('Unknown firm.');
      if (cmd.tech === null) {
        firm.researching = null;
        return { ok: true, msg: 'Research paused.' };
      }
      const tech = TECH[cmd.tech];
      if (!tech) return fail('Unknown technology.');
      if (firm.techs.includes(tech.id)) return fail('Already researched.');
      const missing = tech.requires.filter((r) => !firm.techs.includes(r));
      if (missing.length) return fail(`Requires: ${missing.map((m) => TECH[m]?.name ?? m).join(', ')}.`);
      if (firm.researching !== tech.id) firm.researchPts = Math.min(firm.researchPts, tech.cost * 0.5);
      firm.researching = tech.id;
      return { ok: true, msg: `Researching ${tech.name}.` };
    }
    case 'rdBudget': {
      const firm = state.firms[cmd.firm];
      if (!firm) return fail('Unknown firm.');
      firm.rdBudgetDay = Math.max(0, Math.min(400000, cmd.perDay));
      return { ok: true, msg: `R&D budget set to $${Math.round(firm.rdBudgetDay / 1000)}k per day.` };
    }
    case 'leaseMult': {
      const firm = state.firms[cmd.firm];
      if (!firm) return fail('Unknown firm.');
      firm.leaseMult = Math.max(0.6, Math.min(1.6, cmd.mult));
      return { ok: true, msg: `Lease price set to ${Math.round(firm.leaseMult * 100)}% of the market rate.` };
    }
    case 'ppa':
      return doPpa(state, cmd.firm, cmd.mw, cmd.months);
    case 'ccs': {
      const firm = state.firms[cmd.firm];
      if (!firm) return fail('Unknown firm.');
      if (cmd.on && !derived(state)[cmd.firm]?.fx.ccs && !scenarioOf(state.cfg.scenarioId).allTech) return fail('Research carbon capture first.');
      firm.ccsOn = cmd.on;
      return { ok: true, msg: `Carbon capture ${cmd.on ? 'running' : 'off'}.` };
    }
    case 'trade':
      return doTrade(state, cmd.firm, cmd.symbol, cmd.qty);
    case 'contract':
      return doContract(state, cmd.firm, cmd.symbol, cmd.qtyDay, cmd.months);
    case 'future':
      return doFuture(state, cmd.firm, cmd.symbol, cmd.qty, cmd.months);
    case 'closeFuture':
      return doCloseFuture(state, cmd.firm, cmd.id);
    case 'offer':
      return doOffer(state, cmd.firm, cmd.to, cmd.give, cmd.take, cmd.cash);
    case 'answerOffer':
      return doAnswerOffer(state, cmd.firm, cmd.id, cmd.accept);
    case 'embargo':
      return doEmbargo(state, cmd.firm, cmd.target, cmd.on);
    case 'alliance':
      return doAlliance(state, cmd.firm, cmd.target);
    case 'pact':
      return doPact(state, cmd.firm);
    case 'community':
      return doCommunity(state, cmd.firm, cmd.amount);
    case 'undo':
      return doUndo(state, cmd.firm);
    case 'redo': {
      const next = state.redo.pop();
      if (!next) return fail('Nothing to redo.');
      state.flags.redoing = 1;
      const r = run(state, next);
      state.flags.redoing = 0;
      return r.ok ? { ...r, msg: `Redo: ${r.msg}` } : r;
    }
    case 'rush':
      return doRush(state, cmd.firm, cmd.uid);
    case 'waterDeal':
      return doWaterDeal(state, cmd.firm, cmd.qtyDay, cmd.months);
    case 'buyGpus':
      return doBuyGpus(state, cmd.firm, cmd.chip, cmd.qty);
    case 'sellGpus':
      return doSellGpus(state, cmd.firm, cmd.chip, cmd.qty);
    case 'gpuContract':
      return doGpuContract(state, cmd.firm, cmd.chip, cmd.months);
    case 'rivalOp':
      return doRivalOp(state, cmd.firm, cmd.target, cmd.op);
    case 'buyListing':
      return doBuyListing(state, cmd.firm, cmd.parcel);
    case 'tutorial':
      state.tutorialStep = cmd.step;
      return { ok: true, msg: '' };
  }
}
