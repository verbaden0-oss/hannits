const MAX_RECAP_TEXT = 180;
const MAX_RECAP_DAYS = 30;
export function parseSessionRecap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return null;
  const { daysAgo, text } = raw;
  if (typeof daysAgo !== "number" || !Number.isInteger(daysAgo))
    return null;
  if (daysAgo < 0 || daysAgo > MAX_RECAP_DAYS)
    return null;
  if (typeof text !== "string")
    return null;
  const trimmed = text.trim();
  if (!trimmed)
    return null;
  return { daysAgo, text: trimmed.slice(0, MAX_RECAP_TEXT) };
}
