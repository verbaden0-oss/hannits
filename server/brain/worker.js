import { createTiming } from "../shared/timing.js";
import { STRIDE_MCP_TOOLS } from "../mcp/stride-mcp.js";

const BRAIN_TOOL_NAMES = new Set(["vault_search", "vault_read", "vault_graph_neighbors", "wiki_stage_write", "wiki_validate_links"]);
const MAX_ATTEMPTS = 3;
const MAX_TOOL_ROUNDS = 160;
const MAX_OUTPUT_TOKENS = 120000;
const RUN_TIMEOUT_MS = 70 * 60000;
const RESUME_NOTE = "NOTE: the previous run of this task was interrupted. Pages written so far are saved. Read index.md, search the wiki for what exists, then continue from there instead of starting over.";
export function createBrainWorker({ mcp, deepseek, model, log = console.log }) {
  const tools = STRIDE_MCP_TOOLS.filter((tool) => BRAIN_TOOL_NAMES.has(tool.name)).map(({ name, description, inputSchema }) => ({ type: "function", function: { name, description, parameters: inputSchema } }));
  async function runTool(name, rawArguments) {
    if (!BRAIN_TOOL_NAMES.has(name))
      return JSON.stringify({ error: "unknown-tool" });
    let args;
    try {
      args = JSON.parse(rawArguments || "{}");
    } catch {
      return JSON.stringify({ error: "invalid-arguments", hint: "Arguments were not valid JSON, possibly cut off. Send a shorter call." });
    }
    const reply = await mcp.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
    const text = reply.result?.content?.[0]?.text ?? JSON.stringify({ error: "tool-failed" });
    const failure = reply.result?.isError || /^\{"(?:ok":false|error")/.test(text) ? ` -> ${text.slice(0, 200)}` : "";
    log(`brain: ${name} ${[args.vault, args.path].filter(Boolean).join("/")}${failure}`);
    return text;
  }
  return {
    tools,
    runTool,
    async run({ system, prompt }) {
      const timing = createTiming();
      let outcome = "ok";
      let attempts = 0;
      try {
        for (let attempt = 1;; attempt++) {
          attempts = attempt;
          try {
            return await deepseek.streamChat({
              kind: "brain",
              model,
              messages: [
                { role: "system", content: system },
                { role: "user", content: attempt === 1 ? prompt : `${prompt}

${RESUME_NOTE}` }
              ],
              enableThinking: true,
              reasoningEffort: process.env.BRAIN_REASONING_EFFORT || "high",
              maxTokens: MAX_OUTPUT_TOKENS,
              timeoutMs: RUN_TIMEOUT_MS,
              tools,
              runTool,
              maxToolRounds: MAX_TOOL_ROUNDS,
              onStep: timing.step
            });
          } catch (err) {
            log(`brain: попытка ${attempt} прервана: ${err.code ?? err.message}`);
            if (attempt >= MAX_ATTEMPTS || deepseek.isCircuitOpen?.()) {
              outcome = err.code ?? "unknown-error";
              throw err;
            }
          }
        }
      } finally {
        log(timing.line({ kind: "brain", model, outcome, attempts }));
      }
    }
  };
}
