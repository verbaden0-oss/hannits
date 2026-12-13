import { scrub } from "./scrub.js";
import { validateCoachText } from "../../src/engine/coach/validate.ts";

const MAX_LOOP_QUESTION = 120;
const MAX_RECAP_DAYS = 7;
export const LOOP_TTL_MS = 7 * 86400000;
const LOOP_SHOWN_WINDOW_MS = 48 * 3600000;
const ALLOWED_WHEN = new Set(["tonight", "tomorrow", "later"]);
const DEFAULT_ALLOWED_NUMS = new Set([1, 2, 3, 4, 5, 7, 10, 15, 20, 30]);
export function normalizeLoopQuestion(text) {
  if (typeof text !== "string")
    return "";
  return text.trim().toLowerCase().replace(/\u0451/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function parseOpenLoop(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return null;
  const { question, daysAgo } = raw;
  if (typeof question !== "string")
    return null;
  if (typeof daysAgo !== "number" || !Number.isInteger(daysAgo))
    return null;
  if (daysAgo < 0 || daysAgo > MAX_RECAP_DAYS)
    return null;
  const trimmed = question.replace(/\s+/g, " ").trim();
  if (!trimmed)
    return null;
  return {
    question: trimmed.slice(0, MAX_LOOP_QUESTION),
    daysAgo
  };
}

export function computeNotBefore(whenKind, nowMs, tzOffsetMinutes = 180) {
  const offsetMs = (Number.isFinite(tzOffsetMinutes) ? tzOffsetMinutes : 180) * 60000;
  const local = new Date(nowMs + offsetMs);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const h = local.getUTCHours();
  if (whenKind === "tonight") {
    if (h < 18) {
      return Date.UTC(y, m, d, 18, 0, 0, 0) - offsetMs;
    }
    return nowMs + 2 * 3600000;
  }
  if (whenKind === "later") {
    return Date.UTC(y, m, d + 3, 8, 0, 0, 0) - offsetMs;
  }
  return Date.UTC(y, m, d + 1, 8, 0, 0, 0) - offsetMs;
}

export function validateFollowUp(raw, { allowedNums = DEFAULT_ALLOWED_NUMS, banned = [] } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return null;
  const when = typeof raw.when === "string" && ALLOWED_WHEN.has(raw.when) ? raw.when : null;
  if (!when)
    return null;
  if (typeof raw.question !== "string")
    return null;
  const cleaned = scrub(raw.question).replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.includes("[скрыто]"))
    return null;
  const check = validateCoachText(cleaned, {
    maxChars: MAX_LOOP_QUESTION,
    maxSentences: 2,
    allowedNumbers: allowedNums,
    bannedWords: banned,
    minCyrillicRatio: 0.65
  });
  if (!check.ok)
    return null;
  return { question: cleaned, when };
}

export function effectiveLoopExpiry(loop) {
  if (!loop)
    return 0;
  if (typeof loop.firstShownAt === "number" && Number.isFinite(loop.firstShownAt)) {
    return Math.min(loop.expiresAt, loop.firstShownAt + LOOP_SHOWN_WINDOW_MS);
  }
  return loop.expiresAt;
}

export function isLoopVisible(loop, nowMs, { afterLapse = false } = {}) {
  if (!loop || loop.status !== "open")
    return false;
  if (afterLapse)
    return false;
  if (nowMs < loop.notBefore)
    return false;
  return nowMs < effectiveLoopExpiry(loop);
}

export function loopDaysAgo(createdAt, nowMs, tzOffsetMinutes = 180) {
  const offsetMs = (Number.isFinite(tzOffsetMinutes) ? tzOffsetMinutes : 180) * 60000;
  const createdDay = Math.floor((createdAt + offsetMs) / 86400000);
  const nowDay = Math.floor((nowMs + offsetMs) / 86400000);
  return Math.max(0, Math.min(MAX_RECAP_DAYS, nowDay - createdDay));
}
