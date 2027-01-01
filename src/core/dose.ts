// Dose engine: per-drug calculation (BSA / weight / Calvert), renal warnings, maximum-dose check,
// dose choices (ranges, loading/maintenance), and checks on the final (possibly edited) dose.
// The app never changes a dose by itself: renal rules and limits only produce warnings.
import { DRUG_LIMITS, RENAL_RULES, inOriginalLimits, withOriginalLimits } from "./data";
import recommendedJson from "./data/recommended-max.json";
import { iuText, num, roundDose, ROUNDING_STEP_MG } from "./format";
import { crclCockcroftGault } from "./patient";
import { renalWarnings } from "./renal";
import { administrationsPerCycle } from "./text";
import type { ChoiceSpec, DoseAlert, DoseContext, Drug, DrugCalculation, DrugVariant, Regimen } from "./types";

export const GFR_CAP = 125; // Calvert: GFR capped at 125 mL/min
/** creatinina minimă folosită de multe protocoale în formula Calvert (auditul extern M1) */
export const CALVERT_MIN_SCR = 0.7;

// ---- maximum dose per cycle ------------------------------------------------------------------

/**
 * Checks a dose (expressed in the limit's unit: per m², per kg, AUC or absolute) against the
 * per-cycle maximum. Limits that depend on the schedule or administration pick the right variant:
 * continuous vs bolus (from duration/notes/unit/day), weekly vs q3w vs q14d (from the schedule).
 */
export function checkMaxDose(name: string, value: number, schedule?: string, drug?: Partial<Drug>): { isExceeded: false } | DoseAlert {
  const r = DRUG_LIMITS[name];
  if (!r) return { isExceeded: false };
  let max: number;
  const mp = r.maxPerCycle;
  const byDose = r.variantByProtocolDose && drug && mp && typeof mp === "object" ? pickByProtocolDose(r.variantByProtocolDose, drug) : undefined;
  if (byDose && typeof mp === "object" && mp[byDose] !== undefined) max = mp[byDose];
  else if (typeof mp === "number") max = mp;
  else if (mp && typeof mp === "object") {
    const s = String(schedule || "").toLowerCase();
    const details = drug
      ? [drug.administrationDuration, drug.notes, drug.unit, drug.day].map((x) => String(x || "")).join(" ").toLowerCase()
      : "";
    if ("continuous" in mp) {
      // limita proprie a schemei, numai pentru perfuzia continuă (5-FU 3200 mg/m² la FOLFOXIRI; 01.01.2027)
      const own = inOriginalLimits() ? undefined : drug?.maxContinuous;
      max = isContinuousAdministration(details) ? (own ?? mp.continuous) : mp.bolus;
    } else if ("weekly" in mp) {
      let k = s.includes("weekly") ? "weekly" : s.includes("q3w") ? "q3w" : s.includes("q14d") ? "q14d" : "q3w";
      // Auditul extern M3 (13.12.2026): paclitaxelul și nab-paclitaxelul săptămânal se recunosc după
      // zilele medicamentului (1, 8, 15…), nu doar după textul schemei („Every 42 days”, „q28d”).
      // nab-paclitaxel: RCP Abraxane – 125 mg/m² în zilele 1, 8, 15 (pancreas), 260 la 3 săptămâni.
      if (!inOriginalLimits() && drug && (name === "Paclitaxel" || name === "nab-Paclitaxel")) {
        const days = String(drug.day || "");
        if ((drug.extraDays || []).includes(8) || (/\b1\b/.test(days) && /\b8\b/.test(days))) k = "weekly";
        else if (k === "q3w" && /q\s?14\s?d|q\s?2\s?w|every 14 days|14-day/.test(s)) k = "q14d";
      }
      max = mp[k] ?? Math.max(...Object.values(mp));
    } else max = Math.max(...Object.values(mp));
  } else return { isExceeded: false };
  // versiunea veche (doar pentru comparația exactă din teste) scria mereu o zecimală și unitatea din date
  const inUnit = (x: number) => (inOriginalLimits() ? `${x.toFixed(1)} ${r.unit}` : r.unit === "units" ? iuText(num(x, 1)) : `${num(x, 1)} ${r.unit}`);
  return value > max
    ? {
        isExceeded: true,
        warning: `Doza calculată de ${name} (${inUnit(value)}) depășește limita recomandată de ${inOriginalLimits() ? `${max} ${r.unit}` : inUnit(max)}`,
        suggestedAction: r.warnings || "Verificați doza și considerați reducerea sau consultați ghidurile locale",
      }
    : { isExceeded: false };
}

/** Varianta limitei după doza din schemă (metotrexat): prima regulă potrivită. */
function pickByProtocolDose(rules: NonNullable<import("./types").LimitInfo["variantByProtocolDose"]>, drug: Partial<Drug>): string | undefined {
  const dose = parseFloat(String(drug.dosage));
  for (const x of rules) {
    if (x.unit !== undefined && drug.unit !== x.unit) continue;
    if (x.below !== undefined && !(dose < x.below)) continue;
    if (x.atMost !== undefined && !(dose <= x.atMost)) continue;
    return x.key;
  }
  return undefined;
}

/**
 * Perfuzie continuă sau bolus, după textele administrării (durată, note, unitate, zi).
 * Ziua vine mereu din datele originale (nu se poate modifica). Durata poate fi modificată de
 * medic și poate ajunge în română, așa că se recunosc și formele românești ale duratei
 * („46 de ore”, „22 de ore pe zi”, „perfuzie continuă”) – decizia din 04.12.2026.
 */
export function isContinuousAdministration(details: string): boolean {
  const d = details.toLowerCase();
  return (
    /continu|\b\d{2,}\s*h\b/.test(d) ||
    (/\/day/.test(d) && (inOriginalLimits() || !/(?<!no |fără )bolus|push/.test(d))) ||
    // zilele 1-5 înseamnă perfuzie continuă doar dacă administrarea nu e bolus (Mayo: bolus zilnic,
    // limita de bolus; decizia din 07.12.2026)
    (/days?\s*\d+\s*[-–]\s*\d+/.test(d) && (inOriginalLimits() || !/(?<!no |fără )bolus|push/.test(d))) ||
    /pe zi|\b\d{2,}\s*(de\s+)?ore\b/.test(d)
  );
}

/** True when there is no maximum-dose data for this drug. */
export const hasNoLimit = (name: unknown): boolean => !DRUG_LIMITS[String(name || "")];

/** Cea mai mare doză recomandată în RCP, la medicamentele fără limită (data/recommended-max.json; 01.01.2027). */
export const RECOMMENDED_MAX = new Map(Object.entries(recommendedJson.drugs as Record<string, { max: number; unit: "mg" | "mg/kg" | "mg/m²"; source: string }>));
/** Medicamentul nu are nici limită, nici doză maximă recomandată: aplicația nu-i verifică doza. */
export const hasNoDoseCheck = (name: unknown): boolean => hasNoLimit(name) && !RECOMMENDED_MAX.has(String(name || ""));

// ---- dose calculation --------------------------------------------------------------------------

export const isAucDose = (d: Pick<Drug, "unit" | "dosage">): boolean =>
  d.unit === "AUC" || (!!d.dosage && d.dosage.toLowerCase().startsWith("auc"));

function bsaBasedDose(d: Drug, bsa: number): number {
  const n = parseFloat(d.dosage);
  if (isNaN(n)) return 0;
  return d.unit === "mg/m²" || d.unit === "g/m²" || d.unit === "mg/m²/day" || d.unit === "g/m²/day" ? n * bsa : n;
}
function weightBasedDose(d: Drug, weight: number): number {
  const n = parseFloat(d.dosage);
  return isNaN(n) ? 0 : d.unit === "mg/kg" ? n * weight : n;
}
function aucValue(dosage: string): number {
  const n = parseFloat(dosage.replace(/^AUC\s*/i, "").trim());
  return isNaN(n) ? 0 : n;
}
/** Calvert: AUC × (GFR + 25), GFR capped at 125 mL/min. */
export function calvertDose(d: Drug, auc: number, gfr: number, capGfr = true): number {
  if (!isAucDose(d)) return parseFloat(d.dosage) || 0;
  return auc * ((capGfr ? Math.min(gfr, GFR_CAP) : gfr) + 25);
}

/** Dose suggested by the renal rules (never applied automatically). */
export function renalSuggestedDose(dose: number, crcl: number, d: Pick<Drug, "name">): number {
  const lim = DRUG_LIMITS[d.name];
  if (!lim?.renalAdjustment) return dose;
  if (!(crcl > 0)) return dose;
  if (crcl < lim.renalAdjustment.crclThreshold) {
    for (const b of RENAL_RULES.bands[d.name] || []) {
      // factor 0 = contraindicated: 0 exactly, as before (dose × 0 would be NaN for a non-finite dose)
      if ((b.min === undefined || crcl >= b.min) && crcl < b.max) return b.factor === 0 ? 0 : dose * b.factor;
    }
  }
  return dose;
}

/** Extra renal warnings: below the range covered by the rule, or no rule at all under 50 mL/min. */
export function renalNotes(d: Drug, crcl: number, calculated: number, suggested: number): string[] {
  const w: string[] = [];
  if (!(crcl > 0) || !(calculated > 0) || isAucDose(d)) return w;
  const lim = DRUG_LIMITS[d.name];
  if (lim && lim.renalAdjustment) {
    const lo = RENAL_RULES.belowRuleRange[d.name];
    if (lo && crcl < lo && suggested === calculated)
      w.push(
        `Atenție: clearance-ul creatininei de ${Math.round(crcl)} mL/min este sub intervalul pentru care aplicația are regulă renală pentru ${d.name} („${lim.renalAdjustment.adjustment}”). Doza NU a fost modificată; verifică RCP – medicamentul poate fi contraindicat.`,
      );
  } else if (crcl < RENAL_RULES.noRuleWarningBelow && !new RegExp(RENAL_RULES.noRuleExemptNamePattern, "i").test(String(d.name).trim())) {
    w.push(`Aplicația nu are regulă renală pentru ${d.name}; la clearance-ul creatininei de ${Math.round(crcl)} mL/min verifică RCP/protocolul.`);
  }
  return w;
}

export interface DoseResult {
  calculatedDose: number;
  finalDose: number;
  reductionPercentage: number;
  doseAlert?: DoseAlert;
  concentrationAlert?: undefined;
  adjustments?: string[];
}

/** Value of a dose in the unit of its limit (per m², per kg, AUC), for limit checks. */
function inLimitUnit(name: string, dose: number, ctx: { bsa: number; weight: number; crcl: number }): number | null {
  const u = DRUG_LIMITS[name]?.unit;
  if (u === "mg/m²" || u === "mg/m²/day") return ctx.bsa > 0 ? dose / ctx.bsa : null;
  if (u === "mg/kg") return ctx.weight > 0 ? dose / ctx.weight : null;
  if (u === "AUC") return ctx.crcl > 0 ? dose / (Math.min(ctx.crcl, GFR_CAP) + 25) : null;
  return dose;
}

/** Patient values the dose depends on. `bsa` is the effective BSA (cap already applied). */
export interface DosePatient {
  bsa: number;
  weight: number; // kg
  age: number;
  crcl: number; // mL/min, 0 when unknown
  /** creatinina serică în mg/dL, pentru verificarea de la repetarea curei (cisplatină) */
  creatinineMgDl?: number;
  /** sexul, pentru clearance-ul recalculat la creatinina minimă (Calvert) */
  sex?: string;
  /** ciclul curent (calculateRegimen îl completează) */
  cycle?: number;
}

/** Limita după vârstă a medicamentului (bleomicina), sau undefined. */
export const ageLimitFor = (name: string, age: unknown) => {
  const a = Number(age);
  return a > 0 ? DRUG_LIMITS[name]?.ageLimits?.find((x) => a >= x.from) : undefined;
};

/** Calculates one drug's dose for a patient. Warnings go to `adjustments`; the dose is never reduced. */
export function calculateDrugDose(d: Drug, pt: DosePatient, schedule?: string, o: AlertRules = {}): DoseResult {
  const { bsa, weight, crcl } = pt;
  let dose = 0;
  const notes: string[] = [];
  if (isAucDose(d)) {
    const auc = aucValue(d.dosage);
    if (crcl > 0) {
      if (auc > 0) dose = calvertDose(d, auc, crcl);
      // Auditul extern M1 (13.12.2026): creatinina sub 0,7 mg/dL supraestimează clearance-ul; multe
      // protocoale (GOG, NCCN) folosesc minimum 0,7 mg/dL în formula Calvert. Doar avertisment, cu
      // doza la 0,7 mg/dL (Cockcroft-Gault e invers proporțional cu creatinina); decide medicul.
      const scr = Number(pt.creatinineMgDl) || 0;
      if (!o.legacy && auc > 0 && scr > 0 && scr < CALVERT_MIN_SCR) {
        // clearance-ul e plafonat la 300 mL/min: de acolo nu se mai poate scala (ieșea prea mic, deci și doza
        // sugerată; auditul din 29.12.2026) și se recalculează cu datele pacientului
        const crcl07 = crcl >= 300 && pt.sex && weight > 0 && pt.age > 0 ? crclCockcroftGault(pt.age, weight, CALVERT_MIN_SCR, pt.sex) : Math.min(300, (crcl * scr) / CALVERT_MIN_SCR);
        const dose07 = roundDose(calvertDose(d, auc, crcl07));
        notes.push(
          `Creatinina serică este sub ${CALVERT_MIN_SCR} mg/dL (${num(scr, 2)} mg/dL): clearance-ul poate fi supraestimat. Multe protocoale (GOG, NCCN) folosesc minimum ${CALVERT_MIN_SCR} mg/dL în formula Calvert: clearance aprox. ${Math.round(crcl07)} mL/min, doza aprox. ${dose07} mg. Doza NU a fost modificată; decide medicul.`,
        );
      }
    } else
      notes.push(
        "Clearance-ul creatininei lipsește sau este invalid: doza după AUC (Calvert) nu se poate calcula. Completează creatinina, vârsta, greutatea și sexul.",
      );
  } else dose = d.unit === "mg/kg" ? weightBasedDose(d, weight) : bsaBasedDose(d, bsa);

  if (!isAucDose(d)) {
    if (d.unit === "mg/kg" && !(weight > 0)) notes.push("Greutatea lipsește: doza pe kg nu se poate calcula.");
    else if (/m²/.test(d.unit || "") && !(bsa > 0)) notes.push("Suprafața corporală (BSA) lipsește: completează înălțimea și greutatea.");
  }
  const calculated = dose;
  if (!o.legacy) {
    // Regulile renale decise de medic (05.12.2026); vezi renal.ts.
    renalWarnings(d, calculated, { crcl, bsa, creatinineMgDl: pt.creatinineMgDl, cycle: pt.cycle }).forEach((q) => notes.push(q));
    // doza pe săptămână după vârstă (bleomicina de la 80 de ani; decizia medicului, 27.12.2026)
    const byAge = ageLimitFor(d.name, pt.age);
    if (byAge && d.unit === "units" && dose > byAge.weekly)
      notes.push(`Atenție: la vârsta de ${Number(pt.age)} ani, RCP-ul recomandă cel mult ${iuText(byAge.weekly)} pe săptămână pentru ${d.name}. Doza NU a fost modificată; decide dacă o reduci.`);
    if (!(dose > 0)) dose = 0;
    return withLimitAlert(d, dose, pt, schedule, notes);
  }
  const suggested = renalSuggestedDose(dose, crcl, d);
  if (!(crcl > 0) && dose > 0 && DRUG_LIMITS[d.name]?.renalAdjustment)
    notes.push(
      `Clearance-ul creatininei este necunoscut: ajustarea renală pentru ${d.name} nu a fost evaluată. Completează creatinina, vârsta, greutatea și sexul.`,
    );
  if (calculated > 0 && suggested === 0)
    notes.push(
      `Atenție: medicamentul este contraindicat la clearance-ul creatininei de ${Math.round(crcl)} mL/min conform datelor din aplicație. Doza NU a fost modificată; decide dacă se administrează.`,
    );
  else if (calculated > 0 && suggested < calculated)
    notes.push(
      `Atenție: la clearance-ul creatininei de ${Math.round(crcl)} mL/min datele din aplicație indică o reducere de ${Math.round((1 - suggested / calculated) * 100)}% (aprox. ${Math.round(suggested * 10) / 10} ${d.unit != null && d.unit.startsWith("mg") ? "mg" : ""}). Doza NU a fost modificată; decide dacă o reduci.`,
    );
  if (!(dose > 0)) dose = 0;
  renalNotes(d, crcl, calculated, suggested).forEach((q) => notes.push(q));
  const lu = (x: number) => {
    const v = inLimitUnit(d.name, x, { bsa, weight, crcl });
    return v === null ? x : v;
  };
  const alert = withOriginalLimits(() => checkMaxDose(d.name, lu(dose), schedule, d));
  return {
    calculatedDose: dose,
    finalDose: Math.round(dose * 10) / 10,
    reductionPercentage: 0,
    doseAlert: alert.isExceeded ? alert : undefined,
    concentrationAlert: undefined,
    adjustments: notes.length ? notes : undefined,
  };
}

/** Rezultatul cu verificarea limitei (regulile noi: O1, limitele decise, doza totală maximă). */
function withLimitAlert(d: Drug, dose: number, pt: DosePatient, schedule: string | undefined, notes: string[]): DoseResult {
  const alert = limitAlert(d, dose, pt, schedule);
  return {
    calculatedDose: dose,
    finalDose: roundDose(dose),
    reductionPercentage: 0,
    doseAlert: alert ?? undefined,
    concentrationAlert: undefined,
    adjustments: notes.length ? notes : undefined,
  };
}

/**
 * Verificarea limitei pe o doză în mg (regulile noi): limita în unitatea ei și, unde există,
 * doza totală maximă în mg (carboplatină 1000 mg, bevacizumab 1500 mg – decizia din 05.12.2026).
 * O1: o depășire de cel mult pasul de rotunjire (ROUNDING_STEP_MG) nu e o depășire reală.
 */
export function limitAlert(d: Drug, dose: number, pt: Pick<DosePatient, "bsa" | "weight" | "crcl">, schedule?: string): DoseAlert | null {
  // fără BSA, greutate sau clearance, limita în unitatea ei nu se poate verifica (ca înainte)
  // Limita pe zi (capecitabină, 2500 mg/m²/zi) și doza din schemă pe priză, de două ori pe zi:
  // se compară doza pe priză × 2 (decizia din 07.12.2026).
  const perDay = /\/day$/.test(DRUG_LIMITS[d.name]?.unit || "") && TWICE_DAILY.test([d.day, d.notes].map((x) => String(x || "")).join(" ")) ? 2 : 1;
  // Limita pe totalul ciclului (cisplatină, etopozid): doza × administrările din ciclu, după ziua din
  // schemă („Days 1-5” → 5; decizia din 08.12.2026).
  // zilele 8/15 cu fișă separată (extraDays) se numără și ele (release 2)
  const times = DRUG_LIMITS[d.name]?.perCycleTotal ? Math.max(administrationsPerCycle(d.day), (d.skipDay1 ? 0 : 1) + (d.extraDays?.length || 0)) : 1;
  const k = perDay * times;
  const v = inLimitUnit(d.name, dose * k, pt);
  if (v !== null) {
    const a = checkMaxDose(d.name, v, schedule, d);
    const vr = inLimitUnit(d.name, (dose - ROUNDING_STEP_MG) * k, pt) as number;
    if (a.isExceeded && checkMaxDose(d.name, vr, schedule, d).isExceeded) {
      const A = a as DoseAlert;
      if (perDay === 2) return { ...A, warning: A.warning.replace(/\)/, "; 2 prize pe zi)") };
      if (times > 1)
        return {
          ...A,
          warning: A.warning.replace(/^Doza calculată de (.+?) \(/, `Doza calculată de $1 pe ciclu (${times} administrări × ${num(roundDose(dose))} mg = ${num(roundDose(dose * times))} mg, adică `),
        };
      return A;
    }
  }
  const lim = DRUG_LIMITS[d.name];
  // Auditul extern M2, M4 (13.12.2026): limita pe zi la administrarea în mai multe zile la rând –
  // 5-FU în perfuzie pe zile (doza în mg/m²/zi): 1200 mg/m²/zi; topotecan i.v. zilnic (zilele 1–5):
  // 1,5 mg/m²/zi (limita de 4 mg/m² rămâne pentru schema săptămânală). Decizia medicului.
  const daily = dailyLimitFor(d);
  if (daily) {
    const per = inLimitUnit(d.name, dose, pt);
    const perLow = inLimitUnit(d.name, dose - ROUNDING_STEP_MG, pt);
    if (per !== null && perLow !== null && perLow > daily.max) {
      const u = String(lim?.unit || "").replace(/\/day$/, "");
      return {
        isExceeded: true,
        warning: `Doza calculată de ${d.name} (${num(per, 2)} ${u}/zi) depășește limita pe zi de ${daily.max} ${u}/zi (${daily.label})`,
        suggestedAction: daily.action,
      };
    }
  }
  const total = lim?.maxTotalMg;
  if (typeof total === "number" && dose - ROUNDING_STEP_MG > total)
    return {
      isExceeded: true,
      warning: `Doza calculată de ${d.name} (${num(roundDose(dose))} mg) depășește doza totală maximă recomandată de ${total} mg`,
      suggestedAction: lim.warnings || "Verificați doza și considerați reducerea sau consultați ghidurile locale",
    };
  // Doza maximă din RCP, pe medicamentul din schemă (tisotumab 200 mg, enfortumab 125 mg,
  // dactinomicină 2 mg, trifluridină/tipiracil 80 mg pe priză; decizia din 07.12.2026). Doar avertisment.
  const cap = Number((d as { maxDoseMg?: unknown }).maxDoseMg);
  if (cap > 0 && dose - ROUNDING_STEP_MG > cap)
    return {
      isExceeded: true,
      warning: `Doza calculată de ${d.name} (${num(roundDose(dose))} mg) depășește doza maximă de ${cap} mg din RCP`,
      suggestedAction: `RCP-ul plafonează doza la ${cap} mg. Verificați doza.`,
    };
  // Doza după greutate din RCP (selpercatinib: sub 50 kg, 120 mg de două ori pe zi; decizia medicului,
  // 26.12.2026). Avertisment cu doza sugerată; doza din schemă nu se schimbă singură.
  // Durvalumab: la 30 kg sau mai puțin (36 kg la căile biliare), 20 mg/kg; tremelimumab: la 40 kg sau
  // mai puțin, 4 mg/kg (`upTo`, `mgPerKg`; 27.12.2026).
  const wd = (d as { weightDose?: { below?: number; mg?: number; upTo?: number; mgPerKg?: number; source: string } }).weightDose;
  const kg = Number(pt.weight);
  if (wd?.upTo && wd.mgPerKg && kg > 0 && kg <= wd.upTo && dose - ROUNDING_STEP_MG > wd.mgPerKg * kg)
    return {
      isExceeded: true,
      warning: `Pacientul are ${kg} kg (cel mult ${wd.upTo} kg), iar doza calculată de ${d.name} este ${dose.toFixed(0)} mg`,
      suggestedAction: `Doza sugerată: ${Math.round(wd.mgPerKg * kg)} mg (${wd.mgPerKg} mg/kg; ${wd.source}).`,
    };
  if (wd?.below && wd.mg && kg > 0 && kg < wd.below && dose - ROUNDING_STEP_MG > wd.mg)
    return {
      isExceeded: true,
      warning: `Pacientul are ${kg} kg (sub ${wd.below} kg), iar doza calculată de ${d.name} este ${dose.toFixed(0)} mg pe priză`,
      suggestedAction: `Doza sugerată: ${wd.mg} mg${TWICE_DAILY.test(String(d.day || "")) ? " de două ori pe zi" : ""} (${wd.source}).`,
    };
  return null;
}

const TWICE_DAILY = /twice daily|\bbid\b|de două ori pe zi/i;

/** Limita pe zi a medicamentului din schemă, când se aplică (vezi drug-limits.json, maxPerDay). */
function dailyLimitFor(d: Drug): { max: number; label: string; action: string } | null {
  const m = DRUG_LIMITS[d.name]?.maxPerDay;
  if (!m || !(m.value > 0)) return null;
  const applies =
    m.when === "dailyUnit"
      ? /\/day$/.test(String(d.unit || "")) && !/(?<!no |fără )bolus|push/i.test([d.administrationDuration, d.notes].map((x) => String(x || "")).join(" "))
      : m.when === "ivDailyRange"
        ? !/\b(po|oral|p\.o\.)\b/i.test(String(d.route || "")) && /days?\s*\d+\s*[-–]\s*\d+/i.test(String(d.day || ""))
        : false;
  return applies ? { max: m.value, label: m.label, action: m.action } : null;
}

// ---- dose choices ----------------------------------------------------------------------------

const NUM = "(\\d+(?:[.,]\\d+)?)";
const parseNum = (s: string): number => parseFloat(s.replace(",", "."));
const RANGE_RE = new RegExp(`^\\s*${NUM}\\s*[-–]\\s*${NUM}\\s*$`);
const LOADING_RE = new RegExp(`^\\s*${NUM}\\s*(?:mg/kg|mg/m²|mg|g)?\\s*loading\\s*,?\\s*then\\s*${NUM}`, "i");
const SLASH_RE = new RegExp(`^\\s*${NUM}\\s*/\\s*${NUM}\\s*$`);

/** A dosage that needs a choice: a range ("75-100") or loading/maintenance ("8 loading, then 6", "8/6"). */
export function choiceSpecFor(d: Pick<Drug, "dosage">, cycle = 1): ChoiceSpec | null {
  const s = String(d.dosage ?? "");
  let m = s.match(RANGE_RE);
  if (m) {
    const lo = parseNum(m[1]);
    const hi = parseNum(m[2]);
    return hi > lo
      ? { kind: "range", min: lo, max: hi, options: [{ id: "lower", value: lo }, { id: "upper", value: hi }] }
      : null;
  }
  m = s.match(LOADING_RE) || s.match(SLASH_RE);
  return m
    ? {
        kind: "loading",
        options: [{ id: "loading", value: parseNum(m[1]) }, { id: "maintenance", value: parseNum(m[2]) }],
        suggestedId: cycle <= 1 ? "loading" : "maintenance",
      }
    : null;
}

/** A chosen value is valid when finite, > 0, and inside the range / equal to an option. */
export function isValidChoice(spec: ChoiceSpec, v: number): boolean {
  if (spec.kind === "variant") return Number.isInteger(v) && spec.options.some((o) => o.value === v);
  if (!Number.isFinite(v) || v <= 0) return false;
  return spec.kind === "range" ? v >= spec.min && v <= spec.max : spec.options.some((o) => o.value === v);
}

/** Key of a dose choice in the stored choices map: "<regimenId>|<drugIndex>". */
export const choiceKey = (regimenId: string, index: number): string => `${regimenId}|${index}`;
/** Cheia alegerii variantei: "<regimenId>|<drugIndex>|v" (05.12.2026). */
export const variantKey = (regimenId: string, index: number): string => `${regimenId}|${index}|v`;

/** Alegerea variantei, dacă medicamentul are variante. */
export function variantSpecFor(d: Pick<Drug, "variants">): ChoiceSpec | null {
  return d.variants?.length ? { kind: "variant", options: d.variants.map((v, j) => ({ id: v.id, value: j, label: v.label })) } : null;
}

/**
 * Zilele 8/15 ale schemei, sortate: din medicamente și din variante. Cu `choices` (alegerile de la
 * „Calcul doze”), la o variantă aleasă contează doar zilele ei (cetuximab la 2 săptămâni: niciuna).
 */
export function possibleExtraDays(regimen: Pick<Regimen, "drugs" | "id"> | null | undefined, choices?: Record<string, number>): number[] {
  const set = new Set<number>();
  for (const [i, d] of (regimen?.drugs || []).entries()) {
    (d.extraDays || []).forEach((x) => set.add(x));
    const chosen = regimen && choices ? d.variants?.[choices[variantKey(regimen.id, i)] ?? -1] : undefined;
    (chosen ? [chosen] : d.variants || []).forEach((v) => (v.extraDays || []).forEach((x) => set.add(x)));
  }
  return [...set].sort((a, b) => a - b);
}

/** Intervalul ciclului ales prin variantă (pembrolizumab 400 mg → 42 de zile), sau null. */
export function chosenIntervalDays(regimen: Pick<Regimen, "id" | "drugs"> | null | undefined, choices: Record<string, number> | undefined): number | null {
  if (!regimen) return null;
  for (const [i, d] of regimen.drugs.entries()) {
    const v = d.variants?.[choices?.[variantKey(regimen.id, i)] ?? -1];
    if (v?.intervalDays) return v.intervalDays;
  }
  return null;
}

/**
 * The dose step for a regimen: one line per drug. Drugs whose dosage needs a choice stay at 0
 * (pendingChoice) until a valid choice is made. `bsa` is the effective BSA (cap applied by the caller).
 */
/**
 * Dozele din zilele 8/15: doza de întreținere (din încărcare/întreținere sau doza schemei), în
 * unitatea medicamentului: pe m² (cetuximab), pe kg sau fixă în mg (amivantamab, 06.12.2026).
 */
function extraAdministrations(G: Drug, spec: ChoiceSpec | null, bsa: number, weight: number, variant?: DrugVariant) {
  // „AUC2” → 2 (carboplatina în zilele 1 și 8; doza în mg vine din ziua 1)
  const maint = spec?.kind === "loading" ? spec.options.find((x) => x.id === "maintenance")!.value : parseFloat(String(G.dosage).replace(/^\s*AUC\s*/i, ""));
  const unit = String(G.unit || "");
  const per = /\/m²/.test(unit) ? bsa : /\/kg/.test(unit) ? weight : 1;
  return (G.extraDays || []).map((day) => {
    const own = variant?.extraDoses?.[String(day)];
    const dosage = typeof own === "number" && own > 0 ? own : maint;
    const dose = per > 0 ? dosage * per : 0;
    const duration = variant?.durations?.[String(day)];
    const off = (G.extraDaysOff || []).includes(day);
    return { day, dosage, calculatedDose: dose, finalDose: roundDose(dose), ...(duration ? { duration } : {}), ...(off ? { omitted: true } : {}) };
  });
}

/**
 * Varianta aleasă nu se potrivește cu pacientul (greutatea sau ciclul): textul avertismentului,
 * altfel null. Medicul decide (06.12.2026, amivantamab).
 */
export function variantMismatch(v: Pick<DrugVariant, "minWeight" | "maxWeight" | "cycleFrom" | "cycleTo"> | undefined, weight: number, cycle: number): string | null {
  if (!v) return null;
  const out: string[] = [];
  if (weight > 0 && typeof v.minWeight === "number" && weight < v.minWeight) out.push(`greutatea ${weight} kg este sub ${v.minWeight} kg`);
  if (weight > 0 && typeof v.maxWeight === "number" && weight >= v.maxWeight) out.push(`greutatea ${weight} kg este de cel puțin ${v.maxWeight} kg`);
  if (cycle > 0 && typeof v.cycleFrom === "number" && cycle < v.cycleFrom) out.push(`ciclul ${cycle} este înainte de ciclul ${v.cycleFrom}`);
  if (cycle > 0 && typeof v.cycleTo === "number" && cycle > v.cycleTo) out.push(`ciclul ${cycle} este după ciclul ${v.cycleTo}`);
  return out.length ? `Varianta aleasă nu se potrivește: ${out.join("; ")}.` : null;
}

export function calculateRegimen(regimen: Regimen, pt: DosePatient, choices: Record<string, number>, cycle: number | string, o: AlertRules = {}): DrugCalculation[] {
  return regimen.drugs.map((G0, i) => {
    // Varianta (05.12.2026): până la alegere, medicamentul rămâne fără doză (ca o doză nealeasă).
    const vSpec = variantSpecFor(G0);
    const vChosen = vSpec ? choices[variantKey(regimen.id, i)] : undefined;
    const variant = vSpec && vChosen !== undefined && isValidChoice(vSpec, vChosen) ? G0.variants![vChosen] : undefined;
    const { variants: _variants, ...plain } = G0;
    void _variants;
    const G: Drug = variant
      ? { ...plain, dosage: variant.dosage, ...(variant.extraDays ? { extraDays: variant.extraDays } : {}), ...(variant.durations?.["1"] ? { administrationDuration: variant.durations["1"] } : {}) }
      : vSpec
        ? plain
        : G0;
    const spec = choiceSpecFor(G, cycle as number);
    const chosen = choices[choiceKey(regimen.id, i)];
    const ok = !!spec && chosen !== undefined && isValidChoice(spec, chosen);
    const drug: Drug = ok ? { ...G, dosage: String(chosen) } : G;
    const pending = (!!vSpec && !variant) || (!!spec && !ok);
    const extra0 = !pending && G.extraDays?.length ? extraAdministrations(G, spec, pt.bsa, Number(pt.weight) || 0, variant) : undefined;
    const base = calculateDrugDose(drug, { ...pt, cycle: Number(cycle) || 1 }, regimen.schedule, o);
    // Doza de încărcare aleasă după primul ciclu al schemei (sau al fazei): de obicei e deja dată (auditul din
    // 29.12.2026). Doar avertisment: poate fi corectă la o reluare după o pauză lungă.
    const c = Number(cycle) || 1;
    const start = (regimen as { phase?: { fromCycle?: number } }).phase?.fromCycle || 1;
    if (!o.legacy && ok && spec!.kind === "loading" && c > start) {
      const [load, keep] = spec!.options;
      if (chosen === load.value && load.value > keep.value)
        base.adjustments = [...(base.adjustments || []), `Atenție: este aleasă doza de încărcare (${load.value} ${G.unit}) la ciclul ${c}; doza de întreținere este ${keep.value} ${G.unit}. Verificați dacă încărcarea a fost deja administrată.`];
    }
    // carboplatina AUC în zilele 1 și 8 (release 2): aceeași doză Calvert ca în ziua 1
    const extra = extra0 && String(G.unit) === "AUC" ? extra0.map((x) => ({ ...x, calculatedDose: base.calculatedDose, finalDose: base.finalDose })) : extra0;
    // ipilimumab la 6 săptămâni în cicluri de 21 de zile: în ciclurile pare, implicit „Nu se administrează”
    const n = Number(G.everyNthCycle) || 0;
    const only = Array.isArray(G.onlyCycles) && G.onlyCycles.length ? G.onlyCycles : null;
    const skipCycle = (n > 1 && ((Number(cycle) || 1) - 1) % n !== 0) || (!!only && !only.includes(Number(cycle) || 1));
    return {
      ...base,
      ...(pending ? { calculatedDose: 0, finalDose: 0 } : {}),
      drug,
      choiceSpec: spec,
      ...(vSpec ? { variantSpec: vSpec, ...(variant ? { variantId: variant.id } : {}) } : {}),
      ...((w) => (w ? { variantWarning: w } : {}))(variantMismatch(variant, Number(pt.weight) || 0, Number(cycle) || 0)),
      ...(extra ? { extraAdministrations: extra } : {}),
      pendingChoice: pending,
      originalDosage: G.dosage,
      selected: !skipCycle,
      ...(skipCycle ? { cycleSkipped: true } : {}),
      notes: "",
      administrationDuration: G.administrationDuration,
      selectedSolventType: G.availableSolvents?.[0] || "Normal Saline 0.9%",
      selectedVolume: G.availableVolumes?.[0] || 100,
      solvent: G.solvent || "Normal Saline 0.9%",
    };
  });
}

// ---- checks on the final dose ------------------------------------------------------------------

type Line = Partial<DrugCalculation> & { drug?: Partial<Drug> };

/** `legacy: true` reproduce regulile versiunii actuale, înainte de O1, M2 și LIMIT_CHANGES (doar pentru teste). */
export interface AlertRules {
  legacy?: boolean;
  /** intern: limitele vechi sunt deja active */
  inOriginalLimits?: boolean;
}

/** Verificarea dozei maxime pe doza FINALĂ (după modificări), în unitatea limitei. */
export function finalDoseAlert(q: Line | null | undefined, c: DoseContext | null | undefined, o: AlertRules = {}): DoseAlert | null {
  if (o.legacy && !o.inOriginalLimits) return withOriginalLimits(() => finalDoseAlert(q, c, { ...o, inOriginalLimits: true }));

  if (!q || q.pendingChoice || !c) return null;
  const d = (q.drug || {}) as Partial<Drug>;
  const fd = Number(q.finalDose) || 0;
  if (!(fd > 0)) return null;
  const u = (DRUG_LIMITS[d.name as string] || ({} as { unit?: string })).unit;
  let div = 1;
  if (u === "mg/m²" || u === "mg/m²/day") {
    if (!(c.bsa > 0)) return null;
    div = c.bsa;
  } else if (u === "mg/kg") {
    if (!(c.weight > 0)) return null;
    div = c.weight;
  } else if (u === "AUC") {
    if (!(c.crcl > 0)) return null;
    div = Math.min(c.crcl, GFR_CAP) + 25;
  }
  if (o.legacy) {
    const x = checkMaxDose(d.name as string, fd / div, c.schedule, d);
    return x && x.isExceeded ? x : null;
  }
  // Regulile noi: O1 (fără alarmă din rotunjire, 04.12.2026), limitele decise și doza totală
  // maximă (05.12.2026). Mesajul spune „Doza calculată”; pe fișă devine „Doza finală”.
  return limitAlert(d as Drug, fd, c, c.schedule);
}

/**
 * Doza finală peste cea mai mare doză recomandată în RCP: numai avertisment, pe ecran și pe fișă. Nu se pune nicio
 * întrebare la generare; medicul poate alege doza mai mare (decizia din 01.01.2027). O schemă poate avea valoarea
 * ei (`recommendedMax`: panitumumab 9 mg/kg la 21 de zile).
 */
export function recommendedDoseNote(q: Line | null | undefined, c: DoseContext | null | undefined): string | null {
  if (!q || q.pendingChoice || !c) return null;
  const d = (q.drug || {}) as Partial<Drug>;
  const r = RECOMMENDED_MAX.get(String(d.name || ""));
  const fd = Number(q.finalDose) || 0;
  if (!r || !(fd > 0)) return null;
  const div = r.unit === "mg/m²" ? Number(c.bsa) : r.unit === "mg/kg" ? Number(c.weight) : 1;
  const max = d.recommendedMax ?? r.max;
  if (!(div > 0) || !((fd - ROUNDING_STEP_MG) / div > max)) return null;
  // o depășire mică se scrie cu 2 zecimale: „3.62 mg/kg”, nu „3.6 mg/kg (maximum 3.6)”
  const v = fd / div;
  const value = num(v, v - max < 0.1 ? 2 : 1);
  return `Doza finală de ${d.name} (${value} ${r.unit}) depășește ${d.recommendedMax ? "doza maximă a schemei" : "cea mai mare doză recomandată în RCP"} (${num(max)} ${r.unit})`;
}

/**
 * Checks shown on the dose step and the sheet: final-dose limit (when cx is given and the dose was
 * edited), oral fixed dose changed, and solution concentration above the maximum.
 */
export function finalDoseChecks(G: Line | null | undefined, cx: DoseContext | null, o: AlertRules = {}): string[] {
  const w: string[] = [];
  if (!G || G.pendingChoice) return w;
  const d = (G.drug || {}) as Partial<Drug>;
  const fd = Number(G.finalDose);
  if (cx) {
    const fa = finalDoseAlert(G, cx, o);
    if (fa && !(G.doseAlert && Math.abs(fd - Number(G.calculatedDose)) < 0.05)) w.push(fa.warning.replace("Doza calculată", "Doza finală"));
    const rec = o.legacy ? null : recommendedDoseNote(G, cx);
    if (rec) w.push(rec);
  }
  if (/\b(po|oral|p\.o\.)\b/i.test(String(d.route || "")) && d.unit === "mg") {
    // M2: la o doză aleasă dintr-un interval (ex. niraparib 200–300 mg), doza din protocol e
    // cea aleasă; altfel, valoarea din protocol (acum se compara mereu cu prima valoare).
    const p = parseFloat(String(G.choiceSpec && !o.legacy ? d.dosage : (G.originalDosage ?? d.dosage)).replace(",", "."));
    if (Number.isFinite(p) && Number.isFinite(fd) && Math.abs(fd - p) > 0.05)
      w.push(`Medicament oral cu doză fixă: doza de pe fișă (${fd} mg) diferă de doza din protocol (${p} mg).`);
  }
  const lim = DRUG_LIMITS[d.name as string];
  if (lim && lim.maxConcentration) {
    const v = Number(G.selectedVolume ?? G.volume);
    if (v > 0 && fd > 0 && fd / v > lim.maxConcentration)
      w.push(
        `Concentrație ${o.legacy ? (fd / v).toFixed(2) : num(fd / v, 2)} ${lim.concentrationUnit || "mg/mL"} în ${v} mL: depășește ${lim.maxConcentration} ${lim.concentrationUnit || "mg/mL"}. Alege un volum de solvent mai mare.`,
      );
  }
  return w;
}

/** The "⚠ …" note printed on the sheet for a drug line (undefined when there is nothing to say). */
export function sheetNote(q: Line, c: DoseContext | null, o: AlertRules = {}): string | undefined {
  const fa = finalDoseAlert(q, c, o);
  const w = [...(q.adjustments || []), fa ? fa.warning.replace("Doza calculată", "Doza finală") : null, o.legacy ? null : recommendedDoseNote(q, c), ...finalDoseChecks(q, null, o)].filter(Boolean);
  return w.length ? "⚠ " + w.join(" • ") : undefined;
}
