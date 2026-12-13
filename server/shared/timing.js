export function createTiming({ now = () => performance.now() } = {}) {
  const start = now();
  const stages = {};
  const tools = {};
  let rounds = 0;
  const add = (name, ms) => {
    stages[name] = (stages[name] ?? 0) + ms;
  };
  return {
    async stage(name, work) {
      const from = now();
      try {
        return await work();
      } finally {
        add(name, now() - from);
      }
    },
    mark(name) {
      stages[name] ??= now() - start;
    },
    step({ type, name, ms, waitMs = 0, failed = false }) {
      if (type === "model") {
        rounds += 1;
        add("modelMs", ms);
        add("waitMs", waitMs);
      } else if (type === "tools") {
        add("toolMs", ms);
      } else {
        const row = tools[name] ??= { n: 0, ms: 0, maxMs: 0, failed: 0 };
        row.n += 1;
        row.ms += ms;
        row.maxMs = Math.max(row.maxMs, ms);
        if (failed)
          row.failed += 1;
      }
    },
    line(extra = {}) {
      return `[timing] ${JSON.stringify({ ...extra, totalMs: now() - start, ...stages, rounds, tools }, (_key, value) => typeof value === "number" ? Math.round(value) : value)}`;
    }
  };
}
