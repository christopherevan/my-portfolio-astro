// Renders the 1600x1000 transparent-cutout matte-stone studio OS window frame PNG
// matching scripts/record-admin-demo.mjs pixel-for-pixel, for compositing the
// Catalog Digitizer desktop walkthrough video and high-res stills.
//
// Usage: node scripts/render-digitizer-frame.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = process.env.CHROME_PATH || '/usr/bin/google-chrome-stable';
const OUT_DIR = path.resolve('scripts/.raw-digitizer');
await fs.mkdir(OUT_DIR, { recursive: true });

const CANVAS_W = 1600;
const CANVAS_H = 1000;
const WIN_W = 1392;
const BAR_H = 36;
const BODY_H = 870; // exact 16:10 (1392 / 870 = 1.6)
const WIN_X = (CANVAS_W - WIN_W) / 2; // 104
const WIN_Y = (CANVAS_H - (BAR_H + BODY_H)) / 2; // 47
const BODY_Y = WIN_Y + BAR_H; // 83

const TITLE = process.env.FRAME_TITLE || 'beltora-catalog-2026.pdf — Catalog Digitizer';

const html = `<!doctype html>
<html>
<head><meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${CANVAS_W}px;
    height: ${CANVAS_H}px;
    overflow: hidden;
    background: transparent;
    font-family: -apple-system, BlinkMacSystemFont, "Inter Tight", "Inter", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  svg { display: block; width: ${CANVAS_W}px; height: ${CANVAS_H}px; }
</style>
</head>
<body>
  <svg width="${CANVAS_W}" height="${CANVAS_H}" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="glow1" cx="30%" cy="18%" r="65%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="glow2" cx="80%" cy="90%" r="55%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.06" />
        <stop offset="100%" stop-color="#000000" stop-opacity="0" />
      </radialGradient>
      <mask id="bodyCutout">
        <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="white" />
        <path d="M ${WIN_X} ${BODY_Y} H ${WIN_X + WIN_W} V ${BODY_Y + BODY_H - 12} Q ${WIN_X + WIN_W} ${BODY_Y + BODY_H} ${WIN_X + WIN_W - 12} ${BODY_Y + BODY_H} H ${WIN_X + 12} Q ${WIN_X} ${BODY_Y + BODY_H} ${WIN_X} ${BODY_Y + BODY_H - 12} Z" fill="black" />
      </mask>
      <filter id="winShadow" x="-10%" y="-10%" width="120%" height="125%">
        <feDropShadow dx="0" dy="26" stdDeviation="24" flood-color="#000000" flood-opacity="0.22" />
        <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#000000" flood-opacity="0.11" />
      </filter>
    </defs>

    <g mask="url(#bodyCutout)">
      <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="#d1d5db" />
      <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#glow1)" />
      <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#glow2)" />
      <rect x="${WIN_X}" y="${WIN_Y}" width="${WIN_W}" height="${BAR_H + BODY_H}" rx="12" fill="#ffffff" filter="url(#winShadow)" />
    </g>

    <path d="M ${WIN_X + 12} ${WIN_Y} H ${WIN_X + WIN_W - 12} Q ${WIN_X + WIN_W} ${WIN_Y} ${WIN_X + WIN_W} ${WIN_Y + 12} V ${BODY_Y} H ${WIN_X} V ${WIN_Y + 12} Q ${WIN_X} ${WIN_Y} ${WIN_X + 12} ${WIN_Y} Z" fill="#f5f4f1" />
    <line x1="${WIN_X}" y1="${BODY_Y}" x2="${WIN_X + WIN_W}" y2="${BODY_Y}" stroke="rgba(0,0,0,0.08)" stroke-width="1" />

    <circle cx="${WIN_X + 20}" cy="${WIN_Y + BAR_H / 2}" r="4.75" fill="#cbc9c3" stroke="rgba(0,0,0,0.08)" stroke-width="0.5" />
    <circle cx="${WIN_X + 36.5}" cy="${WIN_Y + BAR_H / 2}" r="4.75" fill="#cbc9c3" stroke="rgba(0,0,0,0.08)" stroke-width="0.5" />
    <circle cx="${WIN_X + 53}" cy="${WIN_Y + BAR_H / 2}" r="4.75" fill="#cbc9c3" stroke="rgba(0,0,0,0.08)" stroke-width="0.5" />

    <text x="${CANVAS_W / 2}" y="${WIN_Y + BAR_H / 2 + 4.5}" text-anchor="middle" fill="#76746e" font-size="12.5" font-weight="500" letter-spacing="-0.005em">${TITLE}</text>
    <rect x="${WIN_X + 0.5}" y="${WIN_Y + 0.5}" width="${WIN_W - 1}" height="${BAR_H + BODY_H - 1}" rx="12" fill="none" stroke="rgba(0,0,0,0.10)" stroke-width="1" />
  </svg>
</body>
</html>`;

const browser = await chromium.launch({
	executablePath: CHROME_PATH,
	headless: true,
	args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

try {
	const ctx = await browser.newContext({ viewport: { width: CANVAS_W, height: CANVAS_H }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	await page.setContent(html, { waitUntil: 'load' });
	await page.waitForTimeout(100);
	const outPng = path.join(OUT_DIR, 'frame-overlay.png');
	await page.screenshot({ path: outPng, type: 'png', omitBackground: true });
	console.log(`Rendered studio frame overlay -> ${outPng}`);
} finally {
	await browser.close();
}
