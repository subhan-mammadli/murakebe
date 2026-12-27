/** Gesture constants and pure helpers for the video player surface. */
export const SEEK_STEP_SECONDS = 10;
export const HOLD_DELAY_MS = 420;
export const HOLD_MOVE_TOLERANCE_PX = 12;
export const HOLD_SPEED = 2;

export type SeekDirection = -1 | 1;

export interface TapRecord {
  time: number;
  pointerType: string;
}

/** Mouse double-clicks are quick; touch double-taps a little slower. */
export function doubleTapWindowFor(pointerType: string): number {
  return pointerType === 'mouse' ? 250 : 320;
}

export function isDoubleTap(last: TapRecord | null, now: number, pointerType: string): boolean {
  if (!last || last.pointerType !== pointerType) return false;
  const elapsed = now - last.time;
  return elapsed >= 0 && elapsed <= doubleTapWindowFor(pointerType);
}

/** Left half seeks backwards, right half forwards, like a timeline. */
export function seekDirectionFromX(clientX: number, left: number, width: number): SeekDirection {
  if (width <= 0) return 1;
  return clientX - left < width / 2 ? -1 : 1;
}

export function clampSeekTarget(current: number, delta: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return Math.max(0, current);
  return Math.min(Math.max(current + delta, 0), duration);
}

/** Holding the picture temporarily plays at at least 2x, then restores the base. */
export function playbackRateFor(baseRate: number, holding: boolean): number {
  return holding ? Math.max(baseRate, HOLD_SPEED) : baseRate;
}
