// Targeted boundary cases found by the mutation check (tests/oracle/mutants.mjs): inputs where a
// one-character change in src/core would otherwise go unnoticed. Outputs come from the oracle.
//   node tests/oracle/gen-golden-targeted.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, writeJson } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const app = await openApp(path.join(dir, ".cache/harness.html"));
await app.page.waitForFunction(() => !!window.__oracle || !!window.__oracleError);
const out = await app.page.evaluate(() => {
  const O = window.__oracle;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const m = (k, d, o) => O._e.t(k, { defaultValue: d, ...(o || {}) });
  // 1. oral fixed dose: |final − protocol| exactly 0.05 (0.1 − 0.05 is exactly the double 0.05)
  const oral = [
    { finalDose: 0.1, originalDosage: "0.05", drug: { name: "X", unit: "mg", route: "PO", dosage: "0.05" } },
    { finalDose: 0.15, originalDosage: "0.1", drug: { name: "X", unit: "mg", route: "PO", dosage: "0.1" } },
  ].map((G) => ({ G, checks: O.__ocChecks(G, null) }));
  // 2. edited final dose vs calculated, exactly 0.05 apart, over the limit
  const cx = { bsa: 2, weight: 0.001, crcl: 90, schedule: "" };
  const near = [
    { finalDose: 0.1, calculatedDose: 0.05, doseAlert: { isExceeded: true }, drug: { name: "Bevacizumab", unit: "mg/kg", dosage: "15" } },
    { finalDose: 0.1, calculatedDose: 0.06, doseAlert: { isExceeded: true }, drug: { name: "Bevacizumab", unit: "mg/kg", dosage: "15" } },
    { finalDose: 0.1, calculatedDose: 0.04, doseAlert: { isExceeded: true }, drug: { name: "Bevacizumab", unit: "mg/kg", dosage: "15" } },
  ].map((G) => ({ G, cx, checks: O.__ocChecks(G, cx) }));
  // 3. dose choice equal to 0 with a range starting at 0
  const zero = [{ kind: "range", min: 0, max: 5, options: [{ id: "lower", value: 0 }, { id: "upper", value: 5 }] }].flatMap((sp) =>
    [0, -0, 5, 2.5].map((v) => ({ spec: sp, v, out: O.mh(sp, v) })),
  );
  // 4. cumulative: total exactly at the limit; override present but undefined; Caelyx; AUC line
  const sheet = (id, drugs, o = {}) => ({ id, savedAt: 1, fullName: "Popescu Ion", cnp: "1960515400012", cycle: 1, regimenId: "r", regimenName: "R", bsa: 2, apptId: "a-" + id, drugs, ...o });
  const appt = (id, o = {}) => ({ id, cod: "Popescu Ion", tip: "Cură", dur: 60, da: "2026-11-01", ti: "08:00", st: "efectuat", cn: 1, ...o });
  const ctxs = [
    { appts: [], sheets: [], limits: { Doxorubicin: 400 }, prior: { "popescu ion": { Doxorubicin: 400 } } },
    { appts: [], sheets: [], limits: { Doxorubicin: 400 }, prior: { "popescu ion": { Doxorubicin: 399.99 } } },
    { appts: [appt("a-1")], sheets: [sheet("1", [{ name: "Doxorubicin", dose: 800, unit: "mg" }])], limits: {}, prior: { "popescu ion": { Doxorubicin: 150 } } },
    { appts: [appt("a-1")], sheets: [sheet("1", [{ name: "Caelyx (doxorubicin liposomal)", dose: 80, unit: "mg" }, { name: "Caelyx doxorubicin", dose: 80, unit: "mg" }])], limits: {}, prior: {} },
  ];
  const cum = ctxs.map((c) => ({ ctx: c, out: O.j$(clone(c), "Popescu Ion", {}) }));
  const limitUndef = ["Doxorubicin", "Epirubicin", "Bleomycin"].map((k) => ({ key: k, out: O.L$(k, { [k]: undefined }) }));
  const keys = ["Caelyx", "Caelyx (doxorubicin)", "caelyx doxorubicin hcl", "Doxil doxorubicin", "Pegylated doxorubicin", "doxorubicin"].map((n) => ({ name: n, out: O.C_(n) }));
  // 5. saving a sheet when the list is full (500): the new sheet must stay
  const full = Array.from({ length: 500 }, (_, i) => ({ id: "s" + i, fullName: "P" + i, regimenId: "r", cycle: 1 }));
  const upsertFull = [
    { list: full, s: { id: "new", fullName: "Z", regimenId: "r", cycle: 1 } },
    { list: full.slice(0, 499), s: { id: "new", fullName: "Z", regimenId: "r", cycle: 1 } },
    { list: full, s: { id: "new", fullName: "P3", regimenId: "r", cycle: 1 } },
  ].map((c) => ({ n: c.list.length, s: c.s, out: O.A$(c.list, c.s).map((x) => x.id) }));
  // 6. planned projection with a cumulative drug given as AUC
  const lines = [
    { drug: { name: "Doxorubicin", unit: "AUC", dosage: "AUC5" }, finalDose: 500, pendingChoice: false },
    { drug: { name: "Epirubicin", unit: "mg/m²", dosage: "90" }, finalDose: 180, pendingChoice: false },
  ];
  const F = () => ({ appts: [], sheets: [], limits: {}, prior: {} });
  const planned = { lines, out: O.plannedCumulative({ fullName: "Popescu Ion" }, 2, lines, 1, { id: "r" }, F) };
  // 7. generate sheet with cycleNumber missing / 0 / "3"
  const t = O.Ln.flatMap((g) => g.regimens).find((r) => r.id === "ac-t-neoadj");
  const X = O.drugs(t, 1.98, 80, 60, 88.89, {}, 1);
  const gen = [undefined, 0, "3", ""].map((cn) => {
    const d = { fullName: "Popescu Ion", cnp: "1960515400012", weight: "80", height: "178", age: "60", creatinine: "1", cycleNumber: cn };
    const sheets = [];
    O.generateSheet(d, X, false, X, 1.98, 80, 88.89, t, { supportiveData: null }, "60", "178", "male", (V) => sheets.push(V), m, { error() {}, warning() {}, success() {} }, { confirm: () => true });
    return { cycleNumber: cn === undefined ? "__undefined__" : cn, patient: sheets[0] && sheets[0].patient };
  });
  return { oral, near, zero, cum, limitUndef, keys, upsertFull, planned, gen };
});
writeJson(path.join(root, "tests/golden/engine/targeted.json"), out);
if (app.errors.length) throw new Error(app.errors.join("\n"));
await app.close();
console.log("done");
