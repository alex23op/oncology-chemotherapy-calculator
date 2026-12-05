// Riscul emetogen: nucleul nou față de versiunea actuală, pe toate cele 194 de scheme și pe
// variante cu doze modificate (pragurile de doză).
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { openApp } from "../runner.mjs";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
const entry = path.join(root, "tests/oracle/diff/.emesis-entry.ts");
fs.writeFileSync(entry, 'export * from "../../../src/core/emetogenic";\nexport { CANCER_TYPES } from "../../../src/core/data";\n');
const js = (await build({ entryPoints: [entry], bundle: true, format: "iife", globalName: "__em", write: false, loader: { ".json": "json" }, logLevel: "error" })).outputFiles[0].text;
fs.rmSync(entry);
const app = await openApp(path.join(root, "tests/oracle/.cache/harness.html"));
await app.page.waitForFunction(() => !!window.__oracle || !!window.__oracleError);
await app.page.addScriptTag({ content: js });
const r = await app.page.evaluate(() => {
  const O = window.__oracle, C = window.__em;
  let n = 0, bad = [];
  const regs = C.CANCER_TYPES.flatMap((c) => c.regimens);
  const variants = (drugs) => [drugs, drugs.map((d) => ({ ...d, dosage: String(parseFloat(d.dosage) * 2 || d.dosage) })), drugs.map((d) => ({ ...d, dosage: "1500" })), drugs.map((d) => ({ ...d, dosage: "" }))];
  for (const r of regs)
    for (const drugs of variants(r.drugs)) {
      n++;
      // câmpurile noi doar pentru afișare (baseNotes, doseThreshold) nu există în versiunea actuală;
      // restul trebuie să fie identic
      const strip = (x) => ({ ...x, drugRisks: x.drugRisks.map(({ baseNotes, doseThreshold, ...rest }) => rest) });
      const a = JSON.stringify(O.emetogenicRisk(drugs)), b = JSON.stringify(strip(C.classifyEmetogenicRisk(drugs)));
      if (a !== b && bad.length < 3) bad.push({ r: r.id, a: a.slice(0, 300), b: b.slice(0, 300) });
      else if (a !== b) bad.push(1);
    }
  const lv = JSON.stringify(O.wU) === JSON.stringify(C.RISK_LEVELS);
  return { n, bad: bad.length, ex: bad.slice(0, 3), levelsSame: lv };
});
console.log(JSON.stringify(r));
await app.close();
process.exit(r.bad || !r.levelsSame ? 1 : 0);
