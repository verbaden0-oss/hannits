import { createHash } from "crypto";

const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const clipStem = (s, limit) => s.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, "").replace(/[. ]+$/, "");
const DEVICE = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9\u00B9\u00B2\u00B3]) *(?:\.|$)/i;
export function safeName(title) {
  const clean = String(title ?? "").normalize("NFC").replace(/[\\/:*?"<>|#^\[\]\u0000-\u001f]/g, "-").trim();
  const stem = clipStem(clean, 80) || "Без названия";
  return DEVICE.test(stem) || stem.startsWith(".") ? clipStem(`_${stem}`, 80) : stem;
}

export function hashContent(content) {
  return createHash("sha256").update(content).digest("hex");
}

export function diffMirror(prev, next) {
  const writes = [];
  for (const [path, content] of [...next.entries()].sort((a, b) => cmp(a[0], b[0]))) {
    const hash = hashContent(content);
    if (prev[path] !== hash)
      writes.push({ path, content, hash });
  }
  const deletes = Object.keys(prev).filter((p) => !next.has(p)).sort();
  return { writes, deletes };
}
