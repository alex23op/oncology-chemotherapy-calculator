// Deciziile medicului din 27.12.2026: avertisment pentru curele trecute nemarcate „efectuat” și
// confirmare la contraindicația renală și la depășirea limitei cumulative.
import { describe, expect, it } from "vitest";
import { cumulativeFor, describeUnmarked, type CumulativeContext } from "../cumulative";
import { generateSheet, plannedCumulative } from "../doseStep";
import { calculateRegimen } from "../dose";
import { applyPhase } from "../phases";
import { CANCER_TYPES } from "../data";
import { planNextCycle } from "../proposal";
import { createSheetSaver, matchSheet } from "../sheets";
import type { Appointment, SheetRecord } from "../types";

const CNP = "1960515400012";
const today = "2026-12-04";
const sheet = (id: string, date: string, cycle: number, x: Partial<SheetRecord> = {}): SheetRecord =>
  ({ id, fullName: "Popescu Ion", cnp: CNP, regimenId: "ac-t-neoadj", regimenName: "AC-T", cycle, bsa: 2, treatmentDate: date, savedAt: 1, drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg", day: "Day 1" }], ...x }) as SheetRecord;
const appt = (id: string, da: string, cn: number, st: string, x: Partial<Appointment> = {}): Appointment => ({ id, cod: "Popescu Ion", tip: "Cură", dur: 60, da, ti: "08:00", st, cn, pid: "ac-t-neoadj", prot: "AC-T", ...x }) as Appointment;
const run = (sheets: SheetRecord[], appts: Appointment[], o = {}, limits = {}) =>
  cumulativeFor({ sheets, appts, limits, prior: {} } as CumulativeContext, "Popescu Ion", { cnp: CNP, planned: { Doxorubicin: 60 }, today, ...o });

describe("curele trecute nemarcate", () => {
  it("fără programare sau cu programarea nemarcată: semnalate, neadunate", () => {
    const r = run([sheet("s1", "2026-10-23", 1), sheet("s2", "2026-11-13", 2)], [appt("a2", "2026-11-13", 2, "programat")]);
    expect(r.rows[0].total).toBe(60);
    expect(r.unmarked?.map(describeUnmarked)).toEqual(["23.10.2026, AC-T, ciclul 1 (Doxorubicină 60 mg/m²)", "13.11.2026, AC-T, ciclul 2 (Doxorubicină 60 mg/m²)"]);
  });
  it("efectuată, redusă, anulată, amânată, mutată în viitor sau de azi: nu se semnalează", () => {
    for (const st of ["efectuat", "redus", "anulat", "amanat"]) expect([st, run([sheet("s1", "2026-11-13", 1)], [appt("a1", "2026-11-13", 1, st)]).unmarked]).toEqual([st, undefined]);
    expect(run([sheet("s1", "2026-12-01", 1, { apptId: "a1" })], [appt("a1", "2026-12-08", 1, "programat")]).unmarked).toBeUndefined();
    expect(run([sheet("s1", today, 1)], []).unmarked).toBeUndefined();
  });
  it("omonim cu alt CNP, cura în lucru, ziua 8 și medicamentele fără limită: nu se semnalează", () => {
    expect(run([sheet("s1", "2026-11-13", 1, { cnp: "2960515400014" })], []).unmarked).toBeUndefined();
    expect(run([sheet("s1", "2026-12-01", 1)], [], { excludeCycle: 1, excludeRegimen: "ac-t-neoadj", excludeDate: today }).unmarked).toBeUndefined();
    expect(run([sheet("s1", "2026-11-20", 1, { day: 8 })], []).unmarked).toBeUndefined();
    expect(run([sheet("s1", "2026-11-13", 1, { drugs: [{ name: "Paclitaxel", dose: 300, unit: "mg" }] as never })], []).unmarked).toBeUndefined();
  });
  it("fișa nemarcată nu se pierde când se generează altă cură cu același ciclu; aceeași cură se înlocuiește", () => {
    // salvează o fișă nouă (ciclul 1, la `date`) peste cele existente; întoarce datele fișelor rămase
    const save = (old: SheetRecord, date: string, appts: Appointment[] = [], link?: string) => {
      const m: Record<string, string> = { onco_sheets_v1: JSON.stringify([old]), onco_programator_v1: JSON.stringify(appts) };
      const st = { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v) };
      createSheetSaver()(
        { patient: { fullName: "Popescu Ion", cnp: CNP, cycleNumber: 1, bsa: 2, treatmentDate: date }, regimen: { id: "ac-t-neoadj", name: "AC-T" }, calculatedDrugs: [{ name: "Doxorubicin", finalDose: 120, unit: "mg", day: "Day 1" }] },
        link, st as never, new Date(2026, 11, 4, 9).getTime(),
      );
      return (JSON.parse(m.onco_sheets_v1) as SheetRecord[]).map((s) => s.treatmentDate);
    };
    const old = sheet("s1", "2026-10-23", 1);
    expect(save(old, today)).toEqual(["2026-10-23", today]);
    expect(save(sheet("s1", "2026-12-01", 1), today)).toEqual([today]);
    // calculatorul deschis din programarea veche, nemutată: rămân ambele
    expect(save({ ...old, apptId: "a1" }, today, [appt("a1", "2026-10-23", 1, "programat")], "a1")).toEqual(["2026-10-23", today]);
    // programarea mutată sau anulată: fișa nouă o înlocuiește pe cea veche
    expect(save({ ...old, apptId: "a1" }, today, [appt("a1", today, 1, "programat")], "a1")).toEqual([today]);
    // istoric completat ulterior, cu o dată mai veche; fișă fără dată
    expect(save(sheet("s1", "2026-11-13", 1), "2026-03-10")).toEqual(["2026-11-13", "2026-03-10"]);
    expect(save(sheet("s1", "", 1, { savedAt: new Date(2026, 9, 23, 12).getTime() }), today)).toEqual(["", today]);
    // fără medicamente cumulative: ca înainte
    expect(save({ ...old, drugs: [{ name: "Paclitaxel", dose: 300, unit: "mg" }] as never }, today)).toEqual([today]);
  });
  it("două fișe legate de aceeași programare: cea de la data programării", () => {
    const s = [sheet("s1", "2026-10-23", 1, { apptId: "a1" }), sheet("s2", today, 1, { apptId: "a1", savedAt: 9 })];
    expect(matchSheet(s, appt("a1", "2026-10-23", 1, "efectuat"))?.id).toBe("s1");
  });
  it("schemă reluată: programările vechi nemarcate nu blochează ciclul următor", () => {
    const old = { ...appt("o", "2026-03-24", 2, "programat"), upd: 1, v: 1, loc: 1, an: [] } as never;
    const plan = (l: never[]) => planNextCycle(l, { cod: "Popescu Ion", regimenId: "ac-t-neoadj", regimenName: "AC-T", cycle: 1, treatmentDate: today, nextDate: "2026-12-18" }, { beds: 4, newId: () => "n" }).status;
    expect(plan([old])).toBe("ok");
    expect(plan([{ ...(old as object), da: "2026-12-18" } as never])).toBe("exists");
    // data tratamentului mutată mai târziu: ciclul 2 confirmat, care nu a trecut încă, nu se dublează
    const far = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const moved = planNextCycle([{ ...(old as object), da: far(5) } as never], { cod: "Popescu Ion", regimenId: "ac-t-neoadj", regimenName: "AC-T", cycle: 1, treatmentDate: far(30), nextDate: far(51) }, { beds: 4, newId: () => "n" });
    expect(moved.status).toBe("exists");
  });
  it("apare și când cura curentă nu are medicamente cumulative sau nu are fișă", () => {
    expect(run([sheet("s1", "2026-11-13", 1)], [], { planned: undefined, forAppt: appt("a2", today, 2, "programat") }).unmarked).toHaveLength(1);
    const ctx = (sheets: SheetRecord[]) => () => ({ sheets, appts: [], limits: {}, prior: {} }) as CumulativeContext;
    const p = { fullName: "Popescu Ion", cnp: CNP, treatmentDate: today };
    expect(plannedCumulative(p, 2, [], 5, "x", ctx([sheet("s1", "2026-11-13", 1)]), today)?.unmarked).toHaveLength(1);
    expect(plannedCumulative(p, 2, [], 5, "x", ctx([]), today)).toBeNull();
  });
  it("fișe vechi: fără dată (ziua salvării) și fără suprafață corporală (doză necunoscută)", () => {
    expect(run([sheet("s1", "", 1, { savedAt: new Date(2026, 9, 23, 12).getTime() })], []).unmarked?.[0].date).toBe("2026-10-23");
    expect(run([sheet("s1", "2026-11-13", 1, { bsa: undefined })], []).unmarked?.map(describeUnmarked)[0]).toMatch(/doză necunoscută/);
  });
  it("omonimi fără CNP dat: semnalul de omonimi", () => {
    const r = run([sheet("s1", "2026-11-13", 1), sheet("s2", "2026-11-13", 1, { cnp: "2960515400014" })], [], { cnp: undefined });
    expect([r.unmarked?.length, r.homonym]).toEqual([2, true]);
  });
  it("viteză: 500 de fișe și 2000 de programări", () => {
    const sheets = Array.from({ length: 500 }, (_, i) => sheet("s" + i, "2026-10-01", i % 6, i % 50 ? { fullName: "Altul " + i, cnp: "" } : {}));
    const appts = Array.from({ length: 2000 }, (_, i) => appt("a" + i, "2026-10-01", i % 6, "efectuat", i % 50 ? { cod: "Altul " + i } : {}));
    const t = performance.now();
    run(sheets, appts);
    expect(performance.now() - t).toBeLessThan(1500);
  });
  it("limita depășită abia cu ele; fără `today`, rezultatul rămâne cel dinainte", () => {
    const r = run([sheet("s1", "2026-11-13", 1)], [], {}, { Doxorubicin: 100 });
    expect([r.rows[0].over, r.overWithUnmarked?.map((x) => [x.key, x.total, x.limit])]).toEqual([false, [["Doxorubicin", 120, 100]]]);
    expect(run([sheet("s1", "2026-11-13", 1)], [], { today: undefined })).not.toHaveProperty("unmarked");
  });
});

describe("confirmarea la generare", () => {
  const gen = (id: string, crcl: number, answer: boolean, ctx: Partial<CumulativeContext> = {}, off: string[] = [], dayOff: string[] = []) => {
    const regimen = applyPhase(CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!, 1);
    const lines = calculateRegimen(regimen, { bsa: 2, weight: 80, age: 60, crcl }, {}, 1).map((q) => (off.includes(q.drug.name) ? { ...q, selected: false } : dayOff.includes(q.drug.name) ? { ...q, extraAdministrations: q.extraAdministrations?.map((x) => ({ ...x, omitted: true })) } : q));
    const patient = { fullName: "Popescu Ion", firstName: "Ion", lastName: "Popescu", cnp: CNP, weight: 80, height: 178, age: 60, sex: "M", creatinine: 1, creatinineUnit: "mg/dL", cycleNumber: 1, treatmentDate: today };
    const asked: string[] = [];
    const res = generateSheet({
      patient, computed: lines, shown: lines, stale: false, regimen, bsa: 2, weight: 80, crcl, age: 60, height: 178, sex: "M",
      // întrebarea despre premedicația zilei 8 nu se urmărește aici
      confirm: (m) => (asked.push(m), /premedicația/.test(m) || answer),
      cumulative: plannedCumulative(patient, 2, lines, 1, id, () => ({ sheets: [], appts: [], limits: {}, prior: {}, ...ctx }) as CumulativeContext, today),
    });
    return { ok: res.ok, asked: asked.filter((m) => /contraindicat|cumulativă|nemarcate/.test(m)) };
  };
  it("contraindicație renală: întreabă; medicul poate continua sau renunța", () => {
    const yes = gen("gu-001", 25, true);
    expect(yes.ok).toBe(true);
    expect(yes.asked).toHaveLength(1);
    expect(yes.asked[0]).toMatch(/Cisplatin este contraindicat la clearance-ul creatininei de 25 mL\/min/);
    expect(gen("gu-001", 25, false).ok).toBe(false);
    expect(gen("gu-001", 100, false)).toMatchObject({ ok: true, asked: [] });
    // medicamentul omis de medic nu se mai verifică
    expect(gen("gu-001", 25, true, {}, ["Cisplatin"]).asked.join()).not.toMatch(/Cisplatin/);
  });
  it("cisplatina omisă în ziua 8 (EMA/EP): nu întreabă", () => {
    expect(gen("nccn-gtn-003", 40, true).asked.join()).toMatch(/Cisplatin/);
    expect(gen("nccn-gtn-003", 40, true, {}, [], ["Cisplatin"]).asked.join()).not.toMatch(/Cisplatin/);
  });
  it("limita cumulativă depășită: întreabă", () => {
    const over = gen("ac-t-neoadj", 100, true, { prior: { "popescu ion": { Doxorubicin: 480 } }, limits: { Doxorubicin: 500 } });
    expect(over.asked).toEqual([expect.stringMatching(/Doza cumulativă de Doxorubicină ajunge la 540 mg\/m² și depășește limita de 500/)]);
    expect(gen("ac-t-neoadj", 100, false).ok).toBe(true);
    const un = gen("ac-t-neoadj", 100, true, { sheets: [sheet("s1", "2026-10-13", 4)], limits: { Doxorubicin: 100 } });
    expect(un.asked).toEqual([expect.stringMatching(/Cu dozele curelor trecute nemarcate „efectuat”, Doxorubicină ajunge la 120/)]);
  });
});
