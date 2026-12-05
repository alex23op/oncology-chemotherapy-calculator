// Dose engine: per-drug calculation (BSA / weight / Calvert), renal warnings, maximum-dose check,
// dose choices (ranges, loading/maintenance), and checks on the final (possibly edited) dose.
// The app never changes a dose by itself: renal rules and limits only produce warnings.
import { DRUG_LIMITS, RENAL_RULES, withOriginalLimits } from "./data";
import type { ChoiceSpec, DoseAlert, DoseContext, Drug, DrugCalculation, Regimen } from "./types";

const GFR_CAP = 125; // Calvert: GFR capped at 125 mL/min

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
  if (typeof mp === "number") max = mp;
  else if (mp && typeof mp === "object") {
    const s = String(schedule || "").toLowerCase();
    const details = drug
      ? [drug.administrationDuration, drug.notes, drug.unit, drug.day].map((x) => String(x || "")).join(" ").toLowerCase()
      : "";
    if ("continuous" in mp) {
      max = isContinuousAdministration(details) ? mp.continuous : mp.bolus;
    } else if ("weekly" in mp) {
      const k = s.includes("weekly") ? "weekly" : s.includes("q3w") ? "q3w" : s.includes("q14d") ? "q14d" : "q3w";
      max = mp[k] ?? Math.max(...Object.values(mp));
    } else max = Math.max(...Object.values(mp));
  } else return { isExceeded: false };
  return value > max
    ? {
        isExceeded: true,
        warning: `Doza calculată de ${name} (${value.toFixed(1)} ${r.unit}) depășește limita recomandată de ${max} ${r.unit}`,
        suggestedAction: r.warnings || "Verificați doza și considerați reducerea sau consultați ghidurile locale",
      }
    : { isExceeded: false };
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
    /continu|\/day|\b\d{2,}\s*h\b|days?\s*\d+\s*[-–]\s*\d+/.test(d) ||
    /pe zi|\b\d{2,}\s*(de\s+)?ore\b/.test(d)
  );
}

/** True when there is no maximum-dose data for this drug. */
export const hasNoLimit = (name: unknown): boolean => !DRUG_LIMITS[String(name || "")];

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
}

/** Calculates one drug's dose for a patient. Warnings go to `adjustments`; the dose is never reduced. */
export function calculateDrugDose(d: Drug, pt: DosePatient, schedule?: string, o: AlertRules = {}): DoseResult {
  const { bsa, weight, crcl } = pt;
  let dose = 0;
  const notes: string[] = [];
  if (isAucDose(d)) {
    const auc = aucValue(d.dosage);
    if (crcl > 0) {
      if (auc > 0) dose = calvertDose(d, auc, crcl);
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
  const alert = o.legacy ? withOriginalLimits(() => checkMaxDose(d.name, lu(dose), schedule, d)) : checkMaxDose(d.name, lu(dose), schedule, d);
  // O1: o depășire de cel mult pasul de rotunjire (0,05 mg), de exemplu din BSA-ul rotunjit, nu
  // e o depășire reală (decizia din 04.12.2026).
  if (alert.isExceeded && !o.legacy && !checkMaxDose(d.name, lu(dose - ROUNDING_STEP_MG), schedule, d).isExceeded)
    return { calculatedDose: dose, finalDose: Math.round(dose * 10) / 10, reductionPercentage: 0, doseAlert: undefined, concentrationAlert: undefined, adjustments: notes.length ? notes : undefined };
  return {
    calculatedDose: dose,
    finalDose: Math.round(dose * 10) / 10,
    reductionPercentage: 0,
    doseAlert: alert.isExceeded ? alert : undefined,
    concentrationAlert: undefined,
    adjustments: notes.length ? notes : undefined,
  };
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
  if (!Number.isFinite(v) || v <= 0) return false;
  return spec.kind === "range" ? v >= spec.min && v <= spec.max : spec.options.some((o) => o.value === v);
}

/** Key of a dose choice in the stored choices map: "<regimenId>|<drugIndex>". */
export const choiceKey = (regimenId: string, index: number): string => `${regimenId}|${index}`;

/**
 * The dose step for a regimen: one line per drug. Drugs whose dosage needs a choice stay at 0
 * (pendingChoice) until a valid choice is made. `bsa` is the effective BSA (cap applied by the caller).
 */
export function calculateRegimen(regimen: Regimen, pt: DosePatient, choices: Record<string, number>, cycle: number | string, o: AlertRules = {}): DrugCalculation[] {
  return regimen.drugs.map((G, i) => {
    const spec = choiceSpecFor(G, cycle as number);
    const chosen = choices[choiceKey(regimen.id, i)];
    const ok = !!spec && chosen !== undefined && isValidChoice(spec, chosen);
    const drug: Drug = ok ? { ...G, dosage: String(chosen) } : G;
    const pending = !!spec && !ok;
    return {
      ...calculateDrugDose(drug, pt, regimen.schedule, o),
      ...(pending ? { calculatedDose: 0, finalDose: 0 } : {}),
      drug,
      choiceSpec: spec,
      pendingChoice: pending,
      originalDosage: G.dosage,
      selected: true,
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

/** Pasul de rotunjire al dozelor (mg), sub care o depășire a limitei nu e semnalată (O1). */
export const ROUNDING_STEP_MG = 0.05;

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
  const x = checkMaxDose(d.name as string, fd / div, c.schedule, d);
  if (!x || !x.isExceeded) return null;
  if (o.legacy) return x;
  // O1: o depășire de cel mult pasul de rotunjire al dozei (0,05 mg) nu e o depășire reală
  // (doza din protocol egală cu limita, rotunjită în sus). Decizia din 04.12.2026.
  const beyondRounding = checkMaxDose(d.name as string, (fd - ROUNDING_STEP_MG) / div, c.schedule, d);
  return beyondRounding && beyondRounding.isExceeded ? x : null;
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
        `Concentrație ${(fd / v).toFixed(2)} ${lim.concentrationUnit || "mg/mL"} în ${v} mL: depășește ${lim.maxConcentration} ${lim.concentrationUnit || "mg/mL"}. Alege un volum de solvent mai mare.`,
      );
  }
  return w;
}

/** The "⚠ …" note printed on the sheet for a drug line (undefined when there is nothing to say). */
export function sheetNote(q: Line, c: DoseContext | null, o: AlertRules = {}): string | undefined {
  const fa = finalDoseAlert(q, c, o);
  const w = [...(q.adjustments || []), fa ? fa.warning.replace("Doza calculată", "Doza finală") : null, ...finalDoseChecks(q, null, o)].filter(Boolean);
  return w.length ? "⚠ " + w.join(" • ") : undefined;
}
