// B-06 (auditul din 30.12.2026, pasul 7): fișa spune dacă doza e pe zi, pe administrare sau pentru toată perfuzia.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import * as B from "../doseBasis";
import { isLongInfusion } from "../solvent";
import { basisUnit, doseBasis, pumpDuration } from "../doseBasis";
import { durationText, sheetViews } from "../sheetView";

// textele, cu spațiile care nu se rup scrise ca spații obișnuite
const sp = (s: string) => s.replace(/\u00a0/g, " ");
const dayDoseText = (...a: Parameters<typeof B.dayDoseText>) => sp(B.dayDoseText(...a));
const doseTotal = (...a: Parameters<typeof B.doseTotal>) => {
  const t = B.doseTotal(...a);
  return t && { ...t, text: sp(t.text) };
};
const PUMP = "Pompă elastomerică";
const fu = (unit: string, day: string) => ({ name: "5-Fluorouracil", unit, day, route: "IV" });

describe("doza pe zi și doza totală", () => {
  it("5-FU pe 4 zile: pompa se pregătește pentru toate zilele", () => {
    const d = fu("mg/m²/day", "Days 1-4");
    expect(dayDoseText(d, 1850)).toBe("1850 mg/zi");
    expect(doseTotal(d, 1850, PUMP)).toEqual({ text: "× 4 zile = 7400 mg în pompă", pump: true });
    expect(doseTotal(d, 1850, "Normal Saline 0.9%")).toEqual({ text: "× 4 zile = 7400 mg", pump: false });
    expect(doseTotal(fu("mg/m²/day", "Days 1-4 (CI)"), 1850, PUMP)?.text).toBe("× 4 zile = 7400 mg în pompă");
    expect(doseTotal(fu("mg/m²/day", "Days 1-5"), 1480.3, PUMP)?.text).toBe("× 5 zile = 7401.5 mg în pompă");
  });
  it("5-FU cu doza întregii perfuzii: niciodată înmulțită", () => {
    for (const day of ["Days 1-2", "Days 1-3"]) {
      expect(dayDoseText(fu("mg/m²", day), 4440)).toBe("4440 mg");
      expect(doseTotal(fu("mg/m²", day), 4440, PUMP)).toEqual({ text: "doza totală", pump: false });
    }
  });
  it("mesna: trei administrări pe zi", () => {
    const d = { name: "Mesna", unit: "mg/m²", day: "Days 1-5", route: "IV" };
    expect([dayDoseText(d, 444), doseTotal(d, 444), basisUnit(d)]).toEqual(["444 mg × 3 pe zi", null, "mg/m²"]);
  });
  it("topotecan, vinblastină, dactinomicină: „/zi”", () => {
    const d = { name: "Topotecan", unit: "mg/m²", day: "Days 1-5", route: "IV" };
    expect([dayDoseText(d, 2.8), doseTotal(d, 2.8)?.text, basisUnit(d)]).toEqual(["2.8 mg/zi", "× 5 zile = 14 mg", "mg/m²/day"]);
  });
  it("o singură zi, zile separate, oral: neschimbat", () => {
    for (const x of [{ day: "Day 1" }, { day: "Days 1,8,15" }, { day: "Day 8" }, { day: "Days 1-14", route: "PO" }, { day: "Days 1-5, 8-12", route: "PO" }, {}]) {
      const d = { name: "X", unit: "mg/m²", route: "IV", ...x };
      expect([doseBasis(d).kind, dayDoseText(d, 100), doseTotal(d, 100)]).toEqual(["single", "100 mg", null]);
    }
    expect(doseTotal(fu("mg/m²/day", "Days 1-4"), 0, PUMP)).toBeNull();
    expect(B.doseTotal(fu("mg/m²/day", "Days 1-4"), 1850, PUMP)?.text).toContain("7400\u00a0mg"); // numărul nu se desparte de unitate
  });
  it("durata pompei: „24 de ore” devine „pe zi, 4 zile”; 96 și 120 de ore rămân", () => {
    const d = fu("mg/m²/day", "Days 1-4");
    const t = (s: string) => pumpDuration(durationText(s), d, PUMP);
    expect(t("24 hours CI")).toBe("24 de ore pe zi, 4 zile, perfuzie continuă");
    // 22 de ore × 4: pompa merge 88 de ore fără pauză; fișa nu scrie ore (decizia medicului, 02.01.2027)
    for (const s of ["22 hours/day", "22 hours/day (CI)"]) expect(t(s)).toBe("4 zile, perfuzie continuă");
    expect([isLongInfusion("4 zile, perfuzie continuă"), isLongInfusion("4 zile"), isLongInfusion("30 min")]).toEqual([true, false, false]);
    expect([t("96 hours"), t("120 h")]).toEqual([durationText("96 hours"), durationText("120 h")]);
    expect(t("24 h pe zi, 4 zile")).toBe("24 h pe zi, 4 zile");
    expect(pumpDuration("24 de ore", d, "Normal Saline 0.9%")).toBe("24 de ore");
    expect(pumpDuration("24 h, din ziua 1", fu("mg/m²", "Days 1-2"), PUMP)).toBe("24 h, din ziua 1");
  });
  it("pe fișă, cu doza modificată de medic", () => {
    const [v] = sheetViews({ patient: {}, regimen: {}, calculatedDrugs: [{ ...fu("mg/m²/day", "Days 1-4"), dosage: "1000", finalDose: 1480, solvent: PUMP, administrationDuration: "24 hours CI" }] });
    expect(JSON.parse(sp(JSON.stringify(v.drugs[0])))).toMatchObject({ schemeDose: "1000 mg/m²/zi", finalDose: "1480 mg/zi", doseTotal: { text: "× 4 zile = 5920 mg în pompă", pump: true }, duration: "24 de ore pe zi, 4 zile, perfuzie continuă" });
  });
  // La o schemă nouă cu „Zilele a–b”, testul cade: rândul se verifică și se adaugă aici.
  it("clasificarea tuturor rândurilor din scheme cu „Zilele a–b”", () => {
    const rows = new Set<string>();
    for (const r of CANCER_TYPES.flatMap((c) => c.regimens)) for (const d of r.drugs) {
      const b = doseBasis(d);
      if (/^\s*Days?\s+\d+\s*[-–]\s*\d+/.test(String(d.day))) rows.add(`${d.name} ${d.dosage} ${d.unit}, ${d.day}, ${d.route}: ${b.kind}${b.kind === "perDay" ? ` ${b.days}` : ""}`);
      else expect(`${r.id} ${d.name} ${d.unit} ${b.kind}`).not.toMatch(/\/day/); // doza pe zi are mereu zilele scrise
    }
    expect([...rows].sort()).toMatchInlineSnapshot(`
      [
        "5-Fluorouracil 1000 mg/m²/day, Days 1-4 (CI), IV: perDay 4",
        "5-Fluorouracil 1000 mg/m²/day, Days 1-4, IV: perDay 4",
        "5-Fluorouracil 2400 mg/m², Days 1-3, IV: total",
        "5-Fluorouracil 2600 mg/m², Days 1-2, IV: total",
        "5-Fluorouracil 3200 mg/m², Days 1-3, IV: total",
        "5-Fluorouracil 425 mg/m²/day, Days 1-5, IV: perDay 5",
        "5-Fluorouracil 600 mg/m²/day, Days 1-4, IV: perDay 4",
        "5-Fluorouracil 800 mg/m²/day, Days 1-5, IV: perDay 5",
        "Actinomycin D 0.5 mg, Days 1-2, IV: perDay 2",
        "Capecitabine 1000 mg/m², Days 1-14, PO: single",
        "Capecitabine 1250 mg/m², Days 1-14, PO: single",
        "Carboplatin 70 mg/m²/day, Days 1-4, IV: perDay 4",
        "Cisplatin 20 mg/m²/day, Days 1-5, IV: perDay 5",
        "Cisplatin 25 mg/m²/day, Days 1-4, IV: perDay 4",
        "Etoposide 100 mg/m²/day, Days 1-2, IV: perDay 2",
        "Etoposide 100 mg/m²/day, Days 1-3, IV: perDay 3",
        "Etoposide 100 mg/m²/day, Days 1-5, IV: perDay 5",
        "Etoposide 120 mg/m²/day, Days 1-3, IV: perDay 3",
        "Etoposide 75 mg/m²/day, Days 1-5, IV: perDay 5",
        "Fruquintinib 5 mg, Days 1-21, PO: single",
        "Ifosfamide 1200 mg/m²/day, Days 1-5, IV: perDay 5",
        "Leucovorin 20 mg/m²/day, Days 1-5, IV: perDay 5",
        "Mesna 240 mg/m², Days 1-5, IV: perDose",
        "Mesna 400 mg/m², Days 1-5, IV: perDose",
        "Regorafenib 160 mg, Days 1-21, PO: single",
        "Topotecan 1.5 mg/m², Days 1-5, IV: perDay 5",
        "Topotecan 2.3 mg/m², Days 1-5, PO: single",
        "Trifluridine + Tipiracil 35 mg/m², Days 1-5, 8-12, PO: single",
        "Vinblastine 0.11 mg/kg, Days 1-2, IV: perDay 2",
      ]
    `);
  });
});
