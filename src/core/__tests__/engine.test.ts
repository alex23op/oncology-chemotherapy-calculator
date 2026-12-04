/* eslint-disable @typescript-eslint/no-explicit-any -- golden JSON is untyped test data */
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, checkMaxDose, choiceSpecFor, finalDoseAlert, finalDoseChecks, isValidChoice, renalNotes, renalSuggestedDose, sheetNote } from "../dose";
import { buildCatalog, cycleIntervalDays } from "../catalog";
import { diff, plain, readGolden } from "./golden";

const patients = readGolden("inputs/patients.json") as any[];
const regimens = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));

const pick = (G: any) => ({
  name: G.drug.name, dosage: G.drug.dosage, unit: G.drug.unit, route: G.drug.route,
  calculatedDose: G.calculatedDose, finalDose: G.finalDose, reductionPercentage: G.reductionPercentage,
  doseAlert: G.doseAlert, adjustments: G.adjustments, pendingChoice: G.pendingChoice, choiceSpec: G.choiceSpec,
  originalDosage: G.originalDosage, selectedSolventType: G.selectedSolventType, selectedVolume: G.selectedVolume,
  solvent: G.solvent, administrationDuration: G.administrationDuration,
});

describe("dose engine equals the oracle on every regimen × test patient × choice scenario", () => {
  for (const pt of patients) {
    it(pt.id, () => {
      const g = readGolden(`engine/${pt.id}.json`);
      const p = g.effectiveBsa;
      const errors: string[] = [];
      let cases = 0;
      for (const c of g.cases) {
        const t = regimens.get(c.regimen)!;
        const cx = { bsa: p, weight: pt.weight, crcl: g.crcl, schedule: t.schedule };
        const items = calculateRegimen(t, { bsa: p, weight: pt.weight, age: pt.age, crcl: g.crcl }, c.choices, c.scenario.startsWith("c2") ? 2 : 1);
        const drugs = items.map((G) => {
          const r: any = pick(G);
          r.checks = finalDoseChecks(G, cx);
          r.notes = sheetNote(G, cx);
          r.finalAlert = finalDoseAlert(G, cx);
          if (G.finalDose > 0) {
            r.edited = [1.25, 0.8, 1.1].map((f) => {
              const fd = Math.round(G.calculatedDose * f * 10) / 10;
              const E = { ...G, finalDose: fd };
              return { factor: f, finalDose: fd, checks: finalDoseChecks(E, cx), notes: sheetNote(E, cx), finalAlert: finalDoseAlert(E, cx) };
            });
          }
          const vols = G.drug.availableVolumes;
          if (Array.isArray(vols) && vols.length > 1) r.volumes = vols.map((v) => ({ volume: v, checks: finalDoseChecks({ ...G, selectedVolume: v }, cx) }));
          return r;
        });
        const gate = {
          missingDose: items.filter((q) => q.selected !== false && !(Number(q.finalDose) > 0)).map((q) => q.drug.name),
          overLimit: items.filter((q) => finalDoseAlert(q, cx)).map((q) => q.drug.name),
          pending: items.filter((q) => q.pendingChoice).map((q) => q.drug.name),
        };
        diff(plain({ drugs, gate }), { drugs: c.drugs, gate: c.gate }, `${c.regimen}/${c.scenario}`, errors);
        cases++;
      }
      expect(cases).toBe(g.cases.length);
      expect(errors).toEqual([]);
    });
  }
});

describe("limits, renal rules, schedule parser, catalog equal the oracle", () => {
  const g = readGolden("engine/limits-renal-schedule-catalog.json");
  it("max-dose check (all limit drugs × values × schedules × administration details)", () => {
    const errors: string[] = [];
    for (const c of g.limits) diff(plain(checkMaxDose(c.name, c.value, c.schedule, c.D || undefined)), c.out, `${c.name}/${c.value}/${c.schedule}/${JSON.stringify(c.D)}`, errors);
    expect(errors).toEqual([]);
  });
  it("renal suggested dose and renal notes", () => {
    const errors: string[] = [];
    for (const c of g.renal) {
      const drug = { name: c.name, unit: "mg/m²", dosage: "100" };
      const h = renalSuggestedDose(c.dose, c.crcl, drug);
      diff(h, c.H, `${c.name}/${c.crcl}/${c.dose}/H`, errors);
      diff(plain(renalNotes(drug, c.crcl, c.dose, h)), c.renalNotes, `${c.name}/${c.crcl}/${c.dose}/notes`, errors);
    }
    expect(errors).toEqual([]);
  });
  it("cycle interval parser", () => {
    for (const c of g.schedules) {
      const out = c.regimen ? cycleIntervalDays(regimens.get(c.regimen)!) : (() => { try { return cycleIntervalDays({ schedule: c.schedule }); } catch (e) { return { error: String(e) }; } })();
      expect(out, JSON.stringify(c)).toEqual(c.out);
    }
  });
  it("scheduler catalog", () => {
    expect(diff(plain(buildCatalog(CANCER_TYPES)), g.catalog)).toEqual([]);
  });
});

describe("synthetic boundaries equal the oracle", () => {
  const s = readGolden("engine/synthetic-boundaries.json");
  it("dose choices: parsing and validity", () => {
    for (const c of s.choice) expect(plain(choiceSpecFor({ dosage: c.dosage }, c.cycle)), JSON.stringify(c)).toEqual(c.out ?? null);
    for (const c of s.valid) {
      const v = c.v === "NaN" ? NaN : c.v === "Infinity" ? Infinity : c.v;
      expect(isValidChoice(c.spec, v), JSON.stringify(c)).toBe(c.out);
    }
  });
  it("final-dose checks, alerts and sheet notes", () => {
    const errors: string[] = [];
    s.checks.forEach((c: any, i: number) => {
      diff(plain(finalDoseChecks(c.G, c.cx)), c.checks, `#${i}/checks`, errors);
      diff(plain(finalDoseAlert(c.G, c.cx)), c.finalAlert ?? null, `#${i}/finalAlert`, errors);
      diff(plain(sheetNote(c.G, c.cx)), c.notes, `#${i}/notes`, errors);
    });
    expect(errors).toEqual([]);
  });
});
