// Zilele 8 și 15 de cetuximab (05.12.2026): fișele separate, premedicația pe zile, vizitele
// propuse în programator și legarea fișelor de vizite.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, choiceKey, possibleExtraDays, variantKey } from "../dose";
import { applyDoseEdit, applyExtraDoseEdit, extraDoseReductionWarning, generateSheet, maintenanceMinutes } from "../doseStep";
import { APPTS_KEY, proposeExtraDays, proposeNextCycle } from "../proposal";
import { buildSheetRecord, matchSheet, upsertSheet } from "../sheets";

const REG = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));
const patient = { fullName: "Popescu Ion", cnp: "1960515400004", weight: "80", height: "178", age: "60", creatinine: "1", sex: "male", cycleNumber: 2, treatmentDate: "2026-12-07" };
const PT = { bsa: 1.98, weight: 80, age: 60, crcl: 88.89 };
const dex = { name: "Dexametazonă", dosage: "8", unit: "mg", route: "IV", category: "antiemetic" };
function gen(id: string, choices: Record<string, number>, supportiveData: any = null, confirm: (m: string) => boolean = () => true) {
  const t = REG.get(id)!;
  const X = calculateRegimen(t, PT, choices, 2);
  return generateSheet({ patient, computed: X, shown: X, stale: false, regimen: t, bsa: 1.98, weight: 80, crcl: 88.89, age: "60", height: "178", sex: "male", supportiveData, confirm });
}
function gen2(t: any, shown: any) {
  return generateSheet({ patient, computed: shown, shown, stale: false, regimen: t, bsa: 1.98, weight: 80, crcl: 88.89, age: "60", height: "178", sex: "male", supportiveData: null, confirm: () => true }) as any;
}
class Mem {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe("zilele 8/15 de cetuximab", () => {
  it("zilele posibile ale schemei", () => {
    expect(possibleExtraDays(REG.get("gi-colorectal-011"))).toEqual([8, 15]);
    expect(possibleExtraDays(REG.get("gi-colorectal-008"))).toEqual([8]);
    expect(possibleExtraDays(REG.get("ac-t-neoadj"))).toEqual([]);
  });
  it("fișa zilei 1 are doar ziua 1; fișele zilelor 8 și 15 au cetuximab 250 mg/m² și premedicația zilei", () => {
    const t = REG.get("gi-colorectal-011")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const r = gen("gi-colorectal-011", { [choiceKey(t.id, i)]: 250 }, {
      selectedAntiemetics: [],
      extraDays: { "8": { selectedAntiemetics: [dex], groupedPremedications: { groups: [], individual: [] } }, "15": { selectedAntiemetics: [dex], groupedPremedications: { groups: [], individual: [] } } },
    }) as any;
    expect(r.ok).toBe(true);
    const cet = r.sheet.calculatedDrugs.find((d: any) => d.name === "Cetuximab");
    expect(cet).toMatchObject({ day: "Day 1", finalDose: 495 });
    expect(r.sheet.extraSheets.map((x: any) => x.day)).toEqual([8, 15]);
    const d8 = r.sheet.extraSheets[0];
    expect(d8.calculatedDrugs).toHaveLength(1);
    expect(d8.calculatedDrugs[0]).toMatchObject({ name: "Cetuximab", dosage: "250", day: "Day 8", finalDose: 495 });
    expect(d8.calculatedDrugs[0].variants).toBeUndefined();
    expect(d8.premedications.antiemetics.map((x: any) => x.name)).toEqual(["Dexametazonă"]);
    expect(d8.visitMinutes).toBe(60);
  });
  it("dozele zilelor 8/15 se pot modifica; fișa zilei arată doza calculată și doza modificată", () => {
    const t = REG.get("gi-colorectal-011")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const X = calculateRegimen(t, PT, { [choiceKey(t.id, i)]: 250 }, 2);
    expect(X[i].extraAdministrations).toEqual([
      { day: 8, dosage: 250, calculatedDose: 495, finalDose: 495 },
      { day: 15, dosage: 250, calculatedDose: 495, finalDose: 495 },
    ]);
    // reducerea zilei 1 fără zilele 8/15: avertisment
    const red = applyDoseEdit(X, i, "reductionPercentage", "20").lines;
    expect(extraDoseReductionWarning(red[i])).toEqual({ percent: 20, days: [8, 15] });
    // ziua 8 redusă și ea: avertismentul rămâne doar pentru ziua 15
    const e8 = applyExtraDoseEdit(red, i, 8, "396");
    expect(e8.increase).toBe(false);
    expect(extraDoseReductionWarning(e8.lines[i])).toEqual({ percent: 20, days: [15] });
    const both = applyExtraDoseEdit(e8.lines, i, 15, "396").lines;
    expect(extraDoseReductionWarning(both[i])).toBeNull();
    // fără reducere în ziua 1: fără avertisment; creșterea peste calcul e semnalată
    expect(extraDoseReductionWarning(X[i])).toBeNull();
    expect(applyExtraDoseEdit(X, i, 8, "520").increase).toBe(true);
    // fișa zilei 8 primește doza modificată
    const r = generateSheet({ patient, computed: X, shown: both, stale: false, regimen: t, bsa: 1.98, weight: 80, crcl: 88.89, age: "60", height: "178", sex: "male", supportiveData: null, confirm: () => true }) as any;
    expect(r.ok).toBe(true);
    expect(r.sheet.extraSheets[0].calculatedDrugs[0]).toMatchObject({ calculatedDose: 495, finalDose: 396 });
    const g = (shown: any, confirm: (m: string) => boolean = () => true) =>
      generateSheet({ patient, computed: X, shown, stale: false, regimen: t, bsa: 1.98, weight: 80, crcl: 88.89, age: "60", height: "178", sex: "male", supportiveData: null, confirm }) as any;
    // doza zilei 8 ștearsă: generarea se oprește
    expect(g(applyExtraDoseEdit(X, i, 8, "").lines).error).toContain("Doză lipsă sau 0 pentru: Cetuximab (ziua 8)");
    // peste limita săptămânală (400 mg/m²): se cere confirmare; „nu” anulează
    const asked: string[] = [];
    const big = g(applyExtraDoseEdit(X, i, 15, "1200").lines, (m) => (asked.push(m), false));
    expect(big.cancelled).toBe(true);
    expect(asked[0]).toContain("Cetuximab (ziua 15)");
    // reducere sub 1% în ziua 1 (rotunjire): fără avertisment
    expect(extraDoseReductionWarning(applyDoseEdit(X, i, "finalDose", "491").lines[i])).toBeNull();
  });
  it("paclitaxel + cetuximab (28 de zile): ziua 8 doar paclitaxel, ziua 15 paclitaxel + cetuximab 500 mg/m²", () => {
    const t = REG.get("00696a")!;
    expect(possibleExtraDays(t)).toEqual([8, 15]);
    const r = gen("00696a", {}, {
      selectedAntiemetics: [],
      extraDays: { "8": { selectedAntiemetics: [dex] }, "15": { selectedAntiemetics: [dex] } },
    }) as any;
    expect(r.ok).toBe(true);
    expect(r.sheet.calculatedDrugs.map((d: any) => [d.name, d.day, d.finalDose])).toEqual([
      ["Paclitaxel", "Day 1", 158.4],
      ["Cetuximab", "Day 1", 990],
    ]);
    const [d8, d15] = r.sheet.extraSheets;
    expect(d8.calculatedDrugs.map((d: any) => [d.name, d.dosage, d.day, d.finalDose])).toEqual([["Paclitaxel", "80", "Day 8", 158.4]]);
    expect(d15.calculatedDrugs.map((d: any) => [d.name, d.dosage, d.day, d.finalDose])).toEqual([
      ["Paclitaxel", "80", "Day 15", 158.4],
      ["Cetuximab", "500", "Day 15", 990],
    ]);
    // vizita: administrările una după alta (60 + 60 de minute în ziua 15)
    expect([d8.visitMinutes, d15.visitMinutes]).toEqual([60, 120]);
    expect([d8.drugNames, d15.drugNames]).toEqual([["Paclitaxel"], ["Paclitaxel", "Cetuximab"]]);
    // volumul paclitaxelului, ca în ziua 1
    expect(d8.calculatedDrugs[0].volume).toBe(250); // paclitaxel săptămânal (30.12.2026)
    expect(r.sheet.calculatedDrugs[0].volume).toBe(250);
    const store = new Mem();
    store.setItem(APPTS_KEY, JSON.stringify([{ id: "d1", cod: "Popescu Ion", tip: "Cură", dur: 240, da: "2026-12-07", ti: "09:30", st: "programat", pid: "00696a", cn: 2, loc: 1 }]));
    let n = 0;
    const res = proposeExtraDays({ patient, regimen: t, extraSheets: r.sheet.extraSheets }, store as any, { newId: () => "p" + ++n, now: () => 1 });
    expect(res.map((x) => [x.day, x.status, x.appt?.da, x.appt?.dur, x.appt?.nt])).toEqual([
      [8, "ok", "2026-12-14", 60, "Paclitaxel – ziua 8 a ciclului 2"],
      [15, "ok", "2026-12-21", 120, "Paclitaxel + Cetuximab – ziua 15 a ciclului 2"],
    ]);
  });
  it("fișa zilei 8/15: doza calculată lângă doza modificată, alarma de limită, durata de întreținere", () => {
    const t = REG.get("gi-colorectal-008")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const X = calculateRegimen(t, PT, { [variantKey(t.id, i)]: 0, [choiceKey(t.id, i)]: 250 }, 2);
    expect(X[i].extraAdministrations?.map((x) => x.day)).toEqual([8]);
    const plain = gen2(t, X).sheet.extraSheets[0];
    expect(plain.calculatedDrugs[0].administrationDuration).toBe("60 min"); // nu „2 h” din ziua 1
    expect(plain.visitMinutes).toBe(60);
    expect(plain.calculatedDrugs[0].adjustmentNotes).toBeUndefined();
    // modificată în jos: nota arată doza calculată
    const low = gen2(t, applyExtraDoseEdit(X, i, 8, "400").lines).sheet.extraSheets[0].calculatedDrugs[0];
    expect(low.adjustmentNotes).toBe("⚠ Doză modificată de medic; doza calculată: 495 mg (250 mg/m²)");
    // peste limită (400 mg/m² pe săptămână): și alarma, ca la ziua 1
    const high = gen2(t, applyExtraDoseEdit(X, i, 8, "1200").lines).sheet.extraSheets[0].calculatedDrugs[0];
    expect(high.adjustmentNotes).toContain("Doză modificată de medic; doza calculată: 495 mg");
    expect(high.adjustmentNotes).toContain("depășește limita recomandată");
  });
  it("paclitaxel + cetuximab: ziua 15 cu cetuximab 60 de minute (a doua administrare)", () => {
    const t = REG.get("00696a")!;
    const X = calculateRegimen(t, PT, {}, 2);
    const d15 = gen2(t, X).sheet.extraSheets[1];
    expect(d15.calculatedDrugs.map((d: any) => d.administrationDuration)).toEqual(["60 minutes", "60 min"]);
    expect(d15.visitMinutes).toBe(120);
  });
  it("dozele salvate înainte de schimbare (fără doza calculată a zilelor 8/15) își păstrează referința", () => {
    const t = REG.get("gi-colorectal-011")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const X = calculateRegimen(t, PT, { [choiceKey(t.id, i)]: 250 }, 2);
    const old = X.map((q, k) => (k === i ? { ...q, extraAdministrations: q.extraAdministrations!.map(({ calculatedDose: _c, ...x }) => x) } : q)) as any;
    const red = applyDoseEdit(old, i, "reductionPercentage", "20").lines;
    const e = applyExtraDoseEdit(red, i, 8, "396").lines;
    expect(e[i].extraAdministrations![0]).toMatchObject({ calculatedDose: 495, finalDose: 396 });
    expect(applyExtraDoseEdit(e, i, 8, "520").increase).toBe(true);
    expect(extraDoseReductionWarning(e[i])).toEqual({ percent: 20, days: [15] });
  });
  it("o zi fără premedicație cere confirmare; „nu” anulează generarea", () => {
    const t = REG.get("gi-colorectal-011")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const asked: string[] = [];
    const r = gen("gi-colorectal-011", { [choiceKey(t.id, i)]: 250 }, null, (m) => (asked.push(m), false));
    expect(asked).toEqual(["Nu e aleasă premedicația pentru ziua 1, ziua 8 și ziua 15. Pe fișă va scrie „Premedicație: NEALEASĂ”. Generezi totuși fișele?"]);
    expect(r).toEqual({ ok: false, cancelled: true });
  });
  it("cetuximab la 2 săptămâni: fără fișe separate; scheme fără zile 8/15: datele fișei ca înainte", () => {
    const t = REG.get("gi-colorectal-008")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const r = gen("gi-colorectal-008", { [variantKey(t.id, i)]: 1 }) as any;
    expect(r.ok && "extraSheets" in r.sheet).toBe(false);
    const a = gen("ac-t-neoadj", {}) as any;
    expect("extraSheets" in a.sheet).toBe(false);
  });
  it("durata vizitei: și textul modificat în română", () => {
    expect(["90 de minute", "2 ore", "1,5 ore", "1 oră", "45 min"].map(maintenanceMinutes)).toEqual([90, 120, 90, 60, 45]);
  });
  it("durata vizitei: întreținerea din textul duratei, altfel 60 de minute", () => {
    expect(maintenanceMinutes("120 minutes (loading), 60 minutes (maintenance)")).toBe(60);
    expect(maintenanceMinutes("90 min")).toBe(90);
    expect(maintenanceMinutes("2 h")).toBe(120);
    expect(maintenanceMinutes(undefined)).toBe(60);
  });
  it("vizitele zilelor 8/15: propuse „de confirmat”, cu ora zilei 1; nu se confundă cu ciclurile", () => {
    const store = new Mem();
    const tr = { patient, regimen: { id: "gi-colorectal-011", name: "CAPEOX + Cetuximab" }, extraSheets: [{ day: 8, visitMinutes: 60 }, { day: 15, visitMinutes: 60 }] };
    store.setItem(APPTS_KEY, JSON.stringify([{ id: "d1", cod: "Popescu Ion", tip: "Cură", dur: 240, da: "2026-12-07", ti: "09:30", st: "programat", pid: "gi-colorectal-011", cn: 2, loc: 1 }]));
    let n = 0;
    const res = proposeExtraDays(tr, store as any, { newId: () => "x" + ++n, now: () => 1 });
    expect(res.map((x) => [x.day, x.status, x.appt?.da, x.appt?.ti, x.appt?.dur, x.appt?.zi, x.appt?.cn, x.appt?.pr])).toEqual([
      [8, "ok", "2026-12-14", "09:30", 60, 8, 2, true],
      [15, "ok", "2026-12-21", "09:30", 60, 15, 2, true],
    ]);
    // a doua generare înlocuiește propunerile, nu le dublează
    const again = proposeExtraDays(tr, store as any, { newId: () => "y" + ++n, now: () => 2 });
    expect(again.map((x) => x.appt?.id)).toEqual(["x1", "x2"]);
    // M7: versiunea 1 la propunere; la înlocuire, peste versiunea celei înlocuite (aici editată în programator, v 5)
    expect(res.map((x) => x.appt?.v)).toEqual([1, 1]);
    expect(again.map((x) => x.appt?.v)).toEqual([2, 2]);
    store.setItem(APPTS_KEY, JSON.stringify(JSON.parse(store.getItem(APPTS_KEY)!).map((a: any) => (a.id === "x1" ? { ...a, v: 5 } : a))));
    expect(proposeExtraDays(tr, store as any, { now: () => 2.5 }).map((x) => x.appt?.v)).toEqual([6, 3]);
    expect(JSON.parse(store.getItem(APPTS_KEY)!).filter((a: any) => a.zi).length).toBe(2);
    // o vizită confirmată nu se mai schimbă
    const list = JSON.parse(store.getItem(APPTS_KEY)!).map((a: any) => (a.id === "x1" ? { ...a, pr: false } : a));
    store.setItem(APPTS_KEY, JSON.stringify(list));
    expect(proposeExtraDays(tr, store as any, { now: () => 3 })[0].status).toBe("exists");
    // ciclul următor folosește ora și durata zilei 1, nu ale vizitei din ziua 8
    const next = proposeNextCycle({ patient: { ...patient, nextCycleDate: "2026-12-28" }, regimen: tr.regimen }, store as any, { newId: () => "n1", now: () => 4 });
    expect(next.status === "ok" && [next.appt.dur, next.appt.ti, next.appt.cn]).toEqual([240, "09:30", 3]);
  });
  it("fișele: a zilei 8 nu o înlocuiește pe a zilei 1; programarea zilei 8 primește fișa zilei 8", () => {
    const base = { patient: { fullName: "Popescu Ion", cnp: "1960515400004", cycleNumber: 2 }, regimen: { id: "r", name: "R" }, calculatedDrugs: [{ name: "Cetuximab", finalDose: 495 }] };
    const s1 = buildSheetRecord(base, undefined, 100);
    const s8 = buildSheetRecord({ ...base, day: 8 }, undefined, 99);
    expect(s8.day).toBe(8);
    expect("day" in s1).toBe(false);
    const list = upsertSheet(upsertSheet([], s8), s1);
    expect(list).toHaveLength(2);
    expect(matchSheet(list, { id: "a", cod: "Popescu Ion", cn: 2, pid: "r", prot: "" })?.id).toBe(s1.id);
    expect(matchSheet(list, { id: "b", cod: "Popescu Ion", cn: 2, pid: "r", prot: "", zi: 8 })?.id).toBe(s8.id);
  });
});

describe("Amivantamab + carboplatin + pemetrexed după PAPILLON (06.12.2026)", () => {
  const t = REG.get("esmo-lung-001")!;
  // ordinea din RCP: pemetrexed, carboplatin, apoi amivantamab (ultimul)
  const A = t.drugs.length - 1;
  it("amivantamab se administrează ultimul", () => {
    expect(t.drugs.map((d) => d.name)).toEqual(["Pemetrexed", "Carboplatin", "Amivantamab"]);
  });
  const ami = (variant: string) => {
    const j = t.drugs[A].variants!.findIndex((v) => v.id === variant);
    return calculateRegimen(t, PT, { [variantKey(t.id, A)]: j }, 1)[A];
  };
  it("fără variantă aleasă: nicio doză (alegerea e obligatorie)", () => {
    expect(calculateRegimen(t, PT, {}, 1)[A].pendingChoice).toBeTruthy();
  });
  it("ciclul 1: 350 mg în ziua 1, restul în ziua 2 (fișă separată), zilele 8 și 15; doză fixă în mg", () => {
    const c1 = ami("c1-u80");
    expect([c1.calculatedDose, c1.finalDose]).toEqual([350, 350]);
    expect(c1.extraAdministrations!.map((x) => [x.day, x.calculatedDose, x.duration])).toEqual([
      [2, 1050, "340 min"],
      [8, 1400, "230 min"],
      [15, 1400, "175 min"],
    ]);
    expect(c1.drug.administrationDuration).toBe("240 min");
    const c1o = ami("c1-o80");
    expect(c1o.extraAdministrations!.map((x) => [x.day, x.calculatedDose, x.duration])).toEqual([
      [2, 1400, "360 min"],
      [8, 1750, "230 min"],
      [15, 1750, "175 min"],
    ]);
  });
  it("ciclul 2 și întreținerea: doar ziua 1, 2 ore", () => {
    expect([ami("c2-u80").finalDose, ami("c2-u80").extraAdministrations, ami("c2-u80").drug.administrationDuration]).toEqual([1400, undefined, "120 min"]);
    expect([ami("c3-u80").finalDose, ami("c3-o80").finalDose]).toEqual([1750, 2100]);
  });
  it("avertisment când varianta nu se potrivește cu greutatea (prag 80 kg inclus) sau ciclul", () => {
    const at = (variant: string, weight: number, cycle: number) => {
      const j = t.drugs[A].variants!.findIndex((v) => v.id === variant);
      return calculateRegimen(t, { ...PT, weight }, { [variantKey(t.id, A)]: j }, cycle)[A].variantWarning;
    };
    expect(at("c1-u80", 79.9, 1)).toBeUndefined();
    expect(at("c1-u80", 80, 1)).toMatch(/80 kg/);
    expect(at("c1-o80", 79, 1)).toMatch(/sub 80 kg/);
    expect(at("c1-u80", 70, 3)).toMatch(/ciclul 3/);
    expect(at("c1-u80", 70, 2)).toMatch(/ciclul 2 este după ciclul 1/);
    expect(at("c2-u80", 70, 2)).toBeUndefined();
    expect(at("c3-u80", 70, 2)).toMatch(/ciclul 2/);
    expect(at("c3-u80", 70, 7)).toBeUndefined();
  });
  it("fișa cere confirmare la variantă nepotrivită", () => {
    const j = t.drugs[A].variants!.findIndex((v) => v.id === "c1-u80");
    const msgs: string[] = [];
    const r = gen("esmo-lung-001", { [variantKey(t.id, A)]: j }, null, (m) => (msgs.push(m), false));
    expect(r.ok).toBe(false);
    expect(msgs[0]).toMatch(/Varianta aleasă nu se potrivește/);
  });
  it("cetuximab rămâne pe m²", () => {
    const c = REG.get("gi-colorectal-008")!;
    const i = c.drugs.findIndex((d) => d.name === "Cetuximab");
    const x = calculateRegimen(c, PT, { [variantKey(c.id, i)]: 0, [choiceKey(c.id, i)]: 250 }, 2)[i];
    expect(x.extraAdministrations![0].calculatedDose).toBe(Math.round(250 * 1.98 * 10) / 10);
  });
});
