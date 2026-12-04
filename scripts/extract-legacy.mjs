// Extracts, byte for byte, the parts of the current app (the oracle) that stage 2 keeps
// unchanged: the vault (classic script in <head>) and the scheduler page (CSS, HTML, JS)
// that the app embeds in an iframe. Run: node scripts/extract-legacy.mjs [oracle.html]
// Writes src/legacy/*. Stage 3 replaces the scheduler; stage 4 replaces the vault.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const src = process.argv[2] || "tests/oracle/oncologie-oracle.html";
const s = fs.readFileSync(src, "utf8");
const out = "src/legacy";
fs.mkdirSync(path.join(out, "scheduler"), { recursive: true });

function between(a, b, from = 0) {
  const i = s.indexOf(a, from);
  if (i < 0) throw new Error("marker not found: " + a.slice(0, 40));
  const j = s.indexOf(b, i + a.length);
  if (j < 0) throw new Error("end marker not found: " + b.slice(0, 40));
  return [s.slice(i + a.length, j), j];
}
// A JS template literal's source -> its runtime value (no ${} substitutions inside).
function templateValue(body) {
  if (/(^|[^\\])\$\{/.test(body)) throw new Error("template has substitutions");
  return new Function("return `" + body + "`;")();
}

// 1. Vault: the first classic <script> in <head>.
const [vault] = between('<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <script>', "</script>");
// 2. Scheduler parts: sW (CSS), lW (body HTML), cW (JS), all template literals in the app bundle.
const [css, e1] = between(",sW=`", "`,lW=`");
const [html, e2] = between("`,lW=`", "`,cW=`", e1 - 1);
const [js] = between("`,cW=`", "`,uW=t=>", e2 - 1);

const files = {
  "vault.js": vault,
  "scheduler/scheduler.css": templateValue(css),
  "scheduler/scheduler.html": templateValue(html),
  "scheduler/scheduler.js": templateValue(js),
};
const sums = {};
for (const [f, v] of Object.entries(files)) {
  fs.writeFileSync(path.join(out, f), v);
  sums[f] = crypto.createHash("sha256").update(v).digest("hex");
  console.log(f.padEnd(26), String(v.length).padStart(8), sums[f].slice(0, 12));
}
fs.writeFileSync(path.join(out, "SHA256.json"), JSON.stringify(sums, null, 2) + "\n");
