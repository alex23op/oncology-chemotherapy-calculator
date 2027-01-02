// Mutation check: applies each mutant to a temporary copy of src/core and runs test:core and the
// differential test. A mutant that survives both shows a gap in the tests (or is an equivalent change).
//   node tests/oracle/mutants.mjs            (several minutes; ONLY_MUT="text1§text2" for some)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(dir, "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "onco-mut-"));
for (const p of ["src/core", "src/scheduler", "tests/golden", "tests/oracle", "tests/original", "tests/core-setup.ts", "vitest.core.config.ts", "package.json", "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json"]) fs.cpSync(path.join(repo, p), path.join(tmp, p), { recursive: true });
fs.symlinkSync(path.join(repo, "node_modules"), path.join(tmp, "node_modules"));
const root = path.join(tmp, "src/core/");
// Mutants known to be equivalent (no observable change with the current data), with the reason.
const EQUIVALENT = {
  "if (va && vb && va !== vb) return va > vb;": "only reached when va !== vb, where > and >= agree (the >= mutant); the deletion mutant is killed",
  "if (crcl < lim.renalAdjustment.crclThreshold) {": "every band's max equals or is below the threshold",
  "if (lo && crcl < lo && suggested === calculated)": "at CrCl = lo a band applies, so suggested != calculated",
  "sex <= 6 ? [2000 + yy] : [1900 + yy, 2000 + yy]": "for yy 01-99, 19yy and 20yy are both leap or both not; for 00 only 2000 is leap, so 1900 never adds a valid date",
};
const M = [
  // --- from the independent verifier of stage 1 ---
  ["dose.ts", "const GFR_CAP = 125;", "const GFR_CAP = 130;"],
  ["dose.ts", "if (crcl < lim.renalAdjustment.crclThreshold) {", "if (crcl <= lim.renalAdjustment.crclThreshold) {"],
  ["dose.ts", "return value > max", "return value >= max"],
  ["dose.ts", ': s.includes("q14d") ? "q14d" : "q3w";', ': s.includes("q14d") ? "q14d" : "weekly";'],
  ["dose.ts", "/continu|\\/day|", "/continu|"],
  ["dose.ts", "Math.abs(fd - p) > 0.05", "Math.abs(fd - p) >= 0.05"],
  ["dose.ts", "Math.abs(fd - Number(G.calculatedDose)) < 0.05", "Math.abs(fd - Number(G.calculatedDose)) <= 0.05"],
  ["dose.ts", "(fd / v).toFixed(2)", "(fd / v).toFixed(1)"],
  ["dose.ts", "G.availableVolumes?.[0] || 100", "G.availableVolumes?.[0] || 250"],
  ["dose.ts", "if (lo && crcl < lo && suggested === calculated)", "if (lo && crcl <= lo && suggested === calculated)"],
  ["dose.ts", "div = Math.min(c.crcl, GFR_CAP) + 25;", "div = c.crcl + 25;"],
  ["dose.ts", "if (u === \"AUC\") return ctx.crcl > 0 ? dose / (Math.min(ctx.crcl, GFR_CAP) + 25) : null;", "if (u === \"AUC\") return ctx.crcl > 0 ? dose / (ctx.crcl + 25) : null;"],
  ["dose.ts", "if (!(c.weight > 0)) return null;", "if (!(c.weight >= 0)) return null;"],
  ["dose.ts", "if (!(dose > 0)) dose = 0;", ""],
  ["dose.ts", "suggestedId: cycle <= 1 ?", "suggestedId: cycle < 1 ?"],
  ["dose.ts", "if (!Number.isFinite(v) || v <= 0) return false;", "if (!Number.isFinite(v) || v < 0) return false;"],
  ["dose.ts", "Math.round(suggested * 10) / 10", "Math.round(suggested)"],
  ["dose.ts", "else max = Math.max(...Object.values(mp));\n  } else", "else max = Math.min(...Object.values(mp));\n  } else"],
  ["dose.ts", 'w.join(" • ")', 'w.join(" · ")'],
  ["dose.ts", "return hi > lo", "return hi >= lo"],
  ["dose.ts", "const pending = (!!vSpec && !variant) || (!!spec && !ok);", "const pending = (!!vSpec && !variant) || (!ok && !!spec && chosen === undefined);"],
  ["dose.ts", "d.unit === \"mg/m²/day\" || d.unit === \"g/m²/day\" ? n * bsa : n;", "d.unit === \"mg/m²/day\" ? n * bsa : n;"],
  ["dose.ts", "if (calculated > 0 && suggested === 0)", "if (calculated > 0 && suggested <= 0.0001)"],
  ["patient.ts", "Math.max(0.3, Math.min(3.5, bsa))", "Math.max(0.2, Math.min(3.5, bsa))"],
  ["patient.ts", "Math.max(0.3, Math.min(3.5, bsa))", "Math.max(0.3, Math.min(3.6, bsa))"],
  ["patient.ts", "Math.max(0, Math.min(300, crcl))", "Math.max(0, Math.min(250, crcl))"],
  ["patient.ts", 'sex === "female" ? 0.85 : 1', 'sex === "female" ? 0.8 : 1'],
  ["patient.ts", "else if (kg > 150) warnings.push", "else if (kg >= 150) warnings.push"],
  ["patient.ts", "else if (r > 75) warnings.push", "else if (r >= 75) warnings.push"],
  ["patient.ts", "const UMOL_PER_MGDL = 88.4;", "const UMOL_PER_MGDL = 88.42;"],
  ["patient.ts", "county <= 46", "county <= 47"],
  ["patient.ts", "|| county === 52)", ")"],
  ["patient.ts", "return e === 10 ? 1 : e;", "return e === 10 ? 0 : e;"],
  ["patient.ts", "sex <= 6 ? [2000 + yy] : [1900 + yy, 2000 + yy]", "sex <= 6 ? [2000 + yy] : [2000 + yy]"],
  ["patient.ts", "else if (t.creatinineClearance < 30)", "else if (t.creatinineClearance <= 30)"],
  ["patient.ts", "'’.]/gu", "'.]/gu"],
  ["patient.ts", 'String(d.cnp || "").replace(/\\D/g, "")', 'String(d.cnp || "")'],
  ["cumulative.ts", "over: !!limit && total > limit", "over: !!limit && total >= limit"],
  ["cumulative.ts", "homonym: !cnp && cnps.size > 1", "homonym: !cnp && cnps.size >= 1"],
  ["cumulative.ts", "if (!k || !(d.dose > 0) || d.unit !== \"mg\") continue;", "if (!k || !(d.dose > 0)) continue;"],
  ["cumulative.ts", "if (Object.prototype.hasOwnProperty.call(overrides, key)) {", "if (overrides[key] !== undefined) {"],
  ["cumulative.ts", "(!o.excludeRegimen || s!.regimenId === o.excludeRegimen)", "true"],
  ["cumulative.ts", "if (cnp && s.cnp && s.cnp !== cnp) continue;", "if (cnp && s.cnp !== cnp) continue;"],
  ["cumulative.ts", "  if (!cnp && o.forAppt) {", "  if (false) {"],
  ["cumulative.ts", "/lipos|pegyl|caelyx|doxil/", "/lipos|pegyl|doxil/"],
  ["cumulative.ts", "pct: limit ? Math.round((total / limit) * 100) : undefined,", "pct: limit ? Math.floor((total / limit) * 100) : undefined,"],
  ["sheets.ts", ".sort((x, y) => y.savedAt - x.savedAt)[0]", ".sort((x, y) => x.savedAt - y.savedAt)[0]"],
  ["sheets.ts", "return s ? { ...s, weak: true } : null;", "return s ? { ...s } : null;"],
  ["sheets.ts", ".concat(s).slice(-max);", ".concat(s).slice(0, max);"],
  ["sheets.ts", 'replace(/\\/(m²|kg).*/, "")', 'replace(/\\/(m²).*/, "")'],
  ["sheets.ts", "now - s.savedAt < days * 864e5", "now - s.savedAt <= days * 864e5"],
  ["sheets.ts", "return !ca || !cb || ca === cb;", "return ca === cb;"],
  ["sheets.ts", "(a.pid ? s.regimenId === a.pid : !!a.prot && nameKey(s.regimenName) === nameKey(a.prot))", "(a.pid ? s.regimenId === a.pid : nameKey(s.regimenName) === nameKey(a.prot))"],
  ["sheets.ts", "if (!l || l.key !== key) last.set(day, { key, id: rec.id });", "last.set(day, { key, id: rec.id });"],
  ["catalog.ts", "return /^weekly|weekly/.test(e) && !/continuous|daily/.test(e) ? 7 : 0;", "return /^weekly|weekly/.test(e) ? 7 : 0;"],
  ["catalog.ts", 'if (labels[a.l] > 1) a.l += " #" + a.id;', ""],
  ["text.ts", ".replace(/[̀-ͯ]/g, \"\")", ""],
  ["../../tests/original/renal-rules.json", '"noRuleWarningBelow": 50', '"noRuleWarningBelow": 45'],
  ["../../tests/original/renal-rules.json", '{ "min": 30, "max": 50, "factor": 0.75 }', '{ "min": 30, "max": 50, "factor": 0.7 }'],
  ["../../tests/original/renal-rules.json", '"belowRuleRange": { "Capecitabine": 30, "Topotecan": 40 }', '"belowRuleRange": { "Capecitabine": 30, "Topotecan": 39 }'],
  ["../../tests/original/renal-rules.json", '"Pemetrexed": [{ "max": 45, "factor": 0 }]', '"Pemetrexed": [{ "max": 44, "factor": 0 }]'],
  ["../../tests/original/renal-rules.json", '{ "max": 30, "factor": 0 }', '{ "max": 25, "factor": 0 }'],
  // --- dose step (doseStep.ts) ---
  ["doseStep.ts", "if (q > V.calculatedDose * 1.1) {", "if (q >= V.calculatedDose * 1.1) {"],
  ["doseStep.ts", "V.reductionPercentage = Math.round((1 - q / V.calculatedDose) * 100 * 10) / 10;", "V.reductionPercentage = Math.round((1 - q / V.calculatedDose) * 100);"],
  ["doseStep.ts", "V.finalDose = Math.round(V.calculatedDose * (1 - q / 100) * 10) / 10;", "V.finalDose = V.calculatedDose * (1 - q / 100);"],
  ["doseStep.ts", ' || S.drug.unit === "AUC") return;', ") return;"],
  ["doseStep.ts", "(abs ? S.finalDose : S.finalDose / bsa)", "(S.finalDose / bsa)"],
  ["doseStep.ts", "if (v.length === 1) return v[0];", "if (v.length >= 1) return v[0];"],
  ["doseStep.ts", "if (!validatePatientSafe(d).isValid)", "if (false)"],
  ["doseStep.ts", "q.selected !== false && !(Number(q.finalDose) > 0)", "!(Number(q.finalDose) > 0)"],
  ["doseStep.ts", "cycleNumber: Number(d.cycleNumber) || 1,", "cycleNumber: Number(d.cycleNumber),"],
  ["doseStep.ts", 'q.category === "antihistamine" || lc(q).includes("allerg")', 'q.category === "antihistamine"'],
  ["doseStep.ts", "(capEnabled ? Math.min(bsa, 2) : bsa)", "(capEnabled ? Math.min(bsa, 2.2) : bsa)"],
  // --- renal factor 0 (LOW-1) ---
  ["dose.ts", "return b.factor === 0 ? 0 : dose * b.factor;", "return dose * b.factor;"],
  // --- deciziile clinice (05.12.2026): regulile renale, zilele 8/15 ---
  ["renal.ts", "(b.maxInclusive ? c <= b.max : c < b.max)", "(b.maxInclusive ? c < b.max : c < b.max)"],
  ["renal.ts", "(b.maxInclusive ? c <= b.max : c < b.max)", "(b.maxInclusive ? c <= b.max : c <= b.max)"],
  ["renal.ts", "const c = crcl;", "const c = Math.round(crcl);"],
  ["renal.ts", "Math.floor(p.crcl * 10) / 10", "Math.round(p.crcl * 10) / 10"],
  ["renal.ts", "(p.cycle ?? 1) >= cr.fromCycle", "(p.cycle ?? 1) > cr.fromCycle"],
  ["renal.ts", "(p.creatinineMgDl ?? 0) >= cr.atLeastMgDl", "(p.creatinineMgDl ?? 0) > cr.atLeastMgDl"],
  ["renal.ts", "!rule && p.crcl < RENAL_DECISIONS.generalWarningBelow", "!rule && p.crcl <= RENAL_DECISIONS.generalWarningBelow"],
  ["doseStep.ts", "!(fin <= calc * 0.99)", "!(fin < calc)"],
  ["doseStep.ts", "if (finalDose > calculatedDose + 0.05) increase = true;", ""],
  ["doseStep.ts", "e.visitMinutes += maintenanceMinutes", "e.visitMinutes = maintenanceMinutes"],
  ["doseStep.ts", "volume: sheetVolume(q),\n      });", "});"],
  // --- fișa tipărită și Word-ul (etapa 2c) ---
  ["sheetView.ts", "if (tr !== t) return enDash(tr);\n  const m = t.match", "if (tr !== t) return tr;\n  const m = t.match"],
  ["sheetView.ts", 'return /[–,]/.test(n) ? `Zilele ${n}` : `Ziua ${n}`;', 'return `Zilele ${n}`;'],
  ["sheetView.ts", ".replace(/\\bhours?\\b/gi, \"h\")", ".replace(/\\bhours?\\b/gi, \"ore\")"],
  ["sheetView.ts", "addDays(p.treatmentDate, Number(x.day) - 1)", "addDays(p.treatmentDate, Number(x.day))"],
  ["sheetView.ts", 'name: drugDisplayName(String(n.name ?? "")),', 'name: String(n.name ?? ""),'],
  ["sheetView.ts", "fixed(t.bsa, 2)", "fixed(t.bsa, 1)"],
  ["sheetView.ts", 'if (/^(no-solvent|no solvent|none)$/i.test(e)) return "fără solvent";', ""],
  ["sheetView.ts", '${v.day > 1 ? ` · Ziua ${v.day}` : ""}', ""],
  // --- etapele 4-6: versiunea programărilor (M7), limitele dozei (L2), zilele suplimentare pe unități
  ["appointments.ts", "if (va && vb && va !== vb) return va > vb;", ""],
  ["appointments.ts", "if (v != null && +a.v > 0) return +a.v <= +v;", "if (v != null && +a.v > 0) return +a.v < +v;"],
  ["appointments.ts", "return t >= (+a.upd || 0);", "return t > (+a.upd || 0);"],
  ["doseStep.ts", "const q = Math.min(1e6, Math.max(0, parseFloat(value) || 0));", "const q = parseFloat(value) || 0;"],
  ["doseStep.ts", "const q = Math.min(100, Math.max(-100, parseFloat(value) || 0));", "const q = Math.max(-100, parseFloat(value) || 0);"],
  ["dose.ts", "const per = /\\/m²/.test(unit) ? bsa : /\\/kg/.test(unit) ? weight : 1;", "const per = bsa;"],
  ["dose.ts", 'const dosage = typeof own === "number" && own > 0 ? own : maint;', "const dosage = maint;"],
  ["dose.ts", 'if (weight > 0 && typeof v.maxWeight === "number" && weight >= v.maxWeight)', 'if (weight > 0 && typeof v.maxWeight === "number" && weight > v.maxWeight)'],
  ["dose.ts", 'if (cycle > 0 && typeof v.cycleTo === "number" && cycle > v.cycleTo)', 'if (cycle > 0 && typeof v.cycleTo === "number" && cycle > v.cycleTo + 1)'],
  ["dose.ts", '...(variant.durations?.["1"] ? { administrationDuration: variant.durations["1"] } : {})', ""],
  // auditul terț (06.12.2026)
  ["sheets.ts", "if (extra > 0 && !keep.has(s.id) && i < list.length - 1) {", "if (extra > 0 && i < list.length - 1) {"],
  ["sheets.ts", "if (extra > 0 && !keep.has(s.id) && i < list.length - 1) {", "if (extra > 0 && !keep.has(s.id)) {"],
  ["sheets.ts", "const keep = all.filter((s) => done.has(s.id) || (days > 0 && now - s.savedAt < days * 864e5));", "const keep = all.filter((s) => days > 0 && now - s.savedAt < days * 864e5);"],
  ["sheets.ts", 'const isDoneCure = (a: Pick<Appointment, "tip" | "st">) => a.tip === "Cură" && (a.st === "efectuat" || a.st === "redus");', 'const isDoneCure = (a: Pick<Appointment, "tip" | "st">) => a.tip === "Cură" && a.st === "efectuat";'],
  ["patient.ts", "if (cr < 15) out.push(", "if (cr < 14) out.push("],
  ["patient.ts", "} else if (cr > 20) out.push(", "} else if (cr >= 20) out.push("],
  ["patient.ts", "if (b > 0 && (b < BSA_RANGE.min || b > BSA_RANGE.max))", "if (b > 0 && b > BSA_RANGE.max)"],
  ["patient.ts", "return Math.round((o.legacy ? Math.max(BSA_RANGE.min, Math.min(BSA_RANGE.max, bsa)) : bsa) * 100) / 100;", "return Math.round(Math.max(BSA_RANGE.min, Math.min(BSA_RANGE.max, bsa)) * 100) / 100;"],
  ["patient.ts", "return o.legacy ? { isValid: true, errors: [] } : {", "return true ? { isValid: true, errors: [] } : {"],
  ["cumulative.ts", "const multiAnthra = !o.legacy && anthra.length > 1 ? anthra : undefined;", "const multiAnthra = !o.legacy && anthra.length > 2 ? anthra : undefined;"],
  ["doseStep.ts", "if (pv.critical?.length && !g.confirm(", "if (false && !g.confirm("],
  ["doseStep.ts", "...(d.bsaCapEnabled && Number(d.bsa) > g.bsa ? { calculatedBsa: Number(d.bsa) } : {}),", ""],
];
// Baseline: the unmutated copy must pass both, otherwise every mutant would look "killed".
execSync("npx vitest run --config vitest.core.config.ts", { cwd: tmp, stdio: "pipe" });
execSync("node tests/oracle/diff/run-diff.mjs 1500 1,2", { cwd: tmp, stdio: "pipe" });
console.log("baseline passes");
const results = [];
for (const [f, a, b] of M.filter(([f, a]) => !process.env.ONLY_MUT || process.env.ONLY_MUT.split("§").some((x) => a.includes(x)))) {
  const p = root + f;
  const orig = fs.readFileSync(p, "utf8");
  if (!orig.includes(a)) { results.push(["NOT-APPLIED", f, a]); console.log(results.at(-1).join(" | ")); continue; }
  fs.writeFileSync(p, orig.replace(a, b));
  let killedBy = null;
  try { execSync("npx vitest run --config vitest.core.config.ts", { cwd: tmp, stdio: "pipe" }); } catch { killedBy = "test:core"; }
  if (!killedBy) {
    try { execSync("node tests/oracle/diff/run-diff.mjs 1500 1,2", { cwd: tmp, stdio: "pipe" }); } catch { killedBy = "diff"; }
  }
  fs.writeFileSync(p, orig);
  const status = killedBy ? "killed (" + killedBy + ")" : EQUIVALENT[a] ? "equivalent: " + EQUIVALENT[a] : "SURVIVED";
  results.push([status, f, a.slice(0, 70) + "  =>  " + b.slice(0, 50)]);
  console.log(results.at(-1).join(" | "));
}
fs.rmSync(tmp, { recursive: true, force: true });
const survived = results.filter((r) => r[0] === "SURVIVED" || r[0] === "NOT-APPLIED");
console.log(`\n${results.length} mutants: ${results.filter((r) => r[0].startsWith("killed")).length} killed, ${results.filter((r) => r[0].startsWith("equivalent")).length} equivalent, ${survived.length} survived or not applied`);
if (survived.length) process.exit(1);
