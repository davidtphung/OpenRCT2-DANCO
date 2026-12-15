// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Smoke test for the whole loop in a real browser: sign in with the dev code, start a game,
// buy land, build, run the clock, save, reload the page and continue from the save.
import { expect, test, type Page } from '@playwright/test';
import { TRACKS } from '../src/game/audio';
const TRACK_COUNT = TRACKS.length;

interface Hook {
  game: {
    state: { tick: number; buildings: { type: string }[]; parcels: { id: number; owner: number; gridMW: number; price: number; x0: number; y0: number; type: string }[]; firms: { cash: number }[]; grid: { hDemand: number[] } };
    exec(cmd: unknown): { ok: boolean; msg: string };
    fastForward(ticks: number): void;
  };
  renderer: { frameMs: number; centerOn(x: number, y: number): void };
}
declare global {
  interface Window {
    __plt: Hook;
  }
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await page.fill('#email', 'smoke@example.com');
  await page.click('button[type=submit]');
  await expect(page.getByTestId('dev-mailbox')).toBeVisible();
  const code = (await page.getByTestId('dev-code').textContent()) ?? '';
  expect(code).toMatch(/^\d{6}$/);
  await page.fill('#code', code);
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page.getByTestId('menu-new')).toBeVisible();
}

test('login, build, simulate, save and continue', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await signIn(page);
  await expect(page.getByTestId('menu-continue')).toBeDisabled();
  await expect(page.getByTestId('author-link')).toHaveAttribute('href', 'https://x.com/davidtphung');

  // --- new game: region picker shows a rate card with honest labels
  await page.getByTestId('menu-new').click();
  await page.locator('[data-region=texas] .hit').click();
  await expect(page.getByTestId('rate-card')).toContainText('Texas');
  await expect(page.getByTestId('rate-card')).toContainText('OFFLINE (simulated)');
  await page.getByRole('radio', { name: 'Fixed Scenario Mode' }).click();
  // Simple is the default level; Pro is one click away.
  await expect(page.getByRole('radio', { name: 'Simple Mode' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Pro Mode' })).toBeVisible();
  await page.getByTestId('start-game').click();
  await expect(page.locator('canvas.map')).toBeVisible();
  await expect(page.locator('.chip.speed')).toContainText('Simple');
  // The soundtrack playlist lists every track.
  // Ask the advisor: a common rules question gets an instant built-in answer.
  await page.getByTestId('ask-input').fill('Do I need a substation in a new lot if I have one nearby?');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-quick')).toContainText('net out across all your parcels');
  await page.getByTestId('playlist-btn').click();
  await expect(page.getByTestId('playlist')).toContainText('Grid Online');
  await expect(page.getByTestId('playlist').locator('li')).toHaveCount(TRACK_COUNT);
  await expect(page.getByTestId('music-volume')).toBeVisible();
  await page.getByTestId('playlist-btn').click();
  await page.waitForFunction(() => !!window.__plt);

  // --- buy a parcel through the UI
  await page.getByTestId('win-land').click();
  await page.locator('tr[data-parcel]').first().click();
  await expect(page.getByTestId('parcel-panel')).toBeVisible();
  await page.getByTestId('bid').click();
  await expect(page.getByTestId('parcel-panel')).toContainText('YOU', { timeout: 5000 }).catch(() => undefined);
  const owned = await page.evaluate(() => window.__plt.game.state.parcels.filter((p) => p.owner === 0).length);
  expect(owned).toBe(1);
  await page.getByTestId('win-land').click();

  // --- the build palette lists plants with their trade-offs
  await page.getByTestId('cat-power').click();
  await expect(page.locator('[data-build=solar]')).toContainText('variable');
  await expect(page.locator('[data-build=coal]')).toContainText('tCO2/MWh');
  await expect(page.locator('[data-build=smr]')).toContainText('Needs research');
  await page.keyboard.press('Escape');

  // --- build (through the same command path the mouse uses) and run two game months
  const built = await page.evaluate(() => {
    const { game } = window.__plt;
    const p = game.state.parcels.find((x) => x.owner === 0)!;
    // place each at the first free spot on the parcel (a random parcel may have rocks or trees)
    const place = (type: string) => {
      for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) if (game.exec({ t: 'build', firm: 0, type, x: p.x0 + dx, y: p.y0 + dy }).ok) return true;
      return false;
    };
    return ['substation', 'hall_air', 'cool_dry'].map(place);
  });
  expect(built).toEqual([true, true, true]);
  await page.getByTestId('speed-1').click();
  await page.waitForFunction(() => window.__plt.game.state.tick > 3);
  await page.getByTestId('speed-0').click();
  await page.evaluate(() => window.__plt.game.fastForward(24 * 60));
  await expect(page.getByTestId('hud-date')).toContainText('2027');

  // --- the power window explains the price
  await page.getByTestId('win-power').click();
  await expect(page.getByTestId('why-price')).toContainText('sets the price');
  await page.getByTestId('win-power').click();

  // --- save, reload, continue (paused first, so no tick lands between saving and comparing)
  await page.getByTestId('speed-0').click();
  await page.waitForTimeout(300);
  await page.getByTestId('win-system').click();
  await page.getByTestId('save-now').click();
  await expect(page.getByTestId('save-note')).toContainText('Saved');
  const before = await page.evaluate(() => ({ tick: window.__plt.game.state.tick, n: window.__plt.game.state.buildings.length, cash: Math.round(window.__plt.game.state.firms[0]!.cash) }));
  await page.reload();
  await expect(page.getByTestId('menu-continue')).toBeEnabled();
  await page.getByTestId('menu-continue').click();
  await page.waitForFunction(() => !!window.__plt && window.__plt.game.state.tick > 0);
  const after = await page.evaluate(() => ({ tick: window.__plt.game.state.tick, n: window.__plt.game.state.buildings.length, cash: Math.round(window.__plt.game.state.firms[0]!.cash) }));
  expect(after).toEqual(before);

  // --- the map draws inside the frame budget
  await page.waitForTimeout(1500);
  const frameMs = await page.evaluate(() => window.__plt.renderer.frameMs);
  expect(frameMs).toBeLessThan(33);
  expect(errors).toEqual([]);
});

test('the market API answers and labels simulated data', async ({ request }) => {
  const health = await request.get('/api/market/health');
  expect(health.ok()).toBe(true);
  const res = await request.get('/api/market/retail?region=california&sector=industrial');
  const dp = await res.json();
  expect(dp.unit).toBe('cents/kWh');
  expect(typeof dp.source).toBe('string');
  expect(dp.isLive).toBe(false);
});

test('installable and playable offline after the first visit', async ({ page, context }) => {
  await signIn(page);
  const manifest = await page.locator('link[rel=manifest]').getAttribute('href');
  expect(manifest).toContain('manifest.webmanifest');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  // The session survives the reload; a whole game can be started with no network
  // (market data falls back to seed values).
  await page.getByTestId('menu-new').click();
  await page.getByTestId('start-game').click();
  await expect(page.locator('canvas.map')).toBeVisible();
  await context.setOffline(false);
});

test('phone layout: nothing is cut off sideways, and the compact HUD opens its sheet', async ({ browser }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await signIn(page);
    expect(await fits()).toBe(true);
    await page.getByTestId('menu-new').click();
    await page.getByRole('radio', { name: 'Fixed Scenario Mode' }).click();
    await page.getByTestId('start-game').click();
    await expect(page.locator('canvas.map')).toBeVisible();
    expect(await fits()).toBe(true);
    await page.getByTestId('hud-more').click();
    await expect(page.getByTestId('win-market')).toBeVisible();
    await page.getByTestId('win-market').click();
    await expect(page.locator('section.win[data-win=market]')).toBeVisible();
    expect(await fits()).toBe(true);
    await ctx.close();
  }
});
