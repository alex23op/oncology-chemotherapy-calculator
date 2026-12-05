/* eslint-disable @typescript-eslint/no-explicit-any -- golden JSON is untyped test data */
import { describe, expect, it } from "vitest";
import { cumulativeFor, cumulativeKey, describeCumulativeRow, effectiveLimit, sheetAmounts } from "../cumulative";
import { buildSheetRecord, matchSheet, pruneSheets, upsertSheet } from "../sheets";
import { toIsoDay } from "../text";
import { diff, plain, readGolden, withO2, withoutO4 } from "./golden";

const G = readGolden("scheduler/scheduler-functions.json");
const { appts, sheets, prior, limits } = G.inputs;
const R = withO2(G.results); // O2: diferența decisă, aplicată explicit (golden.ts)
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const ctx = () => ({ appts: clone(appts), sheets: clone(sheets), prior, limits });

// The scheduler's queries in the golden pass forAppt objects by value; rebuild them from the inputs.
const fixOpts = (o: any) => clone(o);

describe("cumulative doses: one implementation for both sides", () => {
  it("equals the scheduler's version on all queries", () => {
    const errors: string[] = [];
    for (const q of R.cumulative) {
      const r = cumulativeFor(ctx(), q.cod, fixOpts(q.o));
      diff(plain(withoutO4(r)), q.out, `sched ${q.cod} ${JSON.stringify(q.o).slice(0, 60)}`, errors);
      diff(r.rows.map(describeCumulativeRow), q.text, `sched-text ${q.cod}`, errors);
    }
    expect(errors).toEqual([]);
  });

  it("equals the calculator's version on all queries", () => {
    // The unified function also takes the CNP from forAppt's own sheet when no CNP is given (scheduler
    // behaviour). The calculator never passes forAppt, and on the golden data the results are identical.
    const errors: string[] = [];
    for (const q of R.calculator.cumulative) {
      const r = cumulativeFor(ctx(), q.cod, fixOpts(q.o));
      diff(plain(withoutO4(r)), q.out, `calc ${q.cod} ${JSON.stringify(q.o).slice(0, 60)}`, errors);
      diff(r.rows.map(describeCumulativeRow), q.text, `calc-text ${q.cod}`, errors);
    }
    expect(errors).toEqual([]);
  });

  it("helpers equal both copies", () => {
    for (const [x, k] of R.cumulativeHelpers.anthraKey) expect(cumulativeKey(x)).toBe(k);
    for (const [x, k] of R.calculator.helpers.C_) expect(cumulativeKey(x)).toBe(k);
    for (const [k, a, b, c] of R.cumulativeHelpers.effectiveLimit) {
      expect(effectiveLimit(k, {})).toBe(a ?? undefined);
      expect(effectiveLimit(k, limits)).toBe(b ?? undefined);
      expect(effectiveLimit(k, { [k]: "abc" })).toBe(c ?? undefined);
    }
    for (const [k, a, b, c] of R.calculator.helpers.L$) {
      expect(effectiveLimit(k, {})).toBe(a ?? undefined);
      expect(effectiveLimit(k, limits)).toBe(b ?? undefined);
      expect(effectiveLimit(k, { [k]: 0 })).toBe(c ?? undefined);
    }
    for (const [id, out] of R.cumulativeHelpers.sheetAmounts) expect(diff(plain(sheetAmounts(sheets.find((s: any) => s.id === id))), out)).toEqual([]);
    for (const [id, out] of R.calculator.helpers.Ix) expect(diff(plain(sheetAmounts(sheets.find((s: any) => s.id === id))), out)).toEqual([]);
  });
});

describe("sheets", () => {
  it("matching a sheet to an appointment equals both copies", () => {
    for (const m of [...R.matchSheet, ...R.calculator.matchSheet]) {
      const a = appts.find((x: any) => x.id === m.appt);
      expect(diff(plain(matchSheet(clone(sheets), a)), m.out ?? null, m.appt)).toEqual([]);
    }
  });

  it("pruning old sheets equals the oracle", () => {
    const now = Date.parse("2026-12-04T09:00:00+02:00");
    const day = 864e5;
    const aged = sheets.map((x: any, i: number) => ({ ...x, savedAt: now - [1, 10, 29.9, 30, 31, 60, 400][i] * day }));
    for (const p of R.more.pruneSheets) {
      const m = new Map<string, string>([["onco_sheets_v1", JSON.stringify(aged)]]);
      const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
      expect(pruneSheets(p.days, st, now)).toBe(p.kept);
      expect(JSON.parse(m.get("onco_sheets_v1")!).map((x: any) => x.id)).toEqual(p.ids);
    }
  });

  it("sheet record builder equals the oracle", () => {
    const sheetData = {
      patient: { fullName: "Popescu Ion", cnp: "1960515400012", cycleNumber: 3, bsa: 1.98, treatmentDate: "2026-12-04" },
      regimen: { id: "ac-t-neoadj", name: "AC-T (Neoadjuvant)" },
      calculatedDrugs: [
        { name: "Doxorubicin", dosage: "60", unit: "mg/m²", route: "IV", day: "Day 1", finalDose: 118.8, calculatedDose: 118.8, solvent: "NS", selectedVolume: 100, administrationDuration: "5-10 minutes" },
        { name: "Carboplatin", dosage: "AUC6", unit: "AUC", route: "IV", day: "Day 1", calculatedDose: 683.3, finalDose: undefined, volume: 250 },
        { name: "Trastuzumab", dosage: "6", unit: "mg/kg", route: "IV", day: "1", finalDose: 480 },
        { name: "X", dosage: "5", unit: "mg/m²/day", finalDose: 0 },
      ],
      premedications: { antiemetics: [{ name: "Ondansetron", dosage: "8", unit: "mg" }], infusionReactionProphylaxis: [{ name: "Difenhidramină" }], gastroprotection: "x", other: [{ name: "Y", dosage: "1" }] },
    };
    const rec = buildSheetRecord(sheetData as any, "appt-1", Date.parse("2026-12-04T09:00:00+02:00"));
    rec.id = rec.id.replace(/-[a-z0-9]+$/, "-<random>");
    expect(diff(plain(rec), R.calculator.sheetRecord)).toEqual([]);
  });

  it("saving with de-duplication: equals the oracle, except the intended fix O6", () => {
    const base = clone(sheets);
    const up = (list: any[], x: any) => upsertSheet(list, x).map((y) => y.id);
    const d = R.calculator.dedupe;
    // O6: the oracle removed s4 (a namesake with another CNP). It must be kept now.
    expect(d.sameAppt).toEqual(["s2", "s3", "s5", "s6", "s7", "new1"]);
    expect(up(base, { ...base[0], id: "new1", savedAt: 2 })).toEqual(["s2", "s3", "s4", "s5", "s6", "s7", "new1"]);
    expect(up(base, { ...base[2], id: "new2", apptId: undefined })).toEqual(d.sameNameRegimenCycle);
    expect(up(base, { ...base[2], id: "new3", cycle: 9 })).toEqual(d.otherCycle);
    expect(up(base, { ...base[0], id: "new4", fullName: "Alt Pacient" })).toEqual(d.sameApptOtherName);
    const many = Array.from({ length: 505 }, (_, i) => ({ id: "s" + i, fullName: "P" + i, regimenId: "r", cycle: 1 })) as any[];
    expect(upsertSheet(many, { id: "last", fullName: "Z", regimenId: "r", cycle: 1 } as any).length).toBe(d.cap);
  });

  it("treatment date normalisation equals the oracle", () => {
    for (const [x, out] of R.calculator.treatmentDate) expect(toIsoDay(x)).toBe(out);
  });
});
