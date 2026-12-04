// Goldens for the dose-step logic (oracle component Z$): editing a dose line, the planned
// cumulative projection, and the generate-sheet checks + sheet data. The closures are copied
// verbatim into the harness (build-harness.mjs: doseEdit, plannedCumulative, generateSheet).
//   node tests/oracle/gen-golden-dosestep.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, writeJson } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const sched = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/scheduler/scheduler-functions.json"), "utf8")).inputs;
const app = await openApp(path.join(dir, ".cache/harness.html"));
await app.page.waitForFunction(() => !!window.__oracle || !!window.__oracleError);
const out = await app.page.evaluate((sched) => {
  const O = window.__oracle;
  if (window.__oracleError) throw new Error(window.__oracleError);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const m = (k, d, o) => O._e.t(k, { defaultValue: d, ...(o || {}) });
  const mkYt = (log) => ({ error: (x) => log.push(["error", x]), warning: (x) => log.push(["warning", x]), success: (x) => log.push(["success", x]) });
  const reg = (id) => O.Ln.flatMap((g) => g.regimens).find((r) => r.id === id);
  const RIDS = ["ac-t-neoadj", "gu-101", "docetaxel-met", "carboplatin-paclitaxel-met", "breast-tcph-adj", "00280a", "nccn-osimertinib", "gi-colorectal-003"];
  const PTS = [
    { bsa: 1.98, w: 80, a: 60, c: 88.89 },
    { bsa: 2.4, w: 120, a: 50, c: 150 },
    { bsa: 1.62, w: 60, a: 80, c: 18.13 },
    { bsa: 1.8, w: 70, a: 60, c: 0 },
  ];
  // 1. editing a dose line
  const edits = [];
  for (const rid of RIDS) for (const pt of PTS.slice(0, 2)) {
    const X = O.drugs(reg(rid), pt.bsa, pt.w, pt.a, pt.c, {}, 1);
    X.forEach((L, idx) => {
      const c = L.calculatedDose;
      const vals = {
        finalDose: ["", "abc", "0", "12,5", String(c * 0.8), String(c * 1.1), String(c * 1.11), String(c * 1.5), String(Math.round(c * 1.2 * 10) / 10)],
        reductionPercentage: ["", "20", "-10", "100", "x", "12.5", "33.33"],
        solvent: ["Glucoză 5%"], notes: ["notă"], administrationDuration: ["2 ore"], unknownField: ["x"],
      };
      for (const [field, vs] of Object.entries(vals)) for (const v of vs) {
        const log = [];
        const res = O.doseEdit(clone(X), idx, field, v, mkYt(log), m);
        edits.push({ regimen: rid, pt, index: idx, field, value: v, line: res[idx], messages: log.map((x) => x[0] + ": " + x[1]) });
      }
    });
  }
  // 2. planned cumulative projection
  const ctx = { appts: sched.appts, sheets: sched.sheets, limits: sched.limits, prior: sched.prior };
  const F = () => clone(ctx);
  const planned = [];
  const patients = [{ fullName: "Popescu Ion", cnp: "1960515400012" }, { fullName: "Popescu Ion" }, { fullName: "Popescu  ion", cnp: "196-0515-400012" }, { fullName: "" }, null, { fullName: "Stan Elena" }, { fullName: "Nou Pacient", cnp: "2851231123454" }];
  for (const rid of RIDS) for (const pt of PTS) for (const d of patients) for (const I of [1, 2, "2"]) for (const p of [pt.bsa, 0]) {
    const X = O.drugs(reg(rid), p, pt.w, pt.a, pt.c, {}, 1);
    planned.push({ regimen: rid, pt, d, I, p, out: O.plannedCumulative(d, p, X, I, reg(rid), F) });
  }
  // edited lines (finalDose changed) and pending lines
  for (const rid of ["ac-t-neoadj", "gu-101", "docetaxel-met"]) {
    const X = O.drugs(reg(rid), 1.98, 80, 60, 88.89, {}, 1).map((L) => ({ ...L, finalDose: Math.round(L.finalDose * 0.8 * 10) / 10 }));
    planned.push({ regimen: rid, edited: true, d: patients[0], I: 3, p: 1.98, out: O.plannedCumulative(patients[0], 1.98, X, 3, reg(rid), F) });
  }
  // 3. generate-sheet checks and data
  const baseD = {
    firstName: "Ion", lastName: "Popescu", fullName: "Popescu Ion", cnp: "1960515400012", foNumber: "F-9", cycleNumber: 2,
    treatmentDate: "2026-12-04", nextCycleDate: "2026-12-25", weight: "80", height: "178", age: "60", sex: "male", creatinine: "1",
    weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", bsa: 1.98, creatinineClearance: 88.89, bsaCapEnabled: false,
  };
  const prem = [
    { name: "Difenhidramină", category: "antihistamine" }, { name: "Famotidină", category: "h2_blocker" }, { name: "Protecție gastrică X", category: "other" },
    { name: "Dexametazonă", category: "corticosteroid" }, { name: "Dexametazonă protect", category: "corticosteroid" }, { name: "Anti-ALLERGIC", category: "x" },
    { name: "Gastroprotector", category: "x" }, { name: "Altceva", category: undefined },
  ];
  const supp = { selectedAntiemetics: [{ name: "Ondansetron", dosage: "8", unit: "mg" }], selectedPremedications: prem, groupedPremedications: { groups: [{ id: "g1", medications: [{ name: "Ondansetron" }], solvent: "Ser fiziologic 0.9% 100ml" }], individual: [] } };
  const gen = [];
  const run = (label, o) => {
    const log = [], confirms = [], sheets = [];
    const t = reg(o.rid || "ac-t-neoadj");
    const X = o.X !== undefined ? o.X : O.drugs(t, 1.98, 80, 60, 88.89, o.choices || {}, 1);
    const ee = o.ee !== undefined ? o.ee : X;
    const win = { confirm: (msg) => { confirms.push(msg); return o.confirm !== false; } };
    O.generateSheet(o.d === undefined ? clone(baseD) : o.d, X, !!o.K, ee, o.p ?? 1.98, o.n ?? 80, o.s ?? 88.89, t, { supportiveData: o.supp === undefined ? supp : o.supp }, o.i ?? "60", o.r ?? "178", o.a ?? "male", (V) => sheets.push(V), m, mkYt(log), win);
    gen.push({ label, input: { ...o, X: undefined, ee: o.ee === undefined ? undefined : "custom", t: t.id, Xlen: X.length }, eeLines: o.ee === undefined ? undefined : ee, X: o.X === undefined ? undefined : X, messages: log.map((x) => x[0] + ": " + x[1]), confirms, sheet: sheets[0] ?? null });
  };
  const X0 = O.drugs(reg("ac-t-neoadj"), 1.98, 80, 60, 88.89, {}, 1);
  run("ok", {});
  run("no patient", { d: null });
  run("no cnp", { d: { ...baseD, cnp: "" } });
  run("no name", { d: { ...baseD, fullName: "" } });
  run("no calculations", { X: [] });
  run("pending choice", { rid: "docetaxel-met" });
  run("choice made", { rid: "docetaxel-met", choices: { "docetaxel-met|0": 75 } });
  run("stale", { K: true });
  run("invalid patient", { d: { ...baseD, weight: "abc" } });
  run("missing dose", { ee: X0.map((L, i) => (i === 1 ? { ...L, finalDose: 0 } : L)) });
  run("deselected zero ok", { ee: X0.map((L, i) => (i === 1 ? { ...L, finalDose: 0, selected: false } : L)) });
  run("over limit confirmed", { ee: X0.map((L, i) => (i === 0 ? { ...L, finalDose: L.finalDose * 1.5 } : L)) });
  run("over limit cancelled", { ee: X0.map((L, i) => (i === 0 ? { ...L, finalDose: L.finalDose * 1.5 } : L)), confirm: false });
  run("ee null", { ee: null });
  run("no supportive data", { supp: null });
  run("bsa cap", { d: { ...baseD, bsaCapEnabled: true }, p: 2 });
  run("edited lines", { ee: X0.map((L) => ({ ...L, finalDose: Math.round(L.finalDose * 0.9 * 10) / 10, selectedSolventType: "Glucoză 5%", administrationDuration: "" })) });
  for (const rid of ["carboplatin-paclitaxel-met", "gi-colorectal-003", "nccn-osimertinib", "00280a", "gu-101", "breast-tcph-adj"]) run("ok " + rid, { rid, choices: { "breast-tcph-adj|1": 8, "breast-tcph-adj|2": 840 } });
  run("crcl unknown carboplatin", { rid: "carboplatin-paclitaxel-met", s: 0, X: O.drugs(reg("carboplatin-paclitaxel-met"), 1.98, 80, 60, 0, {}, 1) });
  return { edits, planned, gen };
}, sched);
writeJson(path.join(root, "tests/golden/engine/dose-step.json"), out);
if (app.errors.length) throw new Error(app.errors.join("\n"));
await app.close();
console.log("edits", out.edits.length, "planned", out.planned.length, "generate", out.gen.length);
