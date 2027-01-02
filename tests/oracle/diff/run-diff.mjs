// Differential test: src/core against the oracle (and the scheduler's copies), on random inputs.
//   node tests/oracle/diff/run-diff.mjs [iterations=1500] [seeds=1,2]
// Exit code 1 on any difference that is not an intended change (D1, docs/pas5/ETAPA-1.md).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { openApp, vault } from "../runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../../..");
const HARNESS = path.join(root, "tests/oracle/.cache/harness.html");
const N = +(process.argv[2] || 5000);
const seeds = (process.argv[3] || "1,2,3").split(",").map(Number);

// Bundle src/core as window.__core.
const entry = path.join(dir, ".core-entry.ts");
fs.writeFileSync(
  entry,
  ["patient", "dose", "doseStep", "catalog", "sheets", "cumulative", "text", "data", "proposal", "patients"].map((m) => `export * as ${m} from "../../../src/core/${m}";`).join("\n") + `\nexport * as original from "../../original/rules";\n`,
);
const res = await build({ entryPoints: [entry], bundle: true, format: "iife", globalName: "__core", write: false, platform: "browser", loader: { ".json": "json" }, logLevel: "error" });
fs.rmSync(entry);
const coreJs = res.outputFiles[0].text;

const fail = [];
const merge = (total, all, x) => {
  for (const [k, v] of Object.entries(x.stats)) total[k] = (total[k] || 0) + v;
  for (const [k, v] of Object.entries(x.fails)) {
    all[k] = all[k] || { count: 0, examples: [] };
    all[k].count += v.count;
    all[k].examples.push(...v.examples.slice(0, 2));
  }
};

// 1. Calculator copies (main page).
const app = await openApp(HARNESS);
const { page } = app;
await page.waitForFunction(() => !!window.__oracle || !!window.__oracleError, null, { timeout: 30000 });
await page.addScriptTag({ content: coreJs });
await page.addScriptTag({ content: fs.readFileSync(path.join(dir, "fuzz-page.js"), "utf8") });
await page.addScriptTag({ content: fs.readFileSync(path.join(dir, "fuzz-proposal.js"), "utf8") });
const total = {}, fails = {};
let d1 = 0;
for (const seed of seeds) {
  // Comparația exactă se face cu limitele versiunii actuale (vezi tests/original/limit-changes.json).
  merge(total, fails, await page.evaluate(([s, n]) => window.__core.original.withOriginalLimits(() => window.__fuzz(s, n)), [seed, N]));
  const r2 = await page.evaluate(([s, n]) => window.__core.original.withOriginalLimits(() => window.__fuzzSheets(s, n)), [seed, Math.floor(N / 4)]);
  merge(total, fails, r2);
  d1 += r2.d1.count;
  merge(total, fails, await page.evaluate(([s, n]) => window.__fuzzProposal(s, n), [seed, Math.floor(N / 2)]));
}
// Sheet saver: sequences without a CNP conflict between namesakes must match the oracle exactly.
const saver = await page.evaluate(() => {
  const O = window.__oracle, C = window.__core;
  let x = 7;
  const R = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const pick = (a) => a[Math.floor(R() * a.length)];
  const mk = () => { const m = {}; return { m, st: { getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = v) } }; };
  const a = mk(), b = mk(), save = C.sheets.createSheetSaver(), keep = Math.random;
  const people = [{ fullName: "Popescu Ion", cnp: "1960515400004" }, { fullName: "popescu ion", cnp: "1960515400004" }, { fullName: "Ionescu Maria", cnp: "" }, { fullName: "Stan Ana", cnp: "2851231120002" }];
  let n = 0, bad = 0;
  for (let i = 0; i < 3000; i++) {
    const src = { patient: { ...pick(people), cycleNumber: pick([1, 2]), bsa: 1.8, treatmentDate: "2026-12-04" }, regimen: { id: pick(["r1", "r2"]), name: "R" }, calculatedDrugs: [{ name: "Doxorubicin", dosage: "60", unit: "mg/m²", finalDose: 100 + i }] };
    const appt = pick([undefined, "a1", "a2"]), now = 1764835200000 + i * pick([0, 1]);
    let k = i;
    Math.random = () => ((k * 9301 + 49297) % 233280) / 233280;
    // auditul 2 (N8): fișa refăcută fără legătură păstrează programarea celei înlocuite; versiunea
    // veche primește aceeași programare, ca restul să se compare exact
    const rc = save(src, appt, b.st, now);
    k = i;
    const ro = O.P$(src, rc.apptId, a.st, now);
    Math.random = keep;
    n++;
    if (JSON.stringify(ro) !== JSON.stringify(rc) || a.m.onco_sheets_v1 !== b.m.onco_sheets_v1) bad++;
  }
  return { n, bad };
});
total.sheetSaver = saver.n;
if (saver.bad) fails.sheetSaver = { count: saver.bad, examples: [] };
if (app.errors.length) fail.push("page errors: " + app.errors.join(" | "));
await app.close();

// 2. Scheduler copies (inside the scheduler iframe).
const s = await openApp(HARNESS);
await vault(s.page);
await s.page.evaluate(() => { location.hash = "#/programari"; });
let frame;
for (let i = 0; i < 80 && !frame; i++) {
  for (const f of s.page.frames()) if (await f.evaluate(() => !!window.__oracleSched).catch(() => false)) frame = f;
  if (!frame) await s.page.waitForTimeout(250);
}
await frame.addScriptTag({ content: coreJs });
await frame.addScriptTag({ content: fs.readFileSync(path.join(dir, "fuzz-sched.js"), "utf8") });
const stotal = {}, sfails = {};
for (const seed of seeds) merge(stotal, sfails, await frame.evaluate(([x, n]) => window.__fuzzSched(x, n), [seed, N]));
await s.close();

// D3: with forAppt and no CNP, the unified cumulative function follows the scheduler's rule (it takes
// the CNP from the appointment's own sheet). Those cases are compared with the scheduler's copy below.
const D3 = "cumulativeFor(calc j$, forAppt no cnp: D3 zone)";
const d3 = fails[D3] ? fails[D3].count : 0;
delete fails[D3];
// D4: CNP-urile cu codul de județ 47 sau 48 sunt valide în versiunea nouă (auditul extern, 13.12.2026)
const d4 = (fails["validateCnp (D4 zone)"]?.count || 0) + (fails["cnpMessage (D4 zone)"]?.count || 0);
delete fails["validateCnp (D4 zone)"];
delete fails["cnpMessage (D4 zone)"];
for (const [k, v] of Object.entries(stotal)) total["sched:" + k] = v;
for (const [k, v] of Object.entries(sfails)) fails["sched:" + k] = v;
console.log("cases:", JSON.stringify(total));
console.log("intended differences: D1 (namesake sheet kept):", d1, "| D3 (CNP from the appointment's sheet, checked against the scheduler):", d3, "| D4 (CNP county 47/48):", d4);
if (Object.keys(fails).length || fail.length) {
  console.error("DIFFERENCES:", JSON.stringify(fails, null, 1).slice(0, 20000), fail);
  process.exit(1);
}
console.log("no unexplained differences");
