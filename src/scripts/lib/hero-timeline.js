export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const smoothStep = (value) => {
  const progress = clamp(value);

  return progress * progress * (3 - 2 * progress);
};

/** Ширина фрейма секвенции по ТЗ: 768px на 1024–1599, 960px от 1600. */
export const getFrameWidth = (viewportWidth) => (viewportWidth >= 1600 ? 960 : 768);

/** Width of the transparent margin is accounted for separately from the artwork. */
export const getMaximumShift = (viewportWidth, frameWidth = getFrameWidth(viewportWidth)) => {
  const layoutWidth = Math.min(viewportWidth, 1920);
  return Math.max(0, (layoutWidth - frameWidth) / 2 + frameWidth * 0.1);
};

export function follow(current, target, elapsed, speed, response) {
  const gap = target - current;
  if (elapsed <= 0 || !gap) return current;
  const limit = speed * elapsed;
  if (Math.abs(gap) <= Math.min(0.35, limit)) return target;
  return (
    current + Math.sign(gap) * Math.min(limit, Math.abs(gap) * (1 - Math.exp(-response * elapsed)))
  );
}

export function getOpeningState(distance, duration, width, maximumShift) {
  const linear = clamp(distance / Math.max(1, duration));
  const progress = smoothStep(linear);
  const safeShift = Math.max(0, maximumShift);
  const shift = safeShift * progress;
  const half = Math.max(1, width / 2);
  const cover = progress;
  const lead = Math.max(0, shift - half);

  return { linear, progress, shift, cover, lead };
}

/**
 * Кадр секвенции для текущего скролла. Между start и end скорость постоянная:
 * одинаковое количество пикселей скролла на каждый кадр.
 */
export function getSequenceFrame(distance, start, end, firstFrame, lastFrame) {
  if (distance <= start) return firstFrame;
  if (distance >= end) return lastFrame;

  const progress = (distance - start) / Math.max(1, end - start);

  return firstFrame + progress * (lastFrame - firstFrame);
}
