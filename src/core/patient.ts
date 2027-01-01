// Patient-level calculations and validation: BSA (DuBois), creatinine clearance (Cockcroft-Gault),
// input validation, Romanian CNP validation, name helpers.
import { VALIDATION_LIMITS as L, VALIDATION_MESSAGES } from "./data";
import { num } from "./format";
import { nameKey } from "./text";

const LB_TO_KG = 0.453592;
export const IN_TO_CM = 2.54;
export const UMOL_PER_MGDL = 88.4;

/** Weight in kg (lbs converted); non-finite -> 0. */
export function weightKg(value: number, unit?: string): number {
  const n = Number.isFinite(value) ? value : 0;
  return unit === "lbs" ? n * LB_TO_KG : n;
}

/** Intervalul obișnuit al suprafeței corporale; în afara lui, avertisment și confirmare (H3). */
export const BSA_RANGE = { min: 0.3, max: 3.5 } as const;
/** Plafonul suprafeței corporale (comutatorul „Aplică prag BSA”), același în toate mesajele (H3). */
export const BSA_CAP = 2;

/**
 * DuBois BSA in m², not rounded (B-14, 01.01.2027; shown with 2 decimals); 0 when inputs are missing.
 *
 * Intentional change (H3, auditul terț, 06.12.2026): the value is no longer clamped to 0.3–3.5
 * (a clamped BSA silently changed the dose). Outside that range the patient validation raises a
 * critical warning and the sheet asks for confirmation. `{ legacy: true }`: the old clamped value.
 */
export function bsaDuBois(weight: number, height: number, weightUnit?: string, heightUnit?: string, o: { legacy?: boolean } = {}): number {
  if (!weight || !height || weight <= 0 || height <= 0) return 0;
  const kg = weightUnit === "lbs" ? weight * LB_TO_KG : weight;
  const cm = heightUnit === "inches" ? height * IN_TO_CM : height;
  if (kg <= 0 || cm <= 0) return 0;
  const bsa = 0.007184 * Math.pow(cm, 0.725) * Math.pow(kg, 0.425);
  if (!o.legacy && !Number.isFinite(bsa)) return 0;
  return o.legacy ? Math.round(Math.max(BSA_RANGE.min, Math.min(BSA_RANGE.max, bsa)) * 100) / 100 : bsa;
}

/**
 * Cockcroft-Gault creatinine clearance in mL/min with ACTUAL body weight, ×0.85 for women,
 * clamped to 0–300, not rounded (B-14, 01.01.2027; `legacy`: rounded to 2 decimals); 0 when any input is missing.
 */
export function crclCockcroftGault(
  age: number,
  weight: number,
  creatinine: number,
  sex: string,
  weightUnit?: string,
  creatinineUnit?: string,
  o: { legacy?: boolean } = {},
): number {
  if (!age || !weight || !creatinine || !sex || age <= 0 || weight <= 0 || creatinine <= 0) return 0;
  const kg = weightUnit === "lbs" ? weight * LB_TO_KG : weight;
  const mgdl = creatinineUnit === "μmol/L" ? creatinine / UMOL_PER_MGDL : creatinine;
  if (kg <= 0 || mgdl <= 0) return 0;
  // „F” / „feminin” din datele vechi sau importate sunt tot feminin (auditul extern, 13.12.2026)
  const factor = /^(female|f|feminin)$/i.test(String(sex).trim()) ? 0.85 : 1;
  const crcl = ((140 - age) * kg * factor) / (72 * mgdl);
  const v = Math.max(0, Math.min(300, crcl));
  return o.legacy ? Math.round(v * 100) / 100 : v;
}

// ---- validation -------------------------------------------------------------------------

function baseMsg(key: string, vars: Record<string, number> = {}): string {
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
  /** avertismentele grave (H1, H3, H5): apar cu roșu și cer confirmare la generarea fișei */
  critical?: string[];
}

// Texte ale versiunii vechi, doar pentru comparația exactă din teste (`legacy`).
const LEGACY_TEXT: Record<string, string> = {
  highWeight: "Greutate mare - luați în considerare limitarea dozei pentru ASC > 2.2 m²",
  bsaHigh: "ASC ridicată - luați în considerare limitarea dozei la 2.2 m² pentru unele medicamente",
};

const fmt2 = (x: number) => num(x, 2);

/** Sub aceste valori, aplicația întreabă înainte de a genera fișa (decizia medicului, 31.12.2026). */
export const ADULT_MIN = { kg: 40, cm: 130, age: 18 } as const;

/**
 * Avertismentele grave ale datelor pacientului; fiecare cere confirmare la generarea fișei.
 * - H1: unitatea creatininei pare greșită (peste 20 mg/dL – probabil µmol/L; sub 15 µmol/L – probabil mg/dL);
 * - H3: suprafața corporală în afara intervalului 0,3–3,5 m²;
 * - auditul din 30.12.2026 (P-01, P-02, P-03): greutatea și înălțimea inversate, greutatea sub 40 kg, înălțimea sub
 *   130 cm, vârsta sub 18 ani (pragurile sunt alese de medic, 31.12.2026).
 * Medicul decide: nimic nu se blochează.
 */
export function criticalPatientWarnings(t: PatientInput | null | undefined): string[] {
  if (!t) return [];
  const out: string[] = [];
  const cr = parseFloat(String(t.creatinine ?? ""));
  if (Number.isFinite(cr) && cr > 0) {
    if (t.creatinineUnit === "μmol/L") {
      if (cr < 15) out.push(`Creatinina ${fmt2(cr)} µmol/L este neobișnuit de mică: verificați unitatea (valoarea pare a fi în mg/dL).`);
    } else if (cr > 20) out.push(`Creatinina ${fmt2(cr)} mg/dL este neobișnuit de mare: verificați unitatea (valoarea pare a fi în µmol/L).`);
  }
  let b = Number(t.bsa);
  if (!(b > 0)) {
    const w = parseFloat(String(t.weight ?? "")), h = parseFloat(String(t.height ?? ""));
    b = w > 0 && h > 0 ? bsaDuBois(w, h, t.weightUnit, t.heightUnit) : 0;
  }
  if (b > 0 && (b < BSA_RANGE.min || b > BSA_RANGE.max))
    out.push(`Suprafața corporală calculată (${fmt2(b)} m²) este în afara intervalului 0.3–3.5 m²: verificați greutatea și înălțimea.`);
  const w = parseFloat(String(t.weight ?? "")), h = parseFloat(String(t.height ?? ""));
  const kg = t.weightUnit === "lbs" ? w * LB_TO_KG : w;
  const cm = t.heightUnit === "inches" ? h * IN_TO_CM : h;
  if (kg > 0 && cm > 0 && kg > cm) out.push(`Greutatea (${fmt2(kg)} kg) este mai mare decât înălțimea (${fmt2(cm)} cm): par inversate. Verificați-le.`);
  else {
    if (kg > 0 && kg < ADULT_MIN.kg) out.push(`Greutatea de ${fmt2(kg)} kg este sub ${ADULT_MIN.kg} kg: verificați-o.`);
    if (cm > 0 && cm < ADULT_MIN.cm) out.push(`Înălțimea de ${fmt2(cm)} cm este sub ${ADULT_MIN.cm} cm: verificați-o.`);
  }
  const age = parseFloat(String(t.age ?? ""));
  if (age >= 0 && age < ADULT_MIN.age) out.push(`Vârsta de ${fmt2(age)} ani: aplicația este făcută numai pentru adulți.`);
  return out;
}

/**
 * Validates patient inputs. Errors block; warnings inform. Empty fields are not checked.
 * Non-legacy: adds the critical warnings (also listed in `critical`), and the BSA cap texts say 2,0 m² (H3).
 */
export function validatePatient(t: PatientInput, o: { legacy?: boolean } = {}): ValidationResult {
  const msg = (key: string, vars: Record<string, number> = {}) => (o.legacy && LEGACY_TEXT[key]) || baseMsg(key, vars);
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
      else if (kg > 150) warnings.push(msg("highWeight", { bsaCap: BSA_CAP }));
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
  if (o.legacy) return { isValid: errors.length === 0, errors, warnings };
  const critical = criticalPatientWarnings(t);
  return { isValid: errors.length === 0, errors, warnings: [...critical, ...warnings], ...(critical.length ? { critical } : {}) };
}

/** H5: mesajul când verificarea datelor pacientului eșuează neașteptat. */
export const VALIDATION_FAILED =
  "Verificarea automată a datelor pacientului nu a putut fi făcută (eroare neașteptată). Verificați manual greutatea, înălțimea, vârsta și creatinina.";

/**
 * validatePatient that never throws (a missing object counts as valid).
 * Intentional change (H5, auditul terț): an unexpected error is no longer silent: the result stays
 * valid (the doctor decides), but carries `failed` and a critical warning, so the form shows it and
 * the sheet asks for confirmation. `legacy`: the old silent result, only for the oracle comparison.
 */
export function validatePatientSafe(
  t: PatientInput | null | undefined,
  o: { legacy?: boolean } = {},
): { isValid: boolean; errors: string[]; warnings?: string[]; critical?: string[]; failed?: true } {
  try {
    return t ? validatePatient(t, o) : { isValid: true, errors: [] };
  } catch {
    return o.legacy ? { isValid: true, errors: [] } : { isValid: true, errors: [], warnings: [VALIDATION_FAILED], critical: [VALIDATION_FAILED], failed: true };
  }
}

// ---- CNP ----------------------------------------------------------------------------------

/** Două CNP-uri valide și diferite: sigur alți pacienți, chiar cu același nume. */
export function differentCnp(a: unknown, b: unknown): boolean {
  const x = String(a || "").replace(/\D/g, "");
  const y = String(b || "").replace(/\D/g, "");
  return x !== y && validateCnp(x).isValid && validateCnp(y).isValid;
}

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
  // 47, 48: fostele sectoare 7 și 8 ale Bucureștiului (CNP-uri vechi; auditul extern, 13.12.2026)
  if (!((county >= 1 && county <= 48) || county === 51 || county === 52)) return { isValid: false, reason: "county" };
  return cnpCheckDigit(e.slice(0, 12)) !== Number(e[12]) ? { isValid: false, reason: "checksum" } : { isValid: true };
}

/**
 * Data nașterii și sexul din CNP (10.12.2026). Doar pentru un CNP valid cu secolul cunoscut
 * (prima cifră 1–6); la 7, 8, 9 (rezidenți și cetățeni străini) secolul nu reiese din CNP → null.
 */
export function cnpBirthInfo(s: string | null | undefined): { birthDate: string; sex: "male" | "female" } | null {
  const e = sanitizeCnp(s);
  if (validateCnp(e).isValid !== true) return null;
  const c = Number(e[0]);
  if (c < 1 || c > 6) return null;
  const y = (c <= 2 ? 1900 : c <= 4 ? 1800 : 2000) + Number(e.slice(1, 3));
  return { birthDate: `${y}-${e.slice(3, 5)}-${e.slice(5, 7)}`, sex: c % 2 === 1 ? "male" : "female" };
}

/** Vârsta în ani împliniți la o dată (YYYY-MM-DD); null dacă datele lipsesc sau data e înaintea nașterii. */
export function ageOn(birthIso: string, onIso: string): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthIso || "");
  const o = /^(\d{4})-(\d{2})-(\d{2})/.exec(onIso || "");
  if (!b || !o) return null;
  let a = Number(o[1]) - Number(b[1]);
  if (Number(o[2]) < Number(b[2]) || (Number(o[2]) === Number(b[2]) && Number(o[3]) < Number(b[3]))) a--;
  return a >= 0 ? a : null;
}

/** Vârsta din CNP la data tratamentului (null dacă nu reiese din CNP). */
export function cnpAgeOn(cnp: string | null | undefined, onIso: string): number | null {
  const i = cnpBirthInfo(cnp);
  return i ? ageOn(i.birthDate, onIso) : null;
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
  return `IMC ${num(v, 1)} kg/m² (peste 30). Dozele se calculează cu greutatea reală.`;
}

/** Creatinina serică în mg/dL (0 când lipsește sau nu e un număr). */
export function creatinineMgDl(value: unknown, unit?: string): number {
  const v = parseFloat(String(value ?? ""));
  if (!(v > 0)) return 0;
  return /mol/i.test(String(unit || "")) ? v / UMOL_PER_MGDL : v;
}
