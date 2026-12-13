// @bun
// server/brain/timing-report.js
var COACH_LINE = /^\[coach\] ([^,]+), ([^,]+), (\d+)ms, .*?outcome=([^,\s]+)/;
var STAGES = { personalMs: "\u0437\u0430\u043C\u0435\u0442\u043A\u0438 \u0438 \u0434\u0430\u043D\u043D\u044B\u0435 \u043A \u0432\u043E\u043F\u0440\u043E\u0441\u0443", mapMs: "\u043A\u0430\u0440\u0442\u0430 \u0431\u0430\u0437\u044B", modelMs: "\u043C\u043E\u0434\u0435\u043B\u044C", toolMs: "\u043F\u043E\u0438\u0441\u043A \u0438 \u0447\u0442\u0435\u043D\u0438\u0435 \u0431\u0430\u0437\u044B" };
var sum = (list) => list.reduce((total, value) => total + value, 0);
var percentile = (list, share) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))];
var time = (ms) => ms < 1000 ? `${Math.round(ms)} \u043C\u0441` : ms < 120000 ? `${(ms / 1000).toFixed(1)} \u0441` : `${Math.round(ms / 60000)} \u043C\u0438\u043D`;
var usual = (list) => `\u043E\u0431\u044B\u0447\u043D\u043E ${time(percentile(list, 0.5))}, \u043C\u0435\u0434\u043B\u0435\u043D\u043D\u044B\u0435 ${time(percentile(list, 0.95))}, \u0445\u0443\u0434\u0448\u0438\u0439 ${time(Math.max(...list))}`;
function parse(lines) {
  const runs = [];
  const calls = [];
  let retries = 0;
  for (const line of lines) {
    if (line.startsWith("[timing] ")) {
      try {
        runs.push(JSON.parse(line.slice(9)));
      } catch {}
    } else if (line.startsWith("brain: \u043F\u043E\u0432\u0442\u043E\u0440 \u0437\u0430\u043F\u0440\u043E\u0441\u0430"))
      retries += 1;
    else {
      const match = COACH_LINE.exec(line);
      if (match)
        calls.push({ name: `${match[1]} \xB7 ${match[2]}`, ms: Number(match[3]), outcome: match[4] });
    }
  }
  return { runs, calls, retries };
}
function countFailures(list) {
  const failed = Map.groupBy(list.filter(({ outcome }) => outcome !== "ok"), ({ outcome }) => outcome);
  return [...failed].map(([name, rows]) => `    ${name}: ${rows.length}`);
}
function describeRuns(title, runs) {
  if (!runs.length)
    return [];
  const total = sum(runs.map((run) => run.totalMs));
  const stages = Object.entries(STAGES).map(([key, name]) => ({ name, ms: sum(runs.map((run) => run[key] ?? 0)) }));
  stages.push({ name: "\u043E\u0441\u0442\u0430\u043B\u044C\u043D\u043E\u0435", ms: Math.max(0, total - sum(stages.map((stage) => stage.ms))) });
  stages.sort((a, b) => b.ms - a.ms);
  const out = [`${title} ${runs.length}`, `  \u0432\u0440\u0435\u043C\u044F: ${usual(runs.map((run) => run.totalMs))}`];
  const first = runs.map((run) => run.firstTextMs).filter(Number.isFinite);
  if (first.length)
    out.push(`  \u043F\u0435\u0440\u0432\u044B\u0439 \u0442\u0435\u043A\u0441\u0442: ${usual(first)}`);
  out.push(`  \u0448\u0430\u0433\u043E\u0432 \u043C\u043E\u0434\u0435\u043B\u0438 \u0432 \u0441\u0440\u0435\u0434\u043D\u0435\u043C: ${(sum(runs.map((run) => run.rounds)) / runs.length).toFixed(1)}`, "  \u043A\u0443\u0434\u0430 \u0443\u0445\u043E\u0434\u0438\u0442 \u0432\u0440\u0435\u043C\u044F:");
  for (const { name, ms } of stages.filter((stage) => stage.ms > 0))
    out.push(`    ${name.padEnd(28)} ${Math.round(ms / total * 100)}%  (${time(ms / runs.length)} \u0437\u0430 \u0440\u0430\u0437)`);
  out.push(`  \u0414\u043E\u043B\u044C\u0448\u0435 \u0432\u0441\u0435\u0433\u043E: ${stages[0].name}. \u0418\u0437 \u0432\u0440\u0435\u043C\u0435\u043D\u0438 \u043C\u043E\u0434\u0435\u043B\u0438 \u043E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u043F\u0435\u0440\u0432\u043E\u0433\u043E \u043E\u0442\u043A\u043B\u0438\u043A\u0430 \u2014 ${time(sum(runs.map((run) => run.waitMs ?? 0)) / runs.length)} \u0437\u0430 \u0440\u0430\u0437.`);
  const tools = {};
  for (const run of runs) {
    for (const [name, row] of Object.entries(run.tools ?? {})) {
      const all = tools[name] ??= { n: 0, ms: 0, maxMs: 0, failed: 0 };
      for (const key of ["n", "ms", "failed"])
        all[key] += row[key];
      all.maxMs = Math.max(all.maxMs, row.maxMs);
    }
  }
  for (const [name, row] of Object.entries(tools).sort((a, b) => b[1].ms - a[1].ms)) {
    out.push(`    ${name.padEnd(22)} ${row.n} \u0440\u0430\u0437, \u0432 \u0441\u0440\u0435\u0434\u043D\u0435\u043C ${time(row.ms / row.n)}, \u0445\u0443\u0434\u0448\u0438\u0439 ${time(row.maxMs)}${row.failed ? `, \u0441 \u043E\u0448\u0438\u0431\u043A\u043E\u0439 ${row.failed}` : ""}`);
  }
  const fallbacks = runs.filter((run) => run.fallback).length;
  if (fallbacks)
    out.push(`  \u043D\u0430 \u0437\u0430\u043F\u0430\u0441\u043D\u043E\u0439 \u043C\u043E\u0434\u0435\u043B\u0438: ${fallbacks}`);
  const failures = countFailures(runs);
  if (failures.length)
    out.push("  \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u043B\u0438\u0441\u044C \u0441\u0431\u043E\u0435\u043C:", ...failures);
  return [...out, ""];
}
function buildReport(lines) {
  const { runs, calls, retries } = parse(lines);
  if (!runs.length && !calls.length)
    return "\u0417\u0430\u043C\u0435\u0440\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.";
  const out = [
    ...describeRuns("\u0427\u0430\u0442: \u043E\u0442\u0432\u0435\u0442\u043E\u0432", runs.filter((run) => run.kind === "chat")),
    ...describeRuns("\u041D\u043E\u0447\u043D\u0430\u044F \u0441\u043B\u0443\u0436\u0431\u0430: \u043F\u0440\u043E\u0445\u043E\u0434\u043E\u0432 \u0441 \u043C\u043E\u0434\u0435\u043B\u044C\u044E", runs.filter((run) => run.kind === "brain"))
  ];
  const byName = Map.groupBy(calls, (call) => call.name);
  if (byName.size) {
    out.push("\u0412\u0441\u0435 \u0432\u044B\u0437\u043E\u0432\u044B \u043C\u043E\u0434\u0435\u043B\u0438:");
    for (const [name, list] of [...byName].sort((a, b) => b[1].length - a[1].length))
      out.push(`  ${name.padEnd(38)} ${String(list.length).padStart(3)}  ${usual(list.map((call) => call.ms))}`);
    out.push("");
  }
  const failures = countFailures(calls);
  if (byName.size)
    out.push(...failures.length ? ["\u0421\u0431\u043E\u0438 \u0432\u044B\u0437\u043E\u0432\u043E\u0432 \u043C\u043E\u0434\u0435\u043B\u0438:", ...failures] : ["\u0421\u0431\u043E\u0435\u0432 \u0432\u044B\u0437\u043E\u0432\u043E\u0432 \u043C\u043E\u0434\u0435\u043B\u0438 \u043D\u0435 \u0431\u044B\u043B\u043E."]);
  if (retries)
    out.push(`\u041F\u043E\u0432\u0442\u043E\u0440\u043E\u0432 \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432 \u043A \u043C\u043E\u0434\u0435\u043B\u0438: ${retries}`);
  return out.join(`
`);
}
if (import.meta.main)
  console.log(buildReport((await Bun.stdin.text()).split(`
`)));
export {
  buildReport
};
