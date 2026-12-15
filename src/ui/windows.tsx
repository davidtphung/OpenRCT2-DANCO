// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// In-game windows: Land, Power, Finance, Market, Trade, Research, Operations,
// Town, Goals, Learn and System. Each reads the state and sends commands.

import { useEffect, useMemo, useState } from 'preact/hooks';
import codex from '@data/codex.json';
import {
  BAL,
  leagueTable,
  type LeagueRow,
  permitPenalty,
  RIVAL_OPS,
  rivalOpBlocked,
  type RivalOp,
  COMMODITIES,
  COMMODITY,
  EVENT,
  EXPENSE_KEYS,
  PARCEL_TYPES,
  REVENUE_KEYS,
  RIVAL,
  TECHS,
  TECH,
  avgReliability,
  bdef,
  dateLabel,
  dayOf,
  evaluateOffer,
  derived,
  describeGoods,
  firmMW,
  fmtTemp,
  goodPrice,
  inventoryValue,
  leaseRate,
  ledgerExpenses,
  ledgerRevenue,
  loanLimit,
  makeEnv,
  minBid,
  netWorth,
  objectiveStatus,
  opinionParts,
  outputScore,
  parcelName,
  ppaQuote,
  region as regionOf,
  scenario as scenarioOf,
  spreadFor,
  type GameState,
  type HallClass,
  type Ledger,
  townDemandFactor,
  townLabel,
  townSize,
  waterDeal,
  waterDealPrice,
} from '../sim';
import type { SaveSummary } from '../platform';
import { fetchGpuBoard, seededSnapshot } from '../market/client';
import { FUEL_COLOR, FUEL_LABEL } from '../render/iso';
import type { Game } from '../game/controller';
import { money, mw, pct, price, qty, signedPct } from './fmt';
import { RateCard, SaveList } from './screens';
import { ComputeWin } from './ComputeWin';
import { auth, loadGame, saves, snapshots, sync } from './session';
import { setTelemetryOn, telemetryOn } from '../platform/telemetry';
import { BadgeTag, Bar, DispatchChart, LineChart, Meter, Spark, Term, Win } from './widgets';

export type WinId = 'land' | 'power' | 'finance' | 'market' | 'compute' | 'trade' | 'research' | 'ops' | 'town' | 'goals' | 'learn' | 'system';
export const WINDOWS: { id: WinId; title: string; short: string; key: string }[] = [
  { id: 'land', title: 'Land office', short: 'Land', key: 'G' },
  { id: 'power', title: 'Power', short: 'Power', key: 'P' },
  { id: 'finance', title: 'Finance', short: 'Finance', key: 'F' },
  { id: 'market', title: 'Commodities market', short: 'Market', key: 'M' },
  { id: 'compute', title: 'Compute market', short: 'Compute', key: 'X' },
  { id: 'trade', title: 'Rivals and trade', short: 'Trade', key: 'T' },
  { id: 'research', title: 'Research', short: 'Research', key: 'E' },
  { id: 'ops', title: 'Operations', short: 'Ops', key: 'O' },
  { id: 'town', title: 'Town and footprint', short: 'Town', key: 'C' },
  { id: 'goals', title: 'Goals and standings', short: 'Goals', key: 'V' },
  { id: 'learn', title: 'Learn', short: 'Learn', key: 'H' },
  { id: 'system', title: 'Save and settings', short: 'System', key: 'Ctrl+S' },
];

interface WP {
  game: Game;
  onClose: () => void;
  onLearn: (id: string) => void;
}

export function GameWindows(props: { game: Game; open: WinId[]; onClose: (id: WinId) => void; learn: string | null; onLearn: (id: string) => void; onSelectParcel: (id: number) => void; onSave: (kind: 'auto' | 'manual') => Promise<void>; onReport: () => void; userLabel: string }) {
  const { game, open } = props;
  const wp = (id: WinId): WP => ({ game, onClose: () => props.onClose(id), onLearn: props.onLearn });
  return (
    <>
      {open.includes('land') && <LandWin {...wp('land')} onSelect={props.onSelectParcel} />}
      {open.includes('power') && <PowerWin {...wp('power')} />}
      {open.includes('finance') && <FinanceWin {...wp('finance')} />}
      {open.includes('market') && <MarketWin {...wp('market')} />}
      {open.includes('compute') && <ComputeWin {...wp('compute')} />}
      {open.includes('trade') && <TradeWin {...wp('trade')} />}
      {open.includes('research') && <ResearchWin {...wp('research')} />}
      {open.includes('ops') && <OpsWin {...wp('ops')} />}
      {open.includes('town') && <TownWin {...wp('town')} />}
      {open.includes('goals') && <GoalsWin {...wp('goals')} onReport={props.onReport} />}
      {open.includes('learn') && <LearnWin {...wp('learn')} entry={props.learn} />}
      {open.includes('system') && <SystemWin {...wp('system')} onSave={props.onSave} userLabel={props.userLabel} />}
    </>
  );
}

// ---------------------------------------------------------------- land

function LandWin(props: WP & { onSelect: (id: number) => void }) {
  const s = props.game.state;
  const [filter, setFilter] = useState<'sale' | 'mine' | 'all'>(s.parcels.some((p) => p.owner === 0) ? 'all' : 'sale');
  const day = dayOf(s.tick);
  const rows = s.parcels
    .filter((p) => p.owner !== -2 && (filter === 'all' || (filter === 'sale' ? p.owner === -1 || (!!p.listing && p.owner > 0) : p.owner === 0)))
    .sort((a, b) => (a.owner === 0 ? -1 : 0) - (b.owner === 0 ? -1 : 0) || (b.auction ? 1 : 0) - (a.auction ? 1 : 0) || b.gridMW - a.gridMW);
  return (
    <Win title="Land office" onClose={props.onClose} width={640} id="land">
      <p class="muted">
        Every parcel is <Term id="powered-land" onLearn={props.onLearn}>powered land</Term>: it comes with a grid allotment, water rights and a market-roll token. Click a row to see it on the map and bid.
      </p>
      <div class="row" style={{ marginBottom: '6px' }} role="radiogroup" aria-label="Filter parcels">
        {(['sale', 'mine', 'all'] as const).map((f) => (
          <button key={f} class={`btn small ${filter === f ? 'on' : ''}`} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}>
            {f === 'sale' ? 'For sale' : f === 'mine' ? 'Yours' : 'All'}
          </button>
        ))}
      </div>
      <div style={{ maxHeight: '46vh', overflow: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Parcel</th>
              <th>Type</th>
              <th>Roll</th>
              <th class="right">Grid MW</th>
              <th class="right">Water</th>
              <th class="right">Sun/Wind/Heat</th>
              <th class="right">Price</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const owner = p.owner >= 0 ? s.firms[p.owner] : undefined;
              return (
                <tr key={p.id} class="click" onClick={() => props.onSelect(p.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && props.onSelect(p.id)} data-parcel={p.id}>
                  <td>
                    <b>{parcelName(p)}</b>
                  </td>
                  <td>{PARCEL_TYPES[p.type]?.name}</td>
                  <td>{p.token ? `${p.token}: ${COMMODITY[p.yield ?? '']?.name ?? p.yield}` : 'none'}</td>
                  <td class="right num">{p.gridMW}</td>
                  <td class="right num">{p.waterAF}</td>
                  <td class="right num">
                    {Math.round(p.solar * 100)}/{Math.round(p.wind * 100)}/{Math.round(p.heat * 100)}
                  </td>
                  <td class="right num">
                    {owner && p.listing && p.owner !== 0 ? (
                      <span title={`Listed for resale by ${owner.name}`} data-testid="listing-row">
                        {money(p.listing.price)}{' '}
                        <span class="tag" style={{ borderColor: owner.color }}>
                          {s.buildings.some((b) => b.parcel === p.id) ? 'SITE' : 'RESALE'} {owner.short}
                        </span>
                      </span>
                    ) : owner ? (
                      <span>
                        <i class="swatch" style={{ background: owner.color }} />
                        {owner.short}
                      </span>
                    ) : p.auction ? (
                      <span title={`High bid by ${s.firms[p.auction.highFirm]?.name}`}>
                        {money(minBid(p))} <span class="tag">AUCTION {Math.max(0, p.auction.endsDay - day)}d</span>
                      </span>
                    ) : (
                      money(p.price)
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Win>
  );
}

// ---------------------------------------------------------------- power

function whyPrice(s: GameState): string {
  const g = s.grid;
  const fuel = FUEL_LABEL[g.marginalFuel] ?? g.marginalFuel;
  let text = `Demand is ${g.demandMW.toFixed(0)} MW against ${g.supplyMW.toFixed(0)} MW available (reserve margin ${pct(Math.max(0, g.reserve))}). The last plant needed to meet demand is ${fuel.toLowerCase()}, so its running cost sets the price for everyone: $${g.price.toFixed(0)}/MWh.`;
  if (g.shedTownMW > 1 || g.shedIndustryMW > 1) text += ` There is not enough supply: ${g.shedIndustryMW.toFixed(0)} MW of industry is curtailed${g.shedTownMW > 1 ? ` and ${g.shedTownMW.toFixed(0)} MW of the town is blacked out` : ''}. The price is at the cap.`;
  else if (g.reserve < 0.08) text += ' Supply is tight, so a scarcity premium is being added.';
  else if (g.price < g.avgPrice * 0.6) text += ' Cheap wind, solar or baseload is covering most of demand right now, which is when storage charges.';
  const gasMult = (s.market.prices.gas ?? 0) / (COMMODITY.gas?.basePrice ?? 1);
  if (g.marginalFuel === 'gas' && gasMult > 1.3) text += ` Natural gas is ${Math.round((gasMult - 1) * 100)}% above its seed price, and that passes straight through.`;
  return text;
}

function PowerWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const [tab, setTab] = useState('Dispatch');
  const firm = s.firms[0]!;
  const d = derived(s)[0]!;
  const reg = regionOf(s.cfg.regionId);
  const g = s.grid;
  const [ppaMW, setPpaMW] = useState(20);
  const [ppaMonths, setPpaMonths] = useState(24);
  const day = dayOf(s.tick);
  const ppaActive = firm.ppaUntilDay > day && firm.ppaMW > 0;
  const days = Math.max(1, day);
  return (
    <Win title="Power" onClose={props.onClose} width={620} tabs={['Dispatch', 'Rate card', 'Contract', 'Your plants']} tab={tab} onTab={setTab} id="power">
      {tab === 'Dispatch' && (
        <div class="col">
          <DispatchChart state={s} />
          <div class="note" data-testid="why-price">
            <b>
              Why is the price what it is? <Term id="merit-order" onLearn={props.onLearn}>(merit order)</Term>
            </b>{' '}
            {whyPrice(s)}
          </div>
          <dl class="kv">
            <dt>Regional reliability (30 days)</dt>
            <dd>{g.relDemand > 0 ? pct(g.relServed / g.relDemand, 3) : 'n/a'}</dd>
            <dt>Your load / generation</dt>
            <dd>
              {mw(firm.live.loadMW)} / {mw(firm.live.genMW)}
            </dd>
            <dt>Grid exchange</dt>
            <dd>
              {firm.live.importMW > 0.05 ? `importing ${mw(firm.live.importMW)}` : `exporting ${mw(firm.live.exportMW)}`} of {mw(firm.live.gridCapMW)} interconnection
            </dd>
            <dt>Shed / curtailed</dt>
            <dd>
              {mw(firm.live.shedMW)} shed, {mw(firm.live.curtailedMW)} curtailed
            </dd>
            <dt>Your reliability (12 months)</dt>
            <dd>{pct(avgReliability(firm), 3)}</dd>
            <dt>Utility-built peakers so far</dt>
            <dd>{g.utilityAddedMW} MW</dd>
          </dl>
        </div>
      )}
      {tab === 'Rate card' && (
        <div class="col">
          <RateCard region={reg} snapshot={snapshots.get(reg.id) ?? seededSnapshot(reg.id)} onLearn={props.onLearn} />
          <div class="note">
            <b>This game's baseline</b> ({s.cfg.baseline.mode === 'fixed' ? 'Fixed Scenario Mode' : 'Real-World Mode'}): wholesale ${s.cfg.baseline.wholesaleUsdMWh.toFixed(2)}/MWh, industrial retail {s.cfg.baseline.retailIndustrialCents.toFixed(2)} ¢/kWh, captured {s.cfg.baseline.fetchedAt.slice(0, 10)}.
            The simulated price is scaled so its average matches that wholesale figure; game time runs faster than real time, so seasons and events move prices from there.
          </div>
        </div>
      )}
      {tab === 'Contract' && (
        <div class="col">
          <p>
            You pay for imported energy plus a delivery charge of <b>${(g.deliveryAdder).toFixed(1)}/MWh</b> (more on-peak, less overnight: <Term id="time-of-use" onLearn={props.onLearn} />), and a monthly{' '}
            <Term id="demand-charge" onLearn={props.onLearn} /> of ${reg.market.demandChargeUsdKwMonth}/kW on your highest import. Power you generate and use on site avoids all of that.
          </p>
          <dl class="kv">
            <dt>Current energy price plan</dt>
            <dd>{ppaActive ? `Fixed: ${firm.ppaMW} MW at $${firm.ppaPrice.toFixed(2)}/MWh for ${Math.ceil((firm.ppaUntilDay - day) / 30)} more months` : 'Index-linked: the hourly wholesale price'}</dd>
            <dt>Average wholesale price lately</dt>
            <dd>${g.avgPrice.toFixed(2)}/MWh</dd>
            <dt>Fixed-price quote today</dt>
            <dd>${ppaQuote(s).toFixed(2)}/MWh</dd>
          </dl>
          <div class="note">
            <b>
              <Term id="index-linked" onLearn={props.onLearn}>Index-linked</Term>
            </b>{' '}
            is cheapest on average but you ride every spike. A{' '}
            <b>
              <Term id="ppa" onLearn={props.onLearn}>fixed contract</Term>
            </b>{' '}
            costs a premium and gives a stable bill. <b>Self-generation</b> swaps the bill for capital, fuel and risk of your own.
          </div>
          <div class="row">
            <label>
              MW <input type="number" min={1} max={2000} value={ppaMW} onInput={(e) => setPpaMW(Number((e.target as HTMLInputElement).value))} style={{ width: '90px' }} />
            </label>
            <label>
              Months <input type="number" min={6} max={120} value={ppaMonths} onInput={(e) => setPpaMonths(Number((e.target as HTMLInputElement).value))} style={{ width: '80px' }} />
            </label>
            <button class="btn primary" onClick={() => game.exec({ t: 'ppa', firm: 0, mw: ppaMW, months: ppaMonths })}>
              Sign fixed-price contract
            </button>
            {ppaActive && (
              <button class="btn" onClick={() => game.exec({ t: 'ppa', firm: 0, mw: 0, months: 0 })}>
                Return to index (early-exit fee)
              </button>
            )}
          </div>
        </div>
      )}
      {tab === 'Your plants' && (
        <div class="col">
          {Object.keys(firm.stats.plants).length === 0 ? (
            <p class="muted">You have no power plants. Imported power costs the wholesale price plus delivery.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th class="right">MW</th>
                  <th class="right">
                    <Term id="capacity-factor" onLearn={props.onLearn}>Capacity factor</Term>
                  </th>
                  <th class="right">Energy</th>
                  <th class="right">
                    <Term id="lcoe" onLearn={props.onLearn}>$/MWh</Term>
                  </th>
                  <th class="right">tCO2/MWh</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(firm.stats.plants).map(([fuel, ps]) => {
                  const cap = d.fuelMW[fuel] ?? 0;
                  const cost = (ps.capex / 25) * Math.max(0.5, days / 360) + ps.fuelCost + ps.om;
                  return (
                    <tr key={fuel}>
                      <td>
                        <i class="swatch" style={{ background: FUEL_COLOR[fuel] }} />
                        {FUEL_LABEL[fuel] ?? fuel}
                      </td>
                      <td class="right num">{cap}</td>
                      <td class="right num">{cap > 0 ? pct(Math.min(1, ps.mwh / (cap * days * 24))) : 'n/a'}</td>
                      <td class="right num">{qty(ps.mwh)} MWh</td>
                      <td class="right num">{ps.mwh > 0 ? (cost / ps.mwh).toFixed(0) : 'n/a'}</td>
                      <td class="right num">{ps.mwh > 0 ? (ps.emissions / ps.mwh).toFixed(2) : 'n/a'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div class="row">
            <button class={`btn small ${firm.ccsOn ? 'on' : ''}`} aria-pressed={firm.ccsOn} onClick={() => game.exec({ t: 'ccs', firm: 0, on: !firm.ccsOn })}>
              Carbon capture: {firm.ccsOn ? 'on' : 'off'}
            </button>
            <span class="dim">Captures 85% of stack CO2 for 12% of output and $9/MWh. Needs research.</span>
          </div>
          <dl class="kv">
            <dt>Used nuclear fuel stored</dt>
            <dd>
              {firm.waste.toFixed(0)} of {d.wasteCap} units
            </dd>
            <dt>Decommissioning fund</dt>
            <dd>{money(firm.decomFund)}</dd>
          </dl>
        </div>
      )}
    </Win>
  );
}

// ---------------------------------------------------------------- finance

const LEDGER_LABEL: Record<keyof Ledger, string> = {
  energySales: 'Energy sales',
  leases: 'Compute leases',
  gpuRent: 'GPU rental',
  competition: 'Competitive moves and fines',
  goods: 'Goods sold',
  quantum: 'Quantum contracts',
  trading: 'Trading and deals',
  other: 'Credits and other',
  power: 'Power bought',
  fuel: 'Fuel',
  materials: 'Materials',
  wages: 'Wages',
  maintenance: 'Upkeep',
  water: 'Water',
  carbon: 'Carbon',
  taxes: 'Property tax',
  interest: 'Interest',
  community: 'Community',
  research: 'Research',
  capex: 'Construction',
  land: 'Land',
};

function FinanceWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const [tab, setTab] = useState('This month');
  const last = firm.history[firm.history.length - 1];
  const limit = loanLimit(s, firm);
  const line = (k: keyof Ledger, negative: boolean) => {
    const now = firm.ledger[k] ?? 0;
    const prev = last?.ledger[k] ?? 0;
    return Math.abs(now) + Math.abs(prev) < 1 ? null : (
      <tr key={k}>
        <td>{LEDGER_LABEL[k]}</td>
        <td class={`right num ${negative ? 'neg' : 'pos'}`}>{money(negative ? -now : now)}</td>
        <td class="right num muted">{last ? money(negative ? -prev : prev) : ''}</td>
      </tr>
    );
  };
  return (
    <Win title="Finance" onClose={props.onClose} width={480} tabs={['This month', 'History', 'Loan']} tab={tab} onTab={setTab} id="finance">
      {tab === 'This month' && (
        <div>
          <dl class="kv">
            <dt>Cash</dt>
            <dd>{money(firm.cash)}</dd>
            <dt>Net worth</dt>
            <dd data-testid="net-worth">{money(netWorth(s, firm))}</dd>
            <dt>Stockpile value</dt>
            <dd>{money(inventoryValue(s, firm))}</dd>
          </dl>
          <table style={{ marginTop: '8px' }}>
            <thead>
              <tr>
                <th />
                <th class="right">This month</th>
                <th class="right">Last month</th>
              </tr>
            </thead>
            <tbody>
              {REVENUE_KEYS.map((k) => line(k, false))}
              {EXPENSE_KEYS.map((k) => line(k, true))}
              <tr>
                <td>
                  <b>Operating result</b>
                </td>
                <td class="right num">
                  <b>{money(ledgerRevenue(firm.ledger) - ledgerExpenses(firm.ledger))}</b>
                </td>
                <td class="right num muted">{last ? money(last.revenue - last.expenses) : ''}</td>
              </tr>
              {line('capex', true)}
              {line('land', true)}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'History' && (
        <LineChart
          series={[
            { data: firm.history.map((h) => h.netWorth), color: '#ffd34d', label: 'Net worth' },
            { data: firm.history.map((h) => h.cash), color: '#56B4E9', label: 'Cash' },
          ]}
          fmt={(v) => money(v, 0)}
          zero
          height={180}
        />
      )}
      {tab === 'Loan' && (
        <div class="col">
          <dl class="kv">
            <dt>Borrowed</dt>
            <dd>{money(firm.loan)}</dd>
            <dt>Credit line</dt>
            <dd>{money(limit)}</dd>
            <dt>Interest</dt>
            <dd>{pct(BAL.interestRate + (firm.reputation < 40 ? 0.02 : 0))} a year</dd>
          </dl>
          <Bar value={limit > 0 ? firm.loan / limit : 0} />
          <div class="row">
            {[10, 50, 200].map((m) => (
              <button key={m} class="btn small" onClick={() => game.exec({ t: 'loan', firm: 0, amount: m * 1e6 })} data-testid={`borrow-${m}`}>
                Borrow ${m}M
              </button>
            ))}
            {[10, 50].map((m) => (
              <button key={m} class="btn small" onClick={() => game.exec({ t: 'loan', firm: 0, amount: -m * 1e6 })}>
                Repay ${m}M
              </button>
            ))}
            <button class="btn small" onClick={() => game.exec({ t: 'loan', firm: 0, amount: -firm.loan })}>
              Repay all
            </button>
          </div>
          <p class="dim">The bank lends against your buildings and land. If you run out of cash and credit for 60 days, the firm is bankrupt.</p>
        </div>
      )}
    </Win>
  );
}

/** Competitive moves against one rival, unlocked by victory points. Covert moves ask twice. */
function Compete(props: { game: Game; target: number; onReply: (msg: string) => void }) {
  const { game, target } = props;
  const s = game.state;
  const me = s.firms[0]!;
  const them = s.firms[target]!;
  const [confirm, setConfirm] = useState<RivalOp | null>(null);
  const penalty = permitPenalty(s, 0);
  return (
    <div class="compete" data-testid="compete">
      <h3>Compete with {them.name}</h3>
      <p class="dim">
        Moves unlock as you earn victory points (you have {me.vp.total}). Legal moves cost money and their goodwill. Covert moves are crimes: defenses can stop them, and if you are traced you pay a heavy fine, lose the public, face slower permits and an embargo, and they strike back.
      </p>
      <div class="compete-grid">
        {RIVAL_OPS.map((o) => {
          const why = rivalOpBlocked(s, 0, target, o.id);
          const locked = me.vp.total < o.vp;
          return (
            <div key={o.id} class={`compete-op ${o.covert ? 'covert' : ''} ${locked ? 'locked' : ''}`}>
              <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                <b>{o.name}</b>
                <span class="tag">{locked ? `🔒 ${o.vp} VP` : o.covert ? 'covert' : 'legal'}</span>
              </div>
              <p class="dim small">{o.blurb}</p>
              <div class="dim small">
                Costs {money(o.cost)}
                {o.covert && ` · ${pct(o.detect)} chance of being traced: ${money(o.fine)} fine`}
              </div>
              {confirm === o.id ? (
                <div class="row" style={{ marginTop: '4px' }}>
                  <button
                    class="btn small danger"
                    onClick={() => {
                      setConfirm(null);
                      props.onReply(game.exec({ t: 'rivalOp', firm: 0, target, op: o.id }).msg);
                    }}
                    data-testid={`op-confirm-${o.id}`}
                  >
                    Yes, do it
                  </button>
                  <button class="btn small" onClick={() => setConfirm(null)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  class={`btn small ${o.covert ? 'danger' : ''}`}
                  style={{ marginTop: '4px' }}
                  disabled={!!why}
                  title={why ?? ''}
                  onClick={() => (o.covert ? setConfirm(o.id) : props.onReply(game.exec({ t: 'rivalOp', firm: 0, target, op: o.id }).msg))}
                  data-testid={`op-${o.id}`}
                >
                  {why && !locked ? why : o.name}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {penalty > 1 && <p class="warn small">Your permits currently take {Math.round((penalty - 1) * 100)}% longer (rival lobbying or regulators watching you).</p>}
    </div>
  );
}

// ---------------------------------------------------------------- market

const LOT: Record<string, number> = { components: 5, batteries: 10, racks: 10, cryo: 1, compute: 10 };

function GpuBoardView(props: { gpuIndex: number }) {
  const [board, setBoard] = useState<Awaited<ReturnType<typeof fetchGpuBoard>> | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void fetchGpuBoard().then((b) => live && setBoard(b));
    return () => {
      live = false;
    };
  }, []);
  return (
    <div>
      <p class="dim">
        What renting AI compute costs in the real world right now. Your data halls lease capacity against the in-game GPU price (now {price(props.gpuIndex)} per GPU-hour), which started from the live H100 figure below in Real-World Mode.
      </p>
      {board === undefined && <p class="dim">Fetching live GPU prices…</p>}
      {board === null && <p class="dim">Live GPU prices are unavailable right now (offline or the market backend did not answer).</p>}
      {board && (
        <>
          <table data-testid="gpu-board">
            <thead>
              <tr>
                <th>GPU</th>
                <th>Class</th>
                <th class="right">Median $/GPU-hr</th>
                <th class="right">Typical range</th>
                <th class="right">Offers</th>
              </tr>
            </thead>
            <tbody>
              {board.quotes.map((q) => (
                <tr key={q.id}>
                  <td>
                    <b>{q.label}</b>
                  </td>
                  <td class="dim">{q.tier}</td>
                  <td class="right num">${q.usdPerGpuHour.toFixed(2)}</td>
                  <td class="right num dim">
                    ${q.low.toFixed(2)} to ${q.high.toFixed(2)}
                  </td>
                  <td class="right num">{q.offers}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p class="dim">
            <span class="tag LIVE">LIVE</span> {board.source}, as of {board.asOf.replace('T', ' ').slice(0, 16)} UTC. {board.note}
          </p>
        </>
      )}
    </div>
  );
}

function MarketWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const [tab, setTab] = useState('Prices');
  const [sym, setSym] = useState('gas');
  const [amount, setAmount] = useState(1);
  const [months, setMonths] = useState(6);
  const c = COMMODITY[sym]!;
  const lot = c.lot ?? LOT[sym] ?? 1;
  const day = dayOf(s.tick);
  return (
    <Win title="Commodities market" onClose={props.onClose} width={680} tabs={['Prices', 'Contracts and hedges', 'GPU cloud', 'News']} tab={tab} onTab={setTab} id="market">
      {tab === 'GPU cloud' && <GpuBoardView gpuIndex={s.market.prices['gpu'] ?? 0} />}
      {tab === 'Prices' && (
        <div>
          <div style={{ maxHeight: '48vh', overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Commodity</th>
                  <th class="right">Price</th>
                  <th class="right">30 d</th>
                  <th>Trend</th>
                  <th>Source</th>
                  <th class="right">Your stock</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {COMMODITIES.map((cm) => {
                  const h = s.market.hist[cm.symbol] ?? [];
                  const p = s.market.prices[cm.symbol] ?? 0;
                  const ago = h[Math.max(0, h.length - 31)] ?? p;
                  const prov = s.cfg.baseline.provenance[cm.symbol];
                  const l = cm.lot ?? LOT[cm.symbol] ?? 1;
                  return (
                    <tr key={cm.symbol} class={cm.symbol === sym ? 'sel' : ''}>
                      <td>
                        <b title={cm.feeds ?? cm.note}>{cm.name}</b>
                        <div class="dim">{cm.unit}</div>
                      </td>
                      <td class="right num">{price(p)}</td>
                      <td class={`right num ${p >= ago ? 'pos' : 'neg'}`}>{signedPct(ago > 0 ? p / ago - 1 : 0)}</td>
                      <td>
                        <Spark data={h} />
                      </td>
                      <td>{cm.derived ? <span class="tag OFFLINE" title="Derived in-game good">SIMULATED</span> : <BadgeTag badge={prov?.badge ?? 'OFFLINE'} title={`${prov?.source ?? 'Seed data'}, as of ${prov?.asOf ?? ''}`} />}</td>
                      <td class="right num">{qty(firm.inv[cm.symbol] ?? 0)}</td>
                      <td class="right" style={{ whiteSpace: 'nowrap' }}>
                        <button class="btn small" onClick={() => game.exec({ t: 'trade', firm: 0, symbol: cm.symbol, qty: l })} aria-label={`Buy ${l} ${cm.tradeUnit} of ${cm.name}`} data-testid={`buy-${cm.symbol}`}>
                          Buy {qty(l)}
                        </button>{' '}
                        <button class="btn small" disabled={(firm.inv[cm.symbol] ?? 0) <= 0} onClick={() => game.exec({ t: 'trade', firm: 0, symbol: cm.symbol, qty: -Math.min(l, firm.inv[cm.symbol] ?? 0) })} aria-label={`Sell ${cm.name}`}>
                          Sell
                        </button>{' '}
                        <button class="btn small" onClick={() => setSym(cm.symbol)} aria-label={`Chart ${cm.name}`}>
                          Chart
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: '8px' }}>
            <b>{c.name}</b> <span class="dim">{c.feeds ?? c.note}</span>
            <LineChart series={[{ data: s.market.hist[sym] ?? [], color: '#ffd34d', label: `${c.name}, ${c.unit} (game days)` }]} height={110} fmt={price} />
          </div>
          <p class="dim">
            Spread {pct(spreadFor(s, firm, sym), 1)} on each trade. Building costs and plant fuel are priced from this market every day. The carbon price also rises with the shared footprint. Educational simulation, not financial advice.
          </p>
        </div>
      )}
      {tab === 'Contracts and hedges' && (
        <div class="col">
          <div class="row">
            <select aria-label="Commodity" value={sym} onChange={(e) => setSym((e.target as HTMLSelectElement).value)}>
              {COMMODITIES.filter((x) => !x.derived).map((x) => (
                <option key={x.symbol} value={x.symbol}>
                  {x.name}
                </option>
              ))}
            </select>
            <label>
              Lots of {qty(lot)} {c.tradeUnit}
              <input type="number" min={1} max={500} value={amount} onInput={(e) => setAmount(Math.max(1, Number((e.target as HTMLInputElement).value)))} style={{ width: '70px', marginLeft: '6px' }} />
            </label>
            <label>
              Months
              <input type="number" min={1} max={60} value={months} onInput={(e) => setMonths(Number((e.target as HTMLInputElement).value))} style={{ width: '64px', marginLeft: '6px' }} />
            </label>
          </div>
          <div class="row">
            <button class="btn" onClick={() => game.exec({ t: 'contract', firm: 0, symbol: sym, qtyDay: amount * lot, months })}>
              Fixed-price supply: {qty(amount * lot)}/day at {price((s.market.prices[sym] ?? 0) * 1.06)}
            </button>
            <button class="btn" onClick={() => game.exec({ t: 'future', firm: 0, symbol: sym, qty: amount * lot, months: Math.min(24, months) })}>
              Go long
            </button>
            <button class="btn" onClick={() => game.exec({ t: 'future', firm: 0, symbol: sym, qty: -amount * lot, months: Math.min(24, months) })}>
              Go short
            </button>
          </div>
          <div class="note">
            A <b>fixed-price supply contract</b> delivers every day at today's price plus 6%: a <Term id="hedging" onLearn={props.onLearn}>hedge</Term> for fuel or materials you know you will need. A{' '}
            <Term id="futures" onLearn={props.onLearn}>futures-style position</Term> is a bet on the price: you post 15% margin, it is marked to market daily, and a move against you triggers a{' '}
            <Term id="margin-call" onLearn={props.onLearn}>margin call</Term> or liquidation. In a shortage, a supplier can default. Futures need the Trading desk research. Not financial advice.
          </div>
          <h3>Supply contracts</h3>
          {firm.contracts.length === 0 ? (
            <p class="muted">None.</p>
          ) : (
            <table>
              <tbody>
                {firm.contracts.map((k) => (
                  <tr key={k.id}>
                    <td>{COMMODITY[k.symbol]?.name}</td>
                    <td class="right num">
                      {qty(k.qtyDay)}/day at {price(k.price)}
                    </td>
                    <td class="right num">spot {price(s.market.prices[k.symbol] ?? 0)}</td>
                    <td class="right">{Math.ceil((k.untilDay - day) / 30)} months left</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h3>Positions</h3>
          {firm.futures.length === 0 ? (
            <p class="muted">None.</p>
          ) : (
            <table>
              <tbody>
                {firm.futures.map((f) => {
                  const pnl = f.qty * ((s.market.prices[f.symbol] ?? f.entry) - f.entry);
                  return (
                    <tr key={f.id}>
                      <td>
                        {f.qty > 0 ? 'Long' : 'Short'} {qty(Math.abs(f.qty))} {COMMODITY[f.symbol]?.name}
                      </td>
                      <td class="right num">entry {price(f.entry)}</td>
                      <td class={`right num ${pnl >= 0 ? 'pos' : 'neg'}`}>{money(pnl)}</td>
                      <td class="right num">margin {money(f.margin)}</td>
                      <td class="right">
                        <button class="btn small" onClick={() => game.exec({ t: 'closeFuture', firm: 0, id: f.id })}>
                          Close
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      {tab === 'News' && (
        <div class="col">
          <h3>Active events</h3>
          {s.events.length === 0 ? <p class="muted">Calm markets.</p> : null}
          {s.events.map((ev) => {
            const def = EVENT[ev.id];
            return (
              <div key={ev.id} class={`note ${def?.kind === 'bad' ? 'warn' : ''}`}>
                <b>{def?.title}</b> ({Math.max(0, ev.untilDay - day)} days left). {def?.text}{' '}
                {def?.learn && (
                  <button class="btn small" onClick={() => props.onLearn(def.learn)}>
                    Learn why
                  </button>
                )}
              </div>
            );
          })}
          <h3>Recent market rolls</h3>
          <div class="row">
            {s.market.rolls.slice(-24).map((r, i) => (
              <span key={i} class="die" style={r === 7 ? { background: '#D55E00', color: '#fff' } : undefined} title={r === 7 ? 'Event card drawn' : `Roll ${r}`}>
                {r}
              </span>
            ))}
          </div>
          <h3>Log</h3>
          <div style={{ maxHeight: '30vh', overflow: 'auto' }}>
            {[...s.log].reverse().slice(0, 60).map((e, i) => (
              <p key={i} class={e.kind === 'bad' || e.kind === 'event' ? 'neg' : e.kind === 'good' ? 'pos' : 'muted'} style={{ margin: '3px 0' }}>
                <span class="dim">{dateLabel(e.t)}</span> {e.text}
              </p>
            ))}
          </div>
        </div>
      )}
    </Win>
  );
}

// ---------------------------------------------------------------- trade and diplomacy

const TRADE_GOODS = ['power', ...COMMODITIES.map((c) => c.symbol)];
const goodName = (sym: string) => (sym === 'power' ? 'Power (MW for 30 days)' : (COMMODITY[sym]?.name ?? sym));

function TradeWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const me = s.firms[0]!;
  const rivals = s.firms.filter((f) => !f.isPlayer && f.alive);
  const [to, setTo] = useState(rivals[0]?.id ?? 1);
  const [giveSym, setGiveSym] = useState('');
  const [giveText, setGiveText] = useState('');
  const [takeSym, setTakeSym] = useState('');
  const [takeText, setTakeText] = useState('');
  const [cashText, setCashText] = useState('');
  const num = (t: string) => (Number.isFinite(Number(t)) ? Number(t) : 0);
  const giveQty = Math.max(0, num(giveText));
  const takeQty = Math.max(0, num(takeText));
  const cash = num(cashText);
  const setGiveQty = (v: number) => setGiveText(v > 0 ? String(v) : '');
  const setTakeQty = (v: number) => setTakeText(v > 0 ? String(v) : '');
  const setCash = (v: number) => setCashText(v !== 0 ? String(v) : '');
  // Option labels are frozen per game day so open dropdowns do not flicker shut as stocks change each tick.
  const labelDay = Math.floor(s.tick / 24);
  const [reply, setReply] = useState('');
  const partner = s.firms[to];
  const give: Record<string, number> = giveSym && giveQty > 0 ? { [giveSym]: giveQty } : {};
  const take: Record<string, number> = takeSym && takeQty > 0 ? { [takeSym]: takeQty } : {};
  const dme = derived(s)[0];
  const myPowerMW = Math.max(me.live.exportMW, (dme?.cleanMW ?? 0) + (dme?.fossilMW ?? 0));
  const lists = useMemo(() => {
    const mine = TRADE_GOODS.filter((g) => (g === 'power' ? myPowerMW >= 1 : (me.inv[g] ?? 0) >= 1)).map((g) => ({ g, label: `${goodName(g)} ${g === 'power' ? `(up to ${qty(myPowerMW)} MW)` : `(you have ${qty(me.inv[g] ?? 0)})`}` }));
    const theirs = partner ? TRADE_GOODS.filter((g) => g !== 'power' && (partner.inv[g] ?? 0) >= 1).map((g) => ({ g, label: `${goodName(g)} (they have ${qty(partner.inv[g] ?? 0)})` })) : [];
    return { mine, theirs };
  }, [labelDay, to, s.offers.length, Object.keys(me.inv).length]);
  const myGoods = lists.mine.map((x) => x.g);
  const giveValue = giveSym ? giveQty * goodPrice(s, giveSym) : 0;
  const takeValue = takeSym ? takeQty * goodPrice(s, takeSym) : 0;
  const preview = ((): { ok: boolean; text: string; counter?: number; blocked: boolean } | null => {
    if (!partner) return null;
    const empty = Object.keys(give).length === 0 && Object.keys(take).length === 0 && cash === 0;
    if (empty) return { ok: false, text: 'Pick what you give and what you want, or add cash.', blocked: true };
    if (giveSym && giveSym !== 'power' && giveQty > (me.inv[giveSym] ?? 0) + 1e-9) return { ok: false, text: `You only have ${qty(me.inv[giveSym] ?? 0)} ${goodName(giveSym)}.`, blocked: true };
    if (cash > me.cash) return { ok: false, text: 'You do not have that much cash.', blocked: true };
    const v = evaluateOffer(s, partner, me, give, take, cash);
    return v.accept ? { ok: true, text: `${partner.name} would accept: "${v.reason}"`, blocked: false } : { ok: false, text: `${partner.name}: "${v.reason}"`, counter: v.counterCash, blocked: false };
  })();
  const offers = s.offers.filter((o) => o.to === 0);
  const day = dayOf(s.tick);
  if (rivals.length === 0)
    return (
      <Win title="Rivals and trade" onClose={props.onClose} id="trade">
        <p class="muted">There are no rival firms in this scenario.</p>
      </Win>
    );
  return (
    <Win title="Rivals and trade" onClose={props.onClose} width={640} id="trade">
      {offers.length > 0 && (
        <div class="col" style={{ marginBottom: '10px' }}>
          <h3>Offers to you</h3>
          {offers.map((o) => {
            const from = s.firms[o.from]!;
            return (
              <div key={o.id} class="note warn" data-testid="incoming-offer">
                <b style={{ color: from.color }}>{from.name}</b>{' '}
                {o.note === 'PACT' ? (
                  <>proposes a <b>footprint pact</b>: you both cut plant emissions 30% for two years, at $6/MWh on fossil output.</>
                ) : (
                  <>
                    offers <b>{describeGoods(o.give, o.cash > 0 ? o.cash : 0)}</b> for <b>{describeGoods(o.take, o.cash < 0 ? -o.cash : 0)}</b>. <span class="dim">"{o.note}"</span>
                  </>
                )}{' '}
                <span class="dim">({Math.max(0, o.expiresDay - day)} days)</span>
                <div class="row" style={{ marginTop: '4px' }}>
                  <button class="btn small primary" onClick={() => setReply(game.exec({ t: 'answerOffer', firm: 0, id: o.id, accept: true }).msg)}>
                    Accept
                  </button>
                  <button class="btn small" onClick={() => game.exec({ t: 'answerOffer', firm: 0, id: o.id, accept: false })}>
                    Decline
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div class="menu-grid">
        {rivals.map((f) => {
          const def = RIVAL[f.defId];
          const rel = f.relations[0] ?? 0;
          return (
            <button key={f.id} class={`tile-btn ${to === f.id ? 'sel' : ''}`} style={{ borderLeft: `8px solid ${f.color}` }} onClick={() => setTo(f.id)} aria-pressed={to === f.id}>
              <b>
                {f.name} <span class="tag">{f.vp.total} VP</span>
              </b>
              <span>
                {def?.motto} Relations {rel >= 0 ? '+' : ''}
                {rel.toFixed(0)}
                {me.allied[f.id] ? ' · ALLY' : ''}
                {me.embargo[f.id] || f.embargo[0] ? ' · EMBARGO' : ''}
                {f.pactUntilDay > day ? ' · in the pact' : ''}
              </span>
            </button>
          );
        })}
      </div>
      {partner && (
        <div class="col" style={{ marginTop: '10px' }}>
          <p class="muted">{RIVAL[partner.defId]?.about}</p>
          <div class="split">
            <div class="col">
              <b>You give</b>
              <select aria-label="Good you give" value={giveSym} onChange={(e) => { setGiveSym((e.target as HTMLSelectElement).value); setGiveQty(0); }} data-testid="give-sym">
                <option value="">Nothing (cash only)</option>
                {lists.mine.map((x) => (
                  <option key={x.g} value={x.g}>
                    {x.label}
                  </option>
                ))}
              </select>
              {myGoods.length === 0 && <span class="dim">You have no goods yet: offer cash, or buy goods in Market.</span>}
              {giveSym && (
                <div class="row" style={{ gap: '4px', flexWrap: 'nowrap' }}>
                  <input type="text" inputMode="decimal" placeholder="0" aria-label="Quantity you give" value={giveText} onInput={(e) => setGiveText((e.target as HTMLInputElement).value.replace(/[^0-9.]/g, ''))} data-testid="give-qty" />
                  <button class="btn small" type="button" onClick={() => setGiveQty(Math.floor(giveSym === 'power' ? myPowerMW : (me.inv[giveSym] ?? 0)))}>
                    Max
                  </button>
                </div>
              )}
            </div>
            <div class="col">
              <b>You get</b>
              <select aria-label="Good you get" value={takeSym} onChange={(e) => { setTakeSym((e.target as HTMLSelectElement).value); setTakeQty(0); }} data-testid="take-sym">
                <option value="">Nothing (cash only)</option>
                {lists.theirs.map((x) => (
                  <option key={x.g} value={x.g}>
                    {x.label}
                  </option>
                ))}
              </select>
              {takeSym && (
                <div class="row" style={{ gap: '4px', flexWrap: 'nowrap' }}>
                  <input type="text" inputMode="decimal" placeholder="0" aria-label="Quantity you get" value={takeText} onInput={(e) => setTakeText((e.target as HTMLInputElement).value.replace(/[^0-9.]/g, ''))} data-testid="take-qty" />
                  <button class="btn small" type="button" onClick={() => setTakeQty(Math.floor(takeSym === 'power' ? 0 : (partner.inv[takeSym] ?? 0) / 4))} title="A quarter of their stock">
                    ¼
                  </button>
                  <button class="btn small" type="button" onClick={() => setTakeQty(Math.floor(takeSym === 'power' ? 0 : (partner.inv[takeSym] ?? 0)))}>
                    Max
                  </button>
                </div>
              )}
            </div>
          </div>
          <label class="row">
            Cash you add (negative to ask for cash)
            <input type="text" inputMode="numeric" placeholder="0" aria-label="Cash you add" value={cashText} onInput={(e) => setCashText((e.target as HTMLInputElement).value.replace(/[^0-9.-]/g, ''))} style={{ width: '140px' }} data-testid="trade-cash" />
          </label>
          <div class="dim">
            Market value: you give {money(giveValue + Math.max(0, cash))}, you get {money(takeValue + Math.max(0, -cash))}.
          </div>
          {preview && (
            <div class={`note ${preview.ok ? '' : 'warn'}`} data-testid="trade-preview">
              {preview.ok ? '✓ ' : ''}
              {preview.text}{' '}
              {preview.counter !== undefined && (
                <button class="btn small" type="button" onClick={() => setCash(cash + preview.counter!)} data-testid="trade-fair">
                  Make it fair (+{money(preview.counter)})
                </button>
              )}
            </div>
          )}
          <div class="row">
            <button class="btn primary" disabled={!preview || preview.blocked} onClick={() => { const r = game.exec({ t: 'offer', firm: 0, to, give, take, cash }, true); setReply(r.msg); if (r.ok) { setGiveQty(0); setTakeQty(0); setCash(0); } }} data-testid="propose">
              Propose
            </button>
            <button class="btn" onClick={() => setReply(game.exec({ t: 'alliance', firm: 0, target: to }, true).msg)}>
              Propose alliance
            </button>
            <button class={`btn ${me.embargo[to] ? 'on' : ''}`} onClick={() => setReply(game.exec({ t: 'embargo', firm: 0, target: to, on: !me.embargo[to] }, true).msg)}>
              {me.embargo[to] ? 'Lift embargo' : 'Embargo'}
            </button>
            <button class="btn" onClick={() => setReply(game.exec({ t: 'pact', firm: 0 }, true).msg)} title="Ask every firm to cut plant emissions 30% for two years">
              Propose footprint pact
            </button>
          </div>
          {reply && (
            <div class="note" role="status" data-testid="trade-reply">
              {reply}
            </div>
          )}
          <p class="dim">
            Rivals value what they need above market price and what they have spare below it, and friends give better terms. A near miss comes back as a counter-offer above. An <Term id="embargo" onLearn={props.onLearn} /> stops all trade both ways; an{' '}
            <Term id="alliance" onLearn={props.onLearn} /> improves terms and stops you bidding against each other for land.
          </p>
          <Compete game={game} target={to} onReply={setReply} />
        </div>
      )}
    </Win>
  );
}

// ---------------------------------------------------------------- research

function ResearchWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const d = derived(s)[0]!;
  const cur = firm.researching ? TECH[firm.researching] : undefined;
  const rate = (firm.rdBudgetDay / 1000) * (1 + 0.3 * Math.min(3, d.rdLabs));
  const branches = [...new Set(TECHS.map((t) => t.branch))];
  return (
    <Win title="Research" onClose={props.onClose} width={720} id="research">
      <div class="row" style={{ marginBottom: '8px' }}>
        <label class="grow">
          R&D budget: <b>{money(firm.rdBudgetDay)}/day</b> ({rate.toFixed(0)} points/day{d.rdLabs ? `, ${d.rdLabs} lab(s)` : ''})
          <input type="range" min={0} max={300000} step={10000} value={firm.rdBudgetDay} onInput={(e) => game.exec({ t: 'rdBudget', firm: 0, perDay: Number((e.target as HTMLInputElement).value) }, true)} style={{ width: '100%' }} aria-label="Research budget per day" />
        </label>
      </div>
      {cur ? (
        <div class="note" style={{ marginBottom: '8px' }}>
          Researching <b>{cur.name}</b>: {Math.floor(firm.researchPts)} / {cur.cost} points
          {rate > 0 ? `, about ${Math.ceil((cur.cost - firm.researchPts) / rate)} days left` : ' (no budget)'}
          <Bar value={firm.researchPts / cur.cost} />
        </div>
      ) : (
        <div class="note warn" style={{ marginBottom: '8px' }}>
          Nothing is being researched. Pick a technology below.
        </div>
      )}
      <div style={{ maxHeight: '52vh', overflow: 'auto' }}>
        {branches.map((br) => (
          <div key={br} style={{ marginBottom: '8px' }}>
            <h3 style={{ textTransform: 'capitalize', marginBottom: '4px' }}>{br}</h3>
            <div class="techgrid">
              {TECHS.filter((t) => t.branch === br).map((t) => {
                const done = firm.techs.includes(t.id);
                const locked = !done && t.requires.some((r) => !firm.techs.includes(r));
                const isCur = firm.researching === t.id;
                return (
                  <div key={t.id} class={`tech ${done ? 'done' : ''} ${locked ? 'locked' : ''} ${isCur ? 'cur' : ''}`}>
                    <b>
                      {done ? '✔ ' : ''}
                      {t.name}
                    </b>
                    <span class="muted" style={{ fontSize: '0.9em' }}>
                      {t.effect}
                    </span>
                    <span class="dim">
                      {t.cost.toLocaleString('en-US')} points{t.requires.length ? ` · needs ${t.requires.map((r) => TECH[r]?.name).join(', ')}` : ''}
                    </span>
                    <span class="row">
                      {!done && (
                        <button class="btn small" disabled={locked || isCur} onClick={() => game.exec({ t: 'research', firm: 0, tech: t.id })} data-tech={t.id}>
                          {isCur ? 'In progress' : locked ? 'Locked' : 'Research'}
                        </button>
                      )}
                      <button class="btn small" onClick={() => props.onLearn(t.codex)}>
                        Learn
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Win>
  );
}

// ---------------------------------------------------------------- operations

const CLASS_LABEL: Record<HallClass, string> = { air: 'Air-cooled', liquid: 'Liquid-cooled', gpu: 'AI compute' };

function OpsWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const d = derived(s)[0]!;
  const env = useMemo(() => makeEnv(s), [Math.floor(s.tick / 3)]);
  const st = firm.stats;
  const uptime = st.itDemand > 0 ? st.itServed / st.itDemand : 1;
  const stock = Object.entries(firm.inv).filter(([, q]) => q > 0.005);
  return (
    <Win title="Operations" onClose={props.onClose} width={560} id="ops">
      <h3>
        Data halls <span class="dim">({d.halls.length})</span>
      </h3>
      {d.halls.length === 0 ? (
        <p class="muted">No operating data halls. Build one from the Compute tools, with a cooling plant.</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>Class</th>
                <th class="right">Capacity</th>
                <th class="right">Leased</th>
                <th class="right">Rate ($/kW-month)</th>
              </tr>
            </thead>
            <tbody>
              {(['air', 'liquid', 'gpu'] as HallClass[])
                .filter((c) => d.hallCap[c] > 0)
                .map((c) => (
                  <tr key={c}>
                    <td>{CLASS_LABEL[c]}</td>
                    <td class="right num">{d.hallCap[c]} MW</td>
                    <td class="right num">
                      {firm.leasedMW[c].toFixed(1)} MW ({pct(firm.leasedMW[c] / d.hallCap[c])})
                    </td>
                    <td class="right num">{leaseRate(s, firm, c, env).toFixed(0)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <label style={{ display: 'block', marginTop: '6px' }}>
            Asking price: <b>{pct(firm.leaseMult)}</b> of the market rate
            <input type="range" min={0.7} max={1.4} step={0.02} value={firm.leaseMult} onInput={(e) => game.exec({ t: 'leaseMult', firm: 0, mult: Number((e.target as HTMLInputElement).value) }, true)} style={{ width: '100%' }} aria-label="Lease asking price" />
          </label>
          <div class="dim">Cheaper fills halls faster; above about 130% tenants start to leave. Reliability and a clean energy mix also attract tenants.</div>
          <dl class="kv" style={{ marginTop: '6px' }}>
            <dt>
              <Term id="pue" onLearn={props.onLearn} />
            </dt>
            <dd>{firm.live.pue > 0 ? firm.live.pue.toFixed(2) : 'n/a'}</dd>
            <dt>Hall temperature</dt>
            <dd>
              {fmtTemp(firm.dcTemp)} {firm.dcTripped ? `· TRIPPED (offline until below ${fmtTemp(30)})` : firm.dcTemp > 30 ? '· hot' : ''} <span class="dim">(outside {fmtTemp(env.tempC)})</span>
            </dd>
            <dt>Heat to remove / cooling capacity</dt>
            <dd>
              {firm.live.heatMW.toFixed(1)} / {firm.live.coolMW.toFixed(1)} MW {firm.live.coolShort > 0.01 ? `· ${pct(firm.live.coolShort)} short` : ''}
            </dd>
            <dt>
              Uptime this month <Term id="sla" onLearn={props.onLearn}>(SLA 99.9%)</Term>
            </dt>
            <dd class={uptime < 0.999 ? 'neg' : 'pos'}>{pct(uptime, 3)}</dd>
            <dt>Reputation with tenants</dt>
            <dd>{firm.reputation.toFixed(0)} / 100</dd>
          </dl>
        </>
      )}
      <h3 style={{ marginTop: '10px' }}>Site resources</h3>
      <dl class="kv">
        <dt>Water use / rights</dt>
        <dd class={firm.live.waterUse > firm.live.waterRights ? 'neg' : ''}>
          {firm.live.waterUse.toFixed(1)} / {firm.live.waterRights.toFixed(1)} acre-ft/day {firm.live.waterUse > firm.live.waterRights ? '(buying the excess)' : ''}
        </dd>
        <dt>Staff</dt>
        <dd>
          {Math.round(d.workers)} ({money(d.workers * BAL.wageDay)}/day)
        </dd>
        <dt>Emissions this hour</dt>
        <dd>{firm.live.emissionsHour.toFixed(1)} tCO2</dd>
      </dl>
      {(d.procs.length > 0 || d.labs.length > 0) && (
        <>
          <h3 style={{ marginTop: '10px' }}>Mines, factories and labs</h3>
          <table>
            <tbody>
              {[...d.procs, ...d.labs].map((b) => (
                <tr key={b.uid}>
                  <td>{bdef(b.type).name}</td>
                  <td class="right num">{pct(Math.abs(b.eff))}</td>
                  <td class="muted">{b.why ?? (bdef(b.type).quantum ? `site quality ${pct(b.quality ?? 1)}` : 'running')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h3 style={{ marginTop: '10px' }}>Stockpile</h3>
      {stock.length === 0 ? (
        <p class="muted">Empty. Market-roll yields, purchases and your own production land here. Building materials are drawn from stock before being bought.</p>
      ) : (
        <table>
          <tbody>
            {stock.map(([sym, q]) => (
              <tr key={sym}>
                <td>{COMMODITY[sym]?.name ?? sym}</td>
                <td class="right num">
                  {qty(q)} {COMMODITY[sym]?.tradeUnit}
                </td>
                <td class="right num">{money(q * (s.market.prices[sym] ?? 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Win>
  );
}

// ---------------------------------------------------------------- town and footprint

const SERVICES: { id: string; label: string; type: string }[] = [
  { id: 'fire', label: 'Fire', type: 'firestation' },
  { id: 'health', label: 'Health', type: 'hospital' },
  { id: 'water', label: 'Clean water', type: 'watertreatment' },
  { id: 'education', label: 'Schools', type: 'school' },
  { id: 'civic', label: 'Community center', type: 'communitycenter' },
  { id: 'transit', label: 'Transit', type: 'busdepot' },
];

function TownServices(props: { game: Game }) {
  const s = props.game.state;
  const d = derived(s)[0]!;
  const have = d.services;
  return (
    <div class="note" style={{ marginTop: '10px' }} data-testid="town-services">
      <b>
        Community engagement: {have.length} of {SERVICES.length} town services
      </b>
      <div class="services-grid">
        {SERVICES.map((x) => (
          <span key={x.id} class={`svc ${have.includes(x.id) ? 'on' : ''}`} title={bdef(x.type).blurb}>
            {have.includes(x.id) ? '✓' : '○'} {x.label}
          </span>
        ))}
      </div>
      <div class="dim">
        Build these from the Town tools. Each raises public opinion (faster permits) and helps the town grow (more demand for your power).
        {d.fireCut > 0 ? ` Fire cover cuts storm and fire damage to your sites by ${Math.round(d.fireCut * 100)}%.` : ''}
        {d.pollutionCut > 0 ? ` Water treatment cuts pollution complaints by ${Math.round(d.pollutionCut * 100)}%.` : ''}
        {have.length >= 6 ? ' Full set: +3 bonus opinion.' : ''}
      </div>
    </div>
  );
}

function WaterDeal(props: { game: Game }) {
  const { game } = props;
  const s = game.state;
  const d = derived(s)[0]!;
  const deal = waterDeal(s, 0);
  const [qtyText, setQtyText] = useState('');
  const [years, setYears] = useState(10);
  const [msg, setMsg] = useState('');
  const price = waterDealPrice(s);
  const qtyDay = Math.max(0, Math.min(d.desalAF, Number(qtyText) || Math.floor(d.desalAF * 0.8)));
  return (
    <div class="note" style={{ marginTop: '10px' }} data-testid="water-deal">
      <b>Water for the town</b>
      {deal ? (
        <>
          <div>
            Supplying <b>{deal.qty} acre-feet a day</b> at {money(deal.price)}/acre-foot (about {money(deal.qty * deal.price * 30)} a month) until {dateLabel(deal.untilDay * 24)}.
            {deal.short > 0.1 ? <span class="neg"> Falling short by {Math.round(deal.short * 100)}%: keep the desalination plants powered.</span> : <span class="pos"> Delivered in full.</span>}
          </div>
          <button class="btn small" onClick={() => setMsg(game.exec({ t: 'waterDeal', firm: 0, qtyDay: 0, months: 0 }).msg)}>
            End the deal early
          </button>
        </>
      ) : d.desalAF <= 0 ? (
        <div class="dim">Build a Desalination plant (Town tools) to sell fresh water to the town under a long contract: steady income and goodwill. The town pays {money(price)} per acre-foot.</div>
      ) : (
        <>
          <div class="dim">
            Your desalination plants make {d.desalAF} acre-feet a day. The town pays {money(price)} per acre-foot, fixed for the term. Water you promise is set aside from your own sites' supply.
          </div>
          <div class="row" style={{ gap: '6px', marginTop: '4px' }}>
            <label class="row" style={{ gap: '4px' }}>
              Acre-feet a day
              <input type="text" inputMode="numeric" placeholder={String(Math.floor(d.desalAF * 0.8))} value={qtyText} onInput={(e) => setQtyText((e.target as HTMLInputElement).value.replace(/[^0-9]/g, ''))} style={{ width: '70px' }} data-testid="water-qty" />
            </label>
            <select value={years} onChange={(e) => setYears(Number((e.target as HTMLSelectElement).value))} aria-label="Contract term">
              {[5, 10, 15, 20].map((y) => (
                <option key={y} value={y}>
                  {y} years
                </option>
              ))}
            </select>
            <button class="btn small primary" onClick={() => setMsg(game.exec({ t: 'waterDeal', firm: 0, qtyDay, months: years * 12 }).msg)} data-testid="water-sign">
              Offer {qtyDay} AF/day ({money(qtyDay * price * 360)}/yr)
            </button>
          </div>
        </>
      )}
      {msg && <div class="dim">{msg}</div>}
    </div>
  );
}

function TownWin(props: WP) {
  const { game } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const parts = opinionParts(s, 0);
  const fp = s.footprint;
  const rows: [string, number][] = [
    ['Starting goodwill', parts.base],
    ['Jobs you provide', parts.jobs],
    ['Community projects and parks', parts.community],
    ['Clean share of your plants', parts.clean],
    ['Pollution and noise near town', parts.pollution],
    ['Blackouts blamed on industry', parts.blackouts],
    ['Unease about your reactors', parts.nuclear],
    ['Your share of a high footprint', parts.footprint],
    ['Water you supply the town', parts.water],
    ['Town services you run', parts.services],
  ];
  const total = s.firms.reduce((a, f) => a + f.stats.emissionsT, 0);
  return (
    <Win title="Town and footprint" onClose={props.onClose} width={520} id="town">
      <div class="note" data-testid="town-size" style={{ marginBottom: '8px' }}>
        <b>{townLabel(townSize(s))}</b> · size {Math.round(townSize(s) * 100)}% of the region's full town · demand ×{townDemandFactor(s).toFixed(2)}
        <div class="dim">The town grows with reliable power, jobs from operating plants and factories, and goodwill. Blackouts shrink it. As it grows, so does its electricity demand.</div>
      </div>
      <h3>
        Public opinion of {firm.name}: {firm.opinion.toFixed(0)} <span class="dim">(heading to {parts.target.toFixed(0)})</span>
      </h3>
      <Meter value={firm.opinion} color={firm.opinion < 30 ? '#D55E00' : '#3fbf7f'} marks={[15]} label="Public opinion" width={300} />
      <table style={{ marginTop: '6px' }}>
        <tbody>
          {rows
            .filter(([, v]) => Math.abs(v) > 0.05)
            .map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td class={`right num ${v >= 0 ? 'pos' : 'neg'}`}>
                  {v >= 0 ? '+' : ''}
                  {v.toFixed(1)}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <p class="dim">Opinion sets how long your permits take (twice as long when it is low) and freezes them below 15. Nuclear licensing is slower still where the regulatory climate is hostile.</p>
      <div class="row">
        {[1, 5, 20].map((m) => (
          <button key={m} class="btn small" onClick={() => game.exec({ t: 'community', firm: 0, amount: m * 1e6 })}>
            Fund ${m}M of housing, parks and schools
          </button>
        ))}
      </div>
      <TownServices game={game} />
      <WaterDeal game={game} />
      <h3 style={{ marginTop: '12px' }}>
        <Term id="global-footprint" onLearn={props.onLearn}>Global Footprint</Term>: {fp.value.toFixed(0)} <span class="dim">(peak {fp.peak.toFixed(0)})</span>
      </h3>
      <Meter value={fp.value} color={fp.value >= BAL.footprint.critical ? '#D55E00' : fp.value >= BAL.footprint.elevated ? '#E69F00' : '#3fbf7f'} marks={[BAL.footprint.elevated, BAL.footprint.critical]} label="Global Footprint" width={300} />
      <p style={{ marginTop: '6px' }}>
        A shared meter driven by every firm's emissions and the region's fossil plants. Above {BAL.footprint.elevated} smog alerts interrupt production for everyone and the carbon price climbs (now ${s.market.carbonPrice.toFixed(0)}/t). If it stays above {BAL.footprint.critical} for {BAL.footprint.catastropheDays} days the game ends in catastrophe and
        the firm that invested most in clean energy wins.{' '}
        {fp.criticalDays > 0 && (
          <b class="neg">
            Critical for {Math.floor(fp.criticalDays)} of {BAL.footprint.catastropheDays} days.
          </b>
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th>Firm</th>
            <th class="right">Share of firms' emissions</th>
            <th class="right">Clean investment</th>
          </tr>
        </thead>
        <tbody>
          {s.firms.map((f) => (
            <tr key={f.id}>
              <td>
                <i class="swatch" style={{ background: f.color }} />
                {f.name}
              </td>
              <td class="right num">{total > 0 ? pct(f.stats.emissionsT / total) : 'n/a'}</td>
              <td class="right num">{money(f.stats.cleanInvest)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="dim">This is a game abstraction, not a real-world index. Use the map overlay menu to see local pollution and land value.</p>
    </Win>
  );
}

// ---------------------------------------------------------------- goals

/** Every company side by side: you, the energy companies and the land companies. Leaders are starred. */
function League(props: { game: Game }) {
  const rows = leagueTable(props.game.state);
  const best = (k: 'powerMW' | 'computeMW' | 'gridMW' | 'netWorth') => Math.max(...rows.map((r) => r[k]));
  const star = (r: LeagueRow, k: 'powerMW' | 'computeMW' | 'gridMW' | 'netWorth') => (r[k] > 0 && r[k] === best(k) ? ' ★' : '');
  return (
    <>
      <h3 style={{ marginTop: '10px' }}>League table</h3>
      <div class="table-scroll">
        <table data-testid="league">
          <thead>
            <tr>
              <th>Company</th>
              <th class="right">Power</th>
              <th class="right">Compute</th>
              <th class="right">Land</th>
              <th class="right">Net worth</th>
              <th class="right">VP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.firm} class={r.kind === 'you' ? 'me' : ''}>
                <td>
                  <i class="swatch" style={{ background: r.color }} />
                  {r.name} <span class="tag">{r.kind === 'you' ? 'you' : r.kind === 'land' ? 'land' : 'energy'}</span>
                </td>
                <td class="right num">
                  {mw(r.powerMW)}
                  {star(r, 'powerMW')}
                </td>
                <td class="right num">
                  {mw(r.computeMW)}
                  {star(r, 'computeMW')}
                </td>
                <td class="right num">
                  {r.parcels} · {r.gridMW} MW{star(r, 'gridMW')}
                </td>
                <td class="right num">
                  {money(r.netWorth)}
                  {star(r, 'netWorth')}
                </td>
                <td class="right num">
                  <b>{r.vp}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="dim">Land = parcels owned and their total grid allotment. Land companies cannot win on points: they compete with you for parcels, then sell them on.</p>
    </>
  );
}

function GoalsWin(props: WP & { onReport: () => void }) {
  const s = props.game.state;
  const scen = scenarioOf(s.cfg.scenarioId);
  const V = BAL.vp;
  const day = dayOf(s.tick);
  const left = scen.years * 360 - day;
  return (
    <Win title="Goals and standings" onClose={props.onClose} width={640} id="goals">
      <p>
        <b>{scen.name}.</b> {scen.summary} <span class="dim">{left > 0 ? `${Math.floor(left / 360)} years ${Math.floor((left % 360) / 30)} months left.` : ''}</span>
      </p>
      {scen.objectives.map((o, i) => {
        const st = objectiveStatus(s, o);
        return (
          <div key={i} style={{ marginBottom: '6px' }} data-testid="objective">
            <div class="row" style={{ justifyContent: 'space-between' }}>
              <span>
                {st.done ? '✔' : '○'} {st.text}
              </span>
              <span class="num muted">{st.detail}</span>
            </div>
            <Bar value={st.progress} color={st.done ? '#3fbf7f' : undefined} />
          </div>
        );
      })}
      <League game={props.game} />
      <h3 style={{ marginTop: '10px' }}>
        <Term id="victory-paths" onLearn={props.onLearn}>Victory points</Term>
      </h3>
      <table>
        <thead>
          <tr>
            <th>Firm</th>
            <th class="right" title={`Net worth of ${V.netWorth.map((v) => money(v, 0)).join(', ')}`}>Profit</th>
            <th class="right" title={`Output score of ${V.output.join(', ')} (MW-months of compute plus $M of goods)`}>Output</th>
            <th class="right" title="99.9% reliability over a year with real load">Reliability</th>
            <th class="right" title={`Technologies: ${V.research.join(', ')}`}>Research</th>
            <th class="right" title={`Clean MW of ${V.cleanMW.join(', ')} with a 60% clean share`}>Clean</th>
            <th class="right" title="Clean Energy Leader (+2) and Grid Guardian (+1)">Bonus</th>
            <th class="right">Total</th>
          </tr>
        </thead>
        <tbody>
          {[...s.firms]
            .sort((a, b) => b.vp.total - a.vp.total)
            .map((f) => (
              <tr key={f.id}>
                <td>
                  <i class="swatch" style={{ background: f.color }} />
                  {f.name}
                </td>
                <td class="right num">{f.vp.profit}</td>
                <td class="right num">{f.vp.output}</td>
                <td class="right num">{f.vp.reliability}</td>
                <td class="right num">{f.vp.research}</td>
                <td class="right num">{f.vp.clean}</td>
                <td class="right num">
                  {f.vp.bonus}
                  {s.flags.cleanLeader === f.id ? ' ☘' : ''}
                  {s.flags.guardian === f.id ? ' ⚑' : ''}
                </td>
                <td class="right num">
                  <b>{f.vp.total}</b>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <p class="dim">
        ☘ Clean Energy Leader: largest clean investment above {money(V.cleanLeaderMin, 0)} (+2). ⚑ Grid Guardian: most dependable capacity above 100 MW (+1). Your stats: net worth {money(netWorth(s, s.firms[0]!))}, output score {outputScore(s.firms[0]!).toFixed(0)}, dependable capacity{' '}
        {firmMW(s, 0)} MW.
      </p>
      <button class="btn" onClick={props.onReport} data-testid="progress-report">
        Open the progress report
      </button>
    </Win>
  );
}

// ---------------------------------------------------------------- learn

interface CodexEntry {
  id: string;
  category: string;
  title: string;
  summary: string;
  body: string[];
  strengths: string[];
  limits: string[];
  inGame: string;
  claims: { text: string; sources: string[]; simplified: boolean }[];
  related: string[];
}
const ENTRIES = codex.entries as unknown as CodexEntry[];
const CATEGORY_LABEL: Record<string, string> = { technology: 'Energy technologies', grid: 'How the grid works', market: 'Markets and money', industry: 'Industry', game: 'Game rules' };

function LearnWin(props: WP & { entry: string | null }) {
  const [id, setId] = useState(props.entry ?? 'merit-order');
  const [q, setQ] = useState('');
  useEffect(() => {
    if (props.entry) setId(props.entry);
  }, [props.entry]);
  const e = ENTRIES.find((x) => x.id === id) ?? ENTRIES[0]!;
  const list = ENTRIES.filter((x) => !q || (x.title + x.summary).toLowerCase().includes(q.toLowerCase()));
  const title = (rid: string) => ENTRIES.find((x) => x.id === rid)?.title ?? rid;
  return (
    <Win title="Learn" onClose={props.onClose} width={760} id="learn">
      <div class="split" style={{ gridTemplateColumns: '220px 1fr' }}>
        <div>
          <input type="text" placeholder="Search the codex" aria-label="Search the codex" value={q} onInput={(ev) => setQ((ev.target as HTMLInputElement).value)} style={{ width: '100%', marginBottom: '6px' }} />
          <div style={{ maxHeight: '56vh', overflow: 'auto' }}>
            {Object.keys(CATEGORY_LABEL).map((cat) => {
              const items = list.filter((x) => x.category === cat);
              if (!items.length) return null;
              return (
                <div key={cat}>
                  <div class="dim" style={{ margin: '6px 0 2px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {CATEGORY_LABEL[cat]}
                  </div>
                  {items.map((x) => (
                    <button key={x.id} class={`btn small ${x.id === e.id ? 'on' : ''}`} style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: '3px' }} onClick={() => setId(x.id)}>
                      {x.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <article style={{ maxHeight: '62vh', overflow: 'auto' }} data-testid="codex-entry">
          <h3>{e.title}</h3>
          <p class="muted">{e.summary}</p>
          {e.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
          {(e.strengths.length > 0 || e.limits.length > 0) && (
            <div class="split">
              <div>
                <b class="pos">Strengths</b>
                <ul style={{ paddingLeft: '18px', margin: '2px 0' }}>
                  {e.strengths.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div>
                <b class="neg">Limits</b>
                <ul style={{ paddingLeft: '18px', margin: '2px 0' }}>
                  {e.limits.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div class="note" style={{ margin: '8px 0' }}>
            <b>In the game.</b> {e.inGame}
          </div>
          <details>
            <summary>Claims and sources ({e.claims.length})</summary>
            <ul style={{ paddingLeft: '18px' }}>
              {e.claims.map((c) => (
                <li key={c.text} style={{ marginBottom: '4px' }}>
                  {c.text} <span class="dim">{c.simplified ? '[simplified, no source]' : `[${c.sources.join(', ')}]`}</span>
                </li>
              ))}
            </ul>
            <p class="dim">Source ids are listed with their publishers and links in docs/SOURCES.md. Figures are approximate teaching values.</p>
          </details>
          {e.related.length > 0 && (
            <div class="row" style={{ marginTop: '8px' }}>
              <span class="dim">Related:</span>
              {e.related.map((r) => (
                <button key={r} class="btn small" onClick={() => setId(r)}>
                  {title(r)}
                </button>
              ))}
            </div>
          )}
        </article>
      </div>
    </Win>
  );
}

// ---------------------------------------------------------------- system

function SystemWin(props: WP & { onSave: (kind: 'auto' | 'manual') => Promise<void>; userLabel: string }) {
  const { game } = props;
  const s = game.state;
  const [list, setList] = useState<SaveSummary[]>([]);
  const [note, setNote] = useState('');
  const [userId, setUserId] = useState('');
  const [scale, setScale] = useState(() => Number(localStorage.getItem('plt.uiScale') ?? '1'));
  const refresh = async (uid = userId) => {
    if (uid) setList(await saves.list(uid));
  };
  useEffect(() => {
    void auth.currentUser().then((u) => {
      if (u) {
        setUserId(u.id);
        void refresh(u.id);
      }
    });
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty('--ui', String(scale));
    localStorage.setItem('plt.uiScale', String(scale));
  }, [scale]);
  const share = `${location.origin}${location.pathname}?scenario=${s.cfg.scenarioId}&region=${s.cfg.regionId}&seed=${s.cfg.seed}&mode=fixed`;
  const download = async (id: string) => {
    const text = await saves.exportJson(id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `powered-land-${id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <Win title="Save and settings" onClose={props.onClose} width={640} id="system">
      <label class="row" style={{ gap: '6px', margin: '6px 0' }}>
        <input type="checkbox" checked={telemetryOn()} onChange={(e) => setTelemetryOn((e.target as HTMLInputElement).checked)} data-testid="telemetry" />
        Share anonymous gameplay stats to help improve the game (no names or emails)
      </label>
      <div class="row" style={{ marginBottom: '8px' }}>
        <button
          class="btn primary"
          data-testid="save-now"
          onClick={async () => {
            await props.onSave('manual');
            setNote(`Saved at ${new Date().toLocaleTimeString()}.`);
            await refresh();
          }}
        >
          Save now
        </button>
        <button
          class="btn"
          onClick={async () => {
            if (!userId) return;
            const r = await sync.sync(userId);
            setNote(r.conflicts.length ? `${r.conflicts.length} save(s) differ between this device and the cloud. Open the main menu to choose which to keep.` : `Cloud sync: ${r.pushed.length} uploaded, ${r.pulled.length} downloaded${r.errors.length ? `, ${r.errors.length} error(s)` : ''}.`);
            await refresh();
          }}
        >
          Sync with cloud
        </button>
        <span class="dim" role="status" data-testid="save-note">
          {note || `Signed in as ${props.userLabel}. Autosaves every ${game.autosaveSeconds} seconds of play and at key moments.`}
        </span>
      </div>
      <div style={{ maxHeight: '30vh', overflow: 'auto' }}>
        <SaveList
          saves={list}
          onLoad={async (id) => {
            game.state = await loadGame(id);
            game.notify();
            setNote('Loaded.');
          }}
          onDelete={async (id) => {
            await saves.remove(id);
            await refresh();
          }}
          onExport={(id) => void download(id)}
        />
      </div>
      <h3 style={{ marginTop: '10px' }}>Settings</h3>
      <div class="col">
        <label class="row">
          Text and button size
          <input type="range" min={0.85} max={1.4} step={0.05} value={scale} onInput={(e) => setScale(Number((e.target as HTMLInputElement).value))} aria-label="Interface scale" />
          {Math.round(scale * 100)}%
        </label>
        <label class="row">
          <input
            type="checkbox"
            checked={game.renderer?.reducedMotion ?? false}
            onChange={(e) => {
              if (game.renderer) game.renderer.reducedMotion = (e.target as HTMLInputElement).checked;
              game.notify();
            }}
          />
          Reduce motion (no particles, camera shake or blinking)
        </label>
        <label class="row">
          <input
            type="checkbox"
            checked={game.renderer?.showTokens ?? true}
            onChange={(e) => {
              if (game.renderer) game.renderer.showTokens = (e.target as HTMLInputElement).checked;
              game.notify();
            }}
          />
          Show market-roll tokens on the map
        </label>
        <div class="dim">
          Sim {game.tps.toFixed(0)} ticks/s · frame {(game.renderer?.frameMs ?? 0).toFixed(1)} ms · {s.buildings.length} buildings · {s.trucks.length} trucks
        </div>
      </div>
      <h3 style={{ marginTop: '10px' }}>Share this setup</h3>
      <p class="dim">Anyone opening this link starts the same scenario, region and seed in Fixed Scenario Mode (useful for classrooms and fair comparisons).</p>
      <input type="text" readOnly value={share} aria-label="Shareable link" style={{ width: '100%' }} onFocus={(e) => (e.target as HTMLInputElement).select()} />
      <h3 style={{ marginTop: '10px' }}>Keyboard</h3>
      <p class="dim">
        Arrows or WASD pan · + and - zoom · Space pause · 1 2 3 speed · I J K L move the build cursor, Enter builds · R road · B bulldoze · Q inspect · U or Ctrl+Z undo, Ctrl+Y redo · G land, P power, F finance, M market, T trade, E research, O operations, C town, V goals, H learn · Esc cancels.
      </p>
    </Win>
  );
}
