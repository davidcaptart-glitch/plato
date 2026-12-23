import { useRef } from 'react';

/**
 * Horizontal swipe detection for touch devices. Ignores mostly-vertical
 * gestures (scrolling) and swipes that start on horizontally scrollable
 * elements or form controls.
 */
export function useSwipe(onSwipe: (direction: 'left' | 'right') => void, threshold = 70) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart(e: React.TouchEvent) {
      const target = e.target as HTMLElement;
      if (e.touches.length !== 1 || target.closest('input, textarea, [data-no-swipe]')) {
        start.current = null;
        return;
      }
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    },
    onTouchEnd(e: React.TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x;
      const dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - s.t > 600) return;
      onSwipe(dx < 0 ? 'left' : 'right');
    },
  };
}
