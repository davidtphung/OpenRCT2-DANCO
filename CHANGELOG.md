# Changelog

All notable changes to Powered Land Tycoon. Newest first. Each entry says what
works, what is reduced or stubbed, and how to run it.

## [Unreleased]

### M0: audit, decision and scaffold
- Audited the fork (`docs/AUDIT.md`): an unmodified OpenRCT2 snapshot with no
  energy or industry code. Decision B: a new TypeScript web game on the orphan
  branch `powered-land`, licensed GPL-3.0-or-later.
- Studied OpenRCT2 and Micropolis for patterns only (`docs/PATTERNS.md`,
  `docs/THIRD_PARTY.md`). No code or assets copied.
- Scaffold: Vite, strict TypeScript, ESLint (with a determinism rule set for
  `src/sim`), Vitest, Playwright.
- Illustrative seed data for 11 USA regions, 15 commodities, 30 buildings,
  24 technologies, 20 event cards and 10 scenarios (`/data`).
