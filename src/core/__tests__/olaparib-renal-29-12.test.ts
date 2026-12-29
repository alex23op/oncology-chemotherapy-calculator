// Olaparib la insuficiență renală (RCP Lynparza, 4.2), decizia medicului din 29.12.2026: doar avertisment.
import { expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { applyPhase } from "../phases";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const IDS: [string, number][] = [["breast-olaparib-brca", 1], ["nccn-ovarian-002", 1], ["nccn-gu-202", 1], ["gi-013", 1], ["gyn-endometrial-durva-olaparib", 7]];
const line = (id: string, c: number, crcl: number) =>
  calculateRegimen(applyPhase(all.find((r) => r.id === id)!, c), { bsa: 1.7, weight: 70, age: 60, crcl }, {}, c).find((q) => q.drug.name === "Olaparib")!;

it("lista cuprinde toate schemele cu olaparib", () => {
  const has = all.filter((r) => [r, ...(r.phases || [])].some((p) => (p.drugs || []).some((d) => d.name === "Olaparib"))).map((r) => r.id);
  expect(has.sort()).toEqual(IDS.map(([id]) => id).sort());
});

it.each(IDS)("%s: 200 mg la 31–50, nerecomandat la cel mult 30, doza neschimbată", (id, c) => {
  const note = (crcl: number) => (line(id, c, crcl).adjustments || []).join(" ");
  for (const x of [50, 40, 31, 30.1]) expect(note(x)).toMatch(/200 mg de două ori pe zi/);
  for (const x of [30, 12]) expect(note(x)).toMatch(/nu este recomandat la 30 mL\/min sau mai puțin/);
  expect(note(50.1)).not.toMatch(/Lynparza|regulă renală/);
  for (const x of [100, 40, 20]) expect(line(id, c, x).finalDose).toBe(300);
});
