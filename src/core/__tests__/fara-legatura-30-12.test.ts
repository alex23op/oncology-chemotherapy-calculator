// Fără legătura cu programatorul (decizia medicului, 30.12.2026): dozele cumulative din fișele generate, cu bifa
// „nu s-a administrat”; regulile calendarului pe paturi.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { applyPhase } from "../phases";
import { calculateRegimen } from "../dose";
import { generateSheet, plannedCumulative } from "../doseStep";
import { createSheetSaver, doneSheetIds, loadSheets, patientCures, pruneSheets, setNotGiven, storedAppts, unmarkedSheetIds, type SavedByGeneration } from "../sheets";
import { loadCumulativeContext } from "../cumulative";
import { linkOn } from "../link";
import { mergeSheets } from "@/scheduler/sheets";
import { bedBusy, bedColor, bedInUse, columnOf, copyOf, dayRange, monthDays, placeIssues, placeOn } from "@/scheduler/board";

const G = globalThis as { __OC_LINK?: boolean };
beforeAll(() => void delete G.__OC_LINK);
afterAll(() => void (G.__OC_LINK = true));

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const CNP = "1960515400012";
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
type Opt = { cnp?: string; name?: string; now?: number; gen?: SavedByGeneration };
function cure(st: Storage, id: string, cycle: number, date: string, o: Opt = {}) {
  const regimen = applyPhase(all.find((r) => r.id === id)!, cycle);
  const lines = calculateRegimen(regimen, { bsa: 2, weight: 80, age: 50, crcl: 100 }, {}, cycle);
  const patient = { fullName: o.name || "Popescu Ion", cnp: o.cnp ?? CNP, cycleNumber: cycle, treatmentDate: date, weight: "80", height: "180", age: "50" };
  const g: any = generateSheet({ patient, computed: lines, shown: lines, stale: false, regimen, bsa: 2, weight: 80, crcl: 100, age: 50, height: 180, sex: "male", supportiveData: null, confirm: () => true });
  if (!g.ok) throw new Error(g.error);
  const now = o.now ?? 1.79e12 + cycle * 1000;
  const save = createSheetSaver();
  save(g.sheet, undefined, st, now, o.gen);
  for (const e of g.sheet.extraSheets || []) {
    const d = new Date(date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + e.day - 1);
    save({ ...g.sheet, patient: { ...g.sheet.patient, treatmentDate: d.toISOString().slice(0, 10) }, calculatedDrugs: e.calculatedDrugs, day: e.day }, undefined, st, now - e.day);
  }
  return { patient, lines };
}
/** Totalul de doxorubicină arătat la „Calcul doze”, ca în aplicație. */
const doxo = (st: Storage, id: string, cycle: number, date: string, o: Opt = {}) => {
  const { patient, lines } = cure(mem(), id, cycle, date, o);
  const r = plannedCumulative(patient, 2, lines, cycle, id, () => loadCumulativeContext(st), "2026-12-30");
  return { r, row: r?.rows.find((x) => x.key === "Doxorubicin") };
};
const AC = "ac-t-neoadj";

describe("dozele cumulative fără programator", () => {
  it("legătura e oprită în aplicația livrată", () => expect(linkOn()).toBe(false));
  it("fiecare fișă generată se socotește administrată", () => {
    const st = mem();
    cure(st, AC, 1, "2026-11-01");
    cure(st, AC, 2, "2026-11-22");
    const { r, row } = doxo(st, AC, 3, "2026-12-13");
    expect(row).toMatchObject({ done: 120, planned: 60, total: 180 });
    expect(r!.unmarked).toBeUndefined();
    expect(r!.missingSheets).toBe(0);
  });
  it("programările din calendar nu schimbă totalul", () => {
    const st = mem();
    cure(st, AC, 1, "2026-11-01");
    st.setItem("onco_programator_v1", JSON.stringify([{ id: "a", cod: "Popescu Ion", tip: "Cură", dur: 60, da: "2026-11-01", ti: "08:00", st: "anulat", cn: 1, pid: AC }]));
    expect(doxo(st, AC, 2, "2026-11-22").row).toMatchObject({ done: 60, total: 120 });
    expect(storedAppts(st)).toEqual([]);
  });
  it("fișa regenerată pentru același ciclu nu se numără de două ori", () => {
    const st = mem();
    cure(st, AC, 1, "2026-11-01");
    cure(st, AC, 1, "2026-11-03", { now: 1.7901e12 });
    expect(loadSheets(st)).toHaveLength(1);
    // și cea în lucru: ciclul 1 regenerat acum nu își adună și fișa veche
    expect(doxo(st, AC, 1, "2026-11-03").row).toMatchObject({ done: 0, planned: 60, total: 60 });
  });
  it("ciclul corectat la pasul 5, în aceeași generare, mută fișa", () => {
    const st = mem();
    const gen: SavedByGeneration = new Map();
    cure(st, AC, 1, "2026-11-01", { gen });
    cure(st, AC, 2, "2026-11-01", { gen, now: 1.7901e12 });
    expect(loadSheets(st).map((s) => s.cycle)).toEqual([2]);
  });
  it("„nu s-a administrat” scoate cura din total și se poate retrage", () => {
    const st = mem();
    cure(st, AC, 1, "2026-11-01");
    cure(st, AC, 2, "2026-11-22");
    const [first] = patientCures(loadSheets(st), { fullName: "Popescu Ion", cnp: CNP });
    setNotGiven(first.id, true, st);
    expect(doxo(st, AC, 3, "2026-12-13").row).toMatchObject({ done: 60, total: 120 });
    setNotGiven(first.id, false, st);
    expect(doxo(st, AC, 3, "2026-12-13").row).toMatchObject({ done: 120, total: 180 });
  });
  it("cura amânată și regenerată mult mai târziu: ambele fișe apar, medicul bifează", () => {
    const st = mem();
    cure(st, AC, 1, "2026-11-01");
    cure(st, AC, 1, "2026-11-20", { now: 1.7901e12 });
    const cures = patientCures(loadSheets(st), { fullName: "Popescu Ion", cnp: CNP });
    expect(cures).toHaveLength(2);
    setNotGiven(cures[0].id, true, st);
    expect(doxo(st, AC, 2, "2026-12-11").row).toMatchObject({ done: 60, total: 120 });
  });
  it("MVAC: doxorubicina din ziua 2 se adună, iar bifa o scoate cu totul", () => {
    const st = mem();
    cure(st, "gu-ddmvac", 1, "2026-11-01");
    cure(st, "gu-ddmvac", 2, "2026-11-15");
    expect(doxo(st, "gu-ddmvac", 3, "2026-11-29").row).toMatchObject({ done: 60, planned: 30, total: 90 });
    setNotGiven(patientCures(loadSheets(st), { fullName: "Popescu Ion", cnp: CNP })[0].id, true, st);
    expect(doxo(st, "gu-ddmvac", 3, "2026-11-29").row).toMatchObject({ done: 30, total: 60 });
  });
  it("omonimul cu alt CNP nu se adună", () => {
    const st = mem();
    cure(st, AC, 1, "2026-11-01", { cnp: "2850101400013" });
    expect(doxo(st, AC, 1, "2026-11-22").row).toMatchObject({ done: 0, total: 60 });
    expect(patientCures(loadSheets(st), { fullName: "Popescu Ion", cnp: CNP })).toEqual([]);
  });
  it("fișele cu medicamente cumulative nu se șterg la curățare; celelalte, da", () => {
    const st = mem();
    cure(st, AC, 1, "2026-01-01", { now: 1.7e12 });
    cure(st, "gu-ddmvac", 1, "2026-01-01", { now: 1.7e12, name: "Alt Pacient" });
    cure(st, "gi-colorectal-004", 1, "2026-01-01", { now: 1.7e12, name: "Fara Cumulativ" });
    expect(unmarkedSheetIds(loadSheets(st), []).size).toBe(0);
    pruneSheets(0, st, 1.8e12, []);
    const left = loadSheets(st);
    expect(new Set(left.map((s) => s.fullName))).toEqual(new Set(["Popescu Ion", "Alt Pacient"]));
    expect(doneSheetIds(left, []).size).toBe(left.length); // MVAC: și fișa zilei 2
  });
  it("între calculatoare câștigă bifa pusă ultima", () => {
    const s = { id: "1", fullName: "A", cycle: 1, savedAt: 5, drugs: [], regimenId: "x", regimenName: "x" } as never;
    const a = { ...(s as object), notGiven: true, mk: 10 }, b = { ...(s as object), notGiven: false, mk: 20 };
    expect(mergeSheets([a], [b])[0].notGiven).toBe(false);
    expect(mergeSheets([b], [a])[0].notGiven).toBe(false);
    expect(mergeSheets([s], [a])[0].notGiven).toBe(true);
  });
});

describe("calendarul pe paturi", () => {
  const ap = (o: object) => ({ id: "a", cod: "Popescu Ion", tip: "Cură", dur: 120, da: "2026-12-04", ti: "08:00", loc: 1, st: "programat", ...o });
  it("orele 08–20, extinse doar la nevoie", () => {
    expect(dayRange([])).toEqual([480, 1200]);
    expect(dayRange([ap({ ti: "07:30" }), ap({ ti: "19:30" })] as never)).toEqual([420, 1320]);
  });
  it("coloana și culoarea: patul scos ajunge la „Alte”", () => {
    expect([columnOf({ loc: 3 }, 3), columnOf({ loc: 4 }, 3), columnOf({ loc: 0 }, 3)]).toEqual([3, 0, 0]);
    expect(new Set([1, 2, 3, 0].map((b) => bedColor(b, 3))).size).toBe(4);
  });
  it("patul e ocupat de orice fel de programare activă; atingerea capetelor nu e suprapunere", () => {
    const l = [ap({ id: "b", cod: "X", tip: "Consultație" })];
    expect(bedBusy(l, ap({ ti: "09:00" }), 1)).toBe(true);
    expect(bedBusy(l, ap({ ti: "10:00" }), 1)).toBe(false);
    expect(bedBusy([ap({ id: "b", st: "anulat" })], ap({ ti: "09:00" }), 1)).toBe(false);
  });
  it("întreabă doar pentru ce s-a schimbat", () => {
    const l = [ap({}), ap({ id: "b", cod: "X", ti: "09:00" })];
    // suprapunere veche: schimbarea notei nu mai întreabă, mutarea da
    expect(placeIssues(l, ap({ nt: "x" }), l[0], [])).toEqual([]);
    expect(placeIssues(l, ap({ ti: "09:30" }), l[0], [])).toHaveLength(1);
    expect(placeIssues([], ap({ da: "2026-12-25" }), undefined, [])[0]).toMatch(/sărbătoare/);
    expect(placeIssues([], ap({}), undefined, [{ a: "2026-12-01", b: "2026-12-05", m: "concediu" }])[0]).toMatch(/concediu/);
    expect(placeIssues([], ap({ ti: "19:00" }), undefined, [])[0]).toMatch(/08:00–20:00/);
    expect(placeIssues([ap({ id: "c", loc: 2 })], ap({}), undefined, [])[0]).toMatch(/Același pacient/);
  });
  it("locul din altă zi: același pat și aceeași oră, apoi alt pat, apoi altă oră", () => {
    const busy = (loc: number, ti = "08:00", dur = 720) => ap({ id: "z" + loc + ti, cod: "Z" + loc + ti, da: "2026-12-08", loc, ti, dur });
    expect(placeOn([], ap({}), "2026-12-08", 3)).toEqual({ ti: "08:00", loc: 1 });
    expect(placeOn([busy(1)], ap({}), "2026-12-08", 3)).toEqual({ ti: "08:00", loc: 2 });
    expect(placeOn([busy(1, "08:00", 120), busy(2, "08:00", 60)], ap({}), "2026-12-08", 2)).toEqual({ ti: "10:00", loc: 1 });
    expect(placeOn([busy(1), busy(2)], ap({}), "2026-12-08", 2)).toBeNull();
    expect(placeOn([busy(1)], ap({ loc: 0 }), "2026-12-08", 3)).toEqual({ ti: "08:00", loc: 0 });
  });
  it("copia nu ia ciclul, notele, statutul sau motivul", () => {
    expect(copyOf(ap({ cn: 4, nt: "n", st: "efectuat", mo: "m", prot: "FOLFIRI" }), "n1", "2026-12-18")).toMatchObject({ id: "n1", cn: 0, nt: "", st: "programat", mo: "", prot: "FOLFIRI", loc: 1, ti: "08:00", dur: 120, da: "2026-12-18" });
  });
  it("patul cu programări de azi înainte nu se scoate", () => {
    const l = [ap({ loc: 3 }), ap({ id: "b", loc: 3, da: "2026-12-01" }), ap({ id: "c", loc: 3, st: "anulat" })];
    expect(bedInUse(l, 3, "2026-12-04")).toBe(1);
    expect(bedInUse(l, 3, "2026-12-05")).toBe(0);
  });
  it("luna începe lunea", () => expect([monthDays(2026, 11)[0], monthDays(2026, 11)[41]]).toEqual(["2026-11-30", "2027-01-10"]));
});
