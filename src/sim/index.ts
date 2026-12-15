// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Public surface of the simulation layer. The UI and renderer import from here.

export * from './types';
export * from './data';
export { townSize, townLabel, townDemandFactor, TOWN_START } from './town';
export { LEVELS, LEVEL_IDS, levelOf, type LevelMods } from './level';
export { newGame, seedBaseline, STATE_VERSION } from './state';
export { stepTick, stepTicks, ROLL_HOUR } from './tick';
export { applyCommand } from './commands';
export { saveState, loadState, hashState, StateError } from './serialize';
export { derived, techFx, loanLimit, landValueOf, byUid, type FirmDerived, type TechFx } from './derived';
export { canBuild, buildCost, permitDaysFor, drillOdds, buildingAt, minBid, parcelName, ownedParcels, interconnectQuote, hasTech, siteQuality, siteExposure, siteHazards, type CostBreakdown } from './build';
export { netWorth, ledgerRevenue, ledgerExpenses, inventoryValue, REVENUE_KEYS, EXPENSE_KEYS } from './economy';
export { spreadFor, ppaQuote, fmtQty, footprintFactor } from './market';
export { goodPrice, goodsValue, evaluateOffer, describe as describeGoods, canSellPower } from './trade';
export { opinionParts, waterDeal, waterDealPrice, type OpinionParts } from './community';
export { computeVp, objectiveStatus, buildReport, avgReliability, outputScore, firmMW, type Report, type PlantReport, type ObjectiveStatus } from './victory';
export { CLASS_ORDER, makeEnv } from './grid';
export { leaseRate } from './industry';
export { dateLabel, clockLabel, dayOf, hourOf, yearOf, monthOf, seasonOf, outdoorTemp, solarFactor, windFactor, combineFx, fmtTemp, fmtTempDelta, cyberShield, hazardShield } from './weather';
export { MAP_SIZE, PARCEL_SIZE, PARCEL_PITCH, TOKEN_PIPS } from './mapgen';
export { hash2, hashString } from './rng';
export { isRoadTile } from './agents';
export { CHIP, CHIPS, chipEconomics, chipPrice, chipRent, chipRentHistory, CONTRACT_TERMS, gpuFleet, gpuFleetValue, gpuRoom, ownedChips, ownGpuMW, resalePrice, spotUtil, type ChipDef, type FleetRow, type GpuRoom } from './gpus';
export { permitPenalty, RIVAL_OP, RIVAL_OPS, rivalOpBlocked, type RivalOp, type RivalOpDef } from './rivalry';
export { doBuyListing, isLandCompany, listings, parcelValue } from './land';
export { LAND_COMPANIES } from './data';
export { leagueTable, LEAGUE_COLS, type LeagueRow } from './league';
