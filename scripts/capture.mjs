// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Captures the README screenshots from a running preview server (npm run build && npm run preview).
// Usage: node scripts/capture.mjs [baseUrl]
import { chromium } from '@playwright/test';

(async () => {
  const base = process.argv[2] || 'http://localhost:4173';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const shot = (name) => page.screenshot({ path: `docs/media/${name}.jpg`, type: 'jpeg', quality: 82 });
  await page.goto(base + '/');
  await page.fill('#email', 'player@example.com');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-testid=dev-code]');
  await shot('01-sign-in');
  await page.click('text=Use this code');
  await page.click('[data-testid=menu-new]');
  await page.click('[data-region=nevada] .hit');
  await page.waitForTimeout(500);
  await shot('02-new-game');
  await page.click('[data-testid=start-game]');
  await page.waitForFunction(() => !!window.__plt);
  await page.evaluate(() => {
    const { game, renderer } = window.__plt;
    const s = game.state;
    s.firms[0].cash = 2e9;
    const p = s.parcels.filter((x) => x.owner === -1 && x.type === 'hotspring').sort((a, b) => b.gridMW - a.gridMW)[0] || s.parcels.find((x) => x.owner === -1);
    game.exec({ t: 'bid', firm: 0, parcel: p.id, amount: p.price }, true);
    const b = (type, dx, dy) => game.exec({ t: 'build', firm: 0, type, x: p.x0 + dx, y: p.y0 + dy }, true);
    b('substation', 0, 0); b('hall_air', 2, 0); b('cool_dry', 5, 0); b('geothermal', 0, 2); b('battery', 2, 2); b('gaspeaker', 4, 2); b('solar', 0, 4); b('wind', 3, 4);
    game.fastForward(24 * 700);
    game.toasts = [];
    renderer.cam.zoom = 1.25;
    renderer.centerOn(p.x0 + 3, p.y0 + 4);
    game.notify();
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.__plt.game.toasts = []; window.__plt.game.notify(); });
  await page.waitForTimeout(300);
  await shot('03-campus');
  await page.click('[data-testid=win-power]');
  await page.waitForTimeout(500);
  await shot('04-dispatch');
  await page.click('[data-testid=win-power]');
  await page.click('[data-testid=win-market]');
  await page.waitForTimeout(400);
  await shot('05-market');
  await page.click('[data-testid=win-market]');
  await page.evaluate(() => { const r = window.__plt.renderer; r.cam.zoom = 0.42; r.centerOn(32, 32); r.overlay = 'heat'; });
  await page.waitForTimeout(500);
  await shot('06-heat-flow-overlay');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
