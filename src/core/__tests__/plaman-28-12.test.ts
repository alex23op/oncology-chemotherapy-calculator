// Plămân, deciziile medicului din 28.12.2026: întreținere PAPILLON, KEYNOTE-407, PACIFIC, ADRIATIC.
import { expect, it } from "vitest";
import { cycleIntervalDays } from "../catalog";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { applyPhase } from "../phases";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const at = (id: string, c: number, weight = 70) => calculateRegimen(applyPhase(reg(id), c), { bsa: 1.7, weight, age: 60, crcl: 100 }, {}, c);
const row = (id: string, c: number, w = 70) => at(id, c, w).map((q) => [q.drug.name, q.finalDose]);
const iv = (id: string, c: number) => cycleIntervalDays(applyPhase(reg(id), c));

it("PAPILLON: din ciclul 5 fără carboplatină, la 21 de zile", () => {
  const names = (c: number) => applyPhase(reg("esmo-lung-001"), c).drugs.map((d) => d.name);
  expect(names(4)).toEqual(["Pemetrexed", "Carboplatin", "Amivantamab"]);
  for (const c of [5, 20]) expect([names(c), iv("esmo-lung-001", c)]).toEqual([["Pemetrexed", "Amivantamab"], 21]);
});

it("KEYNOTE-407: 4 cicluri cu chimioterapie, apoi pembrolizumab", () => {
  // carboplatină AUC 6: 6 × (100 + 25) = 750 mg
  for (const c of [1, 4]) expect(row("lung-kn407", c)).toEqual([["Pembrolizumab", 200], ["Paclitaxel", 340], ["Carboplatin", 750]]);
  for (const c of [5, 35]) expect(row("lung-kn407", c)).toEqual([["Pembrolizumab", 200]]);
  for (const c of [1, 5]) expect(iv("lung-kn407", c)).toBe(21);
  expect(at("lung-kn407", 1).filter((q) => q.doseAlert)).toEqual([]);
});

it.each([["lung-durvalumab-pacific", 13], ["lung-durvalumab-adriatic", 26]])("%s: 1500 mg la 28 de zile, %i cicluri; avertisment la cel mult 30 kg", (id, n) => {
  expect([row(id, 1), iv(id, 1), reg(id).cycles]).toEqual([[["Durvalumab", 1500]], 28, n]);
  expect(JSON.stringify(at(id, 1, 30)[0].doseAlert)).toContain("Doza sugerată: 600 mg (20 mg/kg");
  expect(at(id, 1, 31)[0].doseAlert).toBeUndefined();
});
