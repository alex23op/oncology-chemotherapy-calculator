// Avertismentul peste cea mai mare doză recomandată în RCP și doxorubicina lipozomală lângă alte antracicline
// (deciziile medicului, 01.01.2027): numai avertismente, fără întrebare la generare.
import { describe, expect, it } from "vitest";
import { cumulativeFor, isLiposomalAnthra, liposomalText, type CumulativeContext } from "../cumulative";
import { CANCER_TYPES, DRUG_LIMITS } from "../data";
import { calculateRegimen, finalDoseAlert, finalDoseChecks, hasNoDoseCheck, limitAlert, recommendedDoseNote, RECOMMENDED_MAX, sheetNote } from "../dose";
import { generateSheet, plannedCumulative } from "../doseStep";
import type { Drug, Regimen, SheetRecord } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const reg = (id: string) => all.find((r) => r.id === id) as Regimen;
const cx = (weight = 70, bsa = 1.85) => ({ bsa, weight, crcl: 90, schedule: "q21d" });
const line = (name: string, finalDose: number, more: Partial<Drug> = {}) => ({ drug: { name, dosage: "1", unit: "mg", route: "IV", ...more } as Drug, finalDose, calculatedDose: 1 });
const lines = (id: string, weight: number, bsa = 1.85) => calculateRegimen(reg(id), { bsa, weight, age: 60, crcl: 90 }, {}, 1);

describe("cea mai mare doză recomandată în RCP", () => {
  it("19 medicamente, niciunul cu limită în drug-limits.json", () => {
    expect(RECOMMENDED_MAX.size).toBe(19);
    for (const [n, r] of RECOMMENDED_MAX) expect([n, !!DRUG_LIMITS[n], r.max > 0, r.source.startsWith("RCP")]).toEqual([n, false, true, true]);
    for (const n of RECOMMENDED_MAX.keys()) expect(all.some((r) => JSON.stringify(r).includes(`"${n}"`)), n).toBe(true);
    expect([hasNoDoseCheck("Cemiplimab"), hasNoDoseCheck("Leucovorin"), hasNoDoseCheck("Mesna"), hasNoDoseCheck("Cisplatin")]).toEqual([false, true, true, false]);
  });
  it("la limită nu, peste limită da, în unitatea fiecăruia", () => {
    for (const [n, r] of RECOMMENDED_MAX) {
      const per = r.unit === "mg/m²" ? 1.85 : r.unit === "mg/kg" ? 70 : 1;
      expect(recommendedDoseNote(line(n, r.max * per), cx()), n).toBeNull();
      expect(recommendedDoseNote(line(n, r.max * per + 1), cx()), n).toMatch(/depășește cea mai mare doză recomandată în RCP/);
    }
  });
  it("unde RCP-ul are două doze, numai peste cea mare", () => {
    expect(recommendedDoseNote(line("Cemiplimab", 700), cx())).toBeNull();
    expect(recommendedDoseNote(line("Cemiplimab", 750), cx())).toBe("Doza finală de Cemiplimab (750 mg) depășește cea mai mare doză recomandată în RCP (700 mg)");
  });
  it("nicio schemă nu avertizează la doza ei, în afară de toripalimab 3 mg/kg peste 80 kg și metotrexat 1 mg/kg peste 60 kg", () => {
    const warn = (weight: number) =>
      all.flatMap((r) => calculateRegimen(r, { bsa: 1.85, weight, age: 60, crcl: 90 }, {}, 1).filter((q) => recommendedDoseNote(q, cx(weight))).map((q) => `${r.id} ${q.drug.name}`));
    expect(warn(60)).toEqual([]);
    expect(warn(80)).toEqual(["gyn-gtn-mtx-1mgkg Methotrexate"]);
    expect(warn(85).sort()).toEqual(["gi-colorectal-toripalimab-q14d Toripalimab", "gyn-gtn-mtx-1mgkg Methotrexate"]);
  });
  it("panitumumab: 9 mg/kg numai la CAPEOX + panitumumab", () => {
    expect(all.filter((r) => r.drugs.some((d) => d.recommendedMax)).map((r) => r.id)).toEqual(["gi-colorectal-012"]);
    const q = lines("gi-colorectal-012", 70).find((x) => x.drug.name === "Panitumumab")!;
    expect([q.finalDose, recommendedDoseNote(q, cx())]).toEqual([630, null]);
    expect(recommendedDoseNote({ ...q, finalDose: 700 }, cx())).toBe("Doza finală de Panitumumab (10 mg/kg) depășește doza maximă a schemei (9 mg/kg)");
    expect(recommendedDoseNote(line("Panitumumab", 630), cx())).toMatch(/9 mg\/kg.*\(6 mg\/kg\)/);
  });
  it("metotrexat 1 mg/kg (GTN): peste 60 mg, numai avertisment; doza nu se schimbă", () => {
    expect(all.filter((r) => r.drugs.some((d) => d.recommendedMaxMg)).map((r) => r.id)).toEqual(["gyn-gtn-mtx-1mgkg"]);
    const at = (w: number) => {
      const q = lines("gyn-gtn-mtx-1mgkg", w)[0];
      return [q.finalDose, recommendedDoseNote(q, cx(w)), finalDoseAlert(q, cx(w))];
    };
    expect(at(55)).toEqual([55, null, null]);
    expect(at(60)).toEqual([60, null, null]);
    expect(at(61)).toEqual([61, "Doza finală de Methotrexate (61 mg) depășește doza maximă din RCP (60 mg pe administrare)", null]);
    const q = lines("gyn-gtn-mtx-1mgkg", 80)[0];
    expect([q.finalDose, sheetNote(q, cx(80))]).toEqual([80, "⚠ Doza finală de Methotrexate (80 mg) depășește doza maximă din RCP (60 mg pe administrare)"]);
    expect(finalDoseChecks(q, cx(80))).toHaveLength(1);
  });
  it("limitele după RCP (02.01.2027): la limită nu, peste limită da", () => {
    const P = { bsa: 2, weight: 80, crcl: 90 };
    const over = (name: string, dosage: string, unit: string, dose: number) => !!limitAlert({ name, dosage, unit, route: "IV", day: "Day 1" } as Drug, dose, P, "q21d");
    expect([over("Atezolizumab", "1200", "mg", 1680), over("Atezolizumab", "1200", "mg", 1700)]).toEqual([false, true]);
    expect([over("Cyclophosphamide", "600", "mg/m²", 1600), over("Cyclophosphamide", "600", "mg/m²", 1610)]).toEqual([false, true]);
    expect([over("Methotrexate", "6000", "mg/m²", 24000), over("Methotrexate", "6000", "mg/m²", 24100)]).toEqual([false, true]);
    expect([over("Methotrexate", "1000", "mg/m²", 2000), over("Methotrexate", "1000", "mg/m²", 2100)]).toEqual([false, true]);
  });
  it("apare pe ecran și pe fișă, dar nu întreabă la generare", () => {
    const shown = lines("gi-colorectal-035", 70).map((q) => (q.drug.name === "Cemiplimab" ? { ...q, finalDose: 1000 } : q));
    const q = shown.find((x) => x.drug.name === "Cemiplimab")!;
    expect(finalDoseAlert(q, cx())).toBeNull();
    expect(finalDoseChecks(q, cx())).toHaveLength(1);
    expect(sheetNote(q, cx())).toMatch(/^⚠ Doza finală de Cemiplimab \(1000 mg\)/);
    expect(sheetNote(q, cx(), { legacy: true })).toBeUndefined();
    const asked: string[] = [];
    const res = generateSheet({
      patient: { firstName: "Test", lastName: "Fictiv", fullName: "Test Fictiv", cnp: "1660515400005", cycleNumber: 1, treatmentDate: "2027-01-04", creatinine: "1", weight: "70", height: "175", age: "60", sex: "male" },
      computed: shown,
      shown,
      stale: false,
      regimen: reg("gi-colorectal-035"),
      bsa: 1.85,
      weight: 70,
      crcl: 90,
      hasPremedication: true,
      confirm: (t: string) => (asked.push(t), true),
    } as never);
    expect(res.ok).toBe(true);
    expect(asked.join(" ")).not.toMatch(/depășește/);
  });
});

describe("doxorubicina lipozomală lângă alte antracicline", () => {
  const sheet = (id: string, name: string, o: Partial<SheetRecord> = {}): SheetRecord =>
    ({ id, savedAt: 1, fullName: "Test Fictiv", cnp: "1660515400005", regimenId: id, regimenName: id, cycle: 1, day: 1, treatmentDate: "2026-06-01", bsa: 2, drugs: [{ name, dose: 100, unit: "mg", day: "Day 1" }], ...o }) as unknown as SheetRecord;
  const PLD = "Pegylated Liposomal Doxorubicin";
  const ctx = (sheets: SheetRecord[], st = "efectuat"): CumulativeContext =>
    ({ appts: sheets.map((s) => ({ id: "a" + s.id, cod: s.fullName, tip: "Cură", da: s.treatmentDate, ti: "", dur: 0, st, pid: s.regimenId, cn: 1 })), sheets: sheets.map((s) => ({ ...s, apptId: "a" + s.id })), limits: {}, prior: {} }) as unknown as CumulativeContext;
  const patient = { fullName: "Test Fictiv", cnp: "1660515400005", treatmentDate: "2027-01-04" };

  it("recunoaște doxorubicina lipozomală, nu irinotecanul lipozomal", () => {
    expect([PLD, "Caelyx", "Doxorubicin liposomal", "Liposomal Irinotecan", "Doxorubicin"].map(isLiposomalAnthra)).toEqual([true, true, true, false, false]);
  });
  it("schema cu lipozomală, după doxorubicină: avertisment, totalul nu se schimbă", () => {
    const r = plannedCumulative(patient, 1.85, lines("gyn-ovarian-carbo-pld", 70), 1, "gyn-ovarian-carbo-pld", () => ctx([sheet("s1", "Doxorubicin")]), "2027-01-04")!;
    expect(r.liposomal).toEqual(["Doxorubicină"]);
    expect([r.rows[0].total, r.rows[0].planned]).toEqual([50, 0]);
    expect(liposomalText(r.liposomal!)).toMatch(/^Pacientul are doxorubicină lipozomală și altă antraciclină: Doxorubicină\./);
  });
  it("doxorubicină sau epirubicină, după lipozomală: avertisment; cura anulată nu contează", () => {
    const o = { planned: { Epirubicin: 90 }, cnp: patient.cnp, today: "2027-01-04" };
    expect(cumulativeFor(ctx([sheet("s1", PLD)]), "Test Fictiv", o).liposomal).toEqual(["Epirubicină"]);
    expect(cumulativeFor(ctx([sheet("s1", PLD)], "anulat"), "Test Fictiv", o).liposomal).toBeUndefined();
    expect(cumulativeFor(ctx([sheet("s1", PLD, { fullName: "Test Fictiv", cnp: "2660515400002" })]), "Test Fictiv", o).liposomal).toBeUndefined();
    expect(cumulativeFor(ctx([sheet("s1", PLD)]), "Test Fictiv", { ...o, legacy: true }).liposomal).toBeUndefined();
  });
  it("numai lipozomală sau lângă oxaliplatină: nimic", () => {
    const alone = plannedCumulative(patient, 1.85, lines("gyn-ovarian-carbo-pld", 70), 1, "gyn-ovarian-carbo-pld", () => ctx([]), "2027-01-04");
    expect([alone?.liposomal, alone?.rows.length]).toEqual([undefined, 0]);
    expect(cumulativeFor(ctx([sheet("s1", PLD)]), "Test Fictiv", { planned: { Oxaliplatin: 85 }, cnp: patient.cnp, today: "2027-01-04" }).liposomal).toBeUndefined();
  });
});
