/* eslint-disable @typescript-eslint/no-explicit-any -- golden JSON is untyped test data */
import { describe, expect, it } from "vitest";
import { CANCER_TYPES, withOriginalLimits } from "../data";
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
    it(pt.id, () => withOriginalLimits(() => {
      const g = readGolden(`engine/${pt.id}.json`);
      const p = g.effectiveBsa;
      const errors: string[] = [];
      let cases = 0;
      for (const c of g.cases) {
        const t = regimens.get(c.regimen)!;
        const cx = { bsa: p, weight: pt.weight, crcl: g.crcl, schedule: t.schedule };
        const items = calculateRegimen(t, { bsa: p, weight: pt.weight, age: pt.age, crcl: g.crcl }, c.choices, c.scenario.startsWith("c2") ? 2 : 1);
        // Regulile versiunii actuale (legacy) trebuie să dea exact rezultatul salvat din oracol;
        // diferențele regulilor noi (O1, M2) sunt verificate separat, mai jos.
        const L = { legacy: true };
        const drugs = items.map((G) => {
          const r: any = pick(G);
          r.checks = finalDoseChecks(G, cx, L);
          r.notes = sheetNote(G, cx, L);
          r.finalAlert = finalDoseAlert(G, cx, L);
          if (G.finalDose > 0) {
            r.edited = [1.25, 0.8, 1.1].map((f) => {
              const fd = Math.round(G.calculatedDose * f * 10) / 10;
              const E = { ...G, finalDose: fd };
              return { factor: f, finalDose: fd, checks: finalDoseChecks(E, cx, L), notes: sheetNote(E, cx, L), finalAlert: finalDoseAlert(E, cx, L) };
            });
          }
          const vols = G.drug.availableVolumes;
          if (Array.isArray(vols) && vols.length > 1) r.volumes = vols.map((v) => ({ volume: v, checks: finalDoseChecks({ ...G, selectedVolume: v }, cx, L) }));
          return r;
        });
        const gate = {
          missingDose: items.filter((q) => q.selected !== false && !(Number(q.finalDose) > 0)).map((q) => q.drug.name),
          overLimit: items.filter((q) => finalDoseAlert(q, cx, L)).map((q) => q.drug.name),
          pending: items.filter((q) => q.pendingChoice).map((q) => q.drug.name),
        };
        diff(plain({ drugs, gate }), { drugs: c.drugs, gate: c.gate }, `${c.regimen}/${c.scenario}`, errors);
        cases++;
      }
      expect(cases).toBe(g.cases.length);
      expect(errors).toEqual([]);
    }));
  }
});

describe("limits, renal rules, schedule parser, catalog equal the oracle", () => {
  const g = readGolden("engine/limits-renal-schedule-catalog.json");
  it("max-dose check (all limit drugs × values × schedules × administration details)", () => {
    const errors: string[] = [];
    withOriginalLimits(() => {
      for (const c of g.limits) diff(plain(checkMaxDose(c.name, c.value, c.schedule, c.D || undefined)), c.out, `${c.name}/${c.value}/${c.schedule}/${JSON.stringify(c.D)}`, errors);
    });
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
      const L = { legacy: true };
      diff(plain(finalDoseChecks(c.G, c.cx, L)), c.checks, `#${i}/checks`, errors);
      diff(plain(finalDoseAlert(c.G, c.cx, L)), c.finalAlert ?? null, `#${i}/finalAlert`, errors);
      diff(plain(sheetNote(c.G, c.cx, L)), c.notes, `#${i}/notes`, errors);
    });
    expect(errors).toEqual([]);
  });
});

// O1 și M2 (decizii din 04.12.2026): regulile noi diferă de cele vechi DOAR prin:
// - O1: alerta „doza finală depășește limita” dispare când depășirea e de cel mult 0,05 mg;
// - M2: la medicamentele orale cu doză aleasă din interval, „diferă de doza din protocol” dispare
//   când doza de pe fișă e cea aleasă.
describe("O1 și M2: diferențele față de regulile vechi sunt doar cele decise", () => {
  it("toate schemele × pacienții de test × dozele modificate", () => {
    const errors: string[] = [];
    let o1 = 0, m2 = 0, same = 0, pac = 0;
    for (const pt of patients) {
      const g = readGolden(`engine/${pt.id}.json`);
      for (const c of g.cases) {
        const t = regimens.get(c.regimen)!;
        const cx = { bsa: g.effectiveBsa, weight: pt.weight, crcl: g.crcl, schedule: t.schedule };
        const items = calculateRegimen(t, { bsa: g.effectiveBsa, weight: pt.weight, age: pt.age, crcl: g.crcl }, c.choices, c.scenario.startsWith("c2") ? 2 : 1);
        for (const G of items) {
          const variants = [G, ...(G.finalDose > 0 ? [1.25, 0.8, 1.1, 1.0003].map((f) => ({ ...G, finalDose: Math.round(G.calculatedDose * f * 100) / 100 })) : [])];
          for (const E of variants) {
            const oldA = finalDoseAlert(E, cx, { legacy: true });
            const newA = finalDoseAlert(E, cx);
            if (!!oldA !== !!newA) {
              // permis: O1 (alerta veche, fără depășire de peste 0,05 mg) și limita nouă de
              // paclitaxel la 3 săptămâni (175 -> 200 mg/m², 05.12.2026)
              const below = !finalDoseAlert({ ...E, finalDose: E.finalDose - 0.05 }, cx, { legacy: true });
              const perM2 = E.finalDose / cx.bsa;
              const pacli = G.drug.name === "Paclitaxel" && perM2 > 175 && perM2 <= 200.05;
              if (oldA && !newA && pacli) pac++;
              else if (oldA && !newA && below) o1++;
              else errors.push(`${c.regimen}/${G.drug.name}/${E.finalDose}: alertă ${!!oldA} -> ${!!newA}`);
            }
            const oc = finalDoseChecks(E, null, { legacy: true });
            const nc = finalDoseChecks(E, null);
            if (JSON.stringify(oc) === JSON.stringify(nc)) { same++; continue; }
            const removed = oc.filter((x) => !nc.includes(x));
            const added = nc.filter((x) => !oc.includes(x));
            const oral = (x: string) => x.startsWith("Medicament oral cu doză fixă");
            const chosen = parseFloat(String(E.drug.dosage));
            // fie mesajul dispare (doza de pe fișă = doza aleasă), fie doza de referință devine cea aleasă
            const okM2 =
              !!G.choiceSpec &&
              removed.every(oral) &&
              added.every((x) => oral(x) && x.endsWith(`diferă de doza din protocol (${chosen} mg).`)) &&
              (added.length ? removed.length === added.length : Math.abs(Number(E.finalDose) - chosen) <= 0.05);
            if (okM2) m2++;
            else errors.push(`${c.regimen}/${G.drug.name}/${E.finalDose}: ${JSON.stringify(oc)} -> ${JSON.stringify(nc)}`);
          }
        }
      }
    }
    expect(errors.slice(0, 10)).toEqual([]);
    expect(o1).toBeGreaterThan(0);
    expect(m2).toBeGreaterThan(0);
    expect(pac).toBeGreaterThan(0);
    expect(same).toBeGreaterThan(1000);
  });
  it("o depășire reală rămâne semnalată", () => {
    const cx = { bsa: 1.8, weight: 70, crcl: 90, schedule: "q3w" };
    const pac = { drug: { name: "Paclitaxel", unit: "mg/m²", dosage: "200" }, finalDose: 200 * 1.8 + 0.06, calculatedDose: 360 };
    expect(finalDoseAlert(pac, cx)).not.toBeNull();
    expect(finalDoseAlert({ ...pac, finalDose: 200 * 1.8 + 0.04 }, cx)).toBeNull();
    // limita nouă (200) față de cea veche (175), la 3 săptămâni
    expect(finalDoseAlert({ ...pac, finalDose: 200 * 1.8 }, cx)).toBeNull();
    expect(finalDoseAlert({ ...pac, finalDose: 200 * 1.8 }, cx, { legacy: true })).not.toBeNull();
    expect(finalDoseAlert({ ...pac, finalDose: 175 * 1.8 + 0.04 }, cx, { legacy: true })).not.toBeNull();
  });
});
