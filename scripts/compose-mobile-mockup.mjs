// Composites 3 mobile screenshots into a studio-grade 3-iPhone horizontal mockup
// canvas (1600x1000 @ 2x => 3200x2000 PNG) matching Unanim Studio's gallery framing.
//
// Usage:
//   node scripts/compose-mobile-mockup.mjs <img1> <img2> <img3> <out.png> [options]
// Options:
//   --bg=#c8c6bc         Canvas backdrop color
//   --bar-bg=#ffffff     iOS status bar background (default: auto-sampled from top row)
//   --bar-fg=#111111     iOS status bar icon/time color (light or dark)
//   --chrome=/path       Chrome executable (default: /usr/bin/google-chrome-stable)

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

if (positional.length < 4) {
	console.error('Usage: node scripts/compose-mobile-mockup.mjs <img1> <img2> <img3> <out.png> [--bg=#c8c6bc] [--bar-bg=#fff] [--bar-fg=#111]');
	process.exit(1);
}

const [img1Path, img2Path, img3Path, outPath] = positional.map((p) => path.resolve(p));
const CHROME_PATH = flags.chrome || process.env.CHROME_PATH || '/usr/bin/google-chrome-stable';
const BG = flags.bg || '#d2d0c8';
const BAR_BG = flags['bar-bg'] || 'auto';
const BAR_FG = flags['bar-fg'] || 'auto';

async function toDataUri(filePath) {
	const buf = await fs.readFile(filePath);
	const ext = path.extname(filePath).toLowerCase();
	const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
	return `data:${mime};base64,${buf.toString('base64')}`;
}

const sources = await Promise.all([toDataUri(img1Path), toDataUri(img2Path), toDataUri(img3Path)]);

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1600px;
    height: 1000px;
    overflow: hidden;
    background: ${BG};
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .stage {
    position: relative;
    width: 1600px;
    height: 1000px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 78px;
    padding: 0 96px;
    background:
      radial-gradient(1100px 680px at 50% 42%, rgba(255, 255, 255, 0.22), transparent 70%),
      ${BG};
  }

  /* Sleek titanium / matte-black iPhone Pro chassis */
  .phone {
    position: relative;
    width: 344px;
    height: 704px;
    border-radius: 54px;
    padding: 11px;
    background: linear-gradient(145deg, #2d2d30 0%, #161618 28%, #0e0e10 72%, #242427 100%);
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.14) inset,
      0 0 0 2px rgba(0, 0, 0, 0.72),
      0 34px 70px -18px rgba(0, 0, 0, 0.36),
      0 14px 26px -10px rgba(0, 0, 0, 0.24);
    flex: none;
  }

  /* Subtle hardware side buttons */
  .phone::before {
    content: '';
    position: absolute;
    left: -3px;
    top: 126px;
    width: 3px;
    height: 30px;
    border-radius: 2px 0 0 2px;
    background: #232326;
    box-shadow:
      0 46px 0 #232326,
      0 46px 0 0 #232326,
      0 98px 0 #232326;
  }
  .phone::after {
    content: '';
    position: absolute;
    right: -3px;
    top: 196px;
    width: 3px;
    height: 68px;
    border-radius: 0 2px 2px 0;
    background: #232326;
  }

  .screen {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 43px;
    overflow: hidden;
    background: #fff;
    display: flex;
    flex-direction: column;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  }

  .statusbar {
    position: relative;
    flex: none;
    height: 44px;
    padding: 0 26px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.02em;
    z-index: 2;
  }

  .island {
    position: absolute;
    left: 50%;
    top: 11px;
    transform: translateX(-50%);
    width: 92px;
    height: 25px;
    border-radius: 999px;
    background: #050506;
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
  }
  .island::after {
    content: '';
    position: absolute;
    right: 9px;
    top: 50%;
    transform: translateY(-50%);
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #2a3448, #0b0d14 65%);
  }

  .icons {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .viewport {
    position: relative;
    flex: 1;
    width: 100%;
    overflow: hidden;
  }

  .viewport img {
    display: block;
    width: 100%;
    height: auto;
    min-height: 100%;
    object-fit: cover;
    object-position: top center;
  }

  .home-indicator {
    position: absolute;
    left: 50%;
    bottom: 8px;
    transform: translateX(-50%);
    width: 114px;
    height: 4.5px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.28);
    z-index: 3;
  }
  .screen[data-dark-bar="true"] .home-indicator {
    background: rgba(255, 255, 255, 0.35);
  }
</style>
</head>
<body>
  <div class="stage">
    ${sources
			.map(
				(src, i) => `
      <div class="phone">
        <div class="screen" id="screen-${i}">
          <div class="statusbar" id="bar-${i}">
            <span>9:41</span>
            <div class="island"></div>
            <div class="icons">
              <svg width="15" height="10" viewBox="0 0 15 10" fill="currentColor" aria-hidden="true">
                <rect x="0" y="6.5" width="2.4" height="3.5" rx="0.7"/>
                <rect x="3.8" y="4.5" width="2.4" height="5.5" rx="0.7"/>
                <rect x="7.6" y="2.3" width="2.4" height="7.7" rx="0.7"/>
                <rect x="11.4" y="0" width="2.4" height="10" rx="0.7"/>
              </svg>
              <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <path d="M1.2 3.2C4.4 0.5 9.6 0.5 12.8 3.2"/>
                <path d="M3.4 5.7C5.4 4 8.6 4 10.6 5.7"/>
                <circle cx="7" cy="8.5" r="1.1" fill="currentColor" stroke="none"/>
              </svg>
              <svg width="22" height="11" viewBox="0 0 22 11" fill="none" aria-hidden="true">
                <rect x="0.7" y="0.9" width="18" height="9.2" rx="2.4" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.1"/>
                <rect x="2.2" y="2.4" width="15" height="6.2" rx="1.2" fill="currentColor"/>
                <path d="M20 3.8v3.4c.7-.2 1.2-.9 1.2-1.7s-.5-1.5-1.2-1.7Z" fill="currentColor" fill-opacity="0.5"/>
              </svg>
            </div>
          </div>
          <div class="viewport">
            <img id="img-${i}" src="${src}" alt="" />
          </div>
          <div class="home-indicator"></div>
        </div>
      </div>
    `,
			)
			.join('')}
  </div>
  <script>
    const forcedBg = ${JSON.stringify(BAR_BG)};
    const forcedFg = ${JSON.stringify(BAR_FG)};
    async function matchStatusBars() {
      for (let i = 0; i < 3; i++) {
        const img = document.getElementById('img-' + i);
        const bar = document.getElementById('bar-' + i);
        const screen = document.getElementById('screen-' + i);
        if (!img.complete) await new Promise((r) => (img.onload = r));

        let bg = forcedBg;
        let dark = false;
        if (bg === 'auto') {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = 4;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, img.naturalWidth, 4, 0, 0, img.naturalWidth, 4);
          const px = ctx.getImageData(Math.floor(img.naturalWidth * 0.5), 1, 1, 1).data;
          bg = 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')';
          const lum = (0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]) / 255;
          dark = lum < 0.52;
        } else {
          // Simple brightness check for forced hex
          const hex = bg.replace('#', '');
          const r = parseInt(hex.slice(0, 2), 16) || 255;
          const g = parseInt(hex.slice(2, 4), 16) || 255;
          const b = parseInt(hex.slice(4, 6), 16) || 255;
          dark = (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.52;
        }
        const fg = forcedFg === 'auto' ? (dark ? '#ffffff' : '#111111') : forcedFg;
        bar.style.background = bg;
        bar.style.color = fg;
        screen.style.background = bg;
        screen.dataset.darkBar = String(dark);
      }
      window.__ready = true;
    }
    matchStatusBars();
  </script>
</body>
</html>`;

const browser = await chromium.launch({
	executablePath: CHROME_PATH,
	headless: true,
	args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
	const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
	const page = await ctx.newPage();
	await page.setContent(html, { waitUntil: 'load' });
	await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
	await page.waitForTimeout(150);
	await fs.mkdir(path.dirname(outPath), { recursive: true });
	await page.screenshot({ path: outPath, type: 'png' });
	console.log(`Saved 3-phone mockup to ${outPath}`);
} finally {
	await browser.close();
}
