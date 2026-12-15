// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Balance probe: runs a headless game with rival AIs only and prints how the
// economy, grid and footprint evolve. Usage: npx vite-node scripts/probe.ts [region] [years] [seed]
import { avgReliability, derived, netWorth, newGame, region, seedBaseline, stepTick, type GameState } from '../src/sim';

const regionId = process.argv[2] ?? 'ohio';
const years = Number(process.argv[3] ?? 10);
const seed = Number(process.argv[4] ?? 7);
const state: GameState = newGame({ seed, regionId, scenarioId: 'open-charter', companyName: 'Idle Player', baseline: seedBaseline(region(regionId)) });
state.flags.freePlay = 1;
console.log(`region ${regionId} k=${state.grid.priceScale.toFixed(3)} adder=${state.grid.deliveryAdder.toFixed(1)} fleet=${state.grid.fleet.map((u) => `${u.fuel}:${u.mw}`).join(' ')} import=${state.grid.importCapMW} F0=${state.footprint.value.toFixed(1)}`);
const t0 = Date.now();
let priceSum = 0;
let n = 0;
let maxPrice = 0;
for (let y = 0; y < years; y++) {
  for (let i = 0; i < 360 * 24; i++) {
    stepTick(state);
    priceSum += state.grid.price;
    maxPrice = Math.max(maxPrice, state.grid.price);
    n++;
  }
  const D = derived(state);
  console.log(`--- year ${y + 1}  avgPrice=${(priceSum / n).toFixed(1)} max=${maxPrice.toFixed(0)} F=${state.footprint.value.toFixed(1)} critDays=${state.footprint.criticalDays} townOutH=${state.grid.townOutageHours.toFixed(1)} events=${state.events.map((e) => e.id).join(',')} outcome=${state.outcome.status}`);
  priceSum = 0;
  n = 0;
  maxPrice = 0;
  for (const f of state.firms) {
    const d = D[f.id]!;
    console.log(
      `  ${f.short.padEnd(4)} vp=${f.vp.total} (p${f.vp.profit} o${f.vp.output} r${f.vp.reliability} t${f.vp.research} c${f.vp.clean} b${f.vp.bonus}) nw=${(netWorth(state, f) / 1e6).toFixed(0)}M cash=${(f.cash / 1e6).toFixed(0)}M loan=${(f.loan / 1e6).toFixed(0)}M parcels=${d.parcels.length} bld=${d.all.length} gen=${JSON.stringify(d.fuelMW)} halls=${d.hallCap.air}/${d.hallCap.liquid}/${d.hallCap.gpu} leased=${(f.leasedMW.air + f.leasedMW.liquid + f.leasedMW.gpu).toFixed(0)} rel=${(avgReliability(f) * 100).toFixed(2)} op=${f.opinion.toFixed(0)} rep=${f.reputation.toFixed(0)} techs=${f.techs.length} sla=${f.stats.slaBreaches}`,
    );
  }
}
console.log(`ticks/sec: ${Math.round((years * 8640) / ((Date.now() - t0) / 1000))}`);
