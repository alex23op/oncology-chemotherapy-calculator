// Digestiv, deciziile medicului din 28.12.2026: ToGA, RAINBOW, mFOLFIRINOX adjuvant, BREAKWATER, „din 999”.
import { expect, it } from "vitest";
import { cycleIntervalDays, shownCycles } from "../catalog";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, choiceKey, choiceSpecFor } from "../dose";
import { applyPhase } from "../phases";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const proposed = (id: string, c: number) =>
  Object.fromEntries(
    applyPhase(reg(id), c).drugs.flatMap((d, i) => {
      const sp = choiceSpecFor(d, c);
      return sp?.kind === "loading" ? [[choiceKey(id, i), sp.options.find((x) => x.id === sp.suggestedId)!.value]] : [];
    }),
  );
const at = (id: string, c: number) => calculateRegimen(applyPhase(reg(id), c), { bsa: 1.7, weight: 70, age: 60, crcl: 100 }, proposed(id, c), c);
const row = (id: string, c: number) => at(id, c).map((q) => [q.drug.name, q.finalDose]);
const iv = (id: string, c: number) => cycleIntervalDays(applyPhase(reg(id), c));

it("ToGA: 6 cicluri cu chimioterapie, apoi trastuzumab", () => {
  const id = "gi-gastric-toga";
  expect(row(id, 1)).toEqual([["Trastuzumab", 560], ["Cisplatin", 136], ["Capecitabine", 1700]]);
  expect(row(id, 6)).toEqual([["Trastuzumab", 420], ["Cisplatin", 136], ["Capecitabine", 1700]]);
  expect(row(id, 7)).toEqual([["Trastuzumab", 420]]);
  for (const c of [1, 7]) expect(iv(id, c)).toBe(21);
});

it("RAINBOW: ramucirumab în zilele 1 și 15, paclitaxel în zilele 1, 8 și 15, la 28 de zile", () => {
  const id = "gi-gastric-rainbow";
  expect(row(id, 1)).toEqual([["Ramucirumab", 560], ["Paclitaxel", 136]]);
  expect(reg(id).drugs.map((d) => d.extraDays)).toEqual([[15], [8, 15]]);
  expect(iv(id, 1)).toBe(28);
});

it("FOLFIRINOX modificat, adjuvant: fără bolus de 5-FU", () => {
  const id = "gi-pancreas-mfolfirinox-adj";
  expect(row(id, 1)).toEqual([["Oxaliplatin", 144.5], ["Leucovorin", 680], ["Irinotecan", 255], ["5-Fluorouracil", 4080]]);
  expect([iv(id, 1), reg(id).cycles]).toEqual([14, 12]);
});

it("fără alerte de doză la dozele standard", () => {
  for (const id of ["gi-gastric-toga", "gi-gastric-rainbow", "gi-pancreas-mfolfirinox-adj"]) expect([id, at(id, 1).filter((q) => q.doseAlert).length]).toEqual([id, 0]);
});

it("encorafenib + FOLFOX + cetuximab: BREAKWATER, aprobat în UE", () => {
  expect(String(reg("gi-colorectal-058").description)).toMatch(/BREAKWATER; aprobat în UE/);
});

it("999 cicluri înseamnă fără număr fix: nu se afișează", () => {
  expect([999, "999", 0, null, undefined, 12, "4-6"].map(shownCycles)).toEqual(["", "", "", "", "", "12", "4-6"]);
});
