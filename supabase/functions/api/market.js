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
      caisoRtNode: "ELAP_AZPS-APND",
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
      caisoRtNode: "ELAP_PACW-APND",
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
      caisoRtNode: "ELAP_NEVP-APND",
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
      caisoRtNode: "ELAP_PSEI-APND",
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
    rtNode: asString(x["caisoRtNode"]) ?? void 0,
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
  { id: "B300", label: "NVIDIA B300", tier: "frontier" },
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

// data/codex.json
var codex_default = {
  _meta: {
    status: "EDUCATIONAL, SIMPLIFIED",
    note: "Written for teaching. Figures are approximate values taken from memory of the public sources listed in docs/SOURCES.md; they were not link-checked or refreshed when this file was built. Every claim either cites source ids from that file or is marked simplified (a teaching simplification, an arithmetic example or a game rule). The inGame text reflects the game data and simulation code as of the updated date and must be re-checked when mechanics change. Not financial, legal or engineering advice.",
    updated: "2026-12-15"
  },
  entries: [
    {
      id: "coal",
      category: "technology",
      title: "Coal power",
      summary: "Burns coal to make steam for a turbine. Dependable and well understood, but it has the highest CO2 per MWh of the major sources.",
      body: [
        "A coal plant burns crushed coal to boil water. The steam spins a turbine connected to a generator. Coal can be piled up at the plant, so operators can run it when they choose. That makes it dispatchable, meaning its output can be turned up or down on request.",
        "Coal made about half of US electricity in the early 2000s. In recent years its share has been roughly one-sixth, as cheaper natural gas, wind and solar took its place and older plants retired.",
        "Burning coal releases roughly 1 tCO2 (one metric ton of carbon dioxide) for every MWh, the most of any major source. It also releases sulfur dioxide, nitrogen oxides, soot and mercury, which plants limit with scrubbers and filters. The ash left behind must be stored safely."
      ],
      strengths: [
        "Dispatchable: output can follow instructions",
        "Fuel can be stockpiled at the plant",
        "Mature technology with a long operating record"
      ],
      limits: [
        "Highest CO2 per MWh of the major sources",
        "Air pollutants and coal ash need costly controls",
        "Slower to start and change output than gas turbines",
        "Running cost depends on coal prices and any carbon price"
      ],
      inGame: "A coal plant is dispatchable and burns coal bought on the commodity market. It has the highest emission rate and local pollution of any plant in the game, so it costs the most in carbon credits and pushes the Global Footprint up fastest. All coal plants share one set of teaching values.",
      claims: [
        {
          text: "Coal's share of US electricity generation fell from about half in the early 2000s to roughly one-sixth in recent years.",
          sources: [
            "eia-ee-electricity",
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "A coal plant emits roughly 1 tCO2 per MWh at the plant, the highest rate of the major generation sources.",
          sources: [
            "eia-faq"
          ],
          simplified: false
        },
        {
          text: "Coal plants emit sulfur dioxide, nitrogen oxides, particulates and mercury, and they produce ash that must be managed.",
          sources: [
            "eia-ee-coal",
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "Coal plants generally start up and change output more slowly than gas turbines.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "gas",
        "ccs",
        "carbon-intensity",
        "merit-order",
        "dispatchability"
      ]
    },
    {
      id: "gas",
      category: "technology",
      title: "Natural gas power",
      summary: "Burns natural gas in turbines. Flexible and the largest US power source, with roughly half the CO2 of coal per MWh at the plant.",
      body: [
        "Gas plants burn natural gas, which is mostly methane. A simple-cycle plant, often called a peaker, is a turbine much like a jet engine that can start in minutes. A combined-cycle plant adds a second step: the hot exhaust makes steam for another turbine, so more electricity comes from the same fuel.",
        "Natural gas is the largest source of US electricity, making roughly two-fifths of the total in recent years. Because gas plants can change output quickly, grid operators use them to follow demand and to fill in when wind and solar output drops.",
        "At the plant, gas power emits roughly 0.4 to 0.5 tCO2 (metric tons of carbon dioxide) per MWh, about half as much as coal or a bit less. Gas arrives by pipeline, so plants depend on fuel delivery and on gas prices, and both can be strained in extreme cold. Methane that leaks from wells and pipelines adds to the climate impact."
      ],
      strengths: [
        "Dispatchable, and quick to start and change output",
        "Roughly half the CO2 of coal per MWh at the plant",
        "Much less sulfur dioxide and soot than coal",
        "Costs less to build than most other dispatchable plants"
      ],
      limits: [
        "Still a large source of CO2, plus nitrogen oxides",
        "Running cost follows the natural gas price",
        "Depends on pipelines that can be strained in extreme cold",
        "Methane leaks before the plant add to its climate impact"
      ],
      inGame: "The game has two gas plants: an efficient combined-cycle plant and a peaker that is cheap to build but costly to run. Both burn gas bought at the market price, and a winter storm event can knock gas plants offline while the gas price spikes. Pipelines are not modeled.",
      claims: [
        {
          text: "Natural gas is the largest source of US electricity generation, at roughly two-fifths of the total in recent years.",
          sources: [
            "eia-ee-electricity",
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "Gas-fired generation emits roughly 0.4 to 0.5 tCO2 per MWh at the plant, about half the rate of coal or a bit less.",
          sources: [
            "eia-faq"
          ],
          simplified: false
        },
        {
          text: "Combined-cycle plants use exhaust heat to make steam for a second turbine, so they get more electricity from the same fuel than simple-cycle turbines.",
          sources: [
            "eia-ee-electricity",
            "eia-ee-natural-gas"
          ],
          simplified: false
        },
        {
          text: "Burning natural gas produces much less sulfur dioxide and particulate pollution than burning coal, but methane leaks in production and delivery add greenhouse gas emissions.",
          sources: [
            "eia-ee-natural-gas"
          ],
          simplified: false
        },
        {
          text: "Natural gas fuel supply problems contributed to power plant outages during the February 2021 cold wave in Texas.",
          sources: [
            "ferc-nerc-winter-storm-uri"
          ],
          simplified: false
        },
        {
          text: "A gas combined-cycle plant has a lower capital cost per kW than coal, nuclear and most other dispatchable plant types.",
          sources: [
            "nrel-atb"
          ],
          simplified: false
        }
      ],
      related: [
        "coal",
        "merit-order",
        "commodities",
        "ccs",
        "dispatchability"
      ]
    },
    {
      id: "solar",
      category: "technology",
      title: "Solar photovoltaics",
      summary: "Panels turn sunlight straight into electricity. No fuel and low running cost, but output follows the sun and the weather.",
      body: [
        "Solar photovoltaic (PV) panels are made of cells that produce an electric current when light hits them. The panel itself has no moving parts. Large solar farms often mount panels on trackers that tilt to follow the sun across the sky.",
        "Sunlight is free, so a solar farm has no fuel cost and very low running cost. Building one has become much cheaper over the past decade, and in recent years solar has been the largest share of new US generating capacity. The catch is timing: output peaks around midday, drops in cloudy weather and falls to zero at night.",
        "Capacity factor is the share of its maximum possible output that a plant really delivers over a year. Large (utility-scale) US solar farms average close to 25 percent, lower in cloudy regions and higher in the Southwest. A solar farm needs roughly 5 to 10 acres per MW. A grid with lots of solar needs storage, transmission, backup plants or flexible demand to cover the evening."
      ],
      strengths: [
        "No fuel cost and no emissions while running",
        "Quick to build, from rooftops to large farms",
        "Among the lowest-cost new sources per MWh in sunny areas",
        "Uses almost no water to operate"
      ],
      limits: [
        "No output at night, and less in clouds and winter",
        "Low capacity factor, so more MW are needed for the same MWh",
        "Needs storage, transmission or backup for evening demand",
        "Large projects need a lot of land"
      ],
      inGame: "A solar farm produces only in daylight, following a simplified hourly curve scaled by the parcel's solar rating and the season. It has no fuel cost or emissions and counts as clean-energy investment. Output beyond what your grid connection can carry is curtailed.",
      claims: [
        {
          text: "US utility-scale solar PV has an average capacity factor close to 25 percent, varying with location.",
          sources: [
            "eia-epm",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Utility-scale solar PV uses on the order of 5 to 10 acres per MW of capacity.",
          sources: [
            "nrel-land-use-solar"
          ],
          simplified: false
        },
        {
          text: "Solar PV has no fuel cost, and the cost of building it has fallen steeply over the past decade.",
          sources: [
            "nrel-atb",
            "lbnl-market-reports"
          ],
          simplified: false
        },
        {
          text: "In recent years solar has made up the largest share of new US generating capacity.",
          sources: [
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "New utility-scale solar is among the lowest-cost sources per MWh in many US regions, before counting the cost of balancing its variable output.",
          sources: [
            "eia-aeo-lcoe",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Solar output falls to zero at night, so grids with a lot of solar need storage or other flexible resources in the evening.",
          sources: [
            "nrel-duck-chart",
            "caiso-learning"
          ],
          simplified: false
        },
        {
          text: "Solar PV consumes little or no water in operation.",
          sources: [
            "nrel-water-factors"
          ],
          simplified: false
        }
      ],
      related: [
        "duck-curve",
        "batteries",
        "capacity-factor",
        "curtailment",
        "land-use"
      ]
    },
    {
      id: "wind",
      category: "technology",
      title: "Wind power",
      summary: "Turbines turn moving air into electricity. No fuel and low running cost, but output rises and falls with the wind.",
      body: [
        "A wind turbine's blades turn a shaft connected to a generator at the top of a tall tower. Winds are stronger and steadier higher up, which is why modern turbines are so tall. Wind farms can be on land (onshore) or in the ocean (offshore).",
        "Wind makes roughly a tenth of US electricity, much of it in the Great Plains and Midwest, and Texas produces the most of any state. The US wind fleet's capacity factor (actual output as a share of the maximum possible) averages about 35 percent, and newer turbines in the windiest places often top 40 percent.",
        "Wind has no fuel cost, but operators cannot choose when it blows. Output can swing within hours and stay low for days. Forecasts help, and so do storage, backup plants, flexible demand and transmission lines that link windy regions to cities. Turbines are spaced far apart, so only a small part of a wind farm's land is taken up. The rest can still be farmed or grazed."
      ],
      strengths: [
        "No fuel cost and no emissions while running",
        "Among the lowest-cost new sources per MWh in windy regions",
        "Often produces at night and in winter, when solar does not",
        "Land between turbines can still be farmed or grazed"
      ],
      limits: [
        "Variable output that can stay low for days",
        "Best sites are often far from cities, so new lines are needed",
        "Wildlife, noise and views affect where turbines can go",
        "Offshore wind costs much more to build than onshore"
      ],
      inGame: "A wind farm's output follows a simplified weather model scaled by the parcel's wind rating, so it changes from hour to hour and day to day. It has no fuel cost or emissions and counts as clean-energy investment. Individual turbines and wildlife effects are not modeled.",
      claims: [
        {
          text: "Wind supplies roughly a tenth of US electricity, and Texas generates more wind power than any other state.",
          sources: [
            "eia-ee-wind",
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "The US wind fleet's average capacity factor is about 35 percent, and newer projects in the windiest regions exceed 40 percent.",
          sources: [
            "eia-epm",
            "lbnl-market-reports"
          ],
          simplified: false
        },
        {
          text: "Turbines, roads and equipment directly occupy only a small percentage of a wind farm's total area, leaving most of it usable for farming or grazing.",
          sources: [
            "nrel-land-use-wind"
          ],
          simplified: false
        },
        {
          text: "New land-based wind is among the lowest-cost sources per MWh in windy US regions, before counting the cost of balancing its variable output.",
          sources: [
            "eia-aeo-lcoe",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Wind turbines can harm birds and bats and raise noise and visual concerns that affect siting.",
          sources: [
            "eia-ee-wind"
          ],
          simplified: false
        },
        {
          text: "Offshore wind has a much higher capital cost per kW than land-based wind.",
          sources: [
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "In many regions wind tends to be stronger at night and in cooler months, which partly complements solar.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "transmission",
        "capacity-factor",
        "curtailment",
        "land-use",
        "solar"
      ]
    },
    {
      id: "hydro",
      category: "technology",
      title: "Hydropower",
      summary: "Falling or flowing water spins turbines. Flexible and long-lived, but it depends on rain, snow and suitable rivers.",
      body: [
        "A hydropower plant sends water from a river or reservoir through turbines. The more water and the greater the drop, the more power. Plants with reservoirs can hold water back and release it when electricity is needed most, so they can raise or lower output within minutes.",
        "Hydropower makes roughly 6 percent of US electricity, with the most in the Pacific Northwest. Many US plants were built more than 50 years ago and are still running, and they cost little to operate.",
        "Output depends on rain and snowmelt, so a drought year can cut generation sharply. Dams also change rivers: they block fish, flood land and alter water flow. Most hydropower projects not owned by the federal government need a license from FERC, the federal energy regulator. Few sites for large new dams remain in the US, so growth is expected mainly from upgrades and from adding turbines to dams that have none."
      ],
      strengths: [
        "Flexible: can start and change output quickly",
        "Very long plant life and low running cost",
        "Very low emissions while running",
        "Reservoirs store water to use when power is needed"
      ],
      limits: [
        "Output falls in drought years",
        "Few sites left for large new dams in the US",
        "Dams affect fish, river flow and nearby land",
        "Licensing a dam is a long process"
      ],
      inGame: "The game's hydro plant is a run-of-river unit that needs a river parcel and takes a long time to permit. Its output follows the season and is cut sharply by the drought event. Fish passage and reservoir management are not modeled.",
      claims: [
        {
          text: "Hydropower supplies roughly 6 percent of US electricity, with the largest share generated in the Pacific Northwest.",
          sources: [
            "eia-ee-hydropower",
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "Hydropower plants with reservoirs can change output quickly to follow demand.",
          sources: [
            "eia-ee-hydropower",
            "doe-wpto-hydro"
          ],
          simplified: false
        },
        {
          text: "Hydropower output varies from year to year with precipitation and falls in drought years.",
          sources: [
            "eia-ee-hydropower",
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "Many US hydropower plants are more than 50 years old.",
          sources: [
            "eia-today-in-energy",
            "doe-wpto-hydro"
          ],
          simplified: false
        },
        {
          text: "Dams can block fish migration and change river flows and habitats.",
          sources: [
            "eia-ee-hydropower"
          ],
          simplified: false
        },
        {
          text: "FERC licenses non-federal hydropower projects.",
          sources: [
            "ferc-hydropower"
          ],
          simplified: false
        },
        {
          text: "Most expected growth in US hydropower comes from upgrading existing plants and adding generation to dams that have none, not from large new dams.",
          sources: [
            "doe-wpto-hydro"
          ],
          simplified: false
        }
      ],
      related: [
        "pumped-hydro",
        "water-use",
        "licensing",
        "dispatchability"
      ]
    },
    {
      id: "geothermal",
      category: "technology",
      title: "Geothermal power",
      summary: "Uses heat from deep underground to make steam for turbines. Steady around the clock, but good sites are limited and drilling is risky.",
      body: [
        "Geothermal plants tap hot water or steam from underground. Wells bring the hot fluid up, it drives a turbine, and the cooled water is pumped back down. A conventional plant needs three things in one place: heat, water and rock with cracks that water can flow through. This natural combination is called a hydrothermal resource.",
        "In the US, good hydrothermal resources are concentrated in the West, where heat flow is higher and hot rock lies closer to the surface. Geothermal power plants operate in California, Nevada, Utah, Oregon, Idaho, New Mexico and Hawaii. Together they make less than 1 percent of US electricity.",
        "A geothermal plant runs day and night in any weather, so it is a steady, around-the-clock (baseload) source with low emissions. Its capacity factor, the share of full-power output it really delivers over a year, is typically around 70 percent or higher. The hard part is finding the resource. Exploration wells can cost millions of dollars each and can miss, and drilling is a large share of the upfront cost."
      ],
      strengths: [
        "Steady output day and night, in any weather",
        "High capacity factor",
        "Low emissions and a small land footprint",
        "The heat can also warm buildings and industry directly"
      ],
      limits: [
        "Good conventional resources are mostly in the western US",
        "Exploration wells can miss, and drilling is costly up front",
        "Output can decline if the reservoir is not managed well",
        "Some sites release gases such as hydrogen sulfide"
      ],
      inGame: "A geothermal plant needs a parcel with high heat flow, and its first wells can come up dry, which loses part of the project cost. Once running it produces steadily around the clock with a very low emission rate. Reservoir decline is not modeled.",
      claims: [
        {
          text: "US geothermal power plants operate in California, Nevada, Utah, Oregon, Idaho, New Mexico and Hawaii.",
          sources: [
            "eia-ee-geothermal"
          ],
          simplified: false
        },
        {
          text: "Geothermal supplies less than 1 percent of US electricity.",
          sources: [
            "eia-ee-geothermal",
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "Identified moderate- and high-temperature hydrothermal resources in the US are concentrated in the western states.",
          sources: [
            "usgs-geothermal-assessment"
          ],
          simplified: false
        },
        {
          text: "Geothermal plants can run around the clock, with capacity factors typically around 70 percent or higher.",
          sources: [
            "eia-epm",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Exploration and drilling are a major share of geothermal project cost, wells can cost millions of dollars each, and a well may not find a usable resource.",
          sources: [
            "doe-gto-geovision"
          ],
          simplified: false
        },
        {
          text: "Geothermal power plants have low emissions but can release small amounts of hydrogen sulfide and CO2 from underground fluids.",
          sources: [
            "eia-ee-geothermal"
          ],
          simplified: false
        },
        {
          text: "Geothermal reservoirs can lose pressure or cool over time if fluid is not managed and reinjected.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "heat-flow",
        "drilling-risk",
        "egs",
        "geothermal-direct-use",
        "baseload"
      ]
    },
    {
      id: "egs",
      category: "technology",
      title: "Enhanced geothermal systems (EGS)",
      summary: "Engineers create cracks in hot, dry rock so water can circulate and carry heat up. Could widen where geothermal works; still emerging.",
      body: [
        "Hot rock exists almost everywhere if you drill deep enough. But most of it lacks the natural water and cracks that a conventional geothermal plant needs. An enhanced geothermal system, or EGS, adds the missing pieces. Engineers drill into hot rock and pump in water under pressure to open small cracks. This creates permeability, meaning pathways that fluid can move through.",
        "Water is then sent down one well, heats up as it passes through the cracked rock and returns up another well to drive a turbine. Newer projects borrow tools from the oil and gas industry, such as horizontal drilling. If it works at scale, EGS could bring steady geothermal power to many more places than today's western hot spots.",
        "EGS is still an emerging technology. A US Department of Energy field laboratory in Utah and a small number of pilot and early commercial projects are testing it. Costs are high today, and long-term performance is not yet proven. Injecting water can also trigger small earthquakes, so sites need careful monitoring."
      ],
      strengths: [
        "Could make geothermal possible far beyond natural hot spots",
        "Would give steady, low-emission power around the clock",
        "Builds on drilling tools and skills from oil and gas"
      ],
      limits: [
        "Emerging: few projects and a short operating record",
        "Deep drilling is expensive, and costs at scale are uncertain",
        "Injection can cause small earthquakes that must be monitored",
        "Needs a water supply to fill and maintain the system"
      ],
      inGame: "Researching enhanced geothermal systems lets you build geothermal plants on parcels with only moderate heat flow, at a higher cost. Drilling risk still applies. Earthquake monitoring and water needs are folded into that extra cost.",
      claims: [
        {
          text: "EGS creates or improves permeability in hot rock that lacks enough natural fluid flow, by injecting water under controlled pressure.",
          sources: [
            "doe-gto-egs"
          ],
          simplified: false
        },
        {
          text: "DOE funds an EGS field laboratory in Utah (FORGE) to test and improve the technology.",
          sources: [
            "doe-gto-egs"
          ],
          simplified: false
        },
        {
          text: "EGS is not yet widely deployed commercially, and its costs and long-term performance are still being demonstrated.",
          sources: [
            "doe-gto-egs",
            "doe-gto-geovision",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "DOE analysis finds that EGS could greatly expand where and how much geothermal power the US can produce if costs fall.",
          sources: [
            "doe-gto-geovision"
          ],
          simplified: false
        },
        {
          text: "Fluid injection for EGS can induce seismic activity, which projects manage with monitoring.",
          sources: [
            "doe-gto-egs"
          ],
          simplified: false
        },
        {
          text: "An EGS reservoir needs water to fill it and to make up for losses underground.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "geothermal",
        "heat-flow",
        "drilling-risk"
      ]
    },
    {
      id: "geothermal-direct-use",
      category: "technology",
      title: "Geothermal direct use and ground cooling",
      summary: "Using underground heat, or the ground's steady temperature, directly for heating and cooling instead of making electricity.",
      body: [
        "Not all geothermal energy becomes electricity. Warm water from underground can be piped straight to buildings, greenhouses, fish farms and factories. A network that heats many buildings from one source is called district heating. Boise, Idaho, has heated buildings this way since the 1890s.",
        "A second approach uses the shallow ground, which stays at a nearly constant temperature all year. A ground-source heat pump moves heat from the ground into a building in winter and from the building into the ground in summer. It runs on electricity but needs much less than ordinary heating and cooling equipment.",
        "This matters for data centers, which must remove heat from computers every hour of the year. Ground loops, underground water and stored cold can take over part of the cooling job and cut the electricity and water that cooling needs. Results depend on local geology, and the ground can slowly warm if more heat is put in than taken out."
      ],
      strengths: [
        "Uses heat directly, avoiding the losses of making electricity",
        "Ground-source heat pumps can work in most of the country",
        "Can cut the electricity and water used for cooling"
      ],
      limits: [
        "Heat cannot travel far, so users must be near the source",
        "Wells or buried pipe loops add upfront cost",
        "Results depend on local geology and balanced heat flow"
      ],
      inGame: "Researching geothermal direct use unlocks a geothermal cooling loop for data halls on parcels with some heat flow. It cools with very little electricity and no water, which lowers your PUE. The game treats it as one simple building, not a full heat calculation.",
      claims: [
        {
          text: "Geothermal hot water is used directly for district heating, greenhouses, fish farming and industrial processes.",
          sources: [
            "eia-ee-geothermal",
            "doe-gto"
          ],
          simplified: false
        },
        {
          text: "Boise, Idaho, has used geothermal district heating since the 1890s.",
          sources: [
            "doe-gto"
          ],
          simplified: false
        },
        {
          text: "Ground-source (geothermal) heat pumps use the nearly constant temperature of the shallow ground to heat and cool buildings efficiently and can be used in most of the US.",
          sources: [
            "eia-ee-geothermal",
            "doe-gto"
          ],
          simplified: false
        },
        {
          text: "Ground loops, groundwater and underground cold storage can reduce the electricity and water a data center uses for cooling; how much depends on site geology and design.",
          sources: [],
          simplified: true
        },
        {
          text: "The ground around a cooling loop can warm over the years if more heat is rejected into it than is removed.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "geothermal",
        "heat-flow",
        "data-center",
        "pue"
      ]
    },
    {
      id: "nuclear",
      category: "technology",
      title: "Nuclear power",
      summary: "Splits uranium atoms to make heat and steam. Runs almost nonstop with very low emissions, but is costly and slow to build.",
      body: [
        "A nuclear reactor splits uranium atoms in a process called fission. Fission releases heat, the heat makes steam, and the steam spins a turbine. Nothing is burned, so the plant releases no CO2 while running. The US has more than 90 operating reactors, which make a bit under one-fifth of the country's electricity.",
        "Reactors run at full power nearly all the time and stop mainly to refuel, about every 18 to 24 months. That gives nuclear the highest capacity factor (actual output as a share of the maximum possible) of any source, above 90 percent.",
        "The main limits are cost and time. A reactor is very expensive to build, and licensing and construction take many years. The newest US reactors, Vogtle Units 3 and 4 in Georgia, started up in 2023 and 2024, years late and far over budget. The Nuclear Regulatory Commission (NRC) licenses and inspects every plant.",
        "Owners must also plan for the whole life of the plant: buying uranium fuel, storing used fuel safely, and saving money during operation to take the plant apart at the end, which is called decommissioning."
      ],
      strengths: [
        "Capacity factor above 90 percent, the highest of any source",
        "Very low emissions over its whole life",
        "Steady output in any weather, with months of fuel on site",
        "Small land area for the energy produced"
      ],
      limits: [
        "Very high cost to build, with a record of delays and overruns",
        "Long licensing and construction time",
        "Used fuel needs secure storage for a very long time",
        "Usually runs at steady output instead of following demand"
      ],
      inGame: "A nuclear unit has the longest permitting and construction and the highest cost in the game, then runs steadily with no operating emissions. Permitting time depends on public opinion and on how supportive the region is of nuclear power. Each unit makes used fuel and pays into a decommissioning fund while it runs.",
      claims: [
        {
          text: "US nuclear plants run at an average capacity factor above 90 percent, the highest of any generation source.",
          sources: [
            "eia-epm",
            "eia-ee-nuclear",
            "doe-ne"
          ],
          simplified: false
        },
        {
          text: "Nuclear power supplies a bit under one-fifth of US electricity from more than 90 operating reactors.",
          sources: [
            "eia-ee-nuclear",
            "eia-faq"
          ],
          simplified: false
        },
        {
          text: "Reactors typically shut down to refuel about every 18 to 24 months.",
          sources: [
            "eia-ee-nuclear"
          ],
          simplified: false
        },
        {
          text: "Vogtle Units 3 and 4 in Georgia entered commercial operation in 2023 and 2024, several years later and at much higher cost than first planned.",
          sources: [
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "New nuclear plants have a high capital cost per kW compared with gas, wind and solar plants.",
          sources: [
            "nrel-atb",
            "eia-aeo-lcoe"
          ],
          simplified: false
        },
        {
          text: "The NRC licenses and inspects commercial reactors and requires owners to set aside funds for decommissioning.",
          sources: [
            "nrc-licensing",
            "nrc-decommissioning"
          ],
          simplified: false
        },
        {
          text: "US reactors usually run at steady full output instead of ramping to follow demand, mainly for economic reasons.",
          sources: [],
          simplified: true
        },
        {
          text: "A nuclear plant occupies a small site for the amount of energy it produces; mining and fuel processing take place elsewhere.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "smr",
        "uranium-fuel",
        "nuclear-waste",
        "decommissioning",
        "licensing",
        "safety-culture"
      ]
    },
    {
      id: "smr",
      category: "technology",
      title: "Small modular reactors (SMRs)",
      summary: "Smaller reactors meant to be built largely in factories. Promising on paper; costs and schedules are not yet proven in the US.",
      body: [
        "A small modular reactor, or SMR, is a nuclear reactor much smaller than a traditional one, generally up to about 300 MW per unit. A large reactor is around 1,000 MW. Modular means major parts are meant to be built in a factory and shipped to the site, instead of being built piece by piece outdoors.",
        "Supporters expect several benefits: a smaller first investment, shorter construction, the option to add units over time, and designs that can cool themselves without pumps or outside power. SMRs could fit on old coal plant sites or next to factories and data centers that want steady power.",
        "These benefits are not yet proven in practice. SMRs are mostly not yet deployed in the US. The Nuclear Regulatory Commission (NRC) has approved at least one design and is reviewing others, and first projects are being developed. Smaller reactors lose some economies of scale, so cost per MWh is uncertain and may be high until many identical units are built. Some designs also need a more enriched fuel that is in short supply."
      ],
      strengths: [
        "Smaller upfront investment per unit than a large reactor",
        "Factory-built parts could shorten construction",
        "Many designs can cool themselves without outside power",
        "Steady, low-emission power that could sit near large users"
      ],
      limits: [
        "Little or no commercial operating record in the US so far",
        "Cost per MWh is uncertain and may be high for first units",
        "Still needs NRC licensing, used-fuel storage and security",
        "Some designs need fuel that is in short supply"
      ],
      inGame: "The small modular reactor is unlocked by research. In the game it is smaller and quicker to license and build than a full nuclear unit, but it costs more per MW. The shorter schedule is a game assumption, because real SMRs are not yet proven at scale.",
      claims: [
        {
          text: "SMRs are generally defined as reactors of up to about 300 MW of electric output per unit, compared with around 1,000 MW for a large reactor.",
          sources: [
            "doe-ne-smr",
            "nrc-new-reactors"
          ],
          simplified: false
        },
        {
          text: "SMR designs aim for factory fabrication, passive safety features and the ability to add units over time.",
          sources: [
            "doe-ne-smr"
          ],
          simplified: false
        },
        {
          text: "The NRC has approved at least one SMR design and is reviewing others, but SMRs are not yet deployed at commercial scale in the US.",
          sources: [
            "nrc-new-reactors",
            "doe-ne-smr"
          ],
          simplified: false
        },
        {
          text: "Cost estimates for first SMR projects are uncertain and span a wide range.",
          sources: [
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Some advanced reactor designs need high-assay low-enriched uranium (HALEU), which has limited commercial supply in the US today.",
          sources: [
            "doe-ne"
          ],
          simplified: false
        },
        {
          text: "Smaller reactors give up some economies of scale, which factory production of many identical units is meant to offset.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "nuclear",
        "licensing",
        "uranium-fuel",
        "lcoe",
        "data-center"
      ]
    },
    {
      id: "nuclear-waste",
      category: "technology",
      title: "Used nuclear fuel",
      summary: "Fuel taken out of a reactor stays radioactive for a very long time. In the US it is stored at plant sites in pools and dry casks.",
      body: [
        "After several years in a reactor, fuel can no longer keep the reaction going efficiently and is replaced. This used fuel, also called spent fuel, is solid: ceramic pellets sealed in metal rods. It is very hot and highly radioactive when it comes out.",
        "Used fuel first cools for several years in deep pools of water at the plant. Later it can be moved into dry casks, which are sealed steel containers surrounded by thick concrete or steel and cooled by air. Dry casks have been used in the US since the 1980s. The Nuclear Regulatory Commission (NRC) licenses and inspects both kinds of storage.",
        "The amount is small for the energy produced. All US used fuel so far is roughly 90,000 metric tons, which the US Department of Energy says would cover one football field less than 10 yards deep. But it must be isolated for a very long time, and the US has no permanent underground disposal site in operation. Until one exists, used fuel stays at dozens of sites, including plants that have shut down."
      ],
      strengths: [
        "Small, solid volume for the energy produced",
        "Pool and dry cask storage have a long operating record",
        "Storage is licensed and inspected by the NRC"
      ],
      limits: [
        "Stays hazardous for a very long time",
        "No permanent US disposal site is operating",
        "Storage at many separate sites adds cost and security needs"
      ],
      inGame: "Each reactor makes used fuel for every MWh it produces. The plant's own pool holds a limited amount and dry cask pads add more, and a reactor with no storage left must stop. There is no permanent disposal site in the game.",
      claims: [
        {
          text: "Used fuel is cooled in pools for several years and can then be moved to dry cask storage; the NRC regulates both.",
          sources: [
            "nrc-spent-fuel"
          ],
          simplified: false
        },
        {
          text: "Dry cask storage has been used in the US since the 1980s.",
          sources: [
            "nrc-spent-fuel"
          ],
          simplified: false
        },
        {
          text: "The US has roughly 90,000 metric tons of used commercial nuclear fuel, which DOE describes as enough to cover a football field to a depth of less than 10 yards.",
          sources: [
            "doe-ne"
          ],
          simplified: false
        },
        {
          text: "The US has no operating permanent geologic repository for commercial used fuel, so it is stored at reactor sites around the country, including shut-down plants.",
          sources: [
            "doe-ne",
            "nrc-spent-fuel"
          ],
          simplified: false
        }
      ],
      related: [
        "nuclear",
        "decommissioning",
        "licensing",
        "safety-culture"
      ]
    },
    {
      id: "decommissioning",
      category: "technology",
      title: "Decommissioning",
      summary: "Shutting down a power plant for good, removing equipment and cleaning up the site. Nuclear owners must save for it in advance.",
      body: [
        "Every power plant wears out or stops making economic sense at some point. Decommissioning is the work of shutting it down for good, taking apart the equipment, dealing with any hazardous material and restoring the site.",
        "The rules are strictest for nuclear plants. The Nuclear Regulatory Commission (NRC) requires owners to set money aside during the plant's working life, usually in a trust fund, so cleanup is paid for even if the company runs into trouble. Owners can dismantle the plant right away or seal it and wait while radioactivity fades. Either way, NRC rules expect the work to be finished within 60 years of shutdown.",
        "Decommissioning a reactor typically costs hundreds of millions of dollars or more. Other plants have end-of-life costs too. Coal plants leave ash ponds to close, mines must be restored, and wind and solar farms need old equipment removed and recycled or disposed of. The grid connection often outlasts the plant and can sometimes be reused."
      ],
      strengths: [
        "Nuclear cleanup funds are collected before they are needed",
        "Frees the site for other uses, including new power projects",
        "An old plant's grid connection can sometimes be reused"
      ],
      limits: [
        "Costs are estimated decades ahead and can turn out higher",
        "Closed nuclear sites often still store used fuel",
        "Rules and funding are less uniform for non-nuclear plants"
      ],
      inGame: "While a nuclear unit runs, money is set aside every game day in a decommissioning fund. When you demolish the unit, the fund pays for the cleanup and you pay any shortfall in cash. Other buildings are simply removed for a partial refund.",
      claims: [
        {
          text: "The NRC requires nuclear plant owners to provide financial assurance, such as trust funds, to pay for decommissioning.",
          sources: [
            "nrc-decommissioning"
          ],
          simplified: false
        },
        {
          text: "Owners may dismantle a reactor promptly or place it in safe storage first, and NRC rules call for decommissioning to be completed within 60 years after the plant permanently stops operating.",
          sources: [
            "nrc-decommissioning"
          ],
          simplified: false
        },
        {
          text: "Decommissioning a commercial reactor typically costs on the order of hundreds of millions of dollars or more.",
          sources: [
            "nrc-decommissioning"
          ],
          simplified: false
        },
        {
          text: "Shut-down nuclear plant sites often continue to store used fuel in dry casks.",
          sources: [
            "nrc-spent-fuel"
          ],
          simplified: false
        },
        {
          text: "Non-nuclear plants also have end-of-life costs, such as closing coal ash ponds, restoring mines and removing wind and solar equipment.",
          sources: [],
          simplified: true
        },
        {
          text: "A retired plant's grid connection can sometimes be reused by a new project at the same site.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "nuclear",
        "nuclear-waste",
        "powered-land",
        "licensing"
      ]
    },
    {
      id: "uranium-fuel",
      category: "technology",
      title: "Uranium fuel cycle",
      summary: "The steps that turn mined uranium into reactor fuel: mining, conversion, enrichment and fabrication.",
      body: [
        "Reactor fuel starts as uranium ore. After mining, the ore is milled into a powder called yellowcake. Next comes conversion, which turns the powder into a gas so that it can be enriched.",
        "Natural uranium is less than 1 percent uranium-235, the kind of atom that splits easily. Enrichment raises that share to roughly 3 to 5 percent for today's reactors. Fabrication then presses the uranium into small ceramic pellets and stacks them in long metal rods. One pellet, about the size of a pencil eraser, holds roughly as much energy as a ton of coal.",
        "Fuel is a small part of the cost of nuclear power, so uranium price swings matter less than gas prices do for a gas plant. But the supply chain is narrow. Owners of US reactors buy most of their uranium from other countries, and only a few companies worldwide convert and enrich it. Some advanced reactor designs need more highly enriched fuel that has limited supply today."
      ],
      strengths: [
        "A tiny amount of fuel holds a huge amount of energy",
        "Fuel is a small part of the cost of nuclear power",
        "Reactors hold many months of fuel on site"
      ],
      limits: [
        "Mostly imported, with few suppliers for key steps",
        "Mining and milling leave waste that must be managed",
        "Fuel for some advanced reactors is in short supply"
      ],
      inGame: "Uranium is a commodity that your reactors use, priced per pound. Conversion, enrichment and fabrication are folded into that one price. A sanctions event can make the price jump, and research can cut how much fuel your reactors need.",
      claims: [
        {
          text: "The front end of the nuclear fuel cycle consists of mining and milling, conversion, enrichment and fuel fabrication.",
          sources: [
            "eia-ee-nuclear"
          ],
          simplified: false
        },
        {
          text: "Natural uranium contains less than 1 percent uranium-235, and fuel for current US reactors is enriched to roughly 3 to 5 percent.",
          sources: [
            "eia-ee-nuclear"
          ],
          simplified: false
        },
        {
          text: "A single uranium fuel pellet, about the size of a pencil eraser, contains roughly as much energy as a ton of coal.",
          sources: [
            "doe-ne"
          ],
          simplified: false
        },
        {
          text: "Most uranium purchased by owners of US reactors comes from other countries.",
          sources: [
            "eia-uranium"
          ],
          simplified: false
        },
        {
          text: "Fuel makes up a smaller share of generating cost for nuclear plants than for gas plants.",
          sources: [
            "eia-aeo-lcoe",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Uranium mining and milling produce tailings and other wastes that must be managed.",
          sources: [
            "eia-ee-nuclear"
          ],
          simplified: false
        },
        {
          text: "Some advanced reactor designs require high-assay low-enriched uranium (HALEU), which has limited commercial supply today.",
          sources: [
            "doe-ne"
          ],
          simplified: false
        },
        {
          text: "Conversion and enrichment services are provided by only a small number of companies worldwide.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "nuclear",
        "smr",
        "mining",
        "commodities",
        "supply-chain"
      ]
    },
    {
      id: "batteries",
      category: "technology",
      title: "Battery storage",
      summary: "Large battery banks store electricity and release it later. Very fast and flexible, but most hold only about four hours of output.",
      body: [
        "A grid battery does not make electricity. It charges when power is plentiful and cheap, and discharges when power is scarce and expensive. Most new grid batteries use lithium-ion cells, the same family used in phones and electric cars, packed into rows of container-sized units.",
        "A battery has two sizes. Power (MW) is how fast it can charge or discharge. Energy (MWh) is how much it holds. Dividing energy by power gives duration. Most US grid batteries last about four hours or less at full power. That is enough to move midday solar into the evening peak, but not to cover several windless days.",
        "Batteries respond in a fraction of a second, so they also help keep the grid stable. They return roughly 85 percent of the energy put in; the rest is lost as heat. US battery capacity has grown very quickly since about 2020, led by California and Texas. Cells wear out with use, and sites need fire safety systems."
      ],
      strengths: [
        "Responds in under a second",
        "Quick to build, almost anywhere on the grid",
        "Moves cheap midday power to the evening peak",
        "No emissions at the site"
      ],
      limits: [
        "Usually only about four hours of output",
        "Loses roughly 15 percent of the energy in each cycle",
        "Cells wear out and must be replaced over time",
        "Depends on mined materials such as lithium"
      ],
      inGame: "A battery site holds four hours of output and loses a little energy on each cycle. It charges when power is cheap or would be curtailed and discharges when prices are high. Research improves its efficiency and duration, and wear is not modeled.",
      claims: [
        {
          text: "Most utility-scale batteries installed in the US are lithium-ion, with durations of about four hours or less.",
          sources: [
            "eia-battery-storage",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Lithium-ion grid batteries have a round-trip efficiency of roughly 85 percent, so roughly 15 percent of the energy is lost in each charge and discharge cycle.",
          sources: [
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "US utility-scale battery capacity has grown rapidly since about 2020, with most of it in California and Texas.",
          sources: [
            "eia-today-in-energy",
            "eia-battery-storage"
          ],
          simplified: false
        },
        {
          text: "Batteries can respond within a second or less and provide grid services such as frequency regulation.",
          sources: [
            "eia-battery-storage"
          ],
          simplified: false
        },
        {
          text: "Battery cells lose capacity with use and age.",
          sources: [
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Lithium-ion batteries depend on mined minerals such as lithium, nickel and cobalt.",
          sources: [
            "iea-critical-minerals"
          ],
          simplified: false
        },
        {
          text: "Large battery installations need fire detection and protection systems.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "pumped-hydro",
        "duck-curve",
        "solar",
        "curtailment",
        "demand-charge"
      ]
    },
    {
      id: "pumped-hydro",
      category: "technology",
      title: "Pumped storage hydropower",
      summary: "Stores energy by pumping water uphill and releasing it through turbines later. Long-lasting and large, but needs the right site.",
      body: [
        "A pumped storage plant has two reservoirs at different heights. When electricity is cheap, pumps push water up to the higher reservoir. When electricity is needed, the water flows back down through turbines. It works like a very large battery made of water.",
        "Pumped storage is the oldest form of large-scale grid storage. The US has roughly 22,000 MW of it at about 40 plants, most built decades ago. A plant can typically run at full power for around 10 hours or more, so pumped storage still holds most of the stored energy (MWh) on the US grid even as batteries grow fast.",
        "Roughly 70 to 80 percent of the energy used for pumping comes back as electricity. Plants last for many decades. The limits are location and time. A project needs two reservoirs with a height difference between them, plus water, land, a federal license and years of construction. Few new plants have been built in the US in recent decades."
      ],
      strengths: [
        "Long duration: often 10 hours or more",
        "Very long plant life",
        "Large scale, with flexible output"
      ],
      limits: [
        "Needs two reservoirs with a height difference",
        "High upfront cost and many years to license and build",
        "Loses roughly 20 to 30 percent of the energy in each cycle",
        "Reservoirs affect land and water"
      ],
      inGame: "Pumped storage needs a river parcel and takes years to permit and build. It holds about ten hours of output, far more than a battery site, with a larger loss on each cycle. Site geology is reduced to that one parcel requirement.",
      claims: [
        {
          text: "The US has roughly 22,000 MW of pumped storage hydropower capacity at about 40 plants, most built decades ago.",
          sources: [
            "doe-wpto-psh",
            "eia-ee-hydropower"
          ],
          simplified: false
        },
        {
          text: "Pumped storage holds most of the utility-scale energy storage capacity (MWh) on the US grid.",
          sources: [
            "doe-wpto-psh"
          ],
          simplified: false
        },
        {
          text: "Pumped storage plants typically store enough water for around 10 hours of generation or more.",
          sources: [
            "nrel-atb",
            "doe-wpto-psh"
          ],
          simplified: false
        },
        {
          text: "Pumped storage returns roughly 70 to 80 percent of the energy used for pumping, so roughly 20 to 30 percent is lost in each cycle.",
          sources: [
            "doe-wpto-psh",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Few new pumped storage plants have been built in the US in recent decades, and new projects need suitable sites and federal licensing.",
          sources: [
            "doe-wpto-psh",
            "ferc-hydropower"
          ],
          simplified: false
        }
      ],
      related: [
        "batteries",
        "hydro",
        "licensing",
        "duck-curve"
      ]
    },
    {
      id: "ccs",
      category: "technology",
      title: "Carbon capture and storage (CCS)",
      summary: "Equipment that catches CO2 from a plant's exhaust and stores it deep underground. Proven in pieces, but costly and rare on power plants.",
      body: [
        "Carbon capture and storage, or CCS, removes carbon dioxide from the exhaust of a power plant or factory before it reaches the air. The captured CO2 is squeezed into a dense fluid, moved by pipeline and injected into rock formations deep underground, where it is meant to stay permanently.",
        "Capture systems are usually designed to catch about 90 percent of the CO2 in the exhaust. Running them takes a lot of energy, so a plant with CCS burns more fuel for each MWh it sells, which raises its cost. CCS also needs pipelines and storage sites with the right geology. In the US, injection wells need a permit under a program run by the EPA, the federal environmental agency.",
        "CCS is used today mostly at factories and gas processing plants, where the CO2 is easier to catch. Only a few power plants worldwide have used it at large scale, and results so far are mixed. CCS can keep fossil plants that run on demand available with lower emissions, but it does not stop emissions that happen before the plant, such as methane leaks."
      ],
      strengths: [
        "Captures most of the CO2 in a plant's exhaust",
        "Keeps dispatchable plants available with lower emissions",
        "Also works on cement, steel and chemical plants"
      ],
      limits: [
        "Adds cost and uses part of the plant's own energy",
        "Needs CO2 pipelines and suitable underground storage",
        "Very few power plants have used it at large scale",
        "Does not stop upstream emissions such as methane leaks"
      ],
      inGame: "Researching the carbon capture retrofit lets you switch capture on at your coal and gas plants. It removes most of their CO2 but costs some output and adds a running cost per MWh. Pipelines and storage sites are folded into that cost.",
      claims: [
        {
          text: "CCS captures CO2 from exhaust, compresses it and injects it into deep geologic formations for long-term storage.",
          sources: [
            "doe-fecm",
            "iea-ccus"
          ],
          simplified: false
        },
        {
          text: "Capture systems for power plants are typically designed to remove about 90 percent of the CO2 in the exhaust.",
          sources: [
            "nrel-atb",
            "iea-ccus"
          ],
          simplified: false
        },
        {
          text: "Capture equipment uses energy, which reduces a plant's net output and raises its cost per MWh.",
          sources: [
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Wells that inject CO2 for geologic storage are permitted under the EPA's Class VI program or by states given that authority.",
          sources: [
            "epa-uic-class-vi"
          ],
          simplified: false
        },
        {
          text: "Most CCS operating today is at industrial and gas processing facilities, and only a few power plants have operated with CCS at large scale.",
          sources: [
            "iea-ccus"
          ],
          simplified: false
        },
        {
          text: "CCS can also be applied to industrial sources such as cement, steel and chemical plants.",
          sources: [
            "iea-ccus"
          ],
          simplified: false
        },
        {
          text: "Experience with CCS on power plants is limited and results so far are mixed.",
          sources: [],
          simplified: true
        },
        {
          text: "CCS at the plant does not reduce upstream emissions such as methane leaks from gas production.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "coal",
        "gas",
        "carbon-price",
        "carbon-intensity",
        "lifecycle-emissions"
      ]
    },
    {
      id: "transmission",
      category: "grid",
      title: "Transmission lines",
      summary: "High-voltage lines that move bulk power long distances from plants to cities. Essential, slow to build and often congested.",
      body: [
        "Transmission lines are the highways of the grid. They carry large amounts of power over long distances at very high voltage, typically hundreds of thousands of volts. High voltage matters because it lets the same power flow with less current, and less current means less energy lost as heat in the wires.",
        "Near cities, substations lower the voltage and hand the power to smaller distribution lines that reach homes and businesses. About 5 percent of US electricity is lost along the way in transmission and distribution combined.",
        "The lower 48 states are served by three large, mostly separate grids: the Eastern Interconnection, the Western Interconnection and most of Texas. Each line can carry only so much. When a line is full, cheaper power cannot get through, which is called congestion. New long-distance lines often take ten years or more to plan, permit and build."
      ],
      strengths: [],
      limits: [],
      inGame: "The game has no power lines for you to build. The region is one grid that can import a limited amount of power from its neighbors, and events such as wildfires and line faults cut those imports. Your own limit is each parcel's grid connection.",
      claims: [
        {
          text: "Electricity is transmitted at high voltage, typically hundreds of thousands of volts, to reduce losses over long distances.",
          sources: [
            "eia-ee-electricity",
            "ferc-energy-primer"
          ],
          simplified: false
        },
        {
          text: "About 5 percent of electricity is lost in transmission and distribution in the US.",
          sources: [
            "eia-faq"
          ],
          simplified: false
        },
        {
          text: "The contiguous US has three main interconnections: Eastern, Western and ERCOT, which covers most of Texas.",
          sources: [
            "eia-ee-electricity",
            "doe-oe"
          ],
          simplified: false
        },
        {
          text: "New high-voltage transmission lines can take a decade or more to plan, permit and build.",
          sources: [
            "doe-transmission-needs"
          ],
          simplified: false
        },
        {
          text: "Transmission congestion occurs when a line reaches its limit and lower-cost power cannot reach some customers.",
          sources: [
            "pjm-learning-center",
            "ferc-energy-primer"
          ],
          simplified: false
        }
      ],
      related: [
        "substation",
        "lmp",
        "interconnection-queue",
        "curtailment",
        "licensing"
      ]
    },
    {
      id: "substation",
      category: "grid",
      title: "Substations",
      summary: "Grid junctions where transformers change voltage and switches route and protect power flows. Every plant and big customer needs one.",
      body: [
        "A substation is a fenced yard of electrical equipment where power lines meet. Its most important machines are transformers, which raise or lower voltage. A step-up transformer at a power plant raises voltage for efficient long-distance travel. Step-down transformers near customers lower it again in stages.",
        "Substations also hold circuit breakers and switches. These work like the breaker panel in a house, but far larger. They can disconnect a damaged line in a fraction of a second so that a fault does not spread, and operators use them to reroute power during repairs.",
        "A new power plant or a large customer such as a data center usually needs a new or expanded substation to connect. The largest transformers are custom-built, can weigh hundreds of tons and can take a year or more to deliver. Substation equipment is often what sets a project's schedule."
      ],
      strengths: [],
      limits: [],
      inGame: "A parcel can trade power with the grid only through a substation, and only up to the smaller of the substation's capacity and the parcel's grid allotment. Substations need copper and steel bought at market prices.",
      claims: [
        {
          text: "Transformers at substations step voltage up for transmission and down for distribution.",
          sources: [
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "Large power transformers are custom-designed, can weigh hundreds of tons and often have lead times of a year or more.",
          sources: [
            "doe-oe"
          ],
          simplified: false
        },
        {
          text: "Circuit breakers at substations disconnect faulted equipment within a fraction of a second to protect the rest of the grid.",
          sources: [],
          simplified: true
        },
        {
          text: "New power plants and large loads usually need a new or expanded substation to connect to the grid.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "transmission",
        "interconnection-queue",
        "supply-chain",
        "powered-land"
      ]
    },
    {
      id: "interconnection-queue",
      category: "grid",
      title: "Interconnection queue",
      summary: "The waiting line of proposed power projects that need grid studies and approval before they can connect. Waits now run for years.",
      body: [
        "Before a new power plant or battery can plug into the transmission grid, the grid operator must study whether the wires can handle it. Projects wait their turn for these studies in a line called the interconnection queue. The studies also decide what upgrades are needed and who pays for them.",
        "The line has become very long. Researchers at Lawrence Berkeley National Laboratory have counted roughly 2,000 GW or more of proposed generation and storage waiting in recent years. That is well above the capacity of all US power plants operating today. (One GW is 1,000 MW.) Most of it is solar, batteries and wind.",
        "Many projects never get built. In past years only about one in five projects that entered a queue reached operation, and those that did typically waited four to five years. In 2023, federal regulators at FERC ordered reforms, such as studying projects in groups and moving ready projects ahead of speculative ones."
      ],
      strengths: [],
      limits: [],
      inGame: "Each parcel has a grid allotment in MW. To raise it you pay per MW and then wait in the region's interconnection queue, which is longer in crowded regions. Research can shorten the wait, and real multi-year waits are compressed into game days.",
      claims: [
        {
          text: "Roughly 2,000 GW or more of generation and storage capacity has been waiting in US interconnection queues in recent years, well above the installed capacity of the existing US power plant fleet.",
          sources: [
            "lbnl-queued-up"
          ],
          simplified: false
        },
        {
          text: "Solar, battery storage and wind make up most of the capacity in the queues.",
          sources: [
            "lbnl-queued-up"
          ],
          simplified: false
        },
        {
          text: "Only about one in five projects that requested interconnection in earlier years reached commercial operation.",
          sources: [
            "lbnl-queued-up"
          ],
          simplified: false
        },
        {
          text: "Recently completed projects typically spent four to five years between their interconnection request and commercial operation.",
          sources: [
            "lbnl-queued-up"
          ],
          simplified: false
        },
        {
          text: "FERC's 2023 interconnection rule (Order No. 2023) requires studying projects in clusters and a first-ready, first-served approach.",
          sources: [
            "ferc-interconnection-rule"
          ],
          simplified: false
        }
      ],
      related: [
        "powered-land",
        "transmission",
        "substation",
        "iso-rto"
      ]
    },
    {
      id: "capacity-factor",
      category: "grid",
      title: "Capacity factor",
      summary: "How much energy a plant really makes in a year compared with running at full power nonstop. A key number for comparing sources.",
      body: [
        "Capacity is the most power a plant can produce at one moment, measured in MW. Capacity factor compares what the plant really produced over a period with what it would have produced running flat out the whole time. A 100 MW plant at full power all year would make 876,000 MWh. If it makes 438,000 MWh, its capacity factor is 50 percent.",
        "Capacity factors differ widely. In the US, nuclear plants average above 90 percent. Wind averages about 35 percent and utility-scale solar close to 25 percent, because wind and sunshine are not always available. Gas and coal plants could run more than they do. Their capacity factors mostly reflect how often the market calls on them.",
        "A low capacity factor does not mean a plant is bad. It means you need more MW of capacity to get the same MWh of energy. A peaker plant that runs only a few days a year can still be valuable if those are the days the grid needs it most."
      ],
      strengths: [],
      limits: [],
      inGame: "The game works out each plant's capacity factor from what it really generated and shows it in the end-of-game report. Solar and wind follow hourly weather curves, while other plants are limited by availability and by how often the market needs them.",
      claims: [
        {
          text: "Capacity factor is the ratio of the energy a plant actually produces to the energy it could have produced at full capacity over the same period.",
          sources: [
            "eia-glossary"
          ],
          simplified: false
        },
        {
          text: "A 100 MW plant running at full output for a 365-day year (8,760 hours) would produce 876,000 MWh; producing 438,000 MWh is a 50 percent capacity factor.",
          sources: [],
          simplified: true
        },
        {
          text: "US average capacity factors are above 90 percent for nuclear, about 35 percent for wind and close to 25 percent for utility-scale solar PV.",
          sources: [
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "The capacity factors of gas and coal plants mainly reflect how often the market dispatches them, not what they are technically able to do.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "baseload",
        "dispatchability",
        "lcoe",
        "solar",
        "wind",
        "nuclear"
      ]
    },
    {
      id: "dispatchability",
      category: "grid",
      title: "Dispatchability",
      summary: "Whether operators can turn a plant up or down on command. Gas, hydro, coal and batteries can; wind and solar depend on weather.",
      body: [
        "To dispatch a power plant means to tell it how much to produce. A dispatchable resource can follow those instructions: start when asked, raise or lower output and keep going as long as needed. Gas, coal, hydropower with reservoirs, geothermal and nuclear are dispatchable to different degrees. Batteries are too, until they run out of charge.",
        "Wind and solar are called variable resources. Their output depends on the weather, so operators can turn them down but cannot turn them up beyond what the wind and sun provide.",
        "Dispatchable plants are not all alike. Speed matters: a battery responds in under a second and a gas peaker in minutes, while a large coal or nuclear unit can take many hours to start. Dispatchable also does not mean always available. Any plant can break down or run short of fuel, which is why grids keep spare capacity."
      ],
      strengths: [],
      limits: [],
      inGame: "Coal, gas and hydro plants are dispatched hour by hour when the price covers their running cost. Nuclear and geothermal run steadily, and wind and solar produce whatever the weather allows. Start-up times and ramp limits are not modeled.",
      claims: [
        {
          text: "Dispatchable generators can be started, stopped or adjusted on instruction from the grid operator, while wind and solar output depends on the weather.",
          sources: [
            "ferc-energy-primer",
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "Start-up times range from under a second for batteries and minutes for gas peakers to many hours for large coal and nuclear units.",
          sources: [],
          simplified: true
        },
        {
          text: "Dispatchable plants can still be unavailable because of equipment failures or fuel supply problems, as happened in Texas in February 2021.",
          sources: [
            "ferc-nerc-winter-storm-uri"
          ],
          simplified: false
        }
      ],
      related: [
        "capacity-factor",
        "merit-order",
        "reliability",
        "batteries"
      ]
    },
    {
      id: "baseload",
      category: "grid",
      title: "Baseload",
      summary: "The minimum demand that is always present, and the plants built to serve it by running nearly all the time.",
      body: [
        "Electricity demand rises and falls through the day, but it never drops to zero. Refrigerators, factories, hospitals and data centers keep drawing power at 3 a.m. This floor of demand is called base load.",
        "Baseload plants are designed to run steadily, day and night, to cover that floor. They tend to cost a lot to build but little to run per MWh, so running nonstop spreads the building cost over more energy. Nuclear and geothermal fit this pattern, and coal traditionally did. Other plants handle the daily ups and downs, and peakers run only when demand is highest.",
        "On grids with a lot of wind and solar, the picture changes. The demand left over for other plants, called net load, can swing sharply within a day. That makes flexibility more valuable. Steady output is still prized by round-the-clock users such as data centers."
      ],
      strengths: [],
      limits: [],
      inGame: "The town's demand rises and falls through the day, while data halls draw nearly steady power. Nuclear and geothermal plants run around the clock in the game, which suits those steady loads.",
      claims: [
        {
          text: "Base load is the minimum level of electricity demand over a period, and baseload plants are those normally run continuously to serve it.",
          sources: [
            "eia-glossary"
          ],
          simplified: false
        },
        {
          text: "Baseload plants usually have high building costs and low running costs per MWh, so they are most economic when run nearly all the time.",
          sources: [],
          simplified: true
        },
        {
          text: "With large amounts of wind and solar, the net load that other plants must serve varies more within a day.",
          sources: [
            "nrel-duck-chart",
            "caiso-learning"
          ],
          simplified: false
        }
      ],
      related: [
        "capacity-factor",
        "dispatchability",
        "duck-curve",
        "nuclear",
        "geothermal"
      ]
    },
    {
      id: "reserve-margin",
      category: "grid",
      title: "Reserve margin",
      summary: "Spare generating capacity above expected peak demand, kept as a cushion for breakdowns, heat waves and forecast errors.",
      body: [
        "Grid planners never build exactly as much capacity as the highest demand they expect. Plants break down, forecasts miss and extreme weather happens. The reserve margin is the cushion: capacity beyond expected peak demand, shown as a percentage of that peak.",
        "For example, if peak demand is expected to be 100,000 MW and 115,000 MW of dependable capacity is available, the reserve margin is 15 percent. Targets vary by region, and many are roughly in the mid-teens. Planners often set them so that a shortage is expected no more than about one day in ten years.",
        "Counting capacity fairly is tricky. A 100 MW solar farm cannot be counted on for 100 MW at sunset, and a gas plant may fail in extreme cold. So planners give each resource a credit based on how much it is likely to deliver when the grid is most stressed."
      ],
      strengths: [],
      limits: [],
      inGame: "The game tracks how much spare supply the region has over demand each hour. Heat waves, forced outages and lost imports shrink that cushion, and prices climb toward a cap as it disappears.",
      claims: [
        {
          text: "Reserve margin is capacity in excess of expected peak demand, expressed as a percentage of peak demand.",
          sources: [
            "eia-glossary",
            "nerc-reliability"
          ],
          simplified: false
        },
        {
          text: "With 100,000 MW of expected peak demand and 115,000 MW of dependable capacity, the reserve margin is 15 percent.",
          sources: [],
          simplified: true
        },
        {
          text: "Target reserve margins in many North American regions are roughly in the mid-teens percent.",
          sources: [
            "nerc-reliability"
          ],
          simplified: false
        },
        {
          text: "A common planning standard aims for no more than about one loss-of-load event in ten years.",
          sources: [
            "nerc-reliability",
            "pjm-learning-center"
          ],
          simplified: false
        },
        {
          text: "Planners credit each resource by what it is expected to deliver during the highest-risk hours, not by its full rated capacity.",
          sources: [
            "pjm-learning-center",
            "nerc-reliability"
          ],
          simplified: false
        }
      ],
      related: [
        "reliability",
        "capacity-market",
        "dispatchability"
      ]
    },
    {
      id: "reliability",
      category: "grid",
      title: "Grid reliability",
      summary: "Keeping the lights on: enough supply at every moment, and a grid that survives sudden failures and bad weather.",
      body: [
        "Electricity must be produced at the same instant it is used. Grid operators keep supply and demand in balance second by second. In North America the grid's frequency, a measure of that balance, is held very close to 60 hertz (cycles per second). If balance is lost badly enough, equipment shuts itself off to avoid damage and blackouts can spread.",
        "Reliability has two parts. Adequacy means having enough capacity and fuel to meet demand, even on the hottest or coldest day. Operating security means the grid can absorb a sudden shock, such as a big plant or line going offline. Mandatory standards cover both. They are written by the reliability organization NERC and overseen by FERC, the federal energy regulator.",
        "Most of the time customers spend without power is caused by storms and other severe weather damaging power lines. Large supply shortfalls are rare but serious. In February 2021, extreme cold in Texas froze equipment and cut natural gas supplies. Plants of every type had failures, with gas plants the largest share, and more than 4 million customers lost power, some for days."
      ],
      strengths: [],
      limits: [],
      inGame: "When supply falls short, industrial customers are cut first and then the town is blacked out. Your own loads are shed in priority order, with data halls and labs protected longest. The share of your demand that is served each month counts toward the reliability victory path.",
      claims: [
        {
          text: "North American grids operate at a frequency of 60 hertz, which operators hold steady by balancing supply and demand continuously.",
          sources: [
            "nerc-reliability",
            "ferc-reliability-explainer"
          ],
          simplified: false
        },
        {
          text: "NERC develops and enforces mandatory reliability standards for the bulk power system, subject to FERC oversight.",
          sources: [
            "ferc-reliability-explainer",
            "nerc-reliability"
          ],
          simplified: false
        },
        {
          text: "Major weather events account for most of the time US electricity customers spend without power.",
          sources: [
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "During the February 2021 cold weather event in Texas, freezing equipment and fuel supply problems caused most generating unit outages; gas-fired units were the largest share, and other types of units also failed.",
          sources: [
            "ferc-nerc-winter-storm-uri"
          ],
          simplified: false
        },
        {
          text: "More than 4 million customers in Texas lost power during the February 2021 event, some for several days.",
          sources: [
            "ferc-nerc-winter-storm-uri"
          ],
          simplified: false
        }
      ],
      related: [
        "reserve-margin",
        "sla",
        "capacity-market",
        "safety-culture",
        "iso-rto"
      ]
    },
    {
      id: "curtailment",
      category: "grid",
      title: "Curtailment",
      summary: "Deliberately cutting output from wind or solar plants because the grid cannot use or move all their power at that moment.",
      body: [
        "Sometimes wind and solar plants could make more electricity than the grid can take. When that happens, the operator tells some of them to produce less. This is curtailment. The energy is not stored. It is simply never generated.",
        "There are two main causes. One is oversupply: on a mild, sunny spring afternoon, solar output can exceed what customers need. The other is congestion: the power is wanted somewhere, but the transmission lines to get it there are full. Prices often drop to zero or below at these times, which signals plants to back off.",
        "California's grid operator curtails a few million MWh of solar and wind a year, a small share of total output that has been growing. Curtailment is not always a sign of failure. Building enough wires and storage to capture every last MWh can cost more than the energy is worth. But a lot of it suggests that storage, transmission or flexible demand could help."
      ],
      strengths: [],
      limits: [],
      inGame: "Generation beyond what your loads, storage and grid connection can take is curtailed and earns nothing. Batteries soak up some of it, and forecasting research helps wind and solar farms capture more.",
      claims: [
        {
          text: "Curtailment is a reduction in a generator's output below what it could have produced, usually ordered or signaled by the grid operator.",
          sources: [
            "caiso-learning",
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "Oversupply and transmission congestion are the main reasons for wind and solar curtailment in California, and wholesale prices can fall to zero or below at those times.",
          sources: [
            "caiso-learning",
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "California's grid operator has curtailed on the order of a few million MWh of wind and solar per year recently, and the amount has been rising.",
          sources: [
            "caiso-learning",
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "Avoiding all curtailment is not always economic, because the extra storage or transmission can cost more than the energy saved.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "duck-curve",
        "transmission",
        "batteries",
        "lmp"
      ]
    },
    {
      id: "duck-curve",
      category: "grid",
      title: "Duck curve",
      summary: "A chart of demand minus solar and wind over a day. Its sagging midday belly and steep evening neck look like a duck.",
      body: [
        "Take a region's electricity demand hour by hour and subtract what wind and solar produce. What is left is net load: the demand that other plants, storage or imports must cover. On a sunny day in a place with lots of solar, net load sinks in the middle of the day and then shoots up in the evening.",
        "California's grid operator made this chart famous in 2013. The midday dip forms the duck's belly, and the evening climb forms its neck. Each year that more solar was added, the belly sagged lower.",
        "The shape creates two challenges. At midday there can be more power than needed, leading to low prices and curtailment. Around sunset, solar fades just as people come home, so other resources must ramp up very fast. In California that ramp can be many thousands of MW within about three hours. Batteries that charge at midday and discharge in the evening now flatten part of the curve."
      ],
      strengths: [],
      limits: [],
      inGame: "Hourly prices in the game follow supply and demand, so in regions with a lot of solar they sag at midday and jump at sunset. One challenge scenario and one classroom lab are built around this pattern.",
      claims: [
        {
          text: "Net load is total electricity demand minus wind and solar generation.",
          sources: [
            "caiso-learning",
            "nrel-duck-chart"
          ],
          simplified: false
        },
        {
          text: "California's grid operator published the duck chart in 2013 to show how growing solar would reshape net load.",
          sources: [
            "nrel-duck-chart",
            "caiso-learning"
          ],
          simplified: false
        },
        {
          text: "California's grid must manage evening ramps of many thousands of MW over about three hours.",
          sources: [
            "caiso-learning"
          ],
          simplified: false
        },
        {
          text: "Batteries in California charge mainly at midday and discharge in the evening, which reduces the evening ramp other plants must meet.",
          sources: [
            "eia-today-in-energy",
            "caiso-learning"
          ],
          simplified: false
        }
      ],
      related: [
        "solar",
        "batteries",
        "curtailment",
        "time-of-use"
      ]
    },
    {
      id: "heat-flow",
      category: "grid",
      title: "Heat flow",
      summary: "The steady movement of heat from Earth's hot interior toward the surface. Higher heat flow means hot rock at shallower depth.",
      body: [
        "Earth's interior is hot, partly from heat left over from when the planet formed and partly from the slow decay of radioactive elements in rock. That heat moves outward toward the cooler surface all the time. Geologists call this heat flow.",
        "Because of it, rock gets hotter the deeper you go. On average the temperature rises roughly 25 to 30 degrees Celsius for each kilometer of depth, or about 15 degrees Fahrenheit per 1,000 feet. This rate is called the geothermal gradient.",
        "Heat flow is not the same everywhere. Where the crust is thin, stretched or volcanic, as in much of the western US, hot rock lies closer to the surface. That is why geothermal developers study heat-flow maps first: shallower heat means shorter, cheaper wells. Heat alone is not enough, though. A conventional plant also needs water and rock that water can flow through."
      ],
      strengths: [],
      limits: [],
      inGame: "Every parcel has a heat-flow rating. A geothermal plant needs a high rating, or a moderate one once you research enhanced geothermal systems, and a higher rating improves drilling odds. The rating is a game value, not real geological data.",
      claims: [
        {
          text: "Earth's internal heat comes from the planet's formation and from the decay of radioactive elements.",
          sources: [
            "eia-ee-geothermal",
            "doe-gto"
          ],
          simplified: false
        },
        {
          text: "Temperature in Earth's crust rises with depth by roughly 25 to 30 degrees Celsius per kilometer on average (about 15 degrees Fahrenheit per 1,000 feet); the actual rate varies widely by location.",
          sources: [],
          simplified: true
        },
        {
          text: "Most identified moderate- and high-temperature geothermal resources in the US are in the western states, where heat flow is higher.",
          sources: [
            "usgs-geothermal-assessment"
          ],
          simplified: false
        },
        {
          text: "A conventional geothermal resource needs heat, fluid and permeable rock together.",
          sources: [
            "doe-gto",
            "doe-gto-egs"
          ],
          simplified: false
        }
      ],
      related: [
        "geothermal",
        "egs",
        "drilling-risk",
        "geothermal-direct-use"
      ]
    },
    {
      id: "drilling-risk",
      category: "grid",
      title: "Drilling risk",
      summary: "The chance that an expensive well fails to find enough heat, water or flow. A main reason geothermal is hard to finance.",
      body: [
        "You cannot see a geothermal reservoir from the surface. Developers use geology, heat-flow maps and surveys to choose a spot, but the only real test is to drill. A well can come up short in several ways: the rock is not hot enough, there is too little water, or the water cannot flow fast enough through the rock.",
        "A deep well can cost millions of dollars, and that money is spent before the project earns anything. Drilling is one of the largest parts of a geothermal project's cost. If early wells miss, the developer may have nothing to show for the spending. Oil and gas explorers face the same problem and call a failed well a dry hole.",
        "This early risk makes lenders cautious, so the first wells are often paid for with investors' own money, which costs more than a loan. Better surveys, shared data and drilling experience all reduce the risk. Developers also plan for several wells so that one miss does not sink the project."
      ],
      strengths: [],
      limits: [],
      inGame: "When a geothermal project finishes permitting, the game tests whether its wells succeed. The odds rise with the parcel's heat flow and with exploration research. If the wells miss, the project is cancelled and you lose part of what you paid.",
      claims: [
        {
          text: "Exploration and drilling are among the largest costs of a geothermal project and are paid before the project earns revenue.",
          sources: [
            "doe-gto-geovision"
          ],
          simplified: false
        },
        {
          text: "Geothermal wells can fail to find enough temperature, fluid or permeability to be useful.",
          sources: [
            "doe-gto-geovision",
            "doe-gto"
          ],
          simplified: false
        },
        {
          text: "Deep geothermal wells commonly cost millions of dollars each.",
          sources: [
            "doe-gto-geovision"
          ],
          simplified: false
        },
        {
          text: "Because of early resource risk, exploration drilling is usually funded with investors' equity, which costs more than debt.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "geothermal",
        "egs",
        "heat-flow"
      ]
    },
    {
      id: "licensing",
      category: "grid",
      title: "Licensing and permitting",
      summary: "The government approvals a project needs before it can be built and run. Often the longest step for nuclear, hydro and power lines.",
      body: [
        "Power projects affect public safety, land, water and wildlife, so they need official permission. A permit or license spells out what may be built, how it must operate and how it will be inspected. Getting approvals can take longer than construction itself.",
        "Nuclear plants face the most detailed review. The Nuclear Regulatory Commission (NRC) examines the reactor design, the site and the owner before granting a license, and keeps inspectors at the plant afterward. A reactor license lasts up to 40 years and can be renewed 20 years at a time.",
        "Other projects have their own paths. Most hydropower dams not owned by the federal government need a license from FERC, the federal energy regulator, that lasts 30 to 50 years. Projects on federal land usually need an environmental review. Wind, solar and gas plants rely mostly on state and local permits. A long transmission line may need approval from every state it crosses."
      ],
      strengths: [],
      limits: [],
      inGame: "Most buildings go through a permit stage before construction. It is longest for nuclear and hydro projects, and it stretches or shrinks with the region and with public opinion of your firm. Real multi-year reviews are compressed into game days.",
      claims: [
        {
          text: "The NRC licenses commercial reactors after reviewing the design, site and applicant, and oversees them with on-site inspectors.",
          sources: [
            "nrc-licensing"
          ],
          simplified: false
        },
        {
          text: "Reactor operating licenses are issued for up to 40 years and can be renewed for 20 years at a time.",
          sources: [
            "nrc-licensing"
          ],
          simplified: false
        },
        {
          text: "FERC licenses non-federal hydropower projects, with license terms of 30 to 50 years.",
          sources: [
            "ferc-hydropower"
          ],
          simplified: false
        },
        {
          text: "Siting of transmission lines is decided mainly by the states, so a line crossing several states needs approval in each.",
          sources: [
            "ferc-energy-primer",
            "doe-transmission-needs"
          ],
          simplified: false
        },
        {
          text: "Projects on federal land or needing major federal approval usually go through a federal environmental review; wind, solar and gas plants on private land rely mostly on state and local permits.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "nuclear",
        "hydro",
        "transmission",
        "safety-culture",
        "interconnection-queue"
      ]
    },
    {
      id: "safety-culture",
      category: "grid",
      title: "Safety culture",
      summary: "The shared habits and values that make people in a risky industry put safety ahead of schedule and cost.",
      body: [
        "Rules and equipment only go so far. Whether a plant is safe also depends on what people do when nobody is watching, when the schedule is tight or when something looks slightly wrong. Safety culture is the set of values and everyday behaviors that lead workers and managers to put safety first when it competes with other goals.",
        "The Nuclear Regulatory Commission (NRC) expects it at every nuclear plant and describes the traits of a healthy safety culture. Among them: leaders who show that safety comes first, workers who feel free to raise concerns without fear of punishment, a questioning attitude, and a habit of finding and fixing problems early.",
        "The idea applies well beyond nuclear power. Dams, gas pipelines, high-voltage work, mines and battery plants all carry hazards. Investigations of major industrial accidents often find that the technical failure came after ignored warnings or pressure to cut corners. A strong safety culture costs time and money, but accidents usually cost far more."
      ],
      strengths: [],
      limits: [],
      inGame: "Researching the safety culture program gives your reactors fewer unplanned outages and makes neighbors trust them more, which shortens nuclear permitting. The game reduces a complex human subject to one upgrade.",
      claims: [
        {
          text: "The NRC describes nuclear safety culture as the values and behaviors, shared by leaders and individuals, that put safety ahead of competing goals in order to protect people and the environment.",
          sources: [
            "nrc-safety-culture"
          ],
          simplified: false
        },
        {
          text: "The NRC's safety culture traits include leadership commitment to safety, an environment for raising concerns, a questioning attitude, and identifying and resolving problems.",
          sources: [
            "nrc-safety-culture"
          ],
          simplified: false
        },
        {
          text: "Investigations of major industrial accidents often identify organizational causes, such as ignored warnings or schedule pressure, alongside technical failures.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "nuclear",
        "licensing",
        "reliability"
      ]
    },
    {
      id: "lifecycle-emissions",
      category: "grid",
      title: "Lifecycle emissions",
      summary: "All greenhouse gases tied to a power source over its whole life, from mining and building to running and taking apart.",
      body: [
        "A wind turbine releases no CO2 while spinning, but making its steel and concrete did. A gas plant's emissions include leaks from wells and pipelines, not only its smokestack. Lifecycle emissions add up everything: mining, manufacturing, construction, fuel, operation and decommissioning.",
        "They are given in grams of CO2-equivalent per kWh (gCO2e/kWh). Equivalent means other greenhouse gases are converted to the amount of CO2 with the same warming effect. A major review by the Intergovernmental Panel on Climate Change (IPCC) gives these approximate middle (median) values: coal about 820, gas about 490 (for efficient combined-cycle plants), large-scale solar PV about 48, geothermal about 38, hydropower about 24, nuclear about 12 and onshore wind about 11.",
        "To convert, 1,000 gCO2e/kWh equals 1 tCO2e per MWh, so coal's value is about 0.82 tCO2e per MWh. Treat all of these as rough guides. Each source has a wide range that depends on the project. Hydropower varies the most, because some reservoirs release methane. Solar's figure has likely fallen since the review. The big picture is steady across studies: fossil sources are many times higher than the rest."
      ],
      strengths: [],
      limits: [],
      inGame: "The game counts only emissions at the plant, plus those from mines, wells and factories. It does not add lifecycle emissions from building and manufacturing, so wind, solar and nuclear count as zero. This entry shows what that leaves out.",
      claims: [
        {
          text: "IPCC AR5 median lifecycle emissions, in gCO2e/kWh, are approximately: coal 820, gas combined cycle 490, utility-scale solar PV 48, geothermal 38, hydropower 24, nuclear 12 and onshore wind 11.",
          sources: [
            "ipcc-ar5-wg3-annex3"
          ],
          simplified: false
        },
        {
          text: "Lifecycle estimates for each technology span a wide range, and hydropower's range is especially wide because some reservoirs emit methane.",
          sources: [
            "ipcc-ar5-wg3-annex3"
          ],
          simplified: false
        },
        {
          text: "Harmonized reviews of published studies also find lifecycle emissions of nuclear, wind, solar, hydropower and geothermal far below those of coal and gas.",
          sources: [
            "nrel-lca-harmonization"
          ],
          simplified: false
        },
        {
          text: "1,000 gCO2e/kWh equals 1 tCO2e per MWh, so 820 gCO2e/kWh is about 0.82 tCO2e per MWh.",
          sources: [],
          simplified: true
        },
        {
          text: "Lifecycle emissions of solar PV have likely declined since the IPCC review as panel manufacturing has become more efficient.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "carbon-intensity",
        "global-footprint",
        "mining",
        "ccs"
      ]
    },
    {
      id: "carbon-intensity",
      category: "grid",
      title: "Carbon intensity",
      summary: "How much CO2 is released for each MWh of electricity. It differs by power source, by region and by hour.",
      body: [
        "Carbon intensity is emissions divided by energy: metric tons of CO2 per MWh of electricity (tCO2/MWh). It lets you compare a single plant, a company or a whole grid on the same scale.",
        "At the plant, coal emits roughly 1 tCO2 per MWh and gas roughly 0.4 to 0.5. Nuclear, hydro, wind and solar burn no fuel, so they emit no CO2 at the plant. The average for all US electricity has been falling for years and is now roughly 0.35 to 0.4 tCO2 per MWh, mainly because gas, wind and solar have replaced coal.",
        "Averages hide a lot. A region that runs mostly on hydro or nuclear has far lower intensity than one that runs mostly on coal, and the same grid can be clean at noon and carbon-heavy after sunset. So where and when a data center or factory uses power changes its footprint. These plant-level numbers also leave out lifecycle emissions such as mining and manufacturing."
      ],
      strengths: [],
      limits: [],
      inGame: "Each plant type has an emission rate in tCO2 per MWh. What you emit adds to the Global Footprint and must be covered with carbon credits at the market price. The end-of-game report shows emissions per MWh for each plant.",
      claims: [
        {
          text: "Coal-fired generation emits roughly 1 tCO2 per MWh and gas-fired generation roughly 0.4 to 0.5 tCO2 per MWh at the plant.",
          sources: [
            "eia-faq"
          ],
          simplified: false
        },
        {
          text: "Average CO2 emissions from US electricity generation are roughly 0.35 to 0.4 tCO2 per MWh and have declined as gas and renewables displaced coal.",
          sources: [
            "eia-faq",
            "epa-egrid"
          ],
          simplified: false
        },
        {
          text: "Nuclear, hydro, wind and solar plants burn no fuel and so emit no CO2 from combustion while operating.",
          sources: [],
          simplified: true
        },
        {
          text: "Emission rates differ widely between US grid regions.",
          sources: [
            "epa-egrid"
          ],
          simplified: false
        },
        {
          text: "A grid's carbon intensity changes hour by hour with the mix of plants that are running.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "lifecycle-emissions",
        "carbon-price",
        "global-footprint",
        "coal",
        "gas"
      ]
    },
    {
      id: "land-use",
      category: "grid",
      title: "Land use",
      summary: "How much land a power source needs. Depends on what you count: the plant itself, the spacing around it, or mines and wells too.",
      body: [
        "Every energy source uses land, but in different ways. Utility-scale solar needs roughly 5 to 10 acres for each MW of capacity, and that land is mostly covered by panels. A 100 MW solar farm might fill 500 to 1,000 acres, which is roughly one square mile, give or take.",
        "Wind farms spread over a much larger total area because turbines must be far apart. But the turbine pads, roads and equipment take up only a few percent of it. Crops and cattle can use the rest.",
        "Nuclear, gas, coal and geothermal plants are compact for the energy they make, but their full footprint includes mines, wells, pipelines and waste storage somewhere else. Hydropower varies enormously with the size of the reservoir. Land use is also not only about acres. Habitat, farmland, views and nearby communities all shape where projects can be built."
      ],
      strengths: [],
      limits: [],
      inGame: "Buildings take up tiles on your parcels. Solar and wind farms cover many tiles for a modest output, while a nuclear unit packs far more MW into a similar area. Land used away from your site, such as for fuel supply, is not counted.",
      claims: [
        {
          text: "Utility-scale solar PV needs on the order of 5 to 10 acres per MW of capacity.",
          sources: [
            "nrel-land-use-solar"
          ],
          simplified: false
        },
        {
          text: "At 5 to 10 acres per MW, a 100 MW solar farm covers about 500 to 1,000 acres; one square mile is 640 acres.",
          sources: [],
          simplified: true
        },
        {
          text: "Wind farms span large total areas, but turbines, roads and equipment directly occupy only a small percentage of that area.",
          sources: [
            "nrel-land-use-wind"
          ],
          simplified: false
        },
        {
          text: "Fuel-based plants occupy little land at the plant site but rely on land elsewhere for mining, drilling, pipelines and waste storage.",
          sources: [],
          simplified: true
        },
        {
          text: "Hydropower's land use per unit of energy varies greatly with the size of the reservoir.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "solar",
        "wind",
        "water-use",
        "powered-land"
      ]
    },
    {
      id: "water-use",
      category: "grid",
      title: "Water use",
      summary: "Many power plants need water for cooling. How much depends on the fuel and cooling design; wind and solar PV need almost none.",
      body: [
        "Most plants that make steam, including coal, nuclear, combined-cycle gas (the efficient two-stage type) and some geothermal plants, must cool that steam back into water. Cooling is the main reason power plants use water. Steam-based (thermoelectric) power is one of the largest categories of water withdrawals in the US, at roughly 40 percent of the total.",
        "Two terms matter. Withdrawal is water taken from a river or lake. Consumption is the part that is not returned, mostly because it evaporates. Older once-through systems withdraw huge amounts but return nearly all of it, warmer. Cooling towers withdraw far less but evaporate more of what they take.",
        "With cooling towers, coal and nuclear plants consume very roughly 500 to 800 gallons per MWh, and gas combined-cycle plants around 200. Wind and solar PV use almost none. Dry (air) cooling cuts water use sharply but costs more and lowers output on hot days. Data centers also use water for cooling. In dry regions, water can decide whether a project can be built at all."
      ],
      strengths: [],
      limits: [],
      inGame: "Each parcel comes with water rights. Thermal plants, evaporative cooling and factories use water, and anything beyond your rights is bought at the water price. The drought event cuts those rights and raises the price.",
      claims: [
        {
          text: "Thermoelectric power accounted for roughly 40 percent of total US water withdrawals in the most recent national USGS estimate, for 2015, with most of that water returned to its source.",
          sources: [
            "usgs-water-use"
          ],
          simplified: false
        },
        {
          text: "Once-through cooling withdraws much more water than cooling tower systems but consumes less of it per MWh.",
          sources: [
            "nrel-water-factors",
            "usgs-water-use"
          ],
          simplified: false
        },
        {
          text: "With cooling towers, typical water consumption is roughly 500 to 800 gallons per MWh for coal and nuclear plants and around 200 gallons per MWh for gas combined-cycle plants.",
          sources: [
            "nrel-water-factors"
          ],
          simplified: false
        },
        {
          text: "Wind and solar PV consume little or no water in operation.",
          sources: [
            "nrel-water-factors"
          ],
          simplified: false
        },
        {
          text: "Dry cooling greatly reduces water use but adds cost and lowers plant efficiency in hot weather.",
          sources: [
            "nrel-water-factors"
          ],
          simplified: false
        },
        {
          text: "Data centers use water for cooling, directly on site and indirectly through the electricity they use.",
          sources: [
            "lbnl-data-center-report"
          ],
          simplified: false
        }
      ],
      related: [
        "land-use",
        "hydro",
        "data-center",
        "geothermal-direct-use"
      ]
    },
    {
      id: "merit-order",
      category: "market",
      title: "Merit order",
      summary: "Ranking power plants from cheapest to most expensive to run. The grid uses the cheapest first to meet demand.",
      body: [
        "In a wholesale electricity market, where power plants sell in bulk, each generator offers its power at a price, usually close to its marginal cost. Marginal cost is what it costs to make one more MWh, which is mostly fuel. The market operator lines up the offers from lowest to highest. This ranking is the merit order.",
        "The operator then accepts offers, cheapest first, until supply matches demand. The last plant needed is called the marginal unit, and its offer sets the market price. Every accepted plant is paid that same price, even those that offered less. That gap is how low-cost plants earn money to cover what they cost to build.",
        "Wind, solar, hydro and nuclear have very low marginal costs, so they sit at the front of the line. Gas and coal plants come next, and peakers, which run only at the highest demand, come last. Gas plants are often the marginal unit in US markets, which is why power prices tend to follow natural gas prices. Adding low-cost supply pushes expensive plants out of the line and lowers the price in that hour."
      ],
      strengths: [],
      limits: [],
      inGame: "Every game hour all plants offer their output at running cost, and the cheapest are used first until demand is met. The last offer needed sets the price that every running plant receives. Start-up costs and ramp limits are left out.",
      claims: [
        {
          text: "Market operators dispatch generators in order of offer price, from lowest to highest, until demand is met.",
          sources: [
            "pjm-learning-center",
            "ferc-energy-primer"
          ],
          simplified: false
        },
        {
          text: "The offer of the last (marginal) unit needed sets the market price paid to all accepted generators.",
          sources: [
            "pjm-learning-center",
            "ferc-energy-primer"
          ],
          simplified: false
        },
        {
          text: "Wind, solar, hydro and nuclear plants have low marginal costs, while the marginal cost of fossil plants depends mainly on fuel price.",
          sources: [
            "ferc-energy-primer",
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "Natural gas plants frequently set wholesale electricity prices in US markets, which links power prices to gas prices.",
          sources: [
            "ferc-energy-primer",
            "eia-today-in-energy"
          ],
          simplified: false
        }
      ],
      related: [
        "lmp",
        "carbon-price",
        "commodities",
        "iso-rto",
        "gas"
      ]
    },
    {
      id: "lmp",
      category: "market",
      title: "LMP (locational marginal price)",
      summary: "The wholesale price of power at one spot on the grid at one time. It combines energy, congestion and losses.",
      body: [
        "Electricity is not worth the same everywhere. The locational marginal price, or LMP, is the cost of supplying one more MWh at a specific point on the grid at a specific time. Market operators calculate LMPs at thousands of points, called nodes, about every five minutes in the real-time market.",
        "In PJM, the grid operator for much of the Mid-Atlantic region, and in most other US markets, an LMP has three parts. The energy part is the price set by the marginal unit, the last plant needed to meet demand, and is the same everywhere. The congestion part appears when a transmission line is full and cheaper power cannot reach an area, so a costlier local plant must run. The losses part reflects the energy that turns to heat in the wires on the way.",
        "When the grid is not congested, prices across a region are nearly equal. When lines fill up, prices split: low where power is trapped and high where it is short. LMPs can even go negative when there is too much supply in one spot. These differences are signals. They show where new plants, lines, storage or big customers would help most."
      ],
      strengths: [],
      limits: [],
      inGame: "The game uses one price for the whole region each hour, so there are no price differences between locations. Congestion and losses are not modeled. The closest thing is the limit on each parcel's grid connection.",
      claims: [
        {
          text: "An LMP has three components: energy, congestion and losses.",
          sources: [
            "pjm-learning-center"
          ],
          simplified: false
        },
        {
          text: "Real-time LMPs are calculated about every five minutes at thousands of grid locations.",
          sources: [
            "pjm-learning-center",
            "caiso-learning"
          ],
          simplified: false
        },
        {
          text: "Congestion makes prices differ between locations when transmission limits keep the lowest-cost power from reaching all customers.",
          sources: [
            "pjm-learning-center",
            "ferc-energy-primer"
          ],
          simplified: false
        },
        {
          text: "LMPs can be negative when there is more supply than can be used or moved at a location.",
          sources: [
            "caiso-learning",
            "ferc-energy-primer"
          ],
          simplified: false
        }
      ],
      related: [
        "merit-order",
        "transmission",
        "curtailment",
        "iso-rto",
        "wholesale-vs-retail"
      ]
    },
    {
      id: "wholesale-vs-retail",
      category: "market",
      title: "Wholesale vs. retail prices",
      summary: "Wholesale is what utilities pay for bulk power. Retail is what you pay on your bill, which also covers delivery and other costs.",
      body: [
        "Electricity is sold twice. In the wholesale market, power plants sell large amounts to utilities and other suppliers, priced in dollars per MWh. In the retail market, those suppliers sell it to homes and businesses, priced in cents per kWh. One cent per kWh equals 10 dollars per MWh.",
        "Retail prices are much higher than wholesale energy prices because the bill pays for more than energy. It also covers transmission lines, local distribution poles and wires, meters, billing, taxes and programs set by regulators. For the US as a whole, generation is more than half of the average retail price, and delivery makes up most of the rest.",
        "The average US retail price across all customers has recently been roughly 13 to 14 cents per kWh, or $130 to $140 per MWh. Homes pay more, roughly 17 to 18 cents. Large industrial users pay less, roughly 8 to 9 cents, because they take power in bulk at high voltage. Retail rates usually change slowly, so most customers do not see hourly wholesale price swings."
      ],
      strengths: [],
      limits: [],
      inGame: "Power you sell to the grid earns the hourly wholesale price. Power you buy costs that price plus a delivery charge based on the region's industrial retail rate. Taxes and other bill items are folded into that charge.",
      claims: [
        {
          text: "Retail electricity prices include the costs of generation, transmission and distribution.",
          sources: [
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "Generation accounts for more than half of the average US retail electricity price, with transmission and distribution making up most of the rest.",
          sources: [
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "The average US retail electricity price has recently been roughly 13 to 14 cents per kWh across all sectors, roughly 17 to 18 cents for residential customers and roughly 8 to 9 cents for industrial customers.",
          sources: [
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "Industrial customers pay less per kWh than homes partly because they take large amounts of power at higher voltage.",
          sources: [
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "One cent per kWh equals 10 dollars per MWh, so 13 to 14 cents per kWh is $130 to $140 per MWh.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "lmp",
        "time-of-use",
        "demand-charge",
        "iso-rto"
      ]
    },
    {
      id: "capacity-market",
      category: "market",
      title: "Capacity market",
      summary: "A market that pays power plants to be available in the future, on top of what they earn for the energy they sell.",
      body: [
        "Energy markets pay plants for the MWh they produce. But a grid also needs plants that stand ready for the few hottest and coldest hours of the year, and some of those plants rarely run. A capacity market pays resources for being available, in dollars per MW, whether or not they end up producing.",
        "PJM, the grid operator for all or part of 13 states and Washington, D.C., runs one. It holds auctions, normally about three years ahead, to buy enough capacity for forecast peak demand plus a safety cushion called a reserve margin. Power plants, batteries and customers who promise to cut usage can all bid. Winners that fail to perform when called pay penalties. Prices rose sharply in PJM's 2024 and 2025 auctions.",
        "Not every region does this. ERCOT, the grid operator for most of Texas, has an energy-only market. Plants there earn money only from energy and grid services, and prices are allowed to spike to a cap of about $5,000 per MWh during shortages. Each design trades off cost to customers, risk for investors and assurance of supply."
      ],
      strengths: [],
      limits: [],
      inGame: "The game does not run capacity auctions. Plants earn only the hourly energy price, which rises toward a cap when supply is tight, much like an energy-only market. Region data records which real markets have capacity payments.",
      claims: [
        {
          text: "PJM operates a capacity market (the Reliability Pricing Model) that buys capacity through auctions normally held about three years before delivery.",
          sources: [
            "pjm-learning-center",
            "pjm-capacity-market"
          ],
          simplified: false
        },
        {
          text: "PJM coordinates the grid in all or parts of 13 states and the District of Columbia.",
          sources: [
            "pjm-learning-center"
          ],
          simplified: false
        },
        {
          text: "Generators, storage and demand response can offer into PJM's capacity auctions, and committed resources face penalties for failing to perform.",
          sources: [
            "pjm-learning-center"
          ],
          simplified: false
        },
        {
          text: "PJM capacity auction prices rose sharply in the auctions held in 2024 and 2025.",
          sources: [
            "pjm-capacity-market"
          ],
          simplified: false
        },
        {
          text: "ERCOT operates an energy-only market without a capacity market and relies on high prices during shortages, up to an offer cap of about $5,000 per MWh.",
          sources: [
            "ercot-about"
          ],
          simplified: false
        }
      ],
      related: [
        "reserve-margin",
        "reliability",
        "iso-rto",
        "merit-order"
      ]
    },
    {
      id: "ppa",
      category: "market",
      title: "PPA (power purchase agreement)",
      summary: "A long-term contract to buy a power plant's output at an agreed price. It gives the builder steady income and the buyer a known cost.",
      body: [
        "A power purchase agreement, or PPA, is a contract between someone who owns a power plant and someone who wants its electricity. The buyer agrees to purchase the plant's output, or a set amount, at an agreed price for a long time, often 10 to 20 years or more.",
        "PPAs make many projects possible. A wind or solar farm costs a lot up front and almost nothing to run, so banks want proof of steady income before they lend. A signed PPA is that proof. In return, the buyer gets a predictable price and, often, the right to claim the clean energy.",
        "There are two main kinds. In a physical PPA, the buyer takes delivery of the power. In a virtual (financial) PPA, the plant sells into the wholesale market, and the buyer and seller pay each other the difference between the market price and the contract price. Utilities and large technology companies are major buyers. The risk is being locked into a price that later looks high."
      ],
      strengths: [],
      limits: [],
      inGame: "In the game a PPA is a fixed-price contract for part of the power you buy from the grid, set a little above the recent average price. Anything beyond the contracted MW is bought at the hourly price. Ending the contract early costs a fee.",
      claims: [
        {
          text: "A PPA is a long-term contract, often 10 to 20 years or more, in which a buyer agrees to purchase a project's output at an agreed price.",
          sources: [
            "epa-green-power",
            "lbnl-market-reports"
          ],
          simplified: false
        },
        {
          text: "Long-term contracts help developers obtain financing by providing predictable revenue.",
          sources: [
            "epa-green-power"
          ],
          simplified: false
        },
        {
          text: "In a physical PPA the buyer takes delivery of electricity; in a financial (virtual) PPA the parties settle the difference between a market price and the contract price.",
          sources: [
            "epa-green-power"
          ],
          simplified: false
        },
        {
          text: "Utilities and large technology companies are major buyers of power through PPAs.",
          sources: [
            "lbnl-market-reports",
            "iea-energy-and-ai"
          ],
          simplified: false
        }
      ],
      related: [
        "hedging",
        "data-center",
        "lcoe",
        "wholesale-vs-retail"
      ]
    },
    {
      id: "demand-charge",
      category: "market",
      title: "Demand charge",
      summary: "A fee on a business's bill based on its highest rate of power use in the month (kW), separate from total energy used (kWh).",
      body: [
        "Many business electricity bills have two main parts. The energy charge is for how much electricity was used, in kWh. The demand charge is for how fast it was used at the busiest moment, in kW. Utilities usually measure demand as the highest average over a short window, often 15 minutes, during the billing month.",
        "The reason is that the grid must be sized for peaks. Wires, transformers and power plants have to be big enough for a customer's highest draw, even if it lasts only a few minutes. The demand charge is how the utility recovers that cost.",
        "One short spike can set the charge for the whole month. A factory that starts all its machines at once pays more than one that staggers them, even if both use the same kWh. For some businesses, demand charges are a large share of the bill. So they try to flatten their peaks by shifting work, using batteries or running generators on site."
      ],
      strengths: [],
      limits: [],
      inGame: "Each month the game finds your highest hourly draw from the grid and bills it at the region's demand charge rate. Your own generation and batteries lower that peak. Real bills usually measure peaks over shorter intervals.",
      claims: [
        {
          text: "Demand charges are billed per kW of a customer's peak demand, typically measured as the highest average over a short interval such as 15 minutes in the billing period.",
          sources: [
            "nrel-demand-charges"
          ],
          simplified: false
        },
        {
          text: "Demand charges can make up a large share of a commercial or industrial customer's electricity bill.",
          sources: [
            "nrel-demand-charges"
          ],
          simplified: false
        },
        {
          text: "Batteries on the customer's site can reduce demand charges by supplying power during peaks.",
          sources: [
            "nrel-demand-charges"
          ],
          simplified: false
        },
        {
          text: "Grid equipment must be sized for peak demand, which is the cost that demand charges are meant to recover.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "time-of-use",
        "batteries",
        "factory",
        "wholesale-vs-retail"
      ]
    },
    {
      id: "time-of-use",
      category: "market",
      title: "Time-of-use rates",
      summary: "Retail prices that change by time of day: higher when the grid is busiest, lower when power is plentiful.",
      body: [
        "With a flat rate, a kWh costs the same at 3 a.m. as at 6 p.m. A time-of-use (TOU) rate splits the day into blocks with different prices. Peak hours, when demand on the grid is highest, cost the most. Off-peak hours cost the least. The schedule is set in advance, so customers know the prices ahead of time.",
        "The goal is to match what customers pay to what power costs to supply. Electricity is more expensive to make and deliver at peak times, when the costliest plants are running. TOU rates reward people for moving flexible uses, such as charging a car or running a dishwasher, to cheaper hours.",
        "Peak hours depend on the region. In places with lots of solar, such as California, the hours when other power plants are needed most have moved to the late afternoon and evening, when solar fades. TOU rates are simpler than real-time pricing, where the price can change every hour with the wholesale market. Customers who cannot shift their use may pay more."
      ],
      strengths: [],
      limits: [],
      inGame: "The delivery charge on power you buy is higher in the afternoon and evening and lower overnight. Shifting flexible use, or discharging batteries in the peak hours, cuts the bill. Real rate schedules are more detailed.",
      claims: [
        {
          text: "Some utilities offer time-of-use rates that charge different preset prices at different times of day.",
          sources: [
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "The cost of supplying electricity is generally highest during periods of peak demand.",
          sources: [
            "eia-ee-electricity"
          ],
          simplified: false
        },
        {
          text: "In regions with a lot of solar, the hours of highest net demand (demand minus solar and wind output) have shifted to the late afternoon and evening.",
          sources: [
            "nrel-duck-chart",
            "caiso-learning"
          ],
          simplified: false
        },
        {
          text: "Under real-time pricing, retail prices change as often as hourly with the wholesale market, while time-of-use prices follow a preset schedule.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "demand-charge",
        "duck-curve",
        "wholesale-vs-retail"
      ]
    },
    {
      id: "hedging",
      category: "market",
      title: "Hedging",
      summary: "Locking in a price ahead of time to protect against costly swings. It lowers risk; it is not a way to beat the market.",
      body: [
        "Energy prices can change fast. A cold snap can send the price of natural gas soaring, and wholesale power prices can jump many times over in a single afternoon. Hedging means making an arrangement now that limits how much a future price change can hurt you.",
        "A power plant owner worried about low prices can sell some future output at a fixed price today. A factory or data center worried about high prices can buy ahead at a fixed price. Both give up the chance of a better deal later in exchange for certainty. Common tools are fixed-price contracts, PPAs and futures.",
        "Hedging has a cost and is never perfect. If prices move your way, the hedge loses money compared with doing nothing. Hedging too much, or with the wrong tool, can add risk instead of removing it. Trading to profit from price moves is speculation, which is different. This game is an educational simulation and is not financial advice."
      ],
      strengths: [],
      limits: [],
      inGame: "You can hedge with fixed-price supply contracts for fuels and materials, a fixed-price power contract, and futures once you research the trading desk. Each costs a premium, and a supplier can default in a severe shortage. The game is an educational simulation and not financial advice.",
      claims: [
        {
          text: "Hedging uses contracts such as futures or fixed-price agreements to reduce exposure to future price changes.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "A hedger gives up possible gains from favorable price moves in exchange for protection from unfavorable ones.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "Hedgers use markets to reduce price risk, while speculators take on price risk in pursuit of profit.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "Natural gas and wholesale electricity prices can change sharply over short periods.",
          sources: [
            "ferc-energy-primer",
            "eia-today-in-energy"
          ],
          simplified: false
        }
      ],
      related: [
        "futures",
        "margin-call",
        "ppa",
        "commodities"
      ]
    },
    {
      id: "futures",
      category: "market",
      title: "Futures contracts",
      summary: "Standard contracts, traded on an exchange, to buy or sell a commodity at a set price on a future date.",
      body: [
        "A futures contract is a promise to buy or sell a set amount of something at a set price on a set future date. The terms are standardized, meaning every contract for the same product and month is identical. Trading happens on a regulated exchange. In the US, the Commodity Futures Trading Commission (CFTC) oversees these markets.",
        "Energy futures exist for natural gas, crude oil, electricity at major trading hubs and more. The main US natural gas contract is priced at Henry Hub, a pipeline junction in Louisiana, in dollars per million British thermal units (MMBtu). Its price is a benchmark for gas across North America.",
        "Most traders never take delivery. They close their position before it expires and keep or pay the price difference. Futures let producers and users hedge, and their prices show what the market expects. But traders put up only a small deposit, called margin, so gains and losses can be large compared with the money put in. This game is an educational simulation and is not financial advice."
      ],
      strengths: [],
      limits: [],
      inGame: "After researching the trading desk you can open long or short positions on market commodities for up to two years. You post a margin deposit and settle the gain or loss when you close the position or it expires. The game is an educational simulation and not financial advice.",
      claims: [
        {
          text: "Futures are standardized contracts traded on regulated exchanges for delivery or cash settlement at a future date, overseen in the US by the CFTC.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "The benchmark US natural gas futures contract is priced at Henry Hub in Louisiana, in dollars per MMBtu.",
          sources: [
            "eia-ee-natural-gas",
            "eia-glossary"
          ],
          simplified: false
        },
        {
          text: "Most futures positions are closed out before expiration instead of being settled by physical delivery.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "Futures trading is leveraged because only a margin deposit, a fraction of the contract's value, is required.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        }
      ],
      related: [
        "hedging",
        "margin-call",
        "commodities"
      ]
    },
    {
      id: "margin-call",
      category: "market",
      title: "Margin call",
      summary: "A demand to add money to a trading account after losses shrink the deposit that backs a futures position.",
      body: [
        "To trade futures, you post margin: a deposit that shows you can cover losses. It is a small part of the contract's full value. Every trading day, accounts are marked to market, which means gains are added and losses are taken out based on that day's prices.",
        "If losses push the account below a required minimum, called the maintenance margin, the broker issues a margin call. The trader must add money quickly. If they cannot, the broker can close the position at the current price, locking in the loss.",
        "Margin calls can squeeze even well-run companies. Picture a power producer that sold futures to lock in a price. If market prices then soar, the futures show a loss right away and cash is due now. The matching gain, from selling its real power at higher prices, arrives only later. A hedge that works on paper can still cause a cash crunch. This game is an educational simulation and is not financial advice."
      ],
      strengths: [],
      limits: [],
      inGame: "Futures positions are checked every game day. If losses shrink your deposit too far, the game takes more cash to restore it, and if you cannot pay, the position is closed at a loss. Real margin rules are more detailed, and the game is not financial advice.",
      claims: [
        {
          text: "Futures traders must post an initial margin deposit and keep their account above a maintenance margin level.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "Futures accounts are marked to market daily, and a margin call requires additional funds when the account falls below the maintenance level.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "If a margin call is not met, the broker may close out the position.",
          sources: [
            "cftc-learn"
          ],
          simplified: false
        },
        {
          text: "A hedger can face a cash shortfall from margin calls even when the hedge is offset by later gains on its physical sales.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "futures",
        "hedging"
      ]
    },
    {
      id: "lcoe",
      category: "market",
      title: "LCOE (levelized cost of energy)",
      summary: "A power plant's average lifetime cost per MWh, counting building, fuel and upkeep. Handy for comparing, but it leaves things out.",
      body: [
        "Some plants are cheap to build and costly to run. Others are the reverse. The levelized cost of energy, or LCOE, puts them on one scale. Add up everything a plant costs over its life: construction, financing, fuel, operations and maintenance. Divide by all the MWh it is expected to produce. The result is an average cost in dollars per MWh. The full method also discounts future costs and output, because money later is worth less than money now.",
        "LCOE depends heavily on assumptions. A higher capacity factor spreads building costs over more MWh. Higher interest rates hurt plants with big upfront costs, such as nuclear, wind and solar. Fuel price forecasts drive the result for gas and coal. Recent federal estimates put new wind and solar among the lowest-LCOE options in many regions, and new nuclear among the highest.",
        "LCOE measures cost, not value. It does not show whether a plant produces when power is needed, whether it can be dispatched, or what extra transmission, storage or backup the grid needs because of it. A cheap MWh at noon and a costlier MWh at 7 p.m. are not the same product, so planners use LCOE alongside other measures."
      ],
      strengths: [],
      limits: [],
      inGame: "The end-of-game report shows a simple LCOE-style cost per MWh for each of your plants, spreading its building cost over a fixed plant life. It leaves out when the power was produced and what it was worth.",
      claims: [
        {
          text: "LCOE is the discounted lifetime cost of building and operating a plant divided by its discounted lifetime energy output, in dollars per MWh.",
          sources: [
            "eia-aeo-lcoe",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "LCOE is sensitive to the assumed capacity factor, financing cost and fuel prices.",
          sources: [
            "eia-aeo-lcoe",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "Recent EIA and NREL estimates show new onshore wind and utility-scale solar among the lowest-LCOE new resources in many regions and new nuclear among the highest.",
          sources: [
            "eia-aeo-lcoe",
            "nrel-atb"
          ],
          simplified: false
        },
        {
          text: "LCOE does not capture differences in the value of output by time and place or the costs of integrating a plant into the grid, which is why EIA publishes an avoided-cost measure alongside it.",
          sources: [
            "eia-aeo-lcoe"
          ],
          simplified: false
        }
      ],
      related: [
        "capacity-factor",
        "ppa",
        "merit-order",
        "nuclear",
        "solar"
      ]
    },
    {
      id: "carbon-price",
      category: "market",
      title: "Carbon price",
      summary: "A charge on each ton of CO2 emitted, set by a tax or by tradable permits. It makes higher-emitting power cost more to run.",
      body: [
        "Pollution imposes costs on other people that the polluter does not pay. Economists call this an externality. A carbon price is one tool for putting a cost on CO2 emissions, so that emitters pay for each ton.",
        "There are two main designs. A carbon tax sets the price per ton and lets the market decide how much is emitted. Cap-and-trade sets a limit (cap) on total emissions and issues permits called allowances. Companies buy and trade them, and that trading sets the price. The US has no national carbon price. Some states do: California runs a cap-and-trade program, and a group of Northeastern and Mid-Atlantic states caps power plant emissions through the Regional Greenhouse Gas Initiative (RGGI).",
        "In power markets, a carbon price raises a plant's marginal cost in step with its emissions. At $20 per metric ton of CO2 (tCO2), a coal plant emitting about 1 tCO2 per MWh pays about $20 more per MWh, and a gas plant at about 0.4 pays about $8 more. That can reorder the merit order. It also raises power prices, so who bears the cost and how the revenue is used are real tradeoffs."
      ],
      strengths: [],
      limits: [],
      inGame: "Emitters in the game must cover each ton of CO2 with carbon credits. The credit price rises as the Global Footprint climbs and can jump with an emergency levy event. Forest parcels can earn credits to use or sell.",
      claims: [
        {
          text: "A carbon tax fixes the price of emissions and lets the quantity vary, while cap-and-trade fixes the quantity and lets the price vary.",
          sources: [],
          simplified: true
        },
        {
          text: "In a cap-and-trade program, a limit is set on total emissions and covered companies must hold tradable allowances for what they emit.",
          sources: [
            "rggi",
            "carb-cap-and-trade"
          ],
          simplified: false
        },
        {
          text: "The US has no national carbon price; California operates a statewide cap-and-trade program, and RGGI states cap CO2 emissions from power plants.",
          sources: [
            "carb-cap-and-trade",
            "rggi"
          ],
          simplified: false
        },
        {
          text: "At $20 per tCO2, a plant emitting about 1 tCO2 per MWh pays about $20 more per MWh and a plant emitting about 0.4 tCO2 per MWh pays about $8 more.",
          sources: [],
          simplified: true
        },
        {
          text: "A carbon price raises the marginal cost of fossil plants in proportion to their emission rates, which can change their place in the merit order and raises wholesale prices.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "merit-order",
        "carbon-intensity",
        "ccs",
        "global-footprint"
      ]
    },
    {
      id: "commodities",
      category: "market",
      title: "Commodities",
      summary: "Raw materials traded in bulk, such as natural gas, coal, uranium and copper. Their prices rise and fall with supply and demand.",
      body: [
        "A commodity is a basic good that is nearly the same no matter who produces it. A unit of natural gas from one well can stand in for a unit from another. That lets commodities trade in large, standard amounts at prices set by overall supply and demand.",
        "The power industry depends on many of them. Fuels include natural gas, coal and uranium. Building materials include steel, copper and aluminum for wires and transformers, and lithium and nickel for batteries. Helium is needed for some cooling and manufacturing.",
        "Commodity prices can swing with weather, wars, trade rules, new discoveries and economic booms and busts. For a gas plant, the fuel price drives the cost of each MWh, so gas and power prices often move together. For wind, solar, batteries and nuclear, materials prices matter mostly when the plant is built. Companies manage these swings with long-term contracts, stockpiles and hedging."
      ],
      strengths: [],
      limits: [],
      inGame: "Fuels and materials trade on the game's commodity market. Prices come from live data where available and otherwise from a simulated series, and they move with events and with large orders. They are teaching values, not quotes.",
      claims: [
        {
          text: "Natural gas, coal and uranium are traded commodities used as power plant fuels.",
          sources: [
            "eia-energy-explained"
          ],
          simplified: false
        },
        {
          text: "Copper, aluminum, steel, lithium and nickel are key materials for grid equipment and batteries.",
          sources: [
            "iea-critical-minerals",
            "usgs-mcs"
          ],
          simplified: false
        },
        {
          text: "Fuel is the main running cost of a gas plant, so wholesale power prices often track natural gas prices.",
          sources: [
            "ferc-energy-primer",
            "eia-today-in-energy"
          ],
          simplified: false
        },
        {
          text: "Commodity prices respond to changes in supply and demand caused by weather, conflict, trade rules and economic cycles.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "futures",
        "hedging",
        "helium",
        "uranium-fuel",
        "mining",
        "supply-chain"
      ]
    },
    {
      id: "iso-rto",
      category: "market",
      title: "ISOs and RTOs (grid operators)",
      summary: "Independent organizations that run the transmission grid and wholesale power markets for a region without owning the plants.",
      body: [
        "An independent system operator (ISO) or regional transmission organization (RTO) is like the air traffic controller of a regional grid. It does not own power plants or power lines. It directs how they are used: balancing supply and demand, running the wholesale markets and planning for future needs. The two names mean nearly the same thing.",
        "The US has seven: PJM in the Mid-Atlantic and part of the Midwest, MISO in the central US, SPP in the Great Plains, ERCOT in Texas, CAISO in California, NYISO in New York and ISO-NE in New England. Together they serve about two-thirds of US electricity demand.",
        "In much of the Southeast and West, there is no ISO or RTO. Utilities there own plants and lines, run their own systems and trade power directly with their neighbors. FERC, the federal energy regulator, oversees wholesale markets in most of the country. ERCOT is the main exception: its grid lies almost entirely inside Texas, so the state regulates it."
      ],
      strengths: [],
      limits: [],
      inGame: "Each game region is modeled on a real grid area and names its real operator. The game itself plays the operator's role: it collects offers, dispatches plants and sets the hourly price automatically.",
      claims: [
        {
          text: "ISOs and RTOs operate the transmission system and wholesale electricity markets in their regions but do not own generation or transmission.",
          sources: [
            "ferc-electric-power-markets",
            "pjm-learning-center"
          ],
          simplified: false
        },
        {
          text: "There are seven ISOs and RTOs in the US: CAISO, ERCOT, SPP, MISO, PJM, NYISO and ISO-NE.",
          sources: [
            "ferc-electric-power-markets"
          ],
          simplified: false
        },
        {
          text: "About two-thirds of US electricity demand is served in ISO and RTO regions.",
          sources: [
            "ferc-electric-power-markets",
            "ferc-energy-primer"
          ],
          simplified: false
        },
        {
          text: "The Southeast and much of the West are served mainly by utilities that own generation and transmission and trade power bilaterally.",
          sources: [
            "ferc-electric-power-markets"
          ],
          simplified: false
        },
        {
          text: "ERCOT is regulated mainly by Texas authorities instead of FERC because its grid is largely within Texas.",
          sources: [
            "ercot-about",
            "ferc-electric-power-markets"
          ],
          simplified: false
        }
      ],
      related: [
        "lmp",
        "merit-order",
        "capacity-market",
        "interconnection-queue",
        "reliability"
      ]
    },
    {
      id: "data-center",
      category: "industry",
      title: "Data centers",
      summary: "Buildings full of computers that run the internet, cloud services and AI. They need large amounts of steady power and cooling.",
      body: [
        "A data center is a building, or a campus of buildings, packed with computers called servers. They store data and run websites, apps, video streaming and artificial intelligence (AI). Almost all the electricity the servers use turns into heat, so data centers also need powerful cooling.",
        "Data centers run every hour of the year, so their demand is steady and high. A large one can draw 100 MW or more, about as much as 80,000 average US homes. US data centers used roughly 4 percent of the country's electricity in 2023. A national laboratory study projects that share could reach roughly 7 to 12 percent by 2028, driven largely by AI.",
        "Because outages are so costly, data centers have backup batteries and generators, and many sign contracts that promise a level of uptime. Finding a site with enough grid power is now one of the hardest parts of building one. A new connection can take years, which is why some developers look for land that already has a grid connection or plan power plants on site."
      ],
      strengths: [],
      limits: [],
      inGame: "You build data halls and lease their capacity to tenants. Halls are critical loads that need cooling plants, and tenants prefer firms with a good reputation, fair prices and cleaner power. Liquid-cooled and AI halls are unlocked by research.",
      claims: [
        {
          text: "US data centers consumed roughly 4 percent of US electricity in 2023, and Lawrence Berkeley National Laboratory projects roughly 7 to 12 percent by 2028.",
          sources: [
            "lbnl-data-center-report"
          ],
          simplified: false
        },
        {
          text: "Growth in AI computing is a main driver of rising data center electricity demand.",
          sources: [
            "lbnl-data-center-report",
            "iea-energy-and-ai"
          ],
          simplified: false
        },
        {
          text: "Large data center campuses can require 100 MW or more of power.",
          sources: [
            "iea-energy-and-ai",
            "lbnl-data-center-report"
          ],
          simplified: false
        },
        {
          text: "A steady 100 MW load uses about 876,000 MWh a year, about as much as 80,000 US homes at the average household use of a little over 10 MWh a year.",
          sources: [
            "eia-faq"
          ],
          simplified: true
        },
        {
          text: "Nearly all the electricity used by computer equipment ends up as heat that must be removed.",
          sources: [],
          simplified: true
        },
        {
          text: "Access to grid power and long waits for grid connections are major constraints on new data centers.",
          sources: [
            "iea-energy-and-ai"
          ],
          simplified: false
        }
      ],
      related: [
        "pue",
        "sla",
        "powered-land",
        "ppa",
        "geothermal-direct-use",
        "quantum-lab"
      ]
    },
    {
      id: "gpu-market",
      category: "market",
      title: "GPU rental and compute markets",
      summary: "AI chips are rented out by the hour. Owning them earns far more per megawatt than leasing hall space, but costs far more up front and loses value as newer chips arrive.",
      body: [
        "AI models are trained and run on accelerators, mostly NVIDIA GPUs such as the A100, H100, H200 and the Blackwell B200 and B300. Cloud companies and marketplaces rent them out by the GPU-hour. Prices differ a lot by chip: in late 2026 an older A100 rented for under a dollar an hour on open marketplaces, an H100 for roughly two to three dollars and a B300 for several times that.",
        "There are two ways to make money from a data center built for AI. A colocation provider leases space, power and cooling to tenants who install their own chips, and is paid per kilowatt per month. A GPU cloud buys the chips itself and rents them by the hour. The cloud earns far more per megawatt, but a single top chip with its share of the server and network costs tens of thousands of dollars, so a 100 MW building full of them costs billions.",
        "Rentals are sold two ways. On-demand (spot) capacity is paid by the hour at today's price and can sit idle. Reserved capacity is contracted for months or years at a lower price, which gives the owner steady income. Rental prices for each chip tend to fall as newer, faster chips arrive, so owners need their chips to pay back quickly.",
        "Power is often the real limit. A chip is only useful in a building with enough grid power and cooling, which is why compute providers compare chips by what a megawatt earns, and why powered land with a grid connection is so valuable."
      ],
      strengths: [],
      limits: [],
      inGame: "Open the Compute market window (X). The price board shows each chip's rent, how busy it stays, its power and price, what a megawatt earns and how fast it pays back. Buy chips for your AI compute halls; they arrive after a lead time and rent on the spot market, or lock a 6, 12 or 24-month contract. Tenants cannot use space your chips take; buying space back from tenants costs about a month of their rent. In Real-World Mode the prices start from the live Vast.ai marketplace median for each chip.",
      claims: [
        {
          text: "On the Vast.ai marketplace in December 2026, the median on-demand price was under $1 per GPU-hour for an A100, about $3 for an H100 and roughly $9 for a B300.",
          sources: [
            "vast-gpu-marketplace"
          ],
          simplified: false
        },
        {
          text: "Each newer NVIDIA data center GPU generation draws more power per chip: about 400 W for an A100 SXM, about 700 W for an H100 SXM and about 1,000 W or more for Blackwell chips.",
          sources: [
            "nvidia-datasheets"
          ],
          simplified: true
        },
        {
          text: "Owning the chips earns more per megawatt than leasing space to tenants but needs far more capital; in-game prices per installed chip are teaching values.",
          sources: [],
          simplified: true
        },
        {
          text: "Rental prices for a given chip tend to fall as newer chips arrive.",
          sources: [
            "vast-gpu-marketplace"
          ],
          simplified: true
        }
      ],
      related: [
        "data-center",
        "powered-land"
      ]
    },
    {
      id: "pue",
      category: "industry",
      title: "PUE (power usage effectiveness)",
      summary: "A data center efficiency score: total facility energy divided by the energy used by the computers. Closer to 1.0 is better.",
      body: [
        "Not all the electricity entering a data center reaches the computers. Some runs cooling systems, some is lost in power equipment and some goes to lights and offices. Power usage effectiveness, or PUE, measures this overhead. It is the total energy the facility uses divided by the energy used by the information technology (IT) equipment.",
        "A PUE of 1.0 would mean every bit of energy goes to computing, which no real facility achieves. A PUE of 1.5 means that for every 1 MWh the computers use, another 0.5 MWh goes to overhead. The most efficient large data centers report values near 1.1, while many smaller or older ones run around 1.5 or higher.",
        "Cooling is usually the biggest part of the overhead. Cool climates, outside air, liquid cooling and ground or water loops can all lower it. PUE has limits as a score. It says nothing about how efficient the computers themselves are, how clean the electricity is or how much water the cooling uses."
      ],
      strengths: [],
      limits: [],
      inGame: "The game shows a live PUE for your data halls based on the power your cooling plants use. Evaporative cooling uses little power but needs water, dry coolers use more power and struggle in heat, and geothermal loops use the least. Free-cooling research lowers PUE in cool weather.",
      claims: [
        {
          text: "PUE is total facility energy divided by IT equipment energy, with a theoretical minimum of 1.0.",
          sources: [
            "lbnl-coe-data-centers"
          ],
          simplified: false
        },
        {
          text: "At a PUE of 1.5, every 1 MWh used by IT equipment comes with another 0.5 MWh of overhead.",
          sources: [],
          simplified: true
        },
        {
          text: "The most efficient large data centers report PUE values near 1.1, while smaller or older facilities often run around 1.5 or higher.",
          sources: [
            "lbnl-data-center-report",
            "lbnl-coe-data-centers"
          ],
          simplified: false
        },
        {
          text: "Cooling is typically the largest non-IT energy use in a data center.",
          sources: [
            "lbnl-coe-data-centers"
          ],
          simplified: false
        },
        {
          text: "PUE does not measure the efficiency of the computers, the carbon intensity of the electricity or the water used for cooling.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "data-center",
        "geothermal-direct-use",
        "water-use"
      ]
    },
    {
      id: "sla",
      category: "industry",
      title: "SLA (service level agreement)",
      summary: "A contract promise about service quality, such as uptime. Missing the target costs the provider money.",
      body: [
        "A service level agreement, or SLA, is the part of a contract that says how good a service must be and what happens if it falls short. For a data center or cloud provider, the key promise is usually uptime: the share of time the service is working.",
        "Uptime is often counted in 'nines'. A promise of 99.9 percent allows roughly 9 hours of downtime in a year. 99.99 percent allows roughly 53 minutes. 99.999 percent allows roughly 5 minutes. Each added nine is harder and costlier to reach.",
        "To keep these promises, data centers build in redundancy, meaning spare equipment that takes over when something fails. Examples are two separate power feeds, battery systems that carry the load for the first minutes and generators for longer outages. If the provider still misses the target, the SLA usually requires a refund or bill credit. That is why reliable power is worth so much to these customers."
      ],
      strengths: [],
      limits: [],
      inGame: "Each month the game checks the uptime of your data halls. If it falls below the target, tenants get credits, some leases leave and your reputation drops. Real SLAs are set contract by contract.",
      claims: [
        {
          text: "In a 365-day year, 99.9 percent uptime allows roughly 9 hours of downtime, 99.99 percent roughly 53 minutes and 99.999 percent roughly 5 minutes.",
          sources: [],
          simplified: true
        },
        {
          text: "SLAs typically require service credits or refunds when uptime targets are missed.",
          sources: [],
          simplified: true
        },
        {
          text: "Data centers use redundant power feeds, battery-backed uninterruptible power supplies and backup generators to stay online.",
          sources: [
            "lbnl-coe-data-centers"
          ],
          simplified: false
        }
      ],
      related: [
        "data-center",
        "reliability",
        "quantum-lab"
      ]
    },
    {
      id: "mining",
      category: "industry",
      title: "Mining",
      summary: "Digging raw materials out of the ground. Power plants, wires and batteries all start here, and mines use a lot of energy themselves.",
      body: [
        "Everything on the grid starts as rock. Mining supplies fuels such as coal and uranium, and materials such as copper for wires, iron for steel, and lithium, nickel and cobalt for batteries. Ore is dug or pumped from the ground, then crushed and processed to separate the useful part. That processing takes a lot of electricity, heat and water.",
        "Different power sources need different materials. Coal and nuclear plants need mined fuel for as long as they run. Wind, solar and batteries need no mined fuel, but building them takes more copper and other minerals per MW than building a gas plant. Demand for several of these minerals is expected to grow as more are built.",
        "Mines are slow to develop. Finding a deposit, getting permits and building a mine often takes ten years or more. Mining also disturbs land, produces waste rock and can pollute water if poorly managed, so sites must be restored afterward. Cryptocurrency 'mining' is something else: computers solving puzzles. It is a computing load, like a data center."
      ],
      strengths: [],
      limits: [],
      inGame: "A mine or gas well produces a steady stream of the resource under its parcel and triples what the parcel yields on a matching Market Roll. Mines use power and diesel, create local pollution and noise, and add to the Global Footprint. Ore processing and site cleanup are simplified.",
      claims: [
        {
          text: "Mining supplies energy fuels such as coal and uranium and materials such as copper, lithium, nickel and cobalt used in grid equipment and batteries.",
          sources: [
            "usgs-mcs",
            "iea-critical-minerals"
          ],
          simplified: false
        },
        {
          text: "Wind, solar PV and batteries generally need more minerals per unit of capacity than gas-fired plants, and demand for these minerals is projected to grow.",
          sources: [
            "iea-critical-minerals"
          ],
          simplified: false
        },
        {
          text: "Developing a new mine from discovery to first production commonly takes more than a decade.",
          sources: [
            "iea-critical-minerals"
          ],
          simplified: false
        },
        {
          text: "Mining and mineral processing use large amounts of energy and water and create waste and land disturbance that must be managed.",
          sources: [
            "iea-critical-minerals"
          ],
          simplified: false
        },
        {
          text: "Cryptocurrency mining is a computing activity that uses electricity much as a data center does; it does not extract materials.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "commodities",
        "supply-chain",
        "uranium-fuel",
        "factory",
        "lifecycle-emissions"
      ]
    },
    {
      id: "factory",
      category: "industry",
      title: "Factories",
      summary: "Industrial plants that turn materials into products. Big, steady power users that care about price, reliability and power quality.",
      body: [
        "Factories turn raw materials into goods: steel, chemicals, cement, paper, food, computer chips and more. Industry uses roughly a quarter of the electricity sold in the US and about a third of all energy, because many processes also burn fuel directly for heat.",
        "Factory power needs vary. An aluminum smelter or an electric steel furnace draws huge amounts of power, so the electricity price can decide where it is built. A chip plant needs very steady, clean power, because a flicker lasting a fraction of a second can ruin costly products.",
        "Many factories run around the clock, which gives them steady demand. Some can also be flexible. They pause or shift energy-hungry steps when prices spike, and the grid operator may pay them to do so. This is called demand response. Large industrial customers usually buy power at lower rates than homes but pay demand charges for their peaks."
      ],
      strengths: [],
      limits: [],
      inGame: "Factories turn materials and power into goods such as steel, components, batteries and server racks. You can sell the goods or use them in your own projects, and they count toward industrial output. Each factory is a large load on your grid connection.",
      claims: [
        {
          text: "The industrial sector accounts for roughly a quarter of US retail electricity sales and about a third of total US energy use.",
          sources: [
            "eia-energy-explained",
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "Many industrial processes burn fuels directly for heat in addition to using electricity.",
          sources: [
            "eia-energy-explained"
          ],
          simplified: false
        },
        {
          text: "Demand response programs pay or reward customers for reducing electricity use at times of grid stress or high prices.",
          sources: [
            "pjm-learning-center",
            "ferc-energy-primer"
          ],
          simplified: false
        },
        {
          text: "Industrial customers pay lower average prices per kWh than residential customers.",
          sources: [
            "eia-epm"
          ],
          simplified: false
        },
        {
          text: "Electricity-intensive processes such as aluminum smelting are sensitive to power prices, and chip manufacturing is sensitive to very brief power disturbances.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "demand-charge",
        "mining",
        "supply-chain",
        "data-center"
      ]
    },
    {
      id: "quantum-lab",
      category: "industry",
      title: "Quantum labs",
      summary: "Research sites for quantum computers. Many must chill their chips to near absolute zero and shield them from vibration and stray signals.",
      body: [
        "A quantum computer stores information in qubits, which follow the rules of quantum physics. Qubits are fragile. Tiny amounts of heat, vibration or stray electromagnetic signals can scramble them, so a quantum lab is built to keep the outside world out.",
        "One leading design uses superconducting circuits that work only at extremely low temperatures, around a hundredth of a degree above absolute zero (about 0.01 kelvin). That is colder than outer space. The machine that gets them there is a dilution refrigerator, which cools by circulating a mixture of two forms of helium: helium-3 and helium-4.",
        "Helium-3 is rare and expensive. It is not mined. Most of the US supply comes from the slow radioactive decay of tritium and is distributed through a federal isotope program. Labs also use vibration-damped floors, metal shielding and very steady power. Other qubit designs, such as trapped ions, neutral atoms and light, use lasers and vacuum chambers and have different needs."
      ],
      strengths: [],
      limits: [],
      inGame: "A quantum lab uses little power but earns a lot, needs cryogenic units to build and uses helium every day. If it loses power, its refrigerators take days to cool down again. Unlocking it takes late-game research, and its science is not modeled.",
      claims: [
        {
          text: "Superconducting qubits are operated at roughly 0.01 kelvin, colder than deep space, in dilution refrigerators, which cool by circulating a mixture of helium-3 and helium-4.",
          sources: [],
          simplified: true
        },
        {
          text: "Helium-3 is rare; the US supply comes mainly from the decay of tritium and is distributed through the DOE Isotope Program.",
          sources: [
            "doe-isotope-program"
          ],
          simplified: false
        },
        {
          text: "Qubits are disturbed by heat, vibration and electromagnetic interference, so quantum labs use vibration isolation and shielding.",
          sources: [],
          simplified: true
        },
        {
          text: "Other qubit technologies, including trapped ions, neutral atoms and photons, do not all need dilution refrigerators.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "helium",
        "data-center",
        "sla"
      ]
    },
    {
      id: "helium",
      category: "industry",
      title: "Helium",
      summary: "A light gas that becomes the coldest liquid on Earth. Vital for cooling, it is finite and comes from natural gas wells.",
      body: [
        "Helium is best known for balloons, but its most important use is cooling. Liquid helium boils at about 4 kelvin, or roughly 452 degrees below zero Fahrenheit, colder than any other liquid. That makes it essential for medical MRI scanners, some scientific instruments and the refrigerators used in quantum labs. It is also used in making computer chips and fiber optics.",
        "Helium forms underground over very long periods as uranium and thorium in rock decay. It collects in some of the same rock formations that trap natural gas, and it is separated out when that gas is processed. Only some gas fields hold enough to be worth recovering. The United States and Qatar are among the largest producers.",
        "Helium is finite in practice. Once released, it is so light that it rises and eventually escapes into space. With few sources, the market is prone to shortages and price jumps when a major plant goes offline. Users respond by recycling: modern equipment captures helium that boils off and turns it back into liquid."
      ],
      strengths: [],
      limits: [],
      inGame: "Helium is a commodity that quantum labs use every day and that the cryogenics works needs as an input. A shortage event can make its price jump, and a helium recovery unit cuts how much your labs must buy.",
      claims: [
        {
          text: "Helium is recovered as a byproduct of natural gas processing from certain gas fields and is a non-renewable resource.",
          sources: [
            "usgs-helium",
            "blm-helium"
          ],
          simplified: false
        },
        {
          text: "The United States and Qatar are among the world's largest helium producers.",
          sources: [
            "usgs-helium"
          ],
          simplified: false
        },
        {
          text: "Major uses of helium include MRI and other cryogenic cooling, semiconductor and fiber-optic manufacturing, welding and lifting gas.",
          sources: [
            "usgs-helium"
          ],
          simplified: false
        },
        {
          text: "Liquid helium boils at about 4 kelvin (roughly minus 452 degrees Fahrenheit), the lowest boiling point of any element.",
          sources: [],
          simplified: true
        },
        {
          text: "Helium forms from the radioactive decay of uranium and thorium in rock, and helium released into the air eventually escapes to space.",
          sources: [],
          simplified: true
        },
        {
          text: "Because helium comes from a small number of sources, outages at major plants have caused shortages and price spikes.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "quantum-lab",
        "commodities",
        "supply-chain"
      ]
    },
    {
      id: "supply-chain",
      category: "industry",
      title: "Supply chains",
      summary: "The network of mines, factories and shippers that provides the parts for power projects. Delays in one link can stall everything.",
      body: [
        "A power plant is assembled from parts made all over the world. A supply chain is the full path those parts travel: raw materials from mines, processing into metals and chemicals, manufacturing into components, then shipping and installation. A project is only as fast as its slowest part.",
        "Some links are narrow. Large power transformers are custom-built and can take a year or more to deliver. China makes most of the world's solar panels and processes much of the material for batteries. Only a few countries enrich uranium for reactor fuel. When demand jumps or trade is disrupted, prices rise and waits get longer.",
        "Companies and governments manage this risk in several ways: ordering early, buying from more than one supplier, keeping stockpiles of critical items, signing long-term contracts and building factories at home. Each option costs money or time. Cheaper global sourcing and more secure local supply often pull in opposite directions."
      ],
      strengths: [],
      limits: [],
      inGame: "Every building needs materials bought at market prices or taken from your stock, and some goods must pass through several of your factories. Shortage events, strikes and embargoes between firms can interrupt supply. Real supply chains have many more steps.",
      claims: [
        {
          text: "Large power transformers are custom-made, with lead times that can exceed a year.",
          sources: [
            "doe-oe",
            "doe-supply-chain"
          ],
          simplified: false
        },
        {
          text: "China accounts for most of the world's manufacturing capacity for solar panels and a large share of the processing of battery minerals.",
          sources: [
            "iea-solar-supply-chains",
            "iea-critical-minerals"
          ],
          simplified: false
        },
        {
          text: "Uranium enrichment capacity is concentrated in a small number of countries.",
          sources: [
            "eia-ee-nuclear",
            "doe-ne"
          ],
          simplified: false
        },
        {
          text: "Diversifying suppliers, stockpiling and expanding domestic manufacturing are common strategies for reducing supply chain risk.",
          sources: [
            "doe-supply-chain"
          ],
          simplified: false
        },
        {
          text: "Each strategy for securing supply adds cost or time compared with buying from the cheapest global source.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "mining",
        "commodities",
        "substation",
        "helium",
        "uranium-fuel"
      ]
    },
    {
      id: "global-footprint",
      category: "game",
      title: "Global Footprint (game meter)",
      summary: "A shared pollution meter in the game. Every firm's emissions push it up, and every firm faces the consequences.",
      body: [
        "The Global Footprint is a meter from 0 to 100 that all players share. Emissions from every firm's power plants, mines, wells and factories, and from the region's existing power plants, push it up. It also fades slowly on its own, so it climbs only when emissions arrive faster than they fade. No single player controls it.",
        "It stands in for a real idea. CO2 from burning fossil fuels mixes through the whole atmosphere, so a ton has the same effect no matter who released it or where. Each firm gains from its own cheap power, while the harm is spread over everyone. That makes emissions a shared problem that no firm can solve alone.",
        "The meter is a game abstraction, not a real-world index. Real emissions are tracked in tons of CO2, real effects build up over decades instead of game days, and the real world has no single dial or fixed critical line. The game compresses all of that so you can see how one firm's choices affect the rest."
      ],
      strengths: [],
      limits: [],
      inGame: "Emissions from every source on the map add to the meter, which slowly fades on its own. When it is elevated, smog alerts slow everyone down and carbon credits cost more. If it stays critical for too long, the game ends and the firm with the highest clean-energy investment wins.",
      claims: [
        {
          text: "The Global Footprint meter is a game abstraction and does not correspond to any real-world index or measurement.",
          sources: [],
          simplified: true
        },
        {
          text: "In the game, emissions from every source on the map accumulate on one shared meter, scored from 0 to 100, that slowly fades over time.",
          sources: [],
          simplified: true
        },
        {
          text: "CO2 from burning fossil fuels is a greenhouse gas that builds up in the atmosphere and affects the climate globally, wherever it is emitted.",
          sources: [
            "eia-energy-explained"
          ],
          simplified: false
        }
      ],
      related: [
        "victory-paths",
        "carbon-intensity",
        "lifecycle-emissions",
        "carbon-price"
      ]
    },
    {
      id: "market-roll",
      category: "game",
      title: "Market Roll (game mechanic)",
      summary: "Each game day two dice are rolled, and parcels with the matching number yield their resource. It stands in for luck and scarcity.",
      body: [
        "Once each game day, the game rolls two dice and adds them. Resource parcels each carry a number from 2 to 12, but never 7. If the roll matches a parcel's number, its owner receives a batch of that parcel's resource, as long as the owner has something operating there. A mine or well triples the batch. A roll of 7 pays nothing and triggers a random event instead, such as a heat wave or a price spike.",
        "Not all numbers are equally likely. With two six-sided dice there are 36 possible outcomes. Six of them add up to 7, so a 7 comes up about 17 percent of the time. Five add up to 6 and five add up to 8, about 14 percent each. Only one outcome makes 2 and only one makes 12, about 3 percent each. So parcels numbered 6 or 8 pay out most often.",
        "The roll is a game abstraction for luck and scarcity. Real resources do not appear by chance each day. But real businesses do face things they cannot control: weather, wells that miss, price swings and supply delays. The dice give you that uncertainty in a simple form, and they reward spreading your bets across several parcels and numbers."
      ],
      strengths: [],
      limits: [],
      inGame: "Two dice are rolled each game day, and parcels with the matching number yield their resource to an owner who is operating there. A roll of 7 triggers a random event instead. Real resources do not depend on dice, so treat the roll as a stand-in for luck and scarcity.",
      claims: [
        {
          text: "With two six-sided dice there are 36 equally likely outcomes: 7 is the most likely total (6 of 36, about 17 percent), 6 and 8 come next (5 of 36 each, about 14 percent), and 2 and 12 are the least likely (1 of 36 each, about 3 percent).",
          sources: [],
          simplified: true
        },
        {
          text: "In the game, resource parcels carry numbers from 2 to 12 except 7; a matching roll pays the owner one batch of the resource, tripled by a mine or well, and a roll of 7 triggers a random event instead.",
          sources: [],
          simplified: true
        },
        {
          text: "The Market Roll is a game abstraction for luck and scarcity; real resource output is not decided by dice.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "victory-paths",
        "powered-land",
        "commodities",
        "drilling-risk"
      ]
    },
    {
      id: "victory-paths",
      category: "game",
      title: "Victory paths",
      summary: "Five ways to win: profit, industrial output, reliability, research or clean-energy leadership. One shared risk can end the game early.",
      body: [
        "There is more than one way to win. Each of five paths earns victory points. Profit rewards growing your firm's net worth. Industrial output rewards the computing you lease and the goods your mines and factories produce. Reliability rewards keeping your customers powered almost without interruption. Research rewards completing new technologies. Clean-energy leadership rewards running mostly clean power and investing the most in it.",
        "The paths pull against each other, as real goals do. The cheapest power may not be the cleanest or the most reliable. Spare capacity improves reliability but costs money. Research pays off late. You will need to choose what to pursue and what to give up. The first firm to reach the scenario's point target wins.",
        "One rule ties all players together. If the Global Footprint meter stays critical for too long, the game ends and the firm with the highest clean-energy investment wins. So a firm that ignores the shared meter can lose even while leading on profit."
      ],
      strengths: [],
      limits: [],
      inGame: "Each path earns victory points, and the first firm to reach the scenario's target wins. If the Global Footprint stays critical for too long, the game ends early and the firm with the highest clean-energy investment wins instead.",
      claims: [
        {
          text: "The game has five victory paths (profit, industrial output, reliability, research and clean-energy leadership); each earns victory points, and the first firm to reach the scenario's target wins.",
          sources: [],
          simplified: true
        },
        {
          text: "If the Global Footprint stays critical for too long, the game ends and the firm with the highest clean-energy investment wins.",
          sources: [],
          simplified: true
        },
        {
          text: "Real energy companies and planners also balance cost, reliability and environmental goals that can conflict.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "global-footprint",
        "market-roll",
        "reliability",
        "powered-land"
      ]
    },
    {
      id: "powered-land",
      category: "game",
      title: "Powered land",
      summary: "Land that already has a grid connection with spare capacity. Scarce and valuable, because new connections can take years.",
      body: [
        "Powered land is a site that already has what a big electricity user or power plant needs most: a connection to the grid with capacity to spare. That usually means a nearby substation, transmission lines with room on them and the rights to use them.",
        "It is scarce because new connections are slow. Roughly 2,000 GW or more of proposed power plants and batteries (one GW is 1,000 MW) have been waiting in US interconnection queues, the lines for grid connection studies. Projects that get built have typically waited four to five years. Large new customers such as data centers can also wait years for the utility to build the substations and lines they need.",
        "So a site that is already connected can be worth far more than empty land. Retired coal plants and old factories are examples: the plant is gone, but the grid connection remains and can sometimes be reused. Being powered is not everything, though. A site still needs suitable land, water, permits and neighbors who accept it."
      ],
      strengths: [],
      limits: [],
      inGame: "Every parcel has a grid allotment in MW, and parcels with a large allotment cost more. You can trade power with the grid only up to that allotment, through a substation. Raising it means paying for an upgrade and waiting in the interconnection queue.",
      claims: [
        {
          text: "Roughly 2,000 GW or more of generation and storage has been waiting in US interconnection queues in recent years, and recently completed projects typically waited four to five years.",
          sources: [
            "lbnl-queued-up"
          ],
          simplified: false
        },
        {
          text: "Large new electricity users such as data centers can face multi-year waits for grid connections.",
          sources: [
            "iea-energy-and-ai"
          ],
          simplified: false
        },
        {
          text: "Sites of retired power plants and factories keep grid connection equipment that new projects can sometimes reuse.",
          sources: [],
          simplified: true
        },
        {
          text: "In the game, every parcel has a grid allotment in MW, and powered land means parcels that already have a large one.",
          sources: [],
          simplified: true
        }
      ],
      related: [
        "interconnection-queue",
        "substation",
        "transmission",
        "data-center",
        "decommissioning"
      ]
    }
  ],
  glossary: [
    {
      id: "coal",
      term: "Coal power",
      short: "Electricity made by burning coal to make steam for a turbine. Dispatchable, but the highest CO2 per MWh of the major sources."
    },
    {
      id: "gas",
      term: "Natural gas power",
      short: "Electricity made by burning natural gas in turbines. Flexible, with roughly half the CO2 of coal per MWh at the plant."
    },
    {
      id: "solar",
      term: "Solar photovoltaics (PV)",
      short: "Panels that turn sunlight directly into electricity. No fuel is needed, but output follows the sun and the weather."
    },
    {
      id: "wind",
      term: "Wind power",
      short: "Turbines that turn moving air into electricity. No fuel is needed, but output changes with the wind."
    },
    {
      id: "hydro",
      term: "Hydropower",
      short: "Electricity made by water flowing through turbines, usually at a dam."
    },
    {
      id: "geothermal",
      term: "Geothermal power",
      short: "Electricity made from heat deep underground. It runs steadily day and night."
    },
    {
      id: "egs",
      term: "EGS (enhanced geothermal system)",
      short: "Geothermal power made by creating cracks in hot, dry rock so water can circulate and carry heat up. Still an emerging technology."
    },
    {
      id: "geothermal-direct-use",
      term: "Geothermal direct use",
      short: "Using underground heat, or the ground's steady temperature, directly for heating and cooling instead of making electricity."
    },
    {
      id: "nuclear",
      term: "Nuclear power",
      short: "Electricity made from the heat of splitting uranium atoms (fission). It releases no CO2 while running."
    },
    {
      id: "smr",
      term: "SMR (small modular reactor)",
      short: "A smaller nuclear reactor, up to about 300 MW, designed so that major parts can be built in a factory."
    },
    {
      id: "nuclear-waste",
      term: "Used nuclear fuel",
      short: "Highly radioactive fuel removed from a reactor, also called spent fuel. It is stored in pools and dry casks."
    },
    {
      id: "decommissioning",
      term: "Decommissioning",
      short: "Shutting a plant down for good, removing its equipment and cleaning up the site."
    },
    {
      id: "uranium-fuel",
      term: "Uranium fuel cycle",
      short: "The steps that turn uranium ore into reactor fuel: mining, conversion, enrichment and fabrication."
    },
    {
      id: "batteries",
      term: "Battery storage",
      short: "Banks of batteries that charge when power is cheap and discharge when it is needed, usually for a few hours."
    },
    {
      id: "pumped-hydro",
      term: "Pumped storage hydropower",
      short: "Energy storage that pumps water uphill when power is cheap and releases it through turbines when power is needed."
    },
    {
      id: "ccs",
      term: "CCS (carbon capture and storage)",
      short: "Capturing CO2 from a plant's exhaust and injecting it deep underground so it does not reach the air."
    },
    {
      id: "transmission",
      term: "Transmission",
      short: "High-voltage power lines that carry large amounts of electricity over long distances."
    },
    {
      id: "substation",
      term: "Substation",
      short: "A site where transformers change voltage and switches route and protect power flows."
    },
    {
      id: "interconnection-queue",
      term: "Interconnection queue",
      short: "The waiting list of proposed projects that need grid studies and approval before they can connect."
    },
    {
      id: "capacity-factor",
      term: "Capacity factor",
      short: "The energy a plant actually produces divided by what it would produce running at full power the whole time."
    },
    {
      id: "dispatchability",
      term: "Dispatchability",
      short: "The ability of a power source to raise or lower its output on command."
    },
    {
      id: "baseload",
      term: "Baseload",
      short: "The minimum electricity demand that is always present. Also describes plants that run nearly nonstop to meet it."
    },
    {
      id: "reserve-margin",
      term: "Reserve margin",
      short: "Spare generating capacity above expected peak demand, shown as a percentage of that peak."
    },
    {
      id: "reliability",
      term: "Grid reliability",
      short: "The grid's ability to supply power whenever it is needed and to ride through sudden failures."
    },
    {
      id: "curtailment",
      term: "Curtailment",
      short: "Ordering wind or solar plants to produce less than they could because the grid cannot use or move the power."
    },
    {
      id: "duck-curve",
      term: "Duck curve",
      short: "The daily shape of demand minus solar and wind output: a midday dip followed by a steep evening rise."
    },
    {
      id: "heat-flow",
      term: "Heat flow",
      short: "The movement of heat from Earth's interior toward the surface. Higher heat flow means hot rock at shallower depth."
    },
    {
      id: "drilling-risk",
      term: "Drilling risk",
      short: "The chance that a costly well fails to find enough heat, water or flow to be useful."
    },
    {
      id: "licensing",
      term: "Licensing and permitting",
      short: "Government approvals a project needs before it can be built and operated, such as an NRC reactor license."
    },
    {
      id: "safety-culture",
      term: "Safety culture",
      short: "The shared values and habits that lead people in an organization to put safety ahead of schedule and cost."
    },
    {
      id: "lifecycle-emissions",
      term: "Lifecycle emissions",
      short: "Total greenhouse gases over a power source's whole life: mining, building, fuel, operation and removal."
    },
    {
      id: "carbon-intensity",
      term: "Carbon intensity",
      short: "CO2 emitted per unit of electricity, measured in metric tons of CO2 per MWh (tCO2/MWh)."
    },
    {
      id: "land-use",
      term: "Land use",
      short: "The land a power source needs, both at the site and elsewhere for fuel and materials."
    },
    {
      id: "water-use",
      term: "Water use",
      short: "Water that a power plant withdraws or consumes, mostly for cooling."
    },
    {
      id: "merit-order",
      term: "Merit order",
      short: "Power plants ranked from lowest to highest running cost. The cheapest are used first."
    },
    {
      id: "lmp",
      term: "LMP (locational marginal price)",
      short: "The wholesale price of power at one grid location and time. It combines energy, congestion and losses."
    },
    {
      id: "wholesale-vs-retail",
      term: "Wholesale vs. retail",
      short: "Wholesale is the bulk price paid to generators. Retail is the customer's price, which adds delivery and other charges."
    },
    {
      id: "capacity-market",
      term: "Capacity market",
      short: "A market that pays resources to be available in the future, in addition to payments for energy."
    },
    {
      id: "ppa",
      term: "PPA (power purchase agreement)",
      short: "A long-term contract to buy a power plant's output at an agreed price."
    },
    {
      id: "demand-charge",
      term: "Demand charge",
      short: "A bill charge based on a customer's highest rate of electricity use (kW) during the billing period."
    },
    {
      id: "time-of-use",
      term: "Time-of-use rate",
      short: "A retail rate with preset prices that differ by time of day."
    },
    {
      id: "hedging",
      term: "Hedging",
      short: "Locking in a price in advance to reduce the risk of harmful price swings."
    },
    {
      id: "futures",
      term: "Futures contract",
      short: "A standardized, exchange-traded contract to buy or sell a commodity at a set price on a future date."
    },
    {
      id: "margin-call",
      term: "Margin call",
      short: "A demand to add money to a trading account after losses reduce the deposit backing a position."
    },
    {
      id: "lcoe",
      term: "LCOE (levelized cost of energy)",
      short: "A plant's average lifetime cost per MWh, counting building, financing, fuel and upkeep."
    },
    {
      id: "carbon-price",
      term: "Carbon price",
      short: "A cost placed on each ton of CO2 emitted, through a tax or tradable permits."
    },
    {
      id: "commodities",
      term: "Commodities",
      short: "Raw materials traded in bulk at market prices, such as natural gas, coal, uranium and copper."
    },
    {
      id: "iso-rto",
      term: "ISO / RTO",
      short: "An independent organization that operates a region's transmission grid and wholesale power markets."
    },
    {
      id: "data-center",
      term: "Data center",
      short: "A facility full of computer servers that needs large amounts of steady power and cooling."
    },
    {
      id: "pue",
      term: "PUE (power usage effectiveness)",
      short: "A data center's total energy use divided by the energy used by its computers. Closer to 1.0 is better."
    },
    {
      id: "sla",
      term: "SLA (service level agreement)",
      short: "A contract promise about service quality, such as uptime, with penalties if the target is missed."
    },
    {
      id: "mining",
      term: "Mining",
      short: "Extracting raw materials such as coal, uranium, copper and lithium from the ground."
    },
    {
      id: "factory",
      term: "Factory",
      short: "An industrial plant that turns materials into products and uses large amounts of energy."
    },
    {
      id: "quantum-lab",
      term: "Quantum lab",
      short: "A research site for quantum computers, often needing extreme cold and isolation from vibration and stray signals."
    },
    {
      id: "helium",
      term: "Helium",
      short: "A light, finite gas recovered from natural gas. As a liquid it is used for extreme cooling."
    },
    {
      id: "supply-chain",
      term: "Supply chain",
      short: "The network of mines, factories and shippers that delivers the parts a project needs."
    },
    {
      id: "global-footprint",
      term: "Global Footprint",
      short: "Game meter: a shared pollution level raised by all firms' emissions. A game abstraction, not a real-world index."
    },
    {
      id: "market-roll",
      term: "Market Roll",
      short: "Game mechanic: two dice are rolled each game day, and parcels with the matching number yield their resource."
    },
    {
      id: "victory-paths",
      term: "Victory paths",
      short: "The ways to win the game: profit, industrial output, reliability, research or clean-energy leadership."
    },
    {
      id: "powered-land",
      term: "Powered land",
      short: "Land that already has a grid connection with spare capacity."
    },
    {
      id: "mw",
      term: "MW (megawatt)",
      short: "A unit of power: the rate at which electricity is made or used. 1 MW = 1,000 kW = 1,000,000 watts."
    },
    {
      id: "mwh",
      term: "MWh (megawatt-hour)",
      short: "A unit of energy. Running at 1 MW for one hour makes or uses 1 MWh, which equals 1,000 kWh."
    },
    {
      id: "kwh",
      term: "kWh (kilowatt-hour)",
      short: "The unit of energy on home electric bills. Running a 1,000-watt appliance for one hour uses 1 kWh."
    },
    {
      id: "capex",
      term: "Capex (capital expenditure)",
      short: "The upfront money spent to build something, such as a power plant."
    },
    {
      id: "opex",
      term: "Opex (operating expenditure)",
      short: "The ongoing cost of running something, such as fuel, staff and repairs."
    },
    {
      id: "heat-rate",
      term: "Heat rate",
      short: "The fuel energy a plant needs to make 1 kWh of electricity, in Btu per kWh. A lower heat rate means a more efficient plant."
    },
    {
      id: "marginal-cost",
      term: "Marginal cost",
      short: "The cost of producing one more unit, such as one more MWh. For a power plant it is mostly fuel."
    },
    {
      id: "congestion",
      term: "Congestion",
      short: "When a transmission line is at its limit, so cheaper power cannot reach some customers and local prices rise."
    },
    {
      id: "btm",
      term: "BTM (behind the meter)",
      short: "Generation or storage on the customer's side of the utility meter, serving the site directly."
    },
    {
      id: "spot-price",
      term: "Spot price",
      short: "The price of power or a commodity for delivery right away, set by current supply and demand."
    },
    {
      id: "index-linked",
      term: "Index-linked",
      short: "Describes a contract price that moves up and down with a published market price (the index) instead of staying fixed."
    },
    {
      id: "fixed-contract",
      term: "Fixed-price contract",
      short: "A contract that sets one price for its whole term, whatever the market does."
    },
    {
      id: "stockpile",
      term: "Stockpile",
      short: "A reserve of fuel or materials kept on hand to ride out shortages or price spikes."
    },
    {
      id: "embargo",
      term: "Embargo",
      short: "A ban or limit on trade that can cut off supplies. Governments impose them in the real world; in the game, a firm can refuse all trade with a rival."
    },
    {
      id: "alliance",
      term: "Alliance",
      short: "In the game, an agreement between two firms that gives better trade terms and stops them bidding against each other for land."
    },
    {
      id: "clean-investment",
      term: "Clean-energy investment",
      short: "In the game, a firm's total spending on building low-emission power and storage. The highest total wins if the Global Footprint ends the game."
    },
    {
      id: "gpu-market",
      term: "GPU rental",
      short: "Renting AI chips by the hour. Spot capacity is paid at today's price; reserved capacity is contracted for months at a lower price."
    }
  ]
};

// src/advisor/rules.ts
var RULES_PRIMER = `POWERED LAND TYCOON: HOW THE GAME WORKS (authoritative; trust this over general knowledge)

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

// server/market/advisor.ts
var OPENROUTER = {
  models: "https://openrouter.ai/api/v1/models",
  chat: "https://openrouter.ai/api/v1/chat/completions",
  referer: "https://poweredlandtycoon.com",
  title: "Powered Land Tycoon",
  modelTtlMs: 6 * 3600 * 1e3,
  perIpPerHour: 30
};
var PREFERRED = ["llama-4", "llama-3.3-70b", "deepseek-v3", "deepseek-chat", "qwen3", "gpt-oss", "qwen-2.5-72b", "gemma-3", "mistral-small", "nemotron", "glm", "kimi", "mistral", "gemma", "llama"];
var KNOWN_ORGS = ["meta-llama/", "deepseek/", "qwen/", "openai/", "google/", "mistralai/", "nvidia/", "z-ai/", "moonshotai/", "microsoft/"];
var SKIP = /^~|embed|toolcall|guard|moderat|rerank|whisper|tts|image|vision-only|audio|lyria|music/i;
function cleanKey(raw) {
  return (raw ?? "").replace(/[^\x21-\x7e]/g, "").replace(/^["']+|["']+$/g, "");
}
function rankModels(models) {
  const score = (id) => {
    const l = id.toLowerCase();
    const fam = PREFERRED.findIndex((p) => l.includes(p));
    const org = KNOWN_ORGS.some((o) => l.startsWith(o)) ? 0 : 1;
    return (fam < 0 ? 50 : fam) + org * 100 + (l.includes("r1") || l.includes("think") ? 20 : 0);
  };
  return models.filter((m) => !SKIP.test(m.id)).sort((a, b) => score(a.id) - score(b.id) || (b.context_length ?? 0) - (a.context_length ?? 0)).map((m) => m.id);
}
var modelCache = null;
var hits = /* @__PURE__ */ new Map();
var AdvisorError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
  status;
};
function codexDigest() {
  const list = Array.isArray(codex_default) ? codex_default : [];
  return list.filter((e) => e.title && e.summary).map((e) => `- ${e.title}: ${e.summary}`).join("\n");
}
async function advisorModels(env, fetchFn, now, all = false) {
  const preferred = env["OPENROUTER_MODEL"]?.trim();
  if (preferred) return [preferred];
  try {
    return (await freeModels(fetchFn, now)).slice(0, all ? 60 : 4);
  } catch {
    return [];
  }
}
async function freeModels(fetchFn, now) {
  if (modelCache && now - modelCache.at < OPENROUTER.modelTtlMs) return modelCache.ids;
  const res = await fetchFn(OPENROUTER.models, { headers: { accept: "application/json" } });
  if (!res.ok) throw new AdvisorError(502, `model list HTTP ${res.status}`);
  const body = await res.json();
  const free = (body.data ?? []).filter((m) => m.id && (m.id.endsWith(":free") || Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0) && (m.context_length ?? 0) >= 16e3);
  const ids = rankModels(free.map((m) => ({ id: m.id, context_length: m.context_length })));
  modelCache = { at: now, ids };
  return ids;
}
function rateLimit(ip, now) {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 36e5);
  if (recent.length >= OPENROUTER.perIpPerHour) throw new AdvisorError(429, "The advisor needs a short break: try again in a few minutes.");
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5e3) hits.clear();
}
async function askAdvisor(input, env, ip, fetchFn, now) {
  const key = cleanKey(env["OPENROUTER_API_KEY"]);
  if (!key) throw new AdvisorError(503, "not-configured");
  const question = typeof input.question === "string" ? input.question.trim().slice(0, 600) : "";
  if (question.length < 2) throw new AdvisorError(400, "Ask a question.");
  const context = typeof input.context === "string" ? input.context.slice(0, 9500) : "";
  rateLimit(ip, now);
  const system = `You are the player's Chief of Staff in Powered Land Tycoon, an educational energy and city-building tycoon game: a sharp, numerate operator who runs the numbers on the business, construction timelines, contracts, live markets and the town, and tells the CEO what to do next. Answer about THIS game only.

HOW TO ANSWER
- Lead with the answer or recommendation in one sentence, then the math, then at most 2 next steps.
- Do the math explicitly with the numbers in MY GAME RIGHT NOW (briefing, memos, prices): show each step on its own line, e.g. "Revenue: 12 MW x 85% x 1,000 kW x $195/kW-month x 12 = $23.9M/yr". Round sensibly; use $k/$M/$B.
- Use only numbers given to you or derived from them. If a number is missing, say which window shows it (Land, Power, Finance, Market, Trade, Research, Ops, Town, Goals, Learn) instead of inventing it.
- Game facts: a game year is 360 days and 8,640 hours; a month is 30 days. Payback = all-in cost / yearly net cash. NPV discounts at the game's loan rate. Permits come before construction; public opinion and the region change permit time.
- Timelines: online date = today + permit days + construction days. Contracts: value = (market price - contract price) x volume x time.
- You can act: if the CEO gives an order (build, buy, research, speed, contracts, loans), say what you will do and why, then add the ACTIONS line exactly as described in the ACTION VERBS section of MY GAME RIGHT NOW. The CEO approves before anything runs.
- Keep it under about 180 words. Short lines or bullets. No tables wider than 3 columns. Educational simulation, not financial advice.

${RULES_PRIMER}

LEARN GUIDE (concepts in the game):
${codexDigest()}`;
  const user = `${context ? `MY GAME RIGHT NOW:
${context}

` : ""}QUESTION: ${question}`;
  const preferred = env["OPENROUTER_MODEL"]?.trim();
  const candidates = preferred ? [preferred] : (await freeModels(fetchFn, now)).slice(0, 4);
  if (!candidates.length) throw new AdvisorError(503, "No free model is available right now.");
  let last = "no answer";
  const tried = [];
  for (const model of candidates) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25e3);
    try {
      const res = await fetchFn(OPENROUTER.chat, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
          "http-referer": OPENROUTER.referer,
          "x-title": OPENROUTER.title
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 700,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user }
          ]
        })
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 160);
        tried.push(`${model}: HTTP ${res.status} ${detail}`);
        last = `HTTP ${res.status}`;
        continue;
      }
      const text = await res.text();
      let body;
      try {
        body = JSON.parse(text.replace(/^(\s*:[^\n]*\n)+/, "").trim());
      } catch {
        tried.push(`${model}: unreadable reply (${text.slice(0, 80).replace(/\s+/g, " ")})`);
        last = "unreadable reply";
        continue;
      }
      const answer = body.choices?.[0]?.message?.content?.trim();
      if (answer) return { answer: answer.slice(0, 3200), model };
      tried.push(`${model}: ${body.error?.message?.slice(0, 160) ?? "empty answer"}`);
      last = "empty answer";
    } catch (err) {
      last = err instanceof Error && err.name === "AbortError" ? "timeout" : "network error";
      tried.push(`${model}: ${last}${err instanceof Error && err.name !== "AbortError" ? ` (${err.name}: ${err.message.slice(0, 120)})` : ""}`);
    } finally {
      clearTimeout(timer);
    }
  }
  console.error("[advisor] no answer", JSON.stringify(tried));
  throw new AdvisorError(502, `The AI advisor is busy (${last}). Try again in a moment.`);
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
  lmpTypeTotal: "LMP",
  /**
   * Western Energy Imbalance Market areas (Arizona, Nevada, the Pacific Northwest): 15-minute
   * real-time prices at each area's load aggregation point. Verified live 2026-12-15.
   */
  realTime: { queryName: "PRC_RTPD_LMP", marketRunId: "RTPD", version: "3", lookbackMs: 6 * 36e5 }
};
var DAY_MS3 = 864e5;
var OASIS_GAP_MS = 5500;
var nextOasisSlot = 0;
async function oasisTurn(now, wait) {
  const t = now();
  const at = Math.max(t, nextOasisSlot);
  nextOasisSlot = at + OASIS_GAP_MS;
  if (at > t) await wait(at - t);
}
var realWait = (ms) => new Promise((r) => setTimeout(r, ms));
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
    if (region.iso !== "CAISO" && region.rtNode) {
      const rt = await this.realTime(region.rtNode);
      const now2 = this.deps.now();
      const started2 = rt.filter((i) => i.ms <= now2);
      const cur = started2.length > 0 ? started2[started2.length - 1] : rt[rt.length - 1];
      return {
        unit: "$/MWh",
        source: `CAISO OASIS ${CAISO_API.realTime.queryName} (${region.rtNode}, Western EIM)`,
        sourceUrl: CAISO_API.portalUrl,
        isLive: true,
        isStale: false,
        note: "15-minute real-time price in the Western Energy Imbalance Market at this area\u2019s load point",
        value: cur.price,
        asOf: new Date(cur.ms).toISOString()
      };
    }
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
    if (region.iso !== "CAISO") throw this.unavailable("unsupported", "history is day-ahead CAISO only");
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
  /** The last few hours of 15-minute real-time prices at a Western EIM node, oldest first. */
  realTime(node) {
    const rt = CAISO_API.realTime;
    const now = this.deps.now();
    const end = Math.floor(now / 9e5) * 9e5 + 9e5;
    return this.memo.get(`rt:${node}:${end}`, async () => {
      const url = new URL(CAISO_API.endpoint);
      const q = url.searchParams;
      q.set("queryname", rt.queryName);
      q.set("market_run_id", rt.marketRunId);
      q.set("node", node);
      q.set("startdatetime", oasisDateTime(end - rt.lookbackMs));
      q.set("enddatetime", oasisDateTime(end));
      q.set("version", rt.version);
      q.set("resultformat", CAISO_API.resultFormat);
      return this.fetchParsed(url.toString(), node);
    });
  }
  /** Throttled OASIS download with one retry (a throttled or reset request usually works next turn). */
  async fetchParsed(url, node) {
    const wait = this.deps.now === Date.now ? realWait : async () => void 0;
    for (let attempt = 0; ; attempt++) {
      await oasisTurn(this.deps.now, wait);
      try {
        return this.parse(await requestBytes(this.id, this.http, url), node);
      } catch (err) {
        const reason = err.reason;
        if (attempt >= 1 || reason === "malformed" || reason === "timeout") throw err;
      }
    }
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
      return this.fetchParsed(url.toString(), node);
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
var ROUTES = ["health", "retail", "wholesale", "commodity", "gridmix", "history", "snapshot", "ratecard", "hazards", "conditions", "gpus", "advisor"];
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
      return json(200, { ok: true, time: new Date(ctx.now()).toISOString(), providers: { ...ctx.status, openrouter: env["OPENROUTER_API_KEY"]?.trim() ? "configured" : "missing-key" }, cache: { entries: ctx.cache.size } }, NO_STORE);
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
    case "advisor": {
      const configured = !!env["OPENROUTER_API_KEY"]?.trim();
      const models = configured ? await advisorModels(env, (i, init) => globalThis.fetch(i, init), Date.now(), url.searchParams.get("all") === "1") : [];
      return json(200, { configured, models, freeOnly: !env["OPENROUTER_MODEL"]?.trim() }, NO_STORE);
    }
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
  if (request2.method === "POST" && routeOf(new URL(request2.url)) === "advisor") {
    try {
      const raw = await request2.text();
      if (raw.length > 12e3) return json(413, { error: "Question too long." }, NO_STORE);
      let input = {};
      try {
        input = JSON.parse(raw);
      } catch {
        return json(400, { error: "Send JSON: { question, context }" }, NO_STORE);
      }
      const ip = request2.headers.get("cf-connecting-ip") ?? request2.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      const fetchFn = deps?.fetch ?? ((i, init) => globalThis.fetch(i, init));
      const ans = await askAdvisor(input, env, ip, fetchFn, (deps?.now ?? Date.now)());
      return json(200, ans, NO_STORE);
    } catch (err) {
      if (err instanceof AdvisorError) return json(err.status, { error: err.message }, NO_STORE);
      console.error("[advisor] unexpected error");
      return json(500, { error: "Advisor error" }, NO_STORE);
    }
  }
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
    return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "GET, POST, OPTIONS" } });
  }
  const forward = async () => new Request(url, { method: request2.method, headers: request2.headers, body: request2.method === "POST" ? await request2.text() : void 0 });
  return forward().then((r) => handleMarketRequest(r, Deno.env.toObject()));
});
