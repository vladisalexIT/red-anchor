import { clamp, smoothStep } from './lib/hero-timeline.js';

function initHomeHero() {
  const scene = document.querySelector('[data-home-scene]');
  const hero = scene?.querySelector('[data-home-hero]');
  const stage = scene?.querySelector('.home-scene__stage');
  const content = scene?.querySelector('.home-scene__content');
  const sequence = scene?.querySelector('[data-home-sequence]');
  const media = scene?.querySelector('.home-hero__media');
  const fallbackImages = [
    ...(scene?.querySelectorAll('img.home-hero__chain') ?? []),
  ];

  if (
    !scene ||
    !hero ||
    !stage ||
    !content ||
    !sequence ||
    !media ||
    fallbackImages.length === 0
  ) {
    return;
  }

  const desktopQuery = window.matchMedia('(min-width: 1024px)');
  const reducedMotionQuery = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  );

  const FRAME_COUNT = 385;
  const FIRST_FRAME = 20;

  const SHIFT_DISTANCE = 1550;
  const HOLD_DISTANCE = 620;
  const SHADOW_DISTANCE = 1550;
  const COVER_DISTANCE = 2050;
  const FRAME_STEP_HINT = 10;

  const PRELOAD_AHEAD = 14;
  const PRELOAD_BEHIND = 4;
  const MAX_PARALLEL_LOADS = 4;
  const MAX_FRAME_ATTEMPTS = 2;
  const FRAME_RETRY_DELAY = 600;
  const ACTIVE_CLASS = 'home-hero__chain--active';

  const frameRecords = new Map();

  const canvas = document.createElement('canvas');

  canvas.className = `home-hero__chain ${ACTIVE_CLASS}`;
  canvas.width = 1280;
  canvas.height = 1280;
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');

  media.append(canvas);

  const context = canvas.getContext('2d');

  if (!context) {
    canvas.remove();
    return;
  }

  let enabled = false;
  let animationId = 0;
  let loadingCount = 0;
  let sceneTop = 0;
  let timelineEnd = 1;
  let frameStart = SHIFT_DISTANCE + HOLD_DISTANCE;
  let displayedFrame = 0;
  let requestedFrame = FIRST_FRAME;
  let warningShown = false;

  const getFrameUrl = (frameNumber) =>
    `/images/home/hero/chain/${frameNumber}.webp`;

  const requestTick = () => {
    if (!enabled || animationId) {
      return;
    }

    animationId = window.requestAnimationFrame(render);
  };

  const getScrollDistance = () => {
    return clamp(window.scrollY - sceneTop, 0, timelineEnd);
  };

  const getFrameForScroll = (distance) => {
    if (distance <= frameStart) {
      return FIRST_FRAME;
    }

    if (distance >= timelineEnd) {
      return FRAME_COUNT;
    }

    const animationLength = Math.max(1, timelineEnd - frameStart);
    const progress = clamp(
      (distance - frameStart) / animationLength,
      0,
      1,
    );

    return Math.round(
      FIRST_FRAME + progress * (FRAME_COUNT - FIRST_FRAME),
    );
  };

  const drawFrame = (frameNumber) => {
    const record = frameRecords.get(frameNumber);

    if (
      !enabled ||
      !record ||
      record.status !== 'ready' ||
      displayedFrame === frameNumber
    ) {
      return;
    }

    const image = record.image;

    if (
      canvas.width !== image.naturalWidth ||
      canvas.height !== image.naturalHeight
    ) {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    displayedFrame = frameNumber;
    canvas.hidden = false;

    fallbackImages.forEach((fallbackImage) => {
      fallbackImage.hidden = true;
    });

    scene.dataset.chainDisplayedFrame = String(frameNumber);
  }

  const drawClosestAvailableFrame = () => {
    const requestedRecord = frameRecords.get(requestedFrame);

    if (requestedRecord?.status === 'ready') {
      drawFrame(requestedFrame);
      return;
    }

    if (displayedFrame === 0) {
      const firstRecord = frameRecords.get(FIRST_FRAME);

      if (firstRecord?.status === 'ready') {
        drawFrame(FIRST_FRAME);
      }

      return;
    }

    const direction = Math.sign(requestedFrame - displayedFrame) || 1;

    for (let offset = 1; offset <= 60; offset += 1) {
      const candidate = requestedFrame - direction * offset;

      if (
        candidate < FIRST_FRAME ||
        candidate > FRAME_COUNT
      ) {
        continue;
      }

      const record = frameRecords.get(candidate);

      if (record?.status === 'ready') {
        drawFrame(candidate);
        return;
      }
    }
  };

  const ensureRecord = (frameNumber) => {
    if (frameNumber < FIRST_FRAME || frameNumber > FRAME_COUNT) {
      return;
    }

    if (frameRecords.has(frameNumber)) {
      return;
    }

    const image = new Image();

    image.decoding = 'async';

    frameRecords.set(frameNumber, {
      image,
      status: 'queued',
      attempts: 0,
    });
  };

  const trimCache = () => {
    const low = Math.max(FIRST_FRAME, requestedFrame - PRELOAD_BEHIND);
    const high = Math.min(FRAME_COUNT, requestedFrame + PRELOAD_AHEAD);

    frameRecords.forEach((record, frameNumber) => {
      if (
        record.status === 'ready' &&
        frameNumber < low &&
        frameNumber !== displayedFrame
      ) {
        frameRecords.delete(frameNumber);
      }

      if (
        record.status === 'ready' &&
        frameNumber > high &&
        frameNumber !== displayedFrame
      ) {
        frameRecords.delete(frameNumber);
      }
    });
  };

  const finishLoading = (frameNumber, record, success) => {
    if (record.finished) {
      return;
    }

    record.finished = true;
    record.image.onload = null;
    record.image.onerror = null;
    loadingCount -= 1;

    record.status = success ? 'ready' : 'failed';

    if (!success && !warningShown) {
      warningShown = true;

      console.warn(
        'Не удалось загрузить один из кадров последовательности.',
      );
    }

    if (
      !success &&
      record.attempts < MAX_FRAME_ATTEMPTS
    ) {
      window.setTimeout(() => {
        if (
          !enabled ||
          frameRecords.get(frameNumber) !== record ||
          record.status !== 'failed'
        ) {
          return;
        }

        record.status = 'queued';
        pumpQueue();
      }, FRAME_RETRY_DELAY);
    }

    trimCache();
    requestTick();
    pumpQueue();
  };

  const startLoading = (frameNumber) => {
    const record = frameRecords.get(frameNumber);

    if (!record || record.status !== 'queued') {
      return;
    }

    record.status = 'loading';
    record.attempts += 1;
    record.finished = false;
    loadingCount += 1;

    record.image.onload = async () => {
      try {
        if (typeof record.image.decode === 'function') {
          await record.image.decode();
        }

        finishLoading(
          frameNumber,
          record,
          record.image.naturalWidth > 0,
        );
      } catch {
        finishLoading(
          frameNumber,
          record,
          record.image.complete &&
          record.image.naturalWidth > 0,
        );
      }
    };

    record.image.onerror = () => {
      finishLoading(frameNumber, record, false);
    };

    record.image.src = getFrameUrl(frameNumber);
  };

  const pumpQueue = () => {
    if (!enabled) {
      return;
    }

    const queuedFrames = [...frameRecords]
      .filter(([, record]) => record.status === 'queued')
      .map(([frameNumber]) => frameNumber)
      .sort(
        (firstFrame, secondFrame) =>
          Math.abs(firstFrame - requestedFrame) -
          Math.abs(secondFrame - requestedFrame),
      );

    while (
      loadingCount < MAX_PARALLEL_LOADS &&
      queuedFrames.length > 0
    ) {
      startLoading(queuedFrames.shift());
    }
  };

  const prepareFrameWindow = () => {
    const low = Math.max(
      FIRST_FRAME,
      requestedFrame - PRELOAD_BEHIND,
    );

    const high = Math.min(
      FRAME_COUNT,
      requestedFrame + PRELOAD_AHEAD,
    );

    for (let frameNumber = low; frameNumber <= high; frameNumber += 1) {
      ensureRecord(frameNumber);
    }

    ensureRecord(FIRST_FRAME);

    pumpQueue();
  };

  const updateVisualPhases = (distance) => {
    const width = Math.max(1, media.clientWidth);

    /*
     * На обычных мониторах используется поведение официальной версии:
     * примерно 28% ширины медиа.
     * На широких экранах движение немного увеличивается.
     */
    const shiftRatio = window.innerWidth > 1920 ? 0.35 : 0.28;
    const maximumShift = width * shiftRatio;

    const shiftProgress = smoothStep(
      clamp(distance / SHIFT_DISTANCE),
    );

    const shadowProgress = smoothStep(
      clamp(distance / SHADOW_DISTANCE),
    );

    const coverProgress = smoothStep(
      clamp(distance / COVER_DISTANCE),
    );

    const shift = maximumShift * shiftProgress;

    scene.style.setProperty(
      '--home-chain-shift',
      `${shift.toFixed(2)}px`,
    );

    scene.style.setProperty(
      '--home-left-shadow-opacity',
      shadowProgress.toFixed(4),
    );

    scene.style.setProperty(
      '--home-right-cover-progress',
      coverProgress.toFixed(6),
    );

    scene.style.setProperty(
      '--home-right-cover-width',
      `${(50 * coverProgress).toFixed(3)}%`,
    );

    scene.dataset.chainOpeningProgress =
      shiftProgress.toFixed(6);

    scene.dataset.chainPauseProgress = clamp(
      (distance - SHIFT_DISTANCE) / HOLD_DISTANCE,
    ).toFixed(6);

    scene.dataset.chainCoverProgress =
      coverProgress.toFixed(6);

    scene.dataset.chainShift = shift.toFixed(2);
  };

  const render = () => {
    animationId = 0;

    if (!enabled) {
      return;
    }

    const distance = getScrollDistance();

    requestedFrame = getFrameForScroll(distance);

    scene.dataset.chainRequestedFrame = String(
      requestedFrame,
    );

    prepareFrameWindow();
    updateVisualPhases(distance);
    drawClosestAvailableFrame();

    scene.dataset.chainFrameLag = String(
      requestedFrame - displayedFrame,
    );

    scene.dataset.chainCacheSize = String(
      frameRecords.size,
    );

    scene.dataset.chainLoading = String(
      loadingCount,
    );
  };

  const syncHeaderHeight = () => {
    const header = document.querySelector('[data-header]');
    const headerHeight =
      header?.getBoundingClientRect().height ?? 0;

    scene.style.setProperty(
      '--home-header-height',
      `${headerHeight.toFixed(2)}px`,
    );
  };

  const measure = () => {
    scene.style.minHeight = '';

    syncHeaderHeight();

    const sceneRect = scene.getBoundingClientRect();
    const stageHeight = stage.getBoundingClientRect().height;

    sceneTop = sceneRect.top + window.scrollY;

    const sequenceRect = sequence.getBoundingClientRect();
    const sequenceEnd =
      sequenceRect.bottom +
      window.scrollY -
      sceneTop -
      stageHeight;

    const frameCount = FRAME_COUNT - FIRST_FRAME;

    const minimumTimeline =
      frameStart + frameCount * FRAME_STEP_HINT;

    timelineEnd = Math.max(
      1,
      sequenceEnd,
      minimumTimeline,
    );

    scene.style.minHeight = `${Math.ceil(
      stageHeight + timelineEnd,
    )}px`;

    scene.dataset.chainTimeline = JSON.stringify({
      sceneTop,
      stageHeight,
      timelineEnd,
      shiftDistance: SHIFT_DISTANCE,
      holdDistance: HOLD_DISTANCE,
      frameStart,
      shadowDistance: SHADOW_DISTANCE,
      coverDistance: COVER_DISTANCE,
      firstFrame: FIRST_FRAME,
      lastFrame: FRAME_COUNT,
    });
  };

  const refresh = () => {
    if (!enabled) {
      syncHeaderHeight();
      return;
    }

    measure();
    requestTick();
  };

  const updateMode = () => {
    syncHeaderHeight();

    enabled =
      desktopQuery.matches &&
      !reducedMotionQuery.matches;

    scene.dataset.chainMode = enabled
      ? 'animated'
      : 'static';

    if (animationId) {
      window.cancelAnimationFrame(animationId);
      animationId = 0;
    }

    if (!enabled) {
      canvas.hidden = true;
      displayedFrame = 0;
      requestedFrame = FIRST_FRAME;

      fallbackImages.forEach((image, index) => {
        image.hidden = false;
        image.classList.toggle(
          ACTIVE_CLASS,
          index === 0,
        );
      });

      scene.style.minHeight = '';
      scene.style.setProperty(
        '--home-left-shadow-opacity',
        '0',
      );
      scene.style.setProperty(
        '--home-right-cover-progress',
        '0',
      );
      scene.style.setProperty(
        '--home-right-cover-width',
        '0%',
      );
      scene.style.setProperty(
        '--home-chain-shift',
        '0px',
      );

      scene.dataset.chainOpeningProgress = '0';
      scene.dataset.chainPauseProgress = '0';
      scene.dataset.chainCoverProgress = '0';

      frameRecords.clear();
      loadingCount = 0;

      return;
    }

    measure();

    requestedFrame = getFrameForScroll(
      getScrollDistance(),
    );

    prepareFrameWindow();
    requestTick();
  };

  window.addEventListener(
    'scroll',
    requestTick,
    { passive: true },
  );

  window.addEventListener('resize', refresh);

  window.addEventListener(
    'load',
    refresh,
    { once: true },
  );

  const listenMediaChange = (query, callback) => {
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', callback);
    } else {
      query.addListener(callback);
    }
  };

  listenMediaChange(desktopQuery, updateMode);
  listenMediaChange(reducedMotionQuery, updateMode);

  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(refresh);

    resizeObserver.observe(content);
    resizeObserver.observe(hero);
    resizeObserver.observe(stage);

    const header = document.querySelector('[data-header]');

    if (header) {
      resizeObserver.observe(header);
    }
  }

  if (document.fonts) {
    document.fonts.ready.then(refresh);
  }

  updateMode();
}

initHomeHero();
