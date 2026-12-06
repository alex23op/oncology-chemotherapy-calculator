// Etapa 3: fluxurile programatorului (tests/oracle/gen-golden-stage3.mjs) rulate pe aplicația nouă,
// comparate cu versiunea actuală (tests/golden/stage3).
//   node tests/app/stage3-compare.mjs [dist-single/oncologie.html] [S1,S6]
// Diferențele decise sunt aplicate explicit în `accepted()`, cu motivul.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv[3] || "";
const OUT = fs.mkdtempSync("/tmp/s3new-");
execFileSync("node", [path.join(root, "tests/oracle/gen-golden-stage3.mjs")], { env: { ...process.env, TARGET: FILE, OUT, ONLY }, stdio: "inherit" });

/** Id-urile programărilor (O8: sufix aleator) se compară doar după partea din ceas. */
const ID = /^(\d{13})([a-z0-9]{4})?$/;
// O3: seria pornită dintr-o cură din trecut propune acum de azi (verificat în scheduler-stage3.mjs).
const DECIDED = new Set(["pastPanel"]);
function accepted(v, key = "") {
  if (typeof v === "string") {
    if ((key === "id" || key === "i") && ID.test(v)) return v.slice(0, 13) + "*";
    return v;
  }
  if (v && typeof v === "object" && !Array.isArray(v)) {
    // M7 (etapa 4): programările și marcajele de ștergere au acum versiunea „v” (număr întreg pozitiv);
    // versiunea veche nu o are. O valoare greșită rămâne în comparație și apare ca diferență.
    const keys = Object.keys(v).filter((k) => !DECIDED.has(k) && !(k === "v" && ("id" in v || "t" in v) && Number.isInteger(v.v) && v.v > 0));
    return Object.fromEntries(keys.sort().map((k) => [k, accepted(v[k], k)]));
  }
  if (Array.isArray(v)) return v.map((e) => accepted(e, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, accepted(v[k], k)]));
  return v;
}
function diffs(a, b, p, out) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  if (a && b && typeof a == "object" && typeof b == "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffs(a[k], b[k], `${p}.${k}`, out);
    return;
  }
  out.push(`${p}: acum=${JSON.stringify(a)?.slice(0, 200)} | nou=${JSON.stringify(b)?.slice(0, 200)}`);
}
let failures = 0;
for (const f of fs.readdirSync(path.join(root, "tests/golden/stage3")).sort()) {
  const name = f.replace(/\.json$/, "");
  if (ONLY && !ONLY.split(",").some((o) => name.startsWith(o))) continue;
  const gp = path.join(OUT, f);
  if (!fs.existsSync(gp)) {
    console.log(`EȘEC  ${name}: fluxul nu a rulat`);
    failures++;
    continue;
  }
  const a = accepted(JSON.parse(fs.readFileSync(path.join(root, "tests/golden/stage3", f), "utf8")));
  const b = accepted(JSON.parse(fs.readFileSync(gp, "utf8")));
  const out = [];
  diffs(a, b, name, out);
  if (out.length) {
    failures++;
    console.log(`EȘEC  ${name}: ${out.length} diferențe\n  ${out.slice(0, 12).join("\n  ")}`);
  } else console.log(`ok    ${name}`);
}
fs.rmSync(OUT, { recursive: true, force: true });
console.log(failures ? `${failures} fluxuri diferă` : "toate fluxurile sunt identice");
process.exit(failures ? 1 : 0);
