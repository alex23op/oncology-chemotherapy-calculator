// Propunerea ciclului următor în programator (din calculator) și retragerea ei, ca în
// versiunea actuală. Programările se citesc din „onco_programator_v1”; o propunere e o
// programare „Cură” cu `pr: true`, „de confirmat” până o confirmă medicul în programator.
// Funcțiile primesc spațiul de stocare, ora și generatorul de id, ca să poată fi testate.
import { buildCatalog, type CatalogEntry } from "./catalog";
import { CANCER_TYPES } from "./data";
import { nameKey } from "./text";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Store = Pick<Storage, "getItem" | "setItem">;
export type Appt = Record<string, any>;

export const APPTS_KEY = "onco_programator_v1";
export const BEDS_KEY = "onco_programator_cap";

// ---- Analizele implicite pe tipul de tratament ----------------------------------------------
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
const two = (n: number) => (n < 10 ? "0" : "") + n;
const iso = (y: number, m0: number, d: number) => y + "-" + two(m0 + 1) + "-" + two(d);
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
const minutes = (t: string) => {
  const p = t.split(":");
  return +p[0] * 60 + +p[1];
};
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDay = (v: unknown): v is string => typeof v == "string" && ISO_DAY.test(v) && !isNaN(new Date(v + "T00:00:00").getTime());

// ---- Programări ---------------------------------------------------------------------------------
const STATUSES = ["programat", "efectuat", "redus", "amanat", "anulat"];
const TIME = /^\d{1,2}:\d{2}$/;
const TOX = ["nausea", "vomit", "diarrhea", "mucositis", "neuropathy", "neutropenia", "thrombocytopenia", "anemia", "fever", "fatigue", "hfs", "rash", "alopecia"];
function cleanTox(t: any): Record<string, number> | undefined {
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
    if (typeof a.da != "string" || !ISO_DAY.test(a.da) || typeof a.ti != "string" || !TIME.test(a.ti)) continue;
    let id = String(a.id ?? "").replace(/[^\w.-]/g, "");
    if (!id || ids.has(id)) id = "i" + now().toString(36) + rand().toString(36).slice(2, 7);
    ids.add(id);
    ok.push({
      ...a,
      id,
      cod: String(a.cod ?? ""),
      tip: String(a.tip || "Consultație"),
      dur: +a.dur > 0 ? +a.dur : 30,
      da: a.da,
      ti: a.ti.length === 4 ? "0" + a.ti : a.ti,
      nt: String(a.nt ?? ""),
      st: STATUSES.includes(String(a.st)) ? String(a.st) : "programat",
      mo: String(a.mo ?? ""),
      loc: +a.loc || 0,
      trat: String(a.trat ?? ""),
      prot: String(a.prot ?? ""),
      cn: +a.cn || 0,
      cyn: +a.cyn > 0 ? Math.floor(+a.cyn) : 0,
      iv: +a.iv > 0 ? Math.floor(+a.iv) : undefined,
      rv: a.rv == null || a.rv === "" || !(+a.rv >= 0) ? undefined : Math.floor(+a.rv),
      fin: !!a.fin,
      tox: cleanTox(a.tox),
      cln: typeof a.cln == "string" ? a.cln : "",
      pr: a.pr === true ? true : undefined,
      an: Array.isArray(a.an) ? a.an.filter((o: any) => o && typeof o.n == "string").map((o: any) => ({ n: o.n, d: !!o.d })) : [],
    });
  }
  return { ok, skipped: arr.length - ok.length };
}

/** O propunere încă neconfirmată. */
export const isPendingProposal = (a: Appt): boolean => a.pr === true && a.st === "programat";
const active = (a: Appt) => a.st !== "anulat" && a.st !== "amanat";
const overlaps = (a: Appt, b: Appt) => {
  const s = minutes(a.ti);
  const e = s + (+a.dur || 0);
  return b.id !== a.id && b.da === a.da && active(b) && minutes(b.ti) < e && minutes(b.ti) + +b.dur > s;
};
const bedFree = (list: Appt[], a: Appt, bed: number) => !list.some((b) => b.tip === "Cură" && +b.loc === bed && overlaps(a, b));
const blocked = (blocks: { a: string; b: string }[], day: string) => blocks.filter((x) => day >= x.a && day <= x.b)[0];
const weekend = (day: string) => {
  const d = new Date(day + "T00:00:00").getDay();
  return d === 0 || d === 6;
};

export interface SlotQuery {
  target: string;
  ti: string;
  dur: number;
  cod: string;
  beds: number;
  blocks?: { a: string; b: string }[];
  skipWeekends?: boolean;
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
    if (((q.skipWeekends ?? true) && weekend(day)) || (q.blocks && blocked(q.blocks, day))) continue;
    for (const m of times) {
      const probe = { id: "__probe", dur: q.dur, da: day, ti: hhmm(m) };
      if (list.some((b) => nameKey(b.cod) === nameKey(q.cod) && overlaps(probe, b))) continue;
      for (let bed = 1; bed <= q.beds; bed++) if (bedFree(list, probe, bed)) return { da: day, ti: probe.ti, loc: bed, shift };
    }
  }
  return null;
}

/** Numărul de cicluri al schemei din catalog (0 = necunoscut). */
export function plannedCycles(entry: { cy?: string } | undefined | null): number {
  const v = entry?.cy ?? "";
  return /^\d+$/.test(v) && +v > 0 && +v < 100 ? +v : 0;
}

export type ProposalResult =
  | { status: "invalid" | "final" | "needDate" }
  | { status: "exists"; appt: Appt }
  | { status: "noSlot"; target: string }
  | { status: "ok"; appt: Appt; slot: NonNullable<ReturnType<typeof findSlot>>; target: string; update: boolean };

/** Calculul propunerii (fără scriere): ciclul următor, data țintă, locul liber. */
export function planNextCycle(
  list: Appt[],
  p: { cod: string; regimenId: string; regimenName: string; cycle: number; treatmentDate: string; nextDate?: string; entry?: CatalogEntry },
  o: { beds: number; blocks?: { a: string; b: string }[]; skipWeekends?: boolean; newId: () => string },
): ProposalResult {
  const cod = p.cod.trim();
  const cycle = Math.floor(Number(p.cycle));
  if (!cod || !p.regimenId || !(cycle >= 1) || !isIsoDay(p.treatmentDate)) return { status: "invalid" };
  const total = plannedCycles(p.entry);
  if (total && cycle >= total) return { status: "final" };
  const interval = p.entry?.iv || 0;
  const target = isIsoDay(p.nextDate) ? p.nextDate : interval ? addDays(p.treatmentDate, interval) : null;
  if (!target) return { status: "needDate" };
  const next = cycle + 1;
  // vizitele din zilele 8/15 (zi > 1, 05.12.2026) nu sunt cicluri: nu se iau în calcul
  const same = (a: Appt) => nameKey(a.cod) === nameKey(cod) && a.pid === p.regimenId && a.cn === next && a.tip === "Cură" && a.st !== "anulat" && !(a.zi > 1);
  const existing = list.find(same);
  if (existing && !(existing.pr && existing.st === "programat")) return { status: "exists", appt: existing };
  const last = list
    .filter((a) => nameKey(a.cod) === nameKey(cod) && a.tip === "Cură" && a.pid === p.regimenId && a.cn <= cycle && !a.pr && !(a.zi > 1))
    .sort((a, b) => (a.da + a.ti < b.da + b.ti ? 1 : -1))[0];
  const dur = last?.dur || 120;
  const ti = last?.ti || "08:00";
  const others = existing ? list.filter((a) => a.id !== existing.id) : list;
  const slot = findSlot(others, { target, ti, dur, cod, beds: o.beds, blocks: o.blocks, skipWeekends: o.skipWeekends });
  if (!slot) return { status: "noSlot", target };
  const trat = p.entry?.tr || "Chimioterapie";
  const base = ANALYSES_BY_TREATMENT[trat] || ANALYSES_BY_TREATMENT.Chimioterapie || [];
  const an = base.concat((p.entry?.an || []).filter((x) => !(ANALYSES_BY_TREATMENT[trat] || []).includes(x))).map((n) => ({ n, d: false }));
  return {
    status: "ok",
    appt: {
      id: existing?.id ?? o.newId(),
      cod,
      tip: "Cură",
      dur,
      da: slot.da,
      ti: slot.ti,
      nt: "",
      st: "programat",
      mo: "",
      loc: slot.loc,
      trat,
      prot: p.entry?.l || p.regimenName,
      cn: next,
      an,
      pid: p.regimenId,
      cyn: total || undefined,
      iv: interval || undefined,
      fin: total ? next >= total : false,
      pr: true,
    },
    slot,
    target,
    update: !!existing,
  };
}

let catalog: Map<string, CatalogEntry> | null = null;
const catalogEntry = (id: string) => (catalog ??= new Map(buildCatalog(CANCER_TYPES).map((e) => [e.id, e]))).get(id);
const readJson = (s: Pick<Storage, "getItem">, k: string, fallback: unknown) => {
  try {
    return JSON.parse(s.getItem(k) || "") ?? fallback;
  } catch {
    return fallback;
  }
};
const appendHistory = (list: unknown[], e: unknown, max = 1000) => list.concat(e).slice(-max);
const personName = (p: Record<string, any>) => (p.fullName || `${p.lastName ?? ""} ${p.firstName ?? ""}`).trim().replace(/\s+/g, " ");

export interface ProposalOptions {
  replaceId?: string;
  now?: () => number;
  newId?: () => string;
  rand?: () => number;
}
/**
 * Propune (sau actualizează) în programator ciclul următor al tratamentului generat. Scrie
 * programarea și o intrare în istoric; o propunere anterioară din aceeași sesiune
 * (`replaceId`) se înlocuiește dacă nu a fost confirmată între timp.
 */
export function proposeNextCycle(
  treatment: { patient?: Record<string, any>; regimen?: { id?: string; name?: string }; intervalDays?: number },
  store: Store = localStorage,
  o: ProposalOptions = {},
): ProposalResult {
  const now = o.now ?? Date.now;
  const rand = o.rand ?? Math.random;
  const pt = treatment.patient;
  const reg = treatment.regimen;
  if (!pt || !reg?.id) return { status: "invalid" };
  let list = normalizeAppts(readJson(store, APPTS_KEY, []), rand, now).ok;
  let replaceId = o.replaceId;
  if (replaceId) {
    const prev = list.find((a) => a.id === replaceId);
    if (prev && isPendingProposal(prev)) list = list.filter((a) => a.id !== replaceId);
    else replaceId = undefined;
  }
  const newId = replaceId ? () => replaceId as string : (o.newId ?? (() => "c" + now().toString(36) + rand().toString(36).slice(2, 6)));
  const beds = Math.max(1, Math.floor(Number(store.getItem(BEDS_KEY))) || 4);
  const blocks = readJson(store, APPTS_KEY + "_b", []);
  const r = planNextCycle(
    list,
    {
      cod: personName(pt),
      regimenId: reg.id,
      regimenName: reg.name || reg.id,
      cycle: Number(pt.cycleNumber),
      treatmentDate: String(pt.treatmentDate || ""),
      nextDate: pt.nextCycleDate,
      // intervalul ales prin variantă (pembrolizumab 400 mg → 42 de zile, 05.12.2026)
      entry: ((e) => (e && treatment.intervalDays ? { ...e, iv: treatment.intervalDays } : e))(catalogEntry(reg.id)),
    },
    { beds, blocks: Array.isArray(blocks) ? blocks : [], newId },
  );
  if (r.status !== "ok") return r;
  r.appt.upd = now();
  const next = r.update ? list.map((a) => (a.id === r.appt.id ? r.appt : a)) : list.concat(r.appt);
  store.setItem(APPTS_KEY, JSON.stringify(next));
  const hist = readJson(store, APPTS_KEY + "_hist", []);
  const what = `${r.update ? "propunere actualizată" : "propusă din calculator"} (${dmy(r.appt.da)} ${r.appt.ti}, ciclul ${r.appt.cn}, de confirmat)`;
  store.setItem(APPTS_KEY + "_hist", JSON.stringify(appendHistory(Array.isArray(hist) ? hist : [], { t: now(), id: r.appt.id, cod: r.appt.cod, a: what })));
  return r;
}

/** Retrage o propunere neconfirmată; întoarce true dacă a existat și a fost retrasă. */
export function withdrawProposal(id: string, store: Store = localStorage, now: () => number = Date.now, rand: () => number = Math.random): boolean {
  const list = normalizeAppts(readJson(store, APPTS_KEY, []), rand, now).ok;
  const a = list.find((x) => x.id === id);
  if (!a || !isPendingProposal(a)) return false;
  store.setItem(APPTS_KEY, JSON.stringify(list.filter((x) => x.id !== id)));
  const del = readJson(store, APPTS_KEY + "_del", []);
  store.setItem(APPTS_KEY + "_del", JSON.stringify((Array.isArray(del) ? del : []).concat({ id, t: now() }).slice(-5000)));
  const hist = readJson(store, APPTS_KEY + "_hist", []);
  store.setItem(APPTS_KEY + "_hist", JSON.stringify(appendHistory(Array.isArray(hist) ? hist : [], { t: now(), id, cod: a.cod, a: `propunere retrasă (${dmy(a.da)}, ciclul ${a.cn})` })));
  return true;
}

// ---- Vizitele din zilele 8 și 15 (cetuximab săptămânal, paclitaxel + cetuximab; 05.12.2026) -----------------------------

export interface ExtraDayResult {
  day: number;
  status: "ok" | "exists" | "noSlot" | "invalid";
  appt?: Appt;
  target?: string;
}

/**
 * Propune în programator vizitele din zilele 8/15 ale ciclului curent („de confirmat”), cu durata
 * administrării din ziua respectivă și ora din ziua 1 a ciclului. O vizită confirmată sau mutată
 * de medic nu se mai schimbă; o propunere încă neconfirmată se înlocuiește (replaceIds).
 */
export function proposeExtraDays(
  treatment: { patient?: Record<string, any>; regimen?: { id?: string; name?: string }; extraSheets?: { day: number; visitMinutes?: number; drugNames?: string[] }[] },
  store: Store = localStorage,
  o: ProposalOptions & { replaceIds?: Record<number, string> } = {},
): ExtraDayResult[] {
  const now = o.now ?? Date.now;
  const rand = o.rand ?? Math.random;
  const pt = treatment.patient;
  const reg = treatment.regimen;
  const days = treatment.extraSheets || [];
  if (!days.length) return [];
  const cycle = Math.floor(Number(pt?.cycleNumber));
  const start = String(pt?.treatmentDate || "");
  if (!pt || !reg?.id || !(cycle >= 1) || !isIsoDay(start)) return days.map((x) => ({ day: x.day, status: "invalid" as const }));
  const cod = personName(pt);
  const entry = catalogEntry(reg.id);
  const beds = Math.max(1, Math.floor(Number(store.getItem(BEDS_KEY))) || 4);
  const blocks = readJson(store, APPTS_KEY + "_b", []);
  const out: ExtraDayResult[] = [];
  for (const x of days) {
    let list = normalizeAppts(readJson(store, APPTS_KEY, []), rand, now).ok;
    const mine = (a: Appt) => nameKey(a.cod) === nameKey(cod) && a.pid === reg.id && a.cn === cycle && a.tip === "Cură" && a.st !== "anulat";
    const existing = list.find((a) => mine(a) && a.zi === x.day);
    if (existing && !isPendingProposal(existing)) {
      out.push({ day: x.day, status: "exists", appt: existing });
      continue;
    }
    const replaceId = existing?.id ?? o.replaceIds?.[x.day];
    if (replaceId) list = list.filter((a) => !(a.id === replaceId && isPendingProposal(a)));
    const day1 = list.find((a) => mine(a) && !(a.zi > 1));
    const target = addDays(start, x.day - 1);
    const dur = x.visitMinutes && x.visitMinutes > 0 ? x.visitMinutes : 60;
    const slot = findSlot(list, { target, ti: day1?.ti || "08:00", dur, cod, beds, blocks: Array.isArray(blocks) ? blocks : [], maxShift: 3 });
    if (!slot) {
      out.push({ day: x.day, status: "noSlot", target });
      continue;
    }
    const appt: Appt = {
      id: replaceId ?? o.newId?.() ?? "c" + now().toString(36) + rand().toString(36).slice(2, 6),
      cod,
      tip: "Cură",
      dur,
      da: slot.da,
      ti: slot.ti,
      nt: `${x.drugNames?.length ? x.drugNames.join(" + ") : "Cetuximab"} – ziua ${x.day} a ciclului ${cycle}`,
      st: "programat",
      mo: "",
      loc: slot.loc,
      trat: entry?.tr || "Chimioterapie",
      prot: entry?.l || reg.name || reg.id,
      cn: cycle,
      zi: x.day,
      an: [],
      pid: reg.id,
      pr: true,
      upd: now(),
    };
    store.setItem(APPTS_KEY, JSON.stringify(list.concat(appt)));
    const hist = readJson(store, APPTS_KEY + "_hist", []);
    const what = `${replaceId ? "propunere actualizată" : "propusă din calculator"} (${dmy(appt.da)} ${appt.ti}, ziua ${x.day} a ciclului ${cycle}, de confirmat)`;
    store.setItem(APPTS_KEY + "_hist", JSON.stringify(appendHistory(Array.isArray(hist) ? hist : [], { t: now(), id: appt.id, cod, a: what })));
    out.push({ day: x.day, status: "ok", appt, target });
  }
  return out;
}

/**
 * Retrage propunerile încă neconfirmate pentru zilele 8/15 care nu mai sunt pe fișa nouă și spune
 * care vizite din aceste zile sunt deja confirmate (rămân; medicul le anulează în programator).
 */
export function staleExtraDays(
  treatment: { patient?: Record<string, any>; regimen?: { id?: string } },
  keepDays: number[],
  store: Store = localStorage,
  now: () => number = Date.now,
  rand: () => number = Math.random,
): { withdrawn: number[]; confirmed: Appt[] } {
  const pt = treatment.patient;
  const rid = treatment.regimen?.id;
  const cycle = Math.floor(Number(pt?.cycleNumber));
  if (!pt || !rid || !(cycle >= 1)) return { withdrawn: [], confirmed: [] };
  const cod = personName(pt);
  const list = normalizeAppts(readJson(store, APPTS_KEY, []), rand, now).ok;
  const old = list.filter((a) => nameKey(a.cod) === nameKey(cod) && a.pid === rid && a.cn === cycle && a.tip === "Cură" && a.st !== "anulat" && a.zi > 1 && !keepDays.includes(a.zi));
  const withdrawn: number[] = [];
  const confirmed: Appt[] = [];
  for (const a of old) {
    if (isPendingProposal(a) && withdrawProposal(a.id, store, now, rand)) withdrawn.push(a.zi);
    else confirmed.push(a);
  }
  return { withdrawn, confirmed };
}

/** Ziua din ciclu a unei programări (1 pentru ciclurile obișnuite). */
export function apptDay(id: string, store: Store = localStorage): number {
  const a = (readJson(store, APPTS_KEY, []) as Appt[]).find?.((x) => x && x.id === id);
  return Number(a?.zi) > 1 ? Number(a.zi) : 1;
}
