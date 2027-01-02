import { originalCancerTypes } from "../../../tests/original/rules";
import { solventText } from "../sheetView";
import { describe, expect, it } from "vitest";
import { calculateRegimen } from "../dose";
import { administrationsPerCycle } from "../text";
import { applyDoseEdit, doseInputsKey, doseWorkKey, effectiveBsa, generateSheet, NO_SOLVENT_ROUTE, plannedCumulative } from "../doseStep";
import { diff, plain, readGolden, withoutO4, numereNoi } from "./golden";

const g = readGolden("engine/dose-step.json");
// comparația cu versiunea veche: schemele în forma veche (cele schimbate prin decizie revin la „from”)
const ORIG = originalCancerTypes();
const reg = (id: string) => ORIG.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const lines = (rid: string, pt: any, choices = {}) => calculateRegimen(reg(rid), { bsa: pt.bsa, weight: pt.w, age: pt.a, crcl: pt.c }, choices, 1);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
// Same inputs as tests/oracle/gen-golden-dosestep.mjs
const BASE_D = {
  firstName: "Ion", lastName: "Popescu", fullName: "Popescu Ion", cnp: "1960515400004", foNumber: "F-9", cycleNumber: 2,
  treatmentDate: "2026-12-04", nextCycleDate: "2026-12-25", weight: "80", height: "178", age: "60", sex: "male", creatinine: "1",
  weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", bsa: 1.98, creatinineClearance: 88.89, bsaCapEnabled: false,
};
const SUPP = {
  selectedAntiemetics: [{ name: "Ondansetron", dosage: "8", unit: "mg" }],
  selectedPremedications: [
    { name: "Difenhidramină", category: "antihistamine" }, { name: "Famotidină", category: "h2_blocker" }, { name: "Protecție gastrică X", category: "other" },
    { name: "Dexametazonă", category: "corticosteroid" }, { name: "Dexametazonă protect", category: "corticosteroid" }, { name: "Anti-ALLERGIC", category: "x" },
    { name: "Gastroprotector", category: "x" }, { name: "Altceva", category: undefined },
  ],
  groupedPremedications: { groups: [{ id: "g1", medications: [{ name: "Ondansetron" }], solvent: "Ser fiziologic 0.9% 100ml" }], individual: [] },
};

describe("dose step equals the oracle", () => {
  it("editing a dose line (final dose, reduction %, solvent, notes, duration)", () => {
    const errors: string[] = [];
    for (const e of g.edits) {
      const r = applyDoseEdit(clone(lines(e.regimen, e.pt)), e.index, e.field, e.value);
      diff(plain(r.lines[e.index]), e.line, `${e.regimen}#${e.index} ${e.field}=${e.value}`, errors);
      const msgs = r.increaseWarning ? ["warning: " + r.increaseWarning] : [];
      diff(msgs, e.messages, `${e.regimen}#${e.index} ${e.field}=${e.value} messages`, errors);
    }
    expect(errors).toEqual([]);
  });

  it("L2 (etapa 5): fără doză negativă și fără reducere peste 100%", () => {
    const L = lines("ac-t-neoadj", { bsa: 1.8, w: 70, a: 50, c: 90 });
    const calc = L[0].calculatedDose;
    const neg = applyDoseEdit(clone(L), 0, "finalDose", "-50").lines[0];
    expect([neg.finalDose, neg.reductionPercentage]).toEqual([0, 100]);
    const over = applyDoseEdit(clone(L), 0, "reductionPercentage", "150").lines[0];
    expect([over.finalDose, over.reductionPercentage]).toEqual([0, 100]);
    const up = applyDoseEdit(clone(L), 0, "reductionPercentage", "-250").lines[0];
    expect([up.finalDose, up.reductionPercentage]).toEqual([Math.round(calc * 2 * 10) / 10, -100]);
    const ok = applyDoseEdit(clone(L), 0, "reductionPercentage", "20").lines[0];
    expect(ok.finalDose).toBe(Math.round(calc * 0.8 * 10) / 10);
  });

  it("planned cumulative projection; bleomycin in absolute units (D4)", () => {
    const sched = readGolden("scheduler/scheduler-functions.json").inputs;
    const ctx = () => clone({ appts: sched.appts, sheets: sched.sheets, limits: sched.limits, prior: sched.prior });
    const errors: string[] = [];
    for (const p of g.planned) {
      let X = lines(p.regimen, p.pt ?? { bsa: 1.98, w: 80, a: 60, c: 88.89 });
      if (p.pt) X = calculateRegimen(reg(p.regimen), { bsa: p.p, weight: p.pt.w, age: p.pt.a, crcl: p.pt.c }, {}, 1);
      if (p.edited) X = X.map((L) => ({ ...L, finalDose: Math.round(L.finalDose * 0.8 * 10) / 10 }));
      const got: any = plain(withoutO4(plannedCumulative(p.d, p.p, X, p.I, reg(p.regimen).id, ctx)));
      // avertismente noi (deciziile medicului, 01.01.2027): doxorubicina lipozomală în istoric, doxorubicina de la 400 mg/m²
      delete got?.liposomal;
      got?.rows.forEach((r: any) => delete r.cautionText);
      let want = p.out ?? null;
      // D4: the oracle divided bleomycin by BSA; expected now = the oracle's row with planned in absolute units.
      if (want && want.rows.some((r: any) => r.key === "Bleomycin")) {
        // etapa 6 (decizia utilizatorului): fiecare administrare din ciclu (BEP: zilele 2, 9, 16 → × 3)
        const units = X.filter((L) => /bleomycin/i.test(L.drug.name) && !L.pendingChoice && L.finalDose > 0 && L.drug.unit !== "AUC").reduce((a, L) => a + L.finalDose * administrationsPerCycle(L.drug.day), 0);
        want = clone(want);
        const r = want.rows.find((x: any) => x.key === "Bleomycin");
        const total = r.done + r.prior + units;
        Object.assign(r, { planned: Math.round(units * 10) / 10, total: Math.round(total * 10) / 10 });
        if (r.limit) Object.assign(r, { pct: Math.round((total / r.limit) * 100), over: total > r.limit });
        expect(r.planned, "bleomycin planned = units on the sheet (30; 24 when edited to 80%)").toBe(p.edited ? 72 : 90);
      }
      diff(got, want, `${p.regimen} ${JSON.stringify(p.d)} I=${p.I} p=${p.p}`, errors);
    }
    expect(errors).toEqual([]);
  });

  it("generate-sheet checks (in order) and sheet data", () => {
    const errors: string[] = [];
    let omitted = 0;
    const noPremed: string[] = [];
    let noSolvent = 0;
    for (const c of g.gen) {
      const t = reg(c.input.t);
      const X = c.X ?? calculateRegimen(t, { bsa: 1.98, weight: 80, age: 60, crcl: 88.89 }, c.input.choices || {}, 1);
      const shown = c.input.ee === undefined ? X : c.eeLines;
      const confirms: string[] = [];
      const patient = c.input.d === undefined ? BASE_D : c.input.d;
      const supportiveData = c.input.supp === undefined ? SUPP : c.input.supp;
      const r = generateSheet({
        patient, computed: X, shown, stale: !!c.input.K, regimen: t, bsa: c.input.p ?? 1.98, weight: c.input.n ?? 80, crcl: c.input.s ?? 88.89,
        age: c.input.i ?? "60", height: c.input.r ?? "178", sex: c.input.a ?? "male", supportiveData,
        confirm: (m) => (confirms.push(m), c.input.confirm !== false),
      });
      const messages = r.ok ? ["success: Fișa de tratament a fost generată cu succes"] : "error" in r ? ["error: " + r.error] : [];
      // etapa 6 (auditul final, C1): dozele vechi nu se mai pot „salva din nou”; doar „Recalculează”
      const wantMsgs = (c.messages as string[]).map((m) => m.replace(" sau salvează din nou dozele înainte", " înainte"));
      diff(messages, wantMsgs, `${c.label} messages`, errors);
      // B-10 (01.01.2027): fără premedicație, încă o întrebare, ultima; numai la cazul fără premedicație
      const last = confirms[confirms.length - 1];
      if (/^Nu e aleasă nicio premedicație\./.test(last ?? "")) {
        confirms.pop();
        noPremed.push(c.label);
      }
      diff(confirms, c.confirms, `${c.label} confirms`, errors);
      // „Nu se administrează” (decizia din 07.12.2026): medicamentul debifat nu mai apare pe fișă
      let want = c.sheet;
      if (want && Array.isArray(shown) && shown.some((q: any) => q.selected === false)) {
        want = clone(want);
        want.calculatedDrugs = want.calculatedDrugs.filter((_: unknown, k: number) => shown[k].selected !== false);
        omitted++;
      }
      // fără solvent la administrarea orală sau i.m. (decizia din 14.12.2026)
      if (want?.calculatedDrugs?.some((d: any) => NO_SOLVENT_ROUTE.test(String(d.route || "")))) {
        want = clone(want);
        for (const d of want.calculatedDrugs) if (NO_SOLVENT_ROUTE.test(String(d.route || ""))) d.solvent = "";
        noSolvent++;
      }
      // volumul solventului apare mereu pe fișă sau e marcat „neales” (29.12.2026; vezi solvent-29-12.test.ts)
      const got = plain(r.ok ? r.sheet : null) as any;
      if (got?.calculatedDrugs && want) {
        want = clone(want);
        for (const [k, d] of got.calculatedDrugs.entries()) {
          expect(!!d.volume || !!d.volumePending || !d.solvent || /^(Bolus|Pomp)/.test(d.solvent)).toBe(true);
          for (const y of [d, want.calculatedDrugs[k]]) for (const f of ["volume", "volumePending"]) if (y) delete y[f];
          // 5-FU: bolus sau pompă elastomerică (29.12.2026); aceeași scriere a solventului („D5W” = „Glucoză 5%”)
          const w = want.calculatedDrugs[k];
          if (w?.name === "5-Fluorouracil" && w.solvent === "Normal Saline 0.9%") w.solvent = /^2-5/.test(w.administrationDuration) ? "Bolus" : "Pompă elastomerică";
          for (const y of [d, w]) if (y) y.solvent = solventText(y.solvent);
        }
      }
      diff(got, numereNoi(want), `${c.label} sheet`, errors);
    }
    expect(errors).toEqual([]);
    expect(noPremed).toEqual(["no supportive data"]);
    expect(omitted).toBeGreaterThan(0);
    expect(noSolvent).toBeGreaterThan(0);
  });

  it("keys and effective BSA", () => {
    expect(effectiveBsa(2.4, true)).toBe(2);
    expect(effectiveBsa(1.8, true)).toBe(1.8);
    expect(effectiveBsa(2.4, false)).toBe(2.4);
    expect(doseWorkKey({ cnp: "196-0515-400004", fullName: "X", cycleNumber: 3 }, "r1")).toBe("1960515400004|r1|3");
    expect(doseWorkKey({ fullName: " Ștefan  Ion ", cycleNumber: undefined }, undefined)).toBe("stefan ion||1");
    expect(doseWorkKey(null, "r")).toBe("|r|1");
    expect(doseInputsKey(1.9799, 80, 60, 88.89)).toBe("1979900|80|60|88.89");
    expect(doseInputsKey(2, "80", "60", undefined)).toBe("2000000|80|60|");
  });
});
