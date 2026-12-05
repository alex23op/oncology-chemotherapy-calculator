// Extrage, octet cu octet, partea versiunii actuale (oracolul) păstrată neschimbată: seiful
// (scriptul clasic din <head>). Programatorul a fost extras aici până la etapa 3; acum e în
// src/scheduler. Rulare: node scripts/extract-legacy.mjs [oracle.html]. Scrie src/legacy/*.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const src = process.argv[2] || "tests/oracle/oncologie-oracle.html";
const s = fs.readFileSync(src, "utf8");
const out = "src/legacy";

function between(a, b, from = 0) {
  const i = s.indexOf(a, from);
  if (i < 0) throw new Error("marker not found: " + a.slice(0, 40));
  const j = s.indexOf(b, i + a.length);
  if (j < 0) throw new Error("end marker not found: " + b.slice(0, 40));
  return [s.slice(i + a.length, j), j];
}

// 1. Vault: the first classic <script> in <head>.
const [vault] = between('<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <script>', "</script>");
const files = { "vault.js": vault };
const sums = {};
for (const [f, v] of Object.entries(files)) {
  fs.writeFileSync(path.join(out, f), v);
  sums[f] = crypto.createHash("sha256").update(v).digest("hex");
  console.log(f.padEnd(26), String(v.length).padStart(8), sums[f].slice(0, 12));
}
fs.writeFileSync(path.join(out, "SHA256.json"), JSON.stringify(sums, null, 2) + "\n");
