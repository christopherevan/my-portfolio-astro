// Portfolio intro: "CSEVAN.COM" enters at the centre, expands into
// "CHRISTOPHER EVAN", flies into .header__logo, and reveals the hero content.
import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import Lenis from 'lenis';
import { bindSmoothAnchors } from './smooth-anchors';

gsap.registerPlugin(CustomEase);

const sharpInOut = CustomEase.create('sharpInOut', 'M0,0 C0.75,0 0.25,1 1,1');

const root = document.documentElement;
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);

// Always start from the top, even on reload.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// Smooth scroll on GSAP's ticker so the intro and scroll share one rAF loop.
const lenis = new Lenis({
	duration: 1.1,
	easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
});
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
bindSmoothAnchors(lenis);
window.addEventListener('gallery:open', () => lenis.stop());
window.addEventListener('gallery:close', () => {
	if (!root.classList.contains('is-loading')) lenis.start();
});
if (root.classList.contains('is-loading')) lenis.stop();

function finish(animatedEls: HTMLElement[] = [], cleanup?: () => void) {
	cleanup?.();
	if (animatedEls.length) {
		gsap.set(animatedEls, { clearProps: 'transform,opacity,visibility,clipPath' });
	}
	root.classList.remove('is-loading');
	lenis.start();
	window.dispatchEvent(new Event('intro:done'));
}

async function playIntro() {
	if (!root.classList.contains('is-loading')) return;

	const overlay = $('.name-intro');
	const bg = $('.name-intro__bg');
	const word = $('.name-intro__word');
	const adds = gsap.utils.toArray<HTMLElement>('.name-intro__add');
	const drop = $('.name-intro__drop');
	const header = $('.header');
	const logo = $('.header__logo');
	const nav = $('.header__nav');
	const hero = $('.intro__hero');
	const head = $('.intro__head');
	const h1 = $('.intro__head .h1');
	const h2 = $('.intro__head .h2');
	const info = $('.intro__info');
	const infoLine = $('.intro__info-line');

	if (!overlay || !bg || !word || !adds.length || !drop || !header || !logo || !nav || !hero || !head || !h1 || !h2 || !info || !infoLine) {
		finish();
		return;
	}

	const addInners = adds.map((el) => el.querySelector<HTMLElement>('.name-intro__inner')!);
	const dropInner = drop.querySelector<HTMLElement>('.name-intro__inner')!;
	const infoParts = gsap.utils.toArray<HTMLElement>('.intro__info .mask > *');

	await document.fonts.ready;
	window.scrollTo(0, 0);

	// Normalized progress scalars (0..1) so window resizes mid-animation only
	// refresh the target pixel metrics without restarting or distorting eases.
	const state = {
		enterY: 28,
		expand: 0, // 0 = "CSEVAN.COM", 1 = "CHRISTOPHER EVAN"
		drop: 1, // 1 = ".COM" full width, 0 = collapsed
		move: 0, // 0 = centred in viewport, 1 = landed on .header__logo
	};

	const metrics = {
		addWidths: adds.map(() => 0),
		dropWidth: 0,
		targetX: 0,
		targetY: 0,
		targetScale: 1,
	};

	function applyWord() {
		adds.forEach((el, i) => {
			el.style.width = `${metrics.addWidths[i] * state.expand}px`;
		});
		drop.style.width = `${metrics.dropWidth * state.drop}px`;

		const x = metrics.targetX * state.move;
		const y = state.enterY + metrics.targetY * state.move;
		const scale = 1 + (metrics.targetScale - 1) * state.move;
		word.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
	}

	// Synchronously measure live segment widths and the FLIP flight vector from
	// the centred expanded wordmark to .header__logo (safe during resize; runs
	// within one task before paint so nothing flickers).
	function measure() {
		const prevTransform = word.style.transform;
		const prevClip = word.style.clipPath;

		word.style.transform = 'none';
		word.style.clipPath = 'none';
		adds.forEach((el) => {
			el.style.width = 'auto';
		});
		drop.style.width = 'auto';

		metrics.addWidths = adds.map((el) => el.getBoundingClientRect().width);
		metrics.dropWidth = drop.getBoundingClientRect().width;

		drop.style.width = '0px';
		const expandedRect = word.getBoundingClientRect();
		const logoRect = logo.getBoundingClientRect();

		const scaleX = expandedRect.width > 0 ? logoRect.width / expandedRect.width : 1;
		const scaleY = expandedRect.height > 0 ? logoRect.height / expandedRect.height : 1;
		metrics.targetScale = Math.min(scaleX, scaleY);
		metrics.targetX = logoRect.left - expandedRect.left;
		metrics.targetY = logoRect.top - expandedRect.top;

		word.style.clipPath = prevClip;
		word.style.transform = prevTransform;
		applyWord();
	}

	// 1. Measure initial geometry and set "CSEVAN.COM" waiting just below its clip.
	word.style.transformOrigin = '0 0';
	gsap.set(addInners, { opacity: 0 });
	gsap.set(dropInner, { opacity: 1 });
	gsap.set(word, {
		opacity: 0,
		clipPath: 'inset(0% 0% 100% 0%)',
	});
	measure();

	// 2. Prepare page elements behind the opaque overlay backdrop.
	//    Using percentage yPercent (115%) instead of cached pixel offsets means
	//    masked lines stay fully hidden even if text re-wraps on resize.
	gsap.set(header, { opacity: 1 });
	gsap.set(logo, { opacity: 0 });
	gsap.set(nav, { opacity: 0, y: -10 });
	gsap.set(hero, { visibility: 'visible', clipPath: 'inset(100% 0% 0% 0%)' });
	gsap.set([head, info], { opacity: 1 });
	gsap.set([h1, h2, ...infoParts], { yPercent: 115, autoAlpha: 0 });
	gsap.set(infoLine, { scaleX: 0 });

	const onResize = () => {
		if (!root.classList.contains('is-loading')) return;
		window.scrollTo(0, 0);
		measure();
	};
	window.addEventListener('resize', onResize, { passive: true });
	window.visualViewport?.addEventListener('resize', onResize, { passive: true });

	const cleanup = () => {
		window.removeEventListener('resize', onResize);
		window.visualViewport?.removeEventListener('resize', onResize);
	};

	const animatedPageEls = [header, logo, nav, hero, head, h1, h2, info, infoLine, ...infoParts];

	const tl = gsap.timeline({
		defaults: { ease: 'power2.inOut' },
		onComplete: () => finish(animatedPageEls, cleanup),
	});

	// Step 1: "CSEVAN.COM" enters cleanly at the centre.
	tl.addLabel('enter', 0.1)
		.to(
			state,
			{
				enterY: 0,
				duration: 0.65,
				ease: sharpInOut,
				onUpdate: applyWord,
			},
			'enter',
		)
		.to(
			word,
			{
				opacity: 1,
				clipPath: 'inset(0% 0% 0% 0%)',
				duration: 0.65,
				ease: sharpInOut,
			},
			'enter',
		)
		.set(word, { clipPath: 'none' }, 'enter+=0.66');

	// Step 2: Expand "CSEVAN.COM" → "CHRISTOPHER EVAN".
	tl.addLabel('expand', 'enter+=0.8')
		.to(
			state,
			{
				expand: 1,
				duration: 0.85,
				ease: sharpInOut,
				onUpdate: applyWord,
			},
			'expand',
		)
		.to(addInners, { opacity: 1, duration: 0.5, ease: 'power2.inOut' }, 'expand+=0.18')
		.to(
			state,
			{
				drop: 0,
				duration: 0.75,
				ease: sharpInOut,
				onUpdate: applyWord,
			},
			'expand',
		)
		.to(dropInner, { opacity: 0, duration: 0.35, ease: 'power2.inOut' }, 'expand');

	// Step 3: Glide "CHRISTOPHER EVAN" into the navbar logo and clear the backdrop.
	tl.addLabel('move', 'expand+=1.05')
		.to(
			state,
			{
				move: 1,
				duration: 0.9,
				ease: sharpInOut,
				onUpdate: applyWord,
			},
			'move',
		)
		.to(bg, { opacity: 0, duration: 0.7, ease: 'power2.inOut' }, 'move+=0.15')
		.to(nav, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.inOut' }, 'move+=0.35')
		.set(logo, { opacity: 1 }, 'move+=0.9')
		.set(overlay, { autoAlpha: 0 }, 'move+=0.9');

	// Step 4: Reveal the rest of the above-the-fold content with ease-in-out motion.
	tl.addLabel('reveal', 'move+=0.45')
		.to(hero, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.95, ease: sharpInOut }, 'reveal')
		.set(h1, { autoAlpha: 1 }, 'reveal+=0.08')
		.to(h1, { yPercent: 0, duration: 0.75, ease: sharpInOut }, 'reveal+=0.08')
		.set(h2, { autoAlpha: 1 }, 'reveal+=0.2')
		.to(h2, { yPercent: 0, duration: 0.75, ease: sharpInOut }, 'reveal+=0.2')
		.to(infoLine, { scaleX: 1, duration: 0.8, ease: 'power2.inOut' }, 'reveal+=0.28')
		.set(infoParts, { autoAlpha: 1 }, 'reveal+=0.36')
		.to(infoParts, { yPercent: 0, duration: 0.65, stagger: 0.06, ease: sharpInOut }, 'reveal+=0.36');

	if (import.meta.env.DEV) Object.assign(window, { __introTl: tl });
}

if (document.readyState === 'complete') playIntro();
else window.addEventListener('load', () => playIntro(), { once: true });
