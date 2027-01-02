// Typed access to the clinical reference data (src/core/data/*.json). These files are the
// editable source of truth; values may change only with the physician's confirmation.
import regimensJson from "./data/regimens.json";
import limitsJson from "./data/drug-limits.json";
import cumulativeJson from "./data/cumulative-drugs.json";
import validationLimitsJson from "./data/validation-limits.json";
import validationMessagesJson from "./data/validation-messages.ro.json";
import treatmentJson from "./data/treatment-catalog.json";
import type { CancerType, Drug, LimitInfo } from "./types";
import type { DoseResult } from "./dose";

export const CANCER_TYPES = regimensJson as unknown as CancerType[];
export const DRUG_LIMITS = limitsJson as unknown as Record<string, LimitInfo>;

/**
 * Regulile versiunii vechi, puse numai de teste (tests/original/rules.ts), pentru comparația exactă cu ea.
 * În aplicație rămâne gol: schemele, limitele și regulile renale vechi nu se mai livrează (02.01.2027).
 */
export interface OriginalRules {
  /** rulează `fn` cu limitele vechi */
  withLimits<T>(fn: () => T): T;
  /** limitele vechi sunt active acum */
  active(): boolean;
  /** restul calculului vechi: regulile renale și limita */
  finishDose(d: Drug, dose: number, notes: string[], pt: { bsa: number; weight: number; crcl: number }, schedule?: string): DoseResult;
}
let original: OriginalRules | undefined;
export const setOriginalRules = (r: OriginalRules): void => void (original = r);
export const originalRules = (): OriginalRules => {
  if (!original) throw new Error("Regulile versiunii vechi sunt numai în teste (tests/original/rules.ts)");
  return original;
};
/** Adevărat numai în teste, cât timp limitele vechi sunt active. */
export const inOriginalLimits = (): boolean => !!original?.active();

export interface CumulativeDrug {
  key: string; // English drug name (lookup key)
  label: string; // Romanian label
  match: string; // lower-case substring matched in drug names
  abs?: boolean; // counted in absolute units (bleomycin), not per m²
}
export const CUMULATIVE_DRUGS = cumulativeJson as CumulativeDrug[];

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
