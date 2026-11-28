// Captures desktop (1440x900 @2x) and mobile (393x852 @2x) screenshots of
// rodabeltindoperkasa.com using the locally installed Google Chrome via playwright-core.
// Usage: node scripts/capture-rbp.mjs [outputDir]

import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = process.env.CHROME_PATH || '/usr/bin/google-chrome-stable';
const OUT_DIR = path.resolve(process.argv[2] || 'scripts/.raw-rbp');

const DESKTOP_PAGES = [
	{ name: 'desktop-home', url: 'https://rodabeltindoperkasa.com/en' },
	{ name: 'desktop-products', url: 'https://rodabeltindoperkasa.com/en/products' },
	{ name: 'desktop-category', url: 'https://rodabeltindoperkasa.com/en/products/modular-belts' },
	{ name: 'desktop-product', url: 'https://rodabeltindoperkasa.com/en/catalog/movex/p/1072-525-flat-top-transfer' },
	{ name: 'desktop-quote', url: 'https://rodabeltindoperkasa.com/en/quote' },
	{ name: 'desktop-id', url: 'https://rodabeltindoperkasa.com/id' },
];

const MOBILE_PAGES = [
	{ name: 'mobile-home', url: 'https://rodabeltindoperkasa.com/en' },
	{ name: 'mobile-products', url: 'https://rodabeltindoperkasa.com/en/products' },
	{ name: 'mobile-category', url: 'https://rodabeltindoperkasa.com/en/products/modular-belts' },
	{ name: 'mobile-product', url: 'https://rodabeltindoperkasa.com/en/catalog/movex/p/1072-525-flat-top-transfer' },
];

async function settle(page) {
	await page.waitForLoadState('networkidle').catch(() => {});
	await page.evaluate(async () => {
		await document.fonts.ready;
		// Dismiss locale suggestion banner if present
		const dismiss = document.querySelector('[data-locale-dismiss], .locale-banner button, [aria-label*="dismiss" i], [aria-label*="close" i]');
		if (dismiss instanceof HTMLElement && dismiss.closest('[class*="locale" i], [id*="locale" i]')) {
			dismiss.click();
		}
		// Force eager image decode for visible imgs
		const imgs = Array.from(document.images);
		await Promise.all(
			imgs.map((img) => {
				if (img.loading === 'lazy') img.loading = 'eager';
				if (img.complete) return img.decode().catch(() => {});
				return new Promise((res) => {
					img.addEventListener('load', () => img.decode().catch(() => {}).finally(res), { once: true });
					img.addEventListener('error', res, { once: true });
				});
			}),
		);
	});
	await page.waitForTimeout(600);
}

await fs.mkdir(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
	executablePath: CHROME_PATH,
	headless: true,
	args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

try {
	const desktopCtx = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: 2,
		locale: 'en-US',
	});
	const desktopPage = await desktopCtx.newPage();

	for (const item of DESKTOP_PAGES) {
		console.log(`Capturing ${item.name} (${item.url})...`);
		await desktopPage.goto(item.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
		await settle(desktopPage);
		await desktopPage.screenshot({
			path: path.join(OUT_DIR, `${item.name}.png`),
			type: 'png',
		});
	}

	// Also try capturing desktop search overlay/dropdown if an input or search button exists
	await desktopPage.goto('https://rodabeltindoperkasa.com/en', { waitUntil: 'domcontentloaded', timeout: 30000 });
	await settle(desktopPage);
	const searchInput = desktopPage.locator('input[type="search"], input[name="q"], input[placeholder*="search" i]').first();
	const searchBtn = desktopPage.locator('button[aria-label*="search" i], [data-search-open]').first();
	if (await searchBtn.isVisible().catch(() => false)) {
		await searchBtn.click();
		await desktopPage.waitForTimeout(300);
	}
	if (await searchInput.isVisible().catch(() => false)) {
		await searchInput.click();
		await searchInput.fill('modular belt');
		await desktopPage.waitForTimeout(1200);
		await desktopPage.screenshot({
			path: path.join(OUT_DIR, 'desktop-search.png'),
			type: 'png',
		});
		console.log('Captured desktop-search');
	}
	await desktopCtx.close();

	const mobileCtx = await browser.newContext({
		viewport: { width: 393, height: 852 },
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: true,
		locale: 'en-US',
	});
	const mobilePage = await mobileCtx.newPage();

	for (const item of MOBILE_PAGES) {
		console.log(`Capturing ${item.name} (${item.url})...`);
		await mobilePage.goto(item.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
		await settle(mobilePage);
		await mobilePage.screenshot({
			path: path.join(OUT_DIR, `${item.name}.png`),
			type: 'png',
		});
	}
	await mobileCtx.close();

	console.log(`Done! Saved raw screenshots to ${OUT_DIR}`);
} finally {
	await browser.close();
}
