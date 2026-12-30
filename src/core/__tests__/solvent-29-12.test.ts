// Solventul și volumul la „Calcul doze” (deciziile medicului din 29.12.2026).
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";
import { applyPhase } from "../phases";
import { generateSheet, sheetBasisChanged } from "../doseStep";
import { createSheetSaver, loadSheets } from "../sheets";
import { sheetViews, solventCell } from "../sheetView";
import { offDays } from "../offDays";
import { pharmacyDrug } from "../../scheduler/sheets";
import { SOLVENT_RULES, SOLVENT_VOLUMES, defaultSolvent, defaultVolume, isLongInfusion, lineSolvent, needsSolvent, previousSolvents, solventIssue, withSolvent, type SolventChoices } from "../solvent";
import type { Drug, DrugCalculation } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const reg = (id: string) => all.find((r) => r.id === id)!;
const drugsOf = (r: (typeof all)[number]): Drug[] => [...r.drugs, ...(r.phases || []).flatMap((p) => p.drugs || [])];
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
const PT = { fullName: "Popescu Ion", cnp: "1960515400012", treatmentDate: "2026-12-01", weight: "80", height: "180", age: "50" };
function sheet(id: string, cycle: number, c: SolventChoices = { solvents: {}, volumes: {} }, confirm: (m: string) => boolean = () => true) {
  const regimen = applyPhase(reg(id), cycle);
  const lines = calculateRegimen(regimen, { bsa: 2, weight: 80, age: 50, crcl: 100 }, {}, cycle);
  const shown = lines.map((q, k) => withSolvent(q as DrugCalculation & { drug: Drug }, k, c));
  return generateSheet({ patient: { ...PT, cycleNumber: cycle }, computed: lines, shown, stale: false, regimen, bsa: 2, weight: 80, crcl: 100, age: 50, height: 180, sex: "male", supportiveData: null, confirm });
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ok = (r: ReturnType<typeof sheet>): any => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.sheet;
};
const cells = (s: unknown) => sheetViews(s as never)[0].drugs.map((d) => d.solvent);
const FOLFOX = "gi-colorectal-003";

describe("valorile precompletate", () => {
  it("5-FU: orice perfuzie de cel puțin 22 h pe pompă, restul bolus", () => {
    const seen = new Set<string>();
    for (const r of all)
      for (const d of drugsOf(r).filter((x) => x.name === "5-Fluorouracil")) {
        const t = String(d.administrationDuration);
        seen.add(t);
        const hours = Number(/(\d+)\s*h/.exec(t)?.[1] || 0);
        expect([r.id, t, defaultSolvent(d)]).toEqual([r.id, t, hours >= 22 ? "pump" : "bolus"]);
      }
    expect(seen.size).toBeGreaterThan(8);
    expect(isLongInfusion("4 h") || isLongInfusion("60 minutes")).toBe(false);
  });
  it("nicio schemă nu mai scrie „infuzor”; pompa de 46–48 h nu cere vizite în zilele 2–3", () => {
    expect(JSON.stringify(all)).not.toMatch(/infuzor/i);
    const d = reg(FOLFOX).drugs[3];
    expect(d.administrationDuration).toBe("46 h (doza totală, pompă elastomerică)");
    expect(offDays([d], "2026-12-04")).toEqual([]); // vineri
    expect(offDays([{ ...d, administrationDuration: "46 h (doza totală, infuzor)" }], "2026-12-04")).toEqual([]);
  });
  it("tipul rămâne cel de până acum: glucoză la oxaliplatină și carboplatină", () => {
    for (const r of all) for (const d of drugsOf(r)) if (/^(Oxaliplatin|Carboplatin|Trastuzumab deruxtecan)$/.test(d.name)) expect([r.id, defaultSolvent(d)]).toEqual([r.id, "d5w"]);
  });
  it("volumul doar când e clar în schemă", () => {
    expect(defaultVolume({ dilution: "500 mL Glu 5%" })).toBe(500);
    expect(defaultVolume({ dilution: "250-500 mL D5W", availableVolumes: [250, 500] })).toBeUndefined();
    expect(defaultVolume({ dilution: "Normal saline 50-100mL" })).toBeUndefined();
    expect(defaultVolume({ availableVolumes: [500] })).toBe(500);
    expect(defaultVolume({ availableVolumes: [250, 500] })).toBeUndefined();
    expect(defaultVolume({ dilution: "Glucoză 5% 100 mL (fără NaCl)" })).toBe(100);
    expect(defaultVolume({})).toBeUndefined();
    for (const r of all) for (const d of drugsOf(r)) {
      const v = defaultVolume(d);
      if (v && needsSolvent(d) && lineSolvent({ drug: d }).volume) expect([r.id, d.name, SOLVENT_VOLUMES.includes(v)]).toEqual([r.id, d.name, true]);
    }
  });
});

describe("fișa", () => {
  it("volumul neales apare „___ mL”, iar fișa se generează fără întrebare", () => {
    const asked: string[] = [];
    const s = ok(sheet(FOLFOX, 1, undefined, (m) => (asked.push(m), true)));
    expect(cells(s)).toEqual(["Glucoză 5% ___ mL", "Glucoză 5% ___ mL", "Bolus", "Pompă elastomerică"]);
    expect(asked).toEqual([]);
  });
  it("alegerile medicului, și înapoi la „neales”", () => {
    expect(cells(ok(sheet(FOLFOX, 1, { solvents: { 1: "d5w", 3: "ns" }, volumes: { 0: 500, 1: 250, 3: 1000 } })))).toEqual(["Glucoză 5% 500 mL", "Glucoză 5% 250 mL", "Bolus", "NaCl 0,9% 1000 mL"]);
    expect(cells(ok(sheet("ac-t-neoadj", 1, { solvents: {}, volumes: { 1: 0 } })))[1]).toBe("NaCl 0,9% ___ mL");
    expect(cells(ok(sheet(FOLFOX, 1, { solvents: { 0: "none" }, volumes: { 0: 500 } })))[0]).toBe("fără solvent");
  });
  it("zilele 8/15 au solventul și volumul din ziua 1", () => {
    const s = ok(sheet("00696a", 1, { solvents: {}, volumes: { 0: 250 } }));
    for (const v of sheetViews(s).slice(1)) for (const d of v.drugs.filter((x) => x.name === "Paclitaxel")) expect(d.solvent).toBe("NaCl 0,9% 250 mL");
  });
  it("oral, i.m., s.c.: fără solvent", () => {
    expect(needsSolvent({ route: "PO" }) || needsSolvent({ route: "SC" }) || needsSolvent({ route: "IM" })).toBe(false);
    expect(withSolvent({ drug: { name: "X", route: "PO" } as Drug }, 0, { solvents: { 0: "ns" }, volumes: { 0: 100 } })).toEqual({ drug: { name: "X", route: "PO" } });
  });
  it("fișa salvată și lista pentru farmacie", () => {
    const st = mem();
    createSheetSaver()(ok(sheet(FOLFOX, 1, { solvents: {}, volumes: { 0: 500 } })), undefined, st);
    expect(loadSheets(st)[0].drugs.map((d) => pharmacyDrug(d).solvent)).toEqual(["Glucoză 5% 500 mL", "Glucoză 5% ___ mL", "Bolus", "Pompă elastomerică"]);
    // fișele vechi, fără volum, rămân cum erau
    expect(solventCell({ solvent: "D5W" })).toBe("Glucoză 5%");
  });
});

describe("propunerea la ciclurile următoare", () => {
  it("doar ce a ales medicul, la același pacient și aceeași schemă", () => {
    const st = mem();
    createSheetSaver()(ok(sheet(FOLFOX, 1, { solvents: { 3: "ns" }, volumes: { 0: 500, 3: 1000 } })), undefined, st, 1);
    const sheets = loadSheets(st);
    const p = previousSolvents(sheets, PT, reg(FOLFOX));
    expect(p).toMatchObject({ solvents: { 0: "d5w", 3: "ns" }, volumes: { 0: 500, 3: 1000 }, from: { cycle: 1 } });
    expect(p.solvents[1]).toBeUndefined();
    // ciclul 2 pornește cu ele, iar ciclul 3 le ia de pe fișa ciclului 2
    createSheetSaver()(ok(sheet(FOLFOX, 2, p)), undefined, st, 2);
    expect(previousSolvents(loadSheets(st), PT, reg(FOLFOX))).toMatchObject({ volumes: { 0: 500, 3: 1000 }, from: { cycle: 2 } });
    expect(previousSolvents(sheets, { ...PT, fullName: "Alt Om" }, reg(FOLFOX))).toEqual({ solvents: {}, volumes: {} });
    expect(previousSolvents(sheets, { ...PT, cnp: "2851231123454" }, reg(FOLFOX))).toEqual({ solvents: {}, volumes: {} });
    expect(previousSolvents(sheets, PT, reg("gi-colorectal-005"))).toEqual({ solvents: {}, volumes: {} });
  });
  it("cele două linii de 5-FU nu se confundă", () => {
    const st = mem();
    createSheetSaver()(ok(sheet(FOLFOX, 1, { solvents: { 2: "ns" }, volumes: { 2: 100 } })), undefined, st, 1);
    expect(previousSolvents(loadSheets(st), PT, reg(FOLFOX))).toMatchObject({ solvents: { 2: "ns" }, volumes: { 2: 100 } });
    expect(Object.keys(previousSolvents(loadSheets(st), PT, reg(FOLFOX)).solvents)).toEqual(["2"]);
  });
  it("ciclul schimbat după generare, cu aceleași volume: fișa rămâne valabilă", () => {
    const base = (key: string, work: object) => JSON.stringify({ inputs: "a", creatinine: 1, key, work: { choices: {}, saved: null, volumes: {}, omitted: {}, ...work } });
    expect(sheetBasisChanged(base("p|r|1", { saved: [1], volumes: { 0: 500 } }), base("p|r|2", { volumes: { 0: 500 } }))).toBe(false);
    expect(sheetBasisChanged(base("p|r|1", { volumes: { 0: 500 } }), base("p|r|2", { volumes: { 0: 250 } }))).toBe(true);
    expect(sheetBasisChanged(base("p|r|1", { solvents: { 0: "ns" } }), base("p|r|1", { solvents: { 0: "d5w" } }))).toBe(true);
  });
});

describe("solvent nepotrivit", () => {
  it("regulile numesc medicamente din scheme și nu contrazic solventul implicit", () => {
    const names = new Set(all.flatMap(drugsOf).map((d) => d.name));
    for (const [n, r] of Object.entries(SOLVENT_RULES.drugs)) {
      expect(names.has(n)).toBe(true);
      for (const d of all.flatMap(drugsOf).filter((x) => x.name === n && needsSolvent(x))) expect([n, r.not.includes(defaultSolvent(d))]).toEqual([n, false]);
    }
  });
  it("cu regulile active: avertisment și confirmare, fără blocare", () => {
    expect(SOLVENT_RULES.active).toBe(true);
    expect(solventIssue({ name: "Oxaliplatin" }, "ns")).toMatch(/NaCl 0,9%/);
    expect(solventIssue({ name: "Oxaliplatin" }, "d5w")).toBeNull();
    const asked: string[] = [];
    const c: SolventChoices = { solvents: { 0: "ns" }, volumes: { 0: 500 } };
    expect(sheet(FOLFOX, 1, c, (m) => (asked.push(m), false))).toMatchObject({ ok: false, cancelled: true });
    expect(asked).toHaveLength(1);
    expect(sheet(FOLFOX, 1, c).ok).toBe(true);
  });
  it("solvenții impliciți ai tuturor schemelor nu dau avertismente", () => {
    for (const d of all.flatMap(drugsOf).filter(needsSolvent)) expect([d.name, solventIssue(d, defaultSolvent(d))]).toEqual([d.name, null]);
  });
  it("lurbinectedina doar în NaCl; leucovorin implicit NaCl, glucoza permisă (30.12.2026)", () => {
    for (const id of ["nccn-sclc-2l-002", "lung-lurbinectedin-atezolizumab-maint"]) {
      const d = drugsOf(reg(id)).find((x) => x.name === "Lurbinectedin")!;
      expect([defaultSolvent(d), defaultVolume(d), d.dilution]).toEqual(["ns", 500, "500 mL NaCl"]);
    }
    expect(solventIssue({ name: "Lurbinectedin" }, "d5w")).toMatch(/doar NaCl/);
    for (const id of ["gi-colorectal-folfoxiri", "gi-colorectal-folfoxiri-bev"]) {
      const d = drugsOf(reg(id)).find((x) => x.name === "Leucovorin")!;
      expect([defaultSolvent(d), defaultVolume(d)]).toEqual(["ns", 250]);
      expect(solventIssue(d, "ns")).toBeNull();
    }
    expect(solventIssue({ name: "Leucovorin" }, "d5w")).toBeNull();
  });
  it("FOLFOX și FLOT: leucovorin în glucoză 5%, cu mențiune; NaCl dă avertisment. FOLFIRINOX și FOLFOXIRI rămân pe NaCl", () => {
    const lv = all.flatMap((r) => (r.drugs.some((d) => d.name === "Oxaliplatin") ? r.drugs.filter((d) => d.name === "Leucovorin").map((d) => ({ r, d })) : []));
    const folfox = lv.filter((x) => /FOLFOX(?!IRI)|FLOT/.test(x.r.name));
    expect(folfox).toHaveLength(13);
    for (const { r, d } of folfox) {
      expect([r.id, defaultSolvent(d), d.notes]).toEqual([r.id, "d5w", "În glucoză 5%, odată cu oxaliplatina (conector Y)"]);
      expect(solventIssue(d, "ns")).toMatch(/conector Y/);
      expect(solventIssue(d, "d5w")).toBeNull();
    }
    for (const id of ["gi-colorectal-folfoxiri", "gi-colorectal-folfoxiri-bev"])
      expect(lv.find((x) => x.r.id === id)!.d.notes).toBe("În paralel cu irinotecanul; cu oxaliplatina doar în glucoză 5%");
    // medicul poate schimba oricând: alegerea lui trece înaintea celei precompletate
    for (const { d } of lv) for (const solventChoice of ["ns", "d5w"] as const) expect(lineSolvent({ drug: d, solventChoice }).id).toBe(solventChoice);
    for (const { r, d } of lv.filter((x) => !folfox.includes(x))) expect([r.id, defaultSolvent(d), solventIssue(d, "ns")]).toEqual([r.id, "ns", null]);
  });
});
