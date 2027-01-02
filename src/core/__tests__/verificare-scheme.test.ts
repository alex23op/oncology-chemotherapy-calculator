// Release 1 al verificării schemelor (07.12.2026): doza maximă din RCP pe medicament și limita
// pe zi a capecitabinei comparată cu doza pe priză × 2. Doar avertismente, doza nu se schimbă.
import { withOriginalLimits } from "../../../tests/original/rules";
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, finalDoseAlert, isContinuousAdministration, limitAlert } from "../dose";
import type { Drug } from "../types";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const pt = (bsa: number, weight: number) => ({ bsa, weight, age: 60, crcl: 90 });

describe("selpercatinib după greutate (RCP Retsevmo, 26.12.2026)", () => {
  it("sub 50 kg: avertisment cu 120 mg sugerat, doza rămâne 160; de la 50 kg, nimic", () => {
    const at = (kg: number) => calculateRegimen(reg("gi-colorectal-044"), pt(1.5, kg), {}, 1)[0];
    expect(at(49.9).finalDose).toBe(160);
    expect(at(49.9).doseAlert?.warning).toContain("sub 50 kg");
    expect(at(49.9).doseAlert?.suggestedAction).toBe("Doza sugerată: 120 mg de două ori pe zi (RCP Retsevmo, 4.2).");
    expect(at(50).doseAlert).toBeUndefined();
    const d = reg("gi-colorectal-044").drugs[0] as Drug;
    const c = { bsa: 1.5, weight: 45, crcl: 90, schedule: "Daily" } as never;
    expect(finalDoseAlert({ drug: d, finalDose: 160 }, c)?.isExceeded).toBe(true);
    expect(finalDoseAlert({ drug: d, finalDose: 120 }, c)).toBeNull();
  });
});

describe("doza maximă din RCP (maxDoseMg)", () => {
  it("tisotumab: 2 mg/kg, maximum 200 mg", () => {
    const [q] = calculateRegimen(reg("esmo-cervical-002"), pt(2, 110), {}, 1);
    expect(q.finalDose).toBe(220);
    expect(q.doseAlert?.warning).toMatch(/doza maximă de 200 mg din RCP/);
    const [ok] = calculateRegimen(reg("esmo-cervical-002"), pt(2, 100), {}, 1);
    expect(ok.doseAlert).toBeUndefined();
    expect(ok.finalDose).toBe(200);
  });
  it("enfortumab 125 mg, dactinomicină 2 mg, trifluridină/tipiracil 80 mg pe priză", () => {
    expect(calculateRegimen(reg("nccn-gu-001"), pt(2, 120), {}, 1)[0].doseAlert?.warning).toMatch(/125 mg/);
    expect(calculateRegimen(reg("esmo-gtn-004"), pt(1.7, 70), {}, 1)[0].doseAlert?.warning).toBe("Doza calculată de Actinomycin D (2.13 mg) depășește doza maximă a schemei (2 mg)");
    expect(calculateRegimen(reg("esmo-gtn-004"), pt(1.6, 70), {}, 1)[0].doseAlert).toBeUndefined();
    expect(calculateRegimen(reg("gi-colorectal-030"), pt(2.4, 90), {}, 1)[0].doseAlert?.warning).toMatch(/80 mg/);
    expect(calculateRegimen(reg("gi-colorectal-030"), pt(2.2, 90), {}, 1)[0].doseAlert).toBeUndefined();
  });
  it("doza finală modificată peste plafon dă avertisment pe fișă; o depășire din rotunjire nu", () => {
    const d = reg("esmo-cervical-002").drugs[0] as Drug;
    const c = { bsa: 2, weight: 100, crcl: 90, schedule: "q21d" } as never;
    expect(finalDoseAlert({ drug: d, finalDose: 210 }, c)?.warning).toMatch(/200 mg/);
    expect(finalDoseAlert({ drug: d, finalDose: 200.04 }, c)).toBeNull();
    expect(limitAlert({ ...d, maxDoseMg: undefined } as Drug, 500, { bsa: 2, weight: 100, crcl: 90 })).toBeNull();
  });
});

describe("capecitabină: limita de 2500 mg/m²/zi pe doza pe priză × 2", () => {
  it("1250 mg/m² × 2 nu depășește; 1300 mg/m² × 2 depășește", () => {
    const [q] = calculateRegimen(reg("capecitabine-met"), pt(2, 80), {}, 1);
    expect(q.finalDose).toBe(2500);
    expect(q.doseAlert).toBeUndefined();
    const d = reg("capecitabine-met").drugs[0] as Drug;
    const a = limitAlert(d, 2600, { bsa: 2, weight: 80, crcl: 90 });
    expect(a?.warning).toMatch(/2 prize pe zi/);
  });
  it("și cu oxaliplatină (1000 mg/m² × 2)", () => {
    const d = reg("gi-colorectal-009").drugs.find((x) => x.name === "Capecitabine") as Drug;
    expect(limitAlert(d, 2000, { bsa: 2, weight: 80, crcl: 90 })).toBeNull();
    expect(limitAlert(d, 2600, { bsa: 2, weight: 80, crcl: 90 })).not.toBeNull();
  });
});

describe("Mayo (zilele 1-5, bolus): limita de bolus a 5-FU", () => {
  it("bolusul zilnic se compară cu limita de bolus, nu cu cea de perfuzie continuă", () => {
    const d = reg("gi-colorectal-025").drugs.find((x) => x.name === "5-Fluorouracil") as Drug;
    expect(limitAlert(d, 425 * 2, { bsa: 2, weight: 80, crcl: 90 }, reg("gi-colorectal-025").schedule)).toBeNull();
    expect(limitAlert(d, 700 * 2, { bsa: 2, weight: 80, crcl: 90 }, reg("gi-colorectal-025").schedule)).not.toBeNull();
  });
  it("clasificarea: bolus/push în zilele 1-5 nu e perfuzie continuă; „no bolus” rămâne continuă; regula veche neschimbată", () => {
    expect(isContinuousAdministration("bolus mg/m² days 1-5")).toBe(false);
    expect(isContinuousAdministration("iv push days 1-5")).toBe(false);
    expect(isContinuousAdministration("bolus mg/m²/day days 1-5")).toBe(false);
    expect(isContinuousAdministration("24 h mg/m²/day days 1-4")).toBe(true);
    expect(isContinuousAdministration("no bolus days 1-3")).toBe(true);
    expect(isContinuousAdministration("mg/m² days 1-4")).toBe(true);
    expect(withOriginalLimits(() => isContinuousAdministration("bolus mg/m² days 1-5"))).toBe(true);
  });
});

describe("cisplatină și etopozid: limita pe totalul ciclului (08.12.2026)", () => {
  const P = { bsa: 2, weight: 80, crcl: 90 };
  const drug = (id: string, n: string) => reg(id).drugs.find((x) => x.name === n) as Drug;
  it("BEP: 20 mg/m²/zi × 5 = 100 nu depășește; 25 × 5 = 125 depășește, cu totalul în mesaj", () => {
    expect(limitAlert(drug("gu-101", "Cisplatin"), 40, P)).toBeNull();
    const a = limitAlert(drug("gu-101", "Cisplatin"), 50, P);
    expect(a?.warning).toMatch(/^Doza calculată de Cisplatin pe ciclu \(5 administrări × 50 mg = 250 mg, adică 125 mg\/m²\) depășește limita recomandată de 100 mg\/m²/);
    expect(limitAlert(drug("gu-101", "Etoposide"), 200, P)).toBeNull();
    expect(limitAlert(drug("gu-101", "Etoposide"), 220, P)).not.toBeNull();
  });
  it("cu doza finală modificată la generarea fișei; rotunjirea nu e depășire", () => {
    const c = { ...P, schedule: reg("gu-101").schedule } as never;
    expect(finalDoseAlert({ drug: drug("gu-101", "Cisplatin"), finalDose: 44 }, c)?.warning).toMatch(/^Doza calculată de Cisplatin pe ciclu \(5 administrări × 44 mg = 220 mg, adică 110 mg\/m²\)/);
    expect(finalDoseAlert({ drug: drug("gu-101", "Cisplatin"), finalDose: 40.04 }, c)).toBeNull();
  });
  it("zilele 1 și 8 se adună; o singură zi rămâne ca înainte", () => {
    expect(limitAlert(drug("gi-014", "Cisplatin"), 100, P)).toBeNull();
    expect(limitAlert(drug("gi-014", "Cisplatin"), 102, P)).not.toBeNull();
    const single = CANCER_TYPES.flatMap((t) => t.regimens).flatMap((r) => r.drugs).find((d) => d.name === "Cisplatin" && /^Day 1$/.test(d.day))!;
    expect(limitAlert(single, 200, P)).toBeNull();
    expect(limitAlert(single, 202, P)).not.toBeNull();
  });
  it("ifosfamidă (VeIP): 2400 × 5 = 12000 nu depășește; 2500 × 5 = 12500 depășește (RCP; 02.01.2027)", () => {
    expect(limitAlert(drug("nccn-gu-101", "Ifosfamide"), 4800, P)).toBeNull();
    expect(limitAlert(drug("nccn-gu-101", "Ifosfamide"), 5000, P)?.warning).toMatch(/pe ciclu \(5 administrări × 5000 mg = 25000 mg, adică 12500 mg\/m²\) depășește limita recomandată de 12000 mg\/m²/);
  });
  it("regulile vechi (withOriginalLimits) nu cunosc totalul pe ciclu", () => {
    expect(withOriginalLimits(() => limitAlert(drug("gu-101", "Cisplatin"), 50, P))).toBeNull();
  });
});

describe("datele corectate (eșantion)", () => {
  const drug = (id: string, n: string, i = 0) => reg(id).drugs.filter((d) => d.name === n)[i];
  it("dozele și unitățile decise", () => {
    expect(drug("00723a", "Carboplatin").dosage).toBe("AUC4");
    expect(drug("nccn-endometrial-002", "Carboplatin").dosage).toBe("AUC5");
    expect(drug("00718a", "Cisplatin").dosage).toBe("50");
    expect(drug("gi-colorectal-037", "Trastuzumab deruxtecan").dosage).toBe("5.4");
    expect(drug("gi-colorectal-056", "Lapatinib").dosage).toBe("1000");
    expect(drug("lung-tepotinib-met-ex14", "Tepotinib").dosage).toBe("450");
    expect(drug("nccn-gu-002", "Avelumab")).toMatchObject({ dosage: "800", unit: "mg" });
    expect(drug("gi-007", "5-Fluorouracil").unit).toBe("mg/m²/day");
    expect(drug("00419a", "Carboplatin").dosage).toBe("AUC2");
    // 08.12.2026: dozele zilnice din Mayo, BEP, EP, VeIP în mg/m²/zi
    for (const [id, n] of [["gi-colorectal-025", "5-Fluorouracil"], ["gi-colorectal-025", "Leucovorin"], ["gu-101", "Cisplatin"], ["gu-102", "Cisplatin"], ["nccn-gu-101", "Cisplatin"], ["gu-101", "Etoposide"], ["gu-102", "Etoposide"], ["nccn-gu-101", "Ifosfamide"], ...["00271a", "00280a", "00689a", "nccn-sclc-ext-001", "nccn-sclc-ext-002", "nccn-sclc-lim-001", "nccn-gtn-002"].map((id) => [id, "Etoposide"])])
      expect(drug(id, n).unit, id).toBe("mg/m²/day");
    // mesna: 240 mg/m² e doza pe priză (de 3 ori pe zi), rămâne mg/m²
    expect(drug("nccn-gu-101", "Mesna").unit).toBe("mg/m²");
  });
  it("carboplatina în 60 de minute peste tot", () => {
    for (const r of CANCER_TYPES.flatMap((t) => t.regimens))
      for (const d of r.drugs.filter((x) => x.name === "Carboplatin")) expect(d.administrationDuration, r.id).toBe("60 min");
  });
  it("ordinea: imunoterapia, paclitaxel, carboplatină, bevacizumab", () => {
    expect(reg("nccn-cervical-004").drugs.map((d) => d.name)).toEqual(["Atezolizumab", "Paclitaxel", "Carboplatin", "Bevacizumab"]);
    expect(reg("00716a").drugs.map((d) => d.name)).toEqual(["Paclitaxel", "Carboplatin", "Bevacizumab"]);
    expect(reg("breast-tcph-adj").drugs.map((d) => d.name)).toEqual(["Pertuzumab", "Trastuzumab", "Docetaxel", "Carboplatin"]);
    expect(reg("nccn-lung-met-004").drugs.map((d) => d.name)).toEqual(["Ramucirumab", "Docetaxel"]);
    expect(reg("nccn-lung-neo-001").drugs.map((d) => d.name)).toEqual(["Nivolumab", "Paclitaxel", "Carboplatin"]);
    expect(reg("nccn-lung-met-002").drugs.map((d) => d.name)).toEqual(["Nivolumab", "Ipilimumab", "Paclitaxel", "Carboplatin"]);
  });
  it("zolbetuximab: încărcare 800, apoi 400 mg/m² (ciclul 2 propune întreținerea)", () => {
    const [q1] = calculateRegimen(reg("gi-009"), pt(2, 80), {}, 1);
    expect(q1.choiceSpec?.kind).toBe("loading");
    expect(q1.choiceSpec?.options.map((o) => o.value)).toEqual([800, 400]);
  });
});
