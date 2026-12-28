// Scheme noi la sân, cerute de medic pe 28.12.2026: THP (NCCP 00204) și KEYNOTE-522 (NCCP 00857).
import { expect, it } from "vitest";
import { cycleIntervalDays } from "../catalog";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, choiceKey, choiceSpecFor } from "../dose";
import { applyPhase } from "../phases";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
/** Alegerea propusă de aplicație (încărcare în ciclul 1, apoi întreținere), ca și cum medicul o confirmă. */
const proposed = (id: string, c: number) =>
  Object.fromEntries(
    applyPhase(reg(id), c).drugs.flatMap((d, i) => {
      const sp = choiceSpecFor(d, c);
      return sp?.kind === "loading" ? [[choiceKey(id, i), sp.options.find((x) => x.id === sp.suggestedId)!.value]] : [];
    }),
  );
const at = (id: string, c: number) => calculateRegimen(applyPhase(reg(id), c), { bsa: 1.7, weight: 70, age: 60, crcl: 100 }, proposed(id, c), c);
const row = (id: string, c: number) => at(id, c).map((q) => [q.drug.name, q.finalDose]);

it("docetaxel + trastuzumab + pertuzumab: încărcare, întreținere, apoi fără docetaxel", () => {
  const id = "breast-thp-met";
  expect(row(id, 1)).toEqual([["Pertuzumab", 840], ["Trastuzumab", 560], ["Docetaxel", 127.5]]);
  for (const c of [2, 6]) expect(row(id, c)).toEqual([["Pertuzumab", 420], ["Trastuzumab", 420], ["Docetaxel", 127.5]]);
  for (const c of [7, 20]) expect(row(id, c)).toEqual([["Pertuzumab", 420], ["Trastuzumab", 420]]);
  for (const c of [1, 7]) expect(cycleIntervalDays(applyPhase(reg(id), c))).toBe(21);
});

it("KEYNOTE-522: 4 cicluri carboplatină + paclitaxel, 4 cicluri AC, 9 cicluri pembrolizumab", () => {
  const id = "breast-kn522-neoadj";
  // carboplatină AUC 5: 5 × (100 + 25) = 625 mg
  for (const c of [1, 4]) expect(row(id, c)).toEqual([["Pembrolizumab", 200], ["Paclitaxel", 136], ["Carboplatin", 625]]);
  for (const c of [5, 8]) expect(row(id, c)).toEqual([["Pembrolizumab", 200], ["Doxorubicin", 102], ["Cyclophosphamide", 1020]]);
  for (const c of [9, 17]) expect(row(id, c)).toEqual([["Pembrolizumab", 200]]);
  expect(reg(id).cycles).toBe(17);
  expect(reg(id).drugs.find((d) => d.name === "Paclitaxel")!.extraDays).toEqual([8, 15]);
  for (const c of [1, 5, 9]) expect(cycleIntervalDays(applyPhase(reg(id), c))).toBe(21);
});

it("fără alerte de doză la dozele standard", () => {
  for (const [id, c] of [["breast-thp-met", 1], ["breast-thp-met", 2], ["breast-kn522-neoadj", 1], ["breast-kn522-neoadj", 5]] as const) expect([id, c, at(id, c).filter((q) => q.doseAlert).length]).toEqual([id, c, 0]);
});
