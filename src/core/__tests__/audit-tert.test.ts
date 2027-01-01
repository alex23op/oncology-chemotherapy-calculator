// Deciziile pentru auditul terț (06.12.2026): C1, H1, H2, H3, H5. Medicul decide: aplicația
// avertizează și cere confirmare, nu blochează.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, choiceKey } from "../dose";
import { generateSheet } from "../doseStep";
import { cumulativeFor } from "../cumulative";
import { BSA_CAP, bsaDuBois, criticalPatientWarnings, validatePatient, validatePatientSafe, VALIDATION_FAILED } from "../patient";
import { capSheets, createSheetSaver, doneSheetIds, MAX_SHEETS, pruneSheets, removeStaleDaySheets, upsertSheet } from "../sheets";
import { saveSheets } from "../../scheduler/sheets";
import { sheetViews } from "../sheetView";

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const sheet = (id: string, savedAt: number, extra: any = {}) =>
  ({ id, fullName: "Pop Ana", cnp: "2850101400000", regimenId: "r1", regimenName: "AC", cycle: 1, savedAt, drugs: [], ...extra }) as any;
const appt = (id: string, st: string, extra: any = {}) => ({ id, cod: "Pop Ana", tip: "Cură", st, da: "2026-01-01", ti: "08:00", dur: 60, cn: 1, ...extra });

describe("C1: fișele curelor efectuate nu se mai șterg", () => {
  const now = Date.parse("2026-12-06T10:00:00Z");
  const old = now - 400 * 864e5;
  const S = [sheet("done", old, { apptId: "a1" }), sheet("redus", old, { apptId: "a2", cycle: 2 }), sheet("plan", old, { apptId: "a3", cycle: 3 }), sheet("free", old, { cycle: 4 }), sheet("new", now - 864e5, { cycle: 5 })];
  const A = [appt("a1", "efectuat"), appt("a2", "redus", { cn: 2 }), appt("a3", "programat", { cn: 3 }), appt("a4", "anulat", { cn: 4 })];

  it("fișele curelor efectuate sau reduse sunt recunoscute", () => {
    expect([...doneSheetIds(S, A)].sort()).toEqual(["done", "redus"]);
    expect(doneSheetIds(S, null).size).toBe(0);
  });
  it("butonul de 30 de zile și „șterge toate” păstrează fișele curelor efectuate", () => {
    const st = mem({ onco_sheets_v1: JSON.stringify(S), onco_programator_v1: JSON.stringify(A) });
    expect(pruneSheets(30, st, now)).toBe(3);
    expect(JSON.parse(st.m.get("onco_sheets_v1")!).map((x: any) => x.id)).toEqual(["done", "redus", "new"]);
    const st0 = mem({ onco_sheets_v1: JSON.stringify(S), onco_programator_v1: JSON.stringify(A) });
    expect(pruneSheets(0, st0, now)).toBe(2);
    // programările date explicit (programatorul) au întâietate față de cele din stocare
    const st1 = mem({ onco_sheets_v1: JSON.stringify(S) });
    expect(pruneSheets(0, st1, now, A)).toBe(2);
    // fără programări: ca înainte
    const st2 = mem({ onco_sheets_v1: JSON.stringify(S) });
    expect(pruneSheets(0, st2, now)).toBe(0);
  });
  it("limita de fișe nu scoate fișele curelor efectuate, nici fișa abia salvată", () => {
    const many = Array.from({ length: 6 }, (_, i) => sheet("s" + i, i, { fullName: "P" + i }));
    expect(capSheets(many, 4, new Set(["s0", "s1"])).map((x) => x.id)).toEqual(["s0", "s1", "s4", "s5"]);
    expect(capSheets(many, 2, new Set(["s0", "s1", "s2", "s3", "s4"])).map((x) => x.id)).toEqual(["s0", "s1", "s2", "s3", "s4", "s5"]);
    const full = Array.from({ length: MAX_SHEETS }, (_, i) => sheet("x" + i, i, { fullName: "Q" + i }));
    const out = upsertSheet(full, sheet("last", 9e9, { fullName: "Z" }), MAX_SHEETS, new Set(["x0"]));
    expect(out.length).toBe(MAX_SHEETS);
    expect(out[0].id).toBe("x0");
    expect(out.some((x) => x.id === "x1")).toBe(false);
    expect(out[out.length - 1].id).toBe("last");
  });
  it("salvarea unei fișe noi și importul nu scot fișele curelor efectuate la limită", () => {
    const full = Array.from({ length: MAX_SHEETS }, (_, i) => sheet("x" + i, i + 1, { fullName: "Q" + i, apptId: "q" + i }));
    const appts = [appt("q0", "efectuat", { cod: "Q0" }), appt("q1", "redus", { cod: "Q1" })];
    const st = mem({ onco_sheets_v1: JSON.stringify(full), onco_programator_v1: JSON.stringify(appts) });
    createSheetSaver()({ patient: { fullName: "Nou Pacient", cnp: "1960515400004", cycleNumber: 1 }, regimen: { id: "r9", name: "R" }, calculatedDrugs: [] }, undefined, st, 9e12);
    const ids = JSON.parse(st.m.get("onco_sheets_v1")!).map((x: any) => x.id);
    expect(ids.length).toBe(MAX_SHEETS);
    expect(ids.slice(0, 2)).toEqual(["x0", "x1"]);
    expect(ids.includes("x2")).toBe(false);
    const st2 = mem();
    saveSheets([...full, sheet("imp", 9e12, { fullName: "Z" })], st2 as any, MAX_SHEETS, appts);
    const ids2 = JSON.parse(st2.m.get("onco_sheets_v1")!).map((x: any) => x.id);
    expect(ids2.slice(0, 2)).toEqual(["x0", "x1"]);
    expect(ids2.at(-1)).toBe("imp");
  });
  it("fișa zilei 8 a unei cure efectuate nu se scoate la regenerarea ciclului", () => {
    const d8 = sheet("d8", 1, { day: 8, cycle: 2, regimenId: "cx" });
    const appts = [appt("v8", "efectuat", { cn: 2, zi: 8, pid: "cx" })];
    const st = mem({ onco_sheets_v1: JSON.stringify([d8]), onco_programator_v1: JSON.stringify(appts) });
    expect(removeStaleDaySheets({ fullName: "Pop Ana", cnp: "2850101400000" }, "cx", 2, [], () => false, st)).toEqual([]);
    const st2 = mem({ onco_sheets_v1: JSON.stringify([d8]) });
    expect(removeStaleDaySheets({ fullName: "Pop Ana", cnp: "2850101400000" }, "cx", 2, [], () => false, st2)).toEqual([8]);
  });
  it("totalul incomplet se numără (cură efectuată fără fișă)", () => {
    const ctx = { appts: [appt("b1", "efectuat"), appt("b2", "efectuat", { cn: 2 })], sheets: [sheet("d1", 1, { apptId: "b1", bsa: 1.8, drugs: [{ name: "Doxorubicin", dose: 108, unit: "mg" }] })], limits: {}, prior: {} } as any;
    const r = cumulativeFor(ctx, "Pop Ana", { cnp: "2850101400000" });
    expect(r.rows[0]).toMatchObject({ key: "Doxorubicin", done: 60 });
    expect(r.missingSheets).toBe(1);
  });
});

describe("H1: unitatea creatininei", () => {
  it("peste 20 mg/dL sau sub 15 µmol/L: avertisment grav", () => {
    expect(criticalPatientWarnings({ creatinine: "88", creatinineUnit: "mg/dL" })[0]).toMatch(/pare a fi în µmol\/L/);
    expect(criticalPatientWarnings({ creatinine: "25" })[0]).toMatch(/pare a fi în µmol\/L/);
    expect(criticalPatientWarnings({ creatinine: "20", creatinineUnit: "mg/dL" })).toEqual([]);
    expect(criticalPatientWarnings({ creatinine: "1.1", creatinineUnit: "μmol/L" })[0]).toMatch(/pare a fi în mg\/dL/);
    expect(criticalPatientWarnings({ creatinine: "15", creatinineUnit: "μmol/L" })).toEqual([]);
    expect(criticalPatientWarnings({ creatinine: "14.5", creatinineUnit: "μmol/L" })).toHaveLength(1);
    expect(criticalPatientWarnings({ creatinine: "20.5", creatinineUnit: "mg/dL" })).toHaveLength(1);
    expect(criticalPatientWarnings({ creatinine: "90", creatinineUnit: "μmol/L" })).toEqual([]);
    const v = validatePatient({ creatinine: "88", creatinineUnit: "mg/dL" });
    expect(v.isValid).toBe(true);
    expect(v.critical).toHaveLength(1);
    expect(v.warnings).toContain(v.critical![0]);
    expect(validatePatient({ creatinine: "88", creatinineUnit: "mg/dL" }, { legacy: true }).critical).toBeUndefined();
  });
});

describe("H2: mai multe antracicline diferite", () => {
  const mk = (drugs: string[]) =>
    ({
      appts: drugs.map((_, i) => appt("c" + i, "efectuat", { cn: i + 1 })),
      sheets: drugs.map((n, i) => sheet("t" + i, i, { apptId: "c" + i, cycle: i + 1, bsa: 2, drugs: [{ name: n, dose: 100, unit: "mg" }] })),
      limits: {},
      prior: {},
    }) as any;
  it("se semnalează doar la două sau mai multe antracicline", () => {
    expect(cumulativeFor(mk(["Doxorubicin", "Epirubicin"]), "Pop Ana").multiAnthra).toEqual(["Doxorubicină", "Epirubicină"]);
    expect(cumulativeFor(mk(["Doxorubicin", "Doxorubicin"]), "Pop Ana").multiAnthra).toBeUndefined();
    expect(cumulativeFor(mk(["Doxorubicin", "Oxaliplatin"]), "Pop Ana").multiAnthra).toBeUndefined();
    expect(cumulativeFor(mk(["Doxorubicin", "Epirubicin"]), "Pop Ana", { legacy: true }).multiAnthra).toBeUndefined();
    // limitele rămân separate, fără echivalență
    const r = cumulativeFor(mk(["Doxorubicin", "Epirubicin"]), "Pop Ana");
    expect(r.rows.map((x) => [x.key, x.total])).toEqual([["Doxorubicin", 50], ["Epirubicin", 50]]);
  });
});

describe("H3: suprafața corporală", () => {
  it("nu mai e tăiată la 0,3–3,5; în afara intervalului: avertisment grav", () => {
    expect(bsaDuBois(250, 230)).toBeGreaterThan(3.5);
    expect(bsaDuBois(250, 230, "kg", "cm", { legacy: true })).toBe(3.5);
    expect(bsaDuBois(2, 50)).toBeLessThan(0.3);
    // B-14 (01.01.2027): nerotunjită; versiunea veche o rotunjea la 2 zecimale
    expect(bsaDuBois(70, 175)).toBeCloseTo(1.84814, 5);
    expect(bsaDuBois(70, 175, "kg", "cm", { legacy: true })).toBe(1.85);
    expect(criticalPatientWarnings({ weight: "250", height: "230" })[0]).toMatch(/în afara intervalului 0\.3–3\.5/);
    expect(criticalPatientWarnings({ weight: "70", height: "175" })).toEqual([]);
    expect(criticalPatientWarnings({ weight: "2", height: "50" })[0]).toMatch(/\(0\.1\d m²\) este în afara intervalului/);
    expect(criticalPatientWarnings({ bsa: 0.29 })).toHaveLength(1);
    expect(criticalPatientWarnings({ bsa: 0.3 })).toEqual([]);
  });
  it("plafonul e 2,0 m² în toate mesajele", () => {
    expect(BSA_CAP).toBe(2);
    const w = validatePatient({ weight: "160", bsa: 3.6 }).warnings.join(" ");
    expect(w).toMatch(/ASC > 2 m²/);
    expect(w).toMatch(/limitarea dozei la 2 m²/);
    expect(w).not.toMatch(/2\.2/);
  });
});

describe("H5: eroarea neașteptată a verificării nu mai e ascunsă", () => {
  const boom = { get weight(): string { throw new Error("x"); } } as any;
  it("rezultatul rămâne valid, dar cu mesaj", () => {
    expect(validatePatientSafe(boom)).toEqual({ isValid: true, errors: [], warnings: [VALIDATION_FAILED], critical: [VALIDATION_FAILED], failed: true });
    expect(validatePatientSafe(boom, { legacy: true })).toEqual({ isValid: true, errors: [] });
  });
});

describe("confirmarea la generarea fișei (H1, H3, H5)", () => {
  const REG = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));
  const t = REG.get("gi-colorectal-011")!;
  const base = { fullName: "Pop Ana", cnp: "2850101400000", weight: "80", height: "178", age: "60", creatinine: "1", sex: "female", cycleNumber: 1 };
  const run = (patient: any, confirm: (m: string) => boolean, bsa = 1.98) => {
    const X = calculateRegimen(t, { bsa, weight: 80, age: 60, crcl: 80 }, { [choiceKey(t.id, t.drugs.findIndex((d) => d.name === "Cetuximab"))]: 250 }, 1);
    return generateSheet({ patient, computed: X, shown: X, stale: false, regimen: t, bsa, weight: 80, crcl: 80, age: "60", height: "178", sex: "female", supportiveData: null, confirm }) as any;
  };
  it("fără avertisment grav: nicio întrebare în plus", () => {
    const asked: string[] = [];
    run(base, (m) => (asked.push(m), true));
    expect(asked.filter((m) => /creatinina|Suprafața|Verificarea automată/i.test(m))).toEqual([]);
  });
  it("creatinina în unitate greșită: întrebare; „Nu” anulează, „Da” generează", () => {
    const p = { ...base, creatinine: "88", creatinineUnit: "mg/dL" };
    const asked: string[] = [];
    expect(run(p, (m) => (asked.push(m), false))).toEqual({ ok: false, cancelled: true });
    expect(asked[0]).toMatch(/Creatinina 88 mg\/dL.*Generezi totuși fișa\?/);
    expect(run(p, () => true).ok).toBe(true);
  });
  it("suprafața în afara intervalului: întrebare", () => {
    const asked: string[] = [];
    run({ ...base, bsa: 3.8 }, (m) => (asked.push(m), true));
    expect(asked[0]).toMatch(/Suprafața corporală calculată \(3\.8 m²\)/);
  });
  it("cu plafonul activ, fișa arată și suprafața calculată", () => {
    const r = run({ ...base, bsa: 2.3, bsaCapEnabled: true }, () => true, 2);
    expect(r.ok).toBe(true);
    expect(JSON.stringify(sheetViews(r.sheet)[0])).toMatch(/2 m² \(plafon 2 m²; calculată 2\.3 m²\)/);
    const r2 = run({ ...base, bsa: 1.9, bsaCapEnabled: true }, () => true, 1.9);
    expect(JSON.stringify(sheetViews(r2.sheet)[0])).not.toMatch(/plafon/);
  });
});
