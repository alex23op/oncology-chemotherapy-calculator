// Corecturile programatorului după auditul din 29.12.2026: ștergeri, omonimi, ritmul fazelor, date imposibile.
import { describe, expect, it } from "vitest";
import { buildCatalog, catalogPhase } from "../catalog";
import { CANCER_TYPES } from "../data";
import { PATIENTS_DEL, SHEETS_DEL, cleanMarks, fingerprint, isGone, loadMarks, mergeMarks, recordChanges } from "../deletions";
import { cumulativeFor } from "../cumulative";
import { isIsoDay, normalizeAppts } from "../appointments";
import { proposeExtraDays, proposeNextCycle } from "../proposal";
import { PATIENTS_KEY, loadPatients, removePatient, savePatients, type SavedPatient } from "../patients";
import { SHEETS_KEY, createSheetSaver, loadSheets, matchSheet, pruneSheets } from "../sheets";
import { combinePatients } from "../../scheduler/patients";
import { combineSheets, saveSheets } from "../../scheduler/sheets";
import { planSeries } from "../../scheduler/logic";
import type { Appointment, SheetRecord } from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const A1 = "1960515400012";
const A2 = "2851231123454";
const mem = (init: Record<string, unknown> = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
const sheet = (o: Partial<SheetRecord>): SheetRecord => ({ id: "s1", fullName: "Popescu Ion", cnp: A1, regimenId: "ac-t-neoadj", regimenName: "AC-T", cycle: 1, bsa: 2, treatmentDate: "2026-10-05", savedAt: 1000, drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }], premeds: [], ...o });
const appt = (o: Partial<Appointment>): Appointment => ({ id: "a1", cod: "Popescu Ion", tip: "Cură", dur: 60, da: "2026-10-05", ti: "08:00", st: "efectuat", pid: "ac-t-neoadj", cn: 1, ...o }) as Appointment;
const src = (cycle: number, date: string) => ({ patient: { fullName: "Popescu Ion", cnp: A1, cycleNumber: cycle, bsa: 2, treatmentDate: date }, regimen: { id: "ac-t-neoadj", name: "AC-T" }, calculatedDrugs: [{ name: "Doxorubicin", finalDose: 120, unit: "mg/m²", dosage: "60" }] });

describe("ștergerile nu revin din fișierul de date", () => {
  it("fișele șterse rămân șterse la combinare, și pe alt calculator", () => {
    const pc = mem({ [SHEETS_KEY]: [sheet({}), sheet({ id: "s2", cycle: 2 })] });
    const other = mem({ [SHEETS_KEY]: loadSheets(pc) });
    const file = loadSheets(pc);
    expect(pruneSheets(0, pc, 5000, [])).toBe(0);
    expect(combineSheets(file, undefined, [], false, pc)).toEqual([]);
    // celălalt calculator primește marcajele din fișier
    expect(combineSheets([], [...loadMarks(SHEETS_DEL, pc).values()], [], false, other)).toEqual([]);
  });
  it("fișa unei cure efectuate se păstrează, chiar dacă alt calculator a șters-o", () => {
    const other = mem({ [SHEETS_KEY]: [sheet({ apptId: "a1" })] });
    const kept = combineSheets([], [{ id: "s1", t: Date.now() - 1000, d: 1 }], [appt({})], false, other);
    expect(kept.map((s: SheetRecord) => s.id)).toEqual(["s1"]);
    expect(loadMarks(SHEETS_DEL, other).get("s1")?.d).toBe(0); // și revine și acolo
  });
  it("fișa regenerată: cea veche nu revine și cura nu mai apare fals „nemarcată”", () => {
    const st = mem();
    createSheetSaver()(src(1, "2026-10-05"), "a1", st, 1000);
    const file = loadSheets(st);
    createSheetSaver()(src(1, "2026-10-05"), "a1", st, 2000);
    const now = combineSheets(file, undefined, [appt({})], false, st);
    expect(now).toHaveLength(1);
    expect(cumulativeFor({ appts: [appt({})], sheets: now, limits: {}, prior: {} }, "Popescu Ion", { cnp: A1, today: "2026-12-30" }).unmarked).toBeUndefined();
  });
  it("fișa pusă la loc de mutarea la alt ciclu rămâne", () => {
    const st = mem();
    createSheetSaver()(src(1, "2026-10-05"), undefined, st, 1000);
    const first = loadSheets(st)[0].id;
    const save = createSheetSaver();
    const gen = new Map();
    save(src(1, "2026-10-06"), undefined, st, 2000, gen); // înlocuiește fișa ciclului 1
    expect(loadSheets(st).some((s) => s.id === first)).toBe(false);
    save(src(2, "2026-10-06"), undefined, st, 3000, gen); // de fapt era ciclul 2: prima revine
    expect(loadSheets(st).map((s) => s.cycle).sort()).toEqual([1, 2]);
    expect(combineSheets(loadSheets(st), undefined, [], false, st)).toHaveLength(2);
  });
  it("limita de fișe nu lasă marcaje de ștergere", () => {
    const drugs = [{ name: "Docetaxel", dose: 150, unit: "mg" }];
    const st = mem({ [SHEETS_KEY]: [sheet({ drugs }), sheet({ id: "s2", cycle: 2, drugs })] });
    saveSheets(loadSheets(st), st, 1, []);
    expect(loadSheets(st)).toHaveLength(1);
    expect(loadMarks(SHEETS_DEL, st).size).toBe(0);
  });
  it("pacientul șters nu revine; salvat din nou, da; CNP-ul nu rămâne în marcaj", () => {
    const p = (id: string, savedAt: number) => ({ id, cnp: id, firstName: "I", lastName: "P", savedAt }) as SavedPatient;
    const st = mem({ [PATIENTS_KEY]: [p(A1, 1000), p(A2, 1000)] });
    const file = loadPatients(st);
    savePatients(removePatient(loadPatients(st), A1), st);
    expect(st.getItem(PATIENTS_DEL)).not.toContain(A1);
    expect(combinePatients(file, undefined, false, st).map((x) => x.id)).toEqual([A2]);
    expect(combinePatients([p(A1, Date.now() + 5000)], undefined, false, st).map((x) => x.id).sort()).toEqual([A1, A2].sort());
  });
  it("importul sau copia restaurată pune la loc ce conține", () => {
    const st = mem({ [SHEETS_KEY]: [sheet({})] });
    const backup = loadSheets(st);
    pruneSheets(0, st, 5000, []);
    expect(combineSheets(backup, undefined, [], true, st)).toHaveLength(1);
    st.setItem(SHEETS_KEY, JSON.stringify(backup));
    expect(combineSheets([], undefined, [], false, st)).toHaveLength(1);
  });
  it("marcajele: cel mai nou câștigă, datele greșite se ignoră", () => {
    const st = mem();
    recordChanges(SHEETS_DEL, { removed: ["x"] }, st, 2000);
    expect(isGone(mergeMarks(SHEETS_DEL, [{ id: "x", t: 1500, d: 0 }], st, 3000), "x", 1000)).toBe(true);
    expect(isGone(mergeMarks(SHEETS_DEL, [{ id: "x", t: 2500, d: 0 }], st, 3000), "x", 1000)).toBe(false);
    expect(cleanMarks([null, 1, { id: 3, t: 1 }, { id: "a", t: "x" }, { id: "<b>", t: 5 }])).toEqual([{ id: "b", t: 5, d: 1 }]);
    expect(new Set(Array.from({ length: 20000 }, (_, i) => fingerprint(String(1e12 + i * 7)))).size).toBe(20000);
  });
});

describe("omonimii", () => {
  const t = (cnp: string, date: string) => ({ patient: { fullName: "Popescu Ion", cnp, cycleNumber: 1, treatmentDate: date }, regimen: { id: "ac-t-neoadj", name: "AC-T" } });
  const list = (st: Storage) => JSON.parse(st.getItem("onco_programator_v1") || "[]");
  it("propunerea unuia nu o înlocuiește pe a celuilalt; aceeași persoană o actualizează", () => {
    const st = mem();
    proposeNextCycle(t(A1, "2026-12-28"), st);
    proposeNextCycle(t(A2, "2026-12-30"), st);
    expect(list(st).map((a: any) => a.cnp).sort()).toEqual([A1, A2].sort());
    const r: any = proposeNextCycle(t(A1, "2026-12-29"), st);
    expect([r.status, r.update, list(st).length]).toEqual(["ok", true, 2]);
  });
  it("vizitele din zilele 8/15 la fel", () => {
    const st = mem();
    const e = (cnp: string) => ({ ...t(cnp, "2026-12-07"), extraSheets: [{ day: 8 }] });
    proposeExtraDays(e(A1), st);
    proposeExtraDays(e(A2), st);
    expect(list(st).filter((a: any) => a.zi === 8)).toHaveLength(2);
  });
  it("programarea veche, fără CNP: la un nume unic e a pacientului; la omonimi, după fișa legată", () => {
    const old = { ...appt({ id: "x", cn: 2, da: "2027-01-18", st: "programat" }), an: [] };
    const one = mem({ onco_programator_v1: [old] });
    expect(proposeNextCycle(t(A1, "2026-12-28"), one).status).toBe("exists");
    const sheets = [sheet({ apptId: "x", cycle: 2, cnp: A2 }), sheet({ id: "s9", cnp: A1, apptId: "z" })];
    const two = mem({ onco_programator_v1: [old], [SHEETS_KEY]: sheets });
    expect(proposeNextCycle(t(A2, "2026-12-28"), two).status).toBe("exists");
    expect(proposeNextCycle(t(A1, "2026-12-28"), two).status).toBe("ok");
  });
  it("fișa și dozele unui omonim nu se leagă de programare", () => {
    const S = [sheet({ cnp: A2 })];
    expect(matchSheet(S, appt({ cnp: A1 }))).toBeNull();
    expect(matchSheet(S, appt({ cnp: A2 }))?.id).toBe("s1");
    expect(matchSheet([sheet({ cnp: A2, apptId: "a1" })], appt({ cnp: A1 }))?.mismatch).toBe(true);
    const r = cumulativeFor({ appts: [appt({ cnp: A2 }), appt({ id: "a2", cnp: A1, da: "2026-10-26", cn: 2 })], sheets: [...S, sheet({ id: "s2", cycle: 2, treatmentDate: "2026-10-26" })], limits: {}, prior: {} }, "Popescu Ion", { cnp: A1 });
    expect(r.rows[0].done).toBe(60);
    expect(r.missingSheets).toBe(0);
  });
  it("un CNP invalid nu desparte același pacient", () => {
    expect(matchSheet([sheet({ cnp: "123" })], appt({ cnp: A1 }))?.id).toBe("s1");
  });
});

describe("ritmul fazelor", () => {
  const cat = new Map(buildCatalog(CANCER_TYPES).map((e) => [e.id, e]));
  const dates = (id: string, cn: number, n: number) => {
    const e = cat.get(id);
    const last = { ...appt({ id: "l", pid: id, cn, da: "2026-01-05" }), iv: 21 };
    return planSeries([last], last, n, { beds: 4, blocks: [], newId: () => String(Math.random()), skipWeekends: false, skipHolidays: false, ivFor: e?.ph ? (c: number) => catalogPhase(e, c)!.iv : undefined }).map((x: any) => `${x.cn}:${x.appt.da}:${x.appt.iv}`);
  };
  it("întreținerea la 42, respectiv 28 de zile în „Toate ciclurile”", () => {
    expect(dates("nccn-endometrial-002", 5, 9)).toEqual(["6:2026-01-26:21", "7:2026-02-16:42", "8:2026-03-30:42", "9:2026-05-11:42"]);
    expect(dates("gu-durvalumab-gc-periop", 3, 6)).toEqual(["4:2026-01-26:21", "5:2026-02-16:28", "6:2026-03-16:28"]);
    expect(dates("ac-t-neoadj", 1, 3)).toEqual(["2:2026-01-26:21", "3:2026-02-16:21"]);
  });
  it("propunerea din calculator: data la ritmul fazei de acum, intervalul ei la ritmul fazei următoare", () => {
    const r: any = proposeNextCycle({ patient: { fullName: "P I", cnp: A1, cycleNumber: 6, treatmentDate: "2026-02-02" }, regimen: { id: "nccn-endometrial-002", name: "x" }, intervalDays: 21 }, mem());
    expect([r.target, r.appt.cn, r.appt.iv]).toEqual(["2026-02-23", 7, 42]);
  });
});

describe("date imposibile", () => {
  it("nu mai intră în programator și se numără ca ignorate", () => {
    expect(["2026-13-45", "2026-02-31", "2026-00-10", "azi", 5].map(isIsoDay)).toEqual([false, false, false, false, false]);
    expect(["2028-02-29", "2026-03-29", "2026-10-25"].map(isIsoDay)).toEqual([true, true, true]);
    const ok = { cod: "X", tip: "Cură", da: "2026-12-10", ti: "8:30" };
    const r = normalizeAppts([ok, { ...ok, da: "2026-13-45" }, { ...ok, da: "2026-02-31" }, { ...ok, ti: "99:99" }, { ...ok, ti: "24:00" }]);
    expect([r.ok.length, r.skipped, r.ok[0].ti]).toEqual([1, 4, "08:30"]);
  });
});
