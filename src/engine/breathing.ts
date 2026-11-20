/** 4 seconds inhale, 4 hold, 6 exhale. Explicit elapsed time keeps this pure. */
export function breathingPhase(elapsedMs: number): 0 | 1 | 2 {
  const elapsed = Math.max(0, elapsedMs) % 14_000
  return elapsed < 4000 ? 0 : elapsed < 8000 ? 1 : 2
}
