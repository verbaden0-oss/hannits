export function createSingleFlight() {
  const running = new Map;
  return async function once(key, work) {
    let current = running.get(key);
    if (!current) {
      current = work().finally(() => running.delete(key));
      running.set(key, current);
    }
    return (await current).clone();
  };
}
