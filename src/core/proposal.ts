// Propunerea ciclului următor în programator (din calculator) și retragerea ei, ca în
// versiunea actuală. Programările se citesc din „onco_programator_v1”; o propunere e o
// programare „Cură” cu `pr: true`, „de confirmat” până o confirmă medicul în programator.
// Funcțiile primesc spațiul de stocare, ora și generatorul de id, ca să poată fi testate.
import { buildCatalog, catalogPhase, type CatalogEntry } from "./catalog";
import { cnpsByName } from "./cumulative";
import { differentCnp, validateCnp } from "./patient";
import { loadPatients } from "./patients";
import { CANCER_TYPES } from "./data";
import { nameKey } from "./text";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Store = Pick<Storage, "getItem" | "setItem">;

export const APPTS_KEY = "onco_programator_v1";
export const BEDS_KEY = "onco_programator_cap";

import { loadSheets, localDay, sameCureDate } from "./sheets";
import { ANALYSES_BY_TREATMENT, addDays, dmy, findSlot, isIsoDay, isPendingProposal, normalizeAppts, type Appt } from "./appointments";
export { ANALYSES_BY_TREATMENT, addDays, dmy, findSlot, isIsoDay, isPendingProposal, normalizeAppts, type SlotQuery } from "./appointments";
export type { Appt };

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

/** Cură efectuată înaintea tratamentului de acum: e din altă serie (schema reluată; auditul 2). */
const oldCure = (a: Appt, start: string) =>
  a.da < start &&
  (a.st === "efectuat" ||
    a.st === "redus" ||
    // și o cură veche nemarcată, cu peste 10 zile înainte (27.12.2026); propunerile neconfirmate se mută
    // cele care nu au trecut încă rămân ale curei de acum (data tratamentului doar s-a mutat)
    (!isPendingProposal(a) && !sameCureDate(a.da, start) && a.da < localDay(new Date())));

/** Programarea e a pacientului? (numele și, când se știe, CNP-ul) */
export type Mine = (a: Appt) => boolean;
/**
 * Omonimii (auditul din 29.12.2026): programarea ține și CNP-ul. La un nume cu mai mulți pacienți cunoscuți, o
 * programare fără CNP (veche) e a pacientului doar dacă fișa legată de ea o spune; altfel nu se atinge.
 */
function ownerCheck(pt: Record<string, any>, store: Pick<Storage, "getItem">, legacy?: boolean): Mine {
  const key = nameKey(personName(pt));
  const byName: Mine = (a) => nameKey(a.cod) === key;
  const cnp = String(pt.cnp || "").replace(/\D/g, "");
  if (legacy || !validateCnp(cnp).isValid) return byName;
  const sheets = loadSheets(store as Storage);
  const known = cnpsByName(loadPatients(store) as never[], sheets)[key] || [];
  const twins = known.some((c) => c !== cnp);
  return (a) => {
    if (!byName(a)) return false;
    const owner = validateCnp(a.cnp).isValid ? a.cnp : sheets.find((s) => s.apptId === a.id && nameKey(s.fullName) === key)?.cnp;
    return validateCnp(owner).isValid ? !differentCnp(owner, cnp) : !twins;
  };
}
const cnpField = (pt: Record<string, any>) => {
  const c = String(pt.cnp || "").replace(/\D/g, "");
  return validateCnp(c).isValid ? { cnp: c } : {};
};

/** Calculul propunerii (fără scriere): ciclul următor, data țintă, locul liber. */
export function planNextCycle(
  list: Appt[],
  p: { cod: string; regimenId: string; regimenName: string; cycle: number; treatmentDate: string; nextDate?: string; entry?: CatalogEntry; mine?: Mine; cnp?: string },
  o: { beds: number; blocks?: { a: string; b: string }[]; skipWeekends?: boolean; newId: () => string; /** fără regulile auditului 2 (sărbători, cure vechi): doar pentru comparația exactă din teste */ legacy?: boolean },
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
  const mine: Mine = p.mine ?? ((a) => nameKey(a.cod) === nameKey(cod));
  // intervalul de după ciclul propus: al fazei lui (trecerea la întreținere la 28/42 de zile)
  const phase = catalogPhase(p.entry, next);
  const nextInterval = !o.legacy && phase && phase !== catalogPhase(p.entry, cycle) ? phase.iv : interval;
  // vizitele din zilele 8/15 (zi > 1, 05.12.2026) nu sunt cicluri: nu se iau în calcul
  const same = (a: Appt) => mine(a) && a.pid === p.regimenId && a.cn === next && a.tip === "Cură" && a.st !== "anulat" && !(a.zi > 1) && (!!o.legacy || !oldCure(a, p.treatmentDate));
  const existing = list.find(same);
  if (existing && !(existing.pr && existing.st === "programat")) return { status: "exists", appt: existing };
  const last = list
    .filter((a) => mine(a) && a.tip === "Cură" && a.pid === p.regimenId && a.cn <= cycle && !a.pr && !(a.zi > 1))
    .sort((a, b) => (a.da + a.ti < b.da + b.ti ? 1 : -1))[0];
  const dur = last?.dur || 120;
  const ti = last?.ti || "08:00";
  const others = existing ? list.filter((a) => a.id !== existing.id) : list;
  const slot = findSlot(others, { target, ti, dur, cod, beds: o.beds, blocks: o.blocks, skipWeekends: o.skipWeekends, skipHolidays: !o.legacy });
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
      iv: nextInterval || undefined,
      fin: total ? next >= total : false,
      pr: true,
      ...(p.cnp ? { cnp: p.cnp } : {}),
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
  /** fără regulile auditului 2; doar pentru comparația exactă din teste */
  legacy?: boolean;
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
      mine: ownerCheck(pt, store, o.legacy),
      ...(o.legacy ? {} : cnpField(pt)),
      // intervalul ales prin variantă (pembrolizumab 400 mg → 42 de zile, 05.12.2026)
      entry: ((e) => (e && treatment.intervalDays ? { ...e, iv: treatment.intervalDays } : e))(catalogEntry(reg.id)),
    },
    { beds, blocks: Array.isArray(blocks) ? blocks : [], newId, legacy: o.legacy },
  );
  if (r.status !== "ok") return r;
  r.appt.upd = now();
  // M7: o propunere actualizată primește versiunea următoare
  r.appt.v = (+(r.update ? list.find((a) => a.id === r.appt.id)?.v : 0) || 0) + 1;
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
  store.setItem(APPTS_KEY + "_del", JSON.stringify((Array.isArray(del) ? del : []).concat({ id, t: now(), ...(+a.v > 0 ? { v: +a.v } : {}) }).slice(-5000)));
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
  const isMine = ownerCheck(pt, store, o.legacy);
  for (const x of days) {
    let list = normalizeAppts(readJson(store, APPTS_KEY, []), rand, now).ok;
    const mine = (a: Appt) => isMine(a) && a.pid === reg.id && a.cn === cycle && a.tip === "Cură" && a.st !== "anulat";
    const existing = list.find((a) => mine(a) && a.zi === x.day && !oldCure(a, start));
    if (existing && !isPendingProposal(existing)) {
      out.push({ day: x.day, status: "exists", appt: existing });
      continue;
    }
    const replaceId = existing?.id ?? o.replaceIds?.[x.day];
    const prevV = replaceId ? list.find((a) => a.id === replaceId && isPendingProposal(a))?.v : undefined;
    if (replaceId) list = list.filter((a) => !(a.id === replaceId && isPendingProposal(a)));
    const day1 = list.find((a) => mine(a) && !(a.zi > 1) && !oldCure(a, start)) ?? list.find((a) => mine(a) && !(a.zi > 1));
    const target = addDays(start, x.day - 1);
    const dur = x.visitMinutes && x.visitMinutes > 0 ? x.visitMinutes : 60;
    const slot = findSlot(list, { target, ti: day1?.ti || "08:00", dur, cod, beds, blocks: Array.isArray(blocks) ? blocks : [],
      // Zilele 2–7 (metotrexat 1, 3, 5, 7; ziua 2) rămân la data lor, chiar în weekend: mutate, dozele
      // s-ar apropia (ziua 3 luni, ziua 5 marți). Pasul 5 avertizează, medicul hotărăște (26.12.2026).
      ...(!o.legacy && x.day < 8 ? { maxShift: 0, skipWeekends: false, skipHolidays: false } : { maxShift: o.legacy ? 3 : 6 }),
    });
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
      ...(o.legacy ? {} : cnpField(pt)),
      upd: now(),
    };
    // M7: versiunea, ca la ciclul următor: 1 la o propunere nouă, peste cea înlocuită la actualizare
    appt.v = (+(prevV || 0) || 0) + 1;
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
  const mine = ownerCheck(pt, store);
  const list = normalizeAppts(readJson(store, APPTS_KEY, []), rand, now).ok;
  const old = list.filter((a) => mine(a) && a.pid === rid && a.cn === cycle && a.tip === "Cură" && a.st !== "anulat" && a.zi > 1 && !keepDays.includes(a.zi) && !oldCure(a, String(pt.treatmentDate || "")));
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
