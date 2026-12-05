// Regulile renale decise de medic (docs/pas5/DECIZII-CLINICE.md, 05.12.2026), din
// data/renal-decisions.json. Aplicația nu modifică niciodată singură doza: fiecare regulă dă
// doar un avertisment. Regulile versiunii vechi (renal-rules.json, renalSuggestedDose,
// renalNotes din dose.ts) rămân doar pentru comparația exactă cu versiunea veche (`legacy`).
import decisions from "./data/renal-decisions.json";
import type { Drug } from "./types";

export type RenalKind = "contraindicated" | "notRecommended" | "reduce" | "dosePerM2" | "check" | "general";
export interface RenalBand {
  min?: number;
  max: number;
  kind: RenalKind;
  factor?: number;
  value?: number;
  text?: string;
  when?: { protocolDoseAtLeast?: number; protocolDoseBelow?: number; unit?: string; route?: string };
}
export const RENAL_DECISIONS = decisions as unknown as {
  rules: Record<string, RenalBand[]>;
  creatinineForRepeat: Record<string, { fromCycle: number; atLeastMgDl: number; text: string }>;
  generalWarningBelow: number;
  generalExemptNamePattern: string;
};

/** Are reguli medicamentul? (altfel se aplică avertismentul general sub 50 mL/min) */
export const hasRenalRule = (name: string): boolean => Object.prototype.hasOwnProperty.call(RENAL_DECISIONS.rules, name);

const num = (x: number, digits = 1) => String(Math.round(x * 10 ** digits) / 10 ** digits).replace(".", ",");

function applies(b: RenalBand, d: Pick<Drug, "dosage" | "unit" | "route">, c: number): boolean {
  if (!((b.min === undefined || c >= b.min) && c < b.max)) return false;
  const w = b.when;
  if (!w) return true;
  const dose = parseFloat(String(d.dosage));
  if (w.unit !== undefined && d.unit !== w.unit) return false;
  if (w.protocolDoseAtLeast !== undefined && !(dose >= w.protocolDoseAtLeast)) return false;
  if (w.protocolDoseBelow !== undefined && !(dose < w.protocolDoseBelow)) return false;
  if (w.route !== undefined && !String(d.route || "").toUpperCase().split(/[\s/]+/).includes(w.route.toUpperCase())) return false;
  return true;
}

/** Banda care se aplică, sau null (fără regulă, clearance necunoscut sau peste toate benzile). */
export function renalBand(d: Pick<Drug, "name" | "dosage" | "unit" | "route">, crcl: number): RenalBand | null {
  if (!(crcl > 0)) return null;
  const c = Math.round(crcl);
  return (RENAL_DECISIONS.rules[d.name] || []).find((b) => applies(b, d, c)) ?? null;
}

const generalText = (name: string, c: number) => `Aplicația nu are regulă renală pentru ${name}; la clearance-ul creatininei de ${c} mL/min verifică RCP/protocolul.`;

export interface RenalInput {
  crcl: number;
  bsa: number;
  /** creatinina serică în mg/dL (0 sau lipsă: necunoscută) */
  creatinineMgDl?: number;
  cycle?: number;
}

/**
 * Avertismentele renale pentru un medicament, cu doza calculată `calculated` (mg).
 * Mesajele folosesc numele din date (în engleză); afișarea le traduce (drugNamesInText).
 */
export function renalWarnings(d: Drug, calculated: number, p: RenalInput): string[] {
  const w: string[] = [];
  const rule = hasRenalRule(d.name);
  if (!(p.crcl > 0)) {
    if (rule && calculated > 0)
      w.push(
        `Clearance-ul creatininei este necunoscut: ajustarea renală pentru ${d.name} nu a fost evaluată. Completează creatinina, vârsta, greutatea și sexul.`,
      );
  } else if (calculated > 0) {
    const c = Math.round(p.crcl);
    const b = renalBand(d, p.crcl);
    if (b) {
      switch (b.kind) {
        case "contraindicated":
          w.push(`Atenție: medicamentul este contraindicat la clearance-ul creatininei de ${c} mL/min conform datelor din aplicație. Doza NU a fost modificată; decide dacă se administrează.`);
          break;
        case "notRecommended":
          w.push(`Atenție: medicamentul nu este recomandat la clearance-ul creatininei de ${c} mL/min conform datelor din aplicație. Doza NU a fost modificată; decide dacă se administrează.`);
          break;
        case "reduce": {
          const f = b.factor ?? 1;
          w.push(
            `Atenție: la clearance-ul creatininei de ${c} mL/min datele din aplicație indică o reducere de ${Math.round((1 - f) * 100)}% (aprox. ${num(calculated * f)} ${d.unit === "units" ? "unități" : "mg"}). Doza NU a fost modificată; decide dacă o reduci.`,
          );
          break;
        }
        case "dosePerM2":
          w.push(
            `Atenție: la clearance-ul creatininei de ${c} mL/min datele din aplicație indică ${num(b.value ?? 0, 2)} mg/m²/zi${p.bsa > 0 ? ` (aprox. ${num((b.value ?? 0) * p.bsa)} mg/zi)` : ""}. Doza NU a fost modificată; decide dacă o reduci.`,
          );
          break;
        case "check":
          w.push(`Atenție: la clearance-ul creatininei de ${c} mL/min, ${d.name}: ${String(b.text || "verifică RCP.").replace("{dose}", String(d.dosage))}`);
          break;
        case "general":
          w.push(generalText(d.name, c));
          break;
      }
    } else if (!rule && c < RENAL_DECISIONS.generalWarningBelow && !new RegExp(RENAL_DECISIONS.generalExemptNamePattern, "i").test(String(d.name).trim())) {
      w.push(generalText(d.name, c));
    }
  }
  const cr = RENAL_DECISIONS.creatinineForRepeat[d.name];
  if (cr && calculated > 0 && (p.cycle ?? 1) >= cr.fromCycle && (p.creatinineMgDl ?? 0) >= cr.atLeastMgDl)
    w.push(`Atenție: creatinina serică este ${num(p.creatinineMgDl ?? 0, 2)} mg/dL. ${cr.text}`);
  return w;
}
