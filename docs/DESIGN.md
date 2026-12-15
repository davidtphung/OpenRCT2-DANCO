# Design: thesis, first principles and the MDA breakdown

Powered Land Tycoon is a tycoon game about one scarce thing: **land that already
has power**. This document says why the game is built the way it is, using
first principles, systems thinking, a handful of mental models and the
Mechanics / Dynamics / Aesthetics (MDA) framework, with worked examples from the
shipped game. Where a system is thinner than the design intends, it says so.

## 1. Thesis

> Electricity cannot be stockpiled at scale, must balance every second, and takes
> years to build. So the binding constraint on modern industry is not money or
> land: it is a grid connection. Whoever understands that constraint, and the
> trade-offs between the ways of relieving it, wins. Whoever ignores the shared
> consequences loses together with everyone else.

Everything in the game follows from that: you bid for parcels by their
interconnection allotment, you choose how to power what you build, your choices
move a price and a footprint that every firm on the map shares, and no energy
source is free of a cost you can see.

## 2. First principles

Each rule in the simulation is reduced from a physical or economic fact, then
simplified. The left column is the fact; the right is where it lives in the game.

| Fact | In the game |
|---|---|
| Supply must equal demand every instant | The grid is dispatched every game hour. A shortfall is not a number that goes negative: it is load being cut off (`src/sim/grid.ts`) |
| The cheapest available plant runs first; the last one needed sets the price | Merit-order dispatch across the region's fleet and every firm's plants. The HUD names the fuel that is setting the price |
| Sun and wind have no fuel cost and no off switch | Solar and wind offer at zero and follow a weather model; surplus is curtailed unless stored |
| Storage moves energy in time; it does not create it | Batteries charge when the price is below the recent average and discharge when it is above, with round-trip losses |
| Heat is the by-product of every watt of computing | A data hall's heat must be removed by cooling plants or servers throttle; if cooling loses power, halls overheat and trip |
| Wires are finite and slow to build | Each parcel can exchange only its allotment with the grid. More capacity means joining an interconnection queue |
| Fuel and materials are bought on world markets | Building costs and plant fuel are priced daily from fifteen commodities; a copper squeeze makes every substation dearer |
| Pollution is paid for by people who did not choose it | A shared footprint and local pollution overlay move the carbon price, public opinion, permits and, in the end, the fate of the game |
| Capital is patient or it is nothing | Nuclear and hydro take years of permitting and construction; the game clock is fast so those years are felt, not skipped |

## 3. Systems thinking: stocks, flows and loops

The simulation is a set of stocks (cash, stored energy, hall temperature, the
footprint, public opinion, reputation, stockpiles) changed by flows each tick.
The interesting behaviour comes from the loops between them.

**Reinforcing loops (growth or collapse)**

- *Compounding*: revenue buys halls and plants, which earn more revenue. Limited by lease demand, land and grid capacity.
- *Reputation*: reliable service raises reputation, which fills halls faster, which funds redundancy, which makes service more reliable. It runs backwards just as well after a string of outages.
- *Debt*: borrowing buys assets, which raise the credit line. A bad year turns it into a spiral: interest, then overdraft, then bankruptcy after 60 days without cash.

**Balancing loops (push-back)**

- *Rate cases*: industrial load grows, the utility builds gas peakers to keep the lights on, delivery charges rise for everyone, importing power gets less attractive.
- *Footprint*: fossil output raises the footprint, the carbon price rises with it, fossil plants fall down the merit order.
- *Opinion*: pollution and blackouts near town lower opinion, permits slow, protests blockade sites, expansion slows.
- *Land*: each sale raises the price of the parcels around it.

**Delays** are where players get hurt, as in real infrastructure: permits,
construction, interconnection queues, lease-up, and the slow decay of the
footprint (a half-life of about a year and a half). A decision's cost arrives
long after its benefit.

**The failure cascade** is the designed example of emergence. Nothing scripts
it; it falls out of the rules:

```
regional shortfall -> industry curtailed first -> a firm's supply < its load
  -> loads shed in order (mines, factories, support, cooling, then critical IT)
  -> cooling plants lose power -> hall temperature climbs 8 C an hour
  -> halls trip above 40 C -> tenants offline until they cool below 30 C
  -> monthly uptime misses 99.9% -> credits paid, tenants leave, reputation falls
```

The built-in UPS covers two hours of IT load, not cooling, so a short dip is
survivable and a long one is not. On-site generation, batteries and spare
interconnection each break the chain at a different link.

## 4. Mental models the game teaches

| Model | Where the player meets it |
|---|---|
| Merit order and marginal pricing | The dispatch chart and the "why is the price what it is" explanation |
| Capacity factor is not capacity | A 30 MW solar farm and a 30 MW share of a reactor deliver very different energy; the report shows both |
| Dispatchable, baseload, variable | Build cards label every plant; storage decisions follow |
| Levelised cost is not the whole story | The report gives cost per MWh and says what it leaves out (timing, firmness) |
| Option value and risk | Geothermal shows drilling odds before you commit; nuclear shows licence time by region |
| Tragedy of the commons | The footprint is shared; the cheapest private choice is the costliest public one; pacts are the remedy |
| Hedging versus speculating | Fixed-price supply protects a known need; a futures position is a bet with margin calls |
| Second-order effects | Your new load raises everyone's delivery charges, including your own |
| Redundancy and single points of failure | One cooling plant, one substation, one fuel |

## 5. MDA: mechanics, dynamics, aesthetics

**Mechanics** (the rules and data)

- Hourly ticks, a seeded random stream, and commands as the only way to change state.
- A 65×65 tile county on a section-line road grid: 64 parcels with allotment, water rights, resource quality, terrain type and a market-roll token.
- Thirty building types with data-driven cost, bill of materials, permit and build time, output, emissions, water and nuisance.
- Merit-order dispatch, storage, shortage shedding, utility planning.
- A commodity market with spot trades, fixed-price contracts and margin-traded positions.
- A daily two-dice roll: parcels with the matching token pay their resource; a 7 draws an event card.
- Rival firms with four personalities using the same commands as the player.
- Offers, counter-offers, embargo, alliance and a footprint pact.
- A 24-technology research tree, victory points on five tracks, scenarios with objectives.

**Dynamics** (what emerges in play)

- *Land rush*: the best allotments and tokens go first, and prices climb around every sale.
- *The evening problem*: solar is cheap until sunset; players discover storage and firm power from their own bills.
- *Race versus restraint*: growing fastest on gas wins points and pushes the footprint that can end the game for everyone.
- *Boom and squeeze*: a commodity spike lands in the middle of a build-out; hedgers shrug, others stall.
- *Diplomacy under pressure*: the firm that most needs a pact is usually the one others least want to help.
- *Patience pays, sometimes*: a reactor started in year two changes the last third of the game; started in year eight it never matters.

**Aesthetics** (what the player should feel)

| Target feeling | How the game reaches for it |
|---|---|
| Discovery | Systems explain themselves: every refusal, outage and price spike has a reason in plain words, with a link to the codex |
| Mastery | A legible sim rewards planning: redundancy, timing, reading the chart |
| Tension | Shared risk and visible countdowns; auctions with a closing date |
| Fellowship and rivalry | Named rivals with motives; trade and pacts |
| Tactile satisfaction | Placement pop, dust, floating costs, dice, synthesised sound, trucks arriving |
| Responsibility | The town reacts; the report asks what you could have done differently |

Designers work from mechanics outward; players experience aesthetics first. The
test of a mechanic here is whether a player who never opens the codex still
*feels* the principle behind it.

## 6. Worked examples

**A. One gas peaker.** Mechanic: 60 MW, cheap to build, costly per MWh, fast.
Dynamic: it sits idle most hours and runs flat out when the reserve margin is
thin and the price is at its highest. Aesthetic: the player watches a machine
that "does nothing" pay for itself in a heat wave, and understands why grids
keep plants like that.

**B. A drought.** Mechanic: hydro output and water rights are cut and water gets
dear. Dynamic: evaporative cooling, cheap all year, becomes the bottleneck;
halls throttle; the firm with dry coolers carries on at a higher power bill.
Aesthetic: the trade-off chosen two years earlier comes due.

**C. A contested parcel.** Mechanic: three-day ascending auction; rivals bid
when a parcel scores well for their personality. Dynamic: the renewables firm
chases the windy ridge, the opportunist chases the best token. Aesthetic: the
map feels inhabited.

## 7. Product life cycle

Every asset in the game moves through the same stages. Costs and risks sit in
different places for different technologies, which is most of what there is to
learn.

| Stage | What happens in the game | Where the risk is |
|---|---|---|
| 1. Site | Bid for a parcel: allotment, water, resource quality, hazards, token | Paying for land you cannot connect or permit |
| 2. Permit | Days scale with region, public opinion, policy events and, for reactors, the regulatory climate | Delay; protests; a frozen council below opinion 15 |
| 3. Procure | Cash plus a bill of materials at today's commodity prices; stock is used first | Price spikes; supply-chain snarls |
| 4. Build | Trucks deliver; a site cannot finish until they arrive | Time; logistics events; a dry geothermal well |
| 5. Commission | Clean-energy credit is paid on completion | Policy changes between start and finish |
| 6. Operate | Fuel, upkeep, wages, water, carbon; revenue from energy, leases or goods | Fuel prices, weather, outages, events |
| 7. Maintain and upgrade | Research changes what plants can do (capture, efficiency, storage hours) | Falling behind rivals |
| 8. Retire | Demolition salvage; reactors draw on a decommissioning fund built up while running | Unfunded liabilities; stored used fuel |

Front-loaded assets (nuclear, hydro, geothermal) carry their risk in stages 2 to
4 and are cheap to run. Back-loaded assets (gas, coal) are quick to stage 6 and
carry their risk there, in fuel and carbon. Solar and wind are quick and cheap
at every stage but leave a gap in stage 6 that something else must fill.

## 8. Supply chain

```
parcel yields and mines            factories                    what uses them
-----------------------            ---------                    --------------
copper, steel*, aluminum* ------>  (bought or stocked) ------>  every building's bill of materials
silicon, rare earths, copper --->  component fab ---------.
components, steel, aluminum ---->  rack plant ------------+-->  data halls (racks)
lithium, nickel*, cobalt*, copper -> battery plant -------+-->  battery storage
steel, copper, helium, components -> cryogenics works ----'-->  quantum labs (cryostats, helium)
gas, coal, uranium ------------------------------------------>  power plants (fuel)
carbon credits ----------------------------------------------->  offsets what you emit
* market only in this version
```

- **Sources.** Each parcel type yields one commodity when its token is rolled, if you are working the land; a mine or well triples it and adds steady output.
- **Transformation.** Factories convert inputs to goods every hour, limited by power, water and strikes.
- **Buffers.** The stockpile sits between every stage. Holding more protects you from spikes and ties up cash: the just-in-time versus stockpile decision.
- **Markets.** Anything can be bought or sold at a spread. Contracts fix a price; positions bet on one.
- **Shocks.** Events hit one link at a time: a copper squeeze, a chip shortage, sanctions on reactor fuel, a helium shortage, a logistics snarl that slows every construction site.

**What is thin today.** Freight is not modelled as its own network: trucks gate
construction and show activity, but there is no rail, port or pipeline capacity
and no shipping delay on market purchases. Steel, aluminum, nickel and cobalt
come only from the market. Rivals trade with the player but not yet with each
other. These are listed in `README.md` under "Honest status".

## 9. Site factors, in one place

| Factor | Mechanic |
|---|---|
| Weather and climate | Regional temperature curve drives demand and cooling; heat waves and winter storms are event cards weighted by region |
| Natural hazards | Hurricane, flood, wildfire and earthquake cards damage sites; river parcels flood and forest parcels burn more often |
| Community | Opinion from jobs, community spending, pollution, blackouts and reactors; slow permits, frozen permits and protests follow |
| Policy | Clean-energy credits, permitting reform, large-load tariffs, emergency carbon levies; rate cases raise delivery charges as load grows |
| Construction cost | Cash plus materials at the day's market prices, less the region's equipment tax break |
| Supply chain | Deliveries gate completion; snarls halve construction speed; fuel and inputs are bought, stocked or contracted |
