export const STARTER_THEMES = Object.freeze([
  "утро",
  "день",
  "вечер",
  "ночь",
  "выходные",
  "работа",
  "учеба",
  "деньги",
  "сон",
  "еда",
  "спорт",
  "тело",
  "здоровье",
  "семья",
  "друзья",
  "отношения",
  "одиночество",
  "усталость",
  "скука",
  "стресс",
  "тревога",
  "злость",
  "радость",
  "гордость",
  "контроль",
  "отдых",
  "телефон",
  "дом",
  "дорога",
  "планы"
]);

const MIN_LEN = 2;
const MAX_LEN = 24;
const MIN_CLAIMS_FOR_OVERUSE = 10;
export function normalizeTheme(raw) {
  if (typeof raw !== "string")
    return null;
  const value = raw.toLowerCase().replace(/\u0451/g, "е").replace(/[\s_]+/g, "-").replace(/[^\u0430-\u044F0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return value.length >= MIN_LEN && value.length <= MAX_LEN ? value : null;
}

export function resolveTheme(label, themes) {
  const norm = normalizeTheme(label);
  if (!norm)
    return null;
  const byId = new Map(themes.map((theme) => [theme.id, theme]));
  let found = themes.find((theme) => theme.id === norm || theme.label === norm || (theme.synonyms ?? []).includes(norm));
  if (!found)
    return { candidate: norm };
  const seen = new Set;
  while (found.mergedInto && byId.has(found.mergedInto) && !seen.has(found.id)) {
    seen.add(found.id);
    found = byId.get(found.mergedInto);
  }
  return { id: found.id, label: found.label };
}

export function timeOfDayTheme(iso, tzOffsetMinutes) {
  if (typeof iso !== "string" || !iso.includes("T"))
    return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms))
    return null;
  const date = new Date(ms);
  const minutes = ((date.getUTCHours() * 60 + date.getUTCMinutes() + (tzOffsetMinutes || 0)) % 1440 + 1440) % 1440;
  const hour = Math.floor(minutes / 60);
  if (hour >= 5 && hour <= 11)
    return "утро";
  if (hour >= 12 && hour <= 16)
    return "день";
  if (hour >= 17 && hour <= 22)
    return "вечер";
  return "ночь";
}

export function overusedThemes(claims, threshold = 0.3) {
  if (claims.length < MIN_CLAIMS_FOR_OVERUSE)
    return [];
  const counts = new Map;
  for (const claim of claims) {
    for (const theme of new Set(claim.themes ?? []))
      counts.set(theme, (counts.get(theme) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n / claims.length > threshold).map(([theme]) => theme).sort();
}
