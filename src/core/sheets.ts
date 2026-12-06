// Saved treatment sheets (storage key onco_sheets_v1): building the record, saving with
// de-duplication, matching a sheet to an appointment, pruning. Used by the calculator and the scheduler.
import { patientIdentity } from "./patient";
import { nameKey, nameKeySorted, toIsoDay } from "./text";
import type { Appointment, SheetRecord } from "./types";

export const SHEETS_KEY = "onco_sheets_v1";
/** Limita de fișe păstrate automat; fișele curelor efectuate nu intră la socoteală (C1). */
export const MAX_SHEETS = 500;

type Store = Pick<Storage, "getItem" | "setItem">;

/**
 * O fișă citită din stocare sau dintr-un fișier importat (etapa 6, M3): fără fișele care nu sunt
 * obiecte și fără medicamentele care nu au nume (un import greșit oprea programatorul și lista
 * pentru farmacie). Fișele bune rămân neschimbate.
 */
export function cleanSheet(s: unknown): SheetRecord | null {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  const r = s as SheetRecord & Record<string, unknown>;
  if (!Array.isArray(r.drugs)) return { ...r, drugs: [] } as SheetRecord;
  const ok = r.drugs.every((d) => d && typeof d === "object" && typeof (d as { name?: unknown }).name === "string");
  return ok ? r : ({ ...r, drugs: r.drugs.filter((d) => d && typeof d === "object" && typeof (d as { name?: unknown }).name === "string") } as SheetRecord);
}

export function loadSheets(storage: Store = localStorage): SheetRecord[] {
  try {
    const v = JSON.parse(storage.getItem(SHEETS_KEY) || "[]");
    return Array.isArray(v) ? v.map(cleanSheet).filter((s): s is SheetRecord => !!s) : [];
  } catch {
    return [];
  }
}

/** True when two sheets may belong to the same patient: same name, and CNPs equal or one missing. */
function samePatient(a: Pick<SheetRecord, "fullName" | "cnp">, b: Pick<SheetRecord, "fullName" | "cnp">): boolean {
  if (nameKey(a.fullName) !== nameKey(b.fullName)) return false;
  const ca = String(a.cnp || "");
  const cb = String(b.cnp || "");
  return !ca || !cb || ca === cb;
}

/**
 * Adds a sheet, replacing an earlier version of the same sheet: same appointment and same patient,
 * or same patient, regimen and cycle. Keeps the last `max` sheets.
 *
 * Intentional change (O6, docs/pas5/ETAPA-0B.md): the patient comparison also requires compatible
 * CNPs, so saving a sheet no longer deletes the sheet of a namesake with another CNP.
 */
export function upsertSheet(list: SheetRecord[], s: SheetRecord, max = MAX_SHEETS, keep: ReadonlySet<string> = new Set()): SheetRecord[] {
  const replaces = (i: SheetRecord) =>
    (!!s.apptId && i.apptId === s.apptId && samePatient(i, s)) ||
    // fișele zilelor 8/15 (day > 1, 05.12.2026) nu înlocuiesc fișa zilei 1 a aceluiași ciclu
    (samePatient(i, s) && i.regimenId === s.regimenId && i.cycle === s.cycle && (Number(i.day) || 1) === (Number(s.day) || 1));
  return capSheets(list.filter((i) => !replaces(i)).concat(s), max, keep);
}

const isDoneCure = (a: Pick<Appointment, "tip" | "st">) => a.tip === "Cură" && (a.st === "efectuat" || a.st === "redus");

/**
 * C1 (auditul terț, 06.12.2026): fișele curelor efectuate (sau reduse) – cele din care se adună
 * dozele cumulative – nu se mai șterg automat: nici prin limita de fișe, nici prin butoanele de
 * ștergere din programator. Întoarce id-urile lor (fișa găsită pentru fiecare cură efectuată).
 */
export function doneSheetIds(sheets: SheetRecord[], appts: unknown): Set<string> {
  const out = new Set<string>();
  if (!Array.isArray(appts)) return out;
  for (const a of appts as Appointment[]) {
    if (!a || typeof a !== "object" || !isDoneCure(a)) continue;
    const s = matchSheet(sheets, a);
    if (s) out.add(s.id);
  }
  return out;
}

/** Programările din stocare (pentru `doneSheetIds`), sau listă goală. */
export function storedAppts(storage: Pick<Storage, "getItem">): unknown[] {
  try {
    const v = JSON.parse(storage.getItem("onco_programator_v1") || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * Păstrează cel mult `max` fișe, scoțând întâi cele mai vechi din listă; fișele din `keep` nu se
 * scot niciodată (C1), chiar dacă totalul rămâne peste `max`. Ultima fișă (cea abia salvată) rămâne.
 */
export function capSheets(list: SheetRecord[], max: number, keep: ReadonlySet<string> = new Set()): SheetRecord[] {
  let extra = list.length - max;
  if (extra <= 0) return list;
  return list.filter((s, i) => {
    if (extra > 0 && !keep.has(s.id) && i < list.length - 1) {
      extra--;
      return false;
    }
    return true;
  });
}

/**
 * The sheet of an appointment: the latest sheet bound to it (flagged `mismatch` when its patient
 * name or CNP does not match the appointment), else, for a cure with a cycle number, the latest
 * sheet with the same name, cycle and regimen (flagged `weak`).
 */
export function matchSheet(
  sheets: SheetRecord[],
  a: Pick<Appointment, "id" | "cod" | "cn" | "pid" | "prot"> & { zi?: number },
  o: { legacy?: boolean } = {},
): (SheetRecord & { mismatch?: true; weak?: true }) | null {
  const latest = (l: SheetRecord[]) => l.slice().sort((x, y) => y.savedAt - x.savedAt)[0] || null;
  const byAppt = latest(sheets.filter((s) => s.apptId === a.id));
  if (byAppt) {
    // O2 (etapa 3): codul programării se compară cu CNP-ul fișei doar dacă are cifre; altfel un
    // nume fără cifre și o fișă fără CNP păreau „același pacient” și fișa pe alt nume nu era semnalată.
    // `legacy`: regula versiunii vechi, doar pentru comparația exactă din teste
    const digits = String(a.cod || "").replace(/\D/g, "");
    return nameKeySorted(byAppt.fullName) === nameKeySorted(a.cod) || ((!!digits || o.legacy) && digits === String(byAppt.cnp || "")) ? byAppt : { ...byAppt, mismatch: true };
  }
  if (!a.cn) return null;
  const s = latest(
    sheets.filter(
      (s) =>
        nameKey(s.fullName) === nameKey(a.cod) &&
        s.cycle === a.cn &&
        (Number(s.day) || 1) === (Number(a.zi) || 1) && // ziua din ciclu (05.12.2026)
        (a.pid ? s.regimenId === a.pid : !!a.prot && nameKey(s.regimenName) === nameKey(a.prot)),
    ),
  );
  return s ? { ...s, weak: true } : null;
}

/**
 * Keeps sheets younger than `days` days (0 deletes all), except the sheets of done cures (C1), which
 * are always kept. `appts`: the appointments (default: those in storage). Returns how many were kept.
 */
export function pruneSheets(days: number, storage: Store = localStorage, now = Date.now(), appts: unknown = storedAppts(storage)): number {
  const all = loadSheets(storage);
  const done = doneSheetIds(all, appts);
  const keep = all.filter((s) => done.has(s.id) || (days > 0 && now - s.savedAt < days * 864e5));
  storage.setItem(SHEETS_KEY, JSON.stringify(keep));
  return keep.length;
}

export interface SheetSource {
  patient?: { fullName?: string; cnp?: string; cycleNumber?: number | string; bsa?: number | string; treatmentDate?: unknown };
  regimen?: { id?: string; name?: string };
  calculatedDrugs?: {
    name: string;
    dosage?: string;
    unit?: string;
    finalDose?: number;
    calculatedDose?: number;
    route?: string;
    day?: string;
    solvent?: string;
    selectedVolume?: number;
    volume?: number;
    administrationDuration?: string;
  }[];
  premedications?: Record<string, unknown>;
  /** ziua din ciclu a fișei separate (8, 15 – cetuximab); lipsă = ziua 1 */
  day?: number;
}

const PREMED_GROUPS = ["antiemetics", "infusionReactionProphylaxis", "gastroprotection", "organProtection", "other"];

/** Builds the stored sheet record from the generated sheet's data. */
export function buildSheetRecord(t: SheetSource, apptId: string | undefined, now = Date.now(), rand: () => number = Math.random): SheetRecord {
  const p = t.patient || {};
  const pm = (t.premedications || {}) as Record<string, unknown>;
  const premeds = PREMED_GROUPS.flatMap((g) => (Array.isArray(pm[g]) ? (pm[g] as { name?: string; dosage?: string; unit?: string }[]) : [])).map((l) =>
    [l.name, l.dosage && l.dosage + (l.unit ? " " + l.unit : "")].filter(Boolean).join(" "),
  );
  return {
    id: String(now) + "-" + rand().toString(36).slice(2, 7),
    apptId,
    fullName: p.fullName || "",
    cnp: p.cnp,
    regimenId: t.regimen?.id || "",
    regimenName: t.regimen?.name || "",
    cycle: Number(p.cycleNumber) || 1,
    bsa: Number(p.bsa) > 0 ? Number(p.bsa) : undefined,
    treatmentDate: toIsoDay(p.treatmentDate),
    savedAt: now,
    drugs: (t.calculatedDrugs || []).map((l) => ({
      name: l.name,
      dose: Number(l.finalDose ?? l.calculatedDose) || 0,
      unit: l.unit === "AUC" ? "mg" : String(l.unit).replace(/\/(m²|kg).*/, "") || "mg",
      schemeDose: l.dosage + " " + l.unit,
      route: l.route || "",
      day: l.day || "",
      solvent: l.solvent || "",
      volume: l.selectedVolume ?? l.volume,
      duration: l.administrationDuration || "",
    })),
    premeds,
    ...(Number(t.day) > 1 ? { day: Number(t.day) } : {}),
  };
}

/**
 * Saves a generated sheet. Regenerating the same sheet (same patient, regimen, cycle and
 * appointment) in the same session keeps its id, so it replaces itself. Create ONE saver per app.
 *
 * Intentional change (D1, with O6): the patient part of the key is the patient identity (CNP, or
 * the name when there is no CNP), so a namesake's sheet is never overwritten through a reused id.
 */
export function createSheetSaver() {
  // ultima fișă salvată, pe fiecare zi din ciclu (ziua 1 și fișele separate ale zilelor 8/15)
  const last = new Map<number, { key: string; id: string }>();
  return function saveSheet(t: SheetSource, apptId: string | undefined, storage: Store = localStorage, now = Date.now()): SheetRecord {
    const rec = buildSheetRecord(t, apptId, now);
    const day = Number(rec.day) || 1;
    const key = patientIdentity({ cnp: rec.cnp, fullName: rec.fullName }) + "|" + rec.regimenId + "|" + rec.cycle + "|" + (apptId || "");
    const l = last.get(day);
    if (!l || l.key !== key) last.set(day, { key, id: rec.id });
    rec.id = last.get(day)!.id;
    const others = loadSheets(storage).filter((l) => l.id !== rec.id);
    storage.setItem(SHEETS_KEY, JSON.stringify(upsertSheet(others, rec, MAX_SHEETS, doneSheetIds(others, storedAppts(storage)))));
    return rec;
  };
}

/** Programarea de care e legată acum fișa zilei `day` (8, 15) a pacientului, schemei și ciclului. */
export function dayLink(sheets: SheetRecord[], p: { fullName?: string; cnp?: string }, regimenId: string, cycle: number, day: number): string | undefined {
  const me = { fullName: String(p.fullName || ""), cnp: p.cnp };
  return sheets
    .filter((s) => samePatient(s, me) && s.regimenId === regimenId && s.cycle === cycle && (Number(s.day) || 1) === day && s.apptId)
    .sort((a, b) => b.savedAt - a.savedAt)[0]?.apptId;
}

/**
 * Scoate fișele zilelor 8/15 care nu mai sunt pe fișa nouă (de ex. cetuximab trecut la 2 săptămâni),
 * în afara celor legate de o vizită care rămâne în programator (`keepAppt`). Întoarce zilele scoase.
 */
export function removeStaleDaySheets(
  p: { fullName?: string; cnp?: string },
  regimenId: string,
  cycle: number,
  keepDays: number[],
  keepAppt: (id: string) => boolean,
  storage: Store = localStorage,
): number[] {
  const me = { fullName: String(p.fullName || ""), cnp: p.cnp };
  const removed: number[] = [];
  const all = loadSheets(storage);
  // C1: fișa unei cure efectuate (zilele 8/15 incluse) nu se scoate
  const done = doneSheetIds(all, storedAppts(storage));
  const list = all.filter((s) => {
    const day = Number(s.day) || 1;
    const stale = day > 1 && !done.has(s.id) && samePatient(s, me) && s.regimenId === regimenId && s.cycle === cycle && !keepDays.includes(day) && !(s.apptId && keepAppt(s.apptId));
    if (stale) removed.push(day);
    return !stale;
  });
  if (removed.length) storage.setItem(SHEETS_KEY, JSON.stringify(list));
  return removed;
}
