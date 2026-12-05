/**
 * Safe tactile haptic feedback helpers for Android & supported mobile browsers.
 * Silently no-ops on unsupported platforms (such as iOS Safari or desktop browsers).
 */

function triggerVibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Silently ignore if vibration is blocked or unsupported
  }
}

/** Light crisp tap for tab switches, view toggles, calendar days, and filter changes */
export function hapticTap(): void {
  triggerVibrate(12);
}

/** Satisfying confirmation buzz for saving entries, bills, goals, rules, or investments */
export function hapticSave(): void {
  triggerVibrate([20, 25, 20]);
}

/** Distinct double-pulse for moving to trash or deleting records */
export function hapticDelete(): void {
  triggerVibrate([35, 30, 40]);
}

/** Ascending confirmation pattern for restoring items or undoing actions */
export function hapticRestore(): void {
  triggerVibrate([15, 20, 30]);
}

/** Subtle alert buzz for validation warnings */
export function hapticWarn(): void {
  triggerVibrate([40, 35, 40]);
}
