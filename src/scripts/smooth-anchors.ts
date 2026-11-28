import type Lenis from 'lenis';

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Intercepts same-page anchor links (#work, #about, #contact, #top, …) and
 * glides smoothly through Lenis instead of snapping natively.
 */
export function bindSmoothAnchors(lenis: Lenis) {
	const scrollToHash = (hash: string) => {
		const id = decodeURIComponent(hash.replace(/^#/, ''));
		const isTop = id === '' || id === 'top';
		const target: number | HTMLElement | null = isTop ? 0 : document.getElementById(id);
		if (target === null) return false;

		lenis.scrollTo(target, {
			duration: 1.15,
			easing: easeInOutCubic,
			immediate: matchMedia('(prefers-reduced-motion: reduce)').matches,
		});
		return true;
	};

	document.addEventListener('click', (event) => {
		if (event.defaultPrevented || event.button !== 0) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

		const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href*="#"]');
		if (!link || link.target === '_blank' || link.hasAttribute('download')) return;

		let url: URL;
		try {
			url = new URL(link.href, window.location.href);
		} catch {
			return;
		}
		if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || !url.hash) {
			return;
		}

		if (!scrollToHash(url.hash)) return;

		event.preventDefault();
		const isTop = url.hash === '#' || url.hash === '#top';
		const nextUrl = isTop ? `${url.pathname}${url.search}` : `${url.pathname}${url.search}${url.hash}`;
		if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
			history.pushState(null, '', nextUrl);
		}
	});

	window.addEventListener('popstate', () => {
		scrollToHash(window.location.hash);
	});
}
