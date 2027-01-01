// Ora generării, numărul fișei și confirmările (B-15, P-06, P-08; 01.01.2027).
import { describe, expect, it } from "vitest";
import { confirmationText, generatedText, sheetNumber, stampSheet } from "../sheetStamp";
import { buildSheetRecord, createSheetSaver, patientSheets, SHEETS_KEY, type SheetSource } from "../sheets";
import { pageFoot, sheetViews } from "../sheetView";

const AT = new Date(2026, 11, 4, 9, 0, 4).getTime();
const P = { fullName: "Fictiv Test", cnp: "1660515400005", foNumber: "F-1", cycleNumber: 1, treatmentDate: "2026-12-04", nextCycleDate: "2026-12-25" };
const fisa = (confirmed: string[] = [], seed = 0.5) =>
  stampSheet({ patient: { ...P }, regimen: { id: "x", name: "Schema" }, calculatedDrugs: [{ name: "Docetaxel", dosage: "75", unit: "mg/m²", finalDose: 139 }] }, confirmed, AT, () => seed);

describe("urmele fișei", () => {
  it("confirmările rămân fără întrebarea finală", () => {
    expect(confirmationText("Creatinina nu este completată. Generezi totuși fișa?")).toBe("Creatinina nu este completată.");
    expect(confirmationText("Nu e aleasă premedicația pentru ziua 8. Pe fișă va scrie „Premedicație: NEALEASĂ”. Generezi totuși fișele?")).toBe("Nu e aleasă premedicația pentru ziua 8.");
    expect(confirmationText("Ciclul 1 este deja marcat. Înlocuiți fișa?")).toBe("Ciclul 1 este deja marcat.");
  });
  it("numărul: 6 cifre, același la aceeași fișă, altul la altă generare sau la alt ciclu ori altă dată", () => {
    const f = fisa();
    const n = sheetNumber(f);
    expect(n).toMatch(/^[1-9]\d{5}$/);
    expect(sheetNumber(JSON.parse(JSON.stringify(f)))).toBe(n);
    expect(sheetNumber(fisa([], 0.6))).not.toBe(n);
    expect(sheetNumber({ ...f, patient: { ...P, cycleNumber: 2 } })).not.toBe(n);
    expect(sheetNumber({ ...f, patient: { ...P, treatmentDate: "2026-12-05" } })).not.toBe(n);
    // fișă dintr-o versiune mai veche
    expect(sheetNumber({ patient: P })).toBe("");
    expect(generatedText(undefined)).toBe("");
  });
  it("pe fișă și în fișa salvată: același număr, aceeași oră; confirmările numai în cea salvată", () => {
    const f = fisa(["Creatinina nu este completată. Generezi totuși fișa?"]);
    const [v] = sheetViews(f);
    expect(v.sheetNo).toBe(sheetNumber(f));
    expect(v.generated).toBe("04.12.2026, 09:00:04");
    expect(pageFoot(v).replace(/\u00a0/g, " ")).toBe(`Fictiv Test · CNP 1660515400005 · F.O. F-1 · Ziua 1 · Fișa nr. ${v.sheetNo}`);
    expect(JSON.stringify(v)).not.toMatch(/Creatinina nu/);
    const rec = buildSheetRecord(f as unknown as SheetSource, undefined, AT + 5);
    expect(rec).toMatchObject({ no: v.sheetNo, generatedAt: AT, confirmations: ["Creatinina nu este completată."] });
    // fișa zilei 8: numărul primit, fără confirmări (sunt la ziua 1)
    const d8 = buildSheetRecord({ ...f, sheetNo: v.sheetNo, patient: { ...P, treatmentDate: "2026-12-11" }, day: 8 } as unknown as SheetSource, undefined, AT);
    expect(d8.no).toBe(v.sheetNo);
    expect("confirmations" in d8).toBe(false);
    // versiunea aplicației nu apare nicăieri (decizia medicului)
    expect(Object.keys(rec).concat(Object.keys(f)).join()).not.toMatch(/vers/i);
  });
  it("salvarea care nu reușește: fișa dinainte nu rămâne marcată ca ștearsă", () => {
    const m = new Map<string, string>();
    let full = false;
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full && k === SHEETS_KEY) throw new Error("plin"); m.set(k, v); } };
    createSheetSaver()(fisa() as unknown as SheetSource, undefined, store, AT);
    const before = JSON.stringify([...m]);
    full = true;
    expect(() => createSheetSaver()(fisa([], 0.7) as unknown as SheetSource, undefined, store, AT + 1000)).toThrow();
    expect(JSON.stringify([...m])).toBe(before);
  });
  it("lista pacientului: numai fișele lui, ziua 1, cea mai nouă prima", () => {
    const rec = (o: object, t: number) => ({ ...buildSheetRecord(fisa() as unknown as SheetSource, undefined, t), ...o });
    const list = [rec({ id: "a", treatmentDate: "2026-11-01" }, 1), rec({ id: "b" }, 2), rec({ id: "c", day: 8 }, 3), rec({ id: "d", fullName: "Alt Fictiv" }, 4)];
    expect(patientSheets(list, P).map((s) => s.id)).toEqual(["b", "a"]);
  });
});
