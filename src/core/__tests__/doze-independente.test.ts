// Dozele recalculate SEPARAT (auditul din 30.12.2026): formulele de mai jos sunt scrise din articolele originale și nu
// folosesc nicio funcție de calcul a aplicației. Se compară toate schemele, fazele, variantele și dozele de ales,
// pentru 12 pacienți fictivi, cu și fără plafonul de 2 m².
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "@/core/data";
import { calculateRegimen, choiceKey, variantKey } from "@/core/dose";
import { effectiveBsa } from "@/core/doseStep";
import { bsaDuBois, crclCockcroftGault } from "@/core/patient";
import { applyPhase } from "@/core/phases";

// Du Bois 1916; Cockcroft-Gault 1976, greutatea reală, mg/dL; Calvert 1989, clearance cel mult 125 mL/min
const scDuBois = (kg: number, cm: number) => 0.007184 * kg ** 0.425 * cm ** 0.725;
const clearance = (ani: number, kg: number, cr: number, femeie: boolean) => (((140 - ani) * kg) / (72 * cr)) * (femeie ? 0.85 : 1);
const calvert = (auc: number, rfg: number) => auc * (Math.min(rfg, 125) + 25);
const rot2 = (x: number) => Math.round((x + 1e-12) * 100) / 100;

function dozaCorecta(doza: string, unitate: string, sc: number, kg: number, rfg: number): number {
  const n = Number(String(doza).replace(/^AUC\s*/i, ""));
  if (!(n > 0)) throw new Error(`doză neinterpretată: ${doza} ${unitate}`);
  switch (unitate) {
    case "AUC": return calvert(n, rfg);
    case "mg/m²":
    case "mg/m²/day": return n * sc;
    case "mg/kg": return n * kg;
    case "mg":
    case "units": return n;
    default: throw new Error(`unitate necunoscută: ${unitate}`);
  }
}

const PACIENTI: [kg: number, cm: number, ani: number, sex: "male" | "female", cr: number][] = [
  [70, 175, 60, "male", 1], [45, 150, 78, "female", 0.6], [52.5, 158, 41, "female", 0.85], [60, 165, 55, "female", 1.1],
  [82.4, 181, 67, "male", 1.35], [95, 170, 59, "female", 0.9], [120, 190, 45, "male", 0.8], [140, 178, 50, "male", 1.2],
  [38, 148, 82, "female", 1.9], [74.3, 168.5, 71, "male", 2.4], [104, 186, 33, "male", 0.65], [29, 140, 20, "female", 0.5],
];

type Linie = { unde: string; aplicatie: number; final: number; rotunjit: number; exact: number };

function toateDozele(): { linii: Linie[]; scheme: Set<string> } {
  const linii: Linie[] = [];
  const scheme = new Set<string>();
  for (const plafon of [false, true])
    for (const [kg, cm, ani, sex, cr] of PACIENTI) {
      const scApp = effectiveBsa(bsaDuBois(kg, cm), plafon);
      const clApp = crclCockcroftGault(ani, kg, cr, sex);
      const cap = (s: number) => (plafon ? Math.min(s, 2) : s);
      const scExact = cap(scDuBois(kg, cm));
      const clExact = clearance(ani, kg, cr, sex === "female");
      const sc2 = cap(rot2(scDuBois(kg, cm)));
      const cl2 = rot2(Math.min(clExact, 300));
      for (const r0 of CANCER_TYPES.flatMap((g: any) => g.regimens) as any[])
        for (const faza of r0.phases?.length ? r0.phases : [null]) {
          const ciclu = faza?.fromCycle || 1;
          const r: any = applyPhase(r0, ciclu);
          const pacient: any = { bsa: scApp, weight: kg, age: ani, crcl: clApp, creatinineMgDl: cr, sex };
          const variante = Math.max(1, ...r.drugs.map((d: any) => (d.variants || []).length));
          for (let v = 0; v < variante; v++)
            for (const optiune of [0, 1]) {
              const ales: any = {};
              r.drugs.forEach((d: any, i: number) => { if (d.variants) ales[variantKey(r.id, i)] = v; });
              for (let k = 0; k < 2; k++)
                calculateRegimen(r, pacient, ales, ciclu).forEach((q: any, i: number) => {
                  if (q.choiceSpec) ales[choiceKey(r.id, i)] = q.choiceSpec.options[optiune].value;
                });
              const doze: any[] = calculateRegimen(r, pacient, ales, ciclu);
              if (optiune === 1 && !doze.some((q) => q.choiceSpec)) continue;
              scheme.add(r0.id);
              for (const q of doze) {
                const u = q.drug.unit;
                const pune = (unde: string, d: string, aplicatie: number, final: number) =>
                  linii.push({ unde, aplicatie, final, rotunjit: dozaCorecta(d, u, sc2, kg, cl2), exact: dozaCorecta(d, u, scExact, kg, clExact) });
                pune(`${r0.id} ${q.drug.name} ${q.drug.dosage} ${u}, ${kg} kg`, q.drug.dosage, q.calculatedDose, q.finalDose);
                for (const x of q.extraAdministrations || [])
                  pune(`${r0.id} ${q.drug.name} ziua ${x.day}, ${kg} kg`, x.dosage, x.calculatedDose, x.finalDose);
              }
            }
        }
    }
  return { linii, scheme };
}

describe("doze recalculate separat", () => {
  const { linii, scheme } = toateDozele();

  it("formulele separate dau exemplele calculate de mână", () => {
    expect(scDuBois(70, 175)).toBeCloseTo(1.848, 3);
    expect(clearance(60, 70, 1, false)).toBeCloseTo(77.78, 2);
    expect(calvert(5, 77.7778)).toBeCloseTo(513.89, 2);
    expect(calvert(6, 181)).toBe(900);
  });

  it("acoperă toate schemele din aplicație", () => {
    expect(scheme.size).toBe(CANCER_TYPES.flatMap((g: any) => g.regimens).length);
    expect(linii.length).toBeGreaterThan(19000);
  });

  it("nicio doză nu diferă de calculul separat (cu SC și clearance la 2 zecimale, ca în aplicație)", () => {
    const diferite = linii.filter((l) => Math.abs(l.aplicatie - l.rotunjit) > 0.0501 || Math.abs(l.final - l.rotunjit) > 0.0501);
    expect(diferite.slice(0, 10)).toEqual([]);
  });

  // B-14: aplicația rotunjește pe parcurs. Cât e în lista defectelor cunoscute, abaterea nu trece de cea de la audit:
  // 4,07% (zilele 8/15 sunt rotunjite la 0,1 mg; vincristina la 29 kg).
  it("B-14: abaterea față de calculul nerotunjit", () => {
    const abatere = Math.max(...linii.map((l) => (Math.abs(l.aplicatie - l.exact) / l.exact) * 100));
    const lista = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../tests/audit/defecte-cunoscute.json"), "utf8"));
    if (lista.some((d: any) => d.cheie === "B-14")) {
      expect(abatere, "reparat? Scoateți B-14 din tests/audit/defecte-cunoscute.json").toBeGreaterThan(0.001);
      expect(abatere).toBeLessThan(4.08);
    } else expect(abatere).toBeLessThan(0.001);
  });
});
