// Fazele unei scheme (release 2, 09.12.2026): AC-T (ciclurile 1–4 AC, 5–8 paclitaxel), inducție și
// întreținere (atezolizumab după carboplatină + etopozid), chimioterapie neoadjuvantă și
// imunoterapie adjuvantă. Faza se propune după numărul ciclului; medicul o poate schimba.
import type { Drug, Regimen, RegimenPhase } from "./types";
import { cycleIntervalDays } from "./catalog";

export interface PhaseInfo {
  id: string;
  label: string;
  /** a câta fază (de la 1) și câte are schema */
  index: number;
  count: number;
  fromCycle: number;
  toCycle?: number;
  note?: string;
  /** faza aleasă de medic, nu cea propusă după ciclu */
  manual?: boolean;
}

/** Schema pentru ciclul ales: medicamentele, ritmul și numele fazei. */
export type PhasedRegimen = Regimen & { phase?: PhaseInfo };

const valid = (r: Pick<Regimen, "phases"> | null | undefined): RegimenPhase[] => (Array.isArray(r?.phases) ? r!.phases!.filter((p) => p && p.id) : []);

/** Faza propusă pentru ciclu: cea în care intră ciclul; după ultima fază, ultima (întreținerea continuă). */
export function phaseForCycle(regimen: Pick<Regimen, "phases"> | null | undefined, cycle: number): RegimenPhase | null {
  const list = valid(regimen);
  if (!list.length) return null;
  const c = Number(cycle) || 1;
  const hit = list.find((p) => c >= (p.fromCycle || 1) && (p.toCycle === undefined || c <= p.toCycle));
  if (hit) return hit;
  // înainte de prima fază: prima; după ultima: ultima
  return c < (list[0].fromCycle || 1) ? list[0] : list[list.length - 1];
}

/** Medicamentele unei faze: proprii, din indici sau, fără nimic, toate. */
export function phaseDrugs(regimen: Pick<Regimen, "drugs">, p: RegimenPhase): Drug[] {
  if (Array.isArray(p.drugs) && p.drugs.length) return p.drugs;
  if (Array.isArray(p.use) && p.use.length) return p.use.map((i) => regimen.drugs[i]).filter(Boolean);
  return regimen.drugs;
}

/**
 * Schema pentru ciclu: aceeași schemă (același id, pentru programări și fișele salvate), cu
 * medicamentele și ritmul fazei. `manualId`: faza aleasă de medic. Fără faze, schema neschimbată.
 */
export function applyPhase<R extends Regimen>(regimen: R, cycle: number, manualId?: string | null): R & { phase?: PhaseInfo } {
  const list = valid(regimen);
  if (!list.length) return regimen;
  const manual = manualId ? list.find((p) => p.id === manualId) : undefined;
  const p = manual || phaseForCycle(regimen, cycle)!;
  const index = list.indexOf(p) + 1;
  return {
    ...regimen,
    drugs: phaseDrugs(regimen, p),
    ...(p.schedule ? { schedule: p.schedule } : {}),
    ...(p.cycleLength ? { cycleLength: p.cycleLength } : {}),
    phase: {
      id: p.id,
      label: p.label,
      index,
      count: list.length,
      fromCycle: p.fromCycle || 1,
      ...(p.toCycle !== undefined ? { toCycle: p.toCycle } : {}),
      ...(p.note ? { note: p.note } : {}),
      ...(manual && manual !== phaseForCycle(regimen, cycle) ? { manual: true } : {}),
    },
  };
}

/** Ciclurile fazei, ca text: „ciclurile 1–4”, „din ciclul 5”. */
export function phaseCycles(p: Pick<PhaseInfo, "fromCycle" | "toCycle">): string {
  if (p.toCycle === undefined) return `din ciclul ${p.fromCycle}`;
  if (p.toCycle === p.fromCycle) return `ciclul ${p.fromCycle}`;
  return `ciclurile ${p.fromCycle}–${p.toCycle}`;
}

/** Textul fazei pe fișă: „Faza 2 din 2: Paclitaxel (ciclurile 5–8)”. */
export function phaseLine(p: PhaseInfo | undefined | null): string {
  if (!p) return "";
  return `Faza ${p.index} din ${p.count}: ${p.label} (${phaseCycles(p)})`;
}

/** Schemele ascunse (dubluri, indicații retrase) nu apar în listă; rămân pentru datele salvate. */
export const isListed = (r: Pick<Regimen, "hidden">): boolean => !r.hidden;

/** Intervalul fazei, doar când faza are ritmul ei (întreținere la 28/42 de zile); altfel null. */
export function phaseIntervalDays(r: (Pick<Regimen, "phases" | "cycleLength" | "schedule"> & { phase?: Pick<PhaseInfo, "id"> }) | null | undefined): number | null {
  const p = r?.phase && valid(r).find((x) => x.id === r.phase!.id);
  if (!p || !(p.cycleLength || p.schedule)) return null;
  return cycleIntervalDays(r!) || null;
}
