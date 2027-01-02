import { REGIMEN_CHANGES } from "../../../tests/original/rules";
import { describe, expect, it } from "vitest";
import { CANCER_TYPES, CLINICAL_TEXT_RO, DRUG_LIMITS, clinicalText } from "../data";
import { checkMaxDose, isContinuousAdministration } from "../dose";

const regimens0 = CANCER_TYPES.flatMap((c) => c.regimens);
// și fazele (release 2, 09.12.2026): ritmul și medicamentele proprii ale fazei au text clinic
const regimens = [
  ...regimens0,
  ...regimens0.flatMap((r) => (r.phases || []).map((p) => ({ ...r, schedule: p.schedule, description: undefined, subtype: undefined, drugs: p.drugs || [] }))),
] as typeof regimens0;
// și formele vechi ale schemelor schimbate (05.12.2026): fișele salvate înainte le folosesc încă
const drugs = [...regimens, ...REGIMEN_CHANGES.flatMap((c) => (c.from ? [c.from] : []))].flatMap((r) => r.drugs);

describe("Textele clinice în română (partea 1)", () => {
  it("acoperă exact textele din scheme", () => {
    const set = (xs: (string | undefined)[]) => new Set(xs.filter((x): x is string => !!x));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.cancerTypes))).toEqual(set(CANCER_TYPES.map((c) => String(c.name))));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.subtypes))).toEqual(set(regimens.map((r) => (r as { subtype?: string }).subtype)));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.days))).toEqual(set(drugs.map((d) => d.day)));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.durations))).toEqual(set(drugs.map((d) => d.administrationDuration)));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.dilutions))).toEqual(set(drugs.map((d) => d.dilution as string | undefined)));
  });
  it("partea 1b acoperă categoriile, liniile de tratament și biomarkerii din scheme", () => {
    const any = regimens as unknown as { lineOfTherapy?: string; biomarkerRequirements?: { name: string; status: string }[] }[];
    for (const c of CANCER_TYPES) expect(CLINICAL_TEXT_RO.categories[String(c.category)], String(c.category)).toBeTruthy();
    for (const r of any) if (r.lineOfTherapy) expect(CLINICAL_TEXT_RO.linesOfTherapy[r.lineOfTherapy], r.lineOfTherapy).toBeTruthy();
    for (const r of any) for (const b of r.biomarkerRequirements || []) expect(CLINICAL_TEXT_RO.biomarkerStatus[b.status], b.status).toBeTruthy();
    expect(clinicalText("biomarkerNames", "HER2")).toBe("HER2");
    expect(clinicalText("biomarkerNames", "NTRK gene fusion")).toBe("Fuziune genică NTRK");
  });
  it("păstrează corecturile utilizatorului", () => {
    expect(clinicalText("dilutions", "1000 mL NaCl")).toBe("NaCl 0,9% 1000 mL");
    expect(clinicalText("dilutions", "250 mL NaCl")).toBe("NaCl 0,9% 250 mL");
    expect(clinicalText("dilutions", "100 mL NaCl")).toBe("NaCl 0,9% 100 mL");
    expect(clinicalText("dilutions", "500 mL NaCl")).toBe("NaCl 0,9% 500 mL");
    expect(clinicalText("cancerTypes", "Breast Cancer")).toBe("Cancer mamar");
  });
  it("lasă neschimbat un text necunoscut", () => {
    expect(clinicalText("days", "Ziua 99")).toBe("Ziua 99");
    expect(clinicalText("durations", undefined)).toBe("");
    expect(clinicalText("durations", "toString")).toBe("toString");
  });
  it("perfuzie continuă / bolus: cu durata în română, aceeași clasificare pe fiecare medicament", () => {
    // Clasificarea folosește durata, notele, unitatea și ziua împreună, ca în aplicație.
    // Ziua rămâne cea originală (nu se poate modifica); durata poate fi în română.
    const details = (d: (typeof drugs)[number], ro: boolean) =>
      [
        ro ? clinicalText("durations", d.administrationDuration) : d.administrationDuration,
        d.notes,
        d.unit,
        d.day,
      ]
        .map((x) => String(x || ""))
        .join(" ")
        .toLowerCase();
    for (const d of drugs) expect(isContinuousAdministration(details(d, true)), d.name).toBe(isContinuousAdministration(details(d, false)));
  });
  it("O21: textul românesc „perfuzie continuă” e recunoscut chiar și fără zilele 1-4", () => {
    // În versiunea actuală „24 hours CI” singur nu e recunoscut ca perfuzie continuă; în scheme
    // apare mereu cu „Days 1-4”, deci nu are efect. Forma românească e recunoscută corect.
    expect(isContinuousAdministration("24 hours ci day 1")).toBe(false);
    expect(isContinuousAdministration("24 de ore, perfuzie continuă day 1")).toBe(true);
  });
  it("5-Fluorouracil: aceeași limită cu textele în română, pe fiecare schemă", () => {
    for (const r of regimens)
      for (const d of r.drugs.filter((x) => x.name === "5-Fluorouracil")) {
        const ro = {
          ...d,
          administrationDuration: clinicalText("durations", d.administrationDuration),
        };
        for (const v of [500, 1000, 2400, 3000])
          expect(checkMaxDose(d.name, v, r.schedule, ro), r.name).toEqual(checkMaxDose(d.name, v, r.schedule, d));
      }
  });
});

describe("Textele clinice în română (partea 2, etapa 5, L7)", () => {
  it("acoperă exact avertismentele, programul, notele și descrierile din date", () => {
    const set = (xs: unknown[]) => new Set(xs.filter((x): x is string => typeof x === "string" && !!x));
    // și formele vechi ale schemelor schimbate (07.12.2026): fișele salvate înainte se retipăresc în română
    const all = [...regimens, ...REGIMEN_CHANGES.flatMap((c) => (c.from ? [c.from] : []))];
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.schedules!))).toEqual(set(all.map((r) => r.schedule)));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.regimenDescriptions!))).toEqual(set(all.map((r) => r.description)));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.drugNotes!))).toEqual(set(all.flatMap((r) => r.drugs).map((d) => d.notes)));
    expect(new Set(Object.keys(CLINICAL_TEXT_RO.limitWarnings!))).toEqual(set(Object.values(DRUG_LIMITS).map((l) => (l as { warnings?: string }).warnings)));
  });
  it("păstrează corecturile utilizatorului (06.12.2026) și regula aplicată uniform", () => {
    expect(clinicalText("regimenDescriptions", "Germ cell tumour good risk (HSE/NCCP, NCCN 2.2025)")).toBe("Tumoră cu celule germinale, risc favorabil (HSE/NCCP, NCCN 2.2025)");
    expect(clinicalText("regimenDescriptions", "BRAF V600E metastatic colorectal cancer (BEACON CRC, NCCN 3.2025)")).toBe("Cancer colorectal metastatic cu mutație BRAF V600E (BEACON CRC, NCCN 3.2025)");
    expect(clinicalText("regimenDescriptions", "Cemiplimab for dMMR/MSI-H metastatic colorectal cancer (NCCN 3.2025)")).toBe("Cemiplimab în cancer colorectal metastatic cu dMMR/MSI-H (NCCN 3.2025)");
    expect(Object.values(CLINICAL_TEXT_RO.regimenDescriptions!).some((v) => v.includes("platino-sensibil"))).toBe(false);
  });
  it("traducerea e doar pentru afișare: textul tradus nu mai conține cuvintele citite de limita de doză", () => {
    // verificarea limitei citește „weekly” / „q3w” din programul original; de aceea programul
    // tradus nu e folosit niciodată în calcule
    expect(clinicalText("schedules", "Weekly").toLowerCase()).not.toContain("weekly");
    expect(clinicalText("schedules", "Weekly")).toBe("Săptămânal");
    expect(clinicalText("limitWarnings", "Monitor myelosuppression.")).toBe("Monitorizați mielosupresia.");
  });
});
