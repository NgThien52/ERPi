import { useEffect, useRef, useState } from 'react';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Nội suy mượt mà giá trị số theo tần số quét màn hình (60-120 FPS) bằng requestAnimationFrame.
 */
export function animateCurrencyValue(
  from: number,
  to: number,
  onFrame: (currentValue: number) => void,
  durationMs = 350
): () => void {
  if (from === to || prefersReducedMotion() || durationMs <= 0) {
    onFrame(to);
    return () => {};
  }

  let rafId = 0;
  const start = performance.now();
  const delta = to - from;

  const tick = (now: number) => {
    const elapsed = now - start;
    const progress = Math.min(1, elapsed / durationMs);
    const eased = easeOutCubic(progress);
    onFrame(Math.round(from + delta * eased));
    if (progress < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      onFrame(to);
    }
  };

  rafId = requestAnimationFrame(tick);
  return () => {
    if (rafId) cancelAnimationFrame(rafId);
  };
}

/**
 * React Hook giúp hiển thị hiệu ứng tăng/giảm số liệu mượt mà trên các thẻ KPI.
 */
export function useAnimatedNumber(targetValue: number, durationMs = 350): number {
  const [display, setDisplay] = useState<number>(targetValue);
  const prevRef = useRef<number>(targetValue);

  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = targetValue;
    return animateCurrencyValue(from, targetValue, setDisplay, durationMs);
  }, [targetValue, durationMs]);

  return display;
}

/**
 * Đóng hộp thoại có chờ hiệu ứng thu gọn 150ms trước khi gỡ khỏi DOM.
 */
export function closeModalSmoothly(
  panelElement: HTMLElement | null,
  onClosed: () => void,
  durationMs = 150
): void {
  if (!panelElement || prefersReducedMotion()) {
    onClosed();
    return;
  }
  panelElement.classList.add('erpi-modal-exit');
  window.setTimeout(onClosed, durationMs);
}
