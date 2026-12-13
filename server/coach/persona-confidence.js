const BASE = Object.freeze({ user: 0.6, memory: 0.4, sweep: 0.3, chat: 0.3 });
const CAP = 0.95;
const HALF_LIFE_DAYS = 90;
const CONFIRM_SOURCES = 2;
const CONFIRM_SPAN_DAYS = 3;
const CONFIRM_KINDS = 1;
const NOT_SELF_STANDING = new Set([        "reaction"]);
const DAY_MS = 86400000;
const round2 = (value) => Math.round(value * 100) / 100;
export function evaluateClaim({ provenance, status, decidedBy, evidence, nowIso }) {
  const live = (evidence ?? []).filter((item) => item && item.alive);
  const nowMs = Date.parse(nowIso);
  const dated = live.map((item) => Date.parse(item.at ?? "")).filter(Number.isFinite);
  const pairs = new Set(live.map((item) => `${typeof item.at === "string" ? item.at.slice(0, 10) : "undated"}|${item.kind}`));
  const independent = pairs.size;
  const lastMs = dated.length ? Math.max(...dated) : nowMs;
  const decay = 0.5 ** (Math.max(0, nowMs - lastMs) / DAY_MS / HALF_LIFE_DAYS);
  const confidence = live.length === 0 ? 0 : round2(Math.min(CAP, (BASE[provenance] ?? BASE.sweep) + 0.1 * (independent - 1)) * decay);
  if (decidedBy === "user")
    return { confidence, status, decidedBy: "user" };
  if (live.length === 0)
    return { confidence: 0, status: "stale", decidedBy: null };
  const spanDays = dated.length ? (Math.max(...dated) - Math.min(...dated)) / DAY_MS : 0;
  const kinds = new Set(live.map((item) => item.kind));
  const selfStanding = live.some((item) => !NOT_SELF_STANDING.has(item.kind));
  if (independent >= CONFIRM_SOURCES && spanDays >= CONFIRM_SPAN_DAYS && kinds.size >= CONFIRM_KINDS && selfStanding) {
    return { confidence, status: "confirmed", decidedBy: "evidence" };
  }
  return { confidence, status: "hypothesis", decidedBy: null };
}
