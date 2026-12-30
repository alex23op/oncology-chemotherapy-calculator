// Observațiile de pe fișă (30.12.2026): la medicament și generale, pe fiecare fișă; fișa veche când se schimbă.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { applyPhase } from "../phases";
import { generateSheet, sameSeriesWork, sheetBasis, sheetBasisChanged, writtenNotes } from "../doseStep";
import { schemeDoseText, sheetViews } from "../sheetView";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const PT = { fullName: "Popescu Ion", cnp: "1960515400012", treatmentDate: "2026-12-01", weight: "80", height: "180", age: "50" };

/** fișa schemei, cu observații după numele medicamentului */
const views = (id: string, notes: Record<string, string> = {}, sheetNote?: string) => {
  const regimen = applyPhase(reg(id), 1);
  const lines = calculateRegimen(regimen, { bsa: 2, weight: 80, age: 50, crcl: 100 }, {}, 1);
  const shown = lines.map((q) => (notes[q.drug.name] !== undefined ? { ...q, observation: notes[q.drug.name] } : q));
  const r = generateSheet({
    patient: { ...PT, cycleNumber: 1 }, computed: lines, shown, stale: false, regimen, bsa: 2, weight: 80, crcl: 100, age: 50, height: 180, sex: "male", supportiveData: null,
    sheetNote, confirm: () => true,
  });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return { sheet: r.sheet as { clinicalNotes: string }, views: sheetViews(r.sheet as never) };
};

describe("observațiile pe fișă", () => {
  it("apar la medicamentul lor, pe fiecare zi în care se dă, fără spațiile de la capete", () => {
    const { views: v } = views("00696a", { Cetuximab: "  Rash gradul 2 \n" });
    expect(v).toHaveLength(3);
    const rows = v.flatMap((s) => s.drugs);
    for (const d of rows) expect([d.name, d.observation]).toEqual([d.name, d.name === "Cetuximab" ? "Rash gradul 2" : ""]);
    expect(rows.filter((d) => d.observation)).toHaveLength(2); // zilele 1 și 15
  });
  it("goale sau doar spații: nimic pe fișă", () => {
    const { sheet, views: v } = views("00696a", { Cetuximab: "   " }, "  \n ");
    expect(v.flatMap((s) => s.drugs).some((d) => d.observation)).toBe(false);
    expect(sheet.clinicalNotes).toBe("");
  });
  it("cea generală ajunge la „Observații”; dozele nu se schimbă", () => {
    const a = views("lung-kn407");
    const b = views("lung-kn407", { Paclitaxel: "x" }, " Port ");
    expect(b.sheet.clinicalNotes).toBe("Port");
    expect(b.views[0].drugs.map(({ observation: _, ...d }) => d)).toEqual(a.views[0].drugs.map(({ observation: _, ...d }) => d));
  });
});

describe("fișa după modificarea observațiilor", () => {
  const work = (x: object, key = "p|r|1") => ({ key, choices: {}, saved: null, ...x });
  const basis = (x: object, key?: string) => sheetBasis(PT, work(x, key));
  it("aceleași (spațiile și casetele goale nu contează): fișa rămâne bună", () => {
    expect(basis({})).toBe(basis({ notes: { 0: " " }, sheetNote: "" }));
    expect(sheetBasisChanged(basis({ notes: { 1: "a" } }), basis({ notes: { 1: " a ", 2: "" } }))).toBe(false);
  });
  it("schimbate, adăugate sau șterse: cere fișă nouă, și la alt ciclu", () => {
    for (const key of ["p|r|1", "p|r|2"]) {
      expect(sheetBasisChanged(basis({ notes: { 1: "a" } }), basis({ notes: { 1: "b" } }, key))).toBe(true);
      expect(sheetBasisChanged(basis({}), basis({ sheetNote: "a" }, key))).toBe(true);
      expect(sheetBasisChanged(basis({ sheetNote: "a" }), basis({}, key))).toBe(true);
      expect(sheetBasisChanged(basis({ sheetNote: "a" }), basis({ sheetNote: "a" }, key))).toBe(false);
    }
  });
  it("writtenNotes păstrează doar ce e scris", () => {
    expect(writtenNotes(null)).toEqual({});
    expect(writtenNotes({ notes: { 0: "", 1: " a " }, sheetNote: " " })).toEqual({ notes: { 1: "a" } });
  });
  it("la corectarea ciclului rămân; după tipărire sau la altă schemă, nu", () => {
    const w = work({ notes: { 0: "a" }, sheetNote: "g", volumes: { 0: 250 } });
    expect(sameSeriesWork(w, "p|r|2")).toEqual({ notes: { 0: "a" }, sheetNote: "g", volumes: { 0: 250 } });
    expect(sameSeriesWork({ ...w, closed: true }, "p|r|2")).toEqual({ volumes: { 0: 250 } });
    for (const k of ["p|alta|1", "alt|r|1"]) expect(sameSeriesWork(w, k)).toEqual({});
    expect(sameSeriesWork(undefined, "p|r|1")).toEqual({});
  });
});

it("doza din schemă la carboplatină: „AUC 6”", () => {
  expect(schemeDoseText("AUC6", "AUC")).toBe("AUC 6");
  expect(schemeDoseText("5", "AUC")).toBe("AUC 5");
  expect(schemeDoseText("85", "mg/m²")).toBe("85 mg/m²");
});
