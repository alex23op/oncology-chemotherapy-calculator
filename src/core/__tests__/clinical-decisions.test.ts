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
    expect(notes(d, 59.4)).toContain(CONTRA); // rotunjit: 59
    expect(notes(d, 59.6)).toBe(""); // rotunjit: 60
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
    const c1000 = notes(drug("Capecitabine", "1000", "mg/m²", "PO"), 40);
    expect(c1000).toContain("la doza de start de 1000 mg/m² nu se reduce doza");
    expect(c1000).not.toContain("reducere de");
    expect(notes(drug("Capecitabine", "1000", "mg/m²", "PO"), 29)).toContain(CONTRA);
  });
  it("pemetrexed: „nerecomandat” sub 45, fără doză sugerată 0", () => {
    const n = notes(drug("Pemetrexed", "500"), 44);
    expect(n).toContain(NOT_REC);
    expect(n).not.toContain(CONTRA);
    expect(notes(drug("Pemetrexed", "500"), 45)).toBe("");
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
    expect(notes(d, 15)).toContain("reducere de 25%");
    expect(notes(d, 14)).toContain("Etoposide: verifică RCP.");
  });
  it("metotrexat: ≥ 100 mg/m² contraindicat sub 60; sub 100 mg/m² și monoterapia în mg/kg contraindicat sub 30", () => {
    expect(notes(drug("Methotrexate", "300"), 59)).toContain(CONTRA);
    expect(notes(drug("Methotrexate", "100"), 59)).toContain(CONTRA);
    expect(notes(drug("Methotrexate", "300"), 60)).toBe("");
    expect(notes(drug("Methotrexate", "99"), 59)).toBe("");
    expect(notes(drug("Methotrexate", "99"), 29)).toContain(CONTRA);
    const mono = drug("Methotrexate", "0.4-1.0", "mg/kg", "IM/IV");
    expect(notes(mono, 45)).toBe("");
    expect(notes(mono, 29)).toContain(CONTRA);
  });
  it("bleomicină: 10–50 → 75%; sub 10 → 50%", () => {
    const d = drug("Bleomycin", "30", "units");
    expect(notes(d, 51)).toBe("");
    expect(notes(d, 50)).toContain("reducere de 25%");
    expect(notes(d, 10)).toContain("reducere de 25%");
    expect(notes(d, 9)).toContain("reducere de 50%");
  });
  it("ciclofosfamidă: sub 10 → 50%; 10–49 avertismentul general", () => {
    const d = drug("Cyclophosphamide", "600");
    expect(notes(d, 9)).toContain("reducere de 50%");
    expect(notes(d, 10)).toContain("Aplicația nu are regulă renală pentru Cyclophosphamide");
    expect(notes(d, 49)).toContain("Aplicația nu are regulă renală");
    expect(notes(d, 50)).toBe("");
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
