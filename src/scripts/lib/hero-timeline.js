export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const smoothStep = (value) => {
  const progress = clamp(value);

  return progress * progress * (3 - 2 * progress);
};

export function getOpeningState(distance, duration, width, maximumShift) {
  const linear = clamp(distance / Math.max(1, duration));
  const progress = smoothStep(linear);
  const safeShift = Math.max(0, maximumShift);
  const shift = safeShift * progress;
  const half = Math.max(1, width / 2);
  const cover = progress;
  const lead = Math.max(0, shift - half);

  return {
    linear,
    progress,
    shift,
    cover,
    lead,
  };
}
