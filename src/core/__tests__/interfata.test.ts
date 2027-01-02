// Pasul 14 (deciziile medicului, 02.01.2027): numele schemelor în română, diagnosticul, explicația butonului, data din trecut.
import { REGIMEN_CHANGES, withoutRemoved } from "../../../tests/original/rules";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../catalog";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { generateBlocks, generateSheet, pastDateText, sheetBasis, sheetBasisChanged } from "../doseStep";
import { patientRecord, savedAllergies, upsertPatient } from "../patients";
import { buildSearchIndex, searchAll } from "../regimenSearch";
import { docxFileName, sheetViews } from "../sheetView";
import { localDay } from "../text";
import type { Regimen } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const reg = (id: string) => all.find((r) => r.id === id) as Regimen;
const ENGLEZA = /\b(weekly|monotherapy|maintenance|with|after|days?|cycles?|d\d|q?\d+d|q\d+w|induction|perioperative|chemotherapy|radiotherapy|chemoradiation|stage|mutated|modified|agent|single|adjuvant|neoadjuvant|metastatic|then|low dose|high dose)\b/i;

describe("numele schemelor în română", () => {
  it("fără cuvinte în engleză, în afară de „Dose-Dense”", () => {
    const visible = all.filter((r) => !r.hidden); // cele ascunse nu se mai pot alege
    expect(visible.map((r) => r.name).filter((n) => ENGLEZA.test(n))).toEqual([]);
    expect(visible.filter((r) => /dose-dense/i.test(r.name)).map((r) => r.name)).toEqual(["Dose-Dense AC-T", "Dose-Dense MVAC (la 14 zile)"]);
  });
  it("redenumirea schimbă numai numele: dozele, zilele și programul rămân", () => {
    const now = REGIMEN_CHANGES.filter((c) => c.date === "2027-01-02");
    expect(now.length).toBeGreaterThan(0);
    for (const c of now) {
      const { name: _a, formerName, ...x } = reg(c.id);
      const { name, ...y } = withoutRemoved(c.from!);
      expect([x, formerName]).toEqual([y, name]);
    }
  });
  it("programările vechi se recunosc după eticheta veche", () => {
    const e = buildCatalog(CANCER_TYPES).find((x) => x.id === "paclitaxel-weekly-met")! as { l: string; o?: string };
    expect(e.l).toMatch(/^Paclitaxel săptămânal \[/);
    expect(e.o).toMatch(/^Paclitaxel Weekly \[/);
  });
  it("căutarea găsește și numele nou, și pe cel vechi", () => {
    const ix = buildSearchIndex(CANCER_TYPES);
    for (const q of ["paclitaxel weekly", "paclitaxel saptamanal"]) expect(searchAll(ix, q).map((x) => x.regimen.id), q).toContain("paclitaxel-weekly-met");
    for (const q of ["olaparib maintenance", "olaparib intretinere"]) expect(searchAll(ix, q).map((x) => x.regimen.id), q).toContain("nccn-ovarian-002");
  });
  it("numele fișierului Word, fără diacritice", () => {
    expect(docxFileName({ patient: { cnp: "1", cycleNumber: 2 }, regimen: { name: "Paclitaxel săptămânal" } }, "2027-01-02")).toBe("fisa-tratament-1-paclitaxel-saptamanal-ciclul2-2027-01-02.docx");
  });
});

const patient = { firstName: "Test", lastName: "Fictiv", fullName: "Test Fictiv", cnp: "1660515400005", cycleNumber: 1, treatmentDate: "2027-01-04", creatinine: "1", weight: "70", height: "175", age: "60", sex: "male" };
const shown = calculateRegimen(reg("tc-adj"), { bsa: 1.85, weight: 70, age: 60, crcl: 90 }, {}, 1);
const gen = (p: object, today?: string, answer = true) => {
  const asked: string[] = [];
  const res = generateSheet({ patient: { ...patient, ...p }, computed: shown, shown, stale: false, regimen: reg("tc-adj"), bsa: 1.85, weight: 70, crcl: 90, age: "60", height: "175", sex: "male", today, confirm: (t: string) => (asked.push(t), answer) }) as any;
  return { res, asked: asked.join(" ") };
};
const rand = (sheet: any) => sheetViews(sheet)[0].patientRows.flat().find(([l]) => l === "Diagnostic")![1];

describe("diagnosticul", () => {
  it("apare pe fișă; necompletat, rămâne rândul gol", () => {
    expect(rand(gen({ diagnosis: " Cancer mamar drept, stadiul II " }).res.sheet)).toBe("Cancer mamar drept, stadiul II");
    const { sheet } = gen({}).res;
    expect([rand(sheet), "diagnosis" in sheet.patient]).toEqual(["", false]);
  });
  it("se salvează la pacient și face fișa veche nevalabilă când se schimbă", () => {
    expect(patientRecord({ ...patient, diagnosis: "C50.9" }, undefined, 1)!.diagnosis).toBe("C50.9");
    expect("diagnosis" in patientRecord(patient, undefined, 1)!).toBe(false);
    expect(sheetBasis({ ...patient, diagnosis: "C50.9" }, {})).not.toBe(sheetBasis(patient, {}));
    expect(sheetBasis({ ...patient, diagnosis: "" }, {})).toBe(sheetBasis(patient, {}));
  });
});

describe("alergiile (decizia medicului, 02.01.2027)", () => {
  const alergii = (sheet: any) => sheetViews(sheet)[0].patientRows.flat().find(([l]) => l === "Alergii")![1];
  it("apar pe fișă; necompletate, rămâne rândul gol", () => {
    expect(alergii(gen({ allergies: " Penicilină " }).res.sheet)).toBe("Penicilină");
    for (const p of [{}, { allergies: "" }, { allergies: "  " }]) {
      const { res, asked } = gen(p);
      expect([alergii(res.sheet), "allergies" in res.sheet.patient, /alergi/i.test(asked)]).toEqual(["", false, false]);
    }
  });
  it("schimbate după generare, cer o fișă nouă", () => {
    const before = sheetBasis(patient, {}, {});
    expect(sheetBasisChanged(before, sheetBasis({ ...patient, allergies: "Penicilină" }, {}, {}))).toBe(true);
    expect(sheetBasisChanged(before, sheetBasis({ ...patient, allergies: " " }, {}, {}))).toBe(false);
    expect(sheetBasis({ ...patient, allergies: "" }, {})).toBe(sheetBasis(patient, {}));
  });
  it("la pacientul salvat: nu se pierd dacă pacientul e scris din nou; se șterg numai când medicul golește câmpul", () => {
    const p = { ...patient, allergies: "Penicilină" };
    const list = upsertPatient([], patientRecord(p, undefined, 1)!);
    expect(list[0].allergies).toBe("Penicilină");
    expect(upsertPatient(list, patientRecord(patient, undefined, 2)!)[0]).toMatchObject({ savedAt: 2, allergies: "Penicilină" });
    expect(upsertPatient(list, patientRecord({ ...patient, allergies: "Latex" }, undefined, 2)!)[0].allergies).toBe("Latex");
    expect(upsertPatient(list, patientRecord({ ...patient, allergies: "" }, undefined, 2)!)[0].allergies).toBe("");
    expect([savedAllergies(list, patient), savedAllergies(list, { cnp: "2660515400002" }), savedAllergies([], patient)]).toEqual(["Penicilină", "", ""]);
    expect("allergies" in patientRecord(patient, undefined, 1)!).toBe(false);
  });
});

describe("explicația de lângă „Generează fișa”", () => {
  const ok = { patient, shown, pending: [], stale: false, validity: { isValid: true, errors: [] } };
  it("gol când fișa se poate genera", () => expect(generateBlocks(ok)).toEqual([]));
  it("spune ce lipsește", () => {
    expect(generateBlocks({ ...ok, patient: { ...patient, cnp: "" } })).toEqual(["Lipsește: CNP (la „Date pacient”)."]);
    expect(generateBlocks({ ...ok, patient: null })).toEqual(["Lipsește: CNP, numele pacientului (la „Date pacient”)."]);
    expect(generateBlocks({ ...ok, stale: true })[0]).toMatch(/Recalculează/);
    expect(generateBlocks({ ...ok, validity: { isValid: false, errors: ["Greutatea lipsește"] } })[0]).toMatch(/Greutatea lipsește/);
    expect(generateBlocks({ ...ok, shown: shown.map((q) => ({ ...q, selected: false })) })[0]).toMatch(/Nu se administrează/);
    expect(generateBlocks({ ...ok, shown: shown.map((q, i) => (i ? q : { ...q, finalDose: 0 })) })).toEqual([`Doză lipsă sau 0 pentru: ${shown[0].drug.name}. Verificați greutatea, înălțimea și creatinina.`]);
    expect(generateBlocks({ ...ok, shown: shown.map((q, i) => (i ? q : { ...q, finalDose: 0 })), pending: [shown[0]] })).toEqual([`Alegeți doza pentru: ${shown[0].drug.name}.`]);
  });
});

describe("data tratamentului din trecut", () => {
  it("de la o zi în urmă; azi și în viitor nu", () => {
    const t = (d: string) => pastDateText(d, "2027-01-02");
    expect([t("2027-01-02"), t("2027-01-03"), t("")]).toEqual([null, null, null]);
    expect(t("2027-01-01")).toBe("Data tratamentului, 01.01.2027, este în trecut (ieri).");
    expect(t("2026-12-14")).toMatch(/\(acum 19 zile\)/);
    expect(t("2025-01-10")).toBe("Data tratamentului, 10.01.2025, este în trecut (acum 722 de zile).");
    expect(pastDateText("2025-01-10", undefined)).toBeNull();
  });
  it("la generare întreabă; „Nu” oprește, „Da” continuă", () => {
    expect(gen({ treatmentDate: "2027-01-03" }, "2027-01-04").asked).toMatch(/este în trecut \(ieri\)\. Generezi totuși fișa\?/);
    expect(gen({ treatmentDate: "2027-01-03" }, "2027-01-04").res.ok).toBe(true);
    expect(gen({ treatmentDate: "2027-01-03" }, "2027-01-04", false).res).toEqual({ ok: false, cancelled: true });
    expect(gen({}, "2027-01-04").asked).not.toMatch(/trecut/);
  });
});

describe("data de azi", () => {
  it("un singur loc în cod, după ceasul local (nu UTC)", () => {
    expect(localDay(new Date(2027, 0, 2, 0, 5))).toBe("2027-01-02");
    expect(localDay(new Date(2027, 11, 31, 23, 59))).toBe("2027-12-31");
    expect(localDay()).toBe(localDay(new Date()));
    const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? (x.name === "__tests__" ? [] : files(`${d}/${x.name}`)) : /\.tsx?$/.test(x.name) ? [`${d}/${x.name}`] : []));
    expect(files("src").filter((f) => /getMonth\(\) \+ 1\)\.padStart/.test(fs.readFileSync(f, "utf8")))).toEqual([]);
  });
});
