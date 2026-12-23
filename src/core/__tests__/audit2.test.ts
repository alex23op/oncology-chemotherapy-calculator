// Auditul 2 (23.12.2026): fișe, doze cumulative, sărbători, virgulă zecimală, „Revino”, combinare.
import { beforeEach, describe, expect, it } from "vitest";
import { findSlot, holiday, orthodoxEaster } from "../appointments";
import { cumulativeFor } from "../cumulative";
import { keepTreatment } from "../patients";
import { planNextCycle } from "../proposal";
import { createSheetSaver, doneSheetToReplace, loadSheets, matchSheet, upsertSheet, type SavedByGeneration } from "../sheets";
import { normalizeDecimal } from "../text";
import { planSeries } from "../../scheduler/logic";
import { cleanTS, flatExtras, mergeStamped, undoChange } from "../../scheduler/merge";
import { pharmacyDrug, pharmacyRows } from "../../scheduler/sheets";

/* eslint-disable @typescript-eslint/no-explicit-any */
const CNP = "1960515400012";
const sheet = (o: any = {}): any => ({
  id: "s1", savedAt: 1, fullName: "Popescu Ion", cnp: CNP, regimenId: "ac", regimenName: "AC", cycle: 1, treatmentDate: "2026-03-02", bsa: 2,
  drugs: [{ name: "Doxorubicin", dose: "120", unit: "mg", schemeDose: "60 mg/m²", day: "Day 1" }], ...o,
});
const appt = (o: any = {}): any => ({ id: "a1", cod: "Popescu Ion", tip: "Cură", da: "2026-03-02", ti: "08:00", dur: 120, st: "efectuat", loc: 1, trat: "", prot: "AC", pid: "ac", cn: 1, an: [], ...o });
const gen = (o: any = {}): any => ({
  patient: { fullName: "Popescu Ion", cnp: CNP, cycleNumber: 1, treatmentDate: "2026-12-04", effectiveBsa: 2, ...o },
  regimen: { id: "ac", name: "AC" },
  calculatedDrugs: [{ name: "Doxorubicin", finalDose: 120, unit: "mg", dosage: "60", day: "Day 1" }],
});
let mem: Record<string, string> = {};
const store: any = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => void (mem[k] = v), removeItem: (k: string) => void delete mem[k] };
beforeEach(() => {
  mem = {};
});

describe("fișele (grave 3 și 4)", () => {
  it("schema reluată: fișa curei vechi efectuate rămâne", () => {
    const old = sheet();
    const next = upsertSheet([old], sheet({ id: "s2", savedAt: 2, treatmentDate: "2026-12-04" }), 500, new Set(["s1"]));
    expect(next.map((x) => x.id)).toEqual(["s1", "s2"]);
    // aceeași cură, refăcută a doua zi: se înlocuiește
    expect(upsertSheet([old], sheet({ id: "s3", treatmentDate: "2026-03-03" }), 500, new Set(["s1"])).map((x) => x.id)).toEqual(["s3"]);
  });
  it("doneSheetToReplace: doar cura efectuată de la aceeași dată", () => {
    const q = { fullName: "Popescu Ion", cnp: CNP, regimenId: "ac", cycle: 1 };
    expect(doneSheetToReplace([sheet({ apptId: "a1" })], [appt()], { ...q, treatmentDate: "2026-03-02" })?.id).toBe("s1");
    expect(doneSheetToReplace([sheet({ apptId: "a1" })], [appt()], { ...q, treatmentDate: "2026-12-04" })).toBeNull();
    expect(doneSheetToReplace([sheet({ apptId: "a1" })], [appt({ st: "programat" })], { ...q, treatmentDate: "2026-03-02" })).toBeNull();
  });
  it("ciclul tastat „12”: fișa ciclului 1 se pune la loc, cea nouă ajunge la 12", () => {
    const save = createSheetSaver();
    mem.onco_sheets_v1 = JSON.stringify([sheet({ treatmentDate: "2026-12-01" })]);
    const g: SavedByGeneration = new Map();
    save(gen({ cycleNumber: 1 }), undefined, store, 10, g);
    save(gen({ cycleNumber: 12 }), undefined, store, 11, g);
    expect(loadSheets(store).map((s) => [s.cycle, s.treatmentDate]).sort()).toEqual([[1, "2026-12-01"], [12, "2026-12-04"]]);
  });
  it("fișa refăcută păstrează programarea celei înlocuite, și la a doua salvare; la alt ciclu nu o ia cu ea", () => {
    const save = createSheetSaver();
    mem.onco_sheets_v1 = JSON.stringify([sheet({ treatmentDate: "2026-12-03", apptId: "a1" })]);
    const g: SavedByGeneration = new Map();
    save(gen(), undefined, store, 10, g);
    save(gen({ foNumber: "x" }), undefined, store, 11, g);
    expect(loadSheets(store).map((s) => [s.cycle, s.apptId])).toEqual([[1, "a1"]]);
    save(gen({ cycleNumber: 2 }), undefined, store, 12, g);
    expect(loadSheets(store).map((s) => [s.cycle, s.apptId]).sort()).toEqual([[1, "a1"], [2, undefined]]);
  });
  it("alt pacient sau cură efectuată: fișa dinainte rămâne (verificarea independentă)", () => {
    const save = createSheetSaver();
    const g: SavedByGeneration = new Map();
    save(gen(), "a1", store, 10, g);
    save(gen({ fullName: "Ionescu Maria", cnp: "2960515400015" }), undefined, store, 11, g);
    expect(loadSheets(store).map((s) => s.fullName)).toEqual(["Popescu Ion", "Ionescu Maria"]);
    // ciclul 1 al Mariei e marcat efectuat, apoi se trece la ciclul 2, chiar cu aceeași programare
    const id = loadSheets(store)[1].id;
    mem.onco_sheets_v1 = JSON.stringify(loadSheets(store).map((s) => (s.id === id ? { ...s, apptId: "m1" } : s)));
    mem.onco_programator_v1 = JSON.stringify([appt({ id: "m1", cod: "Ionescu Maria", da: "2026-12-04" })]);
    save(gen({ fullName: "Ionescu Maria", cnp: "2960515400015", cycleNumber: 2 }), "m1", store, 12, g);
    expect(loadSheets(store).map((s) => s.cycle)).toEqual([1, 1, 2]);
  });
  it("istoric suprascris de versiunile vechi: total incomplet, nu mai mic fără avertisment", () => {
    const sheets = [sheet({ id: "n1", apptId: "n1", treatmentDate: "2026-11-02" })];
    const appts = [appt({ id: "o1" }), appt({ id: "n1", da: "2026-11-02" })];
    const r: any = cumulativeFor({ sheets, appts, prior: {}, limits: {} } as any, "Popescu Ion", {});
    expect([r.rows[0].done, r.missingSheets]).toEqual([60, 1]);
  });
  it("doza cumulativă la reluare: cura veche cu același ciclu se adună", () => {
    const sheets = [1, 2, 3].map((c) => sheet({ id: "s" + c, cycle: c, apptId: "a" + c, treatmentDate: `2026-0${c + 2}-02` }));
    const appts = [1, 2, 3].map((c) => appt({ id: "a" + c, cn: c, da: `2026-0${c + 2}-02` }));
    const r: any = cumulativeFor({ sheets, appts, prior: {}, limits: {} } as any, "Popescu Ion", { planned: { Doxorubicin: 60 }, excludeCycle: 1, excludeRegimen: "ac", excludeDate: "2026-12-04" });
    const row = r.rows.find((x: any) => /doxo/i.test(x.label));
    expect([row.done, row.planned, row.total]).toEqual([180, 60, 240]);
  });
});

describe("lista pentru farmacie (grava 7)", () => {
  it("fișa cea mai apropiată de dată; cea veche e marcată", () => {
    const a = appt({ da: "2026-12-04", st: "programat" });
    const old = sheet({ savedAt: 99 });
    expect(matchSheet([old], a)).toMatchObject({ id: "s1", weak: true, far: true });
    expect(matchSheet([old, sheet({ id: "s2", treatmentDate: "2026-12-04" })], a)?.id).toBe("s2");
    expect(pharmacyRows([a], [old], "2026-12-04")[0].sheet.far).toBe(true);
  });
  it("texte în română, cu „/zi”", () => {
    expect(pharmacyDrug({ name: "Docetaxel", dose: "148.5", unit: "mg", schemeDose: "75 mg/m²", solvent: "Normal Saline 0.9%", volume: 250, duration: "60 minutes", day: "Day 1" })).toEqual({
      name: "Docetaxel", dose: "148.5 mg", schemeDose: "75 mg/m²", solvent: expect.not.stringMatching(/saline/i), duration: expect.not.stringMatching(/minutes/), day: "Ziua 1",
    });
    const po = pharmacyDrug({ name: "Capecitabine", dose: "1650", unit: "mg", schemeDose: "1000 mg/m²/day", solvent: "", duration: "", day: "Days 1-14", route: "PO" });
    expect([po.dose, po.schemeDose, po.solvent, po.day]).toEqual(["1650 mg/zi", "1000 mg/m²/zi", "–", "Zilele 1–14"]);
    expect(pharmacyDrug({ name: "X", dose: 1, unit: "mg", route: "IV" }).solvent).toBe(""); // nenotat, nu „fără”
  });
});

describe("sărbătorile legale", () => {
  it("Paștele ortodox și zilele libere", () => {
    expect([2024, 2025, 2026, 2027, 2028].map(orthodoxEaster)).toEqual(["2024-05-05", "2025-04-20", "2026-04-12", "2027-05-02", "2028-04-16"]);
    expect(holiday("2026-04-10")).toBe("Vinerea Mare");
    expect(holiday("2026-06-01")).not.toBeNull();
    expect(holiday("2026-12-24")).toBeNull();
  });
  it("locul liber sare peste ele", () => {
    const q = { target: "2026-12-25", ti: "08:00", dur: 60, cod: "X", beds: 2 };
    expect(findSlot([], q)?.da).toBe("2026-12-28");
    expect(findSlot([], { ...q, skipHolidays: false })?.da).toBe("2026-12-25");
  });
});

describe("programator", () => {
  it("„Toate ciclurile” nu dublează ciclul deja propus", () => {
    const a = appt({ da: "2026-12-01", iv: 21, cyn: 4 });
    const p = appt({ id: "p2", da: "2026-12-23", cn: 2, st: "programat", pr: true });
    let n = 0;
    const plan = planSeries([a, p], a, 4, { skipExisting: true, beds: 2, blocks: [], today: "2026-12-04", newId: () => "n" + ++n });
    expect(plan.map((x: any) => [x.cn, x.exists?.id ?? null, x.appt?.da ?? null])).toEqual([[2, "p2", null], [3, null, "2027-01-13"], [4, null, "2027-02-03"]]);
  });
  it("„Revino” anulează doar modificarea proprie", () => {
    const before = { A: [appt(), appt({ id: "a2", nt: "x" })], B: [] };
    const after = { A: [appt({ st: "anulat" }), appt({ id: "a2", nt: "x" })], B: [{ id: "b1" }] };
    const now = { A: [appt({ st: "anulat", nt: "coleg" }), appt({ id: "a2", nt: "y" }), appt({ id: "c1" })], B: [{ id: "b1" }, { id: "b2" }] };
    const r = undoChange(before, after, now);
    expect(r.A.map((x: any) => [x.id, x.st, x.nt])).toEqual([["a1", "efectuat", "coleg"], ["a2", "efectuat", "y"], ["c1", "efectuat", undefined]]);
    expect(r.B).toEqual([{ id: "b2" }]);
    // ștergere anulată
    expect(undoChange({ A: [appt()], B: [] }, { A: [], B: [] }, { A: [appt({ id: "c1" })], B: [] }).A.map((x: any) => x.id)).toEqual(["c1", "a1"]);
  });
  it("combinarea: doza anterioară corectată sau ștearsă nu revine la valoarea din fișier", () => {
    const k = "R|cnp:" + CNP + "|doxorubicin";
    const file = flatExtras({ ["cnp:" + CNP]: { doxorubicin: 300 } }, { doxorubicin: 450 }, [{ id: "b1", a: "2026-12-28", b: "2026-12-28", m: "" }]);
    const corrected = mergeStamped(flatExtras({ ["cnp:" + CNP]: { doxorubicin: 200 } }, {}, []), { [k]: 5 }, file, {});
    expect(corrected.R["cnp:" + CNP].doxorubicin).toBe(200);
    expect(corrected.L.doxorubicin).toBe(450);
    expect(corrected.B).toHaveLength(1);
    expect(mergeStamped({}, { [k]: 5 }, file, { [k]: 4 }).R).toEqual({});
    expect(mergeStamped({}, {}, file, {}).R["cnp:" + CNP].doxorubicin).toBe(300); // date vechi, fără momente
    expect(cleanTS({ [k]: 5, __x: 3, "L|a": "x" })).toEqual({ [k]: 5 });
  });
});

describe("restul", () => {
  it("virgula zecimală", () => {
    expect(["72,5", "0,85", "1.2", "1,2,3", "-5", "a7"].map((v) => normalizeDecimal(v))).toEqual(expect.arrayContaining(["72.5", "0.85", "1.2"]));
    expect(normalizeDecimal("-5")).not.toContain("-");
  });
  it("salvarea manuală nu inventează un ciclu făcut", () => {
    const r: any = { id: CNP, lastRegimenId: "ac", lastRegimenName: "AC", lastCycle: 1 };
    expect(keepTreatment([], r).lastCycle).toBeUndefined();
    expect(keepTreatment([{ ...r, lastCycle: 3 }], r).lastCycle).toBe(3);
    expect(keepTreatment([{ ...r, lastRegimenId: "tc", lastCycle: 3 }], r).lastCycle).toBeUndefined();
  });
  it("ciclul următor se propune și la o schemă reluată (ciclul 2 vechi, efectuat, nu îl blochează)", () => {
    const old = [appt({ da: "2026-03-02" }), appt({ id: "a2", cn: 2, da: "2026-03-23" })];
    const q = { cod: "Popescu Ion", regimenId: "ac", regimenName: "AC", cycle: 1, treatmentDate: "2026-11-02", nextDate: "2026-11-23" };
    const r: any = planNextCycle(old, q, { beds: 2, newId: () => "n" });
    expect([r.status, r.appt.da, r.appt.cn]).toEqual(["ok", "2026-11-23", 2]);
    expect(planNextCycle(old, { ...q, treatmentDate: "2026-03-02", nextDate: "2026-03-23" }, { beds: 2, newId: () => "n" }).status).toBe("exists");
  });
});
