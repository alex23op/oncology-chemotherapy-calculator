// Cumulative doses (anthracyclines, oxaliplatin, bleomycin, mitomycin): done + prior + planned,
// against lifetime limits. One implementation for the calculator and the scheduler (H9).
import { CUMULATIVE_DRUGS, DRUG_LIMITS } from "./data";
import { matchSheet } from "./sheets";
import { nameKey, round1 } from "./text";
import type { Appointment, SheetRecord } from "./types";

export const LIMITS_KEY = "onco_programator_v1_lim";
export const PRIOR_KEY = "onco_programator_v1_prior";

/** Cumulative-dose key of a drug name (English names), or null. Liposomal/pegylated forms are excluded. */
export function cumulativeKey(name: unknown): string | null {
  const n = String(name || "").toLowerCase();
  if (/lipos|pegyl|caelyx|doxil/.test(n)) return null;
  return CUMULATIVE_DRUGS.find((a) => n.includes(a.match))?.key ?? null;
}

/** Lifetime limit: the user's override (0 or invalid = no limit), else the reference maximum. */
export function effectiveLimit(key: string, overrides: Record<string, unknown> = {}): number | undefined {
  if (Object.prototype.hasOwnProperty.call(overrides, key)) {
    const v = Number(overrides[key]);
    return v > 0 ? v : undefined;
  }
  const d = DRUG_LIMITS[key];
  return d && (d.unit === "mg/m²" || d.unit === "units") && d.maxCumulative ? d.maxCumulative : undefined;
}

/** Amounts in a sheet: per m² (mg / sheet BSA), or absolute for bleomycin. noBsa when BSA is missing. */
export function sheetAmounts(s: Pick<SheetRecord, "drugs" | "bsa">): { amounts: Record<string, number>; noBsa: boolean } {
  const amounts: Record<string, number> = {};
  let noBsa = false;
  for (const d of s.drugs || []) {
    const k = cumulativeKey(d.name);
    if (k && d.dose > 0 && CUMULATIVE_DRUGS.find((a) => a.key === k)!.abs) {
      amounts[k] = (amounts[k] || 0) + d.dose;
      continue;
    }
    if (!k || !(d.dose > 0) || d.unit !== "mg") continue;
    if (!(Number(s.bsa) > 0)) {
      noBsa = true;
      continue;
    }
    amounts[k] = (amounts[k] || 0) + d.dose / Number(s.bsa);
  }
  return { amounts, noBsa };
}

export interface CumulativeContext {
  appts: Appointment[];
  sheets: SheetRecord[];
  limits: Record<string, unknown>;
  prior: Record<string, Record<string, number>>; // keyed by patient name key (O4: to move to CNP in stage 3)
}

export interface CumulativeRow {
  key: string;
  label: string;
  u: string;
  done: number;
  prior: number;
  planned: number;
  total: number;
  limit?: number;
  pct?: number;
  over: boolean;
}

export interface CumulativeOptions {
  cnp?: string;
  forAppt?: Appointment;
  planned?: Record<string, number>;
  excludeCycle?: number;
  excludeRegimen?: string;
  excludeApptId?: string;
}

const isDone = (a: Pick<Appointment, "st">) => a.st === "efectuat" || a.st === "redus";

/**
 * Cumulative doses of a patient (by name `cod`, and by CNP when known).
 * - done: cures marked done/reduced, from their matched sheets (each sheet counted once);
 *   with a CNP, sheets of a namesake with another CNP are excluded and sheets with this CNP under
 *   another name are included;
 * - prior: doses given outside the app (entered by the user);
 * - planned: given explicitly (calculator) or from the sheet of `forAppt` when not done yet.
 * When no CNP is given but `forAppt` has its own matching sheet with a CNP, that CNP is used.
 */
export function cumulativeFor(ctx: CumulativeContext, cod: string, o: CumulativeOptions = {}) {
  const key = nameKey(cod);
  let cnp = o.cnp;
  if (!cnp && o.forAppt) {
    const own = matchSheet(ctx.sheets, o.forAppt);
    if (own && !own.mismatch && own.cnp) cnp = own.cnp;
  }
  const cnps = new Set<string>();
  const done: Record<string, number> = {};
  const used = new Set<string>();
  let missingSheets = 0;
  let noBsa = 0;
  for (const a of ctx.appts) {
    if (a.tip !== "Cură" || !isDone(a) || a.id === o.excludeApptId) continue;
    const sameName = nameKey(a.cod) === key;
    const s = matchSheet(ctx.sheets, a);
    if (!sameName) {
      if (!(cnp && s && !s.weak && s.cnp === cnp)) continue;
    } else {
      if (!s) {
        missingSheets++;
        continue;
      }
      if (s.cnp) cnps.add(s.cnp);
      if (cnp && s.cnp && s.cnp !== cnp) continue;
    }
    if (used.has(s!.id) || (o.excludeCycle && s!.cycle === o.excludeCycle && (!o.excludeRegimen || s!.regimenId === o.excludeRegimen))) continue;
    used.add(s!.id);
    const r = sheetAmounts(s!);
    if (r.noBsa) noBsa++;
    for (const [k, v] of Object.entries(r.amounts)) done[k] = (done[k] || 0) + v;
  }
  let planned = o.planned || {};
  if (!o.planned && o.forAppt && !isDone(o.forAppt)) {
    const s = matchSheet(ctx.sheets, o.forAppt);
    if (s) planned = sheetAmounts(s).amounts;
  }
  const prior = ctx.prior[key] || {};
  const rows: CumulativeRow[] = [];
  for (const { key: k, label, abs } of CUMULATIVE_DRUGS) {
    const d = done[k] || 0;
    const p = prior[k] || 0;
    const pl = planned[k] || 0;
    if (!(d > 0 || p > 0 || pl > 0)) continue;
    const total = d + p + pl;
    const limit = effectiveLimit(k, ctx.limits);
    rows.push({
      key: k,
      label,
      u: abs ? "unități" : "mg/m²",
      done: round1(d),
      prior: round1(p),
      planned: round1(pl),
      total: round1(total),
      limit,
      pct: limit ? Math.round((total / limit) * 100) : undefined,
      over: !!limit && total > limit,
    });
  }
  return { rows, missingSheets: rows.length ? missingSheets : 0, noBsa: rows.length ? noBsa : 0, homonym: !cnp && cnps.size > 1 };
}

/** One line of text for a cumulative row, as shown in the calculator and the scheduler. */
export function describeCumulativeRow(r: CumulativeRow): string {
  const parts = [r.done > 0 ? r.done + " efectuat" : "", r.prior > 0 ? r.prior + " anterior" : "", r.planned > 0 ? r.planned + " planificat" : ""].filter(Boolean);
  return (
    r.label +
    ": " +
    parts.join(" + ") +
    (parts.length > 1 ? " = " + r.total : "") +
    " " +
    (r.u || "mg/m²") +
    (r.limit ? " (limita " + r.limit + ", " + r.pct + "%)" : " (fără limită setată)")
  );
}

/** Reads the cumulative context from storage (appointments, sheets, limits, prior doses). */
export function loadCumulativeContext(storage: Pick<Storage, "getItem"> = localStorage): CumulativeContext {
  const parse = <T,>(k: string, d: T): T => {
    try {
      const v = JSON.parse(storage.getItem(k) || "");
      return v && typeof v === "object" ? v : d;
    } catch {
      return d;
    }
  };
  const appts = parse<unknown>("onco_programator_v1", []);
  let sheets: SheetRecord[] = [];
  try {
    const v = JSON.parse(storage.getItem("onco_sheets_v1") || "[]");
    sheets = Array.isArray(v) ? v : [];
  } catch {
    sheets = [];
  }
  return { appts: Array.isArray(appts) ? (appts as Appointment[]) : [], sheets, limits: parse(LIMITS_KEY, {}), prior: parse(PRIOR_KEY, {}) };
}
