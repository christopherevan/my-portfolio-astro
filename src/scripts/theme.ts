// Light/dark toggle. The page's inline head script has already set data-theme before
// first paint (saved choice, else the system's); this wires up [data-theme-toggle].
// Until the visitor picks one, the page keeps following the system setting.
const root = document.documentElement;
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

type Theme = 'light' | 'dark';

function saved(): Theme | null {
	try {
		const value = localStorage.getItem('theme');
		return value === 'light' || value === 'dark' ? value : null;
	} catch {
		return null; // storage blocked: follow the system
	}
}

function apply(theme: Theme) {
	root.dataset.theme = theme;
	toggle?.setAttribute('aria-pressed', String(theme === 'dark'));
}

apply(root.dataset.theme === 'dark' ? 'dark' : 'light');

toggle?.addEventListener('click', () => {
	const next: Theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
	try {
		localStorage.setItem('theme', next);
	} catch {
		// still switch for this visit
	}
	if (!document.startViewTransition || reduceMotion.matches) apply(next);
	else document.startViewTransition(() => apply(next));
});

systemDark.addEventListener('change', (e) => {
	if (!saved()) apply(e.matches ? 'dark' : 'light');
});
