// Scroll reveals: [data-reveal] masks slide up, rules draw from the centre, images
// wipe up. The motion lives in global.css; this only adds .is-in once a target is in
// view, staggering the ones that arrive together. Waits for the intro to hand off.
const root = document.documentElement;

function start() {
	if (!root.classList.contains('has-reveal')) return; // reduced motion: all static

	const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
	const show = (els: HTMLElement[]) => {
		els
			.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
			.forEach((el, i) => {
				el.style.transitionDelay = `${Math.min(i, 8) * 0.07}s`;
				el.classList.add('is-in');
			});
	};

	const io = new IntersectionObserver(
		(entries) => {
			const hits = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
			hits.forEach((el) => io.unobserve(el));
			show(hits);
		},
		{ rootMargin: '0px 0px -8% 0px' },
	);
	targets.forEach((el) => io.observe(el));
}

if (root.classList.contains('is-loading')) window.addEventListener('intro:done', start, { once: true });
else start();
