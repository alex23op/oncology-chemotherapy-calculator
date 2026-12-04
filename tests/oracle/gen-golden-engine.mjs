// Generates the calculator-engine golden files from the oracle harness.
//   node tests/oracle/gen-golden-engine.mjs
// Output: tests/golden/engine/*.json (see tests/golden/README.md).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, writeJson } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const HARNESS = path.join(dir, ".cache/harness.html");
const OUT = path.join(root, "tests/golden/engine");
const patients = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/inputs/patients.json"), "utf8"));

const app = await openApp(HARNESS);
const { page } = app;
await page.waitForFunction(() => !!window.__oracle || !!window.__oracleError, null, { timeout: 30000 });
const err = await page.evaluate(() => window.__oracleError);
if (err) throw new Error(err);

// 1. Reference data (regimens, limits, cumulative drug table, renal thresholds, validation limits).
const ref = await page.evaluate(() => {
  const O = window.__oracle;
  // Supportive-care catalog (Romanian names, categories, doses, timing, "de verificat" flags); icons are components and are dropped.
  const supportive = JSON.parse(JSON.stringify(O.jx));
  return {
    regimens: O.Ln, limits: O.Yf, cumulativeDrugs: O.$0, renalLow: O.__ocRenalLow, validationLimits: O.It,
    supportiveCatalog: supportive, supportiveNameMapRoEn: O.YU, pevSolventOptions: O.QU, toxicityItems: O.b_,
  };
});
writeJson(path.join(OUT, "reference-data.json"), ref);

// 2. Per-patient dose pipeline over every regimen.
for (const pt of patients) {
  const res = await page.evaluate((pt) => {
    const O = window.__oracle;
    const has = (v) => v !== null && v !== undefined && v !== "";
    const bsa = O.bsa(pt.weight, pt.height, "kg", "cm");
    const crcl = has(pt.age) && has(pt.weight) && has(pt.creatinine) && has(pt.sex)
      ? O.crcl(pt.age, pt.weight, pt.creatinine, pt.sex, "kg", "mg/dL") : 0;
    const p = pt.bsaCap ? Math.min(bsa, 2) : bsa;
    const validation = O.a9({
      weight: String(pt.weight), height: String(pt.height), age: String(pt.age),
      creatinine: has(pt.creatinine) ? String(pt.creatinine) : "", weightUnit: "kg", heightUnit: "cm",
      creatinineUnit: "mg/dL", bsa, creatinineClearance: crcl,
    });
    const pick = (G) => ({
      name: G.drug.name, dosage: G.drug.dosage, unit: G.drug.unit, route: G.drug.route,
      calculatedDose: G.calculatedDose, finalDose: G.finalDose, reductionPercentage: G.reductionPercentage,
      doseAlert: G.doseAlert, adjustments: G.adjustments, pendingChoice: G.pendingChoice, choiceSpec: G.choiceSpec,
      originalDosage: G.originalDosage, selectedSolventType: G.selectedSolventType, selectedVolume: G.selectedVolume,
      solvent: G.solvent, administrationDuration: G.administrationDuration,
    });
    const out = [];
    for (const group of O.Ln) for (const t of group.regimens) {
      const cx = { bsa: p, weight: pt.weight, crcl, schedule: t.schedule };
      const base = O.drugs(t, p, pt.weight, pt.age, crcl, {}, 1);
      const hasChoice = base.some((G) => G.choiceSpec);
      const hasLoading = base.some((G) => G.choiceSpec && G.choiceSpec.kind === "loading");
      const scenarios = [{ id: "c1-none", cycle: 1, H: {} }];
      if (hasChoice) {
        for (const k of [0, 1]) {
          const H = {};
          base.forEach((G, i) => { if (G.choiceSpec) H[`${t.id}|${i}`] = G.choiceSpec.options[k].value; });
          scenarios.push({ id: `c1-opt${k}`, cycle: 1, H });
          if (hasLoading) scenarios.push({ id: `c2-opt${k}`, cycle: 2, H });
        }
        // mixed: different options for different choice drugs (only when there are 2+ choice drugs)
        const idx = base.map((G, i) => (G.choiceSpec ? i : -1)).filter((i) => i >= 0);
        if (idx.length > 1) {
          const Hm = {};
          idx.forEach((i, k) => { Hm[`${t.id}|${i}`] = base[i].choiceSpec.options[k % 2].value; });
          scenarios.push({ id: "c1-mixed", cycle: 1, H: Hm });
        }
        // an invalid choice (outside range / not an option) must stay pending
        const Hbad = {};
        base.forEach((G, i) => { if (G.choiceSpec) Hbad[`${t.id}|${i}`] = 99999; });
        scenarios.push({ id: "c1-invalid", cycle: 1, H: Hbad });
      }
      if (hasLoading) scenarios.push({ id: "c2-none", cycle: 2, H: {} });
      for (const sc of scenarios) {
        const items = O.drugs(t, p, pt.weight, pt.age, crcl, sc.H, sc.cycle);
        const drugs = items.map((G) => {
          const r = pick(G);
          r.checks = O.__ocChecks(G, cx);
          r.notes = O.__ocNotes(G, cx);
          r.finalAlert = O.__ocFinalAlert(G, cx);
          if (G.finalDose > 0) {
            r.edited = [1.25, 0.8, 1.1].map((f) => {
              const fd = Math.round(G.calculatedDose * f * 10) / 10;
              const E = { ...G, finalDose: fd };
              return { factor: f, finalDose: fd, checks: O.__ocChecks(E, cx), notes: O.__ocNotes(E, cx), finalAlert: O.__ocFinalAlert(E, cx) };
            });
          }
          const vols = G.drug.availableVolumes;
          if (Array.isArray(vols) && vols.length > 1) {
            r.volumes = vols.map((v) => ({ volume: v, checks: O.__ocChecks({ ...G, selectedVolume: v }, cx) }));
          }
          return r;
        });
        out.push({
          group: group.id, regimen: t.id, scenario: sc.id, choices: sc.H,
          drugs,
          gate: {
            missingDose: items.filter((q) => q.selected !== false && !(Number(q.finalDose) > 0)).map((q) => q.drug.name),
            overLimit: items.filter((q) => O.__ocFinalAlert(q, cx)).map((q) => q.drug.name),
            pending: items.filter((q) => q.pendingChoice).map((q) => q.drug.name),
          },
        });
      }
    }
    return { patient: pt, bsa, crcl, effectiveBsa: p, validation, cases: out };
  }, pt);
  writeJson(path.join(OUT, `${pt.id}.json`), res);
  console.log(pt.id, "bsa", res.bsa, "crcl", res.crcl, "cases", res.cases.length);
}

// 3. Patient-level functions: BSA / CrCl over units, validation, CNP, name helpers.
const misc = await page.evaluate(() => {
  const O = window.__oracle;
  const bsa = [];
  for (const [w, h, wu, hu] of [[0.0001, 0.0001, "kg", "cm"], [1, 1, "kg", "cm"], [3, 40, "kg", "cm"], [300, 250, "kg", "cm"], [500, 250, "kg", "cm"], [60, 160.5, "kg", "cm"], [65.5, 165, "kg", "cm"], [65, 165, "kg", "cm"], [143.3, 65, "lbs", "inches"], [0, 165, "kg", "cm"], [65, 0, "kg", "cm"], [5, 50, "kg", "cm"], [400, 250, "kg", "cm"], [1, 50, "kg", "cm"], [65, 165, "lbs", "cm"], [-3, 160, "kg", "cm"]])
    bsa.push({ args: [w, h, wu, hu], out: O.bsa(w, h, wu, hu) });
  const crcl = [];
  for (const a of [[140, 70, 1, "male", "kg", "mg/dL"], [141, 70, 1, "male", "kg", "mg/dL"], [20, 200, 0.2, "male", "kg", "mg/dL"], [55, 65, 0.8, "male", "kg", "mg/dL"], [55, 65, 0.8, "other", "kg", "mg/dL"], [55, 65, 70.72, "female", "kg", "μmol/L"], [-5, 65, 0.8, "female", "kg", "mg/dL"], [55, 65, 0.8, "female", "kg", "mg/dL"], [60, 80, 1, "male", "kg", "mg/dL"], [60, 80, 88.4, "male", "kg", "μmol/L"], [60, 176.4, 1, "male", "lbs", "mg/dL"], [20, 150, 0.1, "male", "kg", "mg/dL"], [139, 80, 1, "male", "kg", "mg/dL"], [150, 80, 1, "male", "kg", "mg/dL"], [60, 80, 0, "male", "kg", "mg/dL"], [60, 80, 1, "", "kg", "mg/dL"]])
    crcl.push({ args: a, out: O.crcl(...a) });
  const validation = [];
  const vcases = [
    {}, { weight: "abc" }, { weight: "0.5" }, { weight: "600" }, { weight: "8" }, { weight: "160" }, { weight: "352", weightUnit: "lbs" },
    { height: "17" }, { height: "300" }, { height: "x" }, { height: "100", heightUnit: "inches" },
    { age: "-1" }, { age: "130" }, { age: "10" }, { age: "80" }, { age: "z" },
    { bsa: 0.4 }, { bsa: 3.6 }, { creatinineClearance: 4 }, { creatinineClearance: 25 }, { creatinineClearance: 45 }, { creatinineClearance: 90 },
    { creatinine: "0.05" }, { creatinine: "20" }, { creatinine: "1500", creatinineUnit: "μmol/L" }, { creatinine: "q" },
    // boundaries (each side of every threshold)
    ...["0.99", "1", "9.99", "10", "150", "150.01", "500", "500.01"].map((w) => ({ weight: w })),
    ...["2.2", "2.21"].map((w) => ({ weight: w, weightUnit: "lbs" })),
    ...["49.99", "50", "250", "250.01"].map((h) => ({ height: h })),
    ...["19.68", "19.69", "98.42", "98.43"].map((h) => ({ height: h, heightUnit: "inches" })),
    ...["-0.01", "0", "17.99", "18", "75", "75.01", "120", "120.01"].map((a) => ({ age: a })),
    ...[0.49, 0.5, 3.5, 3.51].map((b) => ({ bsa: b })),
    ...[4.99, 5, 29.99, 30, 59.99, 60].map((c) => ({ creatinineClearance: c })),
    ...["0.09", "0.1", "15", "15.01"].map((c) => ({ creatinine: c })),
    ...["8.8", "8.9", "1326", "1327"].map((c) => ({ creatinine: c, creatinineUnit: "μmol/L" })),
    { weight: "70", height: "170", age: "80", creatinine: "1.2", bsa: 1.8, creatinineClearance: 45 },
  ];
  for (const c of vcases) validation.push({ input: c, out: O.a9(c), valid: O.__ocValid(c) });
  // CNP: generate valid numbers (checksum computed with the oracle's own rule) and corrupt them.
  const W = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];
  const ck = (s12) => { const e = W.reduce((n, r, i) => n + r * Number(s12[i]), 0) % 11; return e === 10 ? 1 : e; };
  const mk = (s12) => s12 + ck(s12);
  const cnps = [
    mk("196051540001"), mk("285123112345"), mk("500022900011"), mk("600022900011"), mk("700022952001"), mk("800022952001"), mk("900022946001"),
    mk("319990101001"), mk("419990101001"), mk("100022940001"), mk("196022940001"), mk("196051500001"), mk("196051547001"),
    mk("196051551001"), mk("196051552001"), mk("196051553001"), mk("196131540001"), mk("196000040001"), mk("196043140001"),
    "1960515400010", "0960515400013", "196051540001", "19605154000123", "1960-515-40001x", "", "abc",
  ];
  const cnp = cnps.map((c) => ({ input: c, sanitized: O.JA(c), out: O.ch(c), message: O.ch(c).isValid ? null : O.px(O.ch(c).reason) }));
  const names = ["  Popescu   Ion ", "<b>Ion</b>", "javascript:alert(1)", "Ana-Maria onclick=x", "Ștefan Țăranu", ""].map((s) => ({ input: s, o9: O.o9(s), s9: O.s9(s) }));
  const full = [["Ion", "Popescu"], ["", "Popescu"], ["Ion", ""], ["  Ana Maria ", " Ionescu "]].map(([f, l]) => ({ first: f, last: l, out: O.Wf(f, l) }));
  const who = [{ cnp: "1960515400010", fullName: "X" }, { cnp: "", fullName: "Popescu  Ion" }, { fullName: "Ștefan Țăranu" }, null].map((d) => ({ input: d, out: O.__ocWho(d) }));
  const nd = [[70, "kg"], [154.3, "lbs"], [0, "kg"]].map(([v, u]) => ({ input: [v, u], out: O.nd(v, u) }));
  return { bsa, crcl, validation, cnp, names, full, who, nd };
});
writeJson(path.join(OUT, "patient-functions.json"), misc);

// 4. Limits (R$) across values / schedules, renal function H$ / __ocRenal, schedule parser + catalog.
const limits = await page.evaluate(() => {
  const O = window.__oracle;
  const out = [];
  for (const name of Object.keys(O.Yf)) {
    const lim = O.Yf[name];
    const mp = lim.maxPerCycle;
    const cands = typeof mp === "number" ? [mp] : Object.values(mp || {});
    const vals = [...new Set(cands.flatMap((x) => [x * 0.5, x, x + 0.01, x * 1.5]))];
    for (const v of vals)
      for (const sched of ["", "Every 3 weeks", "weekly", "q3w", "q14d", "Weekly x3 then 1 week off"])
        for (const D of [undefined, { administrationDuration: "46 hours" }, { administrationDuration: "bolus" }, { notes: "continuous infusion" }, { day: "Days 1-4" }, { unit: "mg/m²/day" }])
          out.push({ name, value: v, schedule: sched, D: D || null, out: O.R$(name, v, sched, D) });
  }
  const renal = [];
  for (const name of [...Object.keys(O.Yf), "Pembrolizumab", "Trastuzumab deruxtecan", "Etoposide", "Methotrexate", "Bleomycin", "Olaparib"])
    for (const cr of [0, 10, 25, 29.9, 30, 35, 39.9, 40, 44.9, 45, 49.9, 50, 55, 59.9, 60, 90])
      for (const dose of [0, 100]) {
        const drug = { name, unit: "mg/m²", dosage: "100" };
        const h = O.H$(dose, cr, drug);
        renal.push({ name, crcl: cr, dose, H: h, renalNotes: O.__ocRenal(drug, cr, dose, h) });
      }
  const schedules = [];
  const seen = new Set();
  for (const g of O.Ln) for (const r of g.regimens) schedules.push({ regimen: r.id, schedule: r.schedule, cycleLength: r.cycleLength, out: O.tb(r) });
  for (const s of ["", "q21d", "q 3 w", "every 2 weeks", "every 14 days", "21-day cycle", "14 days on, 7 days off", "2 weeks on / 1 week off", "Weekly", "weekly continuous", "Daily", "Day 1 every 28 days", "x", null])
    schedules.push({ schedule: s, out: (() => { try { return O.tb({ schedule: s }); } catch (e) { return { error: String(e) }; } })() });
  let catalog;
  try { catalog = O.AT(O.Ln); } catch (e) { catalog = { error: String(e) }; }
  return { limits: out, renal, schedules, catalog };
});
writeJson(path.join(OUT, "limits-renal-schedule-catalog.json"), limits);

// 5. Synthetic boundary cases for choices and final-dose checks (values not present in the regimen data).
const synth = await page.evaluate(() => {
  const O = window.__oracle;
  const dosages = ["75-75", "100-75", "100–75", "75-100", " 75 - 100 ", "4,5-6", "4.5-6", "8 loading, then 6", "8 mg/kg loading then 6", "8mg loading,then 6", "8/6", "6/6", "8 / 6", "AUC5", "75", "", null, "1-2-3", "loading 8 then 6"];
  const choice = dosages.flatMap((d) => [1, 2, 0].map((cy) => ({ dosage: d, cycle: cy, out: O.Y$({ dosage: d }, cy) })));
  const specs = [O.Y$({ dosage: "75-100" }, 1), O.Y$({ dosage: "8 loading, then 6" }, 1)];
  const valid = specs.flatMap((sp) => [74.99, 75, 75.5, 100, 100.01, 8, 6, 7, 0, -1, NaN, Infinity].map((v) => ({ spec: sp, v: Number.isNaN(v) ? "NaN" : v === Infinity ? "Infinity" : v, out: O.mh(sp, v) })));
  const cx = { bsa: 2, weight: 80, crcl: 90, schedule: "Every 3 weeks" };
  const G = (o) => ({ pendingChoice: false, calculatedDose: 350, finalDose: 350, originalDosage: "175", drug: { name: "Paclitaxel", unit: "mg/m²", route: "IV", dosage: "175" }, ...o });
  const checks = [
    G({ finalDose: 600, selectedVolume: 500 }), G({ finalDose: 600.01, selectedVolume: 500 }), G({ finalDose: 599.9, selectedVolume: 500 }),
    G({ finalDose: 350, selectedVolume: 0 }), G({ finalDose: 350, selectedVolume: undefined, volume: 250 }),
    G({ finalDose: 350.01 }), G({ finalDose: 350 }), G({ finalDose: 349.99 }), G({ finalDose: 351, doseAlert: { isExceeded: true }, calculatedDose: 351 }),
    G({ finalDose: 351.04, doseAlert: { isExceeded: true }, calculatedDose: 351 }), G({ finalDose: 351.06, doseAlert: { isExceeded: true }, calculatedDose: 351 }),
    G({ pendingChoice: true, finalDose: 999 }), G({ finalDose: 0 }), G({ finalDose: "abc" }),
    { finalDose: 300.05, originalDosage: "300", drug: { name: "Olaparib", unit: "mg", route: "PO", dosage: "300" } },
    { finalDose: 300.06, originalDosage: "300", drug: { name: "Olaparib", unit: "mg", route: "PO", dosage: "300" } },
    { finalDose: 300.04, originalDosage: "300", drug: { name: "Olaparib", unit: "mg", route: "oral", dosage: "300" } },
    { finalDose: 250, originalDosage: "300,5", drug: { name: "X", unit: "mg", route: "p.o.", dosage: "300" } },
    { finalDose: 250, drug: { name: "X", unit: "mg", route: "IV/PO", dosage: "300" } },
    { finalDose: 250, drug: { name: "X", unit: "mg/m²", route: "PO", dosage: "300" } },
    { finalDose: 8.1 * 80, drug: { name: "Trastuzumab", unit: "mg/kg", dosage: "8" } },
    { finalDose: 7.1 * (90 + 25), drug: { name: "Carboplatin", unit: "AUC", dosage: "AUC7" } },
    { finalDose: 2.01, drug: { name: "Vincristine", unit: "mg", dosage: "1.4" } },
  ];
  const ctxs = [cx, { ...cx, bsa: 0 }, { ...cx, weight: 0 }, { ...cx, crcl: 0 }, { ...cx, crcl: 200 }, { ...cx, schedule: "weekly" }, null];
  const checkOut = checks.flatMap((g) => ctxs.map((c) => ({ G: g, cx: c, checks: O.__ocChecks(g, c), finalAlert: O.__ocFinalAlert(g, c), notes: O.__ocNotes(g, c) })));
  return { choice, valid, checks: checkOut };
});
writeJson(path.join(OUT, "synthetic-boundaries.json"), synth);

if (app.errors.length) throw new Error("page errors:\n" + app.errors.join("\n"));
await app.close();
console.log("done");
