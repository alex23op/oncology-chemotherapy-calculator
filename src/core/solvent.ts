// Solventul și volumul medicamentelor i.v. la „Calcul doze” (decizia medicului, 29.12.2026): tipul precompletat
// cu cel preferat, volumul din listă; medicul le poate schimba. Aplicația nu alege singură un volum care nu e clar
// în schemă: pe fișă apare atunci „___ mL”.
import rules from "./data/solvent-rules.json";
import volumes from "./data/solvent-volumes.json";
import { num } from "./format";
import { sheetDate } from "./sheets";
import { nameKey } from "./text";
import type { Drug, DrugCalculation, SheetDrug, SheetRecord } from "./types";

/** Fără solvent la administrarea orală, intramusculară sau subcutanată (deciziile din 14.12.2026). */
export const NO_SOLVENT_ROUTE = /^\s*(po|p\.o\.|oral|im|i\.m\.|sc|s\.c\.|sq)\s*$/i;

export type SolventId = "ns" | "d5w" | "bolus" | "pump" | "none";
/** `value`: textul salvat pe fișă („NS” și „D5W” ca în datele de până acum, citite și de versiunea veche). */
export const SOLVENTS: { id: SolventId; value: string; label: string; volume: boolean }[] = [
  { id: "ns", value: "Normal Saline 0.9%", label: "NaCl 0,9%", volume: true },
  { id: "d5w", value: "D5W", label: "Glucoză 5%", volume: true },
  { id: "bolus", value: "Bolus", label: "Bolus", volume: false },
  { id: "pump", value: "Pompă elastomerică", label: "Pompă elastomerică", volume: false },
  { id: "none", value: "no-solvent", label: "Fără solvent", volume: false },
];
export const SOLVENT_VOLUMES = [50, 100, 250, 500, 1000];

export const solventById = (id: unknown) => SOLVENTS.find((s) => s.id === id);
/** Solventul cu volum (NaCl, glucoză)? */
export const hasVolume = (id: unknown): boolean => !!solventById(id)?.volume;
export const needsSolvent = (d: Pick<Drug, "route"> | undefined): boolean => !NO_SOLVENT_ROUTE.test(String(d?.route || ""));

/** Solventul recunoscut după textul lui („NS”, „D5W”, „Glucoză 5%”, „Bolus”), altfel undefined. */
export function solventId(text: unknown): SolventId | undefined {
  const t = String(text ?? "").trim().toLowerCase();
  if (/^(ns|normal saline|nacl|sodium chloride|ser fiziologic)\b/.test(t)) return "ns";
  if (/^(d5w|dextrose 5%|glucose 5%|gluco[zs][aă] 5%)/.test(t)) return "d5w";
  if (/^bolus/.test(t)) return "bolus";
  if (/^pomp/.test(t)) return "pump";
  if (/^(no-solvent|no solvent|none|fără solvent)$/.test(t)) return "none";
  return undefined;
}

/** Perfuzia lungă de 5-FU (22–120 h, sau „4 zile, perfuzie continuă”): pe pompă elastomerică (decizia medicului, 29.12.2026). */
export function isLongInfusion(duration: unknown): boolean {
  if (/^\s*\d+\s*zile\b.*perfuzie continuă/i.test(String(duration || ""))) return true;
  const h = /(\d+(?:[.,]\d+)?)\s*(?:de\s+)?(?:h\b|hours?\b|ore\b)/i.exec(String(duration || ""));
  return !!h && parseFloat(h[1].replace(",", ".")) >= 22;
}

/** Solventul preferat: 5-FU lung pe pompă, administrarea „bolus”/„push” ca bolus, altfel cel al schemei. */
export function defaultSolvent(d: Partial<Drug>): SolventId {
  const time = String(d.administrationDuration || "");
  if (d.name === "5-Fluorouracil" && isLongInfusion(time)) return "pump";
  if (/^\s*(bolus|push)/i.test(time) || (d.name === "5-Fluorouracil" && /^\s*2\s*-\s*5\s*min/i.test(time))) return "bolus";
  return solventId(d.availableSolvents?.[0]) ?? "ns";
}

type VolumeStep = { maxScheme?: number; maxDose?: number; volume: number };
const VOLUMES = (volumes as unknown as { drugs: Record<string, VolumeStep[]> }).drugs;
/**
 * Volumul din documentul de referință al secției (30.12.2026); la unele medicamente depinde de doza finală (mg).
 * Fără doză cunoscută, un volum care depinde de ea rămâne de ales.
 */
export function referenceVolume(d: Partial<Drug>, dose?: number): number | undefined {
  const steps = VOLUMES[String(d.name)];
  if (!steps) return undefined;
  // carboplatina în mg/m² pe zi, cu radioterapie: ca dozele mici
  if (d.name === "Carboplatin" && !/AUC/i.test(`${d.unit} ${d.dosage}`)) return steps[0].volume;
  const scheme = parseFloat((/\d+(?:[.,]\d+)?/.exec(String(d.dosage ?? "")) || [""])[0].replace(",", "."));
  for (const s of steps) {
    if (s.maxDose !== undefined) {
      if (!(Number(dose) > 0)) return undefined;
      if (Number(dose) > s.maxDose) continue;
    }
    if (s.maxScheme !== undefined && !(scheme <= s.maxScheme)) continue;
    return s.volume;
  }
  return undefined;
}

const MIN_CONCENTRATION = (volumes as unknown as { minConcentration: Record<string, { min: number; range: string; source: string }> }).minConcentration;
/**
 * Soluția iese mai diluată decât minimul din RCP: avertisment la „Calcul doze”, fără întrebare și fără notă pe fișă
 * (decizia medicului, 01.01.2027: volumele rămân). Null când nu e cazul sau volumul nu e ales.
 */
export function lowConcentration(name: unknown, dose: unknown, volume: unknown): string | null {
  const m = Object.prototype.hasOwnProperty.call(MIN_CONCENTRATION, String(name)) ? MIN_CONCENTRATION[String(name)] : undefined;
  const c = Number(dose) / Number(volume);
  if (!m || !(Number(dose) > 0) || !(Number(volume) > 0) || c >= m.min - 1e-9) return null;
  const micro = m.range.includes("µg");
  // rotunjit în jos, ca o valoare de sub minim să nu apară egală cu el
  const shown = micro ? `${num(Math.floor(c * 1e4) / 10)} µg/mL` : `${num(Math.floor(c * 100) / 100)} mg/mL`;
  return `Concentrație ${shown} în ${volume} mL, sub intervalul din RCP: ${m.range} (${m.source}).`;
}

/**
 * Volumul implicit: cel din documentul de referință, altfel cel al schemei, doar când e clar: o singură valoare în textul diluției sau în lista de volume. „250-500 mL”
 * și mai multe volume posibile rămân de ales de medic.
 */
export function defaultVolume(d: Partial<Drug>, dose?: number): number | undefined {
  if (VOLUMES[String(d.name)]) return referenceVolume(d, dose);
  const text = String(d.dilution || "");
  const ml = [...text.matchAll(/(\d+(?:\s*[-–]\s*\d+)?)\s*mL/gi)].map((m) => m[1]);
  if (ml.length === 1 && /^\d+$/.test(ml[0])) return Number(ml[0]);
  const v = d.availableVolumes;
  if (!ml.length && Array.isArray(v) && (v.length === 1 || (d.printDefaultVolume && v.length))) return v[0];
  return undefined;
}

type Line = Partial<DrugCalculation> & { drug: Partial<Drug>; solventChoice?: SolventId; volumeChosen?: boolean };
/** Solventul și volumul unei linii: alegerea medicului sau, fără ea, cele ale schemei. `volume` 0: neales. */
export function lineSolvent(q: Line): { id: SolventId; value: string; volume?: number; pending: boolean } {
  // o sesiune salvată de o versiune veche poate avea alt solvent decât cel implicit de atunci: se păstrează
  const old = q.selectedSolventType && q.selectedSolventType !== (q.drug.availableSolvents?.[0] || "Normal Saline 0.9%") ? solventId(q.selectedSolventType) : undefined;
  const id = q.solventChoice ?? old ?? defaultSolvent(q.drug);
  const s = solventById(id)!;
  // fără alegerea medicului rămâne textul din schemă („NS”, „D5W”), ca în fișele de până acum
  const own = q.drug.availableSolvents?.[0];
  const value = own && solventId(own) === id ? own : s.value;
  if (!s.volume) return { id, value, pending: false };
  const v = q.volumeChosen ? Number(q.selectedVolume) || 0 : defaultVolume(q.drug, q.finalDose) || 0;
  return { id, value, ...(v > 0 ? { volume: v } : {}), pending: !(v > 0) };
}

export interface SolventChoices {
  solvents: Record<string, SolventId>;
  volumes: Record<string, number>;
}
/** Linia cu alegerile medicului; volumul folosit la verificarea concentrației e cel de pe fișă. */
export function withSolvent<L extends Line>(q: L, k: number, c: SolventChoices): L {
  if (!needsSolvent(q.drug)) return q;
  const solvent = c.solvents[k];
  const volume = c.volumes[k];
  const out = { ...q, ...(solvent ? { solventChoice: solvent } : {}), ...(volume !== undefined ? { selectedVolume: volume, volumeChosen: true } : {}) };
  const s = lineSolvent(out);
  return { ...out, selectedVolume: s.volume ?? 0 };
}

/** Cheia unui medicament între cicluri: numele, iar la două linii cu același nume (5-FU bolus și perfuzie), și doza. */
const doseOf = (d: { dosage?: unknown; unit?: unknown }) => `${d.dosage} ${d.unit}`;

/**
 * Alegerile de la ultima fișă a aceluiași pacient, cu aceeași schemă (propuse la ciclurile următoare; decizia din
 * 29.12.2026). Doar ce a ales medicul; ce era precompletat vine oricum din schemă.
 */
export function previousSolvents(
  sheets: SheetRecord[],
  p: { fullName?: string; cnp?: string } | null | undefined,
  regimen: { id?: string; drugs?: Drug[] } | null | undefined,
): SolventChoices & { from?: { cycle: number; date: string } } {
  const out: SolventChoices & { from?: { cycle: number; date: string } } = { solvents: {}, volumes: {} };
  const cnp = String(p?.cnp || "").replace(/\D/g, "");
  const name = nameKey(p?.fullName);
  if (!regimen?.id || !name) return out;
  const mine = sheets
    .filter((s) => s.regimenId === regimen.id && nameKey(s.fullName) === name && (!cnp || !s.cnp || String(s.cnp) === cnp))
    .sort((a, b) => b.savedAt - a.savedAt);
  if (!mine.length) return out;
  const drugs = regimen.drugs || [];
  drugs.forEach((d, k) => {
    if (!needsSolvent(d)) return;
    const twice = drugs.filter((x) => x.name === d.name).length > 1;
    for (const s of mine) {
      const x = (s.drugs || []).find((y) => y.name === d.name && (!twice || y.schemeDose === doseOf(d))) as (SheetDrug & { solventChosen?: boolean }) | undefined;
      if (!x) continue;
      if (x.solventChosen) {
        const id = solventId(x.solvent);
        if (id) out.solvents[k] = id;
        if (hasVolume(id)) out.volumes[k] = Number(x.volume) || 0;
        out.from ??= { cycle: s.cycle, date: sheetDate(s) };
      }
      return; // ultima fișă care are medicamentul hotărăște
    }
  });
  return out;
}

interface SolventRule {
  not: SolventId[];
  source: string;
}
/** Solvenții nepotriviți; lista a fost confirmată de medic la 30.12.2026. */
export const SOLVENT_RULES = rules as unknown as { active: boolean; drugs: Record<string, SolventRule> };

/** Avertismentul pentru un solvent nepotrivit, sau null. Medicul decide; nimic nu se blochează. */
export function solventIssue(drug: Pick<Drug, "name" | "notes">, id: SolventId, r: typeof SOLVENT_RULES = SOLVENT_RULES): string | null {
  const { name } = drug;
  // FOLFOX și FLOT: folinatul curge odată cu oxaliplatina pe conector Y (decizia medicului, 30.12.2026). La FOLFIRINOX și
  // FOLFOXIRI poate merge cu irinotecanul, în NaCl: fără avertisment.
  if (r.active && id === "ns" && /^În glucoză 5%.*oxaliplatina/.test(drug.notes || ""))
    return `${name} dat odată cu oxaliplatina pe conector Y se diluează în glucoză 5%, nu în NaCl 0,9%.`;
  const x = r.active ? r.drugs[name] : undefined;
  return x?.not.includes(id) ? `${name} nu se diluează în ${solventById(id)!.label} (${x.source}).` : null;
}
