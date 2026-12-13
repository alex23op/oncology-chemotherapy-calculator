// Deciziile clinice din 05.12.2026 (docs/pas5/DECIZII-CLINICE.md): regulile renale și limitele,
// verificate la granițele fiecărui interval. Aplicația nu modifică niciodată singură doza.
import { describe, expect, it } from "vitest";
import { calculateDrugDose, finalDoseAlert } from "../dose";
import type { Drug } from "../types";

const drug = (name: string, dosage: string, unit = "mg/m²", route = "IV"): Drug => ({ name, dosage, unit, route } as Drug);
const BSA = 1.8;
/** Avertismentele renale (și restul notelor) la un clearance dat. */
const notes = (d: Drug, crcl: number, extra: { cycle?: number; creatinineMgDl?: number; weight?: number } = {}) =>
  (calculateDrugDose(d, { bsa: BSA, weight: extra.weight ?? 70, age: 60, crcl, cycle: extra.cycle, creatinineMgDl: extra.creatinineMgDl }).adjustments || []).join(" | ");
const CONTRA = "este contraindicat";
const NOT_REC = "nu este recomandat";

describe("reguli renale (05.12.2026)", () => {
  it("cisplatină: contraindicată sub 60 mL/min; creatinina ≥ 1,5 mg/dL de la ciclul 2", () => {
    const d = drug("Cisplatin", "75");
    expect(notes(d, 59)).toContain(CONTRA);
    expect(notes(d, 59.4)).toContain(CONTRA);
    expect(notes(d, 59.6)).toContain(CONTRA); // orice valoare sub prag (decizia din 05.12.2026)
    expect(notes(d, 59.6)).toContain("59,6 mL/min");
    expect(notes(d, 59.96)).toContain("59,9 mL/min"); // trunchiat, nu „60”
    expect(notes(d, 60)).toBe("");
    expect(notes(d, 25)).toContain(CONTRA);
    expect(notes(d, 80, { cycle: 2, creatinineMgDl: 1.5 })).toContain("Pentru repetarea curei: creatinina < 1,5 mg/dL și BUN < 25 mg/dL. Verificați.");
    expect(notes(d, 80, { cycle: 2, creatinineMgDl: 1.49 })).toBe("");
    expect(notes(d, 80, { cycle: 1, creatinineMgDl: 2 })).toBe("");
  });
  it("capecitabină: contraindicată sub 30; 30–50 reducere 25% doar la 1250 mg/m²; la 1000 doar verificare", () => {
    expect(notes(drug("Capecitabine", "1250", "mg/m²", "PO"), 29)).toContain(CONTRA);
    expect(notes(drug("Capecitabine", "1250", "mg/m²", "PO"), 30)).toContain("reducere de 25%");
    expect(notes(drug("Capecitabine", "1250", "mg/m²", "PO"), 50)).toContain("reducere de 25%");
    expect(notes(drug("Capecitabine", "1250", "mg/m²", "PO"), 51)).toBe("");
    expect(notes(drug("Capecitabine", "1250", "mg/m²", "PO"), 50.4)).toBe(""); // „până la 50 inclusiv”
    expect(notes(drug("Capecitabine", "1250", "mg/m²", "PO"), 29.9)).toContain(CONTRA);
    const c1000 = notes(drug("Capecitabine", "1000", "mg/m²", "PO"), 40);
    expect(c1000).toContain("la doza de start de 1000 mg/m² nu se reduce doza");
    expect(c1000).not.toContain("reducere de");
    expect(notes(drug("Capecitabine", "1000", "mg/m²", "PO"), 29)).toContain(CONTRA);
  });
  it("pemetrexed: „nerecomandat” sub 45, fără doză sugerată 0", () => {
    const n = notes(drug("Pemetrexed", "500"), 44);
    expect(n).toContain(NOT_REC);
    expect(n).not.toContain(CONTRA);
    expect(notes(drug("Pemetrexed", "500"), 44.9)).toContain(NOT_REC);
    expect(notes(drug("Pemetrexed", "500"), 45)).toContain("clearance sub 50 mL/min: verifică RCP/protocolul");
    expect(notes(drug("Pemetrexed", "500"), 49.9)).toContain("clearance sub 50 mL/min");
    expect(notes(drug("Pemetrexed", "500"), 50)).toBe("");
  });
  it("topotecan i.v.: 20–39 → 0,75 mg/m²/zi; sub 20 nerecomandat; de la 40 nimic", () => {
    const d = drug("Topotecan", "1.5");
    expect(notes(d, 39)).toContain("0,75 mg/m²/zi (aprox. 1,4 mg/zi)");
    expect(notes(d, 20)).toContain("0,75 mg/m²/zi");
    expect(notes(d, 19)).toContain(NOT_REC);
    expect(notes(d, 40)).toBe("");
    expect(notes(d, 59)).toBe("");
  });
  it("topotecan oral: 30–49 → 1,9 mg/m²/zi; sub 30 fără doză stabilită", () => {
    const d = drug("Topotecan", "2.3", "mg/m²", "PO");
    expect(notes(d, 49)).toContain("1,9 mg/m²/zi");
    expect(notes(d, 30)).toContain("1,9 mg/m²/zi");
    expect(notes(d, 29)).toContain("nu există doză stabilită pentru forma orală");
    expect(notes(d, 50)).toBe("");
  });
  it("etopozid: peste 50 nimic; 15–50 reducere 25%; sub 15 verifică RCP", () => {
    const d = drug("Etoposide", "100");
    expect(notes(d, 51)).toBe("");
    expect(notes(d, 50)).toContain("reducere de 25%");
    expect(notes(d, 50.6)).toBe(""); // peste 50: doza întreagă
    expect(notes(d, 15)).toContain("reducere de 25%");
    expect(notes(d, 14)).toContain("Etoposide: verifică RCP.");
  });
  it("metotrexat: ≥ 100 mg/m² contraindicat sub 60; sub 100 mg/m² și monoterapia în mg/kg: verificare la 30–49, contraindicat sub 30", () => {
    expect(notes(drug("Methotrexate", "300"), 59)).toContain(CONTRA);
    expect(notes(drug("Methotrexate", "100"), 59)).toContain(CONTRA);
    expect(notes(drug("Methotrexate", "300"), 60)).toBe("");
    expect(notes(drug("Methotrexate", "99"), 59)).toBe("");
    expect(notes(drug("Methotrexate", "99"), 50)).toBe("");
    expect(notes(drug("Methotrexate", "99"), 49.9)).toContain("clearance sub 50 mL/min: verifică RCP/protocolul");
    expect(notes(drug("Methotrexate", "99"), 30)).toContain("clearance sub 50 mL/min");
    expect(notes(drug("Methotrexate", "99"), 29.6)).toContain(CONTRA);
    expect(notes(drug("Methotrexate", "99"), 29)).toContain(CONTRA);
    const mono = drug("Methotrexate", "0.4-1.0", "mg/kg", "IM/IV");
    expect(notes(mono, 45)).toContain("clearance sub 50 mL/min");
    expect(notes(mono, 50)).toBe("");
    expect(notes(mono, 29)).toContain(CONTRA);
  });
  it("bleomicină: treptele din prospect (auditul extern M7, 13.12.2026); sub 10 → 50%", () => {
    const d = drug("Bleomycin", "30", "units");
    expect(notes(d, 51)).toBe("");
    expect(notes(d, 50)).toContain("reducere de 30%"); // 40–50 → 70%, 50 inclus
    expect(notes(d, 40)).toContain("reducere de 30%");
    expect(notes(d, 39.9)).toContain("reducere de 40%"); // 30–40 → 60%
    expect(notes(d, 30)).toContain("reducere de 40%");
    expect(notes(d, 29)).toContain("reducere de 45%"); // 20–30 → 55%
    expect(notes(d, 19)).toContain("reducere de 55%"); // 10–20 → 45%
    expect(notes(d, 10)).toContain("reducere de 55%");
    expect(notes(d, 9)).toContain("reducere de 50%");
    expect(notes(d, 40)).toContain("aprox. 21 unități"); // bleomicina e în unități, nu în mg
  });
  it("ciclofosfamidă: sub 10 → 50%; 10–50 avertismentul general", () => {
    const d = drug("Cyclophosphamide", "600");
    expect(notes(d, 9)).toContain("reducere de 50%");
    expect(notes(d, 10)).toContain("Aplicația nu are regulă renală pentru Cyclophosphamide");
    expect(notes(d, 50)).toContain("Aplicația nu are regulă renală"); // „10–50” include 50
    expect(notes(d, 51)).toBe("");
  });
  it("oxaliplatină: contraindicată sub 30; 30–60 nimic", () => {
    expect(notes(drug("Oxaliplatin", "130"), 29)).toContain(CONTRA);
    expect(notes(drug("Oxaliplatin", "130"), 30)).toBe("");
    expect(notes(drug("Oxaliplatin", "130"), 59)).toBe("");
  });
  it("carboplatină (AUC): sub 60 mielosupresie; sub 30 contraindicată cu excepția beneficiului", () => {
    const d = drug("Carboplatin", "AUC5", "AUC");
    expect(notes(d, 59)).toContain("risc crescut de mielosupresie severă");
    expect(notes(d, 30)).toContain("risc crescut de mielosupresie severă");
    expect(notes(d, 29)).toContain("contraindicată, cu excepția cazului în care beneficiul depășește riscul");
    expect(notes(d, 60)).toBe("");
  });
  it("ifosfamidă, gemcitabină: avertismentul general sub 50; anticorpii (-mab, -cept) fără avertisment", () => {
    expect(notes(drug("Ifosfamide", "1500"), 49)).toContain("Aplicația nu are regulă renală pentru Ifosfamide");
    expect(notes(drug("Gemcitabine", "1000"), 49)).toContain("Aplicația nu are regulă renală pentru Gemcitabine");
    expect(notes(drug("Gemcitabine", "1000"), 50)).toBe("");
    expect(notes(drug("Bevacizumab", "5", "mg/kg"), 20)).toBe("");
  });
  it("clearance necunoscut: se spune că regula renală nu a fost evaluată", () => {
    expect(notes(drug("Etoposide", "100"), 0)).toContain("ajustarea renală pentru Etoposide nu a fost evaluată");
    expect(notes(drug("Gemcitabine", "1000"), 0)).toBe("");
  });
  it("o doză invalidă (negativă, NaN) rămâne 0, nu se calculează", () => {
    for (const [dosage, unit] of [["-5", "mg"], ["-75", "mg/m²"]] as const) {
      const r = calculateDrugDose(drug("Foo", dosage, unit), { bsa: BSA, weight: 70, age: 60, crcl: 80 });
      expect([r.calculatedDose, r.finalDose]).toEqual([0, 0]);
    }
  });
  it("doza nu se modifică niciodată", () => {
    const r = calculateDrugDose(drug("Cisplatin", "75"), { bsa: BSA, weight: 70, age: 60, crcl: 20 });
    expect(r.finalDose).toBe(135);
  });
});

describe("limite (05.12.2026)", () => {
  const alert = (d: Drug, finalDose: number, cx = { bsa: BSA, weight: 70, crcl: 90, schedule: "q21d" }) => finalDoseAlert({ drug: d, finalDose }, cx);
  it("ciclofosfamidă: avertisment peste 600 mg/m²", () => {
    expect(alert(drug("Cyclophosphamide", "600"), 600 * BSA)).toBeNull();
    expect(alert(drug("Cyclophosphamide", "600"), 601 * BSA)?.warning).toContain("depășește limita recomandată de 600 mg/m²");
  });
  it("metotrexat: plafonul categoriei dozei din schemă", () => {
    expect(alert(drug("Methotrexate", "300"), 1000 * BSA)).toBeNull();
    expect(alert(drug("Methotrexate", "300"), 1001 * BSA)?.warning).toContain("limita recomandată de 1000 mg/m²");
    expect(alert(drug("Methotrexate", "0.4-1.0", "mg/kg", "IM/IV"), 101 * BSA)?.warning).toContain("limita recomandată de 100 mg/m²");
  });
  it("topotecan: avertisment peste 4 mg/m², și la forma orală", () => {
    expect(alert(drug("Topotecan", "2.3", "mg/m²", "PO"), 4.1 * BSA)?.warning).toContain("limita recomandată de 4 mg/m²");
    expect(alert(drug("Topotecan", "1.5"), 4 * BSA)).toBeNull();
  });
  it("carboplatină: avertisment peste 1000 mg doză totală", () => {
    const d = drug("Carboplatin", "AUC7", "AUC");
    const r = calculateDrugDose(d, { bsa: BSA, weight: 90, age: 40, crcl: 130 });
    expect(r.calculatedDose).toBe(1050);
    expect(r.doseAlert?.warning).toContain("doza totală maximă recomandată de 1000 mg");
    expect(alert(d, 1000.04, { bsa: BSA, weight: 90, crcl: 130, schedule: "q21d" })).toBeNull();
    expect(alert(d, 1001, { bsa: BSA, weight: 90, crcl: 130, schedule: "q21d" })?.warning).toContain("1000 mg");
  });
  it("bevacizumab: avertisment peste 15 mg/kg și peste 1500 mg", () => {
    const d = drug("Bevacizumab", "15", "mg/kg");
    expect(calculateDrugDose(d, { bsa: BSA, weight: 100, age: 60, crcl: 90 }).doseAlert).toBeUndefined(); // 1500 mg
    expect(calculateDrugDose(d, { bsa: BSA, weight: 110, age: 60, crcl: 90 }).doseAlert?.warning).toContain("doza totală maximă recomandată de 1500 mg");
    expect(alert(d, 16 * 70, { bsa: BSA, weight: 70, crcl: 90, schedule: "q21d" })?.warning).toContain("limita recomandată de 15 mg/kg");
  });
});

import { CANCER_TYPES } from "../data";
import { calculateRegimen, chosenIntervalDays, choiceKey, variantKey } from "../dose";
const REG = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));
const PT = { bsa: BSA, weight: 70, age: 60, crcl: 90 };
const line = (id: string, name: string, choices: Record<string, number> = {}, cycle = 1) => {
  const r = REG.get(id)!;
  const i = r.drugs.findIndex((d) => d.name === name);
  return { r, i, q: calculateRegimen(r, PT, choices, cycle)[i] };
};

describe("schemele (05.12.2026)", () => {
  it("topotecan: schema i.v. și schema orală separate", () => {
    expect(REG.get("nccn-sclc-2l-001")!.drugs[0]).toMatchObject({ dosage: "1.5", route: "IV" });
    expect(REG.get("nccn-sclc-2l-001-po")!).toMatchObject({ name: "Topotecan oral", schedule: "Days 1-5 every 21 days" });
    expect(REG.get("nccn-sclc-2l-001-po")!.drugs[0]).toMatchObject({ dosage: "2.3", route: "PO" });
  });
  it("pembrolizumab: alegerea între 200 mg/21 de zile și 400 mg/42 de zile", () => {
    const { r, i, q } = line("nccn-lung-met-003", "Pembrolizumab");
    expect(q.pendingChoice).toBe(true);
    expect(q.variantSpec?.kind).toBe("variant");
    expect(chosenIntervalDays(r, {})).toBeNull();
    const q400 = line("nccn-lung-met-003", "Pembrolizumab", { [variantKey(r.id, i)]: 1 }).q;
    expect(q400).toMatchObject({ pendingChoice: false, finalDose: 400, variantId: "q6w" });
    expect(chosenIntervalDays(r, { [variantKey(r.id, i)]: 1 })).toBe(42);
    expect(chosenIntervalDays(r, { [variantKey(r.id, i)]: 0 })).toBe(21);
  });
  it("trastuzumab: 8 mg/kg încărcare la ciclul 1, 6 mg/kg apoi", () => {
    for (const id of ["gi-colorectal-036", "gi-colorectal-056", "gi-colorectal-057"]) {
      const { q } = line(id, "Trastuzumab", {}, 2);
      expect(q.choiceSpec).toMatchObject({ kind: "loading", suggestedId: "maintenance" });
      expect(q.choiceSpec?.options.map((o) => o.value)).toEqual([8, 6]);
      expect(q.drug.notes).toBeUndefined();
    }
  });
  it("cetuximab în schemele EXTREME (ORL, 21 de zile): zilele 8 și 15 cu 250 mg/m²", () => {
    for (const id of ["00418a", "00417a"]) {
      const { r, i } = line(id, "Cetuximab");
      const q = line(id, "Cetuximab", { [choiceKey(r.id, i)]: 250 }, 2).q;
      expect(q.drug.day).toBe("Day 1");
      expect(q.extraAdministrations?.map((x) => x.day)).toEqual([8, 15]);
    }
  });
  it("paclitaxel + cetuximab (ORL, 28 de zile): cetuximab 500 mg/m² în zilele 1 și 15, fără alegere, fără alarmă; paclitaxel 1, 8, 15", () => {
    const { q } = line("00696a", "Cetuximab");
    expect(q).toMatchObject({ pendingChoice: false, choiceSpec: null, finalDose: 900 });
    expect(q.drug.day).toBe("Day 1");
    expect(q.doseAlert).toBeUndefined();
    expect(q.extraAdministrations).toEqual([{ day: 15, dosage: 500, calculatedDose: 900, finalDose: 900 }]);
    const p = line("00696a", "Paclitaxel").q;
    expect(p.drug.day).toBe("Day 1");
    expect(p.extraAdministrations).toEqual([
      { day: 8, dosage: 80, calculatedDose: 144, finalDose: 144 },
      { day: 15, dosage: 80, calculatedDose: 144, finalDose: 144 },
    ]);
  });
  it("cetuximab la 21 de zile (CAPEOX): zilele 8 și 15 cu 250 mg/m²", () => {
    const { r, i } = line("gi-colorectal-011", "Cetuximab");
    const q = line("gi-colorectal-011", "Cetuximab", { [choiceKey(r.id, i)]: 400 }).q;
    expect(q.finalDose).toBe(720);
    expect(q.extraAdministrations).toEqual([
      { day: 8, dosage: 250, calculatedDose: 450, finalDose: 450 },
      { day: 15, dosage: 250, calculatedDose: 450, finalDose: 450 },
    ]);
  });
  it("cetuximab la 14 zile (FOLFOX): varianta săptămânală (zilele 1 și 8) sau 500 mg/m² la 2 săptămâni", () => {
    const { r, i, q } = line("gi-colorectal-008", "Cetuximab");
    expect(q.pendingChoice).toBe(true);
    expect(q.variantSpec?.options.map((o) => o.id)).toEqual(["weekly", "q2w"]);
    const weekly = line("gi-colorectal-008", "Cetuximab", { [variantKey(r.id, i)]: 0, [choiceKey(r.id, i)]: 250 }, 2).q;
    expect(weekly).toMatchObject({ pendingChoice: false, finalDose: 450, variantId: "weekly" });
    expect(weekly.extraAdministrations).toEqual([{ day: 8, dosage: 250, calculatedDose: 450, finalDose: 450 }]);
    const q2w = line("gi-colorectal-008", "Cetuximab", { [variantKey(r.id, i)]: 1 }).q;
    expect(q2w).toMatchObject({ pendingChoice: false, finalDose: 900, variantId: "q2w" });
    expect(q2w.extraAdministrations).toBeUndefined();
    expect(q2w.doseAlert).toBeUndefined();
    const cx = { bsa: BSA, weight: 70, crcl: 90, schedule: "q14d" };
    expect(finalDoseAlert({ ...q2w, finalDose: 501 * BSA }, cx)?.warning).toContain("limita recomandată de 500 mg/m²");
    expect(finalDoseAlert({ ...weekly, drug: { ...weekly.drug, dosage: "400" }, finalDose: 401 * BSA }, cx)?.warning).toContain("limita recomandată de 400 mg/m²");
  });
  it("cetuximab săptămânal (cetuximab singur, encorafenib, sotorasib, adagrasib): încărcare, apoi întreținere", () => {
    for (const id of ["gi-005", "gi-colorectal-039", "gi-colorectal-040", "gi-colorectal-051"]) {
      const { q } = line(id, "Cetuximab");
      expect(q.choiceSpec).toMatchObject({ kind: "loading", suggestedId: "loading" });
      expect(q.extraAdministrations).toBeUndefined();
    }
  });
});
