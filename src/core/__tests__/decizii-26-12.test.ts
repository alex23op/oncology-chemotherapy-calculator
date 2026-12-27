// Deciziile medicului din foaia „Verificarea schemelor Onco-Cal”, fila „Decizii” (26.12.2026).
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { cycleIntervalDays } from "../catalog";
import { applyPhase } from "../phases";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const pt = { bsa: 2, weight: 70, age: 50, crcl: 100 };
const calc = (id: string, cycle = 1) => calculateRegimen(reg(id), pt, {}, cycle);
const row = (q: ReturnType<typeof calc>[number]) => [q.drug.name, q.finalDose, q.drug.day, q.pendingChoice];

describe("deciziile din 26.12.2026", () => {
  it("1: SCLC limitat, două scheme fixe, fără alegerea 60–80", () => {
    expect(calc("nccn-sclc-lim-001").map(row)).toEqual([["Cisplatin", 150, "Day 1", false], ["Etoposide", 200, "Days 1-3", false]]);
    expect(calc("lung-sclc-lim-60-120").map(row)).toEqual([["Cisplatin", 120, "Day 1", false], ["Etoposide", 240, "Days 1-3", false]]);
  });
  it("2: ovar, bevacizumab din ciclul 2, activabil în ciclul 1; întreținere până la 22", () => {
    const at = (c: number) => calculateRegimen(applyPhase(reg("nccn-ovarian-001"), c), pt, {}, c).find((q) => q.drug.name === "Bevacizumab")!;
    expect([at(1).selected, at(1).cycleSkipped, at(1).finalDose]).toEqual([false, true, 1050]);
    for (const c of [2, 6, 7, 22]) expect([c, at(c).selected, at(c).finalDose]).toEqual([c, true, 1050]);
  });
  it("4: EMA-CO pentru metastaze cerebrale: metotrexat 1000 mg/m² în 24 h, acid folinic varianta A", () => {
    const q = calc("gyn-gtn-emaco-cns");
    const m = q.find((x) => x.drug.name === "Methotrexate")!;
    expect([m.finalDose, m.drug.administrationDuration, m.doseAlert]).toEqual([2000, "24 h infusion", undefined]);
    const l = q.find((x) => x.drug.name === "Leucovorin")!;
    expect(l.finalDose).toBe(15);
    expect(l.drug.notes).toMatch(/8 ore × 9 doze, începând la 32 h/);
    // schema standard rămâne la 300 mg/m²
    expect(calc("nccn-gtn-002").find((x) => x.drug.name === "Methotrexate")!.finalDose).toBe(600);
    // vincristină 1 mg/m² (27.12.2026); în EMA-CO rămâne 0,8
    const v = q.find((x) => x.drug.name === "Vincristine")!;
    expect([v.extraAdministrations?.map((x) => [x.day, x.finalDose]), v.drug.notes]).toEqual([[[8, 2]], "Interval 0,8–1 mg/m²; maximum 2 mg"]);
    expect(reg("nccn-gtn-002").drugs.find((d) => d.name === "Vincristine")!.dosage).toBe("0.8");
    // restul medicamentelor, identice cu EMA-CO
    const rest = (id: string) => reg(id).drugs.filter((d) => !/Methotrexate|Leucovorin|Vincristine/.test(d.name));
    expect(rest("gyn-gtn-emaco-cns")).toEqual(rest("nccn-gtn-002"));
  });
  it("6: metotrexat 1 mg/kg, separat de 50 mg fix; acid folinic la 30, respectiv 24 de ore", () => {
    const kg = calc("gyn-gtn-mtx-1mgkg");
    expect([kg[0].finalDose, kg[0].extraAdministrations?.map((x) => [x.day, x.finalDose])]).toEqual([70, [[3, 70], [5, 70], [7, 70]]]);
    expect(kg[1].drug.notes).toMatch(/30 de ore/);
    expect(calc("nccn-gtn-001")[0].finalDose).toBe(50);
    expect(calc("nccn-gtn-001")[1].drug.notes).toMatch(/24 de ore/);
  });
  it("8: toripalimab 240 mg la 21 de zile și 3 mg/kg la 14 zile", () => {
    expect([calc("gi-colorectal-055")[0].finalDose, cycleIntervalDays(reg("gi-colorectal-055"))]).toEqual([240, 21]);
    expect([calc("gi-colorectal-toripalimab-q14d")[0].finalDose, cycleIntervalDays(reg("gi-colorectal-toripalimab-q14d"))]).toEqual([210, 14]);
  });
  it("5: FLOT + durvalumab: FLOT în zilele 1 și 15, 2 + 2 cicluri, apoi durvalumab singur (27.12.2026)", () => {
    const r = reg("gi-gastric-flot-durvalumab");
    const at = (c: number, weight = 70) => calculateRegimen(applyPhase(r, c), { ...pt, weight }, {}, c);
    for (const c of [1, 2, 3, 4]) {
      expect(at(c).map((q) => [q.drug.name, q.finalDose, q.extraAdministrations?.map((x) => [x.day, x.finalDose])])).toEqual([
        ["Durvalumab", 1500, undefined],
        ["Docetaxel", 100, [[15, 100]]],
        ["Oxaliplatin", 170, [[15, 170]]],
        ["Leucovorin", 400, [[15, 400]]],
        ["5-Fluorouracil", 5200, [[15, 5200]]],
      ]);
      expect(at(c).filter((q) => q.doseAlert).map((q) => q.doseAlert)).toEqual([]);
    }
    for (const c of [5, 14]) expect(at(c).map((q) => [q.drug.name, q.finalDose])).toEqual([["Durvalumab", 1500]]);
    expect([r.cycles, cycleIntervalDays(applyPhase(r, 1)), cycleIntervalDays(applyPhase(r, 5))]).toEqual([14, 28, 28]);
    // la 30 kg sau mai puțin: avertisment cu 20 mg/kg; doza nu se schimbă singură
    expect(JSON.stringify(at(1, 30)[0].doseAlert)).toMatch(/600 mg \(20 mg\/kg/);
    expect([at(1, 30)[0].finalDose, at(1, 31)[0].doseAlert]).toEqual([1500, undefined]);
    // oxaliplatina se diluează doar în glucoză 5%
    expect(at(1).map((q) => q.selectedSolventType)[2]).toBe("D5W");
    // FLOT singur rămâne la 14 zile
    expect(cycleIntervalDays(reg("gi-008"))).toBe(14);
  });
  it("18: dactinomicina puls rămâne la rezistență la metotrexat, fără nota NCCN (27.12.2026)", () => {
    expect([reg("esmo-gtn-004").drugs[0].notes, reg("esmo-gtn-004").description]).toEqual(["Puls la 14 zile, maximum 2 mg", "Low-risk GTN, methotrexate resistance (ESMO 2024 alternative)"]);
  });
  it("oxaliplatina și trastuzumab deruxtecan: glucoză 5% în toate schemele, pe toate fazele (27.12.2026)", () => {
    let n = 0;
    for (const r of CANCER_TYPES.flatMap((t) => t.regimens))
      for (const c of [1, 5, 9, 13]) {
        for (const q of calculateRegimen(applyPhase(r, c), pt, {}, c))
          if (/oxaliplatin|deruxtecan/i.test(q.drug.name)) {
            n++;
            expect([r.id, c, q.selectedSolventType]).toEqual([r.id, c, "D5W"]);
          }
      }
    expect(n).toBeGreaterThan(80);
    expect(reg("gyn-gtn-emaco-cns").drugs.find((d) => d.name === "Methotrexate")!.dilution).toBe("1000 mL NaCl");
  });
  it("carboplatina în glucoză 5% în toate schemele (27.12.2026)", () => {
    let n = 0;
    for (const r of CANCER_TYPES.flatMap((t) => t.regimens))
      for (const c of [1, 5])
        for (const q of calculateRegimen(applyPhase(r, c), pt, {}, c))
          if (q.drug.name === "Carboplatin") {
            n++;
            expect([r.id, q.selectedSolventType]).toEqual([r.id, "D5W"]);
          }
    expect(n).toBeGreaterThan(40);
  });
  it("fără indicație în UE: lurbinectedin singur, sotorasib și tucatinib colorectal (27.12.2026)", () => {
    for (const id of ["nccn-sclc-2l-002", "gi-colorectal-040", "gi-colorectal-061", "gi-colorectal-057"]) expect([id, /Fără indicație/.test(String(reg(id).description))]).toEqual([id, true]);
  });
  it("dozele care rămân: panitumumab 9 mg/kg, bevacizumab 15 mg/kg la TCAP", () => {
    expect(calc("gi-colorectal-012")[2].finalDose).toBe(630);
    expect(calc("tcap-bev-neoadj")[2].finalDose).toBe(1050);
  });
});
