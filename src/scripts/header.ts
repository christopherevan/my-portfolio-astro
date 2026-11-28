// Header utilities: live Surabaya (WIB / GMT+7) clock, scroll progress hairline,
// and active section highlighting for the portfolio navbar.

const header = document.querySelector<HTMLElement>('.header');
const progressEl = document.querySelector<HTMLElement>('[data-scroll-progress]');
const timeEl = document.querySelector<HTMLElement>('[data-local-time]');
const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-link]'));

if (timeEl) {
	const fmt = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Asia/Jakarta',
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	});
	const tick = () => {
		timeEl.textContent = `${fmt.format(new Date())} WIB`;
	};
	tick();
	window.setInterval(tick, 30_000);
}

let rafPending = false;
const updateScroll = () => {
	rafPending = false;
	const y = window.scrollY;
	const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
	const ratio = Math.max(0, Math.min(1, y / max));

	if (header) header.classList.toggle('is-scrolled', y > 12);
	if (progressEl) progressEl.style.transform = `scaleX(${ratio})`;

	if (navLinks.length) {
		const probe = y + window.innerHeight * 0.35;
		let active = '';
		for (const link of navLinks) {
			const id = link.dataset.navLink;
			if (!id) continue;
			const section = document.getElementById(id);
			if (section && probe >= section.offsetTop) active = id;
		}
		// At the very bottom of the page, ensure Contact highlights even on tall screens.
		if (y + window.innerHeight >= document.documentElement.scrollHeight - 24) {
			active = navLinks[navLinks.length - 1]?.dataset.navLink ?? active;
		}
		for (const link of navLinks) {
			const on = link.dataset.navLink === active;
			link.classList.toggle('is-active', on);
			if (on) link.setAttribute('aria-current', 'location');
			else link.removeAttribute('aria-current');
		}
	}
};

const onScroll = () => {
	if (rafPending) return;
	rafPending = true;
	requestAnimationFrame(updateScroll);
};

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll, { passive: true });
updateScroll();
