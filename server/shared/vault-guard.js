import { resolve, relative, isAbsolute, sep } from "path";
import { existsSync, realpathSync, lstatSync } from "fs";

const READ_ONLY_MIRROR_VAULTS = new Set(["stride", "личность"]);
export const WIKI_VAULT_ID = "мозг-наставника";
const BLOCKED_SEGMENTS = new Set([
  "30_private",
  ".obsidian",
  ".git",
  ".trash",
  "node_modules"
]);

const WRITABLE_WIKI_PREFIXES = ["10_staging/", "20_wiki/", "40_bases/"];
const WRITABLE_WIKI_ROOT_FILES = new Set(["index.md", "log.md"]);
function normalizeRelPath(relPath) {
  if (typeof relPath !== "string")
    return null;
  const trimmed = relPath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!trimmed || trimmed.includes("\x00") || trimmed.includes(":"))
    return null;
  const parts = trimmed.split("/");
  if (parts.some((p) => !p || p === "." || p === ".."))
    return null;
  return parts.join("/");
}

export function isPrivateVaultPath(relPath) {
  const norm = normalizeRelPath(relPath);
  if (!norm)
    return true;
  const parts = norm.split("/");
  for (const part of parts) {
    const low = part.toLowerCase();
    if (BLOCKED_SEGMENTS.has(low))
      return true;
    if (low.startsWith("."))
      return true;
    if (low === ".env" || low.endsWith(".env") || low.startsWith(".env."))
      return true;
  }
  return false;
}

const isWikiVault = (vaultId) => typeof vaultId === "string" && vaultId.trim().toLowerCase() === WIKI_VAULT_ID;
function isWritableWikiPath(vaultId, relPath) {
  if (!isWikiVault(vaultId))
    return false;
  const norm = normalizeRelPath(relPath);
  if (!norm || isPrivateVaultPath(norm))
    return false;
  const low = norm.toLowerCase();
  if (low.startsWith("00_raw/"))
    return false;
  if (!/\.(md|base)$/i.test(low))
    return false;
  if (WRITABLE_WIKI_ROOT_FILES.has(low))
    return true;
  return WRITABLE_WIKI_PREFIXES.some((prefix) => low.startsWith(prefix));
}

export function resolveSafeVaultPath(vaultsDir, vaultId, relPath, { forWrite = false } = {}) {
  if (typeof vaultsDir !== "string" || !vaultsDir.trim())
    return { ok: false, reason: "invalid-root" };
  if (typeof vaultId !== "string" || !vaultId.trim() || /[\\/:\0]/.test(vaultId) || vaultId === "." || vaultId === "..") {
    return { ok: false, reason: "invalid-vault" };
  }
  const norm = normalizeRelPath(relPath);
  if (!norm || isPrivateVaultPath(norm))
    return { ok: false, reason: "private-or-invalid-path" };
  if (forWrite && !isWritableWikiPath(vaultId, norm)) {
    return { ok: false, reason: "write-not-allowed" };
  }
  const rootAbs = resolve(vaultsDir);
  let rootReal = rootAbs;
  try {
    if (existsSync(rootAbs))
      rootReal = realpathSync(rootAbs);
  } catch {
    return { ok: false, reason: "root-unavailable" };
  }
  const vaultAbs = resolve(rootReal, vaultId);
  const relVault = relative(rootReal, vaultAbs);
  if (!relVault || relVault.startsWith("..") || isAbsolute(relVault)) {
    return { ok: false, reason: "vault-escape" };
  }
  let vaultReal = vaultAbs;
  try {
    if (lstatSync(vaultAbs, { throwIfNoEntry: false })?.isSymbolicLink()) return { ok: false, reason: "vault-symlink-escape" };
    if (existsSync(vaultAbs)) {
      vaultReal = realpathSync(vaultAbs);
      const relRealVault = relative(rootReal, vaultReal);
      if (!relRealVault || relRealVault.startsWith("..") || isAbsolute(relRealVault)) {
        return { ok: false, reason: "vault-symlink-escape" };
      }
    }
  } catch {
    return { ok: false, reason: "vault-unavailable" };
  }
  const targetAbs = resolve(vaultReal, norm);
  const relTarget = relative(vaultReal, targetAbs);
  if (!relTarget || relTarget.startsWith("..") || isAbsolute(relTarget)) {
    return { ok: false, reason: "path-escape" };
  }
  // Work only with ordinary files and directories inside the selected vault.
  let probe = vaultReal;
  try {
    for (const part of relTarget.split(sep)) {
      probe = resolve(probe, part);
      const entry = lstatSync(probe, { throwIfNoEntry: false });
      if (!entry) break;
      if (entry.isSymbolicLink()) return { ok: false, reason: "symlink-escape" };
      const actual = relative(vaultReal, realpathSync(probe));
      if (!actual || actual.startsWith("..") || isAbsolute(actual) || isPrivateVaultPath(actual)) {
        return { ok: false, reason: "private-or-invalid-path" };
      }
    }
  } catch {
    return { ok: false, reason: "realpath-error" };
  }
  const safeCheck = targetAbs.startsWith(vaultReal + sep);
  if (!safeCheck)
    return { ok: false, reason: "path-escape" };
  return { ok: true, vault: vaultId, relPath: norm, absPath: targetAbs };
}

export function isCompiledWikiPath(vaultId, relPath) {
  return isWikiVault(vaultId) && /^20_wiki\//i.test(normalizeRelPath(relPath) ?? "");
}

export function isCoachContextPath(vaultId, relPath) {
  if (isPrivateVaultPath(relPath))
    return false;
  if (!isWikiVault(vaultId))
    return true;
  return !/^(?:agents\.md$|log\.md$|ai-docs\/|10_staging\/)/i.test(normalizeRelPath(relPath));
}
