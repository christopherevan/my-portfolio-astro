// Syncs the hero showreel video playback, chapter progress segments, tag counter,
// and caption text. Starts cleanly at t=0 once the intro finishes, pauses off-screen
// or when the case-study gallery modal opens, and respects prefers-reduced-motion.

type HeroChapter = {
	title: string;
	stack: string;
	start: number;
	end: number;
};

const root = document.documentElement;
const container = document.querySelector<HTMLElement>('[data-hero-reel]');
const video = container?.querySelector<HTMLVideoElement>('[data-hero-video]');
const tagEl = container?.querySelector<HTMLElement>('[data-hero-tag]');
const titleEl = container?.querySelector<HTMLElement>('[data-hero-title]');
const stackEl = container?.querySelector<HTMLElement>('[data-hero-stack]');
const segButtons = container
	? Array.from(container.querySelectorAll<HTMLButtonElement>('[data-hero-seg]'))
	: [];
const segFills = segButtons.map((btn) => btn.querySelector<HTMLElement>('[data-hero-seg-fill]'));

if (container && video && container.dataset.heroChapters) {
	const chapters = JSON.parse(container.dataset.heroChapters) as HeroChapter[];
	const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const totalDuration = chapters.length ? chapters[chapters.length - 1].end : 16;

	let introDone = !root.classList.contains('is-loading');
	let isVisible = true;
	let modalOpen = false;
	let activeIdx = 0;
	let rafId: number | null = null;

	const pad2 = (n: number) => String(n).padStart(2, '0');

	function getChapterIndex(t: number): number {
		// Switch caption slightly ahead of each 0.5s crossfade midpoint (at -0.25s)
		// so the title swaps right as the new project emerges.
		const shifted = (t + 0.25) % totalDuration;
		for (let i = 0; i < chapters.length; i++) {
			if (shifted >= chapters[i].start && shifted < chapters[i].end) return i;
		}
		return 0;
	}

	function applyChapter(idx: number) {
		if (idx === activeIdx && titleEl?.textContent) return;
		activeIdx = idx;
		const ch = chapters[idx];
		if (!ch) return;

		if (tagEl) {
			tagEl.textContent = `Selected work — ${pad2(idx + 1)} / ${pad2(chapters.length)}`;
		}
		if (titleEl) titleEl.textContent = ch.title;
		if (stackEl) stackEl.textContent = ch.stack;

		segButtons.forEach((btn, i) => {
			btn.setAttribute('aria-current', i === idx ? 'true' : 'false');
		});
	}

	function renderProgress() {
		const t = video!.currentTime || 0;
		const idx = getChapterIndex(t);
		applyChapter(idx);

		for (let i = 0; i < chapters.length; i++) {
			const fill = segFills[i];
			if (!fill) continue;
			const ch = chapters[i];
			const span = Math.max(0.01, ch.end - ch.start);
			let pct = 0;
			if (t >= ch.end) pct = 1;
			else if (t > ch.start) pct = (t - ch.start) / span;
			fill.style.transform = `scaleX(${Math.max(0, Math.min(1, pct))})`;
		}
	}

	function tick() {
		renderProgress();
		if (!video!.paused && !video!.ended) {
			rafId = requestAnimationFrame(tick);
		} else {
			rafId = null;
		}
	}

	function startLoop() {
		if (rafId === null) rafId = requestAnimationFrame(tick);
	}

	function stopLoop() {
		if (rafId !== null) {
			cancelAnimationFrame(rafId);
			rafId = null;
		}
	}

	function syncPlayback() {
		if (!reducedMotion && introDone && isVisible && !modalOpen) {
			void video!.play().catch(() => {});
		} else {
			video!.pause();
		}
	}

	video.addEventListener('play', startLoop);
	video.addEventListener('pause', () => {
		stopLoop();
		renderProgress();
	});
	video.addEventListener('seeked', renderProgress);
	video.addEventListener('timeupdate', () => {
		if (rafId === null) renderProgress();
	});

	// Clicking a chapter segment jumps directly to that project in the reel.
	segButtons.forEach((btn, i) => {
		btn.addEventListener('click', () => {
			const ch = chapters[i];
			if (!ch) return;
			// Land cleanly just past the incoming crossfade (0.0s for ch 0, +0.15s for others)
			video.currentTime = i === 0 ? 0 : ch.start + 0.15;
			applyChapter(i);
			renderProgress();
			if (!reducedMotion && introDone && !modalOpen) {
				void video.play().catch(() => {});
			}
		});
	});

	if ('IntersectionObserver' in window) {
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.target === video) {
						isVisible = entry.isIntersecting;
						syncPlayback();
					}
				}
			},
			{ rootMargin: '120px 0px' },
		);
		observer.observe(video);
	}

	window.addEventListener('gallery:open', () => {
		modalOpen = true;
		syncPlayback();
	});
	window.addEventListener('gallery:close', () => {
		modalOpen = false;
		syncPlayback();
	});

	window.addEventListener(
		'intro:done',
		() => {
			introDone = true;
			if (!reducedMotion) {
				try {
					video.currentTime = 0;
				} catch {
					// Ignore if metadata hasn't finished loading yet
				}
			}
			renderProgress();
			syncPlayback();
		},
		{ once: true },
	);

	// Initial state before playback starts
	applyChapter(0);
	renderProgress();
	syncPlayback();
}
