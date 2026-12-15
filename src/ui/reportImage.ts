// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// "Save as image": draws the post-game report as a shareable 1200 x 1600 card (cover art header,
// outcome, key stats, victory-point breakdown, standings, energy mix, branding) and saves it:
// the share sheet on phones (save to Photos), a PNG download elsewhere.

import { buildReport, dateLabel, netWorth, region as regionOf, scenario as scenarioOf, type GameState } from '../sim';
import { FUEL_COLOR, FUEL_LABEL } from '../render/iso';
import { money } from './fmt';

const W = 1200;
const H = 1600;
const IKB = '#002fa7';
const FONT = "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', -apple-system, 'Segoe UI', sans-serif";

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawReportCard(s: GameState): Promise<HTMLCanvasElement> {
  const rep = buildReport(s, 0);
  const firm = s.firms[0]!;
  const scen = scenarioOf(s.cfg.scenarioId);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  try {
    await document.fonts?.ready;
  } catch {
    // fonts are optional
  }
  const [hero, logo] = await Promise.all([load('./art/hero-wide.jpg'), load('./art/logotype.png')]);

  // background and header art
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, W, H);
  const headH = 560;
  if (hero) {
    const scale = Math.max(W / hero.width, headH / hero.height);
    const sw = W / scale;
    const sh = headH / scale;
    ctx.drawImage(hero, (hero.width - sw) / 2, (hero.height - sh) * 0.3, sw, sh, 0, 0, W, headH);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, headH);
    g.addColorStop(0, '#1f5fd0');
    g.addColorStop(1, '#bfe3ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, headH);
  }
  const fade = ctx.createLinearGradient(0, headH * 0.45, 0, headH);
  fade.addColorStop(0, 'rgba(0,15,60,0)');
  fade.addColorStop(1, 'rgba(0,15,60,0.78)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, headH);
  if (logo) {
    const lw = 640;
    const lh = (logo.height / logo.width) * lw;
    ctx.drawImage(logo, (W - lw) / 2, 36, lw, lh);
  }

  // outcome
  const status = s.outcome.status;
  const title = status === 'won' ? 'VICTORY' : status === 'catastrophe' ? 'CATASTROPHE' : status === 'lost' ? 'DEFEAT' : status === 'timeup' ? 'TIME IS UP' : 'PROGRESS REPORT';
  ctx.textAlign = 'center';
  ctx.fillStyle = status === 'won' ? '#ffc02e' : '#ffffff';
  ctx.font = `800 76px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText(title, W / 2, headH - 120);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText(firm.name, W / 2, headH - 66);
  ctx.font = `500 24px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`${scen.name} · ${regionOf(s.cfg.regionId).name} · ${s.cfg.level === 'simple' ? 'Simple' : 'Pro'} · ${dateLabel(s.tick)}`, W / 2, headH - 28);

  // stats grid
  const stats: [string, string][] = [
    ['Victory points', String(firm.vp.total)],
    ['Net worth', money(netWorth(s, firm))],
    ['Days played', String(rep.days)],
    ['Reliability', `${(rep.reliability * 100).toFixed(1)}%`],
    ['Clean investment', money(rep.cleanInvest)],
    ['Share of emissions', `${(rep.emissionShare * 100).toFixed(0)}%`],
    ['Footprint peak', rep.footprintPeak.toFixed(0)],
    ['Cost per MWh', rep.blendedCostPerMWh > 0 ? `$${rep.blendedCostPerMWh.toFixed(0)}` : '—'],
  ];
  const gx = 60;
  const gy = headH + 40;
  const cw = (W - 2 * gx - 3 * 20) / 4;
  const ch = 120;
  stats.forEach(([k, v], i) => {
    const x = gx + (i % 4) * (cw + 20);
    const y = gy + Math.floor(i / 4) * (ch + 20);
    ctx.fillStyle = '#ffffff';
    rounded(ctx, x, y, cw, ch, 18);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6b7074';
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(k.toUpperCase(), x + 22, y + 40);
    ctx.fillStyle = '#0b1215';
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(v, x + 22, y + 92);
  });

  // victory points breakdown
  let y = gy + 2 * (ch + 20) + 30;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0b1215';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('Victory points', gx, y);
  y += 22;
  const parts: [string, number, string][] = [
    ['Profit', firm.vp.profit, '#2a49b8'],
    ['Output', firm.vp.output, '#11766f'],
    ['Reliability', firm.vp.reliability, '#0f6fa8'],
    ['Research', firm.vp.research, '#6b4fbb'],
    ['Clean', firm.vp.clean, '#4d7c0f'],
    ['Bonus', firm.vp.bonus, '#f2a60c'],
  ];
  const total = Math.max(1, parts.reduce((a, p) => a + Math.max(0, p[1]), 0));
  let bx = gx;
  const bw = W - 2 * gx;
  ctx.save();
  rounded(ctx, gx, y, bw, 34, 17);
  ctx.clip();
  ctx.fillStyle = '#e6e8eb';
  ctx.fillRect(gx, y, bw, 34);
  for (const [, v, col] of parts) {
    const w = (Math.max(0, v) / total) * bw;
    ctx.fillStyle = col;
    ctx.fillRect(bx, y, w, 34);
    bx += w;
  }
  ctx.restore();
  y += 66;
  ctx.font = `600 22px ${FONT}`;
  let lx = gx;
  for (const [k, v, col] of parts) {
    ctx.fillStyle = col;
    ctx.fillRect(lx, y - 16, 16, 16);
    ctx.fillStyle = '#45494b';
    const label = `${k} ${v}`;
    ctx.fillText(label, lx + 24, y);
    lx += ctx.measureText(label).width + 56;
  }

  // standings and energy mix, side by side
  y += 60;
  const colW = (W - 2 * gx - 40) / 2;
  ctx.fillStyle = '#0b1215';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('Standings', gx, y);
  ctx.fillText('Your energy mix', gx + colW + 40, y);
  const ranked = [...s.firms].sort((a, b) => b.vp.total - a.vp.total);
  ranked.slice(0, 6).forEach((f, i) => {
    const ry = y + 30 + i * 56;
    ctx.fillStyle = '#ffffff';
    rounded(ctx, gx, ry, colW, 46, 12);
    ctx.fill();
    ctx.fillStyle = f.color;
    rounded(ctx, gx + 14, ry + 13, 20, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#0b1215';
    ctx.font = `${f.id === 0 ? 800 : 600} 24px ${FONT}`;
    ctx.fillText(`${i + 1}. ${f.name}`, gx + 46, ry + 31);
    ctx.textAlign = 'right';
    ctx.fillText(`${f.vp.total} VP`, gx + colW - 16, ry + 31);
    ctx.textAlign = 'left';
  });
  const plants = [...rep.plants].sort((a, b) => b.mwh - a.mwh).slice(0, 6);
  const maxMwh = Math.max(1, ...plants.map((p) => p.mwh));
  if (!plants.length) {
    ctx.fillStyle = '#6b7074';
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText('No generation built yet.', gx + colW + 40, y + 60);
  }
  plants.forEach((p, i) => {
    const px = gx + colW + 40;
    const py = y + 30 + i * 56;
    ctx.fillStyle = '#ffffff';
    rounded(ctx, px, py, colW, 46, 12);
    ctx.fill();
    ctx.fillStyle = FUEL_COLOR[p.fuel] ?? '#888';
    rounded(ctx, px + 12, py + 12, Math.max(8, (colW - 24) * (p.mwh / maxMwh)), 22, 8);
    ctx.fill();
    ctx.fillStyle = '#0b1215';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(`${FUEL_LABEL[p.fuel] ?? p.fuel} · ${Math.round(p.mw)} MW`, px + 20, py + 31);
  });

  // footer
  ctx.fillStyle = IKB;
  ctx.fillRect(0, H - 90, W, 90);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('poweredlandtycoon.com', gx, H - 36);
  ctx.textAlign = 'right';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('NLT143 RESEARCH', W - gx, H - 36);
  return c;
}

/** Saves the report card: the share sheet where files can be shared (phones), otherwise a PNG download. */
export async function saveReportImage(s: GameState): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const canvas = await drawReportCard(s);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create the image.');
  const name = `powered-land-tycoon-report-${s.firms[0]!.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
    try {
      await nav.share({ files: [file], title: 'Powered Land Tycoon report' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
