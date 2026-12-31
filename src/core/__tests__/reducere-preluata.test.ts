// B-01 (auditul din 30.12.2026): modificările preluate de la alt ciclu ajung pe rândul lor, nu pe primul cu același nume.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "@/core/data";
import { calculateRegimen } from "@/core/dose";
import { applyCarriedEdits, applyDoseEdit, carriedEdits } from "@/core/doseStep";
import { applyPhase } from "@/core/phases";

const PT: any = { bsa: 1.85, weight: 70, age: 60, crcl: 77.78, creatinineMgDl: 1, sex: "male" };
const scheme: any[] = CANCER_TYPES.flatMap((g: any) => g.regimens);
const work = (id: string, cycle: number, saved: any) => ({ key: `1|${id}|${cycle}`, saved });

describe("modificările preluate de la alt ciclu", () => {
  it("5-FU la FOLFOX: perfuzia redusă rămâne perfuzia", () => {
    const r = scheme.find((x) => x.id === "gi-colorectal-003");
    const L = calculateRegimen(r, PT, {}, 1);
    const fu = L.flatMap((q, i) => (q.drug.name === "5-Fluorouracil" ? [i] : []));
    const c = carriedEdits(work(r.id, 1, applyDoseEdit(L, fu[1], "reductionPercentage", "25").lines), `1|${r.id}|2`)!;
    const { lines, left } = applyCarriedEdits(calculateRegimen(r, PT, {}, 2), c.edits);
    expect(left).toEqual([]);
    expect(fu.map((i) => lines[i].finalDose)).toEqual([740, 3330]);
  });

  it("toate schemele în care un medicament are mai multe rânduri: se schimbă numai rândul modificat", () => {
    let verificate = 0;
    for (const r0 of scheme)
      for (const f of r0.phases?.length ? r0.phases : [null]) {
        const ciclu = f?.fromCycle || 1;
        const r: any = applyPhase(r0, ciclu);
        const L = calculateRegimen(r, PT, {}, ciclu);
        L.forEach((q, i) => {
          if (q.pendingChoice || L.filter((x) => x.drug.name === q.drug.name).length < 2) return;
          const c = carriedEdits(work(r.id, ciclu, applyDoseEdit(L, i, "reductionPercentage", "25").lines), `1|${r.id}|${ciclu + 100}`)!;
          const { lines, left } = applyCarriedEdits(L, c.edits);
          expect([r.id, left, lines.flatMap((x, k) => (x.reductionPercentage ? [k] : []))]).toEqual([r.id, [], [i]]);
          verificate++;
        });
      }
    expect(verificate).toBeGreaterThan(40);
  });

  it("fără rând sigur, modificarea nu se aplică și se întoarce medicului", () => {
    const r = scheme.find((x) => x.id === "gi-colorectal-003");
    const L = calculateRegimen(r, PT, {}, 2);
    const altaDoza = { name: "5-Fluorouracil", pct: 25, dosage: "2000", unit: "mg/m²", day: "Days 1-3" };
    const dinVersiuneaVeche = { name: "5-Fluorouracil", pct: 25 };
    expect(applyCarriedEdits(L, [altaDoza, dinVersiuneaVeche])).toEqual({ lines: L, left: [altaDoza, dinVersiuneaVeche] });
  });
});
