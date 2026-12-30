// Release 2 al verificării schemelor (09.12.2026): fazele, fișele zilelor 8/15 pentru medicamentele
// obișnuite, medicamentele doar din ziua 8, omiterea pe zi, ipilimumab la două cicluri, schemele
// ascunse și cele noi.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES, withOriginalLimits } from "../data";
import { calculateRegimen, limitAlert, possibleExtraDays } from "../dose";
import { generateSheet, regimenWorkId, storedWorkFor } from "../doseStep";
import { applyPhase, phaseForCycle, phaseIntervalDays, phaseLine } from "../phases";
import { sheetAmounts, cumulativeFor } from "../cumulative";
import { sheetViews } from "../sheetView";
import { cycleIntervalDays } from "../catalog";
import type { Drug, Regimen } from "../types";

const REG = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));
const reg = (id: string) => REG.get(id)! as Regimen;
const patient = { fullName: "Popescu Ion", cnp: "1960515400012", weight: "80", height: "178", age: "60", creatinine: "1", sex: "male", cycleNumber: 1, treatmentDate: "2026-12-09" };
const PT = { bsa: 2, weight: 80, age: 60, crcl: 100 };
const gen = (t: Regimen, shown: any[], cycle = 1) =>
  generateSheet({
    patient: { ...patient, cycleNumber: cycle },
    computed: shown,
    shown,
    stale: false,
    regimen: t,
    bsa: 2,
    weight: 80,
    crcl: 100,
    age: "60",
    height: "178",
    sex: "male",
    supportiveData: null,
    confirm: () => true,
  }) as any;
const names = (t: { drugs: Drug[] }) => t.drugs.map((d) => d.name);

describe("fazele", () => {
  it("AC-T: ciclurile 1–4 AC, 5–8 paclitaxel; după ultima fază rămâne ultima", () => {
    const r = reg("ac-t-neoadj");
    expect(names(applyPhase(r, 1))).toEqual(["Doxorubicin", "Cyclophosphamide"]);
    expect(names(applyPhase(r, 4))).toEqual(["Doxorubicin", "Cyclophosphamide"]);
    expect(names(applyPhase(r, 5))).toEqual(["Paclitaxel"]);
    expect(names(applyPhase(r, 9))).toEqual(["Paclitaxel"]);
    expect(applyPhase(r, 5).phase).toMatchObject({ id: "t", index: 2, count: 2, fromCycle: 5, toCycle: 8 });
    expect(applyPhase(r, 5).id).toBe("ac-t-neoadj");
    expect(names(applyPhase(reg("dose-dense-ac-t-adj"), 6))).toEqual(["Paclitaxel", "Pegfilgrastim"]);
  });
  it("faza aleasă de medic are prioritate și e marcată", () => {
    const r = applyPhase(reg("ac-t-neoadj"), 5, "ac");
    expect(names(r)).toEqual(["Doxorubicin", "Cyclophosphamide"]);
    expect(r.phase?.manual).toBe(true);
    expect(applyPhase(reg("ac-t-neoadj"), 5, "t").phase?.manual).toBeUndefined();
    expect(names(applyPhase(reg("ac-t-neoadj"), 5, "necunoscută"))).toEqual(["Paclitaxel"]);
  });
  it("întreținerea are ritmul și dozele ei", () => {
    const d = applyPhase(reg("nccn-sclc-ext-002"), 5);
    expect(names(d)).toEqual(["Durvalumab"]);
    expect(cycleIntervalDays(d)).toBe(28);
    expect(cycleIntervalDays(applyPhase(reg("nccn-sclc-ext-002"), 4))).toBe(21);
    // intervalul se trimite programatorului doar când faza are ritmul ei
    expect(phaseIntervalDays(d)).toBe(28);
    expect(phaseIntervalDays(applyPhase(reg("nccn-sclc-ext-002"), 4))).toBeNull();
    expect(phaseIntervalDays(applyPhase(reg("ac-t-neoadj"), 5))).toBeNull();
    const e = applyPhase(reg("nccn-endometrial-001"), 7);
    expect(e.drugs[0]).toMatchObject({ name: "Dostarlimab", dosage: "1000" });
    expect(cycleIntervalDays(e)).toBe(42);
    expect(applyPhase(reg("nccn-endometrial-002"), 7).drugs[0]).toMatchObject({ name: "Pembrolizumab", dosage: "400" });
    expect(applyPhase(reg("gi-colorectal-033"), 5).drugs[0]).toMatchObject({ name: "Nivolumab", dosage: "480" });
    expect(names(applyPhase(reg("nccn-lung-neo-002"), 5))).toEqual(["Pembrolizumab"]);
    expect(names(applyPhase(reg("gi-007"), 7))).toEqual(["Pembrolizumab", "5-Fluorouracil"]);
    expect(names(applyPhase(reg("nccn-cervical-001"), 7))).toEqual(["Pembrolizumab", "Bevacizumab"]);
    // cetuximab de întreținere: 250 mg/m² săptămânal, fără încărcare
    const c = applyPhase(reg("00418a"), 7);
    expect(c.drugs[0]).toMatchObject({ name: "Cetuximab", dosage: "250", extraDays: [8, 15] });
  });
  it("faza pe fișă și cheia dozelor salvate", () => {
    const t = applyPhase(reg("ac-t-neoadj"), 5);
    expect(phaseLine(t.phase)).toBe("Faza 2 din 2: Paclitaxel (ciclurile 5–8)");
    expect(regimenWorkId(t)).toBe("ac-t-neoadj#t");
    expect(regimenWorkId(reg("tc-adj"))).toBe("tc-adj");
    const X = calculateRegimen(t, PT, {}, 5);
    const r = gen(t, X, 5);
    expect(r.ok).toBe(true);
    expect(sheetViews(r.sheet)[0].regimenLine).toBe("AC-T · Faza 2 din 2: Paclitaxel (ciclurile 5–8)");
  });
  it("dozele salvate înainte de faze: păstrate în faza 1 doar pentru medicamentele fazei", () => {
    const line = (name: string) => ({ drug: { name }, finalDose: 1 });
    const w = { key: "p|ac-t-neoadj|3", saved: [line("Doxorubicin"), line("Cyclophosphamide"), line("Paclitaxel")] };
    const ok = storedWorkFor(w, "p|ac-t-neoadj#ac|3", "p|ac-t-neoadj|3", ["Doxorubicin", "Cyclophosphamide"]);
    expect(ok?.saved?.map((x) => x.drug.name)).toEqual(["Doxorubicin", "Cyclophosphamide"]);
    expect(storedWorkFor(w, "p|ac-t-neoadj#t|3", "p|ac-t-neoadj|3", ["Paclitaxel"])).toBeUndefined();
    expect(storedWorkFor(w, "p|tc-adj|3", "p|tc-adj|3", ["Docetaxel"])).toBeUndefined();
    expect(storedWorkFor({ ...w, key: "p|x|1" }, "p|x|1", "p|x|1", [])).toBeDefined();
  });
  it("fără faze, schema neschimbată", () => {
    expect(applyPhase(reg("tc-adj"), 3)).toBe(reg("tc-adj"));
    expect(phaseForCycle(reg("tc-adj"), 3)).toBeNull();
  });
});

describe("fișele zilelor 8/15 pentru medicamentele obișnuite", () => {
  it("gemcitabină + carboplatină AUC 2 în zilele 1 și 8: aceeași doză Calvert în ziua 8", () => {
    const t = reg("gemcitabine-carboplatin-met");
    expect(possibleExtraDays(t)).toEqual([8]);
    const X = calculateRegimen(t, PT, {}, 1);
    const carbo = X.find((q) => q.drug.name === "Carboplatin")!;
    expect(carbo.finalDose).toBe(250);
    expect(carbo.extraAdministrations).toEqual([{ day: 8, dosage: 2, calculatedDose: 250, finalDose: 250 }]);
    const gem = X.find((q) => q.drug.name === "Gemcitabine")!;
    expect(gem.extraAdministrations?.[0]).toMatchObject({ day: 8, calculatedDose: 2000 });
    const r = gen(t, X);
    expect(r.sheet.extraSheets.map((x: any) => [x.day, x.calculatedDrugs.map((d: any) => [d.name, d.finalDose])])).toEqual([
      [8, [["Gemcitabine", 2000], ["Carboplatin", 250]]],
    ]);
    // pe fișa zilei 8, carboplatina apare ca în ziua 1 (AUC 2, 250 mg)
    const v = sheetViews(r.sheet);
    expect(JSON.stringify(v[1].drugs.find((d: any) => JSON.stringify(d).includes("Carboplat")))).toBe(JSON.stringify(v[0].drugs.find((d: any) => JSON.stringify(d).includes("Carboplat"))).replace("Ziua 1", "Ziua 8").replace("Zilele 1, 8", "Ziua 8"));
  });
  it("cisplatina în zilele 1 și 8 (gi-014): limita pe ciclu numără ambele zile", () => {
    const d = reg("gi-014").drugs.find((x) => x.name === "Cisplatin") as Drug;
    expect(limitAlert(d, 100, PT)).toBeNull();
    expect(limitAlert(d, 102, PT)?.warning).toMatch(/2 administrări/);
    const same = { ...d, day: "Day 1" };
    expect(limitAlert(same, 102, PT)?.warning).toMatch(/2 administrări/);
  });
  it("bleomicina din BEP: zilele 8 și 15 pe fișe separate; la doza cumulativă fișa zilei 1 numără 3 administrări", () => {
    const t = reg("gu-101");
    const X = calculateRegimen(t, PT, {}, 1);
    const r = gen(t, X);
    expect(r.sheet.extraSheets.map((x: any) => [x.day, x.calculatedDrugs.map((d: any) => [d.name, d.finalDose])])).toEqual([
      [8, [["Bleomycin", 30]]],
      [15, [["Bleomycin", 30]]],
    ]);
    expect(sheetAmounts({ drugs: [{ name: "Bleomycin", dose: 30, unit: "units", day: "Days 1, 8, 15" }], bsa: 2 } as any).amounts).toEqual({ Bleomycin: 90 });
  });
  it("vizitele zilelor 8/15 nu se adună separat la doza cumulativă", () => {
    const sheet = (id: string, day: number, dose: number) => ({ id, savedAt: 1, fullName: "Popescu Ion", cnp: "1960515400012", regimenId: "gu-101", regimenName: "BEP", cycle: 1, day, bsa: 2, apptId: id, drugs: [{ name: "Bleomycin", dose, unit: "units", day: day === 1 ? "Days 1, 8, 15" : `Day ${day}` }] });
    const appt = (id: string, zi: number) => ({ id, cod: "Popescu Ion", tip: "Cură", st: "efectuat", cn: 1, pid: "gu-101", zi, da: "2026-12-01" });
    const ctx = { appts: [appt("a1", 1), appt("a8", 8), appt("a15", 15)], sheets: [sheet("a1", 1, 30), sheet("a8", 8, 30), sheet("a15", 15, 30)], limits: {}, prior: {}, patientCnps: {} } as any;
    const c = cumulativeFor(ctx, "Popescu Ion", { cnp: "1960515400012" }) as any;
    expect(c.rows.map((r: any) => [r.key, r.done])).toEqual([["Bleomycin", 90]]);
    expect(c.missingSheets).toBe(0);
  });
});

describe("medicamentele doar din ziua 8 (EMA-CO, EMA/EP)", () => {
  it("CO nu e pe fișa zilei 1; e pe fișa zilei 8; ciclu de 14 zile", () => {
    const t = reg("nccn-gtn-002");
    expect(cycleIntervalDays(t)).toBe(14);
    const X = calculateRegimen(t, PT, {}, 1);
    const r = gen(t, X);
    expect(r.ok).toBe(true);
    expect(r.sheet.calculatedDrugs.map((d: any) => d.name)).toEqual(["Etoposide", "Methotrexate", "Leucovorin", "Actinomycin D"]);
    expect(r.sheet.extraSheets[0].calculatedDrugs.map((d: any) => [d.name, d.day, d.finalDose])).toEqual([
      ["Cyclophosphamide", "Day 8", 1200],
      ["Vincristine", "Day 8", 1.6],
    ]);
  });
  it("EMA/EP: etopozid 150 + cisplatină 75 în ziua 8", () => {
    const t = reg("nccn-gtn-003");
    const r = gen(t, calculateRegimen(t, PT, {}, 1));
    expect(r.sheet.calculatedDrugs.map((d: any) => d.name)).not.toContain("Cisplatin");
    expect(r.sheet.extraSheets[0].calculatedDrugs.map((d: any) => [d.name, d.finalDose])).toEqual([
      ["Etoposide", 300],
      ["Cisplatin", 150],
    ]);
  });
});

describe("omiterea pe zi și ipilimumab la două cicluri", () => {
  it("KEYNOTE-355: pembrolizumab implicit omis în zilele 8, 15, 22; ziua 22 activată are fișă", () => {
    const t = reg("breast-pembrolizumab-chemo-tnbc");
    expect(cycleIntervalDays(t)).toBe(28);
    const X = calculateRegimen(t, PT, {}, 1);
    expect(X[0].extraAdministrations?.map((x) => [x.day, !!x.omitted])).toEqual([
      [8, true],
      [15, true],
      [22, true],
    ]);
    const r = gen(t, X);
    expect(r.sheet.extraSheets.map((x: any) => [x.day, x.calculatedDrugs.map((d: any) => d.name)])).toEqual([
      [8, ["nab-Paclitaxel"]],
      [15, ["nab-Paclitaxel"]],
    ]);
    const on22 = X.map((q, k) => (k === 0 ? { ...q, extraAdministrations: q.extraAdministrations!.map((x) => (x.day === 22 ? { ...x, omitted: false } : x)) } : q));
    const r2 = gen(t, on22);
    expect(r2.sheet.extraSheets.map((x: any) => [x.day, x.calculatedDrugs.map((d: any) => d.name)])).toEqual([
      [8, ["nab-Paclitaxel"]],
      [15, ["nab-Paclitaxel"]],
      [22, ["Pembrolizumab"]],
    ]);
  });
  it("o zi omisă nu se verifică și nu are fișă (doza 0 nu oprește generarea)", () => {
    const t = reg("gu-101");
    const X = calculateRegimen(t, PT, {}, 1).map((q) =>
      q.drug.name === "Bleomycin" ? { ...q, extraAdministrations: q.extraAdministrations!.map((x) => (x.day === 8 ? { ...x, omitted: true, finalDose: 0 } : x)) } : q,
    );
    const r = gen(t, X);
    expect(r.ok).toBe(true);
    expect(r.sheet.extraSheets.map((x: any) => x.day)).toEqual([15]);
  });
  it("toate medicamentele zilei 1 omise, doar CO rămâne: fișa nu se generează", () => {
    const t = reg("nccn-gtn-002");
    const X = calculateRegimen(t, PT, {}, 1).map((q) => (q.drug.skipDay1 ? q : { ...q, selected: false }));
    expect(gen(t, X).error).toMatch(/Fișa zilei 1 nu are niciun medicament/);
  });
  it("CheckMate 9LA: ipilimumab în ciclurile impare; în ciclurile pare implicit „Nu se administrează”", () => {
    const t = reg("nccn-lung-met-002");
    const ipi = (c: number) => calculateRegimen(applyPhase(t, c), PT, {}, c).find((q) => q.drug.name === "Ipilimumab")!;
    expect([1, 2, 3, 4, 5].map((c) => ipi(c).selected)).toEqual([true, false, true, false, true]);
    expect(ipi(2).cycleSkipped).toBe(true);
    expect(names(applyPhase(t, 3))).toEqual(["Nivolumab", "Ipilimumab"]);
    // ciclul 2: fișa fără ipilimumab
    const r = gen(applyPhase(t, 2), calculateRegimen(applyPhase(t, 2), PT, {}, 2), 2);
    expect(r.sheet.calculatedDrugs.map((d: any) => d.name)).not.toContain("Ipilimumab");
  });
});

describe("schemele ascunse și cele noi", () => {
  it("dublurile și indicațiile retrase sunt ascunse; rămân în date", () => {
    const hidden = [...REG.values()].filter((r) => r.hidden).map((r) => r.id).sort();
    expect(hidden).toEqual(
      ["00689a", "ac-t-adj", "dose-dense-ac-t-adj", "esmo-ovarian-004", "gi-colorectal-001", "gi-colorectal-002", "lung-alectinib-alk", "lung-capmatinib-met", "lung-osimertinib-egfr", "lung-pembrolizumab-mono", "lung-sotorasib-krasg12c", "nccn-gu-003"].sort(),
    );
    for (const id of hidden) {
      const to = reg(id).replacedBy as string | undefined;
      if (to) expect(REG.get(to)?.hidden, id).toBeFalsy();
    }
  });
  it("schemele noi au doze calculabile și limitele respectate la doza din schemă", () => {
    for (const id of ["tcap-bev-neoadj", "lung-lurbinectedin-atezolizumab-maint", "00615a-cap", "gyn-ovarian-kn-b96", "gyn-ovarian-kn-b96-bev", "gu-vip", "gi-colorectal-folfoxiri", "gi-colorectal-folfoxiri-bev"]) {
      const X = calculateRegimen(reg(id), PT, {}, 1);
      for (const q of X) {
        expect(q.finalDose, `${id} ${q.drug.name}`).toBeGreaterThan(0);
        // FOLFOXIRI: 5-FU 3200 mg/m² în 48 h depășește limita aplicației pentru perfuzia continuă
        // (2600 mg/m²): avertisment, de discutat cu medicul (09.12.2026)
        if (/folfoxiri/.test(id) && q.drug.name === "5-Fluorouracil") expect(q.doseAlert?.warning).toMatch(/2600/);
        else expect(q.doseAlert, `${id} ${q.drug.name}`).toBeUndefined();
      }
      expect(gen(reg(id), X).ok, id).toBe(true);
    }
  });
  it("VIP: totalul pe ciclu la limită, fără avertisment; CAP: doxorubicina 50 mg/m²", () => {
    const X = calculateRegimen(reg("gu-vip"), PT, {}, 1);
    expect(X.map((q) => [q.drug.name, q.finalDose])).toEqual([
      ["Etoposide", 150],
      ["Mesna", 480],
      ["Ifosfamide", 2400],
      ["Cisplatin", 40],
    ]);
    expect(calculateRegimen(reg("00615a-cap"), PT, {}, 1).map((q) => [q.drug.name, q.finalDose])).toEqual([
      ["Doxorubicin", 100],
      ["Cyclophosphamide", 1000],
      ["Cisplatin", 100],
    ]);
  });
  it("KEYNOTE-B96 cu bevacizumab: 6 doze de paclitaxel și 3 de bevacizumab în ciclul de 42 de zile", () => {
    const t = reg("gyn-ovarian-kn-b96-bev");
    expect(cycleIntervalDays(t)).toBe(42);
    expect(possibleExtraDays(t)).toEqual([8, 15, 22, 29, 36]);
    const r = gen(t, calculateRegimen(t, PT, {}, 1));
    expect(r.sheet.extraSheets.map((x: any) => [x.day, x.calculatedDrugs.map((d: any) => d.name)])).toEqual([
      [8, ["Paclitaxel"]],
      [15, ["Paclitaxel", "Bevacizumab"]],
      [22, ["Paclitaxel"]],
      [29, ["Paclitaxel", "Bevacizumab"]],
      [36, ["Paclitaxel"]],
    ]);
  });
  it("regulile vechi nu cunosc nimic din release 2 la limite", () => {
    const d = reg("gi-014").drugs.find((x) => x.name === "Cisplatin") as Drug;
    expect(withOriginalLimits(() => limitAlert(d, 102, PT))).toBeNull();
  });
});
