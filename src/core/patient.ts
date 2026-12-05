// Patient-level calculations and validation: BSA (DuBois), creatinine clearance (Cockcroft-Gault),
// input validation, Romanian CNP validation, name helpers.
import { VALIDATION_LIMITS as L, VALIDATION_MESSAGES } from "./data";
import { nameKey } from "./text";

const LB_TO_KG = 0.453592;
export const IN_TO_CM = 2.54;
export const UMOL_PER_MGDL = 88.4;

/** Weight in kg (lbs converted); non-finite -> 0. */
export function weightKg(value: number, unit?: string): number {
  const n = Number.isFinite(value) ? value : 0;
  return unit === "lbs" ? n * LB_TO_KG : n;
}

/** DuBois BSA in m², clamped to 0.3–3.5 and rounded to 2 decimals; 0 when inputs are missing. */
export function bsaDuBois(weight: number, height: number, weightUnit?: string, heightUnit?: string): number {
  if (!weight || !height || weight <= 0 || height <= 0) return 0;
  const kg = weightUnit === "lbs" ? weight * LB_TO_KG : weight;
  const cm = heightUnit === "inches" ? height * IN_TO_CM : height;
  if (kg <= 0 || cm <= 0) return 0;
  const bsa = 0.007184 * Math.pow(cm, 0.725) * Math.pow(kg, 0.425);
  return Math.round(Math.max(0.3, Math.min(3.5, bsa)) * 100) / 100;
}

/**
 * Cockcroft-Gault creatinine clearance in mL/min with ACTUAL body weight, ×0.85 for women,
 * clamped to 0–300 and rounded to 2 decimals; 0 when any input is missing.
 */
export function crclCockcroftGault(
  age: number,
  weight: number,
  creatinine: number,
  sex: string,
  weightUnit?: string,
  creatinineUnit?: string,
): number {
  if (!age || !weight || !creatinine || !sex || age <= 0 || weight <= 0 || creatinine <= 0) return 0;
  const kg = weightUnit === "lbs" ? weight * LB_TO_KG : weight;
  const mgdl = creatinineUnit === "μmol/L" ? creatinine / UMOL_PER_MGDL : creatinine;
  if (kg <= 0 || mgdl <= 0) return 0;
  const factor = sex === "female" ? 0.85 : 1;
  const crcl = ((140 - age) * kg * factor) / (72 * mgdl);
  return Math.round(Math.max(0, Math.min(300, crcl)) * 100) / 100;
}

// ---- validation -------------------------------------------------------------------------

function msg(key: string, vars: Record<string, number> = {}): string {
  const t = VALIDATION_MESSAGES[key];
  const s = typeof t === "string" ? t : key;
  return s.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? String(vars[k]) : ""));
}

export interface PatientInput {
  weight?: string | number;
  height?: string | number;
  age?: string | number;
  creatinine?: string | number;
  weightUnit?: string;
  heightUnit?: string;
  creatinineUnit?: string;
  bsa?: number;
  creatinineClearance?: number;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/** Validates patient inputs. Errors block; warnings inform. Empty fields are not checked. */
export function validatePatient(t: PatientInput): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (t.weight) {
    const r = parseFloat(String(t.weight));
    if (isNaN(r)) errors.push(msg("weightNaN"));
    else {
      const kg = t.weightUnit === "lbs" ? r * LB_TO_KG : r;
      if (kg < L.weight.min) errors.push(msg("weightMin", { min: L.weight.min }));
      else if (kg > L.weight.max) errors.push(msg("weightMax", { max: L.weight.max }));
      if (kg < 10) warnings.push(msg("pediatricWeight"));
      else if (kg > 150) warnings.push(msg("highWeight", { bsaCap: 2.2 }));
    }
  }
  if (t.height) {
    const r = parseFloat(String(t.height));
    if (isNaN(r)) errors.push(msg("heightNaN"));
    else {
      const cm = t.heightUnit === "inches" ? r * IN_TO_CM : r;
      if (cm < L.height.min) errors.push(msg("heightMin", { min: L.height.min }));
      else if (cm > L.height.max) errors.push(msg("heightMax", { max: L.height.max }));
    }
  }
  if (t.age) {
    const r = parseFloat(String(t.age));
    if (isNaN(r)) errors.push(msg("ageNaN"));
    else {
      if (r < L.age.min) errors.push(msg("ageMin", { min: L.age.min }));
      else if (r > L.age.max) errors.push(msg("ageMax", { max: L.age.max }));
      if (r < 18) warnings.push(msg("pediatricPatient"));
      else if (r > 75) warnings.push(msg("elderlyPatient"));
    }
  }
  if (t.bsa) {
    if (t.bsa < L.bsa.min) warnings.push(msg("bsaLow"));
    else if (t.bsa > L.bsa.max) warnings.push(msg("bsaHigh"));
  }
  if (t.creatinineClearance) {
    if (t.creatinineClearance < L.creatinineClearance.min) warnings.push(msg("crclSevere"));
    else if (t.creatinineClearance < 30) warnings.push(msg("crclModerateSevere"));
    else if (t.creatinineClearance < 60) warnings.push(msg("crclMildModerate"));
  }
  if (t.creatinine) {
    const r = parseFloat(String(t.creatinine));
    if (isNaN(r)) errors.push(msg("creatinineNaN"));
    else {
      const mgdl = t.creatinineUnit === "μmol/L" ? r / UMOL_PER_MGDL : r;
      if (mgdl < L.creatinine.min) warnings.push(msg("creatinineLow"));
      else if (mgdl > L.creatinine.max) warnings.push(msg("creatinineHigh"));
    }
  }
  return { isValid: errors.length === 0, errors, warnings };
}

/** validatePatient that never throws (a missing object counts as valid). */
export function validatePatientSafe(t: PatientInput | null | undefined): { isValid: boolean; errors: string[]; warnings?: string[] } {
  try {
    return t ? validatePatient(t) : { isValid: true, errors: [] };
  } catch {
    return { isValid: true, errors: [] };
  }
}

// ---- CNP ----------------------------------------------------------------------------------

/** Digits only, at most 13. */
export function sanitizeCnp(s: string | null | undefined): string {
  return s ? s.replace(/\D/g, "").slice(0, 13) : "";
}

const CNP_WEIGHTS = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];
function cnpCheckDigit(first12: string): number {
  const e = CNP_WEIGHTS.reduce((n, w, i) => n + w * Number(first12[i]), 0) % 11;
  return e === 10 ? 1 : e;
}
function isRealDate(y: number, m: number, d: number): boolean {
  const r = new Date(y, m - 1, d);
  return r.getFullYear() === y && r.getMonth() === m - 1 && r.getDate() === d;
}

export type CnpReason = "length" | "sex" | "date" | "county" | "checksum";

/** Romanian CNP: 13 digits, sex/century digit, real birth date, county 01–46/51/52, check digit. */
export function validateCnp(s: string | null | undefined): { isValid: true } | { isValid: false; reason: CnpReason } {
  const e = sanitizeCnp(s);
  if (e.length !== 13) return { isValid: false, reason: "length" };
  const sex = Number(e[0]);
  if (sex < 1) return { isValid: false, reason: "sex" };
  const yy = Number(e.slice(1, 3));
  const mm = Number(e.slice(3, 5));
  const dd = Number(e.slice(5, 7));
  const years = sex <= 2 ? [1900 + yy] : sex <= 4 ? [1800 + yy] : sex <= 6 ? [2000 + yy] : [1900 + yy, 2000 + yy];
  if (!years.some((y) => isRealDate(y, mm, dd))) return { isValid: false, reason: "date" };
  const county = Number(e.slice(7, 9));
  if (!((county >= 1 && county <= 46) || county === 51 || county === 52)) return { isValid: false, reason: "county" };
  return cnpCheckDigit(e.slice(0, 12)) !== Number(e[12]) ? { isValid: false, reason: "checksum" } : { isValid: true };
}

export function cnpMessage(reason: string | undefined): string {
  switch (reason) {
    case "length":
      return "Vă rugăm să introduceți un CNP valid de 13 cifre";
    case "sex":
      return "CNP invalid: prima cifră trebuie să fie între 1 și 9";
    case "date":
      return "CNP invalid: data nașterii din CNP nu este o dată reală. Verificați cifrele 2–7";
    case "county":
      return "CNP invalid: codul județului (cifrele 8–9) nu este valid";
    case "checksum":
      return "CNP invalid: cifra de control nu corespunde. Verificați dacă ați introdus corect toate cifrele";
    default:
      return "CNP invalid";
  }
}

// ---- names ---------------------------------------------------------------------------------

/** Removes characters and patterns that could carry markup or script. */
export function sanitizeText(t: unknown): string {
  return !t || typeof t !== "string"
    ? ""
    : t.replace(/[<>"]/g, "").replace(/javascript:/gi, "").replace(/on\w+\s*=/gi, "").replace(/\s+/g, " ").trim();
}

/** Keeps letters, marks, spaces, hyphen, apostrophes and dot (person names). */
export function sanitizeName(t: unknown): string {
  return !t || typeof t !== "string" ? "" : t.replace(/[^\p{L}\p{M}\s\-'’.]/gu, "").replace(/\s+/g, " ").trim();
}

/** "Last First" (the order used everywhere in the app). */
export function fullName(first = "", last = ""): string {
  const f = first.trim();
  const l = last.trim();
  return !f && !l ? "" : f ? (l ? `${l} ${f}` : f) : l;
}

/** Identity key of a patient: CNP digits, or the name key when there is no CNP. */
export function patientIdentity(d: { cnp?: string; fullName?: string } | null | undefined): string {
  return d ? String(d.cnp || "").replace(/\D/g, "") || nameKey(String(d.fullName || "")) : "";
}

// ---- IMC (decizia M8) ---------------------------------------------------------------------

/** IMC în kg/m², rotunjit la o zecimală; 0 când lipsesc datele. */
export function bmi(weight: number, height: number, weightUnit?: string, heightUnit?: string): number {
  return Math.round(bmiExact(weight, height, weightUnit, heightUnit) * 10) / 10;
}
function bmiExact(weight: number, height: number, weightUnit?: string, heightUnit?: string): number {
  if (!weight || !height || weight <= 0 || height <= 0) return 0;
  const kg = weightUnit === "lbs" ? weight * LB_TO_KG : weight;
  const m = (heightUnit === "inches" ? height * IN_TO_CM : height) / 100;
  if (!(kg > 0) || !(m > 0)) return 0;
  return kg / (m * m);
}

/**
 * Avertismentul M8: la IMC peste 30, dozele se calculează în continuare cu greutatea reală
 * (decizia din 2026); medicul este doar atenționat. Altfel, null.
 */
export function bmiWarning(weight: number, height: number, weightUnit?: string, heightUnit?: string): string | null {
  // Pragul se compară cu valoarea exactă (IMC 30,04 e peste 30); afișarea e rotunjită.
  if (!(bmiExact(weight, height, weightUnit, heightUnit) > 30 + 1e-9)) return null; // toleranță pentru rotunjirea în virgulă mobilă
  const v = bmi(weight, height, weightUnit, heightUnit);
  return `IMC ${v.toFixed(1).replace(".", ",")} kg/m² (peste 30). Dozele se calculează cu greutatea reală.`;
}

/** Creatinina serică în mg/dL (0 când lipsește sau nu e un număr). */
export function creatinineMgDl(value: unknown, unit?: string): number {
  const v = parseFloat(String(value ?? ""));
  if (!(v > 0)) return 0;
  return /mol/i.test(String(unit || "")) ? v / UMOL_PER_MGDL : v;
}
