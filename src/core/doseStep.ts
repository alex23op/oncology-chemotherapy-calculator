// Logic of the "Calcul doze" step that is not UI: effective BSA, keys that tie saved doses to the
// patient and inputs, editing a dose line, the planned cumulative projection, and the checks plus
// data for generating the treatment sheet.
import { cumulativeFor, cumulativeKey, type CumulativeContext } from "./cumulative";
import { CUMULATIVE_DRUGS } from "./data";
import { finalDoseAlert, sheetNote } from "./dose";
import { patientIdentity, validatePatientSafe } from "./patient";
import type { DrugCalculation, Regimen } from "./types";

/** BSA used for doses: capped at 2 m² when the cap is enabled. */
export const effectiveBsa = (bsa: number, capEnabled?: boolean): number => (capEnabled ? Math.min(bsa, 2) : bsa);

/** Saved doses belong to one patient, regimen and cycle (C1). */
export function doseWorkKey(patient: { cnp?: string; fullName?: string; cycleNumber?: number | string } | null | undefined, regimenId: string | undefined): string {
  const cycle = (patient && patient.cycleNumber) || 1;
  return `${patientIdentity(patient)}|${regimenId ?? ""}|${cycle}`;
}

/** Inputs the saved doses were computed from; when they change, saved doses are stale. */
export function doseInputsKey(bsa: number, weight: unknown, age: unknown, crcl: unknown): string {
  return `${Math.round(bsa * 1e3)}|${weight}|${age}|${crcl ?? ""}`;
}

export type EditableField = "finalDose" | "reductionPercentage" | "solvent" | "notes" | "administrationDuration";

/**
 * Applies a user edit to one dose line. Editing the final dose updates the reduction %;
 * editing the reduction % recomputes the final dose. A final dose more than 10% above the
 * calculated one returns a warning text (the dose is kept: the physician decides).
 */
export function applyDoseEdit(
  lines: DrugCalculation[],
  index: number,
  field: EditableField | string,
  value: string,
): { lines: DrugCalculation[]; increaseWarning?: string } {
  const out = [...lines];
  const V = { ...out[index] };
  let increaseWarning: string | undefined;
  if (field === "finalDose") {
    const q = parseFloat(value) || 0;
    V.finalDose = q;
    if (V.calculatedDose > 0) V.reductionPercentage = Math.round((1 - q / V.calculatedDose) * 100 * 10) / 10;
    if (q > V.calculatedDose * 1.1) {
      const pct = Math.round((q / V.calculatedDose - 1) * 100);
      increaseWarning = `Atenție! Doza pentru ${V.drug.name} este cu ${pct}% mai mare decât doza calculată. Verificați și confirmați dacă doza este corectă.`;
    }
  } else if (field === "reductionPercentage") {
    const q = parseFloat(value) || 0;
    V.reductionPercentage = q;
    V.finalDose = Math.round(V.calculatedDose * (1 - q / 100) * 10) / 10;
  } else if (field === "solvent") {
    V.solvent = value;
    V.selectedSolventType = value;
  } else if (field === "notes") V.notes = value;
  else if (field === "administrationDuration") V.administrationDuration = value;
  out[index] = V;
  return { lines: out, increaseWarning };
}

/**
 * Cumulative doses including this sheet's planned doses (per m² of the effective BSA), excluding
 * the same cycle of the same regimen if it was already done. Null when there is nothing to show.
 *
 * Bleomycin (absolute units) is not divided by BSA (D4; the old version divided it, O14).
 */
export function plannedCumulative(
  patient: { fullName?: string; cnp?: string } | null | undefined,
  bsa: number,
  lines: DrugCalculation[] | null | undefined,
  cycle: number | string,
  regimenId: string | undefined,
  ctx: () => CumulativeContext,
) {
  const name = patient?.fullName;
  if (!name || !(bsa > 0)) return null;
  const planned: Record<string, number> = {};
  (lines || []).forEach((S) => {
    const k = cumulativeKey(S.drug.name);
    if (!k || S.pendingChoice || !(S.finalDose > 0) || S.drug.unit === "AUC") return;
    // D4 (O14, confirmed 04.12.2026): bleomycin counts in absolute units, as everywhere else.
    const abs = CUMULATIVE_DRUGS.find((c) => c.key === k)?.abs;
    planned[k] = (planned[k] || 0) + (abs ? S.finalDose : S.finalDose / bsa);
  });
  if (!Object.keys(planned).length) return null;
  try {
    return cumulativeFor(ctx(), name, {
      planned,
      excludeCycle: cycle as number,
      excludeRegimen: regimenId,
      cnp: String(patient?.cnp || "").replace(/\D/g, "") || undefined,
    });
  } catch {
    return null;
  }
}

export interface PremedItem {
  name: string;
  category?: string;
  [k: string]: unknown;
}

/** Groups the selected premedications for the sheet, as the current version does. */
export function groupPremedications(antiemetics: PremedItem[], selected: PremedItem[]) {
  const lc = (q: PremedItem) => q.name.toLowerCase();
  return {
    antiemetics,
    infusionReactionProphylaxis: selected.filter((q) => q.category === "antihistamine" || lc(q).includes("allerg")),
    gastroprotection: selected.filter((q) => q.category === "h2_blocker" || lc(q).includes("gastro")),
    organProtection: selected.filter((q) => q.category === "corticosteroid" && lc(q).includes("protect")),
    other: selected.filter(
      (q) =>
        q.category === "other" ||
        (!["antihistamine", "h2_blocker"].includes(q.category as string) && !lc(q).includes("allerg") && !lc(q).includes("gastro") && !lc(q).includes("protect")),
    ),
  };
}

export interface GenerateInput {
  patient: Record<string, any> | null | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any -- stored form data
  /** Freshly computed lines (used for "no calculations" and pending choices). */
  computed: DrugCalculation[];
  /** Lines shown to the user (saved or being edited); these go on the sheet. */
  shown: DrugCalculation[] | null | undefined;
  stale: boolean;
  regimen: Regimen;
  bsa: number; // effective BSA
  weight: number;
  crcl: number;
  age: unknown;
  height: unknown;
  sex: unknown;
  supportiveData?: { selectedAntiemetics?: PremedItem[]; selectedPremedications?: PremedItem[]; groupedPremedications?: unknown } | null;
  /** Asked when a final dose is over the limit; return false to cancel. */
  confirm: (message: string) => boolean;
  /** Numele afișat al medicamentului în mesaje (implicit, numele din date). */
  displayName?: (name: string) => string;
}

export type GenerateResult = { ok: false; error: string } | { ok: false; cancelled: true } | { ok: true; sheet: Record<string, unknown> };

/** Checks, in order, whether the sheet may be generated, and builds the sheet's data. */
export function generateSheet(g: GenerateInput): GenerateResult {
  const d = g.patient;
  const dn = g.displayName ?? ((x: string) => x);
  if (!d) return { ok: false, error: 'Vă rugăm să completați datele pacientului în secțiunea "Date pacient"' };
  if (!d.cnp) return { ok: false, error: "Vă rugăm să introduceți CNP-ul pacientului" };
  if (!d.fullName) return { ok: false, error: "Vă rugăm să introduceți numele pacientului" };
  if (!g.computed.length) return { ok: false, error: "Nu există calcule de doze disponibile" };
  const pending = g.computed.filter((q) => q.pendingChoice).map((q) => dn(q.drug.name));
  if (pending.length) return { ok: false, error: `Alegeți doza pentru: ${pending.join(", ")}, înainte de a genera fișa` };
  if (g.stale)
    return {
      ok: false,
      error: "Datele pacientului s-au schimbat după salvarea dozelor. Apasă „Recalculează” sau salvează din nou dozele înainte de a genera fișa.",
    };
  if (!validatePatientSafe(d).isValid) return { ok: false, error: "Datele pacientului au erori. Corectează-le în pasul „Date pacient”." };
  const missing = (g.shown || []).filter((q) => q.selected !== false && !(Number(q.finalDose) > 0)).map((q) => dn(q.drug.name));
  if (missing.length)
    return { ok: false, error: `Doză lipsă sau 0 pentru: ${missing.join(", ")}. Completează datele pacientului (creatinină, greutate, înălțime).` };
  const cx = { bsa: g.bsa, weight: g.weight, crcl: g.crcl, schedule: g.regimen.schedule };
  const over = (g.shown || []).filter((q) => finalDoseAlert(q, cx)).map((q) => dn(q.drug.name));
  if (over.length && !g.confirm(`Doza finală depășește limita din aplicație pentru: ${over.join(", ")}. Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  const sd = g.supportiveData || {};
  const sheet = {
    patient: {
      fullName: d.fullName,
      cnp: d.cnp,
      foNumber: d.foNumber,
      cycleNumber: Number(d.cycleNumber) || 1, // O17: ca număr (datele vechi pot avea text)
      treatmentDate: d.treatmentDate,
      nextCycleDate: d.nextCycleDate,
      age: g.age,
      weight: g.weight,
      height: g.height,
      bsa: g.bsa,
      creatinineClearance: g.crcl,
      sex: g.sex,
    },
    regimen: g.regimen,
    calculatedDrugs: Array.isArray(g.shown)
      ? g.shown.map((q) => ({
          name: q.drug.name,
          ...q.drug,
          calculatedDose: q.calculatedDose,
          finalDose: q.finalDose,
          adjustmentNotes: sheetNote(q, cx),
          preparationInstructions: q.preparationInstructions,
          administrationDuration: q.administrationDuration || q.drug.administrationDuration,
          solvent: q.selectedSolventType || q.solvent || "Normal Saline 0.9%",
          // Volumul pe fișă: singurul volum al schemei; la mai multe volume, doar cel ales explicit
          // la „Calcul doze” (O15). Fără alegere, ca acum: nu se tipărește.
          volume: Array.isArray(q.drug.availableVolumes)
            ? q.drug.availableVolumes.length === 1
              ? q.drug.availableVolumes[0]
              : q.volumeChosen && q.drug.availableVolumes.length > 1
                ? q.selectedVolume
                : undefined
            : undefined,
        }))
      : [],
    premedications: groupPremedications(sd.selectedAntiemetics || [], sd.selectedPremedications || []),
    solventGroups: sd.groupedPremedications || { groups: [], individual: [] },
    clinicalNotes: "",
    preparingPharmacist: "",
    verifyingNurse: "",
    bsaCapEnabled: d.bsaCapEnabled,
    effectiveBsa: g.bsa,
  };
  return { ok: true, sheet };
}
