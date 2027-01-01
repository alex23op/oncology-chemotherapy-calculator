// Un singur fel de a scrie numerele și unitățile, pe ecran, pe fișă și în Word (B-05, B-12; 31.12.2026):
// punct zecimal, cel mult 3 zecimale, fără zerouri la final. „NaCl 0,9%” rămâne cu virgulă (decizia medicului).
//
// Bleomicina (unitatea „units” din date): se afișează și se scrie în UI (decizia medicului, 31.12.2026).
// În date, în fișele salvate și la dozele cumulative rămâne în unități USP, ca fișele vechi și calculatoarele cu
// versiunea veche să fie citite la fel. 1 unitate USP = 1000 UI (Ph. Eur.), după RCP-ul bleomicinei.
export const IU_PER_UNIT = 1000;

const NBSP = "\u00a0";

/** Numărul cu cel mult `digits` zecimale, fără zerouri la final; gol dacă nu e număr. */
export function num(v: unknown, digits = 3): string {
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? String(Math.round(n * 10 ** digits) / 10 ** digits) : "";
}

/**
 * Doza de administrat, singura rotunjire din calcul (B-14; decizia medicului, 01.01.2027): sub 10 mg, 2 zecimale; în rest,
 * una. Suprafața corporală și clearance-ul intră în calcul nerotunjite.
 */
export const roundDose = (x: number): number => (Math.abs(x) < 10 ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10);
/** Jumătatea pasului de rotunjire (mg), cu o rezervă pentru calculul în virgulă mobilă. */
export const ROUNDING_STEP_MG = 0.0501;
/** Medicul a schimbat doza (nu doar rotunjirea ei)? */
export const doseEdited = (final: unknown, calculated: unknown): boolean => Math.abs(Number(final) - roundDose(Number(calculated))) > 0.0051;

/** Miile despărțite prin spațiu care nu se rupe: 30000 → „30 000”. */
const thousands = (s: string) => {
  const [int, dec] = s.split(".");
  return int.replace(/\B(?=(\d{3})+$)/g, NBSP) + (dec ? `.${dec}` : "");
};

/** Unități USP → UI, ca număr. */
export const toIu = (units: number): number => Math.round(units * IU_PER_UNIT * 1000) / 1000;

/** „30” unități → „30 000 UI”. */
export const iuText = (units: unknown): string => {
  const t = num(units);
  return t === "" ? "" : `${thousands(num(toIu(Number(t))))}${NBSP}UI`;
};

/** Doza de administrat, cu unitatea ei: „740 mg”, „1850 mg/zi”, „30 000 UI”. `unit`: unitatea din schemă. */
export function doseText(v: unknown, unit: unknown, digits = 3): string {
  const u = String(unit ?? "");
  // o valoare care nu e număr (fișă stricată) se arată cum e, nu se ascunde
  if (!/^\s*-?\d+([.,]\d+)?(e[+-]?\d+)?\s*$/i.test(String(v ?? ""))) return `${v ?? ""} ${u === "units" ? "unități" : /\/day$/.test(u) ? "mg/zi" : "mg"}`;
  if (u === "units") return iuText(num(v, digits));
  return `${num(v, digits)} ${/\/day$/.test(u) ? "mg/zi" : "mg"}`;
}

/** O cantitate cumulativă cu unitatea ei; `u`: „mg/m²” sau „unități” (bleomicina), afișată în UI. */
export const amountText = (v: unknown, u: unknown): string => (u === "unități" ? iuText(v) : `${num(v)} ${u || "mg/m²"}`);
/** Aceeași cantitate, fără unitate (în enumerări). */
export const amountNumber = (v: unknown, u: unknown): string => (u === "unități" ? iuText(v).slice(0, -3) : num(v));

/** Câmpul de scris al dozei: bleomicina se scrie în UI și se ține în unități. */
export const doseToInput = (v: number, unit: unknown): number => (unit === "units" ? toIu(v) : v);
export const doseFromInput = (text: string, unit: unknown): string => {
  if (unit !== "units" || text.trim() === "") return text;
  const n = parseFloat(text);
  return Number.isFinite(n) ? String(n / IU_PER_UNIT) : text;
};
