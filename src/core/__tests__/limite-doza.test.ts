// Limitele de doză hotărâte de medic pe 01.01.2027: 5-FU la FOLFOXIRI și avertismentul de la 400 mg/m² la doxorubicină.
import { describe, expect, it } from "vitest";
import { cumulativeFor, type CumulativeContext } from "../cumulative";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, finalDoseAlert } from "../dose";
import type { Drug } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const fu = (id: string) => all.find((r) => r.id === id)!.drugs.find((d) => d.name === "5-Fluorouracil") as Drug;
const ctx = { bsa: 2, weight: 80, crcl: 90, schedule: "q14d" } as never;
const FOLFOXIRI = ["gi-colorectal-folfoxiri", "gi-colorectal-folfoxiri-bev"];

describe("5-FU în perfuzie continuă", () => {
  it("FOLFOXIRI: 3200 mg/m² fără avertisment, peste 3200 cu avertisment", () => {
    for (const id of FOLFOXIRI) {
      const q = calculateRegimen(all.find((r) => r.id === id)!, { bsa: 2, weight: 80, age: 60, crcl: 90 }, {}, 1).find((x) => x.drug.name === "5-Fluorouracil")!;
      expect([q.finalDose, q.doseAlert]).toEqual([6400, undefined]);
      expect(finalDoseAlert({ drug: fu(id), finalDose: 6420 }, ctx)?.warning).toMatch(/3210 mg\/m².*3200 mg\/m²/);
    }
  });
  it("numai cele două scheme au limita de 3200; la restul rămâne 2600", () => {
    expect(all.filter((r) => r.drugs.some((d) => (d as Drug).maxContinuous)).map((r) => r.id)).toEqual(FOLFOXIRI);
    const { maxContinuous: _, ...rest } = fu(FOLFOXIRI[0]);
    expect(finalDoseAlert({ drug: rest as Drug, finalDose: 5220 }, ctx)?.warning).toMatch(/2600 mg\/m²/);
  });
  it("trecută pe bolus, limita este cea de bolus", () => {
    expect(finalDoseAlert({ drug: { ...fu(FOLFOXIRI[0]), administrationDuration: "bolus", notes: "" }, finalDose: 1300 }, ctx)?.warning).toMatch(/600 mg\/m²/);
  });
});

describe("doxorubicina: avertisment de la 400 mg/m²", () => {
  const row = (planned: number, limits = {}, legacy?: boolean, key = "Doxorubicin") =>
    cumulativeFor({ appts: [], sheets: [], limits, prior: {} } as CumulativeContext, "X", { planned: { [key]: planned }, today: "2027-01-01", ...(legacy ? { legacy } : {}) }).rows[0];
  it("limita rămâne 550; de la 400 apare textul, fără depășire", () => {
    const r = row(400);
    expect([r.limit, r.over, r.cautionText]).toEqual([550, false, "la pacienții cu risc cardiac, limita este 400 mg/m²"]);
    expect(row(399).cautionText).toBeUndefined();
    expect(row(399.8).cautionText).toBeDefined(); // 5 × 80 mg/m², cu dozele rotunjite
    expect(row(550).cautionText).toBeDefined();
  });
  it("peste limită rămâne numai „depășește limita”", () => {
    expect([row(560).over, row(560).cautionText]).toEqual([true, undefined]);
    expect([row(560, { Doxorubicin: 600 }).over, !!row(560, { Doxorubicin: 600 }).cautionText]).toEqual([false, true]);
  });
  it("numai la doxorubicină", () => expect(row(450, {}, false, "Epirubicin").cautionText).toBeUndefined());
});
