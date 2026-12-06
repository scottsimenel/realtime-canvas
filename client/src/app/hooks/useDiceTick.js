import { useState, useEffect } from 'react';

/**
 * Hook that manages a 60ms ticker for dice roll animations.
 * Respects prefers-reduced-motion by pausing numeric roll cycling.
 * @returns {number} The current tick value (0-99).
 */
export function useDiceTick() {
  const [rollTick, setRollTick] = useState(0);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    ) {
      return undefined;
    }
    const interval = setInterval(() => {
      setRollTick((prev) => (prev + 1) % 100);
    }, 60);
    return () => clearInterval(interval);
  }, []);

  return rollTick;
}
