// Rotunjirea dozelor (B-14; decizia medicului, 01.01.2027): o singură dată, la doza finală.
import { describe, expect, it } from "vitest";
import { cumulativeFor } from "../cumulative";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { applyDoseEdit, doseQuestions } from "../doseStep";
import { doseEdited, roundDose } from "../format";
import { bsaDuBois, crclCockcroftGault } from "../patient";
import { bsaText } from "../sheetView";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const P = { bsa: bsaDuBois(70, 175), weight: 70, age: 60, crcl: crclCockcroftGault(60, 70, 1, "male") };
const doza = (id: string, name: string) => calculateRegimen(reg(id), P, {}, 1).find((q) => q.drug.name === name)!;

describe("rotunjirea dozei", () => {
  it("sub 10 mg cu 2 zecimale, în rest cu una", () => {
    expect([1.4785, 9.994, 9.996, 10.04, 323.425, 1110.06].map(roundDose)).toEqual([1.48, 9.99, 10, 10, 323.4, 1110.1]);
  });
  it("exemplele arătate medicului: 70 kg, 175 cm", () => {
    expect(doza("ac-t-neoadj", "Paclitaxel").finalDose).toBe(323.4);
    const v = calculateRegimen(reg("nccn-gtn-002"), P, {}, 1).find((q) => q.drug.name === "Vincristine")!;
    expect(v.extraAdministrations?.[0] ?? v).toMatchObject({ finalDose: 1.48 });
    expect(bsaText(P.bsa, P.bsa)).toBe("1.85 m²"); // pe ecran și pe fișă, 2 zecimale
  });
  it("rotunjirea nu e o modificare a medicului", () => {
    const q = doza("ac-t-neoadj", "Doxorubicin");
    expect(doseEdited(q.finalDose, q.calculatedDose)).toBe(false);
    expect(doseEdited(q.finalDose - 0.1, q.calculatedDose)).toBe(true);
    const mic = { ...q, calculatedDose: 1.4785, finalDose: 1.48 };
    expect(applyDoseEdit([mic], 0, "finalDose", "1.48").lines[0].reductionPercentage).toBe(0);
    expect(applyDoseEdit([mic], 0, "reductionPercentage", "25").lines[0].finalDose).toBe(1.11);
    expect(doseQuestions(applyDoseEdit([mic], 0, "reductionPercentage", "50").lines)).toEqual([]);
  });
  it("doza cumulativă: 5 cicluri de câte 80 mg/m² nu trec de limita de 400 din rotunjire", () => {
    const dose = roundDose(80 * P.bsa);
    const sheets = [1, 2, 3, 4].map((c) => ({ id: `s${c}`, fullName: "Fictiv Test", cnp: "1660515400005", regimenId: "r", regimenName: "r", cycle: c, bsa: P.bsa, treatmentDate: `2026-0${c}-01`, savedAt: c, drugs: [{ name: "Doxorubicin", dose, unit: "mg", day: "Day 1" }] }));
    const appts = sheets.map((s) => ({ id: `a${s.cycle}`, cod: "Fictiv Test", tip: "Cură", st: "efectuat", cn: s.cycle, pid: "r", da: s.treatmentDate }));
    const total = (planned: number) => cumulativeFor({ sheets, appts, limits: { Doxorubicin: 400 }, prior: {} } as never, "Fictiv Test", { planned: { Doxorubicin: planned }, cnp: "1660515400005" } as never).rows[0];
    expect(dose * 5 / P.bsa).toBeGreaterThan(400); // rotunjită în sus
    expect(total(dose / P.bsa)).toMatchObject({ over: false });
    expect(total(82)).toMatchObject({ over: true });
  });
});
