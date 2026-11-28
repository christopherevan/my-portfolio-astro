// Composites 1 or 2 desktop screenshots into minimal macOS/Swiss OS window(s)
// on a matte architectural studio canvas (default 1:1 1000x1000 @2x => 2000x2000).
//
// Usage:
//   Single window:  node scripts/compose-os-window.mjs <img1> <out.png> [--ratio=4:3] [--bg=#d6d3cc] [--title=site]
//   Stacked pair:   node scripts/compose-os-window.mjs <img1> <img2> <out.png> [--ratio=1:1] [--bg=#d6d3cc] [--title=site]

import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const positional = [];
const flags = {};

for (const arg of args) {
	if (arg.startsWith('--')) {
		const [k, v = 'true'] = arg.slice(2).split('=');
		flags[k] = v;
	} else {
		positional.push(arg);
	}
}

if (positional.length < 2 || positional.length > 3) {
	console.error('Usage: node scripts/compose-os-window.mjs <img1> [img2] <out.png> [--ratio=1:1|4:3] [--bg=#d6d3cc] [--title=...]');
	process.exit(1);
}

const isPair = positional.length === 3;
const imgPaths = (isPair ? positional.slice(0, 2) : positional.slice(0, 1)).map((p) => path.resolve(p));
const outPath = path.resolve(positional[positional.length - 1]);

const CHROME_PATH = flags.chrome || process.env.CHROME_PATH || '/usr/bin/google-chrome-stable';
const BG = flags.bg || '#d6d3cc';
const TITLE = flags.title || '';
const RATIO = flags.ratio || (isPair ? '1:1' : '4:3');

const W = RATIO === '16:10' ? 1600 : RATIO === '4:3' ? 1200 : 1000;
const H = RATIO === '16:10' ? 1000 : RATIO === '4:3' ? 900 : 1000;
const SINGLE_W = RATIO === '16:10' ? Math.round(W * 0.87) : Math.round(W * 0.84);
const PAIR_W = RATIO === '4:3' ? 680 : 720;
const PAIR_BACK_TOP = RATIO === '4:3' ? 52 : 96;
const PAIR_INSET = RATIO === '4:3' ? 56 : 52;
const PAIR_FRONT_BOTTOM = RATIO === '4:3' ? 52 : 52;
const BAR_H = RATIO === '16:10' ? 36 : 30;
const DOT_SZ = RATIO === '16:10' ? 9.5 : 8;
const TITLE_SZ = RATIO === '16:10' ? 12.5 : 11;

async function toDataUri(filePath) {
	const buf = await fs.readFile(filePath);
	const ext = path.extname(filePath).toLowerCase();
	const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
	return `data:${mime};base64,${buf.toString('base64')}`;
}

const sources = await Promise.all(imgPaths.map(toDataUri));

const windowMarkup = (src, cls, title) => `
  <div class="win ${cls}">
    <div class="win__bar">
      <div class="win__dots" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>
      ${title ? `<span class="win__title">${title}</span>` : '<span></span>'}
      <span class="win__spacer"></span>
    </div>
    <div class="win__body">
      <img src="${src}" alt="" />
    </div>
  </div>
`;

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    background: ${BG};
    font-family: -apple-system, BlinkMacSystemFont, "Inter Tight", "Inter", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .stage {
    position: relative;
    width: ${W}px;
    height: ${H}px;
    display: flex;
    align-items: center;
    justify-content: center;
    background:
      radial-gradient(${Math.round(W * 0.85)}px ${Math.round(H * 0.65)}px at 30% 18%, rgba(255, 255, 255, 0.34), transparent 72%),
      radial-gradient(${Math.round(W * 0.7)}px ${Math.round(H * 0.6)}px at 80% 90%, rgba(0, 0, 0, 0.05), transparent 70%),
      ${BG};
  }

  .win {
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    overflow: hidden;
    background: #ffffff;
    border: 1px solid rgba(0, 0, 0, 0.09);
  }

  .win--single {
    width: ${SINGLE_W}px;
    box-shadow:
      0 38px 82px -22px rgba(0, 0, 0, 0.25),
      0 14px 30px -12px rgba(0, 0, 0, 0.13);
  }

  /* Stacked pair: leaves clean breathing room while keeping the back window's
     hero focal area unobstructed. */
  .win--back {
    position: absolute;
    top: ${PAIR_BACK_TOP}px;
    left: ${PAIR_INSET}px;
    width: ${PAIR_W}px;
    z-index: 1;
    box-shadow:
      0 24px 52px -16px rgba(0, 0, 0, 0.18),
      0 8px 18px -8px rgba(0, 0, 0, 0.1);
  }

  .win--front {
    position: absolute;
    right: ${PAIR_INSET}px;
    bottom: ${PAIR_FRONT_BOTTOM}px;
    width: ${PAIR_W}px;
    z-index: 2;
    box-shadow:
      0 38px 80px -18px rgba(0, 0, 0, 0.3),
      0 14px 28px -10px rgba(0, 0, 0, 0.14);
  }

  .win__bar {
    flex: none;
    height: ${BAR_H}px;
    padding: 0 15px;
    display: grid;
    grid-template-columns: 52px 1fr 52px;
    align-items: center;
    background: #f5f4f1;
    border-bottom: 1px solid rgba(0, 0, 0, 0.07);
  }

  .win__dots {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .win__dots span {
    width: ${DOT_SZ}px;
    height: ${DOT_SZ}px;
    border-radius: 50%;
    background: #cbc9c3;
    box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08) inset;
  }

  .win__title {
    text-align: center;
    font-size: ${TITLE_SZ}px;
    font-weight: 500;
    color: #76746e;
    letter-spacing: -0.005em;
  }

  .win__body {
    width: 100%;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background: #fff;
  }

  .win__body img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
</head>
<body>
  <div class="stage">
    ${
			isPair
				? windowMarkup(sources[0], 'win--back', TITLE) + windowMarkup(sources[1], 'win--front', TITLE ? `${TITLE} — collection` : '')
				: windowMarkup(sources[0], 'win--single', TITLE)
		}
  </div>
</body>
</html>`;

const browser = await chromium.launch({
	executablePath: CHROME_PATH,
	headless: true,
	args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
	const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
	const page = await ctx.newPage();
	await page.setContent(html, { waitUntil: 'load' });
	await page.waitForTimeout(150);
	await fs.mkdir(path.dirname(outPath), { recursive: true });
	await page.screenshot({ path: outPath, type: 'png' });
	console.log(`Saved OS window mockup (${W * 2}x${H * 2}) to ${outPath}`);
} finally {
	await browser.close();
}
