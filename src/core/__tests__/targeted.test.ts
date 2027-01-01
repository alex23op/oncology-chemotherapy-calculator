// Boundary cases found by the mutation check (tests/oracle/mutants.mjs); expected values from the oracle.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, finalDoseChecks, isValidChoice } from "../dose";
import { generateSheet, plannedCumulative } from "../doseStep";
import { cumulativeFor, cumulativeKey, effectiveLimit } from "../cumulative";
import { upsertSheet } from "../sheets";
import { diff, numereNoi, plain, readGolden } from "./golden";

const g = readGolden("engine/targeted.json");
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe("targeted boundaries equal the oracle", () => {
  it("oral fixed dose and edited dose exactly 0.05 apart", () => {
    for (const c of g.oral) expect(finalDoseChecks(c.G, null)).toEqual(c.checks);
    for (const c of g.near) expect(finalDoseChecks(c.G, c.cx)).toEqual(numereNoi(c.checks));
  });
  it("dose choice of 0", () => {
    for (const c of g.zero) expect(isValidChoice(c.spec, c.v)).toBe(c.out);
  });
  it("cumulative: total at the limit, Caelyx, undefined override", () => {
    for (const c of g.cum) {
      // avertismentul de la 400 mg/m² la doxorubicină e nou (decizia medicului, 01.01.2027)
      const r = cumulativeFor(clone(c.ctx), "Popescu Ion", {});
      r.rows.forEach((x) => delete x.cautionText);
      expect(diff(plain(r), c.out)).toEqual([]);
    }
    for (const c of g.keys) expect(cumulativeKey(c.name)).toBe(c.out ?? null);
    for (const c of g.limitUndef) expect(effectiveLimit(c.key, { [c.key]: undefined })).toBe(c.out ?? undefined);
  });
  it("saving into a full list keeps the new sheet", () => {
    const full = Array.from({ length: 500 }, (_, i) => ({ id: "s" + i, fullName: "P" + i, regimenId: "r", cycle: 1 })) as any[];
    for (const c of g.upsertFull) expect(upsertSheet(full.slice(0, c.n), c.s).map((x) => x.id)).toEqual(c.out);
  });
  it("planned projection ignores AUC lines", () => {
    const F = () => ({ appts: [], sheets: [], limits: {}, prior: {} });
    expect(diff(plain(plannedCumulative({ fullName: "Popescu Ion" }, 2, g.planned.lines, 1, "r", F)), g.planned.out ?? null)).toEqual([]);
  });
  it("sheet cycle number defaults to 1", () => {
    const t = CANCER_TYPES.flatMap((x) => x.regimens).find((r) => r.id === "ac-t-neoadj")!;
    const X = calculateRegimen(t, { bsa: 1.98, weight: 80, age: 60, crcl: 88.89 }, {}, 1);
    for (const c of g.gen) {
      const cn = c.cycleNumber === "__undefined__" ? undefined : c.cycleNumber;
      const d = { fullName: "Popescu Ion", cnp: "1960515400004", weight: "80", height: "178", age: "60", creatinine: "1", cycleNumber: cn };
      const r = generateSheet({ patient: d, computed: X, shown: X, stale: false, regimen: t, bsa: 1.98, weight: 80, crcl: 88.89, age: "60", height: "178", sex: "male", supportiveData: null, confirm: () => true });
      // O17 (decis 04.12.2026): numărul ciclului ajunge pe fișă ca număr („3” -> 3).
      const want = { ...c.patient, cycleNumber: Number(c.patient.cycleNumber) || 1 };
      expect(r.ok && diff(plain((r as any).sheet.patient), want)).toEqual([]);
    }
  });
});
