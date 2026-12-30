// Programările (onco_programator_v1): datele curățate, locul liber, datele calendaristice.
// O singură implementare, folosită de calculator (propunerea ciclului următor) și de programator
// (etapa 3, H9). Fără date clinice, ca să intre și în scriptul programatorului.
import { nameKey } from "./text";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Appt = Record<string, any>;

export const APPT_TYPES = ["Cură", "Consultație", "Imagistică", "Analize", "Rețetă"];
/** Tipurile de tratament (programator) și analizele implicite pentru fiecare. */
const BASE = ["Hemoleucogramă", "Creatinină/uree", "ALT/AST/bilirubină", "Na/K/Ca"];
const THYROID = ["TSH", "fT3", "fT4", "Cortizol", "Glicemie"];
export const ANALYSES_BY_TREATMENT: Record<string, string[]> = {
  Chimioterapie: BASE,
  Imunoterapie: BASE.concat(THYROID),
  "Terapie țintită": BASE,
  "Anti-HER2": BASE.concat(["Ecocardiografie/FEVS"]),
  Hormonoterapie: BASE,
  "Alt tratament": BASE,
};

// ---- Date și ore ------------------------------------------------------------------------------
export const two = (n: number) => (n < 10 ? "0" : "") + n;
export const iso = (y: number, m0: number, d: number) => y + "-" + two(m0 + 1) + "-" + two(d);
export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00");
  d.setDate(d.getDate() + n);
  return iso(d.getFullYear(), d.getMonth(), d.getDate());
}
/** „AAAA-LL-ZZ” -> „ZZ.LL.AAAA”. */
export const dmy = (day: string): string => {
  const p = day.split("-");
  return p[2] + "." + p[1] + "." + p[0];
};
export const minutes = (t: string) => {
  const p = t.split(":");
  return +p[0] * 60 + +p[1];
};
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** O dată care există în calendar (2026-13-45 și 2026-02-31, nu). */
export const isIsoDay = (v: unknown): v is string => {
  if (typeof v != "string" || !ISO_DAY.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const t = new Date(y, m - 1, d);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
};

// ---- Programări ---------------------------------------------------------------------------------
export const STATUSES = ["programat", "efectuat", "redus", "amanat", "anulat"];
const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;
export const TOX = ["nausea", "vomit", "diarrhea", "mucositis", "neuropathy", "neutropenia", "thrombocytopenia", "anemia", "fever", "fatigue", "hfs", "rash", "alopecia"];
export function cleanTox(t: any): Record<string, number> | undefined {
  if (!t || typeof t != "object") return;
  const out: Record<string, number> = {};
  for (const k of TOX) {
    const v = Math.round(Number(t[k]));
    if (v >= 1 && v <= 4) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Lista programărilor, curățată ca în programator (id unic, câmpuri cu tipul corect). */
export function normalizeAppts(list: unknown, rand: () => number = Math.random, now: () => number = Date.now): { ok: Appt[]; skipped: number } {
  const arr = Array.isArray(list) ? list : [];
  const ids = new Set<string>();
  const ok: Appt[] = [];
  for (const x of arr) {
    if (!x || typeof x != "object") continue;
    const a = x as Appt;
    if (!isIsoDay(a.da) || typeof a.ti != "string" || !TIME.test(a.ti)) continue;
    let id = String(a.id ?? "").replace(/[^\w.-]/g, "");
    if (!id || ids.has(id)) id = "i" + now().toString(36) + rand().toString(36).slice(2, 7);
    ids.add(id);
    ok.push({
      ...a,
      id,
      cod: String(a.cod ?? ""),
      // ca în programator: doar tipurile și tratamentele cunoscute (H9, etapa 3)
      tip: APPT_TYPES.includes(String(a.tip)) ? String(a.tip) : "Consultație",
      dur: +a.dur > 0 ? +a.dur : 30,
      da: a.da,
      ti: a.ti.length === 4 ? "0" + a.ti : a.ti,
      nt: String(a.nt ?? ""),
      st: STATUSES.includes(String(a.st)) ? String(a.st) : "programat",
      mo: String(a.mo ?? ""),
      loc: +a.loc || 0,
      trat: Object.prototype.hasOwnProperty.call(ANALYSES_BY_TREATMENT, String(a.trat)) ? String(a.trat) : "",
      prot: String(a.prot ?? ""),
      cn: +a.cn || 0,
      cyn: +a.cyn > 0 ? Math.floor(+a.cyn) : 0,
      iv: +a.iv > 0 ? Math.floor(+a.iv) : undefined,
      rv: a.rv == null || a.rv === "" || !(+a.rv >= 0) ? undefined : Math.floor(+a.rv),
      fin: !!a.fin,
      tox: cleanTox(a.tox),
      cln: typeof a.cln == "string" ? a.cln : "",
      pr: a.pr === true ? true : undefined,
      // CNP-ul pacientului (30.12.2026), ca omonimii să nu se confunde
      cnp: /^\d{13}$/.test(String(a.cnp ?? "")) ? String(a.cnp) : undefined,
      // M7 (etapa 4): versiunea programării (crește la fiecare modificare)
      v: Number.isSafeInteger(+a.v) && +a.v > 0 && +a.v < 1e12 ? +a.v : undefined,
      an: Array.isArray(a.an) ? a.an.filter((o: any) => o && typeof o.n == "string").map((o: any) => ({ n: o.n, d: !!o.d })) : [],
    });
  }
  return { ok, skipped: arr.length - ok.length };
}

/** O propunere încă neconfirmată. */
export const isPendingProposal = (a: Appt): boolean => a.pr === true && a.st === "programat";
export const active = (a: Appt) => a.st !== "anulat" && a.st !== "amanat";
export const overlaps = (a: Appt, b: Appt) => {
  const s = minutes(a.ti);
  const e = s + (+a.dur || 0);
  return b.id !== a.id && b.da === a.da && active(b) && minutes(b.ti) < e && minutes(b.ti) + +b.dur > s;
};
export const bedFree = (list: Appt[], a: Appt, bed: number) => !list.some((b) => b.tip === "Cură" && +b.loc === bed && overlaps(a, b));
export const blocked = (blocks: { a: string; b: string }[], day: string) => blocks.filter((x) => day >= x.a && day <= x.b)[0];
export const weekend = (day: string) => {
  const d = new Date(day + "T00:00:00").getDay();
  return d === 0 || d === 6;
};

/** Paștele ortodox (calendarul iulian, trecut pe stil nou; 1900–2099). */
export function orthodoxEaster(y: number): string {
  const d = (19 * (y % 19) + 15) % 30;
  const e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
  const n = d + e + 114;
  return addDays(iso(y, Math.floor(n / 31) - 1, (n % 31) + 1), 13);
}
/** Sărbătorile legale din România (auditul 2, 23.12.2026): numele sărbătorii sau null. */
export function holiday(day: string): string | null {
  const fixed: Record<string, string> = {
    "01-01": "Anul Nou",
    "01-02": "Anul Nou",
    "01-06": "Boboteaza",
    "01-07": "Sf. Ioan",
    "01-24": "Ziua Unirii",
    "05-01": "Ziua Muncii",
    "06-01": "Ziua Copilului",
    "08-15": "Adormirea Maicii Domnului",
    "11-30": "Sf. Andrei",
    "12-01": "Ziua Națională",
    "12-25": "Crăciunul",
    "12-26": "Crăciunul",
  };
  const f = fixed[day.slice(5)];
  if (f) return f;
  const easter = orthodoxEaster(+day.slice(0, 4));
  const moving: [number, string][] = [
    [-2, "Vinerea Mare"],
    [0, "Paștele"],
    [1, "Paștele"],
    [49, "Rusaliile"],
    [50, "Rusaliile"],
  ];
  return moving.find(([n]) => addDays(easter, n) === day)?.[1] ?? null;
}

export interface SlotQuery {
  target: string;
  ti: string;
  dur: number;
  cod: string;
  beds: number;
  blocks?: { a: string; b: string }[];
  skipWeekends?: boolean;
  /** sare peste sărbătorile legale (implicit da) */
  skipHolidays?: boolean;
  openMin?: number;
  closeMin?: number;
  maxShift?: number;
}
/** Primul loc liber de la data țintă (cel mult 14 zile după), cât mai aproape de ora dorită. */
export function findSlot(list: Appt[], q: SlotQuery): { da: string; ti: string; loc: number; shift: number } | null {
  const open = q.openMin ?? 420;
  const close = q.closeMin ?? 18 * 60;
  const maxShift = q.maxShift ?? 14;
  const want = minutes(q.ti);
  const times: number[] = [];
  for (let m = open; m + q.dur <= close; m += 30) times.push(m);
  if (!times.includes(want) && want + q.dur <= 1440) times.push(want);
  times.sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b);
  const hhmm = (m: number) => two(Math.floor(m / 60)) + ":" + two(m % 60);
  for (let shift = 0; shift <= maxShift; shift++) {
    const day = addDays(q.target, shift);
    if (((q.skipWeekends ?? true) && weekend(day)) || ((q.skipHolidays ?? true) && holiday(day)) || (q.blocks && blocked(q.blocks, day))) continue;
    for (const m of times) {
      const probe = { id: "__probe", dur: q.dur, da: day, ti: hhmm(m) };
      if (list.some((b) => nameKey(b.cod) === nameKey(q.cod) && overlaps(probe, b))) continue;
      for (let bed = 1; bed <= q.beds; bed++) if (bedFree(list, probe, bed)) return { da: day, ti: probe.ti, loc: bed, shift };
    }
  }
  return null;
}


/**
 * M7 (etapa 4): care variantă a aceleiași programări e mai nouă. Fiecare modificare crește
 * versiunea (`v`), deci câștigă cea cu versiunea mai mare, indiferent de ceasul calculatoarelor.
 * La versiuni egale (două modificări pornite din aceeași variantă) sau fără versiune (date vechi)
 * decide momentul modificării (`upd`), ca până acum.
 */
export function isNewer(a: Appt, b: Appt): boolean {
  const va = +a.v || 0;
  const vb = +b.v || 0;
  if (va && vb && va !== vb) return va > vb;
  return (+a.upd || 0) >= (+b.upd || 0);
}

/** O ștergere marcată (id, momentul, versiunea ștearsă) se aplică acestei variante? */
export function isDeleted(a: Appt, mark: number | { t?: number; v?: number } | undefined): boolean {
  if (!mark) return false;
  const t = typeof mark === "object" ? +(mark.t || 0) : +mark;
  const v = typeof mark === "object" ? mark.v : undefined;
  // modificată după ștergere (versiune mai mare decât cea ștearsă): rămâne
  if (v != null && +a.v > 0) return +a.v <= +v;
  return t >= (+a.upd || 0);
}
