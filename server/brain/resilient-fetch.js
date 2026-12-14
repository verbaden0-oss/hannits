const RETRY_DELAYS_MS = [5000, 20000, 60000, 180000];
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}
function guardIdle(body, idleMs) {
  const reader = body.getReader();
  return new ReadableStream({
    async pull(controller) {
      let timer;
      const idle = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("stream-idle")), idleMs);
      });
      try {
        const { done, value } = await Promise.race([reader.read(), idle]);
        if (done)
          controller.close();
        else
          controller.enqueue(value);
      } catch (err) {
        reader.cancel().catch(() => {});
        controller.error(err);
      } finally {
        clearTimeout(timer);
      }
    },
    cancel: (reason) => reader.cancel(reason)
  });
}

export function resilientFetch({ fetcher = fetch, wait = sleep, idleMs = 180000, log = () => {} } = {}) {
  return async (url, init = {}) => {
    for (let attempt = 0;; attempt++) {
      init.signal?.throwIfAborted();
      let reason = "network";
      const last = attempt >= RETRY_DELAYS_MS.length || init.signal?.aborted;
      try {
        const res = await fetcher(url, init);
        if (last || res.status !== 429 && res.status < 500) {
          return res.body ? new Response(guardIdle(res.body, idleMs), { status: res.status, headers: res.headers }) : res;
        }
        reason = `http-${res.status}`;
        res.body?.cancel().catch(() => {});
      } catch (err) {
        if (last || init.signal?.aborted)
          throw err;
      }
      log(`brain: повтор запроса ${attempt + 1} через ${RETRY_DELAYS_MS[attempt] / 1000} с: ${reason}`);
      await wait(RETRY_DELAYS_MS[attempt], init.signal);
    }
  };
}
