// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Browser checks for the newer features: the "Begin here" walkthrough, the Chief of Staff's numbers
// and orders, the trade offer preview, the master mute, the Save button and the credit line.
import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, email = 'features@example.com'): Promise<void> {
  await page.goto('/');
  await page.fill('#email', email);
  await page.click('button[type=submit]');
  await expect(page.getByTestId('dev-mailbox')).toBeVisible();
  const code = (await page.getByTestId('dev-code').textContent()) ?? '';
  await page.fill('#code', code);
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page.getByTestId('menu-new')).toBeVisible();
}

test('Begin here walkthrough: first option for newcomers, Show me and Watch it play reach tenants', async ({ page }) => {
  test.setTimeout(200_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'newcomer@example.com');
  const begin = page.getByTestId('menu-begin');
  await expect(begin).toBeVisible();
  await expect(begin).toHaveClass(/first/);
  await expect(page.getByTestId('credit')).toContainText('NLT143 RESEARCH');
  await expect(page.getByTestId('credit').locator('a')).toHaveAttribute('href', 'https://x.com/davidtphung');
  await begin.click();
  const coach = page.getByTestId('coach');
  await expect(coach).toBeVisible();
  await expect(coach).toContainText('Welcome');
  await page.getByTestId('coach-next').click();
  // "Show me" plays the step's tour: opens the Land office and explains allotment and price.
  await expect(coach).toContainText('step 2 of');
  await page.getByTestId('coach-show').click();
  await expect(page.getByTestId('coach-say')).toContainText('Land office', { timeout: 5000 });
  await expect(page.locator('[data-win=land]')).toBeVisible();
  await expect(page.getByTestId('coach-say')).toContainText('allotment', { timeout: 8000 });
  // "Watch it play": the Chief of Staff plays the whole tutorial live.
  await expect(page.getByTestId('coach-watch')).toBeEnabled({ timeout: 15000 });
  await page.getByTestId('coach-watch').click();
  await expect(page.getByTestId('coach-keep')).toBeVisible({ timeout: 150_000 });
  await page.getByTestId('coach-keep').click();
  await expect(coach).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Chief of Staff, trade preview, mute and save', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page);
  await page.getByTestId('menu-new').click();
  await page.locator('[data-region=texas] .hit').click();
  await page.getByRole('radio', { name: 'Fixed Scenario Mode' }).click();
  await page.getByTestId('start-game').click();
  await expect(page.locator('canvas.map')).toBeVisible();

  // Numbers: a memo built from the game's own formulas.
  await page.getByTestId('ask-input').fill('What is the payback on a data hall?');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-numbers').first()).toContainText('Payback');
  await page.getByTestId('brief-best').click();
  await expect(page.getByTestId('ask-numbers').first()).toContainText('NPV');

  // Orders: plain language becomes game commands after one click.
  await page.getByTestId('ask-input').fill('buy the best parcel');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-orders').first()).toContainText('Buy the best affordable parcel');
  await page.getByTestId('ask-run').first().click();
  await expect(page.getByTestId('ask-results').first()).toContainText('✓');

  // Trade: rivals have stock, the preview judges the offer before it is sent.
  await page.getByTestId('win-trade').click();
  await page.getByTestId('take-sym').selectOption({ index: 1 });
  await page.getByTestId('take-qty').fill('10');
  await expect(page.getByTestId('trade-preview')).toBeVisible();
  const fair = page.getByTestId('trade-fair');
  if (await fair.isVisible()) await fair.click();
  await expect(page.getByTestId('trade-preview')).toContainText('would accept');
  await page.getByTestId('propose').click();
  await expect(page.getByTestId('trade-reply')).toContainText('Deal');
  await page.getByTestId('win-trade').click();

  // Master mute silences music and effects, and is remembered.
  await page.getByTestId('mute').click();
  await expect(page.getByTestId('mute')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('plt.muted'))).toBe('1');
  await page.getByTestId('mute').click();
  await expect(page.getByTestId('mute')).toHaveAttribute('aria-pressed', 'false');

  // Save button.
  await page.getByTestId('speed-0').click();
  await page.getByTestId('hud-save').click();
  await expect(page.locator('.toast', { hasText: 'Game saved' })).toBeVisible();

  // Timelapse recorder starts and stops.
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('rec')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('speed-3').click();
  await page.waitForTimeout(2500);
  await page.getByTestId('speed-0').click();
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('timelapse')).toBeVisible();
  await expect(page.getByTestId('tl-length').locator('option')).toHaveCount(6);
  expect(errors).toEqual([]);
});

test('Autopilot: the Chief of Staff runs the company as time passes', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'pilot@example.com');
  await page.getByTestId('menu-new').click();
  await page.locator('[data-region=texas] .hit').click();
  await page.getByRole('radio', { name: 'Fixed Scenario Mode' }).click();
  await page.getByTestId('start-game').click();
  await expect(page.locator('canvas.map')).toBeVisible();
  await page.getByTestId('autopilot-toggle').click();
  await expect(page.getByTestId('autopilot-toggle')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('speed-3').click();
  await expect(page.getByTestId('autopilot-log')).toContainText('parcel', { timeout: 30_000 });
  await expect(page.getByTestId('autopilot-log')).toContainText('Substation', { timeout: 40_000 });
  expect(errors).toEqual([]);
});

test('Compute market: chip prices, the buy screen and the Chief of Staff chips brief', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, 'chips@example.com');
  await page.getByTestId('menu-new').click();
  await page.locator('[data-region=texas] .hit').click();
  await page.getByRole('radio', { name: 'Fixed Scenario Mode' }).click();
  await page.getByTestId('start-game').click();
  await expect(page.locator('canvas.map')).toBeVisible();
  await page.getByTestId('win-compute').click();
  const win = page.locator('[data-win=compute]');
  await expect(win).toBeVisible();
  await expect(page.getByTestId('chip-board')).toContainText('B300');
  await expect(page.getByTestId('chip-board').locator('tbody tr')).toHaveCount(5);
  await expect(page.getByTestId('chip-b300')).toContainText('best per MW');
  // Clicking a chip opens the buy screen, which explains what is needed first.
  await page.getByTestId('chip-h100').click();
  await expect(page.getByTestId('buy-chip-h100')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('gpu-steps')).toContainText('AI compute hall');
  await page.getByTestId('gpu-qty').fill('2000');
  await expect(page.getByTestId('gpu-buy')).toContainText('2,000 H100s');
  await page.getByTestId('gpu-buy').click();
  await expect(page.getByTestId('gpu-msg')).toContainText('Research AI compute halls');
  // The Chief of Staff knows the chip market.
  await page.getByTestId('brief-compute').click();
  await expect(page.getByTestId('ask-numbers').first()).toContainText('B300');
  await page.getByTestId('ask-input').fill('buy 2000 b300s');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-orders').first()).toContainText('Buy 2,000 B300s');
  // Competitive moves against rivals are listed in Trade, locked until you earn victory points.
  await page.getByTestId('win-trade').click();
  await expect(page.getByTestId('compete')).toContainText('EMP strike');
  await expect(page.getByTestId('op-lobby')).toBeDisabled();
  await expect(page.getByTestId('op-emp')).toBeDisabled();
  // The league table lists the land companies alongside the energy rivals.
  await page.getByTestId('win-goals').click();
  await expect(page.getByTestId('league')).toContainText('Fenwick Acreage');
  await expect(page.getByTestId('league')).toContainText('Gridstone Sites');
  expect(errors).toEqual([]);
});
