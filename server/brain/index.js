import { Database } from "bun:sqlite";
import { readFileSync } from "fs";
import { join } from "path";
import { createDeepSeek } from "../coach/deepseek.js";
import { WIKI_VAULT_ID } from "../shared/vault-guard.js";
import { createStrideMcp } from "../mcp/stride-mcp.js";
import { openVaultIndex } from "../mcp/vault-index.js";
import { createWikiCommit } from "../mcp/wiki-git.js";
import { resilientFetch } from "./resilient-fetch.js";
import { createBrainWorker } from "./worker.js";

const { VAULTS_DIR: vaultsDir, MCP_INDEX_PATH: indexPath, DEEPSEEK_API_KEY: apiKey, BRAIN_MODEL: model = "deepseek-v4-pro" } = process.env;
const indexDb = new Database(indexPath, { create: true });
indexDb.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
const mcp = createStrideMcp({ vaultIndex: openVaultIndex(indexDb), vaultsDir, gitCommit: createWikiCommit(vaultsDir) });
const worker = createBrainWorker({ mcp, deepseek: createDeepSeek({ apiKey, fetcher: resilientFetch({ log: console.log }) }), model });
if (process.argv[2] === "audit") {
  const audit = JSON.parse(await worker.runTool("wiki_validate_links", "{}"));
  const problems = { brokenLinks: audit.filesWithErrors, orphans: audit.orphans, frontmatter: audit.frontmatterIssues };
  if (!audit.filesChecked || Object.values(problems).some((list) => list.length)) {
    console.log(JSON.stringify({ filesChecked: audit.filesChecked, ...problems }));
    process.exit(2);
  }
  console.log(`brain: страниц ${audit.filesChecked}, ссылок ${audit.checkedLinks}, недочётов нет`);
} else {
  const guide = readFileSync(join(vaultsDir, WIKI_VAULT_ID, "AGENTS.md"), "utf8");
  const system = `${readFileSync(process.argv[3], "utf8")}

VAULT GUIDE (the rules above win on any conflict):
${guide}`;
  const { text, usage } = await worker.run({ system, prompt: await Bun.stdin.text() });
  console.log(`brain: модель закончила (итог ${text.length} симв.), токены вход ${usage.hitTokens + usage.missTokens} (кэш ${usage.hitTokens}), выход ${usage.outTokens}, ~$${usage.usd.toFixed(3)}`);
}

process.exit(0);
