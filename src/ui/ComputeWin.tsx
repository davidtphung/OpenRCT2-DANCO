// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Compute market: GPU rental prices by chip, buying chips for the AI compute halls, the fleet you
// own (spot or contract), and a plain-language guide to how compute is bought and sold.

import { useEffect, useState } from 'preact/hooks';
import { chipEconomics, chipRentHistory, CHIPS, CHIP, CONTRACT_TERMS, dateLabel, dayOf, gpuFleet, gpuRoom, ledgerRevenue, resalePrice, type ChipDef, type GameState } from '../sim';
import { fetchGpuBoard } from '../market/client';
import type { Game } from '../game/controller';
import { money, pct } from './fmt';
import { Spark, Term, Win } from './widgets';

const n0 = (v: number) => Math.round(v).toLocaleString('en-US');
const usdHr = (v: number) => `$${v.toFixed(2)}`;
type Board = Awaited<ReturnType<typeof fetchGpuBoard>>;

function useBoard(): Board | undefined {
  const [board, setBoard] = useState<Board | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void fetchGpuBoard().then((b) => live && setBoard(b));
    return () => {
      live = false;
    };
  }, []);
  return board;
}

/** The chip that earns the most per megawatt of hall today. */
function bestPerMW(s: GameState): string {
  let best = CHIPS[0]!.id;
  let v = -1;
  for (const c of CHIPS) {
    const e = chipEconomics(s, c.id, s.firms[0]);
    if (e.perMWHour > v) {
      v = e.perMWHour;
      best = c.id;
    }
  }
  return best;
}

export function ComputeWin(props: { game: Game; onClose: () => void; onLearn: (id: string) => void }) {
  const { game } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const [tab, setTab] = useState('Prices');
  const [chip, setChip] = useState('b300');
  const board = useBoard();
  const fleet = gpuFleet(s, 0);
  const pick = (id: string) => {
    setChip(id);
    setTab('Buy chips');
  };
  return (
    <Win title="Compute market" onClose={props.onClose} width={720} tabs={['Prices', 'Buy chips', 'My fleet', 'How it works']} tab={tab} onTab={setTab} id="compute">
      {tab === 'Prices' && <Prices s={s} board={board} onPick={pick} onLearn={props.onLearn} />}
      {tab === 'Buy chips' && <Buy game={game} chip={chip} setChip={setChip} />}
      {tab === 'My fleet' && <Fleet game={game} rows={fleet} />}
      {tab === 'How it works' && <HowItWorks s={s} board={board} />}
      {tab !== 'How it works' && (
        <p class="dim compute-foot">
          You own {n0(fleet.reduce((a, r) => a + r.installed, 0))} chips{fleet.some((r) => r.onOrder) ? ` (+${n0(fleet.reduce((a, r) => a + r.onOrder, 0))} on order)` : ''} · GPU rent this month {money(firm.ledger.gpuRent ?? 0)} of {money(ledgerRevenue(firm.ledger))} revenue
        </p>
      )}
    </Win>
  );
}

function Prices(props: { s: GameState; board: Board | undefined; onPick: (id: string) => void; onLearn: (id: string) => void }) {
  const { s, board } = props;
  const best = bestPerMW(s);
  const real = (c: ChipDef) => board?.quotes.find((q) => q.id === c.vast)?.usdPerGpuHour;
  return (
    <div>
      <p class="muted">
        What one AI chip rents for by the hour, and what it costs to own. Power is your scarce input, so the column that matters most is <b>earns per MW</b>: how much one megawatt of <Term id="data-center" onLearn={props.onLearn}>AI hall</Term> makes filled with that chip.
      </p>
      <div class="table-scroll">
        <table class="compute-board" data-testid="chip-board">
          <thead>
            <tr>
              <th>Chip</th>
              <th class="right">Rent /GPU-hr</th>
              <th>90 days</th>
              <th class="right">Busy</th>
              <th class="right">Power</th>
              <th class="right">Buy, installed</th>
              <th class="right">Earns per MW</th>
              <th class="right">Pays back</th>
            </tr>
          </thead>
          <tbody>
            {CHIPS.map((c) => {
              const e = chipEconomics(s, c.id, s.firms[0]);
              const r = real(c);
              return (
                <tr key={c.id} class={`clickable ${c.id === best ? 'best' : ''}`} onClick={() => props.onPick(c.id)} title={`${c.blurb} Click to buy.`} data-testid={`chip-${c.id}`}>
                  <td>
                    <b>{c.short}</b> {c.id === best && <span class="tag LIVE">best per MW</span>}
                    <div class="dim small">
                      {c.family} · {c.year} · {c.memGB} GB
                    </div>
                  </td>
                  <td class="right num">
                    {usdHr(e.rent)}
                    {r !== undefined && <div class="dim small">real {usdHr(r)}</div>}
                  </td>
                  <td>
                    <Spark data={chipRentHistory(s, c.id)} color="#56B4E9" />
                  </td>
                  <td class="right num">{pct(e.util)}</td>
                  <td class="right num">
                    {c.kw} kW
                    <div class="dim small">{n0(e.chipsPerMW)} per MW</div>
                  </td>
                  <td class="right num">{money(e.price)}</td>
                  <td class="right num">
                    <b>{money(e.perMWHour * 24 * 30)}</b>
                    <div class="dim small">a month</div>
                  </td>
                  <td class="right num">{Number.isFinite(e.paybackMonths) && e.paybackMonths < 120 ? `${e.paybackMonths.toFixed(0)} mo` : 'never'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="dim">
        {board ? (
          <>
            <span class="tag LIVE">LIVE</span> Real prices: {board.source}, as of {board.asOf.replace('T', ' ').slice(0, 16)} UTC.{' '}
          </>
        ) : board === null ? (
          'Real-world GPU prices are unavailable right now. '
        ) : (
          'Fetching real-world GPU prices… '
        )}
        {s.cfg.baseline.mode === 'real' && s.cfg.baseline.chips ? 'This game started from those live prices. ' : 'In-game prices start from a fixed snapshot. '}
        Pays back = months for one chip's rent, after running costs and power, to repay its price at today's numbers. Click a chip to buy.
      </p>
    </div>
  );
}

function Buy(props: { game: Game; chip: string; setChip: (id: string) => void }) {
  const { game, chip } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  const def = CHIP[chip]!;
  const room = gpuRoom(s, 0);
  const e = chipEconomics(s, chip, firm);
  const maxFit = Math.max(0, Math.floor(((room.cap - room.own) * 1000) / def.kw));
  const freeFit = Math.max(0, Math.floor((room.free * 1000) / def.kw));
  const maxCash = Math.max(0, Math.floor(firm.cash / Math.max(1, e.price)));
  const [text, setText] = useState('1000');
  const n = Math.max(0, Math.floor(Number(text.replace(/[, ]/g, '')) || 0));
  const mwNeed = (n * def.kw) / 1000;
  const bump = Math.max(0, mwNeed - room.free);
  const cost = n * e.price;
  const wait = def.leadDays + Math.floor(n / 2000) * 5;
  const ready = dateLabel(Math.min(10_000, dayOf(s.tick) + wait) * 24);
  const hasTech = firm.techs.includes('gpu-halls');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (v: number) => setText(String(Math.max(0, Math.min(def.maxOrder, v))));
  return (
    <div class="col">
      <div class="row wrap" role="radiogroup" aria-label="Chip">
        {CHIPS.map((c) => (
          <button key={c.id} class={`btn small ${c.id === chip ? 'on' : ''}`} role="radio" aria-checked={c.id === chip} onClick={() => props.setChip(c.id)} data-testid={`buy-chip-${c.id}`}>
            {c.short}
          </button>
        ))}
      </div>
      <p class="muted">
        <b>{def.name}</b>: {def.blurb}
      </p>
      {(!hasTech || room.cap <= 0) && (
        <div class="callout" data-testid="gpu-steps">
          <b>Before you can own chips:</b>
          <ol>
            <li class={hasTech ? 'done' : ''}>Research <b>AI compute halls</b> (Research window, compute branch).</li>
            <li class={room.cap > 0 ? 'done' : ''}>Build an <b>AI compute hall</b> on powered land, with cooling and a substation.</li>
            <li>Come back here and buy chips to fill it.</li>
          </ol>
        </div>
      )}
      <div class="gpu-room" aria-label="AI hall space">
        <div class="gpu-room-bar">
          {room.cap > 0 && (
            <>
              <i class="own" style={{ width: `${(room.own / room.cap) * 100}%` }} />
              <i class="ten" style={{ width: `${(room.tenants / room.cap) * 100}%` }} />
              <i class="add" style={{ width: `${(Math.min(mwNeed, room.cap - room.own) / room.cap) * 100}%` }} />
            </>
          )}
        </div>
        <div class="dim small">
          {room.cap > 0 ? `AI hall space ${room.cap.toFixed(0)} MW: your chips ${room.own.toFixed(1)} MW · tenants ${room.tenants.toFixed(1)} MW · empty ${room.free.toFixed(1)} MW` : 'No AI compute hall yet: each one holds 90 MW of chips.'}
        </div>
      </div>
      <div class="row wrap">
        <label>
          How many{' '}
          <input type="text" inputMode="numeric" value={text} onInput={(ev) => setText((ev.target as HTMLInputElement).value)} style={{ width: '7em' }} data-testid="gpu-qty" aria-label="Number of chips" />
        </label>
        {[500, 1000, 2000].map((v) => (
          <button key={v} class="btn small" onClick={() => set(v)}>
            {n0(v)}
          </button>
        ))}
        <button class="btn small" onClick={() => set(Math.min(freeFit, maxCash))} disabled={freeFit <= 0} title="Fill the empty space without touching tenants">
          Fill empty space
        </button>
        <button class="btn small" onClick={() => set(Math.min(maxFit, maxCash, def.maxOrder))} title="As many as fit, your cash allows and the supplier will allocate">
          Max
        </button>
      </div>
      <dl class="kv">
        <dt>Cost</dt>
        <dd>
          {money(cost)} <span class="dim">({money(e.price)} each, installed with servers and networking)</span>
          {bump > 0 && room.cap > 0 && mwNeed <= room.cap - room.own + 1e-9 && <div class="warn small">Needs {bump.toFixed(1)} MW now leased to tenants: buying them out costs about one month of their rent.</div>}
          {cost > firm.cash && <div class="warn small">You have {money(firm.cash)}. Borrow in Finance or buy fewer.</div>}
        </dd>
        <dt>Power</dt>
        <dd>
          {mwNeed.toFixed(1)} MW of AI hall
          {room.cap <= 0 ? <span class="warn"> · you have no AI compute hall yet</span> : mwNeed > room.cap - room.own + 1e-9 && <span class="warn"> · only {Math.max(0, room.cap - room.own).toFixed(1)} MW left ({n0(maxFit)} chips)</span>}
        </dd>
        <dt>Arrives</dt>
        <dd>
          in {wait} days ({ready}) <span class="dim">· the supplier allocates at most {n0(def.maxOrder)} {def.short}s per order</span>
        </dd>
        <dt>Rent today</dt>
        <dd>
          {usdHr(e.rent)} per GPU-hour, about {pct(e.util)} of the time on the spot market
        </dd>
        <dt>Earns</dt>
        <dd>
          about {money(n * e.monthNet)} a month after running costs and power{' '}
          <span class="dim">· pays back in {Number.isFinite(e.paybackMonths) && e.paybackMonths < 120 ? `${e.paybackMonths.toFixed(0)} months` : 'never at today’s prices'}</span>
        </dd>
      </dl>
      <div class="row">
        <button
          class="btn primary"
          disabled={n <= 0}
          onClick={() => {
            const r = game.exec({ t: 'buyGpus', firm: 0, chip, qty: n });
            setMsg({ ok: r.ok, text: r.msg });
          }}
          data-testid="gpu-buy"
        >
          Buy {n0(n)} {def.short}s
        </button>
        {msg && (
          <span class={msg.ok ? 'pos' : 'warn'} data-testid="gpu-msg">
            {msg.text}
          </span>
        )}
      </div>
    </div>
  );
}

function Fleet(props: { game: Game; rows: ReturnType<typeof gpuFleet> }) {
  const { game, rows } = props;
  const s = game.state;
  const firm = s.firms[0]!;
  if (!rows.length) return <p class="muted">You do not own any chips yet. Open <b>Buy chips</b> to fill your AI compute halls, or keep leasing the space to tenants who bring their own.</p>;
  return (
    <div>
      <div class="table-scroll">
        <table data-testid="gpu-fleet">
          <thead>
            <tr>
              <th>Chip</th>
              <th class="right">Installed</th>
              <th class="right">On order</th>
              <th>Renting</th>
              <th class="right">Earns a month</th>
              <th class="right">Worth used</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const e = chipEconomics(s, r.chip.id, firm);
              const spotN = r.installed - r.underContract;
              const month = (spotN * e.rent * e.util + r.underContract * (r.contractPrice ?? 0)) * 720;
              return (
                <tr key={r.chip.id}>
                  <td>
                    <b>{r.chip.short}</b>
                  </td>
                  <td class="right num">{n0(r.installed)}</td>
                  <td class="right num">
                    {r.onOrder ? n0(r.onOrder) : '–'}
                    {r.nextArrivalDay !== null && <div class="dim small">arrives {dateLabel(r.nextArrivalDay * 24)}</div>}
                  </td>
                  <td>
                    {spotN > 0 && (
                      <div>
                        {n0(spotN)} spot at {usdHr(e.rent)}, {pct(e.util)} busy
                      </div>
                    )}
                    {r.underContract > 0 && (
                      <div>
                        {n0(r.underContract)} on contract at {usdHr(r.contractPrice ?? 0)} until {dateLabel((r.contractUntil ?? 0) * 24)}
                      </div>
                    )}
                    {r.installed === 0 && <span class="dim">waiting for delivery</span>}
                  </td>
                  <td class="right num">{money(month)}</td>
                  <td class="right num">{money(r.value)}</td>
                  <td>
                    <div class="row wrap">
                      {spotN > 0 &&
                        Object.entries(CONTRACT_TERMS).map(([m, share]) => (
                          <button key={m} class="btn small" onClick={() => game.exec({ t: 'gpuContract', firm: 0, chip: r.chip.id, months: Number(m) })} title={`Rent all ${n0(spotN)} spot ${r.chip.short}s on a ${m}-month contract at ${usdHr(e.rent * share)} per GPU-hour, always busy`} data-testid={`gpu-contract-${r.chip.id}-${m}`}>
                            {m}-mo contract {usdHr(e.rent * share)}
                          </button>
                        ))}
                      {spotN > 0 && (
                        <button class="btn small" onClick={() => game.exec({ t: 'sellGpus', firm: 0, chip: r.chip.id, qty: Math.max(1, Math.round(spotN / 4)) })} title={`Sell a quarter of your spot ${r.chip.short}s at ${money(resalePrice(s, r.chip.id))} each`} data-testid={`gpu-sell-${r.chip.id}`}>
                          Sell ¼ ({money(Math.max(1, Math.round(spotN / 4)) * resalePrice(s, r.chip.id))})
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="dim">Spot chips earn today's price when a renter wants them. A contract locks a lower price, but they are always busy and cannot be sold until it ends. Used chips sell for {pct(0.6)} of a new one's price.</p>
    </div>
  );
}

function HowItWorks(props: { s: GameState; board: Board | undefined }) {
  const { s } = props;
  const h = chipEconomics(s, 'h100');
  const b = chipEconomics(s, 'b300');
  return (
    <div class="learn-body">
      <h4>Two ways to make money from an AI compute hall</h4>
      <ol>
        <li>
          <b>Lease the space.</b> Tenants bring their own chips and pay rent for power and cooling, per kilowatt per month. Low risk, steady, and you spend nothing on chips.
        </li>
        <li>
          <b>Own the chips.</b> You buy GPUs and rent them out by the hour. One megawatt full of B300s earns about {money(b.perMWHour * 720)} a month against roughly {money((b.perMWHour * 720) / 6)} from leasing the same space, but costs about {money(b.chipsPerMW * b.price)} up front, and chips lose value as newer ones arrive.
        </li>
      </ol>
      <h4>Spot or contract</h4>
      <p>
        <b>Spot:</b> your chips earn today's price whenever someone wants them, so some hours they sit idle. <b>Contract:</b> a customer reserves them for 6, 12 or 24 months at 5 to 15% below today's price. They are always busy and you know your income, but you cannot sell them until the contract ends, and you miss out if prices rise.
      </p>
      <h4>Power is the limit</h4>
      <p>
        A chip is only as useful as the power and cooling behind it. One megawatt runs about {n0(h.chipsPerMW)} H100s or {n0(b.chipsPerMW)} B300s. So compare chips by what a megawatt earns, not by the price of one chip. Electricity itself is a small part of the cost: at today's power price it is about {usdHr(((s.grid.avgPrice || 50) * 1.3) / 1000)} per H100-hour.
      </p>
      <h4>Why prices move</h4>
      <ul>
        <li>The GPU rental index follows demand for AI compute; events like a model breakthrough or a chip glut push it around.</li>
        <li>Every chip loses value as newer ones arrive: the A100 falls fastest, the B300 slowest.</li>
        <li>New chips are allocated: big orders wait longer, and the newest chips have the longest queue.</li>
      </ul>
      <h4>Where the real prices come from</h4>
      <p>
        In Real-World Mode, each chip starts from the live median asking price on the Vast.ai GPU marketplace (on-demand offers). That is a marketplace snapshot, not a contract or an index price, and large cloud contracts usually price lower. Educational simulation, not investment advice.
      </p>
    </div>
  );
}
