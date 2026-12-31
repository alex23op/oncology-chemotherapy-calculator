// Auditul din 29.12.2026, punctul 1: doxorubicina din MVAC la 14 zile (doar pe fișa zilei 2) intră în doza cumulativă.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { applyPhase } from "../phases";
import { calculateRegimen } from "../dose";
import { generateSheet, plannedCumulative } from "../doseStep";
import { createSheetSaver, doneSheetIds, loadSheets, pruneSheets, unmarkedSheetIds } from "../sheets";
import { cumulativeFor } from "../cumulative";
import { cumulativeKey } from "../cumulative";
import type { Appointment, SheetRecord } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const CNP = "1960515400004";
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
/** Generează și salvează fișele unei cure ca în aplicație: ziua 1 și fișele separate ale celorlalte zile. */
function cure(st: Storage, id: string, cycle: number, date: string, visits: Record<number, string> = {}, now = 1.79e12) {
  const regimen = applyPhase(all.find((r) => r.id === id)!, cycle);
  const lines = calculateRegimen(regimen, { bsa: 2, weight: 80, age: 50, crcl: 100 }, {}, cycle);
  const patient = { fullName: "Popescu Ion", cnp: CNP, cycleNumber: cycle, treatmentDate: date, weight: "80", height: "180", age: "50" };
  const g: any = generateSheet({ patient, computed: lines, shown: lines, stale: false, regimen, bsa: 2, weight: 80, crcl: 100, age: 50, height: 180, sex: "male", supportiveData: null, confirm: () => true });
  if (!g.ok) throw new Error(g.error);
  const save = createSheetSaver();
  save(g.sheet, `${id}-${cycle}`, st, now + cycle * 1000);
  for (const e of g.sheet.extraSheets || []) {
    const d = new Date(date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + e.day - 1);
    save({ ...g.sheet, patient: { ...g.sheet.patient, treatmentDate: d.toISOString().slice(0, 10) }, calculatedDrugs: e.calculatedDrugs, day: e.day }, visits[e.day], st, now + cycle * 1000 - e.day);
  }
  return { patient, lines };
}
const appt = (o: Partial<Appointment>): Appointment => ({ id: "x", cod: "Popescu Ion", tip: "Cură", dur: 60, da: "", ti: "08:00", st: "efectuat", pid: "gu-ddmvac", ...o }) as Appointment;
const total = (appts: Appointment[], sheets: SheetRecord[], o = {}) => cumulativeFor({ appts, sheets, limits: {}, prior: {} }, "Popescu Ion", { cnp: CNP, today: "2026-12-29", ...o });
const doxo = (r: ReturnType<typeof total>) => r.rows.find((x) => x.key === "Doxorubicin");

const DATES = ["2026-09-01", "2026-09-15", "2026-09-29", "2026-10-13"];
const plus1 = ["2026-09-02", "2026-09-16", "2026-09-30", "2026-10-14"];
const four = (day2: string = "efectuat") => {
  const st = mem();
  DATES.forEach((d, i) => cure(st, "gu-ddmvac", i + 1, d, { 2: `v${i + 1}` }));
  const appts = DATES.flatMap((d, i) => [appt({ id: `gu-ddmvac-${i + 1}`, cn: i + 1, da: d }), appt({ id: `v${i + 1}`, cn: i + 1, zi: 2, da: plus1[i], st: day2 })]);
  return { st, appts, sheets: loadSheets(st) };
};

describe("MVAC la 14 zile: doxorubicina din ziua 2", () => {
  it("4 cicluri efectuate: 120 mg/m², o singură dată pe ciclu", () => {
    const { appts, sheets } = four();
    expect(doxo(total(appts, sheets))).toMatchObject({ done: 120, total: 120 });
    // vizita din ziua 2 încă nemarcată: cura zilei 1 numără ciclul (ca la bleomicina din BEP)
    expect(doxo(total(four("programat").appts, sheets))?.done).toBe(120);
  });
  it("vizita din ziua 2 anulată sau amânată: doxorubicina nu se adună", () => {
    for (const s of ["anulat", "amanat"]) {
      const { appts, sheets } = four(s);
      expect(doxo(total(appts, sheets))).toBeUndefined();
    }
  });
  it("curele nemarcate apar în avertisment, cu doza doxorubicinei", () => {
    const { sheets } = four();
    const r = total([], sheets);
    expect(r.unmarked).toHaveLength(4);
    expect(r.unmarked!.every((u) => u.amounts.Doxorubicin === 30)).toBe(true);
  });
  it("cura programată: doxorubicina e „planificat” pe cardul zilei 1", () => {
    const { appts, sheets } = four();
    const a = { ...appts[6], st: "programat" };
    const list = appts.map((x) => (x.id === a.id ? a : x));
    expect(doxo(total(list, sheets, { forAppt: a }))).toMatchObject({ done: 90, planned: 30, total: 120 });
  });
  it("ciclul în lucru nu se numără de două ori la „Calcul doze”", () => {
    const { appts, sheets } = four();
    const { patient, lines } = cure(mem(), "gu-ddmvac", 4, DATES[3]);
    const r = plannedCumulative(patient, 2, lines, 4, "gu-ddmvac", () => ({ appts, sheets, limits: {}, prior: {} }), "2026-12-29");
    expect(r!.rows.find((x) => x.key === "Doxorubicin")).toMatchObject({ done: 90, planned: 30, total: 120 });
  });
  it("fișa zilei 2 nu se șterge la curățare și e protejată cât timp cura e nemarcată", () => {
    const { st, appts, sheets } = four("programat");
    const day2 = sheets.filter((s) => s.day === 2).map((s) => s.id);
    expect(day2).toHaveLength(4);
    expect(day2.every((id) => doneSheetIds(sheets, appts).has(id))).toBe(true);
    expect(day2.every((id) => unmarkedSheetIds(sheets, [], Date.parse("2026-12-29")).has(id))).toBe(true);
    expect(pruneSheets(0, st, Date.parse("2026-12-29"), appts)).toBe(8);
  });
  it("schema reluată după luni: fișa zilei 2 a primei serii nu se adună la a doua", () => {
    const st = mem();
    cure(st, "gu-ddmvac", 1, "2026-03-02");
    const old = loadSheets(st).find((s) => s.day === 2)!;
    const s2 = mem();
    cure(s2, "gu-ddmvac", 1, "2026-11-02");
    const sheets = [...loadSheets(s2).filter((s) => !s.day), { ...old, id: "vechi" }];
    expect(doxo(total([appt({ id: "gu-ddmvac-1", cn: 1, da: "2026-11-02" })], sheets))).toBeUndefined();
  });
});

describe("celelalte scheme rămân la fel", () => {
  it("BEP: bleomicina 90 de unități pe ciclu, nu mai mult", () => {
    const st = mem();
    cure(st, "gu-101", 1, "2026-09-01");
    const r = total([appt({ id: "gu-101-1", pid: "gu-101", cn: 1, da: "2026-09-01" })], loadSheets(st));
    expect(r.rows.find((x) => x.key === "Bleomycin")?.done).toBe(90);
  });
  it("FLOT + durvalumab: oxaliplatina se numără de 2 ori pe ciclu", () => {
    const st = mem();
    cure(st, "gi-gastric-flot-durvalumab", 1, "2026-09-01");
    const r = total([appt({ id: "gi-gastric-flot-durvalumab-1", pid: "gi-gastric-flot-durvalumab", cn: 1, da: "2026-09-01" })], loadSheets(st));
    expect(r.rows.find((x) => x.key === "Oxaliplatin")?.done).toBe(170);
  });
  it("fiecare schemă cu medicament cumulativ: totalul după „efectuat” e cel planificat", () => {
    for (const r of all) {
      const cycle = r.phases?.find((p) => (p.drugs || p.use?.map((i) => r.drugs[i]) || []).some((d) => cumulativeKey(d?.name)))?.fromCycle || 1;
      const reg = applyPhase(r, cycle);
      if (!reg.drugs.some((d) => cumulativeKey(d.name))) continue;
      const choices: Record<string, number> = {};
      const lines0 = calculateRegimen(reg, { bsa: 2, weight: 80, age: 50, crcl: 100 }, choices, cycle);
      if (lines0.some((q) => q.pendingChoice)) continue; // doza se alege de medic
      const st = mem();
      const { patient, lines } = cure(st, r.id, cycle, "2026-09-01");
      const plan = plannedCumulative(patient, 2, lines, cycle, r.id, () => ({ appts: [], sheets: [], limits: {}, prior: {} }))!;
      const done = total([appt({ id: `${r.id}-${cycle}`, pid: r.id, cn: cycle, da: "2026-09-01" })], loadSheets(st));
      expect([r.id, done.rows.map((x) => [x.key, x.done])]).toEqual([r.id, plan.rows.map((x) => [x.key, x.planned])]);
    }
  });
});
