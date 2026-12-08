/**
 * Mobile native-like features using Web APIs
 * - Haptic feedback via Vibration API
 * - Screen Wake Lock API
 */

// Haptic feedback patterns (milliseconds)
export const HAPTIC: Record<string, number | number[]> = {
  light: 10,
  medium: 25,
  heavy: 40,
  selection: 8,
  success: [10, 50, 20],
  warning: [30, 50, 30],
  error: [50, 30, 50, 30, 50],
};

type HapticPattern = 'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error';

/**
 * Trigger haptic feedback if supported and enabled
 */
export function haptic(pattern: HapticPattern = 'light'): void {
  // Check if haptic is enabled in settings
  if (typeof localStorage !== 'undefined') {
    const enabled = localStorage.getItem('haptic-enabled');
    if (enabled === 'false') return;
  }
  
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      const p = HAPTIC[pattern];
      navigator.vibrate(p as VibratePattern);
    } catch {
      // Vibration not supported or blocked
    }
  }
}

/**
 * Check if haptic feedback is supported
 */
export function isHapticSupported(): boolean {
  return typeof navigator !== 'undefined' && 'vibrate' in navigator;
}

// Wake Lock state
let wakeLock: WakeLockSentinel | null = null;
let wakeLockEnabled = false;

/**
 * Request screen wake lock (keep screen on)
 */
export async function requestWakeLock(): Promise<boolean> {
  if (!('wakeLock' in navigator)) return false;
  
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLockEnabled = true;
    
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
      // Auto re-acquire when page becomes visible again
      if (wakeLockEnabled) {
        document.addEventListener('visibilitychange', handleVisibilityChange);
      }
    });
    
    return true;
  } catch {
    return false;
  }
}

/**
 * Release screen wake lock
 */
export async function releaseWakeLock(): Promise<void> {
  wakeLockEnabled = false;
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  
  if (wakeLock) {
    try {
      await wakeLock.release();
    } catch {
      // Already released
    }
    wakeLock = null;
  }
}

/**
 * Check if wake lock is active
 */
export function isWakeLockActive(): boolean {
  return wakeLock !== null && !wakeLock.released;
}

/**
 * Check if wake lock API is supported
 */
export function isWakeLockSupported(): boolean {
  return 'wakeLock' in navigator;
}

// Re-acquire wake lock when page becomes visible
function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible' && wakeLockEnabled && !wakeLock) {
    void requestWakeLock();
  }
}

/**
 * Get keyboard height from visualViewport
 */
export function getKeyboardHeight(): number {
  const vv = window.visualViewport;
  if (!vv) return 0;
  return Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
}

/**
 * Subscribe to keyboard height changes
 */
export function subscribeKeyboardHeight(callback: (height: number) => void): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  
  let lastHeight = getKeyboardHeight();
  
  const sync = () => {
    const height = getKeyboardHeight();
    if (height !== lastHeight) {
      lastHeight = height;
      callback(height);
    }
  };
  
  // Throttle to avoid excessive updates
  let rafId: number | null = null;
  const throttledSync = () => {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      sync();
    });
  };
  
  vv.addEventListener('resize', throttledSync);
  vv.addEventListener('scroll', throttledSync);
  
  // Also listen to window resize for orientation changes
  window.addEventListener('resize', throttledSync);
  
  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    vv.removeEventListener('resize', throttledSync);
    vv.removeEventListener('scroll', throttledSync);
    window.removeEventListener('resize', throttledSync);
  };
}

/**
 * Scroll element into view above keyboard
 */
export function scrollIntoViewAboveKeyboard(element: HTMLElement, extraPadding = 16): void {
  const keyboardHeight = getKeyboardHeight();
  if (keyboardHeight === 0) {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  
  const rect = element.getBoundingClientRect();
  const viewportBottom = window.innerHeight - keyboardHeight;
  
  if (rect.bottom > viewportBottom - extraPadding) {
    const scrollBy = rect.bottom - viewportBottom + extraPadding;
    window.scrollBy({ top: scrollBy, behavior: 'smooth' });
  }
}
