// Etapa 4: fluxurile seifului (tests/oracle/gen-golden-stage4.mjs) rulate pe aplicația nouă și
// comparate cu versiunea actuală (tests/golden/stage4). Diferența decisă: M1 (V5) – formularul se
// reia după blocare; rezultatul așteptat e scris explicit mai jos.
//   node tests/app/stage4-compare.mjs [dist-single/oncologie.html] [V1,V5]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv[3] || "";
const OUT = fs.mkdtempSync("/tmp/s4new-");
execFileSync("node", [path.join(root, "tests/oracle/gen-golden-stage4.mjs")], { env: { ...process.env, TARGET: FILE, OUT, ONLY }, stdio: "inherit" });

/** M1 (etapa 4): ce trebuie să arate aplicația nouă în V5, în locul formularului gol de acum. */
const DECIDED = {
  V5_form_after_lock: (g) => ({
    ...g,
    after1min: { lastName: "Ionescu", recoveryDialog: false, weight: "64" },
    after6min: { lastName: "Ionescu", recoveryDialog: false },
  }),
};
// Chei fără date, scoase deja prin decizii anterioare (ETAPA-2A.md: D5 – limba; pdfOrientation – pasul 6).
const DROPPED_KEYS = new Set(["i18nextLng", "pdfOrientation"]);

function diffs(a, b, p, out) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  if (a && b && typeof a == "object" && typeof b == "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffs(a[k], b[k], `${p}.${k}`, out);
    return;
  }
  out.push(`${p}: acum=${JSON.stringify(a)?.slice(0, 200)} | nou=${JSON.stringify(b)?.slice(0, 200)}`);
}
let failures = 0;
for (const f of fs.readdirSync(path.join(root, "tests/golden/stage4")).sort()) {
  const name = f.replace(/\.json$/, "");
  if (ONLY && !ONLY.split(",").some((o) => name.startsWith(o))) continue;
  const gp = path.join(OUT, f);
  if (!fs.existsSync(gp)) {
    console.log(`EȘEC  ${name}: fluxul nu a rulat`);
    failures++;
    continue;
  }
  let a = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/stage4", f), "utf8"));
  if (DECIDED[name]) a = DECIDED[name](a);
  const b = JSON.parse(fs.readFileSync(gp, "utf8"));
  if (a.rawKeys) a.rawKeys = a.rawKeys.filter((k) => !DROPPED_KEYS.has(k));
  const out = [];
  diffs(a, b, name, out);
  if (out.length) {
    failures++;
    console.log(`EȘEC  ${name}: ${out.length} diferențe\n  ${out.slice(0, 12).join("\n  ")}`);
  } else console.log(`ok    ${name}${DECIDED[name] ? " (cu diferența decisă)" : ""}`);
}
fs.rmSync(OUT, { recursive: true, force: true });
console.log(failures ? `${failures} fluxuri diferă` : "toate fluxurile sunt identice");
process.exit(failures ? 1 : 0);
