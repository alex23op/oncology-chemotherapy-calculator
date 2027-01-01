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
import { SOLVENT_RULES, SOLVENT_VOLUMES, defaultSolvent, defaultVolume, isLongInfusion, lineSolvent, lowConcentration, needsSolvent, previousSolvents, solventIssue, withSolvent, type SolventChoices } from "../solvent";
import type { Drug, DrugCalculation } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const reg = (id: string) => all.find((r) => r.id === id)!;
const drugsOf = (r: (typeof all)[number]): Drug[] => [...r.drugs, ...(r.phases || []).flatMap((p) => p.drugs || [])];
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
};
const PT = { fullName: "Popescu Ion", cnp: "1960515400004", treatmentDate: "2026-12-01", weight: "80", height: "180", age: "50", creatinine: "1" };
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
  it("volumul neales apare „___ mL”, iar fișa se generează fără întrebare despre volum", () => {
    const asked: string[] = [];
    // doxorubicina nu are volum în documentul de referință
    expect(cells(ok(sheet("ac-t-neoadj", 1, undefined, (m) => (asked.push(m), true))))).toEqual(["NaCl 0,9% ___ mL", "NaCl 0,9% 500 mL"]);
    expect(cells(ok(sheet(FOLFOX, 1, undefined, (m) => (asked.push(m), true))))).toEqual(["Glucoză 5% 500 mL", "Glucoză 5% 250 mL", "Bolus", "Pompă elastomerică"]);
    expect(asked.filter((m) => !/^Nu e aleasă nicio premedicație/.test(m))).toEqual([]);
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
    expect(loadSheets(st)[0].drugs.map((d) => pharmacyDrug(d).solvent)).toEqual(["Glucoză 5% 500 mL", "Glucoză 5% 250 mL", "Bolus", "Pompă elastomerică"]);
    // fișele vechi, fără volum, rămân cum erau
    expect(solventCell({ solvent: "D5W" })).toBe("Glucoză 5%");
  });
});

describe("volumele din documentul de referință (confirmate la 30.12.2026)", () => {
  const v = (name: string, dosage: string, unit: string, dose = 100) => defaultVolume({ name, dosage, unit } as Drug, dose);
  it("treptele după doza din schemă", () => {
    expect([v("Carboplatin", "AUC5", "AUC"), v("Carboplatin", "AUC4", "AUC"), v("Carboplatin", "AUC2", "AUC"), v("Carboplatin", "AUC1.5", "AUC"), v("Carboplatin", "70", "mg/m²/day")]).toEqual([500, 500, 500, 250, 250]); // AUC 2: 500 mL (01.01.2027)
    expect([v("Cisplatin", "20", "mg/m²/day"), v("Cisplatin", "25", "mg/m²"), v("Cisplatin", "40", "mg/m²"), v("Cisplatin", "75", "mg/m²")]).toEqual([500, 500, 1000, 1000]);
    expect([v("Paclitaxel", "80", "mg/m²"), v("Paclitaxel", "175", "mg/m²")]).toEqual([250, 500]);
  });
  it("treptele după doza finală", () => {
    expect([v("Docetaxel", "75", "mg/m²", 90), v("Docetaxel", "75", "mg/m²", 190), v("Docetaxel", "75", "mg/m²", 191)]).toEqual([500, 500, 500]); // 01.01.2027
    expect([v("Etoposide", "100", "mg/m²/day", 199), v("Etoposide", "100", "mg/m²/day", 200)]).toEqual([500, 1000]);
    expect([v("Pegylated Liposomal Doxorubicin", "30", "mg/m²", 89.9), v("Pegylated Liposomal Doxorubicin", "30", "mg/m²", 90), v("Pegylated Liposomal Doxorubicin", "30", "mg/m²", 90.1)]).toEqual([250, 500, 500]); // B-08
    expect(defaultVolume({ name: "Etoposide", dosage: "100", unit: "mg/m²/day" } as Drug)).toBeUndefined();
  });
  it("alegerea medicului trece înaintea lor", () => {
    expect(lineSolvent({ drug: { name: "Docetaxel", dosage: "75", unit: "mg/m²" }, finalDose: 150, selectedVolume: 1000, volumeChosen: true })).toMatchObject({ volume: 1000 });
    expect(lineSolvent({ drug: { name: "Docetaxel", dosage: "75", unit: "mg/m²" }, finalDose: 150, selectedVolume: 0, volumeChosen: true }).pending).toBe(true);
  });
  it("fiecare volum e în lista de ales", () => {
    for (const d of all.flatMap(drugsOf).filter(needsSolvent)) {
      const x = defaultVolume(d, 150);
      if (x !== undefined) expect(SOLVENT_VOLUMES).toContain(x);
    }
  });
  it("cisplatina la 1000 mL durează 2 ore, în toate schemele", () => {
    const c = all.flatMap((r) => drugsOf(r).map((d) => ({ r, d }))).filter((x) => x.d.name === "Cisplatin" && defaultVolume(x.d, 100) === 1000);
    expect(c.length).toBeGreaterThan(20);
    for (const { r, d } of c) expect([r.id, d.administrationDuration]).toEqual([r.id, expect.stringMatching(/^2 (h|ore)$/)]);
  });
  it("nab-paclitaxel: volum liber (nu se diluează), cu mențiunea spălării liniei", () => {
    for (const d of all.flatMap(drugsOf).filter((x) => x.name === "nab-Paclitaxel")) expect([defaultVolume(d, 200), d.notes]).toEqual([undefined, "După administrare: spălarea liniei venoase cu NaCl 0,9% 250 mL"]);
  });
});

describe("o singură sursă pentru volum (B-07, 01.01.2027)", () => {
  it("volumele confirmate de medic", () => {
    const v = (name: string, dosage: string, unit: string, dose: number) => defaultVolume({ name, dosage, unit } as Drug, dose);
    expect([
      v("Cyclophosphamide", "600", "mg/m²", 1100), v("Paclitaxel", "80", "mg/m²", 148), v("Docetaxel", "75", "mg/m²", 138), v("Etoposide", "100", "mg/m²/day", 185),
      v("Cisplatin", "20", "mg/m²/day", 37), v("Cisplatin", "25", "mg/m²", 46), v("Cisplatin", "40", "mg/m²", 74), v("Cisplatin", "80", "mg/m²", 148),
      v("Irinotecan", "165", "mg/m²", 305), v("Ipilimumab", "1", "mg/kg", 70), v("Carboplatin", "AUC2", "AUC", 200), v("Oxaliplatin", "85", "mg/m²", 90),
    ]).toEqual([500, 250, 500, 500, 500, 500, 1000, 1000, 500, 100, 500, 500]);
  });
  it("nicio notă de pe fișă nu dă alt volum decât cel tipărit", () => {
    const rows: string[] = [];
    for (const r of all) for (const d of drugsOf(r).filter(needsSolvent)) {
      const note = String(d.notes ?? "").replace(/spălarea liniei[^.;]*/i, "");
      if (/\d\s*mL/.test(note)) rows.push(`${d.name}: ${note}`);
    }
    // singura notă cu volume: aceeași regulă ca în tabel (89.9 / 90 / 90.1, mai sus)
    expect([...new Set(rows)]).toEqual(["Pegylated Liposomal Doxorubicin: 250 mL sub 90 mg, 500 mL de la 90 mg. Prima administrare: cel mult 1 mg/min"]);
  });
  it("concentrația sub minimul din RCP: doar avertisment", () => {
    expect(lowConcentration("Topotecan", 2.8, 250)).toBe("Concentrație 11.2 µg/mL în 250 mL, sub intervalul din RCP: 25–50 µg/mL (RCP topotecan, pct. 6.6).");
    expect(lowConcentration("Ipilimumab", 70, 100)).toMatch(/^Concentrație 0\.7 mg\/mL în 100 mL, sub intervalul din RCP: 1–4 mg\/mL/);
    expect(lowConcentration("Oxaliplatin", 99.9, 500)).toMatch(/^Concentrație 0\.19 mg\/mL în 500 mL/); // nu „0.2”
    expect([lowConcentration("Oxaliplatin", 100, 500), lowConcentration("Ipilimumab", 100, 100), lowConcentration("Topotecan", 2.5, 100), lowConcentration("Topotecan", 2.8, 0), lowConcentration("Topotecan", 2.8, undefined), lowConcentration("Cisplatin", 1, 1000), lowConcentration("toString", 1, 1000)]).toEqual([null, null, null, null, null, null, null]);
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
    expect(previousSolvents(sheets, { ...PT, cnp: "2851231120002" }, reg(FOLFOX))).toEqual({ solvents: {}, volumes: {} });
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
