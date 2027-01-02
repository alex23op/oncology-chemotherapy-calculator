import { LIMIT_CHANGES, originalCancerTypes, renalNotes, renalSuggestedDose, withOriginalLimits } from "../../../tests/original/rules";
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, checkMaxDose, choiceSpecFor, finalDoseAlert, finalDoseChecks, isValidChoice, sheetNote } from "../dose";
import { buildCatalog, cycleIntervalDays } from "../catalog";
import { diff, plain, readGolden } from "./golden";

const patients = readGolden("inputs/patients.json") as any[];
// comparația cu versiunea veche se face pe schemele în forma veche (REGIMEN_CHANGES)
const regimens = new Map(originalCancerTypes().flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));

const pick = (G: any) => ({
  name: G.drug.name, dosage: G.drug.dosage, unit: G.drug.unit, route: G.drug.route,
  calculatedDose: G.calculatedDose, finalDose: G.finalDose, reductionPercentage: G.reductionPercentage,
  doseAlert: G.doseAlert, adjustments: G.adjustments, pendingChoice: G.pendingChoice, choiceSpec: G.choiceSpec,
  originalDosage: G.originalDosage, selectedSolventType: G.selectedSolventType, selectedVolume: G.selectedVolume,
  solvent: G.solvent, administrationDuration: G.administrationDuration,
});

describe("motorul de doze dă exact ce dă versiunea actuală: toate schemele × pacienții de test × alegerile", () => {
  for (const pt of patients) {
    it(pt.id, () => withOriginalLimits(() => {
      const g = readGolden(`engine/${pt.id}.json`);
      const p = g.effectiveBsa;
      const errors: string[] = [];
      let cases = 0;
      for (const c of g.cases) {
        const t = regimens.get(c.regimen)!;
        const cx = { bsa: p, weight: pt.weight, crcl: g.crcl, schedule: t.schedule };
        const items = calculateRegimen(t, { bsa: p, weight: pt.weight, age: pt.age, crcl: g.crcl }, c.choices, c.scenario.startsWith("c2") ? 2 : 1, { legacy: true });
        // Regulile versiunii actuale (legacy) trebuie să dea exact rezultatul salvat din oracol;
        // diferențele regulilor noi (O1, M2) sunt verificate separat, mai jos.
        const L = { legacy: true };
        const drugs = items.map((G) => {
          const r: any = pick(G);
          r.checks = finalDoseChecks(G, cx, L);
          r.notes = sheetNote(G, cx, L);
          r.finalAlert = finalDoseAlert(G, cx, L);
          if (G.finalDose > 0) {
            r.edited = [1.25, 0.8, 1.1].map((f) => {
              const fd = Math.round(G.calculatedDose * f * 10) / 10;
              const E = { ...G, finalDose: fd };
              return { factor: f, finalDose: fd, checks: finalDoseChecks(E, cx, L), notes: sheetNote(E, cx, L), finalAlert: finalDoseAlert(E, cx, L) };
            });
          }
          const vols = G.drug.availableVolumes;
          if (Array.isArray(vols) && vols.length > 1) r.volumes = vols.map((v) => ({ volume: v, checks: finalDoseChecks({ ...G, selectedVolume: v }, cx, L) }));
          return r;
        });
        const gate = {
          missingDose: items.filter((q) => q.selected !== false && !(Number(q.finalDose) > 0)).map((q) => q.drug.name),
          overLimit: items.filter((q) => finalDoseAlert(q, cx, L)).map((q) => q.drug.name),
          pending: items.filter((q) => q.pendingChoice).map((q) => q.drug.name),
        };
        diff(plain({ drugs, gate }), { drugs: c.drugs, gate: c.gate }, `${c.regimen}/${c.scenario}`, errors);
        cases++;
      }
      expect(cases).toBe(g.cases.length);
      expect(errors).toEqual([]);
    }));
  }
});

describe("limitele, regulile renale, intervalul ciclului și catalogul, identice cu versiunea actuală", () => {
  const g = readGolden("engine/limits-renal-schedule-catalog.json");
  it("doza maximă (toate medicamentele cu limită × valori × scheme × detalii de administrare)", () => {
    const errors: string[] = [];
    withOriginalLimits(() => {
      for (const c of g.limits) diff(plain(checkMaxDose(c.name, c.value, c.schedule, c.D || undefined)), c.out, `${c.name}/${c.value}/${c.schedule}/${JSON.stringify(c.D)}`, errors);
    });
    expect(errors).toEqual([]);
  });
  it("doza renală sugerată și notele renale", () => {
    const errors: string[] = [];
    for (const c of g.renal) {
      const drug = { name: c.name, unit: "mg/m²", dosage: "100" };
      const h = renalSuggestedDose(c.dose, c.crcl, drug);
      diff(h, c.H, `${c.name}/${c.crcl}/${c.dose}/H`, errors);
      diff(plain(renalNotes(drug, c.crcl, c.dose, h)), c.renalNotes, `${c.name}/${c.crcl}/${c.dose}/notes`, errors);
    }
    expect(errors).toEqual([]);
  });
  it("intervalul ciclului", () => {
    for (const c of g.schedules) {
      const out = c.regimen ? cycleIntervalDays(regimens.get(c.regimen)!) : (() => { try { return cycleIntervalDays({ schedule: c.schedule }); } catch (e) { return { error: String(e) }; } })();
      expect(out, JSON.stringify(c)).toEqual(c.out);
    }
  });
  it("catalogul programatorului", () => {
    expect(diff(plain(buildCatalog(originalCancerTypes())), g.catalog)).toEqual([]);
    // schema nouă (topotecan oral) intră în catalog cu intervalul de 21 de zile
    expect(buildCatalog(CANCER_TYPES).find((e: any) => e.id === "nccn-sclc-2l-001-po")).toMatchObject({ iv: 21 });
  });
});

describe("cazurile limită sintetice, identice cu versiunea actuală", () => {
  const s = readGolden("engine/synthetic-boundaries.json");
  it("alegerea dozei: citirea intervalului și validitatea", () => {
    for (const c of s.choice) expect(plain(choiceSpecFor({ dosage: c.dosage }, c.cycle)), JSON.stringify(c)).toEqual(c.out ?? null);
    for (const c of s.valid) {
      const v = c.v === "NaN" ? NaN : c.v === "Infinity" ? Infinity : c.v;
      expect(isValidChoice(c.spec, v), JSON.stringify(c)).toBe(c.out);
    }
  });
  it("verificările dozei finale, alarmele și notele de pe fișă", () => {
    const errors: string[] = [];
    s.checks.forEach((c: any, i: number) => {
      const L = { legacy: true };
      diff(plain(finalDoseChecks(c.G, c.cx, L)), c.checks, `#${i}/checks`, errors);
      diff(plain(finalDoseAlert(c.G, c.cx, L)), c.finalAlert ?? null, `#${i}/finalAlert`, errors);
      diff(plain(sheetNote(c.G, c.cx, L)), c.notes, `#${i}/notes`, errors);
    });
    expect(errors).toEqual([]);
  });
});

/**
 * Limitele decise pe 05.12.2026, scrise independent de cod (DECIZII-CLINICE.md): depășire reală,
 * cu toleranța O1 de 0,05 mg. Diferențele față de versiunea veche trebuie să le respecte exact.
 */
function newLimitExceeded(G: any, fd: number, cx: { bsa: number; weight: number; crcl: number }): boolean {
  const x = fd - 0.05;
  const perM2 = x / cx.bsa;
  const dose = parseFloat(String(G.drug.dosage));
  switch (G.drug.name) {
    case "Atezolizumab":
      return x > 1680; // 1200 până pe 02.01.2027
    case "Cyclophosphamide":
      return perM2 > 800; // 600 până pe 02.01.2027
    case "Topotecan":
      return perM2 > 4;
    case "Carboplatin":
      return x / (Math.min(cx.crcl, 125) + 25) > 7 || x > 1000;
    case "Bevacizumab":
      return x / cx.weight > 15 || x > 1500;
    case "Methotrexate":
      return perM2 > (G.drug.unit === "mg/kg" || dose < 100 ? 100 : dose <= 1000 ? 1000 : 12000);
    case "Cetuximab":
      return perM2 > (dose >= 500 ? 500 : 400);
    default:
      throw new Error("limită nedecisă: " + G.drug.name);
  }
}

/**
 * Release 1 al verificării schemelor (07.12.2026), scris independent de cod: capecitabina de două ori
 * pe zi se compară cu 2500 mg/m²/zi ca doză pe priză × 2; doza maximă din RCP pe medicament (maxDoseMg).
 */
function release1Exceeded(G: any, fd: number, cx: { bsa: number; weight?: number }): boolean | null {
  const x = fd - 0.05;
  if (G.drug.maxDoseMg) return x > G.drug.maxDoseMg;
  // 26.12.2026: selpercatinib sub 50 kg, 120 mg pe priză
  if (G.drug.name === "Selpercatinib") return cx.weight !== undefined && cx.weight < 50 && x > 120;
  // 13.12.2026 (auditul extern M2, M3, M4), scrise independent de dose.ts
  const perM2 = cx.bsa > 0 ? x / cx.bsa : NaN;
  const txt = `${G.drug.administrationDuration || ""} ${G.drug.notes || ""}`;
  if (G.drug.name === "5-Fluorouracil" && /\/day$/.test(G.drug.unit) && !/(?<!no )bolus|push/i.test(txt)) return perM2 > 1200;
  if (G.drug.name === "Topotecan" && !/po|oral/i.test(G.drug.route || "") && /days?\s*\d+\s*-\s*\d+/i.test(G.drug.day || "")) return perM2 > 1.5;
  if (G.drug.name === "Paclitaxel" && ((G.drug.extraDays || []).includes(8) || /\b8\b/.test(G.drug.day || ""))) return perM2 > 80;
  if (G.drug.name === "nab-Paclitaxel" && ((G.drug.extraDays || []).includes(8) || /\b8\b/.test(G.drug.day || ""))) return perM2 > 125;
  if (G.drug.name === "Capecitabine" && /twice daily|bid|de două ori/i.test(`${G.drug.day} ${G.drug.notes || ""}`)) return (2 * x) / cx.bsa > 2500;
  // 08.12.2026: cisplatina, etopozidul și ifosfamida (12000 din 02.01.2027), pe totalul ciclului (doza × zilele de administrare)
  const cap = ({ Cisplatin: 100, Etoposide: 500, Ifosfamide: 12000 } as Record<string, number>)[G.drug.name];
  if (cap && cx.bsa > 0) {
    const m = /^\s*days?\s+(.+)$/i.exec(String(G.drug.day || ""));
    let n = 0;
    for (const p of m ? m[1].split(",") : []) {
      const [a, b] = p.split(/[-–]/).map((t) => parseInt(t, 10));
      n += b ? b - a + 1 : a ? 1 : 0;
    }
    return ((n || 1) * x) / cx.bsa > cap;
  }
  return null;
}

// O1 și M2 (decizii din 04.12.2026): regulile noi diferă de cele vechi DOAR prin:
// - O1: alerta „doza finală depășește limita” dispare când depășirea e de cel mult 0,05 mg;
// - M2: la medicamentele orale cu doză aleasă din interval, „diferă de doza din protocol” dispare
//   când doza de pe fișă e cea aleasă.
describe("O1 și M2: diferențele față de regulile vechi sunt doar cele decise", () => {
  it("toate schemele × pacienții de test × dozele modificate", () => {
    const errors: string[] = [];
    let o1 = 0, m2 = 0, same = 0, pac = 0, o1calc = 0, lim = 0, r1 = 0;
    // limitele schimbate la 05.12.2026 și 02.01.2027 (newLimitExceeded); totalul pe ciclu, și la ifosfamidă, e în release1Exceeded
    const LIMITS_CHANGED = new Set(LIMIT_CHANGES.filter((c) => ["2026-12-05", "2027-01-02"].includes(c.date) && c.drug !== "Ifosfamide").map((c) => c.drug));
    for (const pt of patients) {
      const g = readGolden(`engine/${pt.id}.json`);
      for (const c of g.cases) {
        const t = regimens.get(c.regimen)!;
        const cx = { bsa: g.effectiveBsa, weight: pt.weight, crcl: g.crcl, schedule: t.schedule };
        const items = calculateRegimen(t, { bsa: g.effectiveBsa, weight: pt.weight, age: pt.age, crcl: g.crcl }, c.choices, c.scenario.startsWith("c2") ? 2 : 1);
        // alarma pe doza calculată: aceleași diferențe permise (O1 și limita nouă de paclitaxel)
        const old = calculateRegimen(t, { bsa: g.effectiveBsa, weight: pt.weight, age: pt.age, crcl: g.crcl }, c.choices, c.scenario.startsWith("c2") ? 2 : 1, { legacy: true });
        items.forEach((G, i) => {
          const was = !!old[i].doseAlert, now = !!G.doseAlert;
          if (was === now) return;
          const perM2 = G.calculatedDose / cx.bsa;
          const pacli = G.drug.name === "Paclitaxel" && perM2 > 175 && perM2 <= 200.05;
          const rounding = was && !now && !checkMaxDose(G.drug.name, (G.calculatedDose - 0.05) / (G.drug.unit === "mg/kg" ? cx.weight : cx.bsa), cx.schedule, G.drug).isExceeded;
          if (was && !now && (pacli || rounding)) o1calc++;
          else if (LIMITS_CHANGED.has(G.drug.name) && now === newLimitExceeded(G, G.calculatedDose, cx)) lim++;
          else if (release1Exceeded(G, G.calculatedDose, cx) === now) r1++;
          else errors.push(`${c.regimen}/${G.drug.name}: alarma pe doza calculată ${was} -> ${now}`);
        });
        for (const G of items) {
          const variants = [G, ...(G.finalDose > 0 ? [1.25, 0.8, 1.1, 1.0003].map((f) => ({ ...G, finalDose: Math.round(G.calculatedDose * f * 100) / 100 })) : [])];
          for (const E of variants) {
            const oldA = finalDoseAlert(E, cx, { legacy: true });
            const newA = finalDoseAlert(E, cx);
            if (!!oldA !== !!newA) {
              // permis: O1 (alerta veche, fără depășire de peste 0,05 mg) și limita nouă de
              // paclitaxel la 3 săptămâni (175 -> 200 mg/m², 05.12.2026)
              const below = !finalDoseAlert({ ...E, finalDose: E.finalDose - 0.05 }, cx, { legacy: true });
              const perM2 = E.finalDose / cx.bsa;
              const pacli = G.drug.name === "Paclitaxel" && perM2 > 175 && perM2 <= 200.05;
              if (oldA && !newA && pacli) pac++;
              else if (oldA && !newA && below) o1++;
              // celelalte limite schimbate prin decizie (limit-changes.json, 05.12.2026)
              else if (LIMITS_CHANGED.has(G.drug.name) && G.drug.name !== "Paclitaxel" && !!newA === newLimitExceeded(G, E.finalDose, cx)) lim++;
              else if (release1Exceeded(G, E.finalDose, cx) === !!newA) r1++;
              else errors.push(`${c.regimen}/${G.drug.name}/${E.finalDose}: alertă ${!!oldA} -> ${!!newA}`);
            }
            const oc = finalDoseChecks(E, null, { legacy: true });
            const nc = finalDoseChecks(E, null);
            if (JSON.stringify(oc) === JSON.stringify(nc)) { same++; continue; }
            const removed = oc.filter((x) => !nc.includes(x));
            const added = nc.filter((x) => !oc.includes(x));
            const oral = (x: string) => x.startsWith("Medicament oral cu doză fixă");
            const chosen = parseFloat(String(E.drug.dosage));
            // fie mesajul dispare (doza de pe fișă = doza aleasă), fie doza de referință devine cea aleasă
            const okM2 =
              !!G.choiceSpec &&
              removed.every(oral) &&
              added.every((x) => oral(x) && x.endsWith(`diferă de doza din protocol (${chosen} mg).`)) &&
              (added.length ? removed.length === added.length : Math.abs(Number(E.finalDose) - chosen) <= 0.05);
            if (okM2) m2++;
            else errors.push(`${c.regimen}/${G.drug.name}/${E.finalDose}: ${JSON.stringify(oc)} -> ${JSON.stringify(nc)}`);
          }
        }
      }
    }
    expect(errors.slice(0, 10)).toEqual([]);
    expect(o1).toBeGreaterThan(0);
    expect(m2).toBeGreaterThan(0);
    expect(pac).toBeGreaterThan(0);
    expect(o1calc).toBeGreaterThan(0);
    expect(lim).toBeGreaterThan(0);
    expect(r1).toBeGreaterThan(0);
    expect(same).toBeGreaterThan(1000);
  });
  it("o depășire reală rămâne semnalată", () => {
    const cx = { bsa: 1.8, weight: 70, crcl: 90, schedule: "q3w" };
    const pac = { drug: { name: "Paclitaxel", unit: "mg/m²", dosage: "200" }, finalDose: 200 * 1.8 + 0.06, calculatedDose: 360 };
    expect(finalDoseAlert(pac, cx)).not.toBeNull();
    expect(finalDoseAlert({ ...pac, finalDose: 200 * 1.8 + 0.04 }, cx)).toBeNull();
    // limita nouă (200) față de cea veche (175), la 3 săptămâni
    expect(finalDoseAlert({ ...pac, finalDose: 200 * 1.8 }, cx)).toBeNull();
    expect(finalDoseAlert({ ...pac, finalDose: 200 * 1.8 }, cx, { legacy: true })).not.toBeNull();
    expect(finalDoseAlert({ ...pac, finalDose: 175 * 1.8 + 0.04 }, cx, { legacy: true })).not.toBeNull();
  });
});
