// Deciziile medicului din 27.12.2026, tranșele 3 și 4: greutate mică, darolutamidă, note UE, nivolumab 3 mg/kg.
import { describe, expect, it } from "vitest";
import { cycleIntervalDays } from "../catalog";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { applyPhase } from "../phases";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const at = (id: string, o: { weight?: number; crcl?: number } = {}, c = 1) => calculateRegimen(applyPhase(reg(id), c), { bsa: 1.7, weight: 70, age: 60, crcl: 100, ...o }, {}, c);
const line = (id: string, name: string, o = {}, c = 1) => at(id, o, c).find((q) => q.drug.name === name)!;

describe("greutate mică, după RCP: doar avertisment", () => {
  it.each([
    ["gi-018", "Durvalumab", 30, 20, 1500],
    ["gi-014", "Durvalumab", 36, 20, 1500],
    ["nccn-sclc-ext-002", "Durvalumab", 30, 20, 1500],
    ["gi-018", "Tremelimumab", 40, 4, 300],
  ])("%s, %s: la cel mult %i kg, %i mg/kg", (id, name, kg, per, dose) => {
    const q = line(id, name, { weight: kg });
    expect(q.finalDose).toBe(dose);
    expect(JSON.stringify(q.doseAlert)).toContain(`Doza sugerată: ${kg * per} mg (${per} mg/kg`);
    expect(line(id, name, { weight: kg + 0.5 }).doseAlert).toBeUndefined();
  });
  it("și în întreținerea cu durvalumab", () => {
    for (const [id, c, kg] of [["gi-014", 9, 36], ["nccn-sclc-ext-002", 5, 30], ["gi-018", 2, 30]] as const) expect([id, !!line(id, "Durvalumab", { weight: kg }, c).doseAlert]).toEqual([id, true]);
  });
  it("toate schemele cu durvalumab și tremelimumab au pragul", () => {
    for (const r of CANCER_TYPES.flatMap((t) => t.regimens)) for (const d of r.drugs) if (/^(Durvalumab|Tremelimumab)$/.test(d.name)) expect([r.id, !!(d as { weightDose?: unknown }).weightDose]).toEqual([r.id, true]);
  });
});

it("darolutamidă: 300 mg de două ori pe zi la 15–29, doar ca avertisment", () => {
  const note = (crcl: number) => (line("nccn-gu-201", "Darolutamide", { crcl }).adjustments || []).join(" ");
  for (const c of [29.9, 15]) expect(note(c)).toMatch(/300 mg de două ori pe zi/);
  expect(note(14.9)).toMatch(/nu a fost studiată/);
  expect(note(30)).not.toMatch(/300 mg|studiată/);
  expect(line("nccn-gu-201", "Darolutamide", { crcl: 20 }).finalDose).toBe(600);
});

it("fără indicație colorectală în UE: adagrasib și retifanlimab", () => {
  for (const id of ["gi-colorectal-039", "gi-colorectal-060", "gi-colorectal-053"]) expect([id, /Fără indicație colorectală în UE/.test(String(reg(id).description))]).toEqual([id, true]);
});

it("nivolumab 3 mg/kg + ipilimumab × 4, apoi 240 mg la 14 zile", () => {
  const id = "gi-colorectal-nivo-ipi-2l";
  const row = (c: number) => [at(id, {}, c).map((q) => [q.drug.name, q.finalDose]), cycleIntervalDays(applyPhase(reg(id), c))];
  for (const c of [1, 4]) expect(row(c)).toEqual([[["Nivolumab", 210], ["Ipilimumab", 70]], 21]);
  for (const c of [5, 12]) expect(row(c)).toEqual([[["Nivolumab", 240]], 14]);
  // schema cu doză fixă rămâne neschimbată
  expect(at("gi-colorectal-033").map((q) => q.finalDose)).toEqual([240, 70]);
  expect(at("gi-colorectal-033", {}, 5).map((q) => q.finalDose)).toEqual([480]);
});

it("capecitabină + bevacizumab: 1000 mg/m²; capecitabina singură rămâne 1250", () => {
  expect(at("gi-colorectal-028").map((q) => [q.drug.name, q.finalDose])).toEqual([["Capecitabine", 1700], ["Bevacizumab", 525]]);
  expect(at("gi-colorectal-028").filter((q) => q.doseAlert)).toEqual([]);
  expect(at("gi-colorectal-027")[0].finalDose).toBe(2125);
});

it("nivolumab + ipilimumab: 240 mg în linia 1, 3 mg/kg în linia a 2-a", () => {
  expect([reg("gi-colorectal-033").lineOfTherapy, reg("gi-colorectal-nivo-ipi-2l").lineOfTherapy]).toEqual(["first-line", "second-line"]);
});

it("TCF: cisplatină 100 mg/m² (NCCP 00323) separat de 75 mg/m² (NCCP 00315)", () => {
  const row = (id: string) => at(id).map((q) => [q.drug.name, q.finalDose]);
  // 5-FU: 1000 mg/m²/zi, zilele 1–4, ca în 00315
  expect(row("00323a").slice(0, 2)).toEqual([["Docetaxel", 127.5], ["Cisplatin", 170]]);
  expect(row("00315a").slice(0, 2)).toEqual([["Docetaxel", 127.5], ["Cisplatin", 127.5]]);
  expect(row("00323a")[2]).toEqual(row("00315a")[2]);
  expect(cycleIntervalDays(reg("00323a"))).toBe(21);
  expect(reg("00323a").cycles).toBe(3);
  expect(at("00323a").filter((q) => q.doseAlert)).toEqual([]);
});
