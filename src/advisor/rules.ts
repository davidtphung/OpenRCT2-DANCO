// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// How the game actually works, written from the simulation code (src/sim). Shared by the AI
// advisor's prompt (server/market/advisor.ts) and the built-in answers below, which work offline
// and with no AI configured. Keep in step with the rules in src/sim when they change.

export const RULES_PRIMER = `POWERED LAND TYCOON: HOW THE GAME WORKS (authoritative; trust this over general knowledge)

LAND AND BUILDING
- You buy parcels at the Land office by bidding. You can only build inside parcels you own.
- A building must fit inside one parcel, on open land, trees or rocks (not water, roads or the town).
- Every building must touch a public road or one of your own buildings, so trucks can reach it.
- Each building waits for a permit, then construction. Permit time depends on public opinion of your firm; below 15 opinion the council freezes your permits.
- Construction uses materials (steel, copper and so on) bought from the market or your stock.

GRID CONNECTION AND SUBSTATIONS
- Each parcel has an interconnection allotment in MW (shown in the Land office and parcel panel).
- A substation (2x2 tiles, 200 MW, about $5.5M, 20-day permit, 60-day build) connects a parcel to the grid.
- Your company's total grid connection is the SUM over your parcels of min(parcel allotment, substation MW on that parcel). A parcel with no substation adds 0 MW of grid connection.
- Your plants and loads net out across ALL your parcels. So a building on a lot without its own substation can still run on spare connection capacity from substations on your other lots. Add a substation on a new lot when you need that lot's own allotment (more room to import or export), not just because the lot is new.
- If your net demand exceeds your total grid connection, you cannot import more: build or upgrade connection, or generate on-site.
- You can raise a parcel's allotment through the interconnection queue (costs per MW and takes months).

POWER MARKET
- Wholesale power is cleared by merit order: the cheapest plants run first and the most expensive plant needed sets the price for everyone.
- When supply is short, industry (including yours) is curtailed first, then the town is blacked out. Blackouts hurt opinion and shrink the town.
- Generators earn the market price for power they export; your loads pay it (plus delivery charges) for power they import.
- Batteries charge when power is cheap or surplus and discharge into the evening peak; they do not make energy.

DATA CENTRES AND INDUSTRY
- Data halls (air, liquid-cooled, GPU) are heavy steady loads. They need cooling plants on your land (dry coolers use fans and no water but more power, and struggle in heat; evaporative coolers use water). Without enough cooling, halls throttle or trip.
- Halls lease their capacity to tenants at the market lease rate; GPU halls follow the live GPU rental price. Going down breaks uptime promises (SLAs) and costs money and reputation.
- Land companies compete for parcels too: Fenwick Acreage (speculator) buys powered parcels early, often outbidding you, and lists them for resale at a markup; Gridstone Sites (developer) builds a substation and pays for a +100 MW grid upgrade, then sells a shovel-ready site at a premium (you skip permits and part of the queue). Listed parcels are in the Land office (filter For sale) and on the map with a gold dashed border; buy one from the parcel panel. Prices come down slowly if nobody buys. Land companies cannot win on points.
- The league table (Goals window) compares every company's power capacity, compute, land and net worth. When you lead an aggressive energy rival by 2+ victory points it may lobby against your permits, poach your tenants, or (Magpie) try a cyberattack; public opinion, reputation, fair lease prices and a security operations center are your defenses.
- Competing with rivals (Trade window, per rival): at 2 victory points you can lobby against their permits ($8M: their pending permits wait 30 more days, new ones take 30% longer for 90 days) or poach their tenants ($5M, needs your own empty halls). Covert moves are crimes: a cyber intrusion at 4 VP ($15M, 30% chance of being traced, $50M fine) and an EMP strike at 5 VP ($60M, 50% traced, $250M fine, every rival embargoes you). Their security operations center, cyber defenses, hardening and EMP shielding blunt the attack. If traced: opinion and reputation fall, regulators slow your permits 50% for 6-12 months, and the target strikes back with a cyberattack. Your own SOC protects you the same way.
- AI compute halls can also hold your OWN chips (A100, H100, H200, B200, B300), bought in the Compute market window and rented by the GPU-hour: spot (today's price, sometimes idle) or a 6/12/24-month contract (5-15% below spot, always busy, cannot sell until it ends). Owning earns several times more per MW than leasing space but costs tens of thousands of dollars per chip, chips arrive after a lead time (B300 about 120 days), suppliers cap each order, and rental prices fall every year as newer chips arrive. Compare chips by what a megawatt earns.
- Mines need a parcel with the right resource underfoot and triple that parcel's market-roll yield. Factories turn materials into goods.

MARKET ROLL AND EVENTS
- Every day at 06:00 two dice are rolled. Parcels whose number token matches pay their resource yield to the owner. A 7 draws an event card instead.
- Events (heat waves, storms, outages, protests, price shocks) change demand, output, prices or damage sites. In Real-World Mode, live weather alerts can start the game with an event in effect.

TOWN, OPINION AND FOOTPRINT
- Security and resilience: Security operations center (Grid tools) cuts cyberattack harm 60%; Zero-trust OT security research cuts another 25%. Grid hardening yard cuts solar-storm and EMP damage 35% (other disasters 15%); EMP and geomagnetic hardening research cuts 60%. Events include cyberattacks on one firm or the whole grid, geomagnetic storms, a rare electromagnetic pulse, hurricanes, floods, wildfires, tornadoes, hail (worst for solar) and earthquakes; damaged sites can be rush-repaired.
- Town services (Town tools): Fire station, Hospital, Water treatment plant, School, Community center and library, Electric bus depot. Each raises public opinion and speeds town growth; fire stations cut storm/fire/flood damage to your sites by about 30%, water treatment cuts pollution complaints by a quarter, schools speed research a little. All six give a bonus.
- Public opinion of your firm comes from jobs you provide, community projects and parks, town services you run, your clean share, pollution and noise near town, blackouts blamed on industry, unease about reactors, and your share of a high footprint.
- The town starts as a village and grows with reliable power, jobs and goodwill; its electricity demand grows with it.
- The Global Footprint is shared by every firm. If it stays critical too long the game ends in catastrophe. The carbon price rises with the footprint.

MONEY, RESEARCH AND WINNING
- Borrow in Finance; the loan limit grows with your assets; interest is charged monthly (higher if reputation is below 40).
- Research unlocks technologies (for example small modular reactors, enhanced geothermal). Each R&D lab adds 30% to research speed, up to three labs.
- Victory points come from profit, output, reliability, research, clean investment and bonuses. The first firm to the scenario's target wins.
- Simple Mode softens the rules (more cash, faster permits and builds, less damage, cheaper loans). Pro Mode is the full simulation.
- Real-World Mode starts from live market data; Fixed Scenario Mode uses a frozen snapshot for fair leaderboards.`;

/** Built-in answers for common questions: instant, exact, and available with no AI. */
export const FAQ: { q: string; keys: RegExp; a: string }[] = [
  {
    q: 'Do I need a substation on every lot?',
    keys: /substation|sub-station|connect.*(lot|parcel)|(lot|parcel).*connect/i,
    a: 'Not always. Your plants and loads net out across all your parcels, and your total grid connection is the sum, over your parcels, of each parcel\'s allotment capped by the substations on that parcel. A new lot with no substation adds 0 MW of connection, but its buildings can still run on spare capacity from substations on your other lots. Add a substation there when you need that lot\'s own allotment, for example to export a big plant or feed a large data hall. One substation carries 200 MW.',
  },
  {
    q: 'Why can\'t I build here?',
    keys: /can'?t build|cannot build|won'?t (let me )?build|not allowed|build.*fail/i,
    a: 'Check four things: you must own the parcel; the building must fit inside that one parcel on open land, trees or rocks (not water or road); it must touch a road or one of your buildings so trucks can reach it; and you need the cash (or materials) shown in the build card. If your public opinion is below 15, permits are frozen.',
  },
  {
    q: 'Why is my power price so high?',
    keys: /price.*(high|expensive|spike)|(high|expensive).*price|why.*price/i,
    a: 'The most expensive plant needed to meet demand sets the price for everyone (merit order). Prices spike in the evening peak, in heat waves and cold snaps, during plant outages, and as the town grows. Adding cheap generation (solar, wind, nuclear) or batteries for the peak lowers what you pay. The Power window shows which fuel is setting the price right now.',
  },
  {
    q: 'Do data halls need cooling?',
    keys: /cool|data ?hall|data ?cent|gpu hall/i,
    a: 'Yes. Every data hall needs cooling plants on your land. Dry coolers use no water but more electricity and struggle on hot days; evaporative coolers are efficient but use water. Without enough cooling, halls throttle or trip, which breaks tenant uptime promises.',
  },
  {
    q: 'How do I raise public opinion?',
    keys: /opinion|protest|permit.*(slow|frozen)|council/i,
    a: 'Provide jobs, fund community projects in the Town window, build parks, run a cleaner mix, keep polluting plants away from town, and avoid blackouts. Low opinion slows permits; below 15 they freeze, and protests can blockade your sites.',
  },
  {
    q: 'How does the market roll work?',
    keys: /roll|dice|token|yield/i,
    a: 'Every day at 06:00 two dice are rolled. Each parcel with a matching number token pays its resource yield to its owner; a mine triples that yield. A 7 draws an event card instead. Numbers near 7 (6 and 8) come up most often.',
  },
  {
    q: 'How do I win?',
    keys: /win|victory|points|vp\b/i,
    a: 'Earn victory points from profit, output, reliability, research, clean investment and bonuses; the Goals window shows each track and the target. Keep the shared Global Footprint out of the critical zone, or everyone loses to catastrophe.',
  },
  {
    q: 'I\'m running out of money. What now?',
    keys: /money|cash|broke|loan|borrow|debt/i,
    a: 'Borrow in Finance (the limit grows with your assets), sell surplus materials in the Market, and prioritise buildings that earn quickly: halls with tenants, cheap generation that exports at peak prices. Avoid stacking slow, expensive projects at once.',
  },
  {
    q: 'What does the Global Footprint do?',
    keys: /footprint|carbon|emission|co2/i,
    a: 'It is the shared climate damage from every firm\'s emissions. As it rises, the carbon price rises with it; if it stays critical too long the game ends in catastrophe for everyone. Clean plants, storage and research (like carbon capture) help bring it down.',
  },
  {
    q: 'How do I make my town grow?',
    keys: /town|city|grow|population/i,
    a: 'The town grows with reliable power (no blackouts), jobs from your operating plants and factories, and good public opinion. Blackouts shrink it. As it grows its demand grows too, so plan capacity ahead of the evening peak.',
  },
];

/** The best built-in answer for a question, or null. */
export function faqAnswer(question: string): (typeof FAQ)[number] | null {
  for (const f of FAQ) if (f.keys.test(question)) return f;
  return null;
}
