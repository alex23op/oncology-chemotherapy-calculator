// Fișa și dozele după auditul din 29.12.2026: CNP invalid (confirmare), carboplatina la creatinină foarte mică,
// doza de încărcare aleasă după primul ciclu.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, choiceKey, choiceSpecFor } from "../dose";
import { crclCockcroftGault } from "../patient";
import { applyPhase } from "../phases";
import { generateSheet } from "../doseStep";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const reg = (id: string) => all.find((r) => r.id === id)!;

describe("CNP invalid la generarea fișei", () => {
  const gen = (cnp: string, answer = true) => {
    const asked: string[] = [];
    const regimen = applyPhase(reg("tc-adj"), 1);
    const lines = calculateRegimen(regimen, { bsa: 2, weight: 80, age: 50, crcl: 100 }, {}, 1);
    const r = generateSheet({
      patient: { fullName: "Popescu Ion", cnp, treatmentDate: "2026-12-01", weight: "80", height: "180", age: "50", cycleNumber: 1 },
      computed: lines, shown: lines, stale: false, regimen, bsa: 2, weight: 80, crcl: 100, age: 50, height: 180, sex: "male", supportiveData: null,
      confirm: (m) => (asked.push(m), /CNP/.test(m) ? answer : true),
    });
    return { r, asked: asked.filter((m) => /CNP/.test(m)) };
  };
  it("valid: nicio întrebare", () => expect(gen("1960515400004").asked).toEqual([]));
  it("invalid: întreabă; „da” generează fișa, „nu” o oprește", () => {
    for (const bad of ["1960515400005", "12345"]) {
      const yes = gen(bad);
      expect(yes.asked).toHaveLength(1);
      expect(yes.asked[0]).toContain(bad);
      expect(yes.r.ok).toBe(true);
      expect(gen(bad, false).r).toEqual({ ok: false, cancelled: true });
    }
  });
});

describe("carboplatina la creatinină foarte mică", () => {
  const id = all.find((r) => r.drugs[0]?.unit === "AUC" || r.drugs.some((d) => /AUC/.test(`${d.unit} ${d.dosage}`)))!.id;
  const note = (scr: number, sex: string, age = 30, weight = 90) => {
    const crcl = crclCockcroftGault(age, weight, scr, sex);
    const q = calculateRegimen(applyPhase(reg(id), 1), { bsa: 2, weight, age, crcl, creatinineMgDl: scr, sex }, {}, 1).find((x) => /arboplatin/.test(x.drug.name))!;
    return { crcl, clearance: Number(/clearance aprox\. (\d+)/.exec((q.adjustments || []).join(" "))![1]) };
  };
  it("clearance-ul la 0,7 mg/dL nu depinde de creatinina măsurată, nici când cel măsurat e plafonat la 300", () => {
    for (const sex of ["male", "female"]) {
      const want = Math.round(crclCockcroftGault(30, 90, 0.7, sex));
      expect(note(0.2, sex).crcl).toBe(300);
      for (const scr of [0.2, 0.3, 0.5, 0.6]) expect(note(scr, sex).clearance).toBe(want);
    }
  });
});

describe("doza de încărcare după primul ciclu", () => {
  const rows = all.flatMap((r) => [1, 2, 9].flatMap((c) => applyPhase(r, c).drugs.flatMap((d, i) => (choiceSpecFor(d, c)?.kind === "loading" ? [{ r, c, i, d }] : []))));
  const notes = (x: (typeof rows)[number], opt: number) => {
    const g = applyPhase(x.r, x.c);
    const value = choiceSpecFor(x.d, x.c)!.options[opt].value;
    const q = calculateRegimen(g, { bsa: 1.8, weight: 70, age: 55, crcl: 100 }, { [choiceKey(x.r.id, x.i)]: value }, x.c)[x.i];
    return (q.adjustments || []).filter((n) => /doza de încărcare \(/.test(n));
  };
  it("avertizează doar când e aleasă încărcarea după ciclul de început", () => {
    expect(rows.filter((x) => x.c === 1).length).toBeGreaterThan(5);
    for (const x of rows) {
      const from = (applyPhase(x.r, x.c) as { phase?: { fromCycle?: number } }).phase?.fromCycle || 1;
      expect([x.r.id, x.c, notes(x, 0).length]).toEqual([x.r.id, x.c, x.c > from ? 1 : 0]);
      expect([x.r.id, x.c, notes(x, 1).length]).toEqual([x.r.id, x.c, 0]);
    }
  });
});
