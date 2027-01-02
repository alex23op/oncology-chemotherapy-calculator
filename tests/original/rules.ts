// Regulile versiunii vechi a aplicației: schemele, limitele și regulile renale de dinaintea deciziilor medicului.
// Numai pentru teste (comparația exactă cu versiunea veche); nu ajung în oncologie.html (02.01.2027).
// La import, se leagă de nucleu prin setOriginalRules.
import { CANCER_TYPES, DRUG_LIMITS, setOriginalRules } from "../../src/core/data";
import { checkMaxDose, inLimitUnit, isAucDose, type DoseResult } from "../../src/core/dose";
import type { CancerType, Drug, LimitInfo, Regimen } from "../../src/core/types";
import limitChangesJson from "./limit-changes.json";
import regimenChangesJson from "./regimen-changes.json";
import removedJson from "./removed-fields.json";
import renalJson from "./renal-rules.json";

/** Textele scoase din aplicație pe 02.01.2027 (nu se afișau; și premedicația veche a schemelor), la schemele care nu sunt în regimen-changes.json. */
type Removed = Record<string, unknown> & { drugs?: Record<string, Partial<Drug>> };
function withRemoved(r: Regimen): Regimen {
  const x = (removedJson as unknown as Record<string, Removed>)[r.id];
  if (!x) return r;
  const { drugs, ...fields } = x;
  return { ...r, ...fields, drugs: r.drugs.map((d, i) => ({ ...d, ...drugs?.[i] })) };
}

/** O schemă veche, fără textele scoase din aplicație. */
export function withoutRemoved(r: Regimen): Regimen {
  const { eligibilityCriteria: _e, responseRates: _r, mechanismOfAction: _m, premedications: _p, drugInteractions: _i, ...rest } = r;
  return { ...rest, drugs: r.drugs.map(({ mechanismOfAction: _a, monitoring: _b, ...d }: Drug & Record<string, unknown>) => d as unknown as Drug) } as Regimen;
}

// Schemele schimbate prin decizia medicului (05.12.2026), cu forma lor de dinainte („from”; null
// = schemă nouă). Folosit de teste: comparația exactă cu versiunea veche se face pe forma veche.
export interface RegimenChange {
  id: string;
  date: string;
  reason: string;
  from: Regimen | null;
  /** schimbările ulterioare ale aceleiași scheme (de exemplu descrierea, 06.12.2026) */
  also?: { date: string; reason: string }[];
}
export const REGIMEN_CHANGES = regimenChangesJson as unknown as RegimenChange[];

/** Schemele în forma versiunii vechi (pentru teste): cele schimbate revin, cele noi lipsesc. */
export function originalCancerTypes(): CancerType[] {
  const byId = new Map(REGIMEN_CHANGES.map((c) => [c.id, c.from]));
  return CANCER_TYPES.map((g) => ({
    ...g,
    regimens: g.regimens.flatMap((r) => (byId.has(r.id) ? (byId.get(r.id) ? [byId.get(r.id) as Regimen] : []) : [withRemoved(r)])),
  }));
}

// Valorile clinice schimbate față de versiunea actuală, cu data și decizia (vezi fișierul).
export interface LimitChange {
  drug: string;
  path: string[];
  /** valoarea veche; null = câmpul nu exista */
  from: unknown;
  to: unknown;
  date: string;
  reason: string;
}
export const LIMIT_CHANGES = limitChangesJson as LimitChange[];

/**
 * Rulează `fn` cu limitele versiunii actuale (înainte de LIMIT_CHANGES), apoi pune la loc
 * limitele noi. Doar pentru teste: comparația exactă cu versiunea actuală. Doar pentru cod
 * sincron (nu pentru funcții async).
 */
const limitSlot = (c: LimitChange) => {
  let o = DRUG_LIMITS[c.drug] as unknown as Record<string, unknown>;
  for (const k of c.path.slice(0, -1)) o = o[k] as Record<string, unknown>;
  return { o, k: c.path[c.path.length - 1] };
};
/** Valorile din drug-limits.json la încărcare (înaintea oricărui apel withOriginalLimits). */
export const LIMIT_VALUES_AT_LOAD = LIMIT_CHANGES.map((c) => {
  const { o, k } = limitSlot(c);
  return o[k];
});
export function withOriginalLimits<T>(fn: () => T): T {
  let saved: unknown[] = [];
  if (originalDepth++ === 0)
    saved = LIMIT_CHANGES.map((c) => {
      const { o, k } = limitSlot(c);
      const cur = k in o ? o[k] : ABSENT;
      if (c.from === null) delete o[k];
      else o[k] = structuredClone(c.from); // copie: o modificare nu atinge limit-changes.json
      return cur;
    });
  try {
    return fn();
  } finally {
    // se pun la loc valorile de dinainte de apel (nu cele din fișierul de schimbări)
    if (--originalDepth === 0)
      // în ordine inversă: două schimbări pe același câmp se desfac corect
      for (let i = LIMIT_CHANGES.length - 1; i >= 0; i--) {
        const { o, k } = limitSlot(LIMIT_CHANGES[i]);
        if (saved[i] === ABSENT) delete o[k];
        else o[k] = saved[i];
      }
  }
}
let originalDepth = 0;
const ABSENT = Symbol("absent");

export interface RenalBand {
  min?: number;
  max: number;
  factor: number;
}
export const RENAL_RULES = renalJson as unknown as {
  bands: Record<string, RenalBand[]>;
  belowRuleRange: Record<string, number>;
  noRuleWarningBelow: number;
  noRuleExemptNamePattern: string;
};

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

/** Sfârșitul vechi al lui calculateDrugDose: regulile renale și verificarea limitei. */
function finishDose(d: Drug, dose: number, notes: string[], { bsa, weight, crcl }: { bsa: number; weight: number; crcl: number }, schedule?: string): DoseResult {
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

setOriginalRules({ withLimits: withOriginalLimits, active: () => originalDepth > 0, finishDose });
