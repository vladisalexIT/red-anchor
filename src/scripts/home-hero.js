import {
  clamp,
  smoothStep,
  getFrameWidth,
  getMaximumShift,
  getSequenceFrame,
  follow,
} from './lib/hero-timeline.js';

const INTRO_END = 20;
const LAST_FRAME = 385;
const OPEN_DISTANCE = 1400;
const PAUSE_DISTANCE = 700;
const FRAME_STEP = 2;
const LOAD_LIMIT = 4;
const CACHE_LIMIT = 28;
const frameUrl = (frame) => `/images/home/hero/chain/${frame}.webp`;

function initHomeHero() {
  const scene = document.querySelector('[data-home-scene]');
  const hero = scene?.querySelector('[data-home-hero]');
  const frame = scene?.querySelector('[data-home-chain-frame]');
  if (!scene || !hero || !frame) return;

  const desktop = matchMedia('(min-width: 1024px)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fallback = frame.querySelector('[data-home-chain-fallback]');
  const loader = document.querySelector('[data-preloader]');
  const stops = [...(loader?.querySelectorAll('[data-preloader-stop]') ?? [])];
  const canvas = document.createElement('canvas');
  canvas.className = 'home-hero__chain home-hero__chain--active';
  canvas.hidden = true;
  frame.append(canvas);
  const ctx = canvas.getContext('2d');
  const records = new Map();
  const failed = new Set();
  let inFlight = 0;
  let raf = 0;
  let introStart = null;
  let introPending = false;
  let enabled = false;
  let targetFrame = INTRO_END;
  let lastFrame = 0;
  let lastTime = 0;
  let shift = 0;
  let frameWidth = 0;
  let maximumShift = 0;
  let distanceEnd = 1;
  let sceneStart = 0;
  let timer = 0;
  let introBuffer = false;

  const distance = () => Math.max(0, scrollY - sceneStart);
  const closeLoader = () => {
    clearTimeout(timer);
    introBuffer = false;
    loader?.classList.add('is-hidden');
  };

  const schedule = () => {
    if (enabled && !raf) raf = requestAnimationFrame(render);
  };

  function load(wanted) {
    let next = wanted.find((number) => !records.has(number) && !failed.has(number));
    while (enabled && next !== undefined && inFlight < LOAD_LIMIT) {
      const number = next;
      const img = new Image();
      img.decoding = 'async';
      records.set(number, null);
      inFlight += 1;
      img.src = frameUrl(number);
      void img
        .decode()
        .then(
          () => records.set(number, img),
          () => {
            records.delete(number);
            failed.add(number);
          },
        )
        .finally(() => {
          inFlight -= 1;
          if (introBuffer) {
            let loaded = 0;
            for (let i = 1; i <= INTRO_END; i += 1) {
              if (records.get(i) || failed.has(i)) loaded += 1;
            }
            stops.forEach((stop) => stop.setAttribute('offset', `${100 - loaded * 5}%`));
            if (loaded === INTRO_END) closeLoader();
          }
          schedule();
        });
      next = wanted.find((i) => !records.has(i) && !failed.has(i));
    }
  }

  function paint(number) {
    const image = records.get(number);
    if (!image || number === lastFrame) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    lastFrame = number;
    canvas.hidden = false;
    if (fallback) fallback.hidden = true;
    scene.dataset.chainDisplayedFrame = String(number);
    scene.setAttribute('data-chain-painted', '');
  }

  function measure() {
    if (!enabled) return;
    frameWidth = getFrameWidth(innerWidth);
    maximumShift = getMaximumShift(innerWidth, frameWidth);
    sceneStart = scene.getBoundingClientRect().top + scrollY;

    distanceEnd = Math.max(
      OPEN_DISTANCE + PAUSE_DISTANCE + 1,
      scene.offsetHeight - innerHeight,
    );
    const size = Math.round(frameWidth * Math.min(devicePixelRatio || 1, 1.5));
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      lastFrame = 0;
      canvas.hidden = true;
      if (fallback) fallback.hidden = false;
    }
    scene.dataset.chainTimeline = JSON.stringify({
      sequenceStart: OPEN_DISTANCE,
      sequenceEnd: distanceEnd,
      maximumShift,
    });
    schedule();
  }

  function render(now) {
    raf = 0;
    if (!enabled) return;
    const y = distance();
    if (introPending && (scrollY > 24 || location.hash)) {
      introPending = false;
      closeLoader();
    }
    if (introPending && !introBuffer) introStart ??= now;
    const intro = introPending && introStart !== null ? clamp((now - introStart) / 2000) : 1;
    if (introStart !== null && intro === 1) introPending = false;
    const openProgress = clamp(y / OPEN_DISTANCE, 0, 1);
    const opening = smoothStep(openProgress);

    const sequenceY = Math.max(0, y - OPEN_DISTANCE - PAUSE_DISTANCE);
    const sequenceRange = Math.max(1, distanceEnd - OPEN_DISTANCE - PAUSE_DISTANCE);

    const targetShift = maximumShift * opening;
    shift = follow(shift, targetShift, clamp((now - lastTime) / 1000, 0, 0.1), 4200, 25);
    lastTime = now;
    scene.style.setProperty('--home-chain-shift', `${shift.toFixed(2)}px`);
    scene.style.setProperty('--home-left-shadow-opacity', opening.toFixed(4));
    scene.style.setProperty('--home-right-cover-progress', opening.toFixed(4));

     const previous = targetFrame;
    const rawFrame = introPending
      ? Math.round(1 + intro * (INTRO_END - 1))
      : Math.round(getSequenceFrame(sequenceY, 0, sequenceRange, INTRO_END, LAST_FRAME));
    targetFrame = Math.min(
      LAST_FRAME,
      Math.max(INTRO_END, Math.round(rawFrame / FRAME_STEP) * FRAME_STEP),
    );
    scene.dataset.chainRequestedFrame = String(targetFrame);
    const direction = targetFrame < previous ? -1 : 1;
    const wanted = [targetFrame];
    if (introPending) {
      for (let i = 1; i <= INTRO_END; i += 1) wanted.push(i);
    } else {
      for (let i = 1; i <= 8; i += 1)
        wanted.push(targetFrame + i * direction, targetFrame - i * direction);
    }
    load(wanted.filter((i) => i >= 1 && i <= LAST_FRAME));
    if (records.get(targetFrame)) paint(targetFrame);
    else if (!lastFrame || Math.abs(lastFrame - targetFrame) > 3) {
      const nearest = [...records]
        .filter(([i, value]) => value && Math.abs(i - targetFrame) <= 8)
        .sort(([a], [b]) => Math.abs(a - targetFrame) - Math.abs(b - targetFrame))[0];
      if (nearest) paint(nearest[0]);
    }
    if (records.size > CACHE_LIMIT) {
      [...records]
        .filter(([i, value]) => value && i !== lastFrame)
        .sort(([a], [b]) => Math.abs(b - targetFrame) - Math.abs(a - targetFrame))
        .slice(0, records.size - CACHE_LIMIT)
        .forEach(([i]) => records.delete(i));
    }
    if ((introPending && !introBuffer) || shift !== targetShift) schedule();
  }

  function updateMode() {
    enabled = Boolean(ctx && desktop.matches && !motion.matches);
    scene.dataset.chainMode = enabled ? 'animated' : 'static';
    if (!enabled) {
      closeLoader();
      introPending = false;
      lastFrame = 0;
      shift = 0;
      canvas.hidden = true;
      if (fallback) fallback.hidden = false;
      scene.removeAttribute('data-chain-painted');
      ['--home-chain-shift', '--home-left-shadow-opacity', '--home-right-cover-progress'].forEach(
        (key) => scene.style.removeProperty(key),
      );
      return;
    }
    measure();
  }

  updateMode();
  if (enabled && scrollY < 24 && !location.hash) {
    introPending = true;
    introBuffer = true;
    loader?.classList.remove('is-hidden');
    timer = setTimeout(closeLoader, 1250);
  }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', measure, { passive: true });
  desktop.addEventListener('change', updateMode);
  motion.addEventListener('change', updateMode);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(scene);
  void document.fonts?.ready.then(measure);
}

initHomeHero();
