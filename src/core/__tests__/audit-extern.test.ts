// Auditul extern (13.12.2026): constatările corectate, verificate pe date și pe motorul de doze.
// Valorile de referință sunt calculate independent în test (BSA, Calvert, limitele aprobate).
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateDrugDose, calculateRegimen, calvertDose, finalDoseAlert } from "../dose";
import { applyPhase } from "../phases";
import { cycleIntervalDays } from "../catalog";
import { crclCockcroftGault, validateCnp } from "../patient";
import { cnpOwnedByOther, droppedPatientsMessage, savePatients, type SavedPatient } from "../patients";
import { NO_SOLVENT_ROUTE, sheetBasis, sheetBasisChanged } from "../doseStep";
import type { Drug, Regimen } from "../types";

const REG = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r as Regimen] as const)));
const reg = (id: string) => REG.get(id)!;
const PT = { bsa: 1.8, weight: 70, age: 60, crcl: 90 };
const lines = (id: string, cycle: number, pt = PT) => {
  const r = applyPhase(reg(id), cycle);
  return { r, q: calculateRegimen(r, pt, {}, cycle) };
};
const byName = (q: ReturnType<typeof calculateRegimen>, n: string) => q.find((x) => x.drug.name === n)!;

describe("C1: medicamente doar în ciclul 1 sau la N cicluri", () => {
  it("pertuzumab (gi-colorectal-036): 840 mg în ciclul 1, 420 mg din ciclul 2", () => {
    expect(byName(lines("gi-colorectal-036", 1).q, "Pertuzumab").choiceSpec).toMatchObject({ kind: "loading", suggestedId: "loading" });
    expect(byName(lines("gi-colorectal-036", 2).q, "Pertuzumab").choiceSpec).toMatchObject({ kind: "loading", suggestedId: "maintenance" });
    expect(reg("gi-colorectal-036").drugs.find((d) => d.name === "Pertuzumab")!.dosage).toBe("840 mg loading, then 420 mg");
  });
  it("tremelimumab (STRIDE): doar în ciclul 1; în ciclul 2 implicit „Nu se administrează”", () => {
    expect(byName(lines("gi-018", 1).q, "Tremelimumab")).toMatchObject({ selected: true });
    expect(byName(lines("gi-018", 2).q, "Tremelimumab")).toMatchObject({ selected: false, cycleSkipped: true });
    expect(byName(lines("gi-018", 2).q, "Durvalumab").selected).toBe(true);
  });
  it("goserelin 10,8 mg: ciclurile 1, 5, 9 (la 12 săptămâni, cicluri de 21 de zile)", () => {
    const on = [1, 2, 3, 4, 5, 6, 9].filter((c) => byName(lines("nccn-gu-201", c).q, "Goserelin").selected);
    expect(on).toEqual([1, 5, 9]);
    expect(cycleIntervalDays(reg("nccn-gu-201")) * 4).toBe(84);
  });
  it("pe toate schemele: o zi cu „cycle”, „week” sau „only” are o regulă de ciclu", () => {
    const missing: string[] = [];
    for (const r of REG.values()) {
      if ((r as { hidden?: boolean }).hidden) continue;
      const all = [...r.drugs, ...(r.phases || []).flatMap((p) => p.drugs || [])];
      for (const d of all) {
        const day = String(d.day || "");
        if (!/cycle|week|only/i.test(day)) continue;
        // „Weekly” într-o schemă cu ciclu de 7 zile și „Daily for 4 weeks” (oral, continuu) nu sar cicluri
        if ((/^weekly$/i.test(day.trim()) && cycleIntervalDays(r) === 7) || /^daily/i.test(day.trim())) continue;
        const rule = Number(d.everyNthCycle) > 1 || (d.onlyCycles || []).length > 0 || (r.phases || []).length > 0 || /loading|\//.test(String(d.dosage));
        // cetuximab săptămânal (00207b): doza de încărcare „400/250”, apoi săptămânal în ciclu de 7 zile
        if (!rule) missing.push(`${r.id}/${d.name}: ${day}`);
      }
    }
    expect(missing).toEqual([]);
  });
  it("pe toate schemele: zilele 8, 15, 22… din ziua medicamentului au fișă separată (extraDays)", () => {
    const missing: string[] = [];
    for (const r of REG.values()) {
      if ((r as { hidden?: boolean }).hidden) continue;
      const lists: Drug[][] = [r.drugs, ...(r.phases || []).filter((p) => p.drugs?.length).map((p) => p.drugs!)];
      for (const ds of lists)
        for (const d of ds) {
          const day = String(d.day || "");
          if (/\d+\s*[-–]\s*\d+/.test(day)) continue; // zile la rând (oral, perfuzii pe zile)
          if (/\b(po|oral)\b/i.test(String(d.route || ""))) continue; // oral, acasă (leucovorin după metotrexat)
          const extra = new Set([...(d.extraDays || []), ...(d.variants || []).flatMap((v) => v.extraDays || [])]);
          for (const m of day.match(/\b(8|15|22|29|36)\b/g) || []) if (!extra.has(Number(m))) missing.push(`${r.id}/${d.name}: ${day}`);
        }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});

describe("M8, M9: zilele și titlurile din date", () => {
  it("paclitaxel săptămânal (paclitaxel-weekly-met): ciclu de 28 de zile, fișe pentru zilele 8 și 15", () => {
    const r = reg("paclitaxel-weekly-met");
    expect(cycleIntervalDays(r)).toBe(28);
    expect(r.drugs[0].extraDays).toEqual([8, 15]);
  });
  it("bevacizumab și în ziua 15 (gi-colorectal-031)", () => {
    expect(reg("gi-colorectal-031").drugs.find((d) => d.name === "Bevacizumab")!.extraDays).toEqual([15]);
  });
  it("fulvestrant: zilele 1 și 15 în ciclul 1, apoi ziua 1", () => {
    expect(byName(lines("breast-palbociclib-fulv", 1).q, "Fulvestrant").extraAdministrations?.map((x) => x.day)).toEqual([15]);
    expect(byName(lines("breast-palbociclib-fulv", 2).q, "Fulvestrant").extraAdministrations).toBeUndefined();
    expect(cycleIntervalDays(applyPhase(reg("breast-palbociclib-fulv"), 2))).toBe(28);
  });
  it("dostarlimab (gi-colorectal-034): 500 mg la 21 de zile × 4, apoi 1000 mg la 42 de zile", () => {
    expect(byName(lines("gi-colorectal-034", 4).q, "Dostarlimab").finalDose).toBe(500);
    const c5 = lines("gi-colorectal-034", 5);
    expect(byName(c5.q, "Dostarlimab").finalDose).toBe(1000);
    expect(cycleIntervalDays(c5.r)).toBe(42);
  });
  it("metotrexat (Charing Cross, nccn-gtn-001): fișe pentru zilele 3, 5, 7", () => {
    const q = byName(lines("nccn-gtn-001", 1).q, "Methotrexate");
    expect(q.extraAdministrations?.map((x) => x.day)).toEqual([3, 5, 7]);
    expect(q.extraAdministrations?.every((x) => x.finalDose === 50)).toBe(true);
  });
  it("00723a: numele spune AUC4, ca doza", () => {
    const r = reg("00723a");
    expect(r.name).toContain("AUC4");
    expect(r.drugs.find((d) => d.name === "Carboplatin")!.dosage).toBe("AUC4");
  });
});

describe("M1: creatinina sub 0,7 mg/dL în formula Calvert (doar avertisment)", () => {
  it("80 de ani, 45 kg, femeie, creatinină 0,4: doza rămâne, avertismentul dă doza la 0,7", () => {
    const crcl = crclCockcroftGault(80, 45, 0.4, "female");
    expect(crcl).toBeCloseTo((60 * 45 * 0.85) / (72 * 0.4), 1);
    const d = { name: "Carboplatin", dosage: "AUC5", unit: "AUC", route: "IV" } as Drug;
    const r = calculateDrugDose(d, { bsa: 1.4, weight: 45, age: 80, crcl, creatinineMgDl: 0.4 });
    expect(r.finalDose).toBeCloseTo(5 * (crcl + 25), 0); // nemodificată
    const at07 = (60 * 45 * 0.85) / (72 * 0.7);
    const note = (r.adjustments || []).join(" ");
    expect(note).toContain("sub 0,7 mg/dL");
    expect(note).toContain(`clearance aprox. ${Math.round(at07)} mL/min`);
    expect(note).toContain(`doza aprox. ${String(Math.round(5 * (at07 + 25) * 10) / 10).replace(".", ",")} mg`);
    expect(note).toContain("Doza NU a fost modificată");
    // la 0,7 și peste: fără avertisment
    expect((calculateDrugDose(d, { bsa: 1.4, weight: 45, age: 80, crcl: 45, creatinineMgDl: 0.7 }).adjustments || []).join(" ")).not.toContain("sub 0,7");
    // doza Calvert la clearance plafonat
    expect(calvertDose(d, 5, 200)).toBe(750);
  });
});

describe("M2, M4: limitele pe zi", () => {
  const fu = (dosage: string, extra: Partial<Drug> = {}) => ({ name: "5-Fluorouracil", dosage, unit: "mg/m²/day", route: "IV", day: "Days 1-4", administrationDuration: "24 hours CI", ...extra }) as Drug;
  const alert = (d: Drug, perM2: number) => finalDoseAlert({ drug: d, finalDose: perM2 * 1.8, calculatedDose: perM2 * 1.8 }, { bsa: 1.8, weight: 70, crcl: 90, schedule: "q21d" });
  it("5-FU în mg/m²/zi: peste 1200 avertizează, 1000 nu; bolusul zilnic (Mayo) nu intră aici", () => {
    expect(alert(fu("2000"), 2000)?.warning).toContain("limita pe zi de 1200 mg/m²/zi");
    expect(alert(fu("1000"), 1000)).toBeNull();
    expect(alert(fu("1200"), 1200)).toBeNull();
    expect(alert(fu("1250"), 1250)).not.toBeNull();
    expect(alert(fu("425", { administrationDuration: "Bolus", day: "Days 1-5" }), 425)).toBeNull();
  });
  it("5-FU 2600 mg/m² în 24 h (FLOT) și 2400 mg/m² în 46 h: fără limita pe zi", () => {
    expect(alert({ name: "5-Fluorouracil", dosage: "2600", unit: "mg/m²", route: "IV", day: "Days 1-2", administrationDuration: "24 h, din ziua 1" } as Drug, 2600)).toBeNull();
    expect(alert({ name: "5-Fluorouracil", dosage: "2400", unit: "mg/m²", route: "IV", day: "Days 1-3", administrationDuration: "46 h (doza totală, infuzor)" } as Drug, 2400)).toBeNull();
  });
  it("topotecan i.v. zilnic: peste 1,5 mg/m²/zi avertizează; oral 2,3 și săptămânal 4 nu", () => {
    const iv = { name: "Topotecan", dosage: "1.5", unit: "mg/m²", route: "IV", day: "Days 1-5" } as Drug;
    expect(alert(iv, 3)?.warning).toContain("limita pe zi de 1.5 mg/m²/zi");
    expect(alert(iv, 1.5)).toBeNull();
    expect(alert({ ...iv, route: "PO", dosage: "2.3" }, 2.3)).toBeNull();
    expect(alert({ ...iv, day: "Days 1, 8, 15", dosage: "4" }, 4)).toBeNull();
    expect(alert({ ...iv, day: "Days 1, 8, 15", dosage: "4" }, 4.5)).not.toBeNull();
  });
});

describe("M3: paclitaxelul săptămânal recunoscut după zile", () => {
  it("KEYNOTE-B96 (la 42 de zile) și 00696a (la 28 de zile): 175 mg/m² avertizează, 80 nu", () => {
    for (const id of ["gyn-ovarian-kn-b96", "00696a"]) {
      const r = reg(id);
      const d = r.drugs.find((x) => x.name === "Paclitaxel")!;
      const cx = { bsa: 1.8, weight: 70, crcl: 90, schedule: r.schedule };
      expect(finalDoseAlert({ drug: d, finalDose: 175 * 1.8, calculatedDose: 80 * 1.8 }, cx), id).not.toBeNull();
      expect(finalDoseAlert({ drug: d, finalDose: 80 * 1.8, calculatedDose: 80 * 1.8 }, cx), id).toBeNull();
    }
  });
  it("nab-paclitaxel în zilele 1, 8, 15 (gi-012): limita săptămânală 125 mg/m² (RCP Abraxane)", () => {
    const r = reg("gi-012");
    const d = r.drugs.find((x) => x.name === "nab-Paclitaxel")!;
    const cx = { bsa: 1.8, weight: 70, crcl: 90, schedule: r.schedule };
    expect(finalDoseAlert({ drug: d, finalDose: 125 * 1.8, calculatedDose: 125 * 1.8 }, cx)).toBeNull();
    expect(finalDoseAlert({ drug: d, finalDose: 150 * 1.8, calculatedDose: 125 * 1.8 }, cx)).not.toBeNull();
    const q3w = { name: "nab-Paclitaxel", dosage: "260", unit: "mg/m²", route: "IV", day: "Day 1" } as Drug;
    expect(finalDoseAlert({ drug: q3w, finalDose: 260 * 1.8, calculatedDose: 260 * 1.8 }, { ...cx, schedule: "Every 21 days" })).toBeNull();
  });
  it("paclitaxel la 14 zile (dose-dense 175): fără avertisment; la 21 de zile 175 fără avertisment", () => {
    const d = { name: "Paclitaxel", dosage: "175", unit: "mg/m²", route: "IV", day: "Day 1" } as Drug;
    expect(finalDoseAlert({ drug: d, finalDose: 175 * 1.8, calculatedDose: 175 * 1.8 }, { bsa: 1.8, weight: 70, crcl: 90, schedule: "q14d" })).toBeNull();
    expect(finalDoseAlert({ drug: d, finalDose: 175 * 1.8, calculatedDose: 175 * 1.8 }, { bsa: 1.8, weight: 70, crcl: 90, schedule: "Every 21 days" })).toBeNull();
    expect(finalDoseAlert({ drug: d, finalDose: 210 * 1.8, calculatedDose: 175 * 1.8 }, { bsa: 1.8, weight: 70, crcl: 90, schedule: "q14d" })).not.toBeNull();
  });
});

describe("M10 și minorele", () => {
  const P = (cnp: string, lastName: string, firstName: string, savedAt = 1): SavedPatient => ({ id: cnp, cnp, lastName, firstName, savedAt }) as SavedPatient;
  it("același CNP la alt nume", () => {
    const list = [P("1960515400012", "Popescu", "Ion")];
    expect(cnpOwnedByOther(list, "1960515400012", { lastName: "Ionescu", firstName: "Maria" })?.lastName).toBe("Popescu");
    expect(cnpOwnedByOther(list, "1960515400012", { lastName: "POPESCU", firstName: "ion" })).toBeNull();
    expect(cnpOwnedByOther(list, "2960515400014", { lastName: "Ionescu", firstName: "Maria" })).toBeNull();
  });
  it("lista plină: pacienții scoși sunt raportați", () => {
    const store = { setItem: () => {} };
    const list = [P("a", "A", "X", 1), P("b", "B", "Y", 2), P("c", "C", "Z", 3)];
    const dropped = savePatients(list, store, 2);
    expect(dropped.map((p) => p.lastName)).toEqual(["A"]);
    expect(droppedPatientsMessage(dropped)).toContain("A X");
    expect(savePatients(list, store, 3)).toEqual([]);
  });
  it("CNP cu codul de județ 47 și 48 (fostele sectoare 7 și 8 ale Bucureștiului)", () => {
    const check = (s12: string) => {
      const k = "279146358279";
      const r = [...s12].reduce((a, c, i) => a + Number(c) * Number(k[i]), 0) % 11;
      return s12 + (r === 10 ? 1 : r);
    };
    expect(validateCnp(check("140051547001"))).toEqual({ isValid: true });
    expect(validateCnp(check("240051548001"))).toEqual({ isValid: true });
    expect(validateCnp(check("140051549001"))).toEqual({ isValid: false, reason: "county" });
  });
  it("sexul „F” din datele vechi: factorul 0,85 în Cockcroft-Gault", () => {
    expect(crclCockcroftGault(60, 70, 1, "F")).toBe(crclCockcroftGault(60, 70, 1, "female"));
    expect(crclCockcroftGault(60, 70, 1, "male")).toBeGreaterThan(crclCockcroftGault(60, 70, 1, "F"));
  });
});

describe("C2: amprenta fișei", () => {
  const pd = { bsa: 1.8, weight: "70", weightUnit: "kg", age: "60", creatinineClearance: 90, creatinine: "1", creatinineUnit: "mg/dL" };
  const w = { key: "k", choices: {}, saved: null };
  const at = sheetBasis(pd, w);
  it("datele pacientului și dozele aceluiași ciclu schimbă amprenta", () => {
    expect(sheetBasisChanged(at, sheetBasis({ ...pd }, { ...w }))).toBe(false);
    expect(sheetBasisChanged(at, sheetBasis({ ...pd, weight: "60" }, w))).toBe(true);
    expect(sheetBasisChanged(at, sheetBasis({ ...pd, creatinine: "1.2" }, w))).toBe(true);
    expect(sheetBasisChanged(at, sheetBasis(pd, { ...w, saved: [{ finalDose: 100 }] }))).toBe(true);
    expect(sheetBasisChanged(at, sheetBasis(pd, { ...w, omitted: { "0": true } }))).toBe(true);
    // ordinea cheilor nu contează
    expect(sheetBasisChanged(at, sheetBasis(pd, { saved: null, choices: {}, key: "k" }))).toBe(false);
  });
  it("dozele altui ciclu (altă cheie) nu contează; fără amprentă (sesiune veche) nu se verifică", () => {
    expect(sheetBasisChanged(at, sheetBasis(pd, { key: "alt ciclu", choices: {}, saved: null }))).toBe(false);
    // dozele salvate sau modificate pentru noul ciclu, diferite de cele de pe fișă: fișa nu mai e valabilă
    expect(sheetBasisChanged(at, sheetBasis(pd, { key: "alt ciclu", choices: {}, saved: [{ finalDose: 80 }] }))).toBe(true);
    expect(sheetBasisChanged(at, sheetBasis(pd, { key: "alt ciclu", choices: {}, saved: null, omitted: { "1": true } }))).toBe(true);
    const at2 = sheetBasis(pd, { key: "k", choices: { "r|0": 100 }, saved: null });
    expect(sheetBasisChanged(at2, sheetBasis(pd, { key: "alt ciclu", choices: { "r|0": 100 }, saved: null }))).toBe(false);
    expect(sheetBasisChanged(at, sheetBasis({ ...pd, weight: "60" }, { key: "alt ciclu" }))).toBe(true);
    expect(sheetBasisChanged(null, sheetBasis({ ...pd, weight: "60" }, w))).toBe(false);
  });
});

describe("solventul pe fișă (14.12.2026)", () => {
  it("fără solvent doar la administrarea orală, i.m. și s.c.", () => {
    for (const r of ["PO", "po", "Oral", "IM", "i.m.", "SC", "SQ", "s.c."]) expect(NO_SOLVENT_ROUTE.test(r), r).toBe(true);
    for (const r of ["IV", "IM/IV", ""]) expect(NO_SOLVENT_ROUTE.test(r), r).toBe(false);
  });
});
