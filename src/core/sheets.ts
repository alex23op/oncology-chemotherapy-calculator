// Saved treatment sheets (storage key onco_sheets_v1): building the record, saving with
// de-duplication, matching a sheet to an appointment, pruning. Used by the calculator and the scheduler.
import { cumulativeKey } from "./cumulative";
import { linkOn } from "./link";
import { SHEETS_DEL, recordChanges } from "./deletions";
import { premedDoseLine } from "./premedDose";
import { differentCnp, patientIdentity } from "./patient";
import { nameKey, nameKeySorted, toIsoDay } from "./text";
import { sheetNumber } from "./sheetStamp";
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

const dayNo = (v: unknown): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? ""));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null;
};
/** Zilele dintre două date ISO, sau null când una lipsește. */
export function daysApart(a: unknown, b: unknown): number | null {
  const x = dayNo(a);
  const y = dayNo(b);
  return x === null || y === null ? null : Math.abs(x - y);
}
/** Zilele de la `a` la `b` (negativ dacă `b` e înainte), sau null când o dată lipsește. */
const signedDays = (a: unknown, b: unknown): number | null => {
  const x = dayNo(a);
  const y = dayNo(b);
  return x === null || y === null ? null : y - x;
};
/**
 * Auditul 2 (23.12.2026): două fișe cu același pacient, aceeași schemă și același ciclu sunt ale
 * aceleiași cure doar dacă datele lor sunt la cel mult atâtea zile. Altfel e o cură veche (schema
 * reluată sau ciclul lăsat din greșeală la 1).
 */
export const SAME_CURE_DAYS = 10;
export const sameCureDate = (a: unknown, b: unknown): boolean => {
  const d = daysApart(a, b);
  return d === null || d <= SAME_CURE_DAYS;
};

const sameSlot = (i: SheetRecord, s: SheetRecord) =>
  samePatient(i, s) && i.regimenId === s.regimenId && i.cycle === s.cycle && (Number(i.day) || 1) === (Number(s.day) || 1);

/** Fișa unei cure deja efectuate pe care o fișă nouă (același ciclu, aceeași cură) ar înlocui-o. */
export function doneSheetToReplace(sheets: SheetRecord[], appts: unknown, s: { fullName?: string; cnp?: string; regimenId?: string; cycle: number; treatmentDate?: unknown }): SheetRecord | null {
  if (!linkOn()) return null; // fișa regenerată o înlocuiește pe cea dinainte
  const done = doneSheetIds(sheets, appts);
  const probe = { ...s, fullName: s.fullName || "", regimenId: s.regimenId || "", day: 1 } as unknown as SheetRecord;
  return sheets.find((i) => done.has(i.id) && sameSlot(i, probe) && sameCureDate(i.treatmentDate, s.treatmentDate)) ?? null;
}

/**
 * Adds a sheet, replacing an earlier version of the same sheet: same appointment and same patient,
 * or same patient, regimen and cycle. Keeps the last `max` sheets.
 *
 * Intentional change (O6, docs/pas5/ETAPA-0B.md): the patient comparison also requires compatible
 * CNPs, so saving a sheet no longer deletes the sheet of a namesake with another CNP.
 */
export function upsertSheet(list: SheetRecord[], s: SheetRecord, max = MAX_SHEETS, keep: ReadonlySet<string> = new Set()): SheetRecord[] {
  const replaces = (i: SheetRecord) => {
    // Auditul 2: fișa unei cure efectuate (din `keep`) se înlocuiește doar cu aceeași cură (aceeași schemă,
    // același ciclu, la cel mult câteva zile); altfel rămâne în istoric, chiar cu aceeași programare
    if (keep.has(i.id)) return sameSlot(i, s) && sameCureDate(sheetDate(i), sheetDate(s));
    return (!!s.apptId && i.apptId === s.apptId && samePatient(i, s)) ||
    // fișele zilelor 8/15 (day > 1, 05.12.2026) nu înlocuiesc fișa zilei 1 a aceluiași ciclu
      sameSlot(i, s);
  };
  return capSheets(list.filter((i) => !replaces(i)).concat(s), max, keep);
}

export const localDay = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
/** Data fișei; la fișele vechi fără dată, ziua în care au fost salvate. */
export function sheetDate(s: Pick<SheetRecord, "treatmentDate" | "savedAt">): string {
  if (dayNo(s.treatmentDate) !== null) return String(s.treatmentDate);
  const t = new Date(Number(s.savedAt));
  return Number(s.savedAt) > 0 && !Number.isNaN(t.getTime()) ? localDay(t) : "";
}

const cumulativeDrugs = (s: SheetRecord) => (s.drugs || []).filter((d) => d.dose > 0 && cumulativeKey(d.name));

/**
 * Fișele altor zile ale aceleiași cure cu medicamente cumulative (doxorubicina din MVAC, ziua 2; bleomicina
 * din BEP, zilele 8 și 15; 30.12.2026). Un medicament de pe fișa zilei 1 se ia doar din zilele trecute pe ea
 * (`sheetDays`): o fișă rămasă dintr-o generare veche, pentru o zi omisă acum, nu se adună.
 * Câte o fișă pe zi (ultima), doar cu medicamentele de adunat.
 */
export function otherDaySheets(sheets: SheetRecord[], s: SheetRecord): SheetRecord[] {
  if ((Number(s.day) || 1) > 1) return [];
  const days = new Map(cumulativeDrugs(s).map((d) => [cumulativeKey(d.name), d.sheetDays]));
  const start = sheetDate(s);
  const byDay = new Map<number, SheetRecord>();
  for (const x of sheets) {
    const day = Number(x.day) || 1;
    if (day < 2 || x.regimenId !== s.regimenId || x.cycle !== s.cycle || !samePatient(x, s)) continue;
    const drugs = cumulativeDrugs(x).filter((d) => days.get(cumulativeKey(d.name))?.includes(day) ?? true);
    if (!drugs.length) continue;
    const gap = signedDays(start, sheetDate(x));
    if (gap !== null && Math.abs(gap - (day - 1)) > SAME_CURE_DAYS) continue; // altă cură (schema reluată)
    const cur = byDay.get(day);
    if (!cur || x.savedAt > cur.savedAt) byDay.set(day, { ...x, drugs });
  }
  return [...byDay.values()];
}

/** Curele unui pacient cu medicamente cumulative, din fișele generate (ziua 1), de la cea mai veche. */
export function patientCures(sheets: SheetRecord[], p: { fullName?: string; cnp?: string }): SheetRecord[] {
  const me = { fullName: String(p.fullName || ""), cnp: String(p.cnp || "").replace(/\D/g, "") || undefined };
  return sheets
    .filter((s) => (Number(s.day) || 1) === 1 && samePatient(s, me) && (cumulativeDrugs(s).length > 0 || otherDaySheets(sheets, s).length > 0))
    .sort((a, b) => sheetDate(a).localeCompare(sheetDate(b)) || a.savedAt - b.savedAt);
}

/** Toate fișele pacientului (ziua 1), cu cea mai nouă prima. */
export function patientSheets(sheets: SheetRecord[], p: { fullName?: string; cnp?: string }): SheetRecord[] {
  const me = { fullName: String(p.fullName || ""), cnp: String(p.cnp || "").replace(/\D/g, "") || undefined };
  return sheets.filter((s) => (Number(s.day) || 1) === 1 && samePatient(s, me)).sort((a, b) => sheetDate(b).localeCompare(sheetDate(a)) || b.savedAt - a.savedAt);
}

/** „Nu s-a administrat”: fișa rămâne, dar nu se adună. `mk`: momentul bifei, pentru combinarea între calculatoare. */
export function setNotGiven(id: string, v: boolean, storage: Store = localStorage, now = Date.now()): void {
  storage.setItem(SHEETS_KEY, JSON.stringify(loadSheets(storage).map((s) => (s.id === id ? { ...s, notGiven: v, mk: Math.max(now, (Number(s.mk) || 0) + 1) } : s))));
}

/** Celelalte fișe (ziua 1) legate de aceeași programare, la peste 10 zile de fișa ei; vezi `matchSheet`. */
export function otherBoundSheets(sheets: SheetRecord[], a: Pick<Appointment, "id">, used: SheetRecord | null): SheetRecord[] {
  return used ? sheets.filter((s) => s.apptId === a.id && s.id !== used.id && (Number(s.day) || 1) === (Number(used.day) || 1) && !sameCureDate(sheetDate(s), sheetDate(used))) : [];
}

/**
 * Fișele curelor trecute nemarcate „efectuat”, cu medicamente cumulative (27.12.2026): singura urmă a
 * unor doze poate administrate. Nu intră: curele anulate, amânate sau mutate la altă dată.
 */
export function unmarkedSheetIds(sheets: SheetRecord[], appts: unknown, now = Date.now()): Set<string> {
  if (!linkOn()) return new Set(); // fără programator nu există „nemarcate”: fișele se socotesc administrate
  const today = localDay(new Date(now));
  const byId = new Map((Array.isArray(appts) ? (appts as Appointment[]) : []).filter((a) => a && typeof a === "object").map((a) => [a.id, a]));
  const done = doneSheetIds(sheets, appts);
  const out = new Set<string>();
  for (const s of sheets) {
    const date = sheetDate(s);
    if (done.has(s.id) || (Number(s.day) || 1) > 1 || !date || !(date < today)) continue;
    const other = otherDaySheets(sheets, s);
    if (!cumulativeDrugs(s).length && !other.length) continue;
    const a = s.apptId ? byId.get(s.apptId) : undefined;
    if (a && (a.st === "anulat" || a.st === "amanat" || !sameCureDate(a.da, date))) continue;
    out.add(s.id);
    for (const x of other) out.add(x.id);
  }
  return out;
}

const isDoneCure = (a: Pick<Appointment, "tip" | "st">) => a.tip === "Cură" && (a.st === "efectuat" || a.st === "redus");

/**
 * C1 (auditul terț, 06.12.2026): fișele curelor efectuate (sau reduse) – cele din care se adună
 * dozele cumulative – nu se mai șterg automat: nici prin limita de fișe, nici prin butoanele de
 * ștergere din programator. Întoarce id-urile lor (fișa găsită pentru fiecare cură efectuată).
 */
export function doneSheetIds(sheets: SheetRecord[], appts: unknown, o: { far?: boolean } = {}): Set<string> {
  const out = new Set<string>();
  if (!linkOn()) {
    // fără programator: fișele din care se adună dozele cumulative se păstrează
    for (const s of sheets) {
      const other = otherDaySheets(sheets, s);
      if (cumulativeDrugs(s).length || other.length) out.add(s.id);
      for (const x of other) out.add(x.id);
    }
    return out;
  }
  if (!Array.isArray(appts)) return out;
  for (const a of appts as Appointment[]) {
    if (!a || typeof a !== "object" || !isDoneCure(a)) continue;
    const s = matchSheet(sheets, a);
    // fișa altei cure (`far`, auditul 2) nu e a acesteia
    if (!s || (s.far && !o.far)) continue;
    out.add(s.id);
    // și fișa altei zile, când doar ea are medicamentul cumulativ (MVAC, ziua 2)
    if (!s.mismatch) for (const x of otherDaySheets(sheets, s)) out.add(x.id);
  }
  return out;
}

/** Programările din stocare (pentru `doneSheetIds`), sau listă goală. */
export function storedAppts(storage: Pick<Storage, "getItem">): unknown[] {
  if (!linkOn()) return []; // calculatorul nu citește programările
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
  a: Pick<Appointment, "id" | "cod" | "cn" | "pid" | "prot"> & { zi?: number; da?: string; cnp?: string },
  o: { legacy?: boolean } = {},
): (SheetRecord & { mismatch?: true; weak?: true; far?: true; moved?: true }) | null {
  const latest = (l: SheetRecord[]) => l.slice().sort((x, y) => y.savedAt - x.savedAt)[0] || null;
  // două fișe legate de aceeași programare, la peste 10 zile una de alta (cură nemarcată, apoi altă
  // generare, 27.12.2026): cea mai apropiată de data programării
  const bound = sheets.filter((s) => s.apptId === a.id);
  const near1 = o.legacy ? bound : bound.filter((s) => sameCureDate(sheetDate(s), a.da));
  const byAppt = latest(near1.length ? near1 : bound);
  if (byAppt) {
    // O2 (etapa 3): codul programării se compară cu CNP-ul fișei doar dacă are cifre; altfel un
    // nume fără cifre și o fișă fără CNP păreau „același pacient” și fișa pe alt nume nu era semnalată.
    // `legacy`: regula versiunii vechi, doar pentru comparația exactă din teste
    const digits = String(a.cod || "").replace(/\D/g, "");
    // `moved`: programarea a fost mutată mult după data fișei (dozele trebuie reconfirmate)
    const s = o.legacy || sameCureDate(byAppt.treatmentDate, a.da) ? byAppt : { ...byAppt, moved: true as const };
    // programarea ține și CNP-ul (30.12.2026): fișa unui omonim nu e a acestui pacient
    if (!o.legacy && differentCnp(a.cnp, byAppt.cnp)) return { ...s, mismatch: true };
    return nameKeySorted(byAppt.fullName) === nameKeySorted(a.cod) || ((!!digits || o.legacy) && digits === String(byAppt.cnp || "")) ? s : { ...s, mismatch: true };
  }
  if (!a.cn) return null;
  const candidates = sheets.filter(
      (s) =>
        nameKey(s.fullName) === nameKey(a.cod) &&
        (!!o.legacy || !differentCnp(a.cnp, s.cnp)) &&
        s.cycle === a.cn &&
        (Number(s.day) || 1) === (Number(a.zi) || 1) && // ziua din ciclu (05.12.2026)
        (a.pid ? s.regimenId === a.pid : !!a.prot && nameKey(s.regimenName) === nameKey(a.prot)),
  );
  if (o.legacy) {
    const s = latest(candidates);
    return s ? { ...s, weak: true } : null;
  }
  // Auditul 2 (23.12.2026): când aceeași schemă a fost dată de două ori, fișa cu data cea mai
  // apropiată de programare (nu ultima salvată); `far` = fișa e de la altă dată (altă cură).
  const dist = (s: SheetRecord) => daysApart(s.treatmentDate, a.da) ?? 0;
  const near = candidates.length ? Math.min(...candidates.map(dist)) : 0;
  const s = latest(candidates.filter((x) => dist(x) === near));
  return s ? { ...s, weak: true, ...(near > SAME_CURE_DAYS ? { far: true as const } : {}) } : null;
}

/**
 * Keeps sheets younger than `days` days (0 deletes all), except the sheets of done cures (C1), which
 * are always kept. `appts`: the appointments (default: those in storage). Returns how many were kept.
 */
export function pruneSheets(days: number, storage: Store = localStorage, now = Date.now(), appts: unknown = storedAppts(storage)): number {
  const all = loadSheets(storage);
  const done = doneSheetIds(all, appts, { far: true }); // la ștergere se păstrează și cele nesigure
  const keep = all.filter((s) => done.has(s.id) || (days > 0 && now - s.savedAt < days * 864e5));
  const kept = new Set(keep.map((s) => s.id));
  recordChanges(SHEETS_DEL, { removed: all.filter((s) => !kept.has(s.id)).map((s) => s.id) }, storage, now);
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
    volumePending?: boolean;
    solventChosen?: boolean;
    sheetDays?: number[];
    administrationDuration?: string;
  }[];
  premedications?: Record<string, unknown>;
  /** premedicația pe PEV-uri (pasul 3), cea tipărită pe fișă */
  solventGroups?: { groups?: PremedGroup[]; individual?: PremedItem[] };
  /** ziua din ciclu a fișei separate (8, 15 – cetuximab); lipsă = ziua 1 */
  day?: number;
  /** urmele generării (sheetStamp.ts); `sheetNo`: numărul tipărit, același pe fișele tuturor zilelor */
  generatedAt?: number;
  seed?: number;
  sheetNo?: string;
  confirmations?: string[];
}

type PremedItem = { name?: string; dosage?: string; unit?: string; unitCount?: number; unitType?: string; dose?: number | null; strength?: number | null };
type PremedGroup = { medications?: PremedItem[]; notes?: string };

const PREMED_GROUPS = ["antiemetics", "infusionReactionProphylaxis", "gastroprotection", "organProtection", "other"];

/** Builds the stored sheet record from the generated sheet's data. */
export function buildSheetRecord(t: SheetSource, apptId: string | undefined, now = Date.now(), rand: () => number = Math.random): SheetRecord {
  const p = t.patient || {};
  const pm = (t.premedications || {}) as Record<string, unknown>;
  const line = (l: PremedItem) => [l.name, premedDoseLine(l, p)].filter(Boolean).join(" ");
  // Auditul 2 (N13): și premedicația aleasă pe PEV-uri, ca lista pentru farmacie să o aibă
  const pev = [...(t.solventGroups?.groups || []).flatMap((g) => g?.medications || []), ...(t.solventGroups?.individual || [])];
  const no = t.sheetNo ?? sheetNumber(t);
  const premeds = [...new Set([...PREMED_GROUPS.flatMap((g) => (Array.isArray(pm[g]) ? (pm[g] as PremedItem[]) : [])), ...pev].map(line).filter(Boolean))];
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
      // volum neales („___ mL” și pe lista pentru farmacie); solvent ales de medic, propus la ciclul următor
      ...(l.volumePending ? { volumePending: true } : {}),
      ...(l.solventChosen ? { solventChosen: true } : {}),
      ...(l.sheetDays ? { sheetDays: l.sheetDays } : {}),
      duration: l.administrationDuration || "",
    })),
    premeds,
    ...(Number(t.day) > 1 ? { day: Number(t.day) } : {}),
    // numărul și ora de pe fișa tipărită; confirmările medicului, numai la fișa zilei 1
    ...(no ? { no, generatedAt: t.generatedAt } : {}),
    ...(t.confirmations?.length && !(Number(t.day) > 1) ? { confirmations: t.confirmations } : {}),
  };
}

/** Ce a scris în stocare generarea curentă, pe fiecare zi din ciclu (pentru „mutarea” la alt ciclu). */
export type SavedByGeneration = Map<number, { id: string; displaced: SheetRecord[]; /** pacientul și schema fișei scrise */ who: string }>;

/**
 * Saves a generated sheet. Regenerating the same sheet (same patient, regimen, cycle and
 * appointment) in the same session keeps its id, so it replaces itself. Create ONE saver per app.
 *
 * Intentional change (D1, with O6): the patient part of the key is the patient identity (CNP, or
 * the name when there is no CNP), so a namesake's sheet is never overwritten through a reused id.
 *
 * Auditul 2 (23.12.2026): `gen` e jurnalul generării curente. Când ciclul se schimbă la pasul 5 după
 * generare, fișa se mută la noul ciclu: cea scrisă la ciclul vechi dispare, iar fișele pe care le
 * înlocuise acolo se pun la loc (altfel „12” tastat la ciclu suprascria și fișa ciclului 1).
 */
export function createSheetSaver() {
  // ultima fișă salvată, pe fiecare zi din ciclu (ziua 1 și fișele separate ale zilelor 8/15)
  const last = new Map<number, { key: string; id: string }>();
  return function saveSheet(t: SheetSource, apptId: string | undefined, storage: Store = localStorage, now = Date.now(), gen?: SavedByGeneration): SheetRecord {
    const rec = buildSheetRecord(t, apptId, now);
    const day = Number(rec.day) || 1;
    const all = loadSheets(storage);
    // fără programator, fișa abia generată se poate muta la alt ciclu (nu e „efectuată”)
    const doneIds = linkOn() ? doneSheetIds(all, storedAppts(storage)) : new Set<string>();
    const who = patientIdentity({ cnp: rec.cnp, fullName: rec.fullName }) + "|" + rec.regimenId;
    // Fișa scrisă de această generare se mută doar dacă e tot a acestui pacient, cu aceeași schemă, și cura
    // ei nu e deja efectuată; altfel fișa nouă se adaugă lângă ea (verificarea independentă, 23.12.2026)
    if (gen && day === 1) {
      const prev = all.find((x) => x.id === gen.get(1)?.id);
      if ((gen.has(1) && gen.get(1)!.who !== who) || (prev && doneIds.has(prev.id) && !(sameSlot(prev, rec) && sameCureDate(prev.treatmentDate, rec.treatmentDate)))) gen.clear();
    }
    // Auditul 2 (N8): fișa regenerată fără legătură păstrează programarea fișei pe care o înlocuiește
    // (și când a înlocuit-o deja, la o salvare anterioară a aceleiași generări)
    const own = gen?.get(day);
    if (!apptId && day === 1)
      apptId = rec.apptId = all
        .filter((x) => x.id !== own?.id)
        .concat(own?.displaced || [])
        .find((x) => x.apptId && sameSlot(x, rec) && sameCureDate(x.treatmentDate, rec.treatmentDate))?.apptId;
    const key = [patientIdentity({ cnp: rec.cnp, fullName: rec.fullName }), rec.regimenId, rec.cycle, apptId || "", rec.treatmentDate || ""].join("|");
    const l = last.get(day);
    const before = own;
    if (before) last.set(day, { key, id: before.id });
    else if (!l || l.key !== key) last.set(day, { key, id: rec.id });
    rec.id = last.get(day)!.id;
    let others = all.filter((x) => x.id !== rec.id);
    if (before) others = others.concat(before.displaced.filter((d) => !others.some((x) => x.id === d.id)));
    // rămân și fișele altor cure trecute, nemarcate „efectuat” (27.12.2026)
    const unmarked = [...unmarkedSheetIds(others, storedAppts(storage), now)].filter((id) => !sameCureDate(sheetDate(others.find((x) => x.id === id)!), sheetDate(rec)));
    const next = upsertSheet(others, rec, MAX_SHEETS, new Set([...doneSheetIds(others, storedAppts(storage)), ...unmarked]));
    const kept = new Set(next.map((x) => x.id));
    gen?.set(day, { id: rec.id, who, displaced: others.filter((x) => !kept.has(x.id) && (sameSlot(x, rec) || (!!apptId && x.apptId === apptId))) });
    // întâi fișa: dacă nu se poate scrie, cele dinainte nu rămân marcate ca șterse (B-13, 01.01.2027)
    storage.setItem(SHEETS_KEY, JSON.stringify(next));
    // fișa înlocuită (sau mutată la alt ciclu) nu mai revine din fișierul de date; cele puse la loc rămân. Fișele
    // scoase doar de limita de fișe nu se marchează.
    recordChanges(SHEETS_DEL, { removed: all.filter((x) => !kept.has(x.id) && (sameSlot(x, rec) || (!!apptId && x.apptId === apptId) || x.id === before?.id)).map((x) => x.id), restored: [...kept] }, storage, now);
    return rec;
  };
}

/** Programarea de care e legată acum fișa zilei `day` (8, 15) a pacientului, schemei și ciclului. */
export function dayLink(sheets: SheetRecord[], p: { fullName?: string; cnp?: string }, regimenId: string, cycle: number, day: number, date?: string): string | undefined {
  const me = { fullName: String(p.fullName || ""), cnp: p.cnp };
  return sheets
    .filter((s) => samePatient(s, me) && s.regimenId === regimenId && s.cycle === cycle && (Number(s.day) || 1) === day && s.apptId && (!date || sameCureDate(sheetDate(s), date)))
    .sort((a, b) => b.savedAt - a.savedAt)[0]?.apptId;
}

/**
 * Scoate fișele zilelor 8/15 care nu mai sunt pe fișa nouă (de ex. cetuximab trecut la 2 săptămâni),
 * în afara celor legate de o vizită care rămâne în programator (`keepAppt`). Întoarce zilele scoase.
 * Fără programator, fișa se regenerează liber: rămân doar fișele altei cure cu același ciclu (schema reluată),
 * recunoscute după `date`, ziua 1 a curei de acum (30.12.2026).
 */
export function removeStaleDaySheets(
  p: { fullName?: string; cnp?: string },
  regimenId: string,
  cycle: number,
  keepDays: number[],
  keepAppt: (id: string) => boolean,
  storage: Store = localStorage,
  date?: string,
): number[] {
  const me = { fullName: String(p.fullName || ""), cnp: p.cnp };
  const removed: number[] = [];
  const ids: string[] = [];
  const all = loadSheets(storage);
  // C1: fișa unei cure efectuate (zilele 8/15 incluse) nu se scoate
  const done = linkOn() ? doneSheetIds(all, storedAppts(storage)) : new Set<string>();
  const otherCure = (s: SheetRecord, day: number) => {
    const gap = linkOn() ? null : signedDays(date, sheetDate(s));
    return gap !== null && Math.abs(gap - (day - 1)) > SAME_CURE_DAYS;
  };
  const list = all.filter((s) => {
    const day = Number(s.day) || 1;
    const stale = day > 1 && !done.has(s.id) && !otherCure(s, day) && samePatient(s, me) && s.regimenId === regimenId && s.cycle === cycle && !keepDays.includes(day) && !(s.apptId && keepAppt(s.apptId));
    if (stale) {
      removed.push(day);
      ids.push(s.id);
    }
    return !stale;
  });
  if (removed.length) {
    recordChanges(SHEETS_DEL, { removed: ids }, storage);
    storage.setItem(SHEETS_KEY, JSON.stringify(list));
  }
  return removed;
}
