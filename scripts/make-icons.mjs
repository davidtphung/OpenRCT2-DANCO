// SPDX-License-Identifier: GPL-3.0-or-later
// Renders the app icon (the same original mark as public/favicon.svg) to PNGs for the
// web app manifest and the desktop app. Usage: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(size, pad, out) {
  // `pad` leaves a safe zone for maskable icons and the macOS icon grid.
  const dataUrl = await page.evaluate(
    async ({ svg, size, pad }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;base64,' + btoa(svg);
      await img.decode();
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      if (pad > 0) {
        ctx.fillStyle = '#14212b';
        ctx.fillRect(0, 0, size, size);
      }
      const inner = size * (1 - 2 * pad);
      ctx.drawImage(img, size * pad, size * pad, inner, inner);
      return c.toDataURL('image/png');
    },
    { svg, size, pad },
  );
  writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log(out);
}
await render(192, 0, 'public/icons/icon-192.png');
await render(512, 0, 'public/icons/icon-512.png');
await render(512, 0.12, 'public/icons/icon-maskable-512.png');
await render(180, 0.06, 'public/icons/apple-touch-icon.png');
await render(1024, 0.08, 'desktop/build/icon.png');
await browser.close();
