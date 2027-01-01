// Doza premedicației (B-09; propunerea acceptată de medic la 01.01.2027): doza totală pe primul loc, iar numărul de
// fiole alături („20 mg”, „2.5 fiole de 8 mg”). Doza și numărul de fiole sunt legate: medicul scrie oricare dintre ele.
// Cât conține o fiolă: data/premed-units.json, confirmat de medic. Dacă nu se știe, apare numai doza, fără ghicit.
// Dozele pe m² și pe kg se calculează din datele pacientului fișei.
import unitsJson from "./data/premed-units.json";
import { num } from "./format";

export interface PremedUnit {
  unit: string;
  form: string;
  strength: number;
  /** concentrația soluției, la cele măsurate în ml */
  solution?: string;
}
const UNITS = unitsJson.units as Record<string, PremedUnit>;
export const premedUnit = (name: unknown): PremedUnit | undefined => (Object.prototype.hasOwnProperty.call(UNITS, String(name)) ? UNITS[String(name)] : undefined);

export interface PremedItemDose {
  name?: string;
  dosage?: unknown;
  unit?: unknown;
  /** doza totală scrisă de medic; null = nescrisă (la mg/m² și mg/kg se calculează); 0 = ștearsă de medic; lipsă = formular din versiunea veche */
  dose?: number | null;
  /** cât conține o bucată, dacă medicul a schimbat valoarea din listă; null = necunoscut */
  strength?: number | null;
  unitCount?: number | null;
  unitType?: string;
}
export interface PremedPatient {
  bsa?: unknown;
  weight?: unknown;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
/** numărul de fiole sau ml calculat din doză */
const r2 = (x: number) => Math.round(x * 100) / 100;
const MASS = /^(mg|g|μg|µg|mcg|mEq|mmol)$/;
const plain = (v: unknown): number | null => (/^\s*\d+([.,]\d+)?\s*$/.test(String(v ?? "")) ? parseFloat(String(v).replace(",", ".")) : null);
const positive = (v: unknown): number | null => (Number(v) > 0 ? Number(v) : null);

/** Unitatea în care se scrie doza totală („mg”); goală la cele fără doză (Solu-Vit, „Per protocol”). */
export function premedDoseUnit(m: PremedItemDose): string {
  const info = premedUnit(m.name);
  if (info) return info.unit;
  const u = String(m.unit ?? "").replace(/\/(m²|kg)$/, "");
  return MASS.test(u) ? u : "";
}

/** Doza din catalog, în unitatea de scris (1 g de gluconat de calciu = 1000 mg). */
function catalogDose(m: PremedItemDose): number | null {
  const v = plain(m.dosage);
  if (v === null) return null;
  const from = String(m.unit ?? "").replace(/\/(m²|kg)$/, "");
  return from === "g" && premedDoseUnit(m) === "mg" ? v * 1000 : v;
}

/** „mg/m²” sau „mg/kg” din catalog, calculat pentru pacient (0.1 mg). */
function perPatient(m: PremedItemDose, p?: PremedPatient): number | null {
  const per = /\/(m²|kg)$/.exec(String(m.unit ?? ""))?.[1];
  const by = per === "m²" ? positive(p?.bsa) : per === "kg" ? positive(p?.weight) : null;
  const v = catalogDose(m);
  return by && v ? Math.round(v * by * 10) / 10 : null;
}
export const isPerPatient = (m: PremedItemDose) => /\/(m²|kg)$/.test(String(m.unit ?? ""));

export interface PremedDose {
  dose: number | null;
  unit: string;
  count: number | null;
  form: string;
  strength: number | null;
  /** doza vine din mg/m² sau mg/kg, nu e scrisă de medic */
  auto: boolean;
}

export function premedDose(m: PremedItemDose, p?: PremedPatient): PremedDose {
  const info = premedUnit(m.name);
  const unit = premedDoseUnit(m);
  const old = m.dose === undefined;
  // „mg” la tipul unității (versiunea veche): numărul scris era chiar doza
  const oldMg = old && m.unitType === "mg" && unit === "mg";
  const form = oldMg ? info?.form || "" : m.unitType || info?.form || "";
  const strength = unit ? (m.strength !== undefined ? positive(m.strength) : info && sameForm(info.form, form) ? info.strength : null) : null;
  const typed = positive(m.unitCount);
  let dose = positive(m.dose);
  let auto = false;
  if (dose === null && old && typed && m.unitType) {
    // formular din versiunea veche: „2.5 fiole” sau „20 mg”
    if (oldMg) dose = typed;
    else if (strength) dose = r3(typed * strength);
  } else if (dose === null && isPerPatient(m) && m.dose !== 0) {
    dose = perPatient(m, p);
    auto = dose !== null;
  } else if (dose === null && old && unit) dose = catalogDose(m);
  else if (dose === null && strength && typed) dose = r3(typed * strength);
  // numărul scris de medic („2.333”) rămâne cât timp dă aceeași doză
  const same = !!(typed && strength && dose !== null && Math.abs(typed * strength - dose) < 0.006 * strength);
  // un medicament fără număr de fiole din versiunea veche rămâne numai cu doza
  const derived = strength && dose !== null && (auto || !(old && !typed));
  const count = oldMg && !strength ? null : derived && !same ? r2(dose! / strength!) : typed;
  return { dose, unit, count, form, strength, auto };
}

const ONE: Record<string, string> = { fiole: "fiolă", flacoane: "flacon", comprimate: "comprimat" };
export const formText = (form: string, count: number): string => (count === 1 && ONE[form]) || form;
export const oneForm = (form: string): string => ONE[form] || form;

/** Fiolă sau flacon: același recipient, conținutul din listă rămâne valabil. */
const VIAL = ["fiole", "flacoane"];
const sameForm = (a: string, b: string) => a === b || (VIAL.includes(a) && VIAL.includes(b));

/** Medicamentul are un câmp de doză, dar nu s-a completat nici doza, nici numărul de fiole. */
export function premedMissing(m: PremedItemDose, p?: PremedPatient): boolean {
  const d = premedDose(m, p);
  if (d.dose !== null || d.count !== null) return false;
  return isPerPatient(m) || (m.dose !== undefined && !!d.unit);
}

export const PREMED_NO_DOSE = "doză necompletată";

/** Cele două rânduri ale dozei de pe fișă: „20 mg” și „2.5 fiole de 8 mg”. */
export function premedDoseText(m: PremedItemDose, p?: PremedPatient): { main: string; note: string } {
  const d = premedDose(m, p);
  const pieces = d.count !== null && d.form ? `${num(d.count)} ${formText(d.form, d.count)}` : "";
  if (d.dose === null) {
    if (pieces) return { main: pieces, note: "" };
    if (premedMissing(m, p)) return { main: PREMED_NO_DOSE, note: "" };
    return { main: `${m.dosage ?? ""} ${m.unit ?? ""}`.trim(), note: "" };
  }
  const info = premedUnit(m.name);
  const solution = d.form === "ml" && info?.solution && info.strength === d.strength ? ` din soluția ${info.solution}` : "";
  const of = d.strength && d.form !== "ml" ? ` de ${num(d.strength)} ${d.unit}` : solution;
  return { main: `${num(d.dose)} ${d.unit}`, note: [d.auto ? `${m.dosage} ${m.unit}` : "", pieces ? pieces + of : ""].filter(Boolean).join("; ") };
}

/** Un singur rând: „20 mg (2.5 fiole de 8 mg)”. */
export function premedDoseLine(m: PremedItemDose, p?: PremedPatient): string {
  const t = premedDoseText(m, p);
  return t.main + (t.note ? ` (${t.note})` : "");
}

/**
 * Un medicament abia adăugat pe PEV. Doza din catalog se completează singură numai când e un număr întreg sau jumătăți de
 * fiole; altfel (interval, sau fiola din secție nu se potrivește: vitamina C 500 mg față de 750 mg) o scrie medicul.
 */
export function newPremed<T extends PremedItemDose>(m: T): T {
  const info = premedUnit(m.name);
  const unit = premedDoseUnit(m);
  if (!unit) return String(m.unit) === "fiolă" ? { ...m, dose: null, unitType: "fiole", unitCount: plain(m.dosage) ?? undefined } : { ...m, dose: null };
  const form = info ? { unitType: info.form } : {};
  const c = isPerPatient(m) ? null : catalogDose(m);
  const fits = c !== null && (!info || info.form === "ml" || Math.abs((c / info.strength) * 2 - Math.round((c / info.strength) * 2)) < 1e-9);
  return { ...m, ...form, dose: fits ? c : null, ...(fits && info ? { unitCount: r2(c / info.strength) } : {}) };
}

/** Modificarea unui câmp; doza și numărul de bucăți rămân legate prin cât conține o bucată. */
export function editPremed<T extends PremedItemDose>(m: T, field: "dose" | "unitCount" | "unitType" | "strength", value: string, p?: PremedPatient): T {
  const now = premedDose(m, p);
  const v = positive(parseFloat(String(value).replace(",", ".")));
  const none = isPerPatient(m) ? 0 : null;
  // starea explicită, ca un formular vechi să treacă la câmpurile noi fără să-și schimbe doza
  const base: T = { ...m, dose: now.auto ? null : now.dose, unitType: now.form || undefined, unitCount: now.count ?? undefined };
  if (field === "dose") return { ...base, dose: v ?? none, unitCount: now.strength ? (v ? r2(v / now.strength) : undefined) : base.unitCount };
  if (field === "unitCount") return { ...base, unitCount: v ?? undefined, ...(now.strength ? { dose: v ? r3(v * now.strength) : none } : {}) };
  if (field === "strength") {
    const dose = now.dose;
    return { ...base, strength: v, unitCount: v && dose ? r2(dose / v) : base.unitCount };
  }
  // alt fel de ambalaj: conținutul din listă nu mai e valabil; doza rămâne
  const { strength: _s, ...rest } = base;
  void _s;
  const info = premedUnit(m.name);
  const strength = sameForm(now.form, value) ? now.strength : info && sameForm(info.form, value) ? info.strength : null;
  return { ...(rest as T), ...(strength !== (info && sameForm(info.form, value) ? info.strength : null) ? { strength } : {}), unitType: value || undefined, unitCount: strength && now.dose ? r2(now.dose / strength) : undefined };
}
