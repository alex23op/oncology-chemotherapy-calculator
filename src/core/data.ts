// Typed access to the clinical reference data (src/core/data/*.json). These files are the
// editable source of truth; values may change only with the physician's confirmation.
import regimensJson from "./data/regimens.json";
import limitsJson from "./data/drug-limits.json";
import cumulativeJson from "./data/cumulative-drugs.json";
import renalJson from "./data/renal-rules.json";
import validationLimitsJson from "./data/validation-limits.json";
import validationMessagesJson from "./data/validation-messages.ro.json";
import treatmentJson from "./data/treatment-catalog.json";
import type { CancerType, LimitInfo, Regimen } from "./types";

export const CANCER_TYPES = regimensJson as unknown as CancerType[];
export const DRUG_LIMITS = limitsJson as unknown as Record<string, LimitInfo>;

// Schemele schimbate prin decizia medicului (05.12.2026), cu forma lor de dinainte („from”; null
// = schemă nouă). Folosit de teste: comparația exactă cu versiunea veche se face pe forma veche.
import regimenChangesJson from "./data/regimen-changes.json";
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
    regimens: g.regimens.flatMap((r) => (byId.has(r.id) ? (byId.get(r.id) ? [byId.get(r.id) as Regimen] : []) : [r])),
  }));
}

// Valorile clinice schimbate față de versiunea actuală, cu data și decizia (vezi fișierul).
import limitChangesJson from "./data/limit-changes.json";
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
/** Adevărat în interiorul withOriginalLimits (regulile versiunii vechi, doar pentru teste). */
export const inOriginalLimits = (): boolean => originalDepth > 0;
const ABSENT = Symbol("absent");

export interface CumulativeDrug {
  key: string; // English drug name (lookup key)
  label: string; // Romanian label
  match: string; // lower-case substring matched in drug names
  abs?: boolean; // counted in absolute units (bleomycin), not per m²
}
export const CUMULATIVE_DRUGS = cumulativeJson as CumulativeDrug[];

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

export const VALIDATION_LIMITS = validationLimitsJson as {
  weight: { min: number; max: number };
  height: { min: number; max: number };
  age: { min: number; max: number };
  bsa: { min: number; max: number };
  creatinineClearance: { min: number };
  creatinine: { min: number; max: number };
};

export const VALIDATION_MESSAGES = validationMessagesJson as Record<string, string | Record<string, string>>;

export const TREATMENT_CATALOG = treatmentJson as {
  baseAnalyses: string[];
  immunoAnalyses: string[];
  analysesByTreatment: Record<string, string[]>;
  markersBySubtype: Record<string, string[]>;
  immunotherapyPattern: string;
  her2DrugPattern: string;
  her2AntibodyPattern: string;
  anthracyclinePattern: string;
};

// Romanian display names of the regimen drugs (decision O16, list checked by the physician on
// 04.12.2026). Display only: the English names stay the keys for limits, renal rules,
// cumulative doses and saved data. Names absent here are shown unchanged.
import drugDisplayNamesJson from "./data/drug-display-names.ro.json";
export const DRUG_DISPLAY_NAMES_RO = drugDisplayNamesJson as Record<string, string>;
export function drugDisplayName(key: string): string {
  return Object.prototype.hasOwnProperty.call(DRUG_DISPLAY_NAMES_RO, key) ? DRUG_DISPLAY_NAMES_RO[key] : key;
}

// Numele medicamentelor din mesajele alarmelor și din notele renale („Doza calculată de
// Cyclophosphamide …”), înlocuite cu numele românești din aceeași listă verificată – doar la
// afișare și pe fișă (decizia din 05.12.2026). Mesajele din date rămân neschimbate.
const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Limitele cuvântului țin cont de literele românești (\p{L}), ca funcția să poată fi aplicată și
// pe un text deja tradus fără să-l strice („Carboplatină” nu devine „Carboplatinăă”).
const NAMES_RE = new RegExp(
  `(?<![\\p{L}\\p{N}_-])(${Object.keys(DRUG_DISPLAY_NAMES_RO).sort((a, b) => b.length - a.length).map(escRe).join("|")})(?![\\p{L}\\p{N}_])`,
  "gu",
);
export function drugNamesInText(text: string): string {
  return text.replace(NAMES_RE, (m) => DRUG_DISPLAY_NAMES_RO[m] ?? m);
}

// Textele clinice din datele schemelor, traduse doar pentru afișare (partea 1, verificată de
// utilizator pe 04.12.2026). Originalul rămâne în date și în fișele salvate; un text care nu
// e în listă se afișează neschimbat.
import clinicalTextJson from "./data/clinical-text.ro.json";
export type ClinicalTextKind =
  | "cancerTypes"
  | "subtypes"
  | "days"
  | "durations"
  | "dilutions"
  | "categories"
  | "linesOfTherapy"
  | "biomarkerStatus"
  | "biomarkerNames"
  | "riskLevels"
  | "riskTexts"
  // traducerile, partea 2 (etapa 5, L7): doar la afișare; originalul în engleză rămâne valoarea
  // internă (limita de doză și intervalul ciclului citesc „schedule”)
  | "limitWarnings"
  | "schedules"
  | "drugNotes"
  | "regimenDescriptions";
export const CLINICAL_TEXT_RO = clinicalTextJson as unknown as Partial<Record<ClinicalTextKind, Record<string, string>>> & Record<"cancerTypes" | "subtypes" | "days" | "durations" | "dilutions" | "categories" | "linesOfTherapy" | "biomarkerStatus" | "biomarkerNames", Record<string, string>>;
export function clinicalText(kind: ClinicalTextKind, original: string | undefined | null): string {
  const v = String(original ?? "");
  const m = CLINICAL_TEXT_RO[kind];
  return m && Object.prototype.hasOwnProperty.call(m, v) ? m[v] : v;
}

// Catalogul tratamentului suportiv (pasul 3) și numele în engleză ale medicamentelor, folosite
// la căutare; identice cu versiunea actuală.
import supportiveCatalogJson from "./data/supportive-catalog.json";
import supportiveNameMapJson from "./data/supportive-name-map.json";
import pevSolventsJson from "./data/pev-solvents.json";
export const SUPPORTIVE_CATALOG = supportiveCatalogJson as unknown as { id: string; name: string; agents: Record<string, unknown>[] }[];
export const SUPPORTIVE_NAME_MAP = supportiveNameMapJson as Record<string, string>;
export const PEV_SOLVENTS = pevSolventsJson as { value: string; key: string }[];
