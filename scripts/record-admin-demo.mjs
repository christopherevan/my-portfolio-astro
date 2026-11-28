// Records a smooth choreographed walkthrough of https://demo.csevan.com (Kinetra Admin)
// using lossless CDP Page.startScreencast frames, composites it inside a matching
// 1600x1000 minimal macOS OS window frame, and encodes web-optimized MP4 + WebM loops.
//
// Usage: node scripts/record-admin-demo.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const CHROME_PATH = process.env.CHROME_PATH || '/usr/bin/google-chrome-stable';
const urlArg = process.argv.find((a) => a.startsWith('--url='))?.slice('--url='.length);
const DEMO_URL = urlArg || process.env.DEMO_URL || 'https://demo.csevan.com';
const TMP_DIR = path.resolve('scripts/.raw-video');
const FRAMES_DIR = path.join(TMP_DIR, 'frames');
const OUT_DIR = path.resolve('public/videos');

const CANVAS_W = 1600;
const CANVAS_H = 1000;
const WIN_W = 1392;
const BAR_H = 36;
const BODY_H = 870; // exact 16:10 (1392 / 870 = 1.6)
const WIN_X = (CANVAS_W - WIN_W) / 2; // 104
const WIN_Y = (CANVAS_H - (BAR_H + BODY_H)) / 2; // 47
const BODY_Y = WIN_Y + BAR_H; // 83

const DO_RECORD = !process.argv.includes('--encode');
const DO_ENCODE = !process.argv.includes('--record');

if (DO_RECORD) {
	await fs.rm(TMP_DIR, { recursive: true, force: true });
	await fs.mkdir(FRAMES_DIR, { recursive: true });
}
await fs.mkdir(OUT_DIR, { recursive: true });

// Build a 1600x1000 transparent-cutout OS window frame PNG via Chrome so the rounded
// corners, shadow, stone radial lighting, and title bar match compose-os-window.mjs exactly.
async function renderFrameOverlay(browser, outPng) {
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

    <text x="${CANVAS_W / 2}" y="${WIN_Y + BAR_H / 2 + 4.5}" text-anchor="middle" fill="#76746e" font-size="12.5" font-weight="500" letter-spacing="-0.005em">demo.csevan.com</text>
    <rect x="${WIN_X + 0.5}" y="${WIN_Y + 0.5}" width="${WIN_W - 1}" height="${BAR_H + BODY_H - 1}" rx="12" fill="none" stroke="rgba(0,0,0,0.10)" stroke-width="1" />
  </svg>
</body>
</html>`;

	const ctx = await browser.newContext({ viewport: { width: CANVAS_W, height: CANVAS_H }, deviceScaleFactor: 1 });
	const page = await ctx.newPage();
	await page.setContent(html, { waitUntil: 'load' });
	await page.waitForTimeout(100);
	await page.screenshot({ path: outPng, type: 'png', omitBackground: true });
	await ctx.close();
}

const CURSOR_INIT_SCRIPT = () => {
	const install = () => {
		if (document.getElementById('__demo-cursor')) return;
		const style = document.createElement('style');
		style.id = '__demo-cursor-style';
		style.textContent = `
      #__demo-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 22px;
        height: 22px;
        pointer-events: none;
        z-index: 2147483647;
        transform: translate3d(-100px, -100px, 0);
        filter: drop-shadow(0 2px 4px rgba(0,0,0,0.28));
      }
      .__demo-ripple {
        position: fixed;
        width: 30px;
        height: 30px;
        margin: -15px 0 0 -15px;
        border-radius: 50%;
        border: 2px solid rgba(37, 99, 235, 0.72);
        background: rgba(37, 99, 235, 0.16);
        pointer-events: none;
        z-index: 2147483646;
        transform: scale(0.3);
        opacity: 1;
        transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.4s ease-out;
      }
      .__demo-ripple.go {
        transform: scale(1.5);
        opacity: 0;
      }
    `;
		(document.head || document.documentElement).appendChild(style);

		const el = document.createElement('div');
		el.id = '__demo-cursor';
		el.innerHTML = `<svg width="22" height="22" viewBox="0 0 20 20" fill="none">
      <path d="M3 2.5L15.8 9.6L10.2 11.1L7.8 16.5L3 2.5Z" fill="#111318" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
    </svg>`;
		document.documentElement.appendChild(el);

		window.addEventListener(
			'mousemove',
			(e) => {
				const cur = document.getElementById('__demo-cursor');
				if (cur) cur.style.transform = `translate3d(${e.clientX - 2}px, ${e.clientY - 2}px, 0)`;
			},
			{ passive: true },
		);

		window.addEventListener(
			'mousedown',
			(e) => {
				const r = document.createElement('div');
				r.className = '__demo-ripple';
				r.style.left = `${e.clientX}px`;
				r.style.top = `${e.clientY}px`;
				document.documentElement.appendChild(r);
				requestAnimationFrame(() => r.classList.add('go'));
				setTimeout(() => r.remove(), 450);
			},
			{ passive: true },
		);
	};

	if (document.documentElement) install();
	else document.addEventListener('DOMContentLoaded', install, { once: true });
};

let curX = 760;
let curY = 420;

async function glideTo(page, x, y, steps = 24) {
	const sx = curX;
	const sy = curY;
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
		const nx = sx + (x - sx) * ease;
		const ny = sy + (y - sy) * ease;
		await page.mouse.move(nx, ny);
		await page.waitForTimeout(16);
	}
	curX = x;
	curY = y;
}

async function glideClick(page, locator, steps = 20) {
	await locator.waitFor({ state: 'visible', timeout: 10000 });
	let box = await locator.boundingBox();
	if (!box) return false;
	if (box.y < 20 || box.y + box.height > 880) {
		await locator.scrollIntoViewIfNeeded().catch(() => {});
		box = await locator.boundingBox();
		if (!box) return false;
	}
	const tx = box.x + Math.min(box.width * 0.45, Math.max(18, box.width - 18));
	const ty = box.y + box.height * 0.5;
	await glideTo(page, tx, ty, steps);
	await page.waitForTimeout(90);
	await page.mouse.click(tx, ty);
	return true;
}

async function smoothScroll(page, deltaY, durationMs = 900) {
	const info = await page.evaluate(
		({ dy, ms }) =>
			new Promise((resolve) => {
				const docOverflow = document.documentElement.scrollHeight - window.innerHeight;
				let target = null;
				if (docOverflow <= 12) {
					const candidates = Array.from(document.querySelectorAll('main, [class*="overflow-y"], [class*="overflow-auto"], section, div'))
						.filter((el) => {
							const st = getComputedStyle(el);
							const oy = st.overflowY;
							return (oy === 'auto' || oy === 'scroll') && el.scrollHeight - el.clientHeight > 20 && el.clientWidth > 500;
						})
						.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
					target = candidates[0] || null;
				}

				const getY = () => (target ? target.scrollTop : window.scrollY);
				const setY = (y) => {
					if (target) target.scrollTop = y;
					else window.scrollTo(0, y);
				};
				const maxY = target
					? Math.max(0, target.scrollHeight - target.clientHeight)
					: Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

				const startY = getY();
				const endY = Math.max(0, Math.min(maxY, startY + dy));
				const actualDy = endY - startY;
				if (Math.abs(actualDy) < 2) {
					resolve({ scrolled: 0, maxY, mode: target ? target.tagName : 'window' });
					return;
				}

				const t0 = performance.now();
				const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
				const step = (now) => {
					const p = Math.min(1, (now - t0) / ms);
					setY(startY + actualDy * ease(p));
					if (p < 1) requestAnimationFrame(step);
					else resolve({ scrolled: Math.round(actualDy), maxY: Math.round(maxY), mode: target ? target.tagName : 'window' });
				};
				requestAnimationFrame(step);
			}),
		{ dy: deltaY, ms: durationMs },
	);
	console.log(`  scroll(${deltaY}) ->`, info);
}

async function settle(page, ms = 450) {
	await page.waitForLoadState('networkidle', { timeout: 3500 }).catch(() => {});
	await page.waitForTimeout(ms);
}

const concatPath = path.join(TMP_DIR, 'frames.txt');
const overlayPath = path.join(TMP_DIR, 'frame-overlay.png');

if (DO_RECORD) {
	const browser = await chromium.launch({
		executablePath: CHROME_PATH,
		headless: true,
		args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
	});

	const frames = [];
	let writeQueue = Promise.resolve();

	try {
		await renderFrameOverlay(browser, overlayPath);
		console.log('Rendered OS window frame overlay.');

		const ctx = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			deviceScaleFactor: 1,
			locale: 'en-US',
		});
		await ctx.addInitScript(CURSOR_INIT_SCRIPT);
		const page = await ctx.newPage();

	console.log(`Logging into ${DEMO_URL} as Admin...`);
	await page.goto(DEMO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
	await settle(page, 600);

	const exploreBtn = page.locator('button:has-text("Explore as Admin")').first();
	if (await exploreBtn.isVisible().catch(() => false)) {
		await exploreBtn.waitFor({ state: 'visible', timeout: 15000 });
		await exploreBtn.click();
		await page.waitForURL('**/dashboard**', { timeout: 30000 });
		await settle(page, 700);
	} else if (!page.url().includes('/dashboard')) {
		// Fallback if local dev opens directly on login form
		const userInput = page.locator('input[name="username"], input[name="email"], input[type="text"]').first();
		const passInput = page.locator('input[type="password"]').first();
		if (await userInput.isVisible().catch(() => false)) {
			await userInput.fill('demo');
			await passInput.fill('demo1234');
			await page.locator('button[type="submit"]').first().click();
			await page.waitForURL('**/dashboard**', { timeout: 30000 });
			await settle(page, 700);
		}
	}

	// Dismiss Welcome modal cleanly before recording starts
	const startExploring = page.locator('button:has-text("Start exploring")').first();
	if (await startExploring.isVisible().catch(() => false)) {
		await startExploring.click();
		await page.waitForTimeout(600);
	}

	await page.mouse.move(curX, curY);
	await page.waitForTimeout(150);

	// Start lossless CDP screencast right on the live Dashboard
	const cdp = await ctx.newCDPSession(page);
	let recording = true;

	cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
		try {
			await cdp.send('Page.screencastFrameAck', { sessionId });
		} catch {}
		if (!recording) return;
		const idx = frames.length;
		const file = path.join(FRAMES_DIR, `f${String(idx).padStart(5, '0')}.png`);
		const ts = typeof metadata.timestamp === 'number' ? metadata.timestamp : Date.now() / 1000;
		frames.push({ file, ts });
		writeQueue = writeQueue.then(() => fs.writeFile(file, Buffer.from(data, 'base64')));
	});

	await cdp.send('Page.startScreencast', {
		format: 'png',
		maxWidth: 1440,
		maxHeight: 900,
		everyNthFrame: 1,
	});
	// Nudge 1px so frame 0 emits immediately
	await page.mouse.move(curX + 1, curY);
	console.log('Recording choreography on:', page.url());

	// 1. Dashboard hold + click another part to animate Recharts price history + smooth scroll
	await page.waitForTimeout(700);
	const partBtn = page.locator('button:has-text("×")').nth(2);
	if (await partBtn.isVisible().catch(() => false)) {
		console.log('  clicking 3rd most-quoted part');
		await glideClick(page, partBtn, 22);
		await settle(page, 850);
	}
	await smoothScroll(page, 540, 1000);
	await page.waitForTimeout(550);
	await smoothScroll(page, -540, 650);

	// 2. Quotations -> filter On progress -> open rich active quotation detail
	const quotationsLink = page.locator('[data-sidebar] a[href="/quotations"]').first();
	console.log('  navigating to Quotations');
	await glideClick(page, quotationsLink, 20);
	await page.waitForURL('**/quotations**', { timeout: 15000 });
	await settle(page, 650);

	const onProgressTab = page.locator('button:has-text("On progress")').first();
	if (await onProgressTab.isVisible().catch(() => false)) {
		console.log('  filtering On progress quotations');
		await glideClick(page, onProgressTab, 18);
		await settle(page, 600);
	}

	const activeQuote = page.locator('tbody a[href*="/quotations/"]').first();
	if (await activeQuote.isVisible().catch(() => false)) {
		console.log('  opening quotation detail');
		await glideClick(page, activeQuote, 20);
		await page.waitForURL('**/quotations/**', { timeout: 15000 });
		await settle(page, 750);
		await smoothScroll(page, 460, 950);
		await page.waitForTimeout(600);
		await smoothScroll(page, -460, 600);
		const soTab = page.locator('button:has-text("Sales order")').first();
		if (await soTab.isVisible().catch(() => false)) {
			console.log('  switching to Sales order tab');
			await glideClick(page, soTab, 18);
			await page.waitForTimeout(800);
		}
	}

	// 3. Inquiries inbox -> smooth scroll
	const inquiriesLink = page.locator('[data-sidebar] a[href="/inquiries"]').first();
	console.log('  navigating to Inquiries');
	await glideClick(page, inquiriesLink, 20);
	await page.waitForURL('**/inquiries**', { timeout: 15000 });
	await settle(page, 650);
	await smoothScroll(page, 260, 750);
	await page.waitForTimeout(450);

	// 4. AI description review -> Bahasa Indonesia -> Fact sheet -> flagged item
	const aiLink = page.locator('[data-sidebar] a[href="/catalog/descriptions"]').first();
	console.log('  navigating to AI descriptions');
	await glideClick(page, aiLink, 20);
	await page.waitForURL('**/catalog/descriptions**', { timeout: 15000 });
	await settle(page, 800);

	const idTab = page.locator('button:has-text("Bahasa Indonesia")').first();
	if (await idTab.isVisible().catch(() => false)) {
		console.log('  clicking Bahasa Indonesia tab');
		await glideClick(page, idTab, 18);
		await page.waitForTimeout(750);
	}
	const factTab = page.locator('button:has-text("Fact sheet")').first();
	if (await factTab.isVisible().catch(() => false)) {
		console.log('  clicking Fact sheet tab');
		await glideClick(page, factTab, 16);
		await page.waitForTimeout(750);
	}
	const flaggedItem = page.locator('button:has-text("Series 520 Flush Grid Belt")').first();
	if (await flaggedItem.isVisible().catch(() => false)) {
		console.log('  clicking flagged item');
		await glideClick(page, flaggedItem, 20);
		await page.waitForTimeout(950);
	}

	// 5. Return smoothly to Dashboard for a seamless loop restart
	const dashLink = page.locator('[data-sidebar] a[href="/dashboard"]:has-text("Dashboard")').first();
	console.log('  returning to Dashboard');
	await glideClick(page, dashLink, 20);
	await page.waitForURL('**/dashboard**', { timeout: 15000 });
	await settle(page, 650);
	// Nudge cursor softly back to center-ish so final frame emits cleanly
	await glideTo(page, 760, 420, 16);
	await page.waitForTimeout(350);

		recording = false;
		await cdp.send('Page.stopScreencast').catch(() => {});
		await writeQueue;
		await ctx.close();
		console.log(`Captured ${frames.length} lossless PNG frames.`);
	} finally {
		await browser.close();
	}

	if (frames.length < 5) {
		throw new Error(`Too few frames captured (${frames.length})`);
	}

	// Build ffmpeg concat manifest with exact real frame durations
	const concatLines = [];
	for (let i = 0; i < frames.length; i++) {
		concatLines.push(`file '${frames[i].file}'`);
		const rawDur = i < frames.length - 1 ? frames[i + 1].ts - frames[i].ts : 0.45;
		const dur = Math.max(0.016, Math.min(1.4, rawDur));
		concatLines.push(`duration ${dur.toFixed(4)}`);
	}
	concatLines.push(`file '${frames[frames.length - 1].file}'`);
	await fs.writeFile(concatPath, concatLines.join('\n') + '\n');
}

if (!DO_ENCODE) {
	console.log('Recording complete (--record mode).');
	process.exit(0);
}

const mp4Out = path.join(OUT_DIR, 'kinetra-admin-demo.mp4');
const webmOut = path.join(OUT_DIR, 'kinetra-admin-demo.webm');

const filterGraph = `[0:v]scale=${WIN_W}:${BODY_H}:flags=lanczos,fps=30[v];color=c=#d1d5db:s=${CANVAS_W}x${CANVAS_H}:r=30[bg];[bg][v]overlay=${WIN_X}:${BODY_Y}:shortest=1[comp];[comp][1:v]overlay=0:0[out]`;

console.log('Encoding H.264 MP4...');
execFileSync(
	'ffmpeg',
	[
		'-y',
		'-f',
		'concat',
		'-safe',
		'0',
		'-i',
		concatPath,
		'-i',
		overlayPath,
		'-filter_complex',
		filterGraph,
		'-map',
		'[out]',
		'-an',
		'-c:v',
		'libx264',
		'-preset',
		'slow',
		'-crf',
		'21',
		'-pix_fmt',
		'yuv420p',
		'-movflags',
		'+faststart',
		mp4Out,
	],
	{ stdio: 'inherit' },
);

console.log('Encoding VP9 WebM...');
execFileSync(
	'ffmpeg',
	[
		'-y',
		'-f',
		'concat',
		'-safe',
		'0',
		'-i',
		concatPath,
		'-i',
		overlayPath,
		'-filter_complex',
		filterGraph,
		'-map',
		'[out]',
		'-an',
		'-c:v',
		'libvpx-vp9',
		'-crf',
		'30',
		'-b:v',
		'0',
		'-row-mt',
		'1',
		'-deadline',
		'good',
		'-cpu-used',
		'2',
		'-pix_fmt',
		'yuv420p',
		webmOut,
	],
	{ stdio: 'inherit' },
);

// Extract QA keyframes across the finished video to inspect visually
execFileSync('ffmpeg', ['-y', '-i', mp4Out, '-vf', 'fps=1/3', path.join(TMP_DIR, 'qa-frame-%02d.png')]);

const durStr = execFileSync('ffprobe', [
	'-v',
	'error',
	'-show_entries',
	'format=duration',
	'-of',
	'default=noprint_wrappers=1:nokey=1',
	mp4Out,
])
	.toString()
	.trim();
const [mp4Stat, webmStat] = await Promise.all([fs.stat(mp4Out), fs.stat(webmOut)]);
console.log(
	`Done! Duration: ${Number(durStr).toFixed(1)}s | MP4: ${(mp4Stat.size / 1024).toFixed(0)} KB | WebM: ${(webmStat.size / 1024).toFixed(0)} KB`,
);
