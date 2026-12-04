// One-time extraction of reference data from the oracle into src/core/data/*.json (original key order).
// After extraction these JSON files are the editable source of truth; tests check they still equal
// the oracle's data (tests/golden/engine/reference-data.json), except documented changes.
//   node tests/oracle/extract-core-data.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const OUT = path.join(root, "src/core/data");
const app = await openApp(path.join(dir, ".cache/harness.html"));
await app.page.waitForFunction(() => !!window.__oracle);
const d = await app.page.evaluate(() => {
  const O = window.__oracle;
  const ro = O._e.getResourceBundle("ro", "common") || O._e.getResourceBundle("ro", "translation");
  return {
    regimens: O.Ln,
    limits: O.Yf,
    cumulative: O.$0,
    renalLow: O.__ocRenalLow,
    validationLimits: O.It,
    supportive: JSON.parse(JSON.stringify(O.jx)),
    supportiveNameMap: O.YU,
    pevSolvents: O.QU,
    toxicity: O.b_,
    treatment: {
      baseAnalyses: O.Oa, immunoAnalyses: O.V0, analysesByTreatment: O.fh, markersBySubtype: O.w7,
      immunotherapyPattern: O.g7.source, her2DrugPattern: O.y7.source, her2AntibodyPattern: O.v7.source, anthracyclinePattern: O.b7.source,
    },
    validationMessages: ro && ro.validation,
    namespaces: Object.keys(O._e.store.data.ro || {}),
  };
});
await app.close();
const w = (f, v) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 2) + "\n");
w("regimens.json", d.regimens);
w("drug-limits.json", d.limits);
w("cumulative-drugs.json", d.cumulative);
w("validation-limits.json", d.validationLimits);
w("supportive-catalog.json", d.supportive);
w("supportive-name-map.json", d.supportiveNameMap);
w("pev-solvents.json", d.pevSolvents);
w("toxicity-items.json", d.toxicity.map(([key, label]) => ({ key, label })));
w("treatment-catalog.json", d.treatment);
w("validation-messages.ro.json", d.validationMessages);
console.log("namespaces", d.namespaces, "validation keys", d.validationMessages && Object.keys(d.validationMessages).length);
