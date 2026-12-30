// Dozele cumulative când medicamentul se dă și în zilele 8/15 (30.12.2026): se adună dozele scrise pe fișa fiecărei
// zile; o zi omisă nu se numără. BEP: bleomicina 1, 8, 15; FLOT + durvalumab: oxaliplatina 1, 15; MVAC: ziua 2.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { applyPhase } from "../phases";
import { calculateRegimen } from "../dose";
import { generateSheet, plannedCumulative } from "../doseStep";
import { createSheetSaver, loadSheets, removeStaleDaySheets, setNotGiven } from "../sheets";
import { cumulativeFor, cumulativeKey, loadCumulativeContext } from "../cumulative";
import { administrationsPerCycle } from "../text";
import type { DrugCalculation, Regimen } from "../types";

const G = globalThis as { __OC_LINK?: boolean };
beforeAll(() => void delete G.__OC_LINK); // ca în aplicația livrată: totalul din fișe
afterAll(() => void (G.__OC_LINK = true));

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const CNP = "1960515400012";
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
const plus = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
/** Dozele schimbate în zilele 8/15: 0 = „Nu se administrează”. */
type Days = Record<number, number>;
const linesOf = (r: Regimen, cycle: number, days: Days, day1?: number): DrugCalculation[] =>
  calculateRegimen(r, { bsa: 2, weight: 80, age: 45, crcl: 100 }, {}, cycle).map((q) =>
    !cumulativeKey(q.drug.name)
      ? q
      : { ...q, ...(day1 ? { finalDose: day1 } : {}), extraAdministrations: q.extraAdministrations?.map((x) => (days[x.day] === 0 ? { ...x, omitted: true } : days[x.day] ? { ...x, finalDose: days[x.day] } : x)) },
  );
const pt = (cycle: number, date: string) => ({ fullName: "Popescu Ion", cnp: CNP, cycleNumber: cycle, treatmentDate: date, weight: "80", height: "180", age: "45" });
let clock = 1.79e12;
function cure(st: Storage, id: string, cycle: number, date: string, days: Days = {}, day1?: number) {
  const regimen = applyPhase(all.find((r) => r.id === id)!, cycle);
  const lines = linesOf(regimen, cycle, days, day1);
  const g: any = generateSheet({ patient: pt(cycle, date), computed: lines, shown: lines, stale: false, regimen, bsa: 2, weight: 80, crcl: 100, age: 45, height: 180, sex: "male", supportiveData: null, confirm: () => true });
  if (!g.ok) throw new Error(g.error);
  const save = createSheetSaver();
  const now = (clock += 1000);
  save(g.sheet, undefined, st, now);
  const extra = g.sheet.extraSheets || [];
  removeStaleDaySheets(pt(cycle, date), id, cycle, extra.map((e: any) => e.day), () => false, st, date);
  for (const e of extra) save({ ...g.sheet, patient: { ...g.sheet.patient, treatmentDate: plus(date, e.day - 1) }, calculatedDrugs: e.calculatedDrugs, day: e.day }, undefined, st, now - e.day);
}
const done = (st: Storage, key: string) => cumulativeFor(loadCumulativeContext(st), "Popescu Ion", { cnp: CNP, today: "2026-12-30" }).rows.find((r) => r.key === key)?.done;
const planned = (id: string, key: string, days: Days = {}, day1?: number) => {
  const r = applyPhase(all.find((x) => x.id === id)!, 1);
  return plannedCumulative(pt(1, "2026-11-02"), 2, linesOf(r, 1, days, day1), 1, id, () => loadCumulativeContext(mem()))?.rows.find((x) => x.key === key)?.planned;
};

const CASES: [string, string, string, Days, number | undefined, number][] = [
  ["BEP întreg", "gu-101", "Bleomycin", {}, undefined, 90],
  ["BEP fără ziua 8", "gu-101", "Bleomycin", { 8: 0 }, undefined, 60],
  ["BEP fără zilele 8 și 15", "gu-101", "Bleomycin", { 8: 0, 15: 0 }, undefined, 30],
  ["BEP cu 15 unități în ziua 15", "gu-101", "Bleomycin", { 15: 15 }, undefined, 75],
  ["BEP cu ziua 1 redusă și celelalte întregi", "gu-101", "Bleomycin", {}, 15, 75],
  ["FLOT + durvalumab întreg", "gi-gastric-flot-durvalumab", "Oxaliplatin", {}, undefined, 170],
  ["FLOT + durvalumab fără ziua 15", "gi-gastric-flot-durvalumab", "Oxaliplatin", { 15: 0 }, undefined, 85],
  ["FLOT + durvalumab cu 100 mg în ziua 15", "gi-gastric-flot-durvalumab", "Oxaliplatin", { 15: 100 }, undefined, 135],
  ["MVAC întreg", "gu-ddmvac", "Doxorubicin", {}, undefined, 30],
  ["MVAC cu 40 mg în ziua 2", "gu-ddmvac", "Doxorubicin", { 2: 40 }, undefined, 20],
];
describe("se adună dozele scrise pe fișa fiecărei zile", () => {
  it.each(CASES)("%s", (_, id, key, days, day1, total) => {
    expect(planned(id, key, days, day1)).toBe(total); // înainte de generare
    const st = mem();
    cure(st, id, 1, "2026-11-02", days, day1);
    expect(done(st, key)).toBe(total); // după generare
  });
  it("mai multe cicluri; „nu s-a administrat” scoate toată cura", () => {
    const st = mem();
    cure(st, "gu-101", 1, "2026-10-05");
    cure(st, "gu-101", 2, "2026-10-26", { 15: 0 });
    cure(st, "gu-101", 3, "2026-11-16", { 8: 20 });
    expect(done(st, "Bleomycin")).toBe(90 + 60 + 80);
    setNotGiven(loadSheets(st).find((s) => s.cycle === 2 && !s.day)!.id, true, st);
    expect(done(st, "Bleomycin")).toBe(90 + 80);
  });
  it("fișa regenerată fără ziua 15: ziua veche nu se mai adună și dispare", () => {
    const st = mem();
    cure(st, "gu-101", 1, "2026-11-02");
    cure(st, "gu-101", 1, "2026-11-02", { 15: 0 });
    expect(done(st, "Bleomycin")).toBe(60);
    expect(loadSheets(st).map((s) => s.day || 1).sort((a, b) => Number(a) - Number(b))).toEqual([1, 8]);
  });
  it("MVAC regenerat fără doxorubicină: fișa veche a zilei 2 nu mai rămâne", () => {
    const st = mem();
    cure(st, "gu-ddmvac", 1, "2026-06-01"); // schema reluată mai târziu, la același ciclu
    cure(st, "gu-ddmvac", 1, "2026-11-02");
    expect(done(st, "Doxorubicin")).toBe(60);
    expect(removeStaleDaySheets(pt(1, "2026-11-02"), "gu-ddmvac", 1, [], () => false, st, "2026-11-02")).toEqual([2]);
    expect(done(st, "Doxorubicin")).toBe(30);
  });
  it("schema reluată la același ciclu: fiecare cură cu zilele ei", () => {
    const st = mem();
    cure(st, "gu-101", 1, "2026-06-01", { 8: 0 });
    cure(st, "gu-101", 1, "2026-11-02", { 15: 10 });
    expect(done(st, "Bleomycin")).toBe(60 + 70);
  });
});

describe("totalul nu iese prea mic", () => {
  const edit = (st: Storage, f: (l: any[]) => any[]) => st.setItem("onco_sheets_v1", JSON.stringify(f(JSON.parse(st.getItem("onco_sheets_v1")!))));
  it("fișa unei zile a fost ștearsă: se numără cu doza zilei 1", () => {
    const st = mem();
    cure(st, "gu-101", 1, "2026-11-02", { 15: 0 });
    edit(st, (l) => l.filter((s) => s.day !== 8));
    expect(done(st, "Bleomycin")).toBe(60);
  });
  it("fișele vechi, fără zilele notate, rămân la numărul din schemă", () => {
    const st = mem();
    cure(st, "gu-101", 1, "2026-11-02", { 8: 20 });
    const old = (l: any[]) => l.map((s) => ({ ...s, drugs: s.drugs.map(({ sheetDays: _, ...d }: any) => d) }));
    edit(st, old);
    expect(done(st, "Bleomycin")).toBe(80); // cu fișe separate: dozele de pe ele
    edit(st, (l) => l.filter((s) => !s.day));
    expect(done(st, "Bleomycin")).toBe(90); // fără fișe separate: 3 administrări
  });
});

it("toate schemele: zilele cu fișă separată acoperă toate administrările medicamentelor cumulative", () => {
  for (const r of all)
    for (const p of r.phases?.length ? r.phases.map((x) => applyPhase(r, x.fromCycle || 1, x.id)) : [r])
      for (const d of p.drugs)
        if (cumulativeKey(d.name) && d.extraDays?.length) expect([r.id, d.name, (d.skipDay1 ? 0 : 1) + d.extraDays.length]).toEqual([r.id, d.name, administrationsPerCycle(d.day)]);
});
