// Interactive floating case-study gallery modal (Unanim-style chrome + peeking carousel).
// Opens from any [data-gallery-open="<projectId>"] trigger; syncs with Lenis via events.

type Slide = {
	src: string;
	width: number;
	height: number;
	title: string;
	caption: string;
	video?: {
		mp4: string;
		webm?: string;
	};
};

type ProjectGallery = {
	id: string;
	title: string;
	slides: Slide[];
};

// Viewport-aware autoplay for in-page preview videos (pauses off-screen, in reduced motion, or when modal opens).
const previewVideos = Array.from(document.querySelectorAll<HTMLVideoElement>('video[data-preview-video]'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const visiblePreviewVideos = new Set<HTMLVideoElement>();
let modalIsOpen = false;

function syncPreviewVideos() {
	for (const v of previewVideos) {
		if (!reducedMotion && !modalIsOpen && visiblePreviewVideos.has(v)) {
			void v.play().catch(() => { });
		} else {
			v.pause();
		}
	}
}

if (previewVideos.length && !reducedMotion && 'IntersectionObserver' in window) {
	const videoObserver = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				const v = entry.target as HTMLVideoElement;
				if (entry.isIntersecting) visiblePreviewVideos.add(v);
				else visiblePreviewVideos.delete(v);
			}
			syncPreviewVideos();
		},
		{ rootMargin: '120px 0px' },
	);
	for (const v of previewVideos) videoObserver.observe(v);
}

const modal = document.querySelector<HTMLElement>('[data-gallery-modal]');
const dataScript = document.querySelector<HTMLScriptElement>('script[data-gallery-data]');

if (modal && dataScript?.textContent) {
	const projects = new Map<string, ProjectGallery>(
		(JSON.parse(dataScript.textContent) as ProjectGallery[]).map((p) => [p.id, p]),
	);

	const panelEl = modal.querySelector<HTMLElement>('.cg__panel')!;
	const titleEl = modal.querySelector<HTMLElement>('#cg-title')!;
	const currentEl = modal.querySelector<HTMLElement>('[data-gallery-current]')!;
	const totalEl = modal.querySelector<HTMLElement>('[data-gallery-total]')!;
	const stageEl = modal.querySelector<HTMLElement>('[data-gallery-stage]')!;
	const viewportEl = modal.querySelector<HTMLElement>('.cg__viewport')!;
	const trackEl = modal.querySelector<HTMLElement>('[data-gallery-track]')!;
	const slideTitleEl = modal.querySelector<HTMLElement>('[data-gallery-slide-title]')!;
	const slideCaptionEl = modal.querySelector<HTMLElement>('[data-gallery-slide-caption]')!;
	const playBtn = modal.querySelector<HTMLButtonElement>('[data-gallery-play]');
	const prevBtn = modal.querySelector<HTMLButtonElement>('[data-gallery-prev]')!;
	const nextBtn = modal.querySelector<HTMLButtonElement>('[data-gallery-next]')!;
	const closeBtn = modal.querySelector<HTMLButtonElement>('.cg__close')!;

	let activeProject: ProjectGallery | null = null;
	let currentIndex = 0;
	let returnFocusEl: HTMLElement | null = null;
	let hideTimer: number | null = null;

	const pad3 = (n: number) => String(n).padStart(3, '0');

	function getActiveVideo(): HTMLVideoElement | null {
		return trackEl.querySelector<HTMLVideoElement>(`.cg__slide[data-slide-index="${currentIndex}"] video`);
	}

	function syncPlayButton(video: HTMLVideoElement | null) {
		if (!playBtn) return;
		if (!video) {
			playBtn.hidden = true;
			return;
		}
		playBtn.hidden = false;
		const paused = video.paused;
		playBtn.classList.toggle('is-paused', paused);
		playBtn.setAttribute('aria-label', paused ? 'Play video' : 'Pause video');
	}

	function pauseAllVideos() {
		trackEl.querySelectorAll<HTMLVideoElement>('video').forEach((v) => v.pause());
	}

	function updateSlide(index: number, instant = false) {
		if (!activeProject) return;
		const max = activeProject.slides.length - 1;
		currentIndex = Math.max(0, Math.min(max, index));

		if (instant) {
			stageEl.classList.add('is-instant');
			stageEl.style.setProperty('--idx', String(currentIndex));
			void stageEl.offsetWidth;
			stageEl.classList.remove('is-instant');
		} else {
			stageEl.style.setProperty('--idx', String(currentIndex));
		}

		const slide = activeProject.slides[currentIndex];
		currentEl.textContent = pad3(currentIndex + 1);
		totalEl.textContent = `/ ${activeProject.slides.length}`;
		slideTitleEl.textContent = slide.title;
		slideCaptionEl.textContent = slide.caption;

		prevBtn.disabled = currentIndex === 0;
		nextBtn.disabled = currentIndex === max;

		let activeVideo: HTMLVideoElement | null = null;
		trackEl.querySelectorAll<HTMLElement>('.cg__slide').forEach((el, i) => {
			const isActive = i === currentIndex;
			el.classList.toggle('is-active', isActive);
			const vid = el.querySelector<HTMLVideoElement>('video');
			if (!vid) return;
			if (isActive) {
				activeVideo = vid;
				if (!reducedMotion) {
					void vid.play().catch(() => { });
				}
			} else {
				vid.pause();
			}
		});
		syncPlayButton(activeVideo);
	}

	function renderProject(project: ProjectGallery) {
		titleEl.textContent = `${project.title}`;
		trackEl.replaceChildren(
			...project.slides.map((s, i) => {
				const fig = document.createElement('figure');
				fig.className = 'cg__slide';
				fig.dataset.slideIndex = String(i);

				const frame = document.createElement('div');
				frame.className = 'cg__frame';

				if (s.video) {
					const video = document.createElement('video');
					video.muted = true;
					video.loop = true;
					video.playsInline = true;
					video.preload = 'metadata';
					video.poster = s.src;
					video.width = s.width;
					video.height = s.height;
					video.setAttribute('aria-label', `${project.title} — ${s.title}`);

					if (s.video.webm) {
						const srcWebm = document.createElement('source');
						srcWebm.src = s.video.webm;
						srcWebm.type = 'video/webm';
						video.append(srcWebm);
					}
					const srcMp4 = document.createElement('source');
					srcMp4.src = s.video.mp4;
					srcMp4.type = 'video/mp4';
					video.append(srcMp4);

					video.addEventListener('play', () => {
						if (getActiveVideo() === video) syncPlayButton(video);
					});
					video.addEventListener('pause', () => {
						if (getActiveVideo() === video) syncPlayButton(video);
					});

					frame.append(video);
				} else {
					const img = document.createElement('img');
					img.src = s.src;
					img.width = s.width;
					img.height = s.height;
					img.alt = `${project.title} — ${s.title}`;
					img.decoding = 'async';
					frame.append(img);
				}

				fig.append(frame);
				return fig;
			}),
		);
	}

	function clearClosePending() {
		if (hideTimer !== null) {
			window.clearTimeout(hideTimer);
			hideTimer = null;
		}
		panelEl.removeEventListener('transitionend', onCloseTransitionEnd);
	}

	function finishClose() {
		clearClosePending();
		modal.hidden = true;
		returnFocusEl?.focus({ preventScroll: true });
		returnFocusEl = null;
	}

	function onCloseTransitionEnd(event: TransitionEvent) {
		if (event.target === panelEl && event.propertyName === 'transform') {
			finishClose();
		}
	}

	function open(projectId: string, startIndex = 0, opener: HTMLElement | null = null) {
		const project = projects.get(projectId);
		if (!project || !project.slides.length) return;

		clearClosePending();

		returnFocusEl = opener;
		if (activeProject?.id !== project.id) {
			activeProject = project;
			renderProject(project);
		}

		modalIsOpen = true;
		syncPreviewVideos();

		modal.hidden = false;
		modal.setAttribute('aria-hidden', 'false');
		updateSlide(startIndex, true);

		window.dispatchEvent(new Event('gallery:open'));
		document.documentElement.style.overflow = 'hidden';

		void modal.offsetHeight;
		requestAnimationFrame(() => {
			if (!modalIsOpen) return;
			modal.classList.add('is-open');
			closeBtn.focus({ preventScroll: true });
		});
	}

	function close() {
		if (modal.hidden || !modalIsOpen) return;
		pauseAllVideos();
		modalIsOpen = false;
		syncPreviewVideos();

		modal.classList.remove('is-open');
		modal.setAttribute('aria-hidden', 'true');
		document.documentElement.style.overflow = '';
		window.dispatchEvent(new Event('gallery:close'));

		if (reducedMotion) {
			finishClose();
		} else {
			panelEl.addEventListener('transitionend', onCloseTransitionEnd);
			hideTimer = window.setTimeout(finishClose, 600);
		}
	}

	playBtn?.addEventListener('click', () => {
		const video = getActiveVideo();
		if (!video) return;
		if (video.paused) void video.play().catch(() => { });
		else video.pause();
		syncPlayButton(video);
	});

	// Open triggers anywhere on the page
	document.addEventListener('click', (event) => {
		const trigger = (event.target as Element | null)?.closest<HTMLElement>('[data-gallery-open]');
		if (!trigger) return;
		const id = trigger.dataset.galleryOpen;
		if (!id) return;
		event.preventDefault();
		const idx = Number.parseInt(trigger.dataset.galleryIndex || '0', 10) || 0;
		open(id, idx, trigger);
	});

	// Close buttons & backdrop
	modal.querySelectorAll('[data-gallery-close]').forEach((el) => {
		el.addEventListener('click', close);
	});

	prevBtn.addEventListener('click', () => updateSlide(currentIndex - 1));
	nextBtn.addEventListener('click', () => updateSlide(currentIndex + 1));

	// Keyboard navigation
	window.addEventListener('keydown', (event) => {
		if (modal.hidden) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			close();
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			updateSlide(currentIndex + 1);
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			updateSlide(currentIndex - 1);
		}
	});

	// Pointer drag / swipe + click on peeking neighbor slides
	let pointerId: number | null = null;
	let startX = 0;
	let deltaX = 0;
	let dragged = false;

	viewportEl.addEventListener('pointerdown', (event) => {
		if (event.button !== 0) return;
		pointerId = event.pointerId;
		startX = event.clientX;
		deltaX = 0;
		dragged = false;
		viewportEl.setPointerCapture(pointerId);
		viewportEl.classList.add('is-dragging');
	});

	viewportEl.addEventListener('pointermove', (event) => {
		if (event.pointerId !== pointerId) return;
		deltaX = event.clientX - startX;
		if (Math.abs(deltaX) > 6) dragged = true;
		stageEl.style.setProperty('--drag-x', `${deltaX}px`);
	});

	const finishDrag = (event: PointerEvent) => {
		if (event.pointerId !== pointerId) return;
		viewportEl.releasePointerCapture(pointerId);
		viewportEl.classList.remove('is-dragging');
		stageEl.style.setProperty('--drag-x', '0px');
		pointerId = null;

		const threshold = Math.min(80, viewportEl.clientWidth * 0.12);
		if (deltaX < -threshold) {
			updateSlide(currentIndex + 1);
		} else if (deltaX > threshold) {
			updateSlide(currentIndex - 1);
		} else if (!dragged) {
			const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.cg__slide');
			const hitIdx = hit ? Number.parseInt(hit.dataset.slideIndex || '', 10) : Number.NaN;
			if (!Number.isNaN(hitIdx) && hitIdx !== currentIndex) {
				updateSlide(hitIdx);
			}
		}
	};

	viewportEl.addEventListener('pointerup', finishDrag);
	viewportEl.addEventListener('pointercancel', finishDrag);
}
