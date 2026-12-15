// data/regions.json
var regions_default = {
  _meta: {
    status: "ILLUSTRATIVE",
    note: "Seed values for gameplay and for the OFFLINE (simulated) market baseline. They are rounded, approximate and NOT authoritative. Prices, grid mix shares and resource scores must be refreshed from EIA, NREL, DOE and NRC before being quoted anywhere. See docs/DATA_SOURCES.md.",
    todo: "Refresh retail prices from EIA API v2 electricity/retail-sales, grid mix from EIA electricity/rto fuel-type data, resource quality from NREL, nuclear climate from NRC/state statutes.",
    seedDate: "2026-12-15",
    scales: {
      resource: "0..1 relative quality score (not a capacity factor)",
      risk: "0..1 relative annual likelihood weight",
      stress: "0..1 relative water stress",
      nuclearClimate: "0 hostile .. 1 supportive (regulatory + political, simplified)"
    }
  },
  regions: [
    {
      id: "nova",
      name: "Northern Virginia",
      state: "VA",
      stateName: "Virginia",
      utility: "Dominion Energy Virginia",
      iso: "PJM",
      isoZone: "DOM",
      hubLabel: "PJM Dominion zone",
      balancingAuthority: "PJM",
      lat: 39,
      lon: -77.5,
      town: "Ashbrook",
      tagline: "Data Center Alley: huge demand, tight interconnection.",
      whyPrice: [
        "Dominion's zone sits inside PJM, a multi-state market where the cheapest available plants run first and the last plant needed sets the hourly price.",
        "Natural gas and nuclear supply most of the energy, so wholesale prices tend to follow the gas price.",
        "Fast data-center growth means new transmission and substations, and PJM also pays plants to be available through a capacity market. Both show up in the delivered price."
      ],
      market: { retailIndustrialCents: 8.8, retailCommercialCents: 9.4, wholesaleUsdMWh: 42, demandChargeUsdKwMonth: 9, capacityMarket: true },
      gridMix: { gas: 0.55, nuclear: 0.3, coal: 0.03, solar: 0.06, wind: 0, hydro: 0.01, geothermal: 0, other: 0.05 },
      climate: { meanC: 13, seasonalAmpC: 12, diurnalAmpC: 5, biome: "temperate" },
      resource: { solar: 0.55, wind: 0.25, geothermal: 0.05, hydro: 0.25 },
      water: { stress: 0.25, rivers: 1 },
      landPricePerTile: 26e4,
      nuclearClimate: 0.7,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.06, propertyTaxRate: 0.011 },
      risk: { heatWave: 0.4, drought: 0.15, hurricane: 0.3, wildfire: 0.03, winterStorm: 0.4, earthquake: 0.03 },
      permitDays: 150,
      queueMonths: 40,
      townPeakMW: 620,
      computeDemand: 1.5,
      parcelTypes: { plains: 4, forest: 3, river: 2, ridge: 1 }
    },
    {
      id: "texas",
      name: "Texas (ERCOT)",
      state: "TX",
      stateName: "Texas",
      utility: "Oncor (ERCOT North)",
      iso: "ERCOT",
      isoZone: "HB_NORTH",
      hubLabel: "ERCOT North Hub",
      balancingAuthority: "ERCO",
      lat: 32.8,
      lon: -97,
      town: "Caddo Springs",
      tagline: "Cheap gas, big wind, an island grid with wild price spikes.",
      whyPrice: [
        "ERCOT is an energy-only market: plants are paid for the energy they sell, not for standing by, so scarcity shows up as very high prices for a few hours.",
        "Cheap natural gas, wind and solar keep the average price low.",
        "The Texas grid has only small links to its neighbors, so it cannot import much when supply is short, as during the February 2021 winter storm."
      ],
      market: { retailIndustrialCents: 6.6, retailCommercialCents: 8.9, wholesaleUsdMWh: 33, demandChargeUsdKwMonth: 6, capacityMarket: false },
      gridMix: { gas: 0.44, nuclear: 0.09, coal: 0.14, solar: 0.08, wind: 0.24, hydro: 0, geothermal: 0, other: 0.01 },
      climate: { meanC: 19, seasonalAmpC: 11, diurnalAmpC: 7, biome: "plains" },
      resource: { solar: 0.75, wind: 0.85, geothermal: 0.15, hydro: 0.05 },
      water: { stress: 0.55, rivers: 1 },
      landPricePerTile: 11e4,
      nuclearClimate: 0.7,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.08, propertyTaxRate: 0.018 },
      risk: { heatWave: 0.7, drought: 0.5, hurricane: 0.25, wildfire: 0.2, winterStorm: 0.45, earthquake: 0.02 },
      permitDays: 90,
      queueMonths: 30,
      townPeakMW: 700,
      computeDemand: 1.2,
      parcelTypes: { plains: 4, basin: 4, flats: 2, mesa: 1, river: 1 }
    },
    {
      id: "arizona",
      name: "Arizona",
      state: "AZ",
      stateName: "Arizona",
      utility: "APS / SRP",
      iso: "NONE",
      isoZone: "PALOVERDE",
      hubLabel: "Palo Verde hub (proxy, simulated)",
      balancingAuthority: "AZPS",
      lat: 33.4,
      lon: -112,
      town: "Sol Verde",
      tagline: "World-class sun, scarce water, copper in the hills.",
      whyPrice: [
        "Arizona has no organized wholesale market: regulated utilities own plants and wires and set rates through the state utility commission.",
        "Gas, the Palo Verde nuclear station and fast-growing solar supply most energy. Summer air conditioning drives the peaks that the system must be built for.",
        "Water is limited, so plants and industry that use it for cooling face real constraints."
      ],
      market: { retailIndustrialCents: 7.9, retailCommercialCents: 11.4, wholesaleUsdMWh: 46, demandChargeUsdKwMonth: 10, capacityMarket: false },
      gridMix: { gas: 0.44, nuclear: 0.28, coal: 0.1, solar: 0.11, wind: 0.02, hydro: 0.05, geothermal: 0, other: 0 },
      climate: { meanC: 23, seasonalAmpC: 11, diurnalAmpC: 8, biome: "desert" },
      resource: { solar: 0.95, wind: 0.3, geothermal: 0.25, hydro: 0.2 },
      water: { stress: 0.9, rivers: 0 },
      landPricePerTile: 12e4,
      nuclearClimate: 0.6,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.06, propertyTaxRate: 9e-3 },
      risk: { heatWave: 0.9, drought: 0.8, hurricane: 0, wildfire: 0.35, winterStorm: 0.02, earthquake: 0.05 },
      permitDays: 110,
      queueMonths: 34,
      townPeakMW: 680,
      computeDemand: 1.2,
      parcelTypes: { flats: 4, ridge: 4, mesa: 2, plains: 1, hotspring: 1 },
      yieldOverrides: { basin: "helium" }
    },
    {
      id: "georgia",
      name: "Georgia",
      state: "GA",
      stateName: "Georgia",
      utility: "Georgia Power",
      iso: "NONE",
      isoZone: "SOCO",
      hubLabel: "Southern Company area (proxy, simulated)",
      balancingAuthority: "SOCO",
      lat: 33.7,
      lon: -84.4,
      town: "Peachtree Fork",
      tagline: "Regulated utility, new nuclear, fast-growing load.",
      whyPrice: [
        "Georgia Power is a regulated, vertically integrated utility: the state commission approves the plants it builds and the rates it charges.",
        "Rates reflect natural gas costs and the capital cost of Vogtle units 3 and 4, the first new US reactors completed in decades.",
        "There is no hourly wholesale market like PJM or ERCOT here, so the game shows a simulated proxy price."
      ],
      market: { retailIndustrialCents: 7.2, retailCommercialCents: 11.3, wholesaleUsdMWh: 38, demandChargeUsdKwMonth: 8, capacityMarket: false },
      gridMix: { gas: 0.43, nuclear: 0.3, coal: 0.14, solar: 0.06, wind: 0, hydro: 0.03, geothermal: 0, other: 0.04 },
      climate: { meanC: 17, seasonalAmpC: 10, diurnalAmpC: 6, biome: "temperate" },
      resource: { solar: 0.65, wind: 0.12, geothermal: 0.04, hydro: 0.3 },
      water: { stress: 0.35, rivers: 1 },
      landPricePerTile: 105e3,
      nuclearClimate: 0.8,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.07, propertyTaxRate: 0.012 },
      risk: { heatWave: 0.5, drought: 0.3, hurricane: 0.35, wildfire: 0.05, winterStorm: 0.15, earthquake: 0.02 },
      permitDays: 120,
      queueMonths: 36,
      townPeakMW: 640,
      computeDemand: 1.1,
      parcelTypes: { forest: 4, plains: 3, river: 2, ridge: 1 }
    },
    {
      id: "illinois",
      name: "Illinois",
      state: "IL",
      stateName: "Illinois",
      utility: "ComEd",
      iso: "PJM",
      isoZone: "COMED",
      hubLabel: "PJM ComEd zone",
      balancingAuthority: "PJM",
      lat: 41.8,
      lon: -88,
      town: "Prairie Junction",
      tagline: "The nuclear heartland, with wind on the prairie.",
      whyPrice: [
        "Northern Illinois is in PJM and has the largest nuclear fleet of any state, which supplies steady low-emission baseload power.",
        "Wind farms add cheap energy when the wind blows; coal and gas fill the gaps.",
        "Customers pay separately for energy, capacity and delivery, so the delivered price is well above the hourly wholesale price."
      ],
      market: { retailIndustrialCents: 8.6, retailCommercialCents: 11.8, wholesaleUsdMWh: 34, demandChargeUsdKwMonth: 8, capacityMarket: true },
      gridMix: { gas: 0.16, nuclear: 0.54, coal: 0.15, solar: 0.02, wind: 0.13, hydro: 0, geothermal: 0, other: 0 },
      climate: { meanC: 10, seasonalAmpC: 14, diurnalAmpC: 5, biome: "plains" },
      resource: { solar: 0.5, wind: 0.7, geothermal: 0.03, hydro: 0.1 },
      water: { stress: 0.2, rivers: 1 },
      landPricePerTile: 95e3,
      nuclearClimate: 0.75,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.06, propertyTaxRate: 0.02 },
      risk: { heatWave: 0.35, drought: 0.2, hurricane: 0, wildfire: 0.02, winterStorm: 0.6, earthquake: 0.03 },
      permitDays: 130,
      queueMonths: 38,
      townPeakMW: 660,
      computeDemand: 1.1,
      parcelTypes: { plains: 6, seam: 2, river: 2 }
    },
    {
      id: "california",
      name: "California",
      state: "CA",
      stateName: "California",
      utility: "PG&E",
      iso: "CAISO",
      isoZone: "TH_NP15_GEN-APND",
      hubLabel: "CAISO NP15 hub",
      balancingAuthority: "CISO",
      lat: 37.4,
      lon: -121.9,
      town: "Mesa Alta",
      tagline: "Solar at noon, scarcity at sunset, the highest rates on the map.",
      whyPrice: [
        "So much solar runs at midday that wholesale prices often fall very low at noon, then climb steeply in the evening when the sun sets and demand is still high (the duck curve).",
        "Retail rates are among the highest in the country because bills also pay for wildfire mitigation, grid upgrades and public programs, not just energy.",
        "State law restricts new nuclear plants, while geothermal and hydro add steady clean supply."
      ],
      market: { retailIndustrialCents: 20.5, retailCommercialCents: 24.5, wholesaleUsdMWh: 52, demandChargeUsdKwMonth: 18, capacityMarket: false },
      gridMix: { gas: 0.39, nuclear: 0.08, coal: 0, solar: 0.22, wind: 0.07, hydro: 0.14, geothermal: 0.05, other: 0.05 },
      climate: { meanC: 16, seasonalAmpC: 7, diurnalAmpC: 7, biome: "desert" },
      resource: { solar: 0.88, wind: 0.5, geothermal: 0.8, hydro: 0.45 },
      water: { stress: 0.8, rivers: 1 },
      landPricePerTile: 52e4,
      nuclearClimate: 0.2,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.04, propertyTaxRate: 0.012 },
      risk: { heatWave: 0.6, drought: 0.7, hurricane: 0, wildfire: 0.8, winterStorm: 0.02, earthquake: 0.5 },
      permitDays: 260,
      queueMonths: 48,
      townPeakMW: 720,
      computeDemand: 1.4,
      parcelTypes: { flats: 3, hotspring: 2, mesa: 2, plains: 2, river: 1 },
      yieldOverrides: { mesa: "rareEarths" }
    },
    {
      id: "oregon",
      name: "Oregon",
      state: "OR",
      stateName: "Oregon",
      utility: "Portland General Electric",
      iso: "NONE",
      isoZone: "MIDC",
      hubLabel: "Mid-Columbia hub (proxy, simulated)",
      balancingAuthority: "PGE",
      lat: 45.5,
      lon: -122.9,
      town: "Cedar Landing",
      tagline: "Hydro country with geothermal potential and cautious permitting.",
      whyPrice: [
        "Hydropower from the Columbia River system supplies much of the Northwest, so power is relatively cheap in wet years and tighter in dry ones.",
        "There is no ISO: utilities trade with each other at the Mid-Columbia hub and through a western real-time imbalance market.",
        "Oregon law makes new nuclear plants very difficult, so growth leans on wind, solar, hydro and gas."
      ],
      market: { retailIndustrialCents: 7.9, retailCommercialCents: 10.2, wholesaleUsdMWh: 48, demandChargeUsdKwMonth: 8, capacityMarket: false },
      gridMix: { gas: 0.3, nuclear: 0, coal: 0, solar: 0.04, wind: 0.14, hydro: 0.47, geothermal: 0.01, other: 0.04 },
      climate: { meanC: 11, seasonalAmpC: 8, diurnalAmpC: 6, biome: "forest" },
      resource: { solar: 0.5, wind: 0.6, geothermal: 0.6, hydro: 0.85 },
      water: { stress: 0.3, rivers: 2 },
      landPricePerTile: 15e4,
      nuclearClimate: 0.25,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.07, propertyTaxRate: 0.011 },
      risk: { heatWave: 0.35, drought: 0.4, hurricane: 0, wildfire: 0.6, winterStorm: 0.3, earthquake: 0.3 },
      permitDays: 200,
      queueMonths: 42,
      townPeakMW: 600,
      computeDemand: 1.2,
      parcelTypes: { forest: 4, river: 3, hotspring: 2, plains: 2 }
    },
    {
      id: "ohio",
      name: "Ohio",
      state: "OH",
      stateName: "Ohio",
      utility: "AEP Ohio",
      iso: "PJM",
      isoZone: "AEP",
      hubLabel: "PJM AEP zone",
      balancingAuthority: "PJM",
      lat: 40.1,
      lon: -82.8,
      town: "New Harmon",
      tagline: "Shale gas, chip fabs and a crowded interconnection queue.",
      whyPrice: [
        "Ohio is in PJM and gets most of its power from natural gas drawn from the nearby Utica and Marcellus shale, with coal and nuclear behind it.",
        "Retail customers can choose their energy supplier, and pay the utility separately for delivery.",
        "Data-center and chip-fab growth around Columbus is using up spare grid capacity, so new large loads wait in line for upgrades."
      ],
      market: { retailIndustrialCents: 7.7, retailCommercialCents: 10.9, wholesaleUsdMWh: 38, demandChargeUsdKwMonth: 8, capacityMarket: true },
      gridMix: { gas: 0.55, nuclear: 0.14, coal: 0.25, solar: 0.02, wind: 0.03, hydro: 0, geothermal: 0, other: 0.01 },
      climate: { meanC: 11, seasonalAmpC: 13, diurnalAmpC: 5, biome: "temperate" },
      resource: { solar: 0.45, wind: 0.45, geothermal: 0.03, hydro: 0.1 },
      water: { stress: 0.2, rivers: 1 },
      landPricePerTile: 9e4,
      nuclearClimate: 0.6,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.07, propertyTaxRate: 0.015 },
      risk: { heatWave: 0.3, drought: 0.15, hurricane: 0, wildfire: 0.02, winterStorm: 0.55, earthquake: 0.03 },
      permitDays: 120,
      queueMonths: 44,
      townPeakMW: 640,
      computeDemand: 1.2,
      parcelTypes: { plains: 5, seam: 2, basin: 2, river: 1 }
    },
    {
      id: "nevada",
      name: "Nevada",
      state: "NV",
      stateName: "Nevada",
      utility: "NV Energy",
      iso: "NONE",
      isoZone: "NEVP",
      hubLabel: "NV Energy area (proxy, simulated)",
      balancingAuthority: "NEVP",
      lat: 39.5,
      lon: -119.4,
      town: "Silverline",
      tagline: "Hot rock, lithium playas and long desert horizons.",
      whyPrice: [
        "NV Energy is a regulated utility that relies mostly on natural gas, with growing solar and some of the best geothermal resources in the country.",
        "The desert climate means big summer peaks and little water to spare.",
        "There is no hourly ISO market, so the game shows a simulated proxy price for this region."
      ],
      market: { retailIndustrialCents: 8.9, retailCommercialCents: 10.6, wholesaleUsdMWh: 47, demandChargeUsdKwMonth: 9, capacityMarket: false },
      gridMix: { gas: 0.58, nuclear: 0, coal: 0.04, solar: 0.23, wind: 0.01, hydro: 0.04, geothermal: 0.09, other: 0.01 },
      climate: { meanC: 13, seasonalAmpC: 12, diurnalAmpC: 10, biome: "desert" },
      resource: { solar: 0.92, wind: 0.35, geothermal: 0.9, hydro: 0.15 },
      water: { stress: 0.85, rivers: 0 },
      landPricePerTile: 7e4,
      nuclearClimate: 0.3,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.09, propertyTaxRate: 8e-3 },
      risk: { heatWave: 0.7, drought: 0.75, hurricane: 0, wildfire: 0.5, winterStorm: 0.1, earthquake: 0.3 },
      permitDays: 100,
      queueMonths: 32,
      townPeakMW: 560,
      computeDemand: 1,
      parcelTypes: { playa: 3, ridge: 3, hotspring: 3, flats: 3 }
    },
    {
      id: "washington",
      name: "Washington",
      state: "WA",
      stateName: "Washington",
      utility: "Grant County PUD / BPA",
      iso: "NONE",
      isoZone: "MIDC",
      hubLabel: "Mid-Columbia hub (proxy, simulated)",
      balancingAuthority: "BPAT",
      lat: 47.2,
      lon: -119.9,
      town: "Columbia Bend",
      tagline: "The cheapest power in the country, as long as the snow falls.",
      whyPrice: [
        "Large federal and public dams on the Columbia River produce most of the state's electricity at low cost.",
        "Public utility districts sell at cost rather than for profit, which keeps retail rates among the lowest in the US.",
        "Supply depends on snowpack and river flow, so dry years tighten the market."
      ],
      market: { retailIndustrialCents: 6.2, retailCommercialCents: 10.4, wholesaleUsdMWh: 45, demandChargeUsdKwMonth: 6, capacityMarket: false },
      gridMix: { gas: 0.15, nuclear: 0.08, coal: 0.03, solar: 0.01, wind: 0.08, hydro: 0.62, geothermal: 0, other: 0.03 },
      climate: { meanC: 10, seasonalAmpC: 12, diurnalAmpC: 8, biome: "plains" },
      resource: { solar: 0.5, wind: 0.6, geothermal: 0.3, hydro: 0.95 },
      water: { stress: 0.25, rivers: 2 },
      landPricePerTile: 6e4,
      nuclearClimate: 0.5,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.08, propertyTaxRate: 0.01 },
      risk: { heatWave: 0.3, drought: 0.45, hurricane: 0, wildfire: 0.5, winterStorm: 0.35, earthquake: 0.25 },
      permitDays: 130,
      queueMonths: 36,
      townPeakMW: 540,
      computeDemand: 1.1,
      parcelTypes: { river: 4, plains: 3, forest: 3, ridge: 1 }
    },
    {
      id: "pennsylvania",
      name: "Pennsylvania",
      state: "PA",
      stateName: "Pennsylvania",
      utility: "PPL Electric",
      iso: "PJM",
      isoZone: "PPL",
      hubLabel: "PJM PPL zone",
      balancingAuthority: "PJM",
      lat: 40.6,
      lon: -76.9,
      town: "Anthracite Run",
      tagline: "Coal country turned gas giant, with a deep nuclear bench.",
      whyPrice: [
        "Pennsylvania produces more electricity than it uses, mostly from Marcellus shale gas and a large nuclear fleet, and exports the rest across PJM.",
        "Because gas plants usually set the hourly price, wholesale power here tracks the gas market closely.",
        "Customers shop for energy supply and pay the local utility for delivery."
      ],
      market: { retailIndustrialCents: 8.2, retailCommercialCents: 11.4, wholesaleUsdMWh: 40, demandChargeUsdKwMonth: 8, capacityMarket: true },
      gridMix: { gas: 0.59, nuclear: 0.32, coal: 0.05, solar: 0.01, wind: 0.02, hydro: 0.01, geothermal: 0, other: 0 },
      climate: { meanC: 10, seasonalAmpC: 13, diurnalAmpC: 5, biome: "forest" },
      resource: { solar: 0.45, wind: 0.4, geothermal: 0.04, hydro: 0.3 },
      water: { stress: 0.2, rivers: 1 },
      landPricePerTile: 85e3,
      nuclearClimate: 0.65,
      incentives: { cleanCapexCredit: 0.3, equipmentTaxBreak: 0.06, propertyTaxRate: 0.014 },
      risk: { heatWave: 0.3, drought: 0.15, hurricane: 0.15, wildfire: 0.03, winterStorm: 0.55, earthquake: 0.02 },
      permitDays: 140,
      queueMonths: 40,
      townPeakMW: 620,
      computeDemand: 1,
      parcelTypes: { basin: 4, seam: 3, forest: 3, river: 2 }
    }
  ]
};

// data/commodities.json
var commodities_default = {
  _meta: {
    status: "ILLUSTRATIVE",
    note: "basePrice values are rounded seed prices used when no live or cached market data is available (badge: OFFLINE (simulated)). They are NOT quotes. `live` describes where a real series can be fetched by the /api/market backend when a key is configured; series ids must be re-verified against the provider before relying on them. Series marked proxy track a related benchmark, not the exact commodity.",
    todo: "Verify every live series id against EIA API v2 and FRED, and add licensed sources for lithium, cobalt, steel, polysilicon, rare earths, helium, water and carbon.",
    seedDate: "2026-12-15",
    volatility: "approximate daily log-return standard deviation used by the seeded simulator",
    disclaimer: "Educational simulation. Not financial advice."
  },
  commodities: [
    {
      symbol: "gas",
      name: "Natural gas (Henry Hub)",
      unit: "$/MMBtu",
      tradeUnit: "MMBtu",
      lot: 1e4,
      basePrice: 3.2,
      volatility: 0.035,
      reversion: 0.012,
      live: {
        provider: "eia",
        route: "natural-gas/pri/fut",
        series: "RNGWHHD",
        frequency: "daily"
      },
      feeds: "Gas plant fuel cost and, through the marginal plant, wholesale power prices."
    },
    {
      symbol: "oil",
      name: "Crude oil (WTI)",
      unit: "$/bbl",
      tradeUnit: "bbl",
      lot: 1e3,
      basePrice: 74,
      volatility: 0.022,
      reversion: 8e-3,
      live: {
        provider: "eia",
        route: "petroleum/pri/spt",
        series: "RWTC",
        frequency: "daily"
      },
      feeds: "Diesel for trucks and mining equipment, so it moves freight and mining costs."
    },
    {
      symbol: "coal",
      name: "Thermal coal",
      unit: "$/short ton",
      tradeUnit: "short ton",
      lot: 1e3,
      basePrice: 68,
      volatility: 0.015,
      reversion: 6e-3,
      live: {
        provider: "fred",
        series: "PCOALAUUSDM",
        frequency: "monthly",
        proxy: "Australian thermal coal, $/metric ton (global benchmark, not a US delivered price)"
      },
      feeds: "Coal plant fuel cost."
    },
    {
      symbol: "uranium",
      name: "Uranium (U3O8)",
      unit: "$/lb",
      tradeUnit: "lb",
      lot: 1e3,
      basePrice: 78,
      volatility: 0.014,
      reversion: 4e-3,
      live: {
        provider: "fred",
        series: "PURANUSDM",
        frequency: "monthly"
      },
      feeds: "Nuclear fuel cost. Enrichment and fabrication are folded into this one price (simplified)."
    },
    {
      symbol: "copper",
      name: "Copper",
      unit: "$/t",
      tradeUnit: "t",
      lot: 25,
      basePrice: 9400,
      volatility: 0.014,
      reversion: 6e-3,
      live: {
        provider: "fred",
        series: "PCOPPUSDM",
        frequency: "monthly"
      },
      feeds: "Wiring, transformers and windings: every plant, substation and data hall."
    },
    {
      symbol: "lithium",
      name: "Lithium carbonate",
      unit: "$/t",
      tradeUnit: "t",
      lot: 5,
      basePrice: 12500,
      volatility: 0.025,
      reversion: 5e-3,
      live: null,
      feeds: "Battery storage cost."
    },
    {
      symbol: "nickel",
      name: "Nickel",
      unit: "$/t",
      tradeUnit: "t",
      lot: 6,
      basePrice: 16500,
      volatility: 0.02,
      reversion: 6e-3,
      live: {
        provider: "fred",
        series: "PNICKUSDM",
        frequency: "monthly"
      },
      feeds: "Battery cathodes and stainless steel."
    },
    {
      symbol: "cobalt",
      name: "Cobalt",
      unit: "$/t",
      tradeUnit: "t",
      lot: 1,
      basePrice: 27e3,
      volatility: 0.022,
      reversion: 6e-3,
      live: null,
      feeds: "Battery cathodes."
    },
    {
      symbol: "aluminum",
      name: "Aluminum",
      unit: "$/t",
      tradeUnit: "t",
      lot: 25,
      basePrice: 2500,
      volatility: 0.013,
      reversion: 6e-3,
      live: {
        provider: "fred",
        series: "PALUMUSDM",
        frequency: "monthly"
      },
      feeds: "Solar frames, transmission conductors, racks."
    },
    {
      symbol: "steel",
      name: "Steel (hot-rolled coil)",
      unit: "$/short ton",
      tradeUnit: "short ton",
      lot: 100,
      basePrice: 780,
      volatility: 0.016,
      reversion: 7e-3,
      live: null,
      feeds: "Structures: turbines, towers, buildings, reactor vessels."
    },
    {
      symbol: "silicon",
      name: "Polysilicon",
      unit: "$/kg",
      tradeUnit: "kg",
      lot: 1e4,
      basePrice: 6.5,
      volatility: 0.02,
      reversion: 6e-3,
      live: null,
      feeds: "Solar panels and chips, so it moves solar and rack costs."
    },
    {
      symbol: "rareEarths",
      name: "Rare earths (NdPr oxide)",
      unit: "$/kg",
      tradeUnit: "kg",
      lot: 1e3,
      basePrice: 62,
      volatility: 0.02,
      reversion: 5e-3,
      live: null,
      feeds: "Permanent magnets in wind turbines and motors; chip supply chain."
    },
    {
      symbol: "helium",
      name: "Helium",
      unit: "$/Mcf",
      tradeUnit: "Mcf",
      lot: 100,
      basePrice: 420,
      volatility: 0.018,
      reversion: 4e-3,
      live: null,
      feeds: "Cryogenics for quantum labs."
    },
    {
      symbol: "water",
      name: "Water rights index",
      unit: "$/acre-ft",
      tradeUnit: "acre-ft",
      lot: 100,
      basePrice: 480,
      volatility: 0.02,
      reversion: 0.01,
      live: null,
      feeds: "Cost of water for cooling, hydro and industry; rises in drought."
    },
    {
      symbol: "carbon",
      name: "Carbon credits",
      unit: "$/tCO2",
      tradeUnit: "tCO2",
      lot: 1e3,
      basePrice: 28,
      volatility: 0.02,
      reversion: 8e-3,
      live: null,
      feeds: "Cost of emitting. In the game it also rises with the shared Global Footprint."
    },
    {
      symbol: "gpu",
      name: "GPU rental (H100)",
      unit: "$/GPU-hr",
      tradeUnit: "GPU-hr",
      lot: 1e4,
      basePrice: 2.2,
      volatility: 0.02,
      reversion: 0.01,
      live: {
        provider: "vast",
        series: "H100 SXM",
        frequency: "daily"
      },
      feeds: "What AI compute halls can charge: their lease rate follows the GPU rental price."
    }
  ],
  derived: [
    {
      symbol: "components",
      name: "Electronic components",
      unit: "$/pallet",
      tradeUnit: "pallet",
      basePrice: 42e3,
      inputs: {
        silicon: 0.4,
        rareEarths: 0.25,
        copper: 0.15
      },
      note: "Simulated in-game good. Price moves with its input commodities."
    },
    {
      symbol: "batteries",
      name: "Battery modules",
      unit: "$/MWh",
      tradeUnit: "MWh",
      basePrice: 15e4,
      inputs: {
        lithium: 0.35,
        nickel: 0.15,
        cobalt: 0.1,
        copper: 0.1
      },
      note: "Simulated in-game good."
    },
    {
      symbol: "racks",
      name: "Server racks",
      unit: "$/rack",
      tradeUnit: "rack",
      basePrice: 9e4,
      inputs: {
        silicon: 0.45,
        steel: 0.1,
        aluminum: 0.05,
        rareEarths: 0.1
      },
      note: "Simulated in-game good."
    },
    {
      symbol: "cryo",
      name: "Cryogenic units",
      unit: "$/unit",
      tradeUnit: "unit",
      basePrice: 18e5,
      inputs: {
        steel: 0.1,
        copper: 0.2,
        helium: 0.25
      },
      note: "Simulated in-game good."
    },
    {
      symbol: "compute",
      name: "Compute credits",
      unit: "$/MW-day",
      tradeUnit: "MW-day",
      basePrice: 1900,
      inputs: {},
      note: "Simulated in-game good: spare data-hall capacity sold by the day. Halls with no tenant produce these."
    }
  ]
};

// src/market/narrow.ts
function isRecord(x) {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function asNumber(x) {
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  if (typeof x !== "string") return null;
  const s = x.trim();
  if (s === "" || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function asString(x) {
  return typeof x === "string" && x.length > 0 ? x : null;
}

// src/market/seeded.ts
var GRID_MIX_KEYS = ["gas", "coal", "nuclear", "solar", "wind", "hydro", "geothermal", "other"];
var HISTORY_MAX_DAYS = 365;
var SEED_SOURCE_REGIONS = "Seeded baseline (data/regions.json, ILLUSTRATIVE)";
var SEED_SOURCE_COMMODITIES = "Seeded baseline (data/commodities.json, ILLUSTRATIVE)";
var NOTE_SIMULATED = "simulated: seeded baseline value, not a live quote";
var NOTE_NO_ISO = "no ISO in this region: simulated hub proxy";
var NOTE_SIMULATED_HISTORY = "simulated history: deterministic seeded random walk anchored to the seeded baseline, not real market data";
function fail(file, what) {
  throw new Error(`Malformed data/${file}: ${what}`);
}
function seedDateOf(json2, file) {
  const meta = json2["_meta"];
  const date = isRecord(meta) ? asString(meta["seedDate"]) : null;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) fail(file, "_meta.seedDate must be YYYY-MM-DD");
  return date;
}
function parseIso(x) {
  return x === "PJM" || x === "ERCOT" || x === "CAISO" ? x : "NONE";
}
function parseRegion(x, index) {
  const file = "regions.json";
  if (!isRecord(x)) fail(file, `regions[${index}] is not an object`);
  const id = asString(x["id"]);
  const state = asString(x["state"]);
  const market = x["market"];
  const mix = x["gridMix"];
  if (!id || !state || !isRecord(market) || !isRecord(mix)) fail(file, `regions[${index}] needs id, state, market and gridMix`);
  const num = (key) => {
    const n = asNumber(market[key]);
    if (n === null || n < 0) fail(file, `region ${id}: market.${key} must be a non-negative number`);
    return n;
  };
  const gridMix = {};
  for (const key of GRID_MIX_KEYS) gridMix[key] = Math.max(0, asNumber(mix[key]) ?? 0);
  return {
    id,
    state,
    iso: parseIso(x["iso"]),
    isoZone: asString(x["isoZone"]) ?? "",
    balancingAuthority: asString(x["balancingAuthority"]) ?? "",
    name: asString(x["name"]) ?? id,
    utility: asString(x["utility"]) ?? "",
    hubLabel: asString(x["hubLabel"]) ?? "",
    retailIndustrialCents: num("retailIndustrialCents"),
    retailCommercialCents: num("retailCommercialCents"),
    wholesaleUsdMWh: num("wholesaleUsdMWh"),
    demandChargeUsdKwMonth: num("demandChargeUsdKwMonth"),
    capacityMarket: market["capacityMarket"] === true,
    gridMix
  };
}
function parseLive(x) {
  if (!isRecord(x)) return null;
  const provider = asString(x["provider"]);
  const series = asString(x["series"]);
  if (!provider || !series) return null;
  const live = { provider, series, frequency: x["frequency"] === "monthly" ? "monthly" : "daily" };
  const route2 = asString(x["route"]);
  if (route2) live.route = route2;
  const proxy = asString(x["proxy"]);
  if (proxy) live.proxy = proxy;
  const scale = asNumber(x["scale"]);
  if (scale !== null && scale > 0) live.scale = scale;
  return live;
}
function parseCommodity(x, index) {
  const file = "commodities.json";
  if (!isRecord(x)) fail(file, `commodities[${index}] is not an object`);
  const symbol = asString(x["symbol"]);
  const unit = asString(x["unit"]);
  const basePrice = asNumber(x["basePrice"]);
  if (!symbol || !unit || basePrice === null || basePrice <= 0) fail(file, `commodities[${index}] needs symbol, unit and a positive basePrice`);
  return {
    symbol,
    name: asString(x["name"]) ?? symbol,
    unit,
    basePrice,
    volatility: Math.min(0.5, Math.max(0, asNumber(x["volatility"]) ?? 0.02)),
    reversion: Math.min(1, Math.max(0, asNumber(x["reversion"]) ?? 6e-3)),
    live: parseLive(x["live"])
  };
}
function parseSeedData(regionsJson, commoditiesJson) {
  if (!isRecord(regionsJson) || !Array.isArray(regionsJson["regions"])) fail("regions.json", "missing `regions` array");
  if (!isRecord(commoditiesJson) || !Array.isArray(commoditiesJson["commodities"])) fail("commodities.json", "missing `commodities` array");
  return {
    regionsSeedDate: seedDateOf(regionsJson, "regions.json"),
    commoditiesSeedDate: seedDateOf(commoditiesJson, "commodities.json"),
    regions: regionsJson["regions"].map(parseRegion),
    commodities: commoditiesJson["commodities"].map(parseCommodity)
  };
}
function findRegion(seed, id) {
  return seed.regions.find((r) => r.id === id);
}
function findCommodity(seed, symbol) {
  return seed.commodities.find((c) => c.symbol === symbol);
}
function seeded(value, unit, asOf, source, note) {
  return { value, unit, asOf, source, isLive: false, isStale: false, note };
}
function seededRetail(seed, region, sector) {
  const cents = sector === "industrial" ? region.retailIndustrialCents : region.retailCommercialCents;
  return seeded(cents, "cents/kWh", seed.regionsSeedDate, SEED_SOURCE_REGIONS, NOTE_SIMULATED);
}
function seededWholesale(seed, region) {
  const note = region.iso === "NONE" ? NOTE_NO_ISO : NOTE_SIMULATED;
  return seeded(region.wholesaleUsdMWh, "$/MWh", seed.regionsSeedDate, SEED_SOURCE_REGIONS, note);
}
function seededGridMix(seed, region) {
  return seeded(
    { ...region.gridMix },
    "share of generation",
    seed.regionsSeedDate,
    SEED_SOURCE_REGIONS,
    "simulated: seeded approximate annual generation shares, not a live reading"
  );
}
function seededDemandCharge(seed, region) {
  return seeded(
    region.demandChargeUsdKwMonth,
    "$/kW-month",
    seed.regionsSeedDate,
    SEED_SOURCE_REGIONS,
    "simulated: illustrative demand charge; real tariffs vary by utility and rate schedule"
  );
}
function seededCommodity(seed, commodity) {
  return seeded(commodity.basePrice, commodity.unit, seed.commoditiesSeedDate, SEED_SOURCE_COMMODITIES, NOTE_SIMULATED);
}
var DAY_MS = 864e5;
var WHOLESALE_WALK = { volatility: 0.08, reversion: 0.25 };
var RETAIL_WALK = { volatility: 0.012, reversion: 0.15 };
var RETAIL_MAX_MONTHS = 13;
var MAX_LOG_DEVIATION = 1.5;
function hashKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function gauss(rand) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += rand();
  return s - 6;
}
function exactExp(x) {
  const y = x / 1024;
  let term = 1;
  let sum = 1;
  for (let i = 1; i <= 8; i++) {
    term *= y / i;
    sum += term;
  }
  for (let i = 0; i < 10; i++) sum *= sum;
  return sum;
}
function bump(distanceDays, widthDays) {
  const q = distanceDays / widthDays;
  const d = 1 + q * q;
  return 1 / (d * d);
}
function wholesaleSeasonalFactor(ms) {
  const date = new Date(ms);
  const dayOfYear = (ms - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY_MS;
  const circular = (center) => {
    const d = Math.abs(dayOfYear - center);
    return Math.min(d, 365 - d);
  };
  return 1 + 0.22 * bump(circular(205), 32) + 0.12 * bump(circular(20), 24);
}
function simulate(spec) {
  const n = spec.times.length;
  const out = new Array(n);
  if (n === 0) return out;
  const rand = mulberry32(hashKey(spec.key));
  const endMs = spec.times[n - 1];
  const endSeason = spec.seasonal ? spec.seasonal(endMs) : 1;
  let x = 0;
  out[n - 1] = spec.base;
  for (let i = n - 2; i >= 0; i--) {
    x = x * (1 - spec.reversion) + spec.volatility * gauss(rand);
    x = Math.min(MAX_LOG_DEVIATION, Math.max(-MAX_LOG_DEVIATION, x));
    const season = spec.seasonal ? spec.seasonal(spec.times[i]) / endSeason : 1;
    out[i] = Number((spec.base * exactExp(x) * season).toPrecision(5));
  }
  return out;
}
function clampDays(days) {
  if (!Number.isFinite(days)) return HISTORY_MAX_DAYS;
  return Math.min(HISTORY_MAX_DAYS, Math.max(1, Math.floor(days)));
}
function dailySeries(spec, endDate, days) {
  const endMs = Date.parse(endDate);
  const n = clampDays(days);
  const times = Array.from({ length: n }, (_, i) => endMs - (n - 1 - i) * DAY_MS);
  const values = simulate({ ...spec, times });
  return times.map((ms, i) => ({ t: new Date(ms).toISOString().slice(0, 10), value: values[i] }));
}
function monthlySeries(spec, endDate, days) {
  const end = new Date(Date.parse(endDate));
  const n = Math.min(RETAIL_MAX_MONTHS, Math.max(2, Math.floor(clampDays(days) / 30) + 1));
  const times = Array.from({ length: n }, (_, i) => Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - (n - 1 - i), 1));
  const values = simulate({ ...spec, times });
  return times.map((ms, i) => ({ t: new Date(ms).toISOString().slice(0, 7), value: values[i] }));
}
function seededHistory(seed, req) {
  if (req.kind === "commodity") {
    const c = findCommodity(seed, req.id);
    if (!c) throw new RangeError(`Unknown commodity symbol: ${req.id}`);
    const points2 = dailySeries(
      { key: `commodity:${c.symbol}`, base: c.basePrice, volatility: c.volatility, reversion: c.reversion },
      seed.commoditiesSeedDate,
      req.days
    );
    return seeded(points2, c.unit, seed.commoditiesSeedDate, SEED_SOURCE_COMMODITIES, NOTE_SIMULATED_HISTORY);
  }
  const region = findRegion(seed, req.id);
  if (!region) throw new RangeError(`Unknown region: ${req.id}`);
  if (req.kind === "wholesale") {
    const points2 = dailySeries(
      { key: `wholesale:${region.id}`, base: region.wholesaleUsdMWh, ...WHOLESALE_WALK, seasonal: wholesaleSeasonalFactor },
      seed.regionsSeedDate,
      req.days
    );
    const note = region.iso === "NONE" ? `${NOTE_SIMULATED_HISTORY} (${NOTE_NO_ISO})` : NOTE_SIMULATED_HISTORY;
    return seeded(points2, "$/MWh", seed.regionsSeedDate, SEED_SOURCE_REGIONS, note);
  }
  const sector = req.sector ?? "industrial";
  const base = sector === "industrial" ? region.retailIndustrialCents : region.retailCommercialCents;
  const points = monthlySeries({ key: `retail:${region.id}:${sector}`, base, ...RETAIL_WALK }, seed.regionsSeedDate, req.days);
  return seeded(points, "cents/kWh", seed.regionsSeedDate, SEED_SOURCE_REGIONS, NOTE_SIMULATED_HISTORY);
}

// server/market/hazards.ts
var HAZARD_SOURCES = {
  nws: "https://api.weather.gov/alerts/active",
  usgs: "https://earthquake.usgs.gov/fdsnws/event/1/query",
  userAgent: "PoweredLandTycoon/0.1 (educational game; https://poweredlandtycoon.com)",
  quakeMinMagnitude: 5,
  quakeRadiusKm: 300,
  ttlMs: 15 * 60 * 1e3
};
var NWS_TO_EVENT = [
  [/^(excessive|extreme) heat|^heat advisory/i, "heat-wave"],
  [/^(winter storm|blizzard|ice storm|extreme cold)/i, "winter-storm"],
  [/^(hurricane|tropical storm)/i, "hurricane"],
  [/^(red flag|fire weather|fire warning)/i, "wildfire"],
  [/^(flash flood|flood) warning/i, "flood"]
];
var cache = /* @__PURE__ */ new Map();
function str(v) {
  return typeof v === "string" && v.length > 0 ? v : null;
}
async function getHazards(lat, lon, fetchFn, now) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && now() - hit.at < HAZARD_SOURCES.ttlMs) return hit.report;
  const signals = [];
  const failures = [];
  const headers = { "user-agent": HAZARD_SOURCES.userAgent, accept: "application/geo+json" };
  await Promise.all([
    (async () => {
      try {
        const res = await fetchFn(`${HAZARD_SOURCES.nws}?point=${lat.toFixed(4)},${lon.toFixed(4)}`, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        for (const f of body.features ?? []) {
          const label = str(f.properties?.["event"]);
          if (!label) continue;
          const match = NWS_TO_EVENT.find(([re]) => re.test(label));
          if (match && !signals.some((s) => s.event === match[1])) signals.push({ event: match[1], label, source: "NWS", until: str(f.properties?.["ends"]) ?? str(f.properties?.["expires"]) });
        }
      } catch (err) {
        failures.push(`NWS: ${err instanceof Error ? err.message : "failed"}`);
      }
    })(),
    (async () => {
      try {
        const start = new Date(now() - 7 * 864e5).toISOString().slice(0, 10);
        const q = `format=geojson&starttime=${start}&minmagnitude=${HAZARD_SOURCES.quakeMinMagnitude}&latitude=${lat}&longitude=${lon}&maxradiuskm=${HAZARD_SOURCES.quakeRadiusKm}`;
        const res = await fetchFn(`${HAZARD_SOURCES.usgs}?${q}`, { headers: { "user-agent": HAZARD_SOURCES.userAgent } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        const quake = (body.features ?? [])[0]?.properties;
        if (quake) signals.push({ event: "earthquake", label: `M${String(quake["mag"])} earthquake, ${String(quake["place"] ?? "nearby")}`, source: "USGS", until: null });
      } catch (err) {
        failures.push(`USGS: ${err instanceof Error ? err.message : "failed"}`);
      }
    })()
  ]);
  const report = {
    signals,
    asOf: new Date(now()).toISOString(),
    sources: ["National Weather Service active alerts", "USGS earthquakes (M5+, 300 km, 7 days)"],
    isLive: failures.length < 2
  };
  if (failures.length) report.note = failures.join("; ");
  if (report.isLive) cache.set(key, { at: now(), report });
  return report;
}

// server/market/conditions.ts
var CONDITION_SOURCES = {
  nwsPoints: "https://api.weather.gov/points/",
  eiaOutages: "https://api.eia.gov/v2/nuclear-outages/us-nuclear-outages/data/",
  userAgent: "PoweredLandTycoon/0.1 (educational game; https://poweredlandtycoon.com)",
  ttlMs: 30 * 60 * 1e3
};
var cache2 = /* @__PURE__ */ new Map();
async function getJson(fetchFn, url, headers) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12e3);
  try {
    const res = await fetchFn(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
var rec = (v) => typeof v === "object" && v !== null ? v : {};
async function getConditions(lat, lon, eiaKey, fetchFn, now) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache2.get(key);
  if (hit && now() - hit.at < CONDITION_SOURCES.ttlMs) return hit.value;
  const out = { asOf: new Date(now()).toISOString(), sources: [], isLive: false };
  const problems = [];
  await Promise.all([
    (async () => {
      try {
        const headers = { "user-agent": CONDITION_SOURCES.userAgent, accept: "application/geo+json" };
        const point = rec(rec(await getJson(fetchFn, `${CONDITION_SOURCES.nwsPoints}${lat.toFixed(4)},${lon.toFixed(4)}`, headers))["properties"]);
        const hourly = typeof point["forecastHourly"] === "string" ? point["forecastHourly"] : null;
        if (!hourly || !hourly.startsWith("https://api.weather.gov/")) throw new Error("no hourly forecast");
        const periods = rec(rec(await getJson(fetchFn, hourly, headers))["properties"])["periods"];
        const first = Array.isArray(periods) ? rec(periods[0]) : {};
        const t = Number(first["temperature"]);
        if (!Number.isFinite(t)) throw new Error("no temperature");
        out.tempC = Math.round((first["temperatureUnit"] === "F" ? (t - 32) * 5 / 9 : t) * 10) / 10;
        out.tempLabel = typeof first["shortForecast"] === "string" ? first["shortForecast"] : "";
        out.sources.push("National Weather Service hourly forecast");
      } catch (err) {
        problems.push(`NWS: ${err instanceof Error ? err.message : "failed"}`);
      }
    })(),
    (async () => {
      if (!eiaKey) {
        problems.push("EIA: missing EIA_API_KEY");
        return;
      }
      try {
        const u = new URL(CONDITION_SOURCES.eiaOutages);
        u.searchParams.set("api_key", eiaKey);
        u.searchParams.set("frequency", "daily");
        u.searchParams.append("data[]", "capacity");
        u.searchParams.append("data[]", "outage");
        u.searchParams.append("data[]", "percentOutage");
        u.searchParams.set("sort[0][column]", "period");
        u.searchParams.set("sort[0][direction]", "desc");
        u.searchParams.set("length", "1");
        const rows = rec(rec(await getJson(fetchFn, u.toString(), { accept: "application/json" }))["response"])["data"];
        const row = Array.isArray(rows) ? rec(rows[0]) : {};
        let pct = Number(row["percentOutage"]);
        if (!Number.isFinite(pct)) pct = Number(row["outage"]) / Number(row["capacity"]) * 100;
        if (!Number.isFinite(pct)) throw new Error("no outage figure");
        out.nuclearOutagePct = Math.round(pct * 10) / 10;
        out.nuclearOutageAsOf = typeof row["period"] === "string" ? row["period"] : void 0;
        out.sources.push("EIA US nuclear outages (daily)");
      } catch (err) {
        problems.push(`EIA nuclear outages: ${err instanceof Error && !err.message.includes("api_key") ? err.message : "failed"}`);
      }
    })()
  ]);
  out.isLive = out.sources.length > 0;
  if (problems.length) out.note = problems.join("; ");
  if (out.isLive) cache2.set(key, { at: now(), value: out });
  return out;
}

// server/market/errors.ts
var ProviderUnavailable = class extends Error {
  providerId;
  reason;
  /**
   * `detail` ends up in DataPoint notes sent to browsers: it must never contain a key, a token,
   * a request URL (EIA and FRED carry the key in the query string) or an upstream response body.
   */
  constructor(providerId, reason, detail) {
    super(`${providerId}: ${detail}`);
    this.name = "ProviderUnavailable";
    this.providerId = providerId;
    this.reason = reason;
  }
  /** True for failures worth retrying soon (as opposed to "not configured" / "not applicable"). */
  get transient() {
    return this.reason !== "missing-key" && this.reason !== "unsupported";
  }
};

// server/market/http.ts
var DEFAULT_TIMEOUT_MS = 15e3;
function describeFailure(err) {
  const cause = err instanceof Error ? err.cause : void 0;
  const code = typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string" ? cause.code : "";
  return /^[A-Z0-9_]{2,40}$/.test(code) ? `network error (${code})` : "network error";
}
async function request(providerId, deps, url, init, read2) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderUnavailable(providerId, "timeout", `timed out after ${deps.timeoutMs} ms`));
    }, deps.timeoutMs);
  });
  const attempt = (async () => {
    let res;
    try {
      res = await deps.fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      throw new ProviderUnavailable(providerId, "network", describeFailure(err));
    }
    if (!res.ok) {
      void res.body?.cancel().catch(() => void 0);
      throw new ProviderUnavailable(providerId, "http", `HTTP ${res.status}`);
    }
    return read2(res);
  })();
  attempt.catch(() => void 0);
  try {
    return await Promise.race([attempt, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
function requestJson(providerId, deps, url, init) {
  return request(providerId, deps, url, init, async (res) => {
    try {
      return await res.json();
    } catch {
      throw new ProviderUnavailable(providerId, "malformed", "response was not valid JSON");
    }
  });
}
function requestBytes(providerId, deps, url, init) {
  return request(providerId, deps, url, init, async (res) => {
    try {
      return new Uint8Array(await res.arrayBuffer());
    } catch {
      throw new ProviderUnavailable(providerId, "network", "response body could not be read");
    }
  });
}

// server/market/memo.ts
var ShortMemo = class {
  slots = /* @__PURE__ */ new Map();
  now;
  ttlMs;
  constructor(now, ttlMs = 6e4) {
    this.now = now;
    this.ttlMs = ttlMs;
  }
  /** Runs `load` unless the same key was loaded (or is still loading) within the TTL. Failures are not kept. */
  get(key, load) {
    const t = this.now();
    for (const [k, slot2] of this.slots) if (t - slot2.at >= this.ttlMs) this.slots.delete(k);
    const hit = this.slots.get(key);
    if (hit) return hit.promise;
    const promise = load();
    const slot = { at: t, promise };
    this.slots.set(key, slot);
    promise.catch(() => {
      if (this.slots.get(key) === slot) this.slots.delete(key);
    });
    return promise;
  }
};

// server/market/providers/base.ts
var BaseProvider = class {
  deps;
  memo;
  constructor(deps) {
    this.deps = deps;
    this.memo = new ShortMemo(deps.now);
  }
  get http() {
    return { fetch: this.deps.fetch, timeoutMs: this.deps.timeoutMs };
  }
  unavailable(reason, detail) {
    return new ProviderUnavailable(this.id, reason, detail);
  }
  /** The key, or a 'missing-key' failure naming the env var (the name is not a secret). */
  requireKey(value, envName) {
    if (!value) throw this.unavailable("missing-key", `missing ${envName}`);
    return value;
  }
  async getRetailRate(_region, _sector) {
    throw this.unavailable("unsupported", "does not serve retail rates");
  }
  async getWholesalePrice(_region) {
    throw this.unavailable("unsupported", "does not serve wholesale prices");
  }
  async getCommodity(_symbol) {
    throw this.unavailable("unsupported", "does not serve commodity prices");
  }
  async getHistory(_req) {
    throw this.unavailable("unsupported", "does not serve this history");
  }
};
function cleanText(x, maxLength = 60) {
  if (typeof x !== "string") return "";
  return x.replace(/[^\x20-\x7e]/g, "").slice(0, maxLength).trim();
}

// server/market/providers/vast.ts
var VAST_API = {
  endpoint: "https://console.vast.ai/api/v0/bundles/",
  pageUrl: "https://cloud.vast.ai/create/",
  /** At least this many offers before the median is trusted. */
  minOffers: 3,
  limit: 64
};
var VastProvider = class extends BaseProvider {
  id = "vast";
  async getCommodity(symbol) {
    const commodity = findCommodity(this.deps.seed(), symbol);
    const live = commodity?.live;
    if (!commodity || !live || live.provider !== "vast") throw this.unavailable("unsupported", "no Vast.ai series for this commodity");
    const { median, count } = await this.memo.get(`gpu:${live.series}`, () => this.fetchMedian(live.series));
    return {
      value: Math.round(median * 1e3) / 1e3,
      unit: commodity.unit,
      asOf: new Date(this.deps.now()).toISOString(),
      source: `Vast.ai marketplace, ${live.series} on-demand (median of ${count} offers)`,
      sourceUrl: VAST_API.pageUrl,
      isLive: true,
      isStale: false,
      note: "marketplace snapshot: median asking price per GPU-hour, not a contract or index price"
    };
  }
  async getHistory(req) {
    throw this.unavailable("unsupported", `Vast.ai provides no price history (${req.id})`);
  }
  async fetchMedian(gpuName) {
    const q = { gpu_name: { eq: gpuName }, rentable: { eq: true }, type: "on-demand", limit: VAST_API.limit };
    const url = `${VAST_API.endpoint}?q=${encodeURIComponent(JSON.stringify(q))}`;
    const payload = await requestJson(this.id, this.http, url, { headers: { accept: "application/json" } });
    const offers = isRecord(payload) ? payload["offers"] : void 0;
    if (!Array.isArray(offers)) throw this.unavailable("malformed", "offers array is missing");
    const perGpu = [];
    for (const o of offers) {
      if (!isRecord(o)) continue;
      const total = asNumber(o["dph_total"]);
      const gpus = asNumber(o["num_gpus"]);
      if (total === null || gpus === null || gpus <= 0 || total <= 0) continue;
      perGpu.push(total / gpus);
    }
    if (perGpu.length < VAST_API.minOffers) throw this.unavailable("malformed", `only ${perGpu.length} usable offers`);
    perGpu.sort((a, b) => a - b);
    const mid = Math.floor(perGpu.length / 2);
    const median = perGpu.length % 2 ? perGpu[mid] : (perGpu[mid - 1] + perGpu[mid]) / 2;
    return { median, count: perGpu.length };
  }
};

// server/market/gpuBoard.ts
var GPU_MODELS = [
  { id: "B200", label: "NVIDIA B200", tier: "frontier" },
  { id: "H200", label: "NVIDIA H200", tier: "frontier" },
  { id: "H100 SXM", label: "NVIDIA H100 SXM", tier: "frontier" },
  { id: "A100 SXM4", label: "NVIDIA A100 SXM4", tier: "datacenter" },
  { id: "L40S", label: "NVIDIA L40S", tier: "datacenter" },
  { id: "RTX 5090", label: "GeForce RTX 5090", tier: "consumer" },
  { id: "RTX 4090", label: "GeForce RTX 4090", tier: "consumer" },
  { id: "RTX 3090", label: "GeForce RTX 3090", tier: "consumer" }
];
var TTL_MS = 20 * 60 * 1e3;
var cached = null;
var quantile = (sorted, q) => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};
var r3 = (v) => Math.round(v * 1e3) / 1e3;
async function quote(fetchFn, m) {
  const q = { gpu_name: { eq: m.id }, rentable: { eq: true }, type: "on-demand", limit: VAST_API.limit };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12e3);
  try {
    const res = await fetchFn(`${VAST_API.endpoint}?q=${encodeURIComponent(JSON.stringify(q))}`, { headers: { accept: "application/json" }, signal: ctrl.signal });
    if (!res.ok) return null;
    const body = await res.json();
    if (!Array.isArray(body.offers)) return null;
    const per = [];
    for (const o of body.offers) {
      const total = Number(o?.["dph_total"]);
      const n = Number(o?.["num_gpus"]);
      if (Number.isFinite(total) && Number.isFinite(n) && total > 0 && n > 0) per.push(total / n);
    }
    if (per.length < VAST_API.minOffers) return null;
    per.sort((a, b) => a - b);
    return { id: m.id, label: m.label, tier: m.tier, usdPerGpuHour: r3(quantile(per, 0.5)), low: r3(quantile(per, 0.1)), high: r3(quantile(per, 0.9)), offers: per.length };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function getGpuBoard(fetchFn, now) {
  if (cached && now() - cached.at < TTL_MS) return cached.board;
  const quotes = (await Promise.all(GPU_MODELS.map((m) => quote(fetchFn, m)))).filter((q) => q !== null);
  const board = {
    quotes,
    asOf: new Date(now()).toISOString(),
    source: "Vast.ai marketplace, on-demand offers",
    sourceUrl: VAST_API.pageUrl,
    isLive: quotes.length > 0,
    note: "Median asking price per GPU-hour (10th to 90th percentile range) across rentable offers right now. A marketplace snapshot, not an index or contract price."
  };
  if (board.isLive) cached = { at: now(), board };
  return board;
}

// src/market/series.ts
var DAY_MS2 = 864e5;
var HOUR_MS = 36e5;
var MONTH_RE = /^(\d{4})-(\d{2})$/;
var DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
var HOUR_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})$/;
function periodKind(t) {
  if (MONTH_RE.test(t)) return "month";
  if (DAY_RE.test(t)) return "day";
  if (HOUR_RE.test(t)) return "hour";
  return "instant";
}
function periodStartMs(t) {
  let m = MONTH_RE.exec(t);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, 1);
  m = DAY_RE.exec(t);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = HOUR_RE.exec(t);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]));
  return Date.parse(t);
}
function periodEndMs(t) {
  const start = periodStartMs(t);
  if (Number.isNaN(start)) return start;
  switch (periodKind(t)) {
    case "month": {
      const d = new Date(start);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
    case "day":
      return start + DAY_MS2;
    case "hour":
      return start + HOUR_MS;
    case "instant":
      return start;
  }
}
function timed(history) {
  const out = [];
  for (const p of history) {
    const ms = periodStartMs(p.t);
    if (Number.isFinite(ms) && Number.isFinite(p.value)) out.push({ ms, value: p.value });
  }
  return out.sort((a, b) => a.ms - b.ms);
}
function trendPct(history, days) {
  if (!(days > 0)) return null;
  const pts = timed(history);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const target = last.ms - days * DAY_MS2;
  const tolerance = Math.max(2, days * 0.1) * DAY_MS2;
  let best = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i];
    if (!best || Math.abs(p.ms - target) < Math.abs(best.ms - target)) best = p;
  }
  if (!best || Math.abs(best.ms - target) > tolerance || best.value === 0) return null;
  const change = (last.value - best.value) / best.value;
  return Number.isFinite(change) ? change : null;
}
function trendsOf(history) {
  return { d7: trendPct(history, 7), d30: trendPct(history, 30), d365: trendPct(history, 365) };
}
function lastDays(history, days) {
  const withMs = history.map((p) => ({ p, ms: periodStartMs(p.t) })).filter((x) => Number.isFinite(x.ms)).sort((a, b) => a.ms - b.ms);
  if (withMs.length === 0) return [];
  const cutoff = withMs[withMs.length - 1].ms - days * DAY_MS2;
  return withMs.filter((x) => x.ms >= cutoff).map((x) => x.p);
}

// src/market/snapshot.ts
var EMISSION_FACTORS_T_PER_MWH = {
  gas: 0.41,
  coal: 1,
  nuclear: 0,
  solar: 0,
  wind: 0,
  hydro: 0,
  geothermal: 0,
  other: 0.4
};
function carbonIntensityOf(gridMix) {
  let total = 0;
  let emissions = 0;
  for (const key of GRID_MIX_KEYS) {
    const share = gridMix.value[key];
    if (typeof share !== "number" || !Number.isFinite(share) || share <= 0) continue;
    total += share;
    emissions += share * (EMISSION_FACTORS_T_PER_MWH[key] ?? 0);
  }
  const value = total > 0 ? Number((emissions / total).toFixed(4)) : 0;
  const out = {
    value,
    unit: "tCO2/MWh",
    asOf: gridMix.asOf,
    source: `Derived from grid mix: ${gridMix.source}`,
    isLive: gridMix.isLive,
    isStale: gridMix.isStale,
    note: "derived, simplified: grid-mix shares x per-fuel direct emission factors (gas 0.41, coal 1.00, other 0.40 tCO2/MWh; nuclear, solar, wind, hydro and geothermal counted as 0)"
  };
  if (gridMix.sourceUrl) out.sourceUrl = gridMix.sourceUrl;
  return out;
}
function assembleSnapshot(parts) {
  const trends = {};
  for (const [key, series] of Object.entries(parts.history)) trends[key] = trendsOf(series.value);
  return {
    regionId: parts.regionId,
    fetchedAt: parts.fetchedAt,
    retailIndustrial: parts.retailIndustrial,
    retailCommercial: parts.retailCommercial,
    wholesale: parts.wholesale,
    gridMix: parts.gridMix,
    carbonIntensity: carbonIntensityOf(parts.gridMix),
    commodities: parts.commodities,
    trends,
    history: parts.history
  };
}

// server/market/cache.ts
var TTL_SECONDS = {
  retail: 24 * 60 * 60,
  // monthly series: once a day is plenty
  wholesale: 10 * 60,
  commodity: 15 * 60,
  gridmix: 15 * 60,
  history: 6 * 60 * 60
};
var TtlCache = class {
  entries = /* @__PURE__ */ new Map();
  now;
  maxEntries;
  /** `maxEntries` is a safety net only (keys are bounded by regions x kinds x symbols): oldest writes go first. */
  constructor(now = Date.now, maxEntries = 1e3) {
    this.now = now;
    this.maxEntries = maxEntries;
  }
  set(key, value, ttlMs) {
    const storedAt = this.now();
    this.entries.delete(key);
    this.entries.set(key, { value, storedAt, expiresAt: storedAt + ttlMs });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }
  /** The caller states the type it stored under this key. Returns undefined if never stored. */
  get(key) {
    const entry = this.entries.get(key);
    if (!entry) return void 0;
    return { value: entry.value, fresh: this.now() < entry.expiresAt, storedAt: entry.storedAt };
  }
  get size() {
    return this.entries.size;
  }
  clear() {
    this.entries.clear();
  }
};

// server/market/chain.ts
var HOUR_MS2 = 36e5;
var FRESHNESS_WINDOW_MS = {
  wholesale: 2 * HOUR_MS2,
  dailySeries: 4 * DAY_MS2,
  monthlySeries: 100 * DAY_MS2,
  /** Not in the original brief: hourly generation mix older than a day is flagged too. */
  gridmix: 24 * HOUR_MS2
};
var DEFAULT_RETRY_AFTER_MS = 6e4;
var seriesWindow = (asOf) => periodKind(asOf) === "month" ? FRESHNESS_WINDOW_MS.monthlySeries : FRESHNESS_WINDOW_MS.dailySeries;
function joinNotes(...parts) {
  return parts.filter((p) => typeof p === "string" && p.length > 0).join("; ");
}
function describeAge(ms) {
  return ms < 2 * DAY_MS2 ? `${Math.max(1, Math.round(ms / HOUR_MS2))} h` : `${Math.round(ms / DAY_MS2)} days`;
}
function clampDays2(days) {
  return Number.isFinite(days) ? Math.min(HISTORY_MAX_DAYS, Math.max(1, Math.floor(days))) : HISTORY_MAX_DAYS;
}
var MarketChain = class {
  id = "chain";
  live;
  seeded;
  cache;
  now;
  timeoutMs;
  retryAfterMs;
  inflight = /* @__PURE__ */ new Map();
  recentFailures = /* @__PURE__ */ new Map();
  constructor(options) {
    this.live = options.live;
    this.seeded = options.seeded;
    this.cache = options.cache;
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.retryAfterMs = options.retryAfterMs ?? DEFAULT_RETRY_AFTER_MS;
  }
  // MarketDataProvider: the chain is itself a provider that always answers.
  async getRetailRate(region, sector) {
    return (await this.retail(region, sector)).point;
  }
  async getWholesalePrice(region) {
    return (await this.wholesale(region)).point;
  }
  async getCommodity(symbol) {
    return (await this.commodity(symbol)).point;
  }
  async getGridMix(region) {
    return (await this.gridMix(region)).point;
  }
  async getHistory(req) {
    return (await this.history(req)).point;
  }
  retail(region, sector) {
    return this.resolve({
      kind: "retail",
      key: `retail:${region.id}:${sector}`,
      fromLive: (p) => p.getRetailRate(region, sector),
      fromSeed: () => this.seeded.getRetailRate(region, sector),
      windowMs: () => FRESHNESS_WINDOW_MS.monthlySeries
    });
  }
  wholesale(region) {
    return this.resolve({
      kind: "wholesale",
      key: `wholesale:${region.id}`,
      fromLive: (p) => p.getWholesalePrice(region),
      fromSeed: () => this.seeded.getWholesalePrice(region),
      windowMs: () => FRESHNESS_WINDOW_MS.wholesale
    });
  }
  commodity(symbol) {
    return this.resolve({
      kind: "commodity",
      key: `commodity:${symbol}`,
      fromLive: (p) => p.getCommodity(symbol),
      fromSeed: () => this.seeded.getCommodity(symbol),
      windowMs: seriesWindow
    });
  }
  gridMix(region) {
    const mixOf = (p) => p.getGridMix ? p.getGridMix(region) : Promise.reject(new ProviderUnavailable(p.id, "unsupported", "does not serve the grid mix"));
    return this.resolve({
      kind: "gridmix",
      key: `gridmix:${region.id}`,
      fromLive: mixOf,
      fromSeed: () => mixOf(this.seeded),
      windowMs: () => FRESHNESS_WINDOW_MS.gridmix
    });
  }
  /**
   * Live history is always fetched and cached as the full 365-day window (one cache entry per
   * series, whatever `days` is asked for) and trimmed on the way out.
   */
  async history(req) {
    const days = clampDays2(req.days);
    const sector = req.kind === "retail" ? req.sector ?? "industrial" : void 0;
    const full = { kind: req.kind, id: req.id, days: HISTORY_MAX_DAYS };
    if (sector) full.sector = sector;
    const result = await this.resolve({
      kind: "history",
      key: `history:${req.kind}:${req.id}:${sector ?? ""}`,
      fromLive: (p) => p.getHistory(full),
      fromSeed: () => this.seeded.getHistory({ ...full, days }),
      windowMs: req.kind === "wholesale" ? () => FRESHNESS_WINDOW_MS.wholesale : req.kind === "retail" ? () => FRESHNESS_WINDOW_MS.monthlySeries : seriesWindow
    });
    if (result.via === "seeded") return result;
    return { ...result, point: { ...result.point, value: lastDays(result.point.value, days) } };
  }
  // -------------------------------------------------------------------------------------------
  /** Concurrent identical requests share one run (a snapshot fans out to dozens of lookups). */
  resolve(req) {
    const running = this.inflight.get(req.key);
    if (running) return running;
    const run = this.run(req).finally(() => this.inflight.delete(req.key));
    this.inflight.set(req.key, run);
    return run;
  }
  async run(req) {
    const cached2 = this.cache.get(req.key);
    if (cached2?.fresh) return { point: this.withFreshness(cached2.value, req), via: "cache", degraded: false };
    const outcome = await this.tryLive(req);
    if (!Array.isArray(outcome)) return { point: this.withFreshness(outcome, req), via: "live", degraded: false };
    const failures = outcome;
    const degraded = failures.some((f) => f.transient);
    const why = failures.filter((f) => !f.unsupported).map((f) => f.text).join("; ");
    if (cached2) {
      const fetched = new Date(cached2.storedAt).toISOString();
      const note = joinNotes(cached2.value.note, `stale: last fetched ${fetched}, refresh failed (${why || "no live source answered"})`);
      return { point: { ...cached2.value, isStale: true, note }, via: "stale-cache", degraded: true };
    }
    const seeded2 = await req.fromSeed();
    const point = why ? { ...seeded2, note: joinNotes(seeded2.note, `live source unavailable (${why})`) } : seeded2;
    return { point, via: "seeded", degraded };
  }
  /** The first live reading (already cached), or the list of failures. */
  async tryLive(req) {
    const startedAt = this.now();
    const recent = this.recentFailures.get(req.key);
    if (recent && startedAt - recent.at < this.retryAfterMs) return recent.failures;
    const failures = [];
    for (const provider of this.live) {
      try {
        const point = await this.withTimeout(provider.id, req.fromLive(provider));
        this.recentFailures.delete(req.key);
        this.cache.set(req.key, point, TTL_SECONDS[req.kind] * 1e3);
        return point;
      } catch (err) {
        if (err instanceof ProviderUnavailable) {
          failures.push({ transient: err.transient, text: err.message, unsupported: err.reason === "unsupported" });
        } else {
          failures.push({ transient: true, text: `${provider.id}: unexpected error`, unsupported: false });
        }
      }
    }
    if (failures.some((f) => f.transient)) this.recentFailures.set(req.key, { at: startedAt, failures });
    else this.recentFailures.delete(req.key);
    return failures;
  }
  withTimeout(providerId, work) {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new ProviderUnavailable(providerId, "timeout", `timed out after ${this.timeoutMs} ms`)),
        this.timeoutMs
      );
    });
    work.catch(() => void 0);
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }
  /** Flags a live reading that is older than the freshness window for its kind. */
  withFreshness(point, req) {
    if (!point.isLive || point.isStale) return point;
    const end = periodEndMs(point.asOf);
    if (Number.isNaN(end)) return { ...point, isStale: true, note: joinNotes(point.note, "delayed: the time of the latest reading is unknown") };
    const age = this.now() - end;
    if (age <= req.windowMs(point.asOf)) return point;
    return { ...point, isStale: true, note: joinNotes(point.note, `delayed: the latest reading is ${describeAge(age)} old`) };
  }
};

// server/market/zip.ts
import { Buffer } from "node:buffer";
import { inflateRawSync } from "node:zlib";
var LOCAL_HEADER_SIG = 67324752;
var CENTRAL_HEADER_SIG = 33639248;
var END_OF_CENTRAL_DIR_SIG = 101010256;
var LOCAL_HEADER_LEN = 30;
var END_OF_CENTRAL_DIR_LEN = 22;
var FLAG_ENCRYPTED = 1;
var FLAG_DATA_DESCRIPTOR = 8;
var METHOD_STORED = 0;
var METHOD_DEFLATE = 8;
var ZIP64_MARKER = 4294967295;
var MAX_UNCOMPRESSED_BYTES = 32 * 1024 * 1024;
function sizeFromCentralDirectory(buf) {
  const lowest = Math.max(0, buf.length - END_OF_CENTRAL_DIR_LEN - 65535);
  for (let pos = buf.length - END_OF_CENTRAL_DIR_LEN; pos >= lowest; pos--) {
    if (buf.readUInt32LE(pos) !== END_OF_CENTRAL_DIR_SIG) continue;
    const dirOffset = buf.readUInt32LE(pos + 16);
    if (dirOffset + 46 > buf.length || buf.readUInt32LE(dirOffset) !== CENTRAL_HEADER_SIG) return null;
    if (buf.readUInt32LE(dirOffset + 42) !== 0) return null;
    return buf.readUInt32LE(dirOffset + 20);
  }
  return null;
}
function readFirstZipEntry(bytes) {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (buf.length < LOCAL_HEADER_LEN || buf.readUInt32LE(0) !== LOCAL_HEADER_SIG) throw new Error("not a ZIP archive (no local file header)");
  const flags = buf.readUInt16LE(6);
  const method = buf.readUInt16LE(8);
  let compressedSize = buf.readUInt32LE(18);
  const nameLength = buf.readUInt16LE(26);
  const extraLength = buf.readUInt16LE(28);
  const dataStart = LOCAL_HEADER_LEN + nameLength + extraLength;
  if (dataStart > buf.length) throw new Error("truncated ZIP local file header");
  if (flags & FLAG_ENCRYPTED) throw new Error("encrypted ZIP entries are not supported");
  const name = buf.toString("utf8", LOCAL_HEADER_LEN, LOCAL_HEADER_LEN + nameLength);
  let sizeKnown = true;
  if (flags & FLAG_DATA_DESCRIPTOR || compressedSize === 0) {
    const fromDirectory = sizeFromCentralDirectory(buf);
    if (fromDirectory !== null) compressedSize = fromDirectory;
    else sizeKnown = !(flags & FLAG_DATA_DESCRIPTOR);
  }
  if (compressedSize === ZIP64_MARKER) throw new Error("ZIP64 archives are not supported");
  if (sizeKnown && dataStart + compressedSize > buf.length) throw new Error("truncated ZIP entry data");
  const payload = sizeKnown ? buf.subarray(dataStart, dataStart + compressedSize) : buf.subarray(dataStart);
  if (method === METHOD_STORED) {
    if (!sizeKnown) throw new Error("stored ZIP entry without a size");
    return { name, data: new Uint8Array(payload) };
  }
  if (method === METHOD_DEFLATE) {
    try {
      return { name, data: new Uint8Array(inflateRawSync(payload, { maxOutputLength: MAX_UNCOMPRESSED_BYTES })) };
    } catch {
      throw new Error("ZIP entry could not be inflated");
    }
  }
  throw new Error(`unsupported ZIP compression method ${method}`);
}

// server/market/providers/caiso.ts
var CAISO_API = {
  docsUrl: "https://www.caiso.com/Documents/OASIS-InterfaceSpecification_v5_1_1Clean_Fall2017Release.pdf",
  portalUrl: "http://oasis.caiso.com/",
  /** Verified live 2026-12-15: https answers with the ZIP; plain http does not. */
  endpoint: "https://oasis.caiso.com/oasisapi/SingleZip",
  queryName: "PRC_LMP",
  marketRunId: "DAM",
  version: "12",
  /** 6 = CSV */
  resultFormat: "6",
  /** Trading days are requested from 07:00 UTC (midnight Pacific daylight time) for 24 hours. */
  dayStartUtcHour: 7,
  columns: {
    intervalStart: "INTERVALSTARTTIME_GMT",
    node: "NODE",
    lmpType: "LMP_TYPE",
    /** The $/MWh column: 'MW' in PRC_LMP downloads, 'VALUE' or 'PRC' in sibling reports. First one present wins. */
    price: ["MW", "VALUE", "PRC"]
  },
  /** Rows also carry the congestion, energy and loss components (MCC, MCE, MCL): only the total LMP is used. */
  lmpTypeTotal: "LMP"
};
var DAY_MS3 = 864e5;
var pad = (n) => String(n).padStart(2, "0");
function oasisDateTime(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}-0000`;
}
function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const fields = [];
    let field = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else field += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") {
        fields.push(field);
        field = "";
      } else field += ch;
    }
    fields.push(field);
    rows.push(fields.map((f) => f.trim()));
  }
  return rows;
}
var CaisoProvider = class extends BaseProvider {
  id = "caiso";
  async getWholesalePrice(region) {
    const intervals = await this.intervals(region);
    const now = this.deps.now();
    const started = intervals.filter((i) => i.ms <= now);
    const current = started.length > 0 ? started[started.length - 1] : intervals[0];
    return { ...this.meta(region), value: current.price, asOf: new Date(current.ms).toISOString() };
  }
  async getHistory(req) {
    if (req.kind !== "wholesale") throw this.unavailable("unsupported", "CAISO serves wholesale prices only");
    const region = findRegion(this.deps.seed(), req.id);
    if (!region) throw this.unavailable("unsupported", "unknown region");
    const intervals = await this.intervals(region);
    const points = intervals.map((i) => ({ t: new Date(i.ms).toISOString(), value: i.price }));
    return { ...this.meta(region), value: points, asOf: points[points.length - 1].t };
  }
  meta(region) {
    return {
      unit: "$/MWh",
      source: `CAISO OASIS ${CAISO_API.queryName} ${CAISO_API.marketRunId} (${region.isoZone})`,
      sourceUrl: CAISO_API.portalUrl,
      isLive: true,
      isStale: false,
      note: "day-ahead market hourly LMP (cleared the day before), not the real-time price"
    };
  }
  /** The day's LMP intervals for the region's node, oldest first. */
  intervals(region) {
    if (region.iso !== "CAISO" || !region.isoZone) return Promise.reject(this.unavailable("unsupported", "region is not in CAISO"));
    const node = region.isoZone;
    const now = this.deps.now();
    const today = new Date(now);
    let start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), CAISO_API.dayStartUtcHour);
    if (now < start) start -= DAY_MS3;
    return this.memo.get(`lmp:${node}:${start}`, async () => {
      const url = new URL(CAISO_API.endpoint);
      const q = url.searchParams;
      q.set("queryname", CAISO_API.queryName);
      q.set("market_run_id", CAISO_API.marketRunId);
      q.set("node", node);
      q.set("startdatetime", oasisDateTime(start));
      q.set("enddatetime", oasisDateTime(start + DAY_MS3));
      q.set("version", CAISO_API.version);
      q.set("resultformat", CAISO_API.resultFormat);
      const zip = await requestBytes(this.id, this.http, url.toString());
      return this.parse(zip, node);
    });
  }
  parse(zip, node) {
    let name;
    let text;
    try {
      const entry = readFirstZipEntry(zip);
      name = entry.name;
      text = new TextDecoder().decode(entry.data);
    } catch {
      throw this.unavailable("malformed", "response was not a readable ZIP");
    }
    if (!/\.csv$/i.test(name)) throw this.unavailable("malformed", "OASIS returned an error report instead of CSV");
    const rows = parseCsv(text);
    const header = rows[0] ?? [];
    const cols = CAISO_API.columns;
    const startCol = header.indexOf(cols.intervalStart);
    const typeCol = header.indexOf(cols.lmpType);
    const nodeCol = header.indexOf(cols.node);
    const priceCol = cols.price.map((c) => header.indexOf(c)).find((i) => i >= 0) ?? -1;
    if (startCol < 0 || typeCol < 0 || priceCol < 0) throw this.unavailable("malformed", "CSV is missing the expected columns");
    const byStart = /* @__PURE__ */ new Map();
    for (const row of rows.slice(1)) {
      if (row[typeCol] !== CAISO_API.lmpTypeTotal) continue;
      if (nodeCol >= 0 && row[nodeCol] !== node) continue;
      const ms = Date.parse(row[startCol] ?? "");
      const price = asNumber(row[priceCol]);
      if (Number.isNaN(ms) || price === null) continue;
      byStart.set(ms, { ms, price });
    }
    const intervals = [...byStart.values()].sort((a, b) => a.ms - b.ms);
    if (intervals.length === 0) throw this.unavailable("malformed", "no LMP rows for the node");
    return intervals;
  }
};

// server/market/providers/eia.ts
var EIA_API = {
  docsUrl: "https://www.eia.gov/opendata/documentation.php",
  browserUrl: "https://www.eia.gov/opendata/browser/",
  baseUrl: "https://api.eia.gov/v2",
  keyEnv: "EIA_API_KEY",
  /** The key travels in the query string (never logged, never copied into errors). */
  keyParam: "api_key",
  retail: {
    route: "electricity/retail-sales",
    frequency: "monthly",
    column: "price",
    unitField: "price-units",
    stateFacet: "stateid",
    sectorFacet: "sectorid",
    sectorCode: { industrial: "IND", commercial: "COM" },
    /** 13 months gives a year-over-year trend; one spare row for a null latest month. */
    rows: 14
  },
  fuelMix: {
    route: "electricity/rto/fuel-type-data",
    frequency: "hourly",
    // periods are UTC hours, 'YYYY-MM-DDTHH'
    column: "value",
    respondentFacet: "respondent",
    fuelField: "fueltype",
    /** About a dozen fuel rows per hour: this covers roughly the last 12 hours. */
    rows: 150,
    /** EIA-930 fuel codes -> our grid-mix keys. Anything else (OIL, OTH, UNK, BAT, PS, ...) is 'other'. */
    fuelCodes: { NG: "gas", COL: "coal", NUC: "nuclear", SUN: "solar", SNB: "solar", WND: "wind", WNB: "wind", WAT: "hydro", GEO: "geothermal" }
  },
  series: {
    column: "value",
    seriesFacet: "series",
    dailyRows: 365,
    monthlyRows: 14
  }
};
var MONTH_RE2 = /^\d{4}-\d{2}$/;
var DAY_RE2 = /^\d{4}-\d{2}-\d{2}$/;
var HOUR_RE2 = /^\d{4}-\d{2}-\d{2}T\d{2}$/;
var EIAProvider = class extends BaseProvider {
  id = "eia";
  apiKey;
  constructor(deps, apiKey) {
    super(deps);
    this.apiKey = apiKey;
  }
  async getRetailRate(region, sector) {
    const series = await this.retailSeries(region.state, sector);
    const latest = series.points[series.points.length - 1];
    return { ...this.retailMeta(), value: latest.value, asOf: latest.t };
  }
  async getCommodity(symbol) {
    const { commodity, live } = this.liveCommodity(symbol);
    const series = await this.commoditySeries(live);
    const latest = series.points[series.points.length - 1];
    return { ...this.commodityMeta(commodity, live, series), value: latest.value, asOf: latest.t };
  }
  async getHistory(req) {
    if (req.kind === "retail") {
      const region = findRegion(this.deps.seed(), req.id);
      if (!region) throw this.unavailable("unsupported", "unknown region");
      const series = await this.retailSeries(region.state, req.sector ?? "industrial");
      return { ...this.retailMeta(), value: series.points, asOf: series.points[series.points.length - 1].t };
    }
    if (req.kind === "commodity") {
      const { commodity, live } = this.liveCommodity(req.id);
      const series = await this.commoditySeries(live);
      return { ...this.commodityMeta(commodity, live, series), value: series.points, asOf: series.points[series.points.length - 1].t };
    }
    throw this.unavailable("unsupported", "EIA does not publish wholesale LMPs");
  }
  async getGridMix(region) {
    const ba = region.balancingAuthority;
    if (!ba) throw this.unavailable("unsupported", "region has no balancing authority code");
    const cfg = EIA_API.fuelMix;
    const rows = await this.memo.get(
      `mix:${ba}`,
      () => this.rows(cfg.route, cfg.frequency, cfg.column, { [cfg.respondentFacet]: ba }, cfg.rows)
    );
    const hours = /* @__PURE__ */ new Map();
    for (const row of rows) {
      const period = asString(row["period"]);
      const mwh = asNumber(row[cfg.column]);
      const respondent = row[cfg.respondentFacet];
      if (!period || !HOUR_RE2.test(period) || mwh === null) continue;
      if (typeof respondent === "string" && respondent !== ba) continue;
      const code = asString(row[cfg.fuelField]) ?? "";
      const codes = cfg.fuelCodes;
      const key = Object.hasOwn(codes, code) ? codes[code] : "other";
      const hour = hours.get(period) ?? {};
      hour[key] = (hour[key] ?? 0) + Math.max(0, mwh);
      hours.set(period, hour);
    }
    const latest = [...hours.entries()].map(([period, byFuel]) => ({ period, byFuel, total: Object.values(byFuel).reduce((a, b) => a + b, 0) })).filter((h) => h.total > 0).sort((a, b) => a.period < b.period ? 1 : -1)[0];
    if (!latest) throw this.unavailable("malformed", "no usable fuel-type rows");
    const shares = {};
    for (const key of GRID_MIX_KEYS) shares[key] = Number(((latest.byFuel[key] ?? 0) / latest.total).toFixed(4));
    return {
      value: shares,
      unit: "share of generation",
      asOf: `${latest.period}:00:00Z`,
      source: `EIA API v2 ${cfg.route} (${ba})`,
      sourceUrl: `${EIA_API.browserUrl}${cfg.route}`,
      isLive: true,
      isStale: false,
      note: `hourly net generation by fuel for the whole ${ba} balancing authority, not only this state`
    };
  }
  // -------------------------------------------------------------------------------------------
  liveCommodity(symbol) {
    const commodity = findCommodity(this.deps.seed(), symbol);
    const live = commodity?.live;
    if (!commodity || !live || live.provider !== "eia" || !live.route) {
      throw this.unavailable("unsupported", "no EIA series for this commodity");
    }
    return { commodity, live };
  }
  retailMeta() {
    return {
      unit: "cents/kWh",
      source: `EIA API v2 ${EIA_API.retail.route}`,
      sourceUrl: `${EIA_API.browserUrl}${EIA_API.retail.route}`,
      isLive: true,
      isStale: false,
      note: "state-wide monthly average price for the sector, not a specific utility tariff"
    };
  }
  commodityMeta(commodity, live, series) {
    const notes = [];
    if (live.proxy) notes.push(`proxy: ${live.proxy}`);
    if (series.upstreamUnit && series.upstreamUnit.toLowerCase() !== commodity.unit.toLowerCase()) {
      notes.push(`upstream unit: ${series.upstreamUnit}`);
    }
    const meta = {
      unit: commodity.unit,
      source: `EIA API v2 ${live.route} (${live.series})`,
      sourceUrl: `${EIA_API.browserUrl}${live.route}`,
      isLive: true,
      isStale: false
    };
    if (notes.length > 0) meta.note = notes.join("; ");
    return meta;
  }
  retailSeries(state, sector) {
    const cfg = EIA_API.retail;
    const sectorCode = cfg.sectorCode[sector];
    return this.memo.get(`retail:${state}:${sectorCode}`, async () => {
      const rows = await this.rows(cfg.route, cfg.frequency, cfg.column, { [cfg.stateFacet]: state, [cfg.sectorFacet]: sectorCode }, cfg.rows);
      const points = [];
      for (const row of rows) {
        const period = asString(row["period"]);
        const price = asNumber(row[cfg.column]);
        if (!period || !MONTH_RE2.test(period) || price === null) continue;
        if (typeof row[cfg.stateFacet] === "string" && row[cfg.stateFacet] !== state) continue;
        if (typeof row[cfg.sectorFacet] === "string" && row[cfg.sectorFacet] !== sectorCode) continue;
        const unit = row[cfg.unitField];
        if (typeof unit === "string" && !/cents per kilowatt-?hour/i.test(unit)) {
          throw this.unavailable("malformed", "retail price is not in cents per kilowatt-hour");
        }
        points.push({ t: period, value: price });
      }
      return this.finish(points, "");
    });
  }
  commoditySeries(live) {
    const cfg = EIA_API.series;
    const route2 = live.route ?? "";
    const periodRe = live.frequency === "monthly" ? MONTH_RE2 : DAY_RE2;
    return this.memo.get(`series:${route2}:${live.series}`, async () => {
      const rows = await this.rows(
        route2,
        live.frequency,
        cfg.column,
        { [cfg.seriesFacet]: live.series },
        live.frequency === "monthly" ? cfg.monthlyRows : cfg.dailyRows
      );
      const points = [];
      let upstreamUnit = "";
      for (const row of rows) {
        const period = asString(row["period"]);
        const value = asNumber(row[cfg.column]);
        if (!period || !periodRe.test(period) || value === null) continue;
        if (typeof row[cfg.seriesFacet] === "string" && row[cfg.seriesFacet] !== live.series) continue;
        upstreamUnit ||= cleanText(row["units"], 24);
        points.push({ t: period, value: value * (live.scale ?? 1) });
      }
      return this.finish(points, upstreamUnit);
    });
  }
  /** Sorts oldest first, drops duplicate periods, and refuses an empty series. */
  finish(points, upstreamUnit) {
    const byPeriod = /* @__PURE__ */ new Map();
    for (const p of points) if (!byPeriod.has(p.t)) byPeriod.set(p.t, p);
    const sorted = [...byPeriod.values()].sort((a, b) => a.t < b.t ? -1 : 1);
    if (sorted.length === 0) throw this.unavailable("malformed", "no usable rows in the response");
    return { points: sorted, upstreamUnit };
  }
  /** GET {base}/{route}/data/ newest first, returning `response.data` rows (objects only). */
  async rows(route2, frequency, column, facets, length) {
    const key = this.requireKey(this.apiKey, EIA_API.keyEnv);
    const url = new URL(`${EIA_API.baseUrl}/${route2}/data/`);
    const q = url.searchParams;
    q.set("frequency", frequency);
    q.set("data[0]", column);
    for (const [facet, value] of Object.entries(facets)) q.set(`facets[${facet}][]`, value);
    q.set("sort[0][column]", "period");
    q.set("sort[0][direction]", "desc");
    q.set("length", String(length));
    q.set(EIA_API.keyParam, key);
    const payload = await requestJson(this.id, this.http, url.toString(), { headers: { accept: "application/json" } });
    const response = isRecord(payload) ? payload["response"] : void 0;
    const data = isRecord(response) ? response["data"] : void 0;
    if (!Array.isArray(data)) throw this.unavailable("malformed", "response.data is missing");
    return data.filter(isRecord);
  }
};

// server/market/tz.ts
var formatters = /* @__PURE__ */ new Map();
function formatter(timeZone) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    formatters.set(timeZone, f);
  }
  return f;
}
function wallClockAt(timeZone, utcMs) {
  const parts = {};
  for (const p of formatter(timeZone).formatToParts(new Date(utcMs))) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return {
    year: parts["year"] ?? NaN,
    month: parts["month"] ?? NaN,
    day: parts["day"] ?? NaN,
    hour: parts["hour"] ?? NaN,
    minute: parts["minute"] ?? NaN
  };
}
function offsetMs(timeZone, utcMs) {
  const w = wallClockAt(timeZone, utcMs);
  const asIfUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  return asIfUtc - Math.floor(utcMs / 6e4) * 6e4;
}
function zonedTimeToUtcMs(timeZone, year, month, day, hour = 0, minute = 0) {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const first = naive - offsetMs(timeZone, naive);
  return naive - offsetMs(timeZone, first);
}
var pad2 = (n) => String(n).padStart(2, "0");
function isoDate(w) {
  return `${w.year}-${pad2(w.month)}-${pad2(w.day)}`;
}

// server/market/providers/ercot.ts
var ERCOT_API = {
  docsUrl: "https://developer.ercot.com/applications/pubapi/user-guide/registration-and-authentication/",
  productUrl: "https://www.ercot.com/mp/data-products/data-product-details?id=NP6-905-CD",
  subscriptionKeyEnv: "ERCOT_SUBSCRIPTION_KEY",
  usernameEnv: "ERCOT_USERNAME",
  passwordEnv: "ERCOT_PASSWORD",
  token: {
    /** Azure AD B2C resource-owner-password-credentials flow. */
    url: "https://ercotb2c.b2clogin.com/ercotb2c.onmicrosoft.com/B2C_1_PUBAPI-ROPC-FLOW/oauth2/v2.0/token",
    /** Public client id of the ERCOT Public API application (documented by ERCOT: not a secret). */
    clientId: "fec253ea-0d06-4272-a5e6-b478baeecd70",
    scope: "openid fec253ea-0d06-4272-a5e6-b478baeecd70 offline_access",
    grantType: "password",
    responseType: "id_token",
    tokenField: "id_token",
    expiresInField: "expires_in",
    defaultLifetimeSeconds: 3600,
    /** Ask for a new token this long before the current one expires. */
    refreshMarginMs: 5 * 6e4
  },
  data: {
    /** NP6-905-CD: Settlement Point Prices at Resource Nodes, Hubs and Load Zones. */
    url: "https://api.ercot.com/api/public-reports/np6-905-cd/spp_node_zone_hub",
    subscriptionKeyHeader: "Ocp-Apim-Subscription-Key",
    settlementPointParam: "settlementPoint",
    dateFromParam: "deliveryDateFrom",
    dateToParam: "deliveryDateTo",
    fields: {
      date: "deliveryDate",
      hour: "deliveryHour",
      // hour ending, 1..24
      interval: "deliveryInterval",
      // 1..4 (15 minutes each)
      point: "settlementPoint",
      price: "settlementPointPrice"
    }
  },
  /** Delivery dates and hours are Central Prevailing Time. */
  timeZone: "America/Chicago"
};
var DAY_MS4 = 864e5;
var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
var ErcotProvider = class extends BaseProvider {
  id = "ercot";
  credentials;
  token;
  tokenRequest;
  constructor(deps, credentials) {
    super(deps);
    this.credentials = credentials;
  }
  async getWholesalePrice(region) {
    const intervals = await this.intervals(region);
    const latest = intervals[intervals.length - 1];
    return { ...this.meta(region), value: latest.price, asOf: new Date(latest.ms).toISOString() };
  }
  async getHistory(req) {
    if (req.kind !== "wholesale") throw this.unavailable("unsupported", "ERCOT serves wholesale prices only");
    const region = findRegion(this.deps.seed(), req.id);
    if (!region) throw this.unavailable("unsupported", "unknown region");
    const intervals = await this.intervals(region);
    const points = intervals.map((i) => ({ t: new Date(i.ms).toISOString(), value: i.price }));
    return { ...this.meta(region), value: points, asOf: points[points.length - 1].t };
  }
  meta(region) {
    return {
      unit: "$/MWh",
      source: `ERCOT Public API NP6-905-CD settlement point prices (${region.isoZone})`,
      sourceUrl: ERCOT_API.productUrl,
      isLive: true,
      isStale: false,
      note: "real-time 15-minute settlement point price"
    };
  }
  /** Yesterday's and today's 15-minute intervals for the region's settlement point, oldest first. */
  intervals(region) {
    if (region.iso !== "ERCOT" || !region.isoZone) return Promise.reject(this.unavailable("unsupported", "region is not in ERCOT"));
    const point = region.isoZone;
    const now = this.deps.now();
    const from = isoDate(wallClockAt(ERCOT_API.timeZone, now - DAY_MS4));
    const to = isoDate(wallClockAt(ERCOT_API.timeZone, now));
    return this.memo.get(`spp:${point}:${from}:${to}`, async () => {
      const cfg = ERCOT_API.data;
      const subscriptionKey = this.requireKey(this.credentials.subscriptionKey, ERCOT_API.subscriptionKeyEnv);
      const idToken = await this.idToken();
      const url = new URL(cfg.url);
      url.searchParams.set(cfg.settlementPointParam, point);
      url.searchParams.set(cfg.dateFromParam, from);
      url.searchParams.set(cfg.dateToParam, to);
      let payload;
      try {
        payload = await requestJson(this.id, this.http, url.toString(), {
          headers: { accept: "application/json", [cfg.subscriptionKeyHeader]: subscriptionKey, authorization: `Bearer ${idToken}` }
        });
      } catch (err) {
        if (err instanceof ProviderUnavailable && err.reason === "http") this.token = void 0;
        throw err;
      }
      return this.parse(payload, point);
    });
  }
  parse(payload, point) {
    const names = ERCOT_API.data.fields;
    const fields = isRecord(payload) ? payload["fields"] : void 0;
    const data = isRecord(payload) ? payload["data"] : void 0;
    if (!Array.isArray(fields) || !Array.isArray(data)) throw this.unavailable("malformed", "fields/data arrays are missing");
    const columns = fields.map((f) => isRecord(f) ? asString(f["name"]) : null);
    const col = { date: columns.indexOf(names.date), hour: columns.indexOf(names.hour), interval: columns.indexOf(names.interval), point: columns.indexOf(names.point), price: columns.indexOf(names.price) };
    if (col.date < 0 || col.hour < 0 || col.interval < 0 || col.price < 0) throw this.unavailable("malformed", "expected fields are missing");
    const byStart = /* @__PURE__ */ new Map();
    for (const row of data) {
      if (!Array.isArray(row)) continue;
      const cells = row;
      const date = DATE_RE.exec(asString(cells[col.date]) ?? "");
      const hour = asNumber(cells[col.hour]);
      const interval = asNumber(cells[col.interval]);
      const price = asNumber(cells[col.price]);
      if (!date || hour === null || interval === null || price === null) continue;
      if (hour < 1 || hour > 24 || interval < 1 || interval > 4) continue;
      if (col.point >= 0 && typeof cells[col.point] === "string" && cells[col.point] !== point) continue;
      const ms = zonedTimeToUtcMs(ERCOT_API.timeZone, Number(date[1]), Number(date[2]), Number(date[3]), hour - 1, (interval - 1) * 15);
      byStart.set(ms, { ms, price });
    }
    const intervals = [...byStart.values()].sort((a, b) => a.ms - b.ms);
    if (intervals.length === 0) throw this.unavailable("malformed", "no usable settlement point price rows");
    return intervals;
  }
  /** Cached ID token; one sign-in at a time. Credentials go only to the token endpoint, in the form body. */
  idToken() {
    const now = this.deps.now();
    if (this.token && now < this.token.expiresAt) return Promise.resolve(this.token.value);
    this.tokenRequest ??= this.signIn().finally(() => {
      this.tokenRequest = void 0;
    });
    return this.tokenRequest;
  }
  async signIn() {
    const cfg = ERCOT_API.token;
    const username = this.requireKey(this.credentials.username, ERCOT_API.usernameEnv);
    const password = this.requireKey(this.credentials.password, ERCOT_API.passwordEnv);
    const form = new URLSearchParams({
      username,
      password,
      grant_type: cfg.grantType,
      scope: cfg.scope,
      client_id: cfg.clientId,
      response_type: cfg.responseType
    });
    let payload;
    try {
      payload = await requestJson(this.id, this.http, cfg.url, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: form.toString()
      });
    } catch (err) {
      if (err instanceof ProviderUnavailable && err.reason === "http") {
        throw this.unavailable("http", `sign-in was rejected (${err.message.replace(/^ercot: /, "")})`);
      }
      throw err;
    }
    const value = isRecord(payload) ? asString(payload[cfg.tokenField]) : null;
    if (!value) throw this.unavailable("malformed", "sign-in response had no id_token");
    const lifetime = (isRecord(payload) ? asNumber(payload[cfg.expiresInField]) : null) ?? cfg.defaultLifetimeSeconds;
    this.token = { value, expiresAt: this.deps.now() + lifetime * 1e3 - cfg.refreshMarginMs };
    return value;
  }
};

// server/market/providers/fred.ts
var FRED_API = {
  docsUrl: "https://fred.stlouisfed.org/docs/api/fred/series_observations.html",
  endpoint: "https://api.stlouisfed.org/fred/series/observations",
  seriesPageUrl: "https://fred.stlouisfed.org/series/",
  keyEnv: "FRED_API_KEY",
  /** The key travels in the query string (never logged, never copied into errors). */
  keyParam: "api_key",
  fileType: "json",
  sortOrder: "desc",
  /** 13 months gives a year-over-year trend; one spare row for a missing ('.') latest month. */
  monthlyRows: 14,
  dailyRows: 365,
  /** FRED writes a missing observation as '.'. */
  missingValue: "."
};
var DAY_RE3 = /^\d{4}-\d{2}-\d{2}$/;
var FredProvider = class extends BaseProvider {
  id = "fred";
  apiKey;
  constructor(deps, apiKey) {
    super(deps);
    this.apiKey = apiKey;
  }
  async getCommodity(symbol) {
    const { commodity, live } = this.liveCommodity(symbol);
    const points = await this.observations(live);
    const latest = points[points.length - 1];
    return { ...this.meta(commodity, live), value: latest.value, asOf: latest.t };
  }
  async getHistory(req) {
    if (req.kind !== "commodity") throw this.unavailable("unsupported", "FRED is used for commodities only");
    const { commodity, live } = this.liveCommodity(req.id);
    const points = await this.observations(live);
    return { ...this.meta(commodity, live), value: points, asOf: points[points.length - 1].t };
  }
  liveCommodity(symbol) {
    const commodity = findCommodity(this.deps.seed(), symbol);
    const live = commodity?.live;
    if (!commodity || !live || live.provider !== "fred") throw this.unavailable("unsupported", "no FRED series for this commodity");
    return { commodity, live };
  }
  meta(commodity, live) {
    const meta = {
      unit: commodity.unit,
      source: `FRED series ${live.series}`,
      sourceUrl: `${FRED_API.seriesPageUrl}${encodeURIComponent(live.series)}`,
      isLive: true,
      isStale: false
    };
    if (live.proxy) meta.note = `proxy: ${live.proxy}`;
    return meta;
  }
  /** Observations oldest first. Monthly series are labelled 'YYYY-MM', daily ones 'YYYY-MM-DD'. */
  observations(live) {
    return this.memo.get(`series:${live.series}`, async () => {
      const key = this.requireKey(this.apiKey, FRED_API.keyEnv);
      const monthly = live.frequency === "monthly";
      const url = new URL(FRED_API.endpoint);
      const q = url.searchParams;
      q.set("series_id", live.series);
      q.set(FRED_API.keyParam, key);
      q.set("file_type", FRED_API.fileType);
      q.set("sort_order", FRED_API.sortOrder);
      q.set("limit", String(monthly ? FRED_API.monthlyRows : FRED_API.dailyRows));
      const payload = await requestJson(this.id, this.http, url.toString(), { headers: { accept: "application/json" } });
      const observations = isRecord(payload) ? payload["observations"] : void 0;
      if (!Array.isArray(observations)) throw this.unavailable("malformed", "observations array is missing");
      const byPeriod = /* @__PURE__ */ new Map();
      for (const row of observations) {
        if (!isRecord(row)) continue;
        const date = asString(row["date"]);
        const raw = row["value"];
        if (!date || !DAY_RE3.test(date) || raw === FRED_API.missingValue) continue;
        const value = asNumber(raw);
        if (value === null) continue;
        const t = monthly ? date.slice(0, 7) : date;
        if (!byPeriod.has(t)) byPeriod.set(t, { t, value: value * (live.scale ?? 1) });
      }
      const points = [...byPeriod.values()].sort((a, b) => a.t < b.t ? -1 : 1);
      if (points.length === 0) throw this.unavailable("malformed", "no usable observations in the response");
      return points;
    });
  }
};

// server/market/providers/ercotPublic.ts
var ERCOT_PUBLIC = {
  pageUrl: "https://www.ercot.com/content/cdr/html/real_time_spp.html",
  timeZone: "America/Chicago"
};
var strip = (s) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
function parseErcotPublic(html, point) {
  const headers = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => strip(m[1] ?? ""));
  const col = headers.indexOf(point);
  const dayCol = headers.indexOf("Oper Day");
  const endCol = headers.indexOf("Interval Ending");
  if (col < 0 || dayCol < 0 || endCol < 0) return [];
  const out = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...(row[1] ?? "").matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1] ?? ""));
    if (cells.length <= col) continue;
    const day = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[dayCol] ?? "");
    const end = /^(\d{2})(\d{2})$/.exec(cells[endCol] ?? "");
    const price = Number(cells[col]);
    if (!day || !end || !Number.isFinite(price)) continue;
    const [, mm, dd, yyyy] = day;
    const ms = zonedTimeToUtcMs(ERCOT_PUBLIC.timeZone, Number(yyyy), Number(mm), Number(dd), Number(end[1]), Number(end[2]));
    out.push({ ms, price });
  }
  return out.sort((a, b) => a.ms - b.ms);
}
var ErcotPublicProvider = class extends BaseProvider {
  id = "ercot-public";
  async getWholesalePrice(region) {
    const intervals = await this.intervals(region);
    const latest = intervals[intervals.length - 1];
    return { ...this.meta(region), value: latest.price, asOf: new Date(latest.ms).toISOString() };
  }
  async getHistory(req) {
    throw this.unavailable("unsupported", `ERCOT's public page has today only (${req.id})`);
  }
  meta(region) {
    return {
      unit: "$/MWh",
      source: `ERCOT real-time settlement point price (${region.isoZone}, public display)`,
      sourceUrl: ERCOT_PUBLIC.pageUrl,
      isLive: true,
      isStale: false,
      note: "15-minute real-time price at the hub"
    };
  }
  intervals(region) {
    if (region.iso !== "ERCOT") throw this.unavailable("unsupported", "not an ERCOT region");
    return this.memo.get(`spp:${region.isoZone}`, async () => {
      const bytes = await requestBytes(this.id, this.http, ERCOT_PUBLIC.pageUrl, { headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; PoweredLandTycoon/0.1)" } });
      const rows = parseErcotPublic(new TextDecoder().decode(bytes), region.isoZone);
      if (rows.length === 0) throw this.unavailable("malformed", `no ${region.isoZone} prices on the page`);
      return rows;
    });
  }
};

// server/market/providers/pjm.ts
var PJM_API = {
  docsUrl: "https://www.pjm.com/-/media/etools/data-miner-2/data-miner-2-api-guide.ashx",
  feedUrl: "https://dataminer2.pjm.com/feed/rt_hrl_lmps",
  endpoint: "https://api.pjm.com/api/v1/rt_hrl_lmps",
  keyEnv: "PJM_API_KEY",
  keyHeader: "Ocp-Apim-Subscription-Key",
  /** Yesterday and today, one row per hour for one zone aggregate. */
  rowCount: "48",
  startRow: "1",
  type: "ZONE",
  fields: "datetime_beginning_ept,pnode_name,total_lmp_rt",
  rangeParam: "datetime_beginning_ept",
  item: {
    ept: "datetime_beginning_ept",
    /** Not requested by default; used instead of the EPT conversion if it is ever added to `fields`. */
    utc: "datetime_beginning_utc",
    pnode: "pnode_name",
    price: "total_lmp_rt"
  },
  /** `datetime_beginning_ept` is Eastern Prevailing Time. */
  timeZone: "America/New_York"
};
var DAY_MS5 = 864e5;
var LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
function pjmDateRange(from, to) {
  return `${from.month}-${from.day}-${from.year} 00:00 to ${to.month}-${to.day}-${to.year} 23:59`;
}
var PjmProvider = class extends BaseProvider {
  id = "pjm";
  apiKey;
  constructor(deps, apiKey) {
    super(deps);
    this.apiKey = apiKey;
  }
  async getWholesalePrice(region) {
    const hours = await this.hours(region);
    const latest = hours[hours.length - 1];
    return { ...this.meta(region), value: latest.price, asOf: new Date(latest.ms).toISOString() };
  }
  async getHistory(req) {
    if (req.kind !== "wholesale") throw this.unavailable("unsupported", "PJM serves wholesale prices only");
    const region = findRegion(this.deps.seed(), req.id);
    if (!region) throw this.unavailable("unsupported", "unknown region");
    const hours = await this.hours(region);
    const points = hours.map((h) => ({ t: new Date(h.ms).toISOString(), value: h.price }));
    return { ...this.meta(region), value: points, asOf: points[points.length - 1].t };
  }
  meta(region) {
    return {
      unit: "$/MWh",
      source: `PJM Data Miner 2 rt_hrl_lmps (${region.isoZone} zone)`,
      sourceUrl: PJM_API.feedUrl,
      isLive: true,
      isStale: false,
      note: "real-time hourly zonal LMP; this feed may be published with a delay"
    };
  }
  /** Yesterday's and today's hourly LMPs for the region's zone, oldest first. */
  hours(region) {
    if (region.iso !== "PJM" || !region.isoZone) return Promise.reject(this.unavailable("unsupported", "region is not in PJM"));
    const zone = region.isoZone;
    const now = this.deps.now();
    const range = pjmDateRange(wallClockAt(PJM_API.timeZone, now - DAY_MS5), wallClockAt(PJM_API.timeZone, now));
    return this.memo.get(`lmp:${zone}:${range}`, async () => {
      const key = this.requireKey(this.apiKey, PJM_API.keyEnv);
      const url = new URL(PJM_API.endpoint);
      const q = url.searchParams;
      q.set("rowCount", PJM_API.rowCount);
      q.set("startRow", PJM_API.startRow);
      q.set(PJM_API.rangeParam, range);
      q.set("type", PJM_API.type);
      q.set("zone", zone);
      q.set("fields", PJM_API.fields);
      const payload = await requestJson(this.id, this.http, url.toString(), {
        headers: { accept: "application/json", [PJM_API.keyHeader]: key }
      });
      return this.parse(payload, zone);
    });
  }
  parse(payload, zone) {
    const items = isRecord(payload) ? payload["items"] : void 0;
    if (!Array.isArray(items)) throw this.unavailable("malformed", "items array is missing");
    const f = PJM_API.item;
    const rows = items.filter(isRecord);
    const names = new Set(rows.map((r) => asString(r[f.pnode])).filter((n) => n !== null));
    if (names.size > 1 && !names.has(zone)) throw this.unavailable("malformed", "response mixes several pricing nodes");
    const wanted = names.size > 1 ? zone : null;
    const byStart = /* @__PURE__ */ new Map();
    for (const row of rows) {
      if (wanted !== null && row[f.pnode] !== wanted) continue;
      const price = asNumber(row[f.price]);
      const ms = this.startMs(row);
      if (price === null || ms === null) continue;
      byStart.set(ms, { ms, price });
    }
    const hours = [...byStart.values()].sort((a, b) => a.ms - b.ms);
    if (hours.length === 0) throw this.unavailable("malformed", "no usable LMP rows");
    return hours;
  }
  /** Hour start in epoch ms: from the UTC field when present, else by converting Eastern time. */
  startMs(row) {
    const utc = asString(row[PJM_API.item.utc]);
    if (utc) {
      const ms2 = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(utc) ? utc : `${utc}Z`);
      if (!Number.isNaN(ms2)) return ms2;
    }
    const m = LOCAL_DATETIME_RE.exec(asString(row[PJM_API.item.ept]) ?? "");
    if (!m) return null;
    const ms = zonedTimeToUtcMs(PJM_API.timeZone, Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
    return Number.isNaN(ms) ? null : ms;
  }
};

// server/market/providers/seeded.ts
var SeededProvider = class {
  id = "seeded";
  seed;
  constructor(seed) {
    this.seed = seed;
  }
  async getRetailRate(region, sector) {
    return seededRetail(this.seed(), this.region(region.id), sector);
  }
  async getWholesalePrice(region) {
    return seededWholesale(this.seed(), this.region(region.id));
  }
  async getCommodity(symbol) {
    const commodity = findCommodity(this.seed(), symbol);
    if (!commodity) throw new ProviderUnavailable(this.id, "unsupported", "unknown commodity symbol");
    return seededCommodity(this.seed(), commodity);
  }
  async getGridMix(region) {
    return seededGridMix(this.seed(), this.region(region.id));
  }
  async getHistory(req) {
    try {
      return seededHistory(this.seed(), req);
    } catch (err) {
      if (err instanceof RangeError) throw new ProviderUnavailable(this.id, "unsupported", "unknown region or commodity symbol");
      throw err;
    }
  }
  /** Not part of MarketDataProvider: demand charges have no live source, so only the seed serves them. */
  demandCharge(region) {
    return seededDemandCharge(this.seed(), this.region(region.id));
  }
  region(id) {
    const region = findRegion(this.seed(), id);
    if (!region) throw new ProviderUnavailable(this.id, "unsupported", "unknown region");
    return region;
  }
};

// server/market/seedData.ts
var memo;
function setSeedData(regions, commodities) {
  memo = parseSeedData(regions, commodities);
}
function readJson(file) {
  const proc = globalThis.process;
  const fs = proc?.getBuiltinModule?.("node:fs");
  if (!proc || !fs) throw new Error("Seed data was not provided and no file system is available.");
  return JSON.parse(fs.readFileSync(`${proc.cwd()}/data/${file}`, "utf8"));
}
function loadSeedData() {
  memo ??= parseSeedData(readJson("regions.json"), readJson("commodities.json"));
  return memo;
}

// server/market/context.ts
var ENV_NAMES = [
  EIA_API.keyEnv,
  FRED_API.keyEnv,
  PJM_API.keyEnv,
  ERCOT_API.subscriptionKeyEnv,
  ERCOT_API.usernameEnv,
  ERCOT_API.passwordEnv
];
var built = /* @__PURE__ */ new WeakMap();
function read(env, name) {
  const value = env[name]?.trim();
  return value ? value : void 0;
}
function build(env, deps) {
  const now = deps.now ?? Date.now;
  const seed = deps.seed ?? loadSeedData;
  const providerDeps = {
    // Looked up per call so a fetch replaced after start-up (instrumentation, tests) is honoured.
    fetch: deps.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    now,
    timeoutMs: deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    seed
  };
  const eiaKey = read(env, EIA_API.keyEnv);
  const fredKey = read(env, FRED_API.keyEnv);
  const pjmKey = read(env, PJM_API.keyEnv);
  const ercot = {
    subscriptionKey: read(env, ERCOT_API.subscriptionKeyEnv),
    username: read(env, ERCOT_API.usernameEnv),
    password: read(env, ERCOT_API.passwordEnv)
  };
  const live = [
    new EIAProvider(providerDeps, eiaKey),
    new FredProvider(providerDeps, fredKey),
    new CaisoProvider(providerDeps),
    new VastProvider(providerDeps),
    new ErcotProvider(providerDeps, ercot),
    // Keyless fallback for Texas when the ERCOT Public API keys are not set.
    new ErcotPublicProvider(providerDeps),
    new PjmProvider(providerDeps, pjmKey)
  ];
  const seeded2 = new SeededProvider(seed);
  const cache3 = new TtlCache(now);
  const chain = new MarketChain({ live, seeded: seeded2, cache: cache3, now, timeoutMs: providerDeps.timeoutMs });
  const secrets = [eiaKey, fredKey, pjmKey, ercot.subscriptionKey, ercot.username, ercot.password].filter((s) => typeof s === "string" && s.length >= 6).sort((a, b) => b.length - a.length);
  const status = (ok) => ok ? "configured" : "missing-key";
  return {
    chain,
    seeded: seeded2,
    cache: cache3,
    seed,
    now,
    status: {
      eia: status(Boolean(eiaKey)),
      fred: status(Boolean(fredKey)),
      ercot: status(Boolean(ercot.subscriptionKey && ercot.username && ercot.password)),
      pjm: status(Boolean(pjmKey)),
      caiso: "no-key-needed",
      vast: "no-key-needed"
    },
    redact: (text) => secrets.reduce((out, secret) => out.split(secret).join("[redacted]"), text)
  };
}
function getContext(env, deps = {}) {
  const fingerprint = ENV_NAMES.map((name) => read(env, name));
  const existing = built.get(env);
  if (existing && existing.deps.fetch === deps.fetch && existing.deps.now === deps.now && existing.deps.timeoutMs === deps.timeoutMs && existing.deps.seed === deps.seed && existing.fingerprint.every((value, i) => value === fingerprint[i])) {
    return existing.context;
  }
  const context = build(env, deps);
  built.set(env, { context, fingerprint, deps: { ...deps } });
  return context;
}

// server/market/handler.ts
var ROUTES = ["health", "retail", "wholesale", "commodity", "gridmix", "history", "snapshot", "ratecard", "hazards", "conditions", "gpus"];
var DISCLAIMER = "Educational simulation. Not financial advice.";
var NO_STORE = "no-store";
var DEGRADED_S_MAXAGE = 60;
function cacheControl(ttlSeconds, degraded) {
  const ttl = degraded ? Math.min(ttlSeconds, DEGRADED_S_MAXAGE) : ttlSeconds;
  return `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`;
}
function json(status, body, cache3, redact = (t) => t, extra) {
  return new Response(redact(JSON.stringify(body)), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": cache3,
      ...extra
    }
  });
}
var BadRequest = class extends Error {
};
function routeOf(url) {
  const fromPath = /^\/api\/market(?:\/(.*))?$/.exec(url.pathname)?.[1] ?? "";
  const raw = fromPath.replace(/^\/+|\/+$/g, "") || (url.searchParams.get("route") ?? "");
  return raw.replace(/^\/+|\/+$/g, "").toLowerCase();
}
function regionParam(seed, url, name = "region") {
  const region = findRegion(seed, url.searchParams.get(name) ?? "");
  if (!region) throw new BadRequest(`Unknown or missing ${name}. Valid region ids: ${seed.regions.map((r) => r.id).join(", ")}`);
  return region;
}
function symbolParam(seed, url, name = "symbol") {
  const commodity = findCommodity(seed, url.searchParams.get(name) ?? "");
  if (!commodity) throw new BadRequest(`Unknown or missing ${name}. Valid commodity symbols: ${seed.commodities.map((c) => c.symbol).join(", ")}`);
  return commodity.symbol;
}
function sectorParam(url) {
  const sector = url.searchParams.get("sector") || "industrial";
  if (sector !== "industrial" && sector !== "commercial") throw new BadRequest("sector must be industrial or commercial");
  return sector;
}
function daysParam(url) {
  const raw = url.searchParams.get("days");
  if (raw === null || raw === "") return 365;
  if (!/^\d{1,6}$/.test(raw) || Number(raw) < 1) throw new BadRequest("days must be a whole number from 1 to 365");
  return Math.min(365, Number(raw));
}
var anyDegraded = (results) => results.some((r) => r.degraded);
async function snapshot(ctx, seed, region) {
  const { chain } = ctx;
  const symbols = seed.commodities.map((c) => c.symbol);
  const [retailIndustrial, retailCommercial, wholesale, gridMix, spot, wholesaleHistory, retailHistory, commodityHistory] = await Promise.all([
    chain.retail(region, "industrial"),
    chain.retail(region, "commercial"),
    chain.wholesale(region),
    chain.gridMix(region),
    Promise.all(symbols.map((s) => chain.commodity(s))),
    chain.history({ kind: "wholesale", id: region.id, days: 365 }),
    chain.history({ kind: "retail", id: region.id, sector: "industrial", days: 365 }),
    Promise.all(symbols.map((s) => chain.history({ kind: "commodity", id: s, days: 365 })))
  ]);
  const commodities = {};
  const history = {
    wholesale: wholesaleHistory.point,
    retailIndustrial: retailHistory.point
  };
  symbols.forEach((symbol, i) => {
    commodities[symbol] = spot[i].point;
    history[symbol] = commodityHistory[i].point;
  });
  const body = assembleSnapshot({
    regionId: region.id,
    fetchedAt: new Date(ctx.now()).toISOString(),
    retailIndustrial: retailIndustrial.point,
    retailCommercial: retailCommercial.point,
    wholesale: wholesale.point,
    gridMix: gridMix.point,
    commodities,
    history
  });
  const degraded = anyDegraded([retailIndustrial, retailCommercial, wholesale, gridMix, wholesaleHistory, retailHistory, ...spot, ...commodityHistory]);
  return json(200, body, cacheControl(TTL_SECONDS.wholesale, degraded), ctx.redact);
}
async function ratecard(ctx, region) {
  const { chain } = ctx;
  const [retailIndustrial, retailCommercial, wholesale, gridMix, wholesaleHistory, retailHistory] = await Promise.all([
    chain.retail(region, "industrial"),
    chain.retail(region, "commercial"),
    chain.wholesale(region),
    chain.gridMix(region),
    chain.history({ kind: "wholesale", id: region.id, days: 365 }),
    chain.history({ kind: "retail", id: region.id, sector: "industrial", days: 365 })
  ]);
  const body = {
    region: { id: region.id, name: region.name, state: region.state, utility: region.utility, iso: region.iso, hubLabel: region.hubLabel },
    retailIndustrial: retailIndustrial.point,
    retailCommercial: retailCommercial.point,
    wholesale: wholesale.point,
    gridMix: gridMix.point,
    carbonIntensity: carbonIntensityOf(gridMix.point),
    trends: { wholesale: trendsOf(wholesaleHistory.point.value), retailIndustrial: trendsOf(retailHistory.point.value) },
    capacityMarket: region.capacityMarket,
    demandChargeUsdKwMonth: ctx.seeded.demandCharge(region),
    disclaimer: DISCLAIMER
  };
  const degraded = anyDegraded([retailIndustrial, retailCommercial, wholesale, gridMix, wholesaleHistory, retailHistory]);
  return json(200, body, cacheControl(TTL_SECONDS.wholesale, degraded), ctx.redact);
}
async function route(name, url, ctx, env = {}) {
  const one = (result, ttl) => json(200, result.point, cacheControl(ttl, result.degraded), ctx.redact);
  switch (name) {
    case "health":
      return json(200, { ok: true, time: new Date(ctx.now()).toISOString(), providers: ctx.status, cache: { entries: ctx.cache.size } }, NO_STORE);
    case "retail":
      return one(await ctx.chain.retail(regionParam(ctx.seed(), url), sectorParam(url)), TTL_SECONDS.retail);
    case "wholesale":
      return one(await ctx.chain.wholesale(regionParam(ctx.seed(), url)), TTL_SECONDS.wholesale);
    case "commodity":
      return one(await ctx.chain.commodity(symbolParam(ctx.seed(), url)), TTL_SECONDS.commodity);
    case "gridmix":
      return one(await ctx.chain.gridMix(regionParam(ctx.seed(), url)), TTL_SECONDS.gridmix);
    case "history": {
      const kind = url.searchParams.get("kind");
      if (kind !== "retail" && kind !== "wholesale" && kind !== "commodity") throw new BadRequest("kind must be retail, wholesale or commodity");
      const seed = ctx.seed();
      const req = {
        kind,
        id: kind === "commodity" ? symbolParam(seed, url, "id") : regionParam(seed, url, "id").id,
        days: daysParam(url)
      };
      if (kind === "retail") req.sector = sectorParam(url);
      return one(await ctx.chain.history(req), TTL_SECONDS.history);
    }
    case "snapshot":
      return snapshot(ctx, ctx.seed(), regionParam(ctx.seed(), url));
    case "ratecard":
      return ratecard(ctx, regionParam(ctx.seed(), url));
    case "gpus": {
      const board = await getGpuBoard((input, init) => globalThis.fetch(input, init), ctx.now);
      return json(200, board, cacheControl(1200, !board.isLive), ctx.redact);
    }
    case "conditions": {
      const lat = Number(url.searchParams.get("lat"));
      const lon = Number(url.searchParams.get("lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 15 || lat > 72 || lon < -180 || lon > -60) throw new BadRequest("lat and lon must be a US location");
      const c = await getConditions(lat, lon, env["EIA_API_KEY"]?.trim() || void 0, (input, init) => globalThis.fetch(input, init), ctx.now);
      return json(200, c, cacheControl(1800, !c.isLive), ctx.redact);
    }
    case "hazards": {
      const lat = Number(url.searchParams.get("lat"));
      const lon = Number(url.searchParams.get("lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 15 || lat > 72 || lon < -180 || lon > -60) throw new BadRequest("lat and lon must be a US location");
      const report = await getHazards(lat, lon, (input, init) => globalThis.fetch(input, init), ctx.now);
      return json(200, report, cacheControl(900, !report.isLive), ctx.redact);
    }
    default:
      return json(404, { error: `Unknown route. Available under /api/market/: ${ROUTES.join(", ")}` }, NO_STORE);
  }
}
async function handleMarketRequest(request2, env, deps) {
  if (request2.method !== "GET") return json(405, { error: "Method not allowed: use GET" }, NO_STORE, void 0, { allow: "GET" });
  try {
    const url = new URL(request2.url);
    return await route(routeOf(url), url, getContext(env, deps), env);
  } catch (err) {
    if (err instanceof BadRequest) return json(400, { error: err.message }, NO_STORE);
    console.error(`[market] unexpected ${err instanceof Error ? err.name : typeof err} while handling a request`);
    return json(500, { error: "Market data service error" }, NO_STORE);
  }
}

// server/edge-entry.ts
setSeedData(regions_default, commodities_default);
Deno.serve((request2) => {
  const url = new URL(request2.url);
  const at = url.pathname.indexOf("/api/market");
  url.pathname = at >= 0 ? url.pathname.slice(at) : "/api/market";
  if (request2.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "GET, OPTIONS" } });
  }
  return handleMarketRequest(new Request(url, { method: request2.method, headers: request2.headers }), Deno.env.toObject());
});
