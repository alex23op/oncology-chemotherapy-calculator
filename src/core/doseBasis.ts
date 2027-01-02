// Doza pe zi, doza totală și doza pe administrare (B-06; deciziile medicului, 31.12.2026).
// La tratamentele pe mai multe zile la rând („Zilele 1–4”), fișa spune ce înseamnă doza finală:
// - „1850 mg/zi × 4 zile = 7400 mg”; la 5-FU, pompa se pregătește pentru toate zilele („în pompă”);
// - 5-FU cu doza întregii perfuzii (46 h, 48 h, 24 h la FLOT): „doza totală”;
// - mesna: doza se dă de trei ori pe zi („444 mg × 3 pe zi”).
// Regula se ia după medicament, unitate și ziua din schemă, nu după durată (pe care medicul o poate rescrie).
// Clasificarea tuturor rândurilor din scheme e verificată în __tests__/doza-pe-zi.test.ts.
import { doseText, num } from "./format";
import { solventId } from "./solvent";

export type DoseBasis =
  | { kind: "single" }
  | { kind: "perDay"; days: number }
  | { kind: "total" }
  | { kind: "perDose"; times: number };

export interface BasisDrug {
  name?: unknown;
  unit?: unknown;
  day?: unknown;
  route?: unknown;
}

/** spațiu care nu se rupe: numărul și unitatea lui rămân pe același rând, și în coloana îngustă de pe fișă */
const NB = "\u00a0";
const PER_DAY = /\/day$/;

/** Prima și ultima zi, la medicamentele date în secție mai multe zile la rând („Days 1-5” → [1, 5]); altfel null. */
function dayRange(d: BasisDrug): [number, number] | null {
  const m = /^\s*Days?\s+(\d+)\s*[-–]\s*(\d+)(?!\s*,)/i.exec(String(d.day ?? ""));
  return m && Number(m[2]) > Number(m[1]) && !/\b(po|oral)\b/i.test(String(d.route ?? "")) ? [Number(m[1]), Number(m[2])] : null;
}

export function doseBasis(d: BasisDrug): DoseBasis {
  const r = dayRange(d);
  const days = r ? r[1] - r[0] + 1 : 1;
  if (!r) return { kind: "single" };
  if (PER_DAY.test(String(d.unit ?? ""))) return { kind: "perDay", days };
  if (d.name === "5-Fluorouracil") return { kind: "total" };
  if (d.name === "Mesna") return { kind: "perDose", times: 3 };
  return { kind: "perDay", days };
}

/** Unitatea dozei din schemă, cu „/day” și la rândurile care o au doar în zile („Topotecan 1.5 mg/m², zilele 1–5”). */
export function basisUnit(d: BasisDrug): string {
  const u = String(d.unit ?? "");
  return doseBasis(d).kind === "perDay" && !PER_DAY.test(u) ? `${u}/day` : u;
}

/** Doza finală: „1850 mg/zi”, „444 mg × 3 pe zi”, „740 mg”. */
export function dayDoseText(d: BasisDrug, dose: unknown, digits = 3): string {
  const b = doseBasis(d);
  return doseText(dose, basisUnit(d), digits) + (b.kind === "perDose" ? ` ×${NB}${b.times}${NB}pe${NB}zi` : "");
}

export interface DoseTotal {
  text: string;
  /** conținutul pompei: la fel de vizibil ca doza */
  pump: boolean;
}

/** Al doilea rând al dozei finale: „× 4 zile = 7400 mg în pompă”, „doza totală”; null când doza e a unei singure zile. */
export function doseTotal(d: BasisDrug, dose: unknown, solvent?: unknown): DoseTotal | null {
  const b = doseBasis(d);
  const pump = d.name === "5-Fluorouracil" && solventId(solvent) === "pump";
  if (b.kind === "total") return { text: "doza totală", pump: false };
  if (b.kind !== "perDay" || !(Number(dose) > 0)) return null;
  return { text: `×${NB}${b.days}${NB}zile = ${num(Number(dose) * b.days)}${NB}mg${pump ? ` în${NB}pompă` : ""}`, pump };
}

/**
 * Durata de pe fișă, la pompa pregătită pentru toate zilele: „24 de ore, perfuzie continuă” ar fi citit ca durata
 * întregii pompe, deci se scrie „24 de ore pe zi, 4 zile, perfuzie continuă”. „96 de ore” și „120 de ore” rămân.
 */
export function pumpDuration(text: string, d: BasisDrug, solvent?: unknown): string {
  const b = doseBasis(d);
  if (b.kind !== "perDay" || d.name !== "5-Fluorouracil" || solventId(solvent) !== "pump") return text;
  return text.replace(/^(\s*(2[0-4])\s*(?:de ore|ore|h)\b)(?:\s*(?:pe zi|\/\s*zi))?(?!.*\bzile\b)/i, `$1 pe zi, ${b.days} zile`);
}

/**
 * Zilele cu căsuța „Adm.” și ora lor, pe fișa unui medicament dat mai multe zile la rând (decizia medicului, 02.01.2027):
 * „Zilele 1–5” → [1, 2, 3, 4, 5]. Gol = o singură căsuță: medicamentele dintr-o zi, cele luate acasă și 5-FU în pompă sau
 * în perfuzia socotită ca doză totală, care se pregătește o dată pentru toate zilele. La mesna, o căsuță pe zi.
 */
export function adminDays(d: BasisDrug, solvent?: unknown): number[] {
  const r = dayRange(d);
  if (!r || doseBasis(d).kind === "total" || (d.name === "5-Fluorouracil" && solventId(solvent) === "pump")) return [];
  return Array.from({ length: r[1] - r[0] + 1 }, (_, i) => r[0] + i);
}
