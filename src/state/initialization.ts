/**
 * Share one initialization attempt (including StrictMode), but do not cache a
 * rejected promise forever: a transient IndexedDB/chunk failure must be retryable.
 */
export function retryableInitialization(load: () => Promise<void>): () => Promise<void> {
  let pending: Promise<void> | null = null
  return () => {
    pending ??= Promise.resolve().then(load).catch((error: unknown) => {
      pending = null
      throw error
    })
    return pending
  }
}
