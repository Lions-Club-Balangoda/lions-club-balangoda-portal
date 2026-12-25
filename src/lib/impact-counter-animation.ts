/**
 * src/lib/impact-counter-animation.ts
 * Native animation progression and reduced-motion utilities for homepage impact counters.
 *
 * Story: LBW-57 (Phase 2 - Accessible Counter Animation)
 */

import { formatImpactStatisticValue } from './impact-statistics-format.ts';

export const DEFAULT_COUNTER_DURATION_MS = 1100;

export interface ShouldAnimateOptions {
  targetValue: number;
  prefersReducedMotion: boolean;
  hasIntersectionObserver: boolean;
}

export interface CounterAnimationOptions {
  targetValue: number;
  prefix?: string | null;
  suffix?: string | null;
  durationMs?: number;
  requestFrame?: (callback: FrameRequestCallback) => number;
  cancelFrame?: (handle: number) => void;
  now?: () => number;
  onUpdate: (formattedDisplay: string) => void;
  onComplete?: () => void;
}

export interface CounterAnimationController {
  cancel: () => void;
  completeImmediately: () => void;
}

/**
 * Cubic ease-out curve for natural deceleration as counters approach their verified value.
 */
export function easeOutCubic(progress: number): number {
  const clamped = Math.min(Math.max(progress, 0), 1);
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Computes the current integer display value for a given normalized progress [0, 1].
 * Guaranteed to arrive at the exact targetValue when progress reaches 1.
 */
export function interpolateCounterValue(targetValue: number, progress: number): number {
  if (!Number.isFinite(targetValue) || targetValue <= 0) {
    return 0;
  }
  if (progress >= 1) {
    return Math.trunc(targetValue);
  }
  if (progress <= 0) {
    return 0;
  }
  const eased = easeOutCubic(progress);
  return Math.min(Math.trunc(targetValue), Math.round(targetValue * eased));
}

/**
 * Determines whether counter animation may run based on reduced-motion preference,
 * IntersectionObserver availability, and target value.
 */
export function shouldAnimateCounter(options: ShouldAnimateOptions): boolean {
  if (options.prefersReducedMotion || !options.hasIntersectionObserver) {
    return false;
  }
  return Number.isFinite(options.targetValue) && options.targetValue > 0;
}

/**
 * Drives a requestAnimationFrame count-up loop cleanly from 0 to targetValue.
 * Exposes cancel() and completeImmediately() for unmount cleanup and dynamic
 * prefers-reduced-motion transitions.
 */
export function runCounterAnimation(options: CounterAnimationOptions): CounterAnimationController {
  const {
    targetValue,
    prefix = null,
    suffix = null,
    durationMs = DEFAULT_COUNTER_DURATION_MS,
    requestFrame = (cb) => window.requestAnimationFrame(cb),
    cancelFrame = (id) => window.cancelAnimationFrame(id),
    now = () => performance.now(),
    onUpdate,
    onComplete,
  } = options;

  const finalFormatted = formatImpactStatisticValue(targetValue, prefix, suffix);
  let frameId: number | null = null;
  let stopped = false;

  const finish = () => {
    if (stopped) return;
    stopped = true;
    if (frameId !== null) {
      cancelFrame(frameId);
      frameId = null;
    }
    onUpdate(finalFormatted);
    onComplete?.();
  };

  if (durationMs <= 0 || targetValue <= 0) {
    finish();
    return {
      cancel: () => {
        stopped = true;
      },
      completeImmediately: finish,
    };
  }

  const startTime = now();
  onUpdate(formatImpactStatisticValue(0, prefix, suffix));

  const step = (timestamp: number) => {
    if (stopped) return;

    const elapsed = Math.max(0, timestamp - startTime);
    const progress = elapsed / durationMs;

    if (progress >= 1) {
      finish();
      return;
    }

    const currentInteger = interpolateCounterValue(targetValue, progress);
    onUpdate(formatImpactStatisticValue(currentInteger, prefix, suffix));
    frameId = requestFrame(step);
  };

  frameId = requestFrame(step);

  return {
    cancel: () => {
      stopped = true;
      if (frameId !== null) {
        cancelFrame(frameId);
        frameId = null;
      }
    },
    completeImmediately: finish,
  };
}
