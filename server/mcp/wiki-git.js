import { join } from "path";
import { existsSync } from "fs";
import { execFileSync } from "child_process";
import { WIKI_VAULT_ID } from "../shared/vault-guard.js";

export function createWikiCommit(vaultsDir) {
  const wikiRoot = join(vaultsDir, WIKI_VAULT_ID);
  return (relPath, message) => {
    if (!existsSync(join(wikiRoot, ".git")))
      return false;
    try {
      const git = (...args) => execFileSync("git", ["-c", `safe.directory=${wikiRoot}`, "-c", "core.hooksPath=/dev/null", "-C", wikiRoot, ...args], { stdio: "ignore", timeout: 15000 });
      git("add", "--", relPath);
      // An unchanged snapshot needs no commit.
      try {
        git("diff", "--cached", "--quiet", "--", relPath);
        return false;
      } catch (err) {
        if (err.status !== 1) throw err;
      }
      git("commit", "-q", "-m", message, "--", relPath);
      return true;
    } catch (err) {
      console.warn("wiki: Git commit failed", err.status ?? err.code);
      return false;
    }
  };
}
