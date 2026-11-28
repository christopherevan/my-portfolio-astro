// Portfolio intro: "CSEVAN.COM" enters at the centre, expands into
// "CHRISTOPHER EVAN", flies into .header__logo (wrapping into two lines
// cleanly on narrow mobile viewports), and reveals the hero content.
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
	const firstPart = $('.name-intro__first');
	const lastPart = $('.name-intro__last');
	const adds = gsap.utils.toArray<HTMLElement>('.name-intro__add');
	const drop = $('.name-intro__drop');
	const header = $('.header');
	const logo = $('.header__logo');
	const logoFirst = $('[data-logo-first]');
	const logoLast = $('[data-logo-last]');
	const nav = $('.header__nav');
	const hero = $('.intro__hero');
	const head = $('.intro__head');
	const h1 = $('.intro__head .h1');
	const h2 = $('.intro__head .h2');
	const info = $('.intro__info');
	const infoLine = $('.intro__info-line');

	if (
		!overlay ||
		!bg ||
		!word ||
		!firstPart ||
		!lastPart ||
		!adds.length ||
		!drop ||
		!header ||
		!logo ||
		!logoFirst ||
		!logoLast ||
		!nav ||
		!hero ||
		!head ||
		!h1 ||
		!h2 ||
		!info ||
		!infoLine
	) {
		finish();
		return;
	}

	const addInners = adds.map((el) => el.querySelector<HTMLElement>('.name-intro__inner')!);
	const dropInner = drop.querySelector<HTMLElement>('.name-intro__inner')!;
	const infoParts = gsap.utils.toArray<HTMLElement>('.intro__info .mask > *');

	await document.fonts.ready;
	window.scrollTo(0, 0);

	// Normalized progress scalars (0..1) so window resizes mid-animation only
	// refresh target pixel metrics without restarting or distorting eases.
	const state = {
		enterY: 28,
		expand: 0, // 0 = "CSEVAN.COM", 1 = "CHRISTOPHER EVAN"
		drop: 1, // 1 = ".COM" full width, 0 = collapsed
		move: 0, // 0 = centred in viewport, 1 = landed on .header__logo
	};

	const metrics = {
		addWidths: adds.map(() => 0),
		dropWidth: 0,
		targetScale: 1,
		firstX: 0,
		firstY: 0,
		lastX: 0,
		lastY: 0,
		wrapArc: 0,
	};

	function applyWord() {
		adds.forEach((el, i) => {
			el.style.width = `${metrics.addWidths[i] * state.expand}px`;
		});
		drop.style.width = `${metrics.dropWidth * state.drop}px`;

		word.style.transform = `translate3d(0, ${state.enterY}px, 0)`;

		if (state.move === 0) {
			firstPart.style.transform = 'none';
			lastPart.style.transform = 'none';
		} else {
			const scale = 1 + (metrics.targetScale - 1) * state.move;
			const arcY = metrics.wrapArc * Math.sin(Math.PI * state.move);
			firstPart.style.transform = `translate3d(${metrics.firstX * state.move}px, ${metrics.firstY * state.move}px, 0) scale(${scale})`;
			lastPart.style.transform = `translate3d(${metrics.lastX * state.move}px, ${metrics.lastY * state.move + arcY}px, 0) scale(${scale})`;
		}
	}

	// Synchronously measure live segment widths and per-word FLIP vectors from
	// the centred expanded wordmark to each word in .header__logo. Because
	// "CHRISTOPHER" and "EVAN" track their own spans, a wrapped 2-line mobile
	// navbar logo lands just as seamlessly as a single-line desktop logo.
	function measure() {
		const prevWordTransform = word.style.transform;
		const prevClip = word.style.clipPath;

		word.style.transform = 'none';
		word.style.clipPath = 'none';
		firstPart.style.transform = 'none';
		lastPart.style.transform = 'none';
		adds.forEach((el) => {
			el.style.width = 'auto';
		});
		drop.style.width = 'auto';

		metrics.addWidths = adds.map((el) => el.getBoundingClientRect().width);
		metrics.dropWidth = drop.getBoundingClientRect().width;

		drop.style.width = '0px';
		const firstExp = firstPart.getBoundingClientRect();
		const lastExp = lastPart.getBoundingClientRect();
		const targetFirst = logoFirst.getBoundingClientRect();
		const targetLast = logoLast.getBoundingClientRect();

		metrics.targetScale = firstExp.width > 0 ? targetFirst.width / firstExp.width : 1;
		metrics.firstX = targetFirst.left - firstExp.left;
		metrics.firstY = targetFirst.top - firstExp.top;
		metrics.lastX = targetLast.left - lastExp.left;
		metrics.lastY = targetLast.top - lastExp.top;
		// When .header__logo wraps onto 2 lines, arc "EVAN" gently underneath
		// "CHRISTOPHER" mid-flight so the two words never collide.
		const isWrapped = targetLast.top > targetFirst.top + 4;
		metrics.wrapArc = isWrapped ? firstExp.height * 0.95 : 0;

		word.style.clipPath = prevClip;
		word.style.transform = prevWordTransform;
		applyWord();
	}

	// 1. Measure initial geometry and set "CSEVAN.COM" waiting just below its clip.
	firstPart.style.transformOrigin = '0 0';
	lastPart.style.transformOrigin = '0 0';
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

	// Step 3: Glide "CHRISTOPHER" & "EVAN" into their exact navbar positions.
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
