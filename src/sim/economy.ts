// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Company finance: the monthly ledger, net worth, loans, interest, property tax,
// the nuclear decommissioning fund and bankruptcy.

import { BAL, bdef, region as regionOf } from './data';
import { levelOf } from './level';
import { derived, landValueOf, loanLimit, touch } from './derived';
import { logEvent } from './log';
import { BState, type CmdResult, type Firm, type GameState, type Ledger } from './types';
import { monthOf } from './weather';
import { gpuFleetValue } from './gpus';

export function emptyLedger(): Ledger {
  return {
    energySales: 0,
    leases: 0,
    gpuRent: 0,
    competition: 0,
    goods: 0,
    quantum: 0,
    trading: 0,
    other: 0,
    power: 0,
    fuel: 0,
    materials: 0,
    wages: 0,
    maintenance: 0,
    water: 0,
    carbon: 0,
    taxes: 0,
    interest: 0,
    community: 0,
    research: 0,
    capex: 0,
    land: 0,
  };
}

export const REVENUE_KEYS: (keyof Ledger)[] = ['energySales', 'leases', 'gpuRent', 'goods', 'quantum', 'trading', 'other'];
export const EXPENSE_KEYS: (keyof Ledger)[] = ['power', 'fuel', 'materials', 'wages', 'maintenance', 'water', 'carbon', 'taxes', 'interest', 'community', 'research', 'competition'];

export const ledgerRevenue = (l: Ledger): number => REVENUE_KEYS.reduce((s, k) => s + (l[k] ?? 0), 0);
export const ledgerExpenses = (l: Ledger): number => EXPENSE_KEYS.reduce((s, k) => s + (l[k] ?? 0), 0);

export function inventoryValue(state: GameState, firm: Firm): number {
  let v = 0;
  for (const [sym, qty] of Object.entries(firm.inv)) v += qty * (state.market.prices[sym] ?? 0);
  return v;
}

export function netWorth(state: GameState, firm: Firm): number {
  const d = derived(state)[firm.id];
  let margin = 0;
  for (const f of firm.futures) margin += f.margin + f.qty * ((state.market.prices[f.symbol] ?? f.entry) - f.entry);
  return firm.cash - firm.loan + (d?.bookValue ?? 0) + landValueOf(state, firm.id) + inventoryValue(state, firm) * 0.9 + margin + firm.decomFund + gpuFleetValue(state, firm);
}

export function doLoan(state: GameState, firmId: number, amount: number): CmdResult {
  const firm = state.firms[firmId];
  if (!firm) return { ok: false, msg: 'Unknown firm.' };
  if (amount > 0) {
    const room = loanLimit(state, firm) - firm.loan;
    if (room <= 0) return { ok: false, msg: 'The bank will not lend more against your current assets.' };
    const x = Math.min(amount, room);
    firm.loan += x;
    firm.cash += x;
    return { ok: true, msg: `Borrowed $${(x / 1e6).toFixed(1)}M.` };
  }
  const x = Math.min(-amount, firm.loan, Math.max(0, firm.cash));
  if (x <= 0) return { ok: false, msg: 'Nothing to repay, or no cash to repay with.' };
  firm.loan -= x;
  firm.cash -= x;
  return { ok: true, msg: `Repaid $${(x / 1e6).toFixed(1)}M.` };
}

/** Day end: decommissioning fund, automatic overdraft borrowing, and the bankruptcy clock. */
export function dailyFinance(state: GameState): void {
  const D = derived(state);
  for (const firm of state.firms) {
    if (!firm.alive) continue;
    const d = D[firm.id]!;
    for (const b of d.gens) {
      const def = bdef(b.type);
      if (!def.nuclear || b.state !== BState.On) continue;
      const pay = (b.paid * def.nuclear.decomShare) / (25 * 360);
      firm.cash -= pay;
      firm.decomFund += pay;
      firm.ledger.maintenance += pay;
    }
    if (firm.cash < 0) {
      const room = loanLimit(state, firm) - firm.loan;
      const x = Math.min(room, -firm.cash);
      if (x > 0) {
        firm.loan += x;
        firm.cash += x;
      }
    }
    if (firm.cash < -1) {
      firm.negCashDays += 1;
      if (firm.negCashDays === 1 && firm.isPlayer) {
        logEvent(state, 'bad', 'You are out of cash and out of credit. Sell assets, cut costs or you will be bankrupt in 60 days.', { firm: firm.id });
      }
      if (firm.negCashDays >= 60) bankrupt(state, firm);
    } else firm.negCashDays = 0;
  }
}

function bankrupt(state: GameState, firm: Firm): void {
  if (firm.isPlayer) {
    firm.alive = false;
    state.outcome = { status: 'lost', winner: -1, reason: 'Bankruptcy: your firm ran out of cash and credit.', day: Math.floor(state.tick / 24) };
    logEvent(state, 'bad', 'Your firm is bankrupt.', { firm: firm.id });
    return;
  }
  // Rivals are restructured rather than removed, so the map stays contested.
  firm.loan *= 0.4;
  firm.cash = 40e6;
  firm.negCashDays = 0;
  firm.reputation = Math.max(10, firm.reputation - 20);
  logEvent(state, 'info', `${firm.name} went through a debt restructuring.`, { firm: firm.id });
  touch(state);
}

/** Month end: interest, property tax (less any incentive), then archive the ledger. */
export function monthlyFinance(state: GameState): void {
  const reg = regionOf(state.cfg.regionId);
  const D = derived(state);
  const month = monthOf(state.tick);
  for (const firm of state.firms) {
    if (!firm.alive) continue;
    const d = D[firm.id]!;
    const rate = (BAL.interestRate + (firm.reputation < 40 ? 0.02 : 0)) * levelOf(state).interest;
    const interest = (firm.loan * rate) / 12;
    const tax = ((d.bookValue + landValueOf(state, firm.id)) * reg.incentives.propertyTaxRate) / 12;
    firm.cash -= interest + tax;
    firm.ledger.interest += interest;
    firm.ledger.taxes += tax;
    const l = firm.ledger;
    firm.history.push({ month, cash: firm.cash, netWorth: netWorth(state, firm), revenue: ledgerRevenue(l), expenses: ledgerExpenses(l), capex: l.capex + l.land, ledger: { ...l } });
    if (firm.history.length > 240) firm.history.shift();
    firm.ledger = emptyLedger();
  }
}
