'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  runCounterAnimation,
  shouldAnimateCounter,
  type CounterAnimationController,
} from '../../lib/impact-counter-animation.ts';

interface ImpactCounterValueProps {
  value: number;
  prefix: string | null;
  suffix: string | null;
  formattedValue: string;
}

/**
 * Accessible, progressive-enhancement numeric counter display:
 * - SSR & non-JS visitors immediately see the exact final verified statistic.
 * - Screen readers always read only the stable final value via sr-only text.
 * - Visual animation triggers once on viewport entry via IntersectionObserver + RAF.
 * - Respects prefers-reduced-motion initially and on runtime OS preference changes.
 * - Reserves exact layout dimensions to avoid layout shift during count-up.
 */
export function ImpactCounterValue({
  value,
  prefix,
  suffix,
  formattedValue,
}: ImpactCounterValueProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const completedSignatureRef = useRef<string | null>(null);

  const [displayValue, setDisplayValue] = useState(formattedValue);
  const [prevFormattedValue, setPrevFormattedValue] = useState(formattedValue);

  // Sync display cleanly when incoming verified value changes
  if (prevFormattedValue !== formattedValue) {
    setPrevFormattedValue(formattedValue);
    setDisplayValue(formattedValue);
  }

  useEffect(() => {
    const targetSignature = `${value}|${prefix ?? ''}|${suffix ?? ''}`;

    const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
    const mediaQuery = hasMatchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const hasIntersectionObserver =
      typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined';

    let observer: IntersectionObserver | null = null;
    let animationController: CounterAnimationController | null = null;

    const handlePreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        observer?.disconnect();
        observer = null;
        completedSignatureRef.current = targetSignature;
        if (animationController) {
          animationController.completeImmediately();
          animationController = null;
        } else {
          setDisplayValue(formattedValue);
        }
      }
    };

    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handlePreferenceChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handlePreferenceChange);
      }
    }

    const canAnimate = shouldAnimateCounter({
      targetValue: value,
      prefersReducedMotion: Boolean(mediaQuery?.matches),
      hasIntersectionObserver,
    });

    if (!canAnimate || completedSignatureRef.current === targetSignature) {
      completedSignatureRef.current = targetSignature;
    } else if (containerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          const isVisible = entries.some((entry) => entry.isIntersecting);
          if (!isVisible) return;

          observer?.disconnect();
          observer = null;
          completedSignatureRef.current = targetSignature;

          if (mediaQuery?.matches) {
            setDisplayValue(formattedValue);
            return;
          }

          animationController = runCounterAnimation({
            targetValue: value,
            prefix,
            suffix,
            onUpdate: setDisplayValue,
            onComplete: () => {
              setDisplayValue(formattedValue);
              animationController = null;
            },
          });
        },
        { threshold: 0.2 }
      );

      observer.observe(containerRef.current);
    }

    return () => {
      observer?.disconnect();
      animationController?.cancel();
      if (mediaQuery) {
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', handlePreferenceChange);
        } else if (typeof mediaQuery.removeListener === 'function') {
          mediaQuery.removeListener(handlePreferenceChange);
        }
      }
    };
  }, [value, prefix, suffix, formattedValue]);

  return (
    <span ref={containerRef} className="inline-flex max-w-full items-center justify-center">
      {/* Screen readers always receive the exact final verified value once */}
      <span className="sr-only">{formattedValue}</span>

      {/* Visual counter reserves final dimensions cleanly and respects reduced motion */}
      <span
        aria-hidden="true"
        className="relative inline-grid max-w-full place-items-center tabular-nums motion-reduce:transition-none"
      >
        <span className="col-start-1 row-start-1 max-w-full invisible select-none">
          {formattedValue}
        </span>
        <span className="col-start-1 row-start-1 max-w-full">{displayValue}</span>
      </span>
    </span>
  );
}
