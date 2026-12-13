import {
  clamp,
  smoothStep,
  getFrameWidth,
  getMaximumShift,
  getOpeningState,
  getSequenceFrame,
} from './lib/hero-timeline.js';

const INTRO_FIRST_FRAME = 1;
const SCROLL_FIRST_FRAME = 20;
const LAST_FRAME = 385;
const SHIFT_DISTANCE = 2100;
const SHADOW_DISTANCE = 1100;
const COVER_DISTANCE = 3050;
const INTRO_DURATION = 2000;
const PRELOADER_MAX_WAIT = 10000;
const MAX_PARALLEL_LOADS = 6;
const PRELOAD_AHEAD = 40;
const PRELOAD_BEHIND = 12;
const CACHE_LIMIT = 140;

const frameUrl = (frame) => `/images/home/hero/chain/${frame}.webp`;

const waitForImage = (image) =>
  new Promise((resolve) => {
    if (image.complete) {
      resolve();
      return;
    }

    image.addEventListener('load', () => resolve(), { once: true });
    image.addEventListener('error', () => resolve(), { once: true });
  });

function initHomeHero() {
  const scene = document.querySelector('[data-home-scene]');
  const hero = scene?.querySelector('[data-home-hero]');
  const frame = scene?.querySelector('[data-home-chain-frame]');
  const fallback = scene?.querySelector('[data-home-chain-fallback]');
  const catalog = document.querySelector('.home-catalog');
  const preloader = document.querySelector('[data-preloader]');

  const finishPage = () => {
    document.body.classList.add('mainAnimatedClass');
  };

  if (!scene || !hero || !frame) {
    preloader?.classList.add('is-hidden');
    finishPage();
    return;
  }

  const desktopQuery = window.matchMedia('(min-width: 1024px)');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const canvas = document.createElement('canvas');
  canvas.className = 'home-hero__chain home-hero__chain--active';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  frame.append(canvas);
  const context = canvas.getContext('2d');

  const records = new Map();
  let loading = 0;
  let enabled = false;
  let introPlaying = false;
  let introFrame = SCROLL_FIRST_FRAME;
  let scrollFrame = SCROLL_FIRST_FRAME;
  let shownFrame = 0;
  let sequenceStart = SHIFT_DISTANCE;
  let sequenceEnd = SHIFT_DISTANCE + 1;
  let maximumShift = 0;
  let rafId = 0;

  /* ---------- загрузка кадров ---------- */

  const getRecord = (number) => {
    if (number < INTRO_FIRST_FRAME || number > LAST_FRAME) return null;

    let record = records.get(number);

    if (!record) {
      record = { image: new Image(), status: 'queued', attempts: 0, waiters: [] };
      record.image.decoding = 'async';
      records.set(number, record);
    }

    return record;
  };

  const pump = () => {
    const base = introPlaying ? introFrame : scrollFrame;
    const queued = [...records]
      .filter(([, record]) => record.status === 'queued')
      .sort(([a], [b]) => Math.abs(a - base) - Math.abs(b - base));

    while (loading < MAX_PARALLEL_LOADS && queued.length) {
      const [number, record] = queued.shift();

      record.status = 'loading';
      record.attempts += 1;
      loading += 1;

      const done = (ok) => {
        loading -= 1;
        record.status = ok ? 'ready' : record.attempts < 2 ? 'queued' : 'failed';
        if (record.status !== 'queued') {
          record.waiters.forEach((resolve) => resolve());
          record.waiters = [];
        }
        schedule();
        pump();
      };

      record.image.onload = () => {
        const decode = record.image.decode ? record.image.decode() : Promise.resolve();
        decode.then(
          () => done(record.image.naturalWidth > 0),
          () => done(record.image.naturalWidth > 0),
        );
      };
      record.image.onerror = () => done(false);
      record.image.src = frameUrl(number);
      void number;
    }
  };

  const requestFrames = (from, to) => {
    for (
      let number = Math.max(INTRO_FIRST_FRAME, from);
      number <= Math.min(LAST_FRAME, to);
      number += 1
    ) {
      getRecord(number);
    }
    pump();
  };

  const whenLoaded = (number) => {
    const record = getRecord(number);

    if (!record || record.status === 'ready' || record.status === 'failed') {
      return Promise.resolve();
    }

    return new Promise((resolve) => record.waiters.push(resolve));
  };

  const trimCache = () => {
    if (records.size <= CACHE_LIMIT) return;

    [...records.keys()]
      .filter((number) => records.get(number).status === 'ready' && number !== shownFrame)
      .sort((a, b) => Math.abs(b - scrollFrame) - Math.abs(a - scrollFrame))
      .slice(0, records.size - CACHE_LIMIT)
      .forEach((number) => records.delete(number));
  };

  /* ---------- отрисовка ---------- */

  const resizeCanvas = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.max(1, Math.round(getFrameWidth(window.innerWidth) * ratio));
    const width = size;
    const height = size;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      shownFrame = 0;
    }
  };

  const draw = (number) => {
    const record = records.get(number);

    if (!enabled || !context || !record || record.status !== 'ready' || shownFrame === number)
      return;

    const { image } = record;
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width,
      height,
    );

    shownFrame = number;
    canvas.hidden = false;
    if (fallback) fallback.hidden = true;
    scene.dataset.chainDisplayedFrame = String(number);
  };

  const drawClosest = (target) => {
    const ideal = Math.round(target);

    if (records.get(ideal)?.status === 'ready') {
      draw(ideal);
      return;
    }

    let best = null;
    let bestDistance = Infinity;

    records.forEach((record, number) => {
      const distance = Math.abs(number - ideal);

      if (record.status === 'ready' && distance < bestDistance) {
        best = number;
        bestDistance = distance;
      }
    });

    if (best !== null) draw(best);
  };

  /* ---------- скролл ---------- */

  const measure = () => {
    const viewport = window.innerWidth;
    const frameWidth = getFrameWidth(viewport);

    scene.style.setProperty('--home-frame-width', `${frameWidth}px`);
    maximumShift = getMaximumShift(viewport, frameWidth);

    const catalogTop = catalog
      ? catalog.getBoundingClientRect().top + window.scrollY
      : scene.offsetTop + scene.offsetHeight;

    sequenceStart = SHIFT_DISTANCE;
    sequenceEnd = Math.max(sequenceStart + 1, catalogTop - window.innerHeight);

    scene.dataset.chainTimeline = JSON.stringify({
      sequenceStart,
      sequenceEnd,
      pxPerFrame: +((sequenceEnd - sequenceStart) / (LAST_FRAME - SCROLL_FIRST_FRAME)).toFixed(2),
      maximumShift,
    });

    resizeCanvas();
  };

  const render = () => {
    rafId = 0;

    if (!enabled) return;

    const distance = Math.max(0, window.scrollY);
    const opening = getOpeningState(distance, SHIFT_DISTANCE, window.innerWidth, maximumShift);
    const shadowProgress = smoothStep(distance / SHADOW_DISTANCE);
    const coverProgress = smoothStep(distance / COVER_DISTANCE);

    scene.style.setProperty('--home-chain-shift', `${opening.shift.toFixed(2)}px`);
    scene.style.setProperty('--home-left-shadow-opacity', shadowProgress.toFixed(4));
    scene.style.setProperty('--home-right-cover-progress', coverProgress.toFixed(6));

    scrollFrame = getSequenceFrame(
      distance,
      sequenceStart,
      sequenceEnd,
      SCROLL_FIRST_FRAME,
      LAST_FRAME,
    );

    if (introPlaying) return;

    const base = Math.round(scrollFrame);
    requestFrames(base - PRELOAD_BEHIND, base + PRELOAD_AHEAD);
    drawClosest(scrollFrame);
    trimCache();
    scene.dataset.chainRequestedFrame = String(base);
  };

  const schedule = () => {
    if (enabled && !rafId) rafId = window.requestAnimationFrame(render);
  };

  /* ---------- вступление после лоадера ---------- */

  const playIntro = () =>
    new Promise((resolve) => {
      if (!enabled || window.scrollY > 0) {
        resolve();
        return;
      }

      introPlaying = true;
      const startTime = performance.now();

      const step = (now) => {
        const progress = clamp((now - startTime) / INTRO_DURATION);

        introFrame = INTRO_FIRST_FRAME + progress * (SCROLL_FIRST_FRAME - INTRO_FIRST_FRAME);
        drawClosest(introFrame);

        if (progress < 1 && window.scrollY === 0) {
          window.requestAnimationFrame(step);
        } else {
          introPlaying = false;
          schedule();
          resolve();
        }
      };

      window.requestAnimationFrame(step);
    });

  /* ---------- лоадер ---------- */

  const runPreloader = async () => {
    const images = [...scene.querySelectorAll('img[data-preload]')];
    const introFrames = enabled
      ? Array.from({ length: SCROLL_FIRST_FRAME }, (_, index) => index + 1)
      : [];
    const total = images.length + introFrames.length || 1;
    let loaded = 0;

    const stops = preloader ? [...document.querySelectorAll('[data-preloader-stop]')] : [];
    const progress = () => {
      loaded += 1;
      const offset = `${((1 - loaded / total) * 100).toFixed(1)}%`;
      stops.forEach((stop) => stop.setAttribute('offset', offset));
    };

    if (enabled) requestFrames(INTRO_FIRST_FRAME, SCROLL_FIRST_FRAME);

    const tasks = [
      ...images.map((image) => waitForImage(image).then(progress)),
      ...introFrames.map((number) => whenLoaded(number).then(progress)),
    ];

    await Promise.race([
      Promise.all(tasks),
      new Promise((resolve) => window.setTimeout(resolve, PRELOADER_MAX_WAIT)),
    ]);

    if (enabled && window.scrollY === 0) drawClosest(INTRO_FIRST_FRAME);
    preloader?.classList.add('is-hidden');

    await playIntro();
    finishPage();
  };

  /* ---------- режимы ---------- */

  const updateMode = () => {
    enabled = desktopQuery.matches && !reducedMotionQuery.matches;
    scene.dataset.chainMode = enabled ? 'animated' : 'static';

    if (!enabled) {
      canvas.hidden = true;
      if (fallback) fallback.hidden = false;
      shownFrame = 0;
      scene.style.setProperty('--home-chain-shift', '0px');
      scene.style.setProperty('--home-left-shadow-opacity', '0');
      scene.style.setProperty('--home-right-cover-progress', '0');
      return;
    }

    measure();
    schedule();
  };

  const refresh = () => {
    if (!enabled) return;
    measure();
    schedule();
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', refresh);
  window.addEventListener('load', refresh, { once: true });
  desktopQuery.addEventListener('change', updateMode);
  reducedMotionQuery.addEventListener('change', updateMode);

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(refresh);
    observer.observe(scene);
    observer.observe(frame);
  }

  document.fonts?.ready.then(refresh);

  updateMode();
  void runPreloader();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHomeHero, { once: true });
} else {
  initHomeHero();
}
