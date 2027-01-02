// Cumulative doses (anthracyclines, oxaliplatin, bleomycin, mitomycin): done + prior + planned,
// against lifetime limits. One implementation for the calculator and the scheduler (H9).
import { CUMULATIVE_DRUGS, DRUG_LIMITS } from "./data";
import { amountNumber, amountText, num } from "./format";
import { cleanSheet, matchSheet, otherDaySheets, sameCureDate, sheetDate } from "./sheets";
import { dmy } from "./appointments";
import { linkOn } from "./link";
import { administrationsPerCycle, nameKey, round1 } from "./text";
import { cnpAgeOn, differentCnp, validateCnp } from "./patient";
import type { Appointment, SheetDrug, SheetRecord } from "./types";

export const LIMITS_KEY = "onco_programator_v1_lim";

/**
 * Totalul trece de limită? Dozele fișelor sunt rotunjite la administrare, iar suprafața corporală nu (B-14, 01.01.2027):
 * 5 cicluri de 80 mg/m² pot da 400.1. Până la 0.1% peste limită nu e o depășire.
 */
const exceeds = (total: number, limit: number, legacy?: boolean): boolean => total > limit * (legacy ? 1 : 1.001);

/** Antraciclinele (și mitoxantrona), pentru semnalarea H2. */
export const ANTHRACYCLINES = new Set(["Doxorubicin", "Epirubicin", "Daunorubicin", "Idarubicin", "Mitoxantrone"]);
/** H2: textul semnalării, același în calculator și în programator. */
export const multiAnthraText = (labels: string[]) =>
  `Pacientul are mai multe antracicline diferite${labels.includes("Mitoxantronă") ? " (sau mitoxantronă)" : ""}: ${labels.join(", ")}. Limitele de mai sus sunt separate, pe fiecare medicament; toxicitatea cardiacă se adună. Evaluați doza cumulată totală.`;
/** Doxorubicina lipozomală: nu intră în totaluri, dar se semnalează lângă alte antracicline (decizia medicului, 01.01.2027). */
export const isLiposomalAnthra = (name: unknown): boolean => /caelyx|doxil|(?=.*doxorub)(?=.*(lipos|pegyl))/i.test(String(name || ""));
export const liposomalText = (labels: string[]) =>
  `Pacientul are doxorubicină lipozomală și ${labels.length > 1 ? "alte antracicline" : "altă antraciclină"}: ${labels.join(", ")}. Doxorubicina lipozomală nu intră în totalurile de mai sus; toxicitatea cardiacă se adună. Evaluați doza cumulată totală.`;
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

/**
 * Amounts in a sheet: per m² (mg / sheet BSA), or absolute for bleomycin. noBsa when BSA is missing.
 * `timesOf`: de câte ori se numără o linie; implicit, toate administrările din ziua schemei.
 */
export function sheetAmounts(s: Pick<SheetRecord, "drugs" | "bsa">, timesOf: (d: SheetDrug) => number = (d) => administrationsPerCycle(d.day)): { amounts: Record<string, number>; noBsa: boolean } {
  const amounts: Record<string, number> = {};
  let noBsa = false;
  for (const d of s.drugs || []) {
    const k = cumulativeKey(d.name);
    // fiecare administrare din ciclu (bleomicina în zilele 2, 9, 16: de 3 ori)
    const times = timesOf(d);
    if (k && d.dose > 0 && CUMULATIVE_DRUGS.find((a) => a.key === k)!.abs) {
      amounts[k] = (amounts[k] || 0) + d.dose * times;
      continue;
    }
    if (!k || !(d.dose > 0) || d.unit !== "mg") continue;
    if (!(Number(s.bsa) > 0)) {
      noBsa = true;
      continue;
    }
    amounts[k] = (amounts[k] || 0) + (d.dose * times) / Number(s.bsa);
  }
  return { amounts, noBsa };
}

/**
 * Dozele cumulative ale unei cure: fișa zilei 1 și fișele celorlalte zile, fiecare cu doza scrisă pe ea
 * (doxorubicina din MVAC, ziua 2; bleomicina din BEP, zilele 8 și 15; 30.12.2026). O zi omisă, o vizită anulată
 * sau amânată nu se adună. Fișa unei zile neomise, dar ștearsă, se numără cu doza zilei 1. O fișă
 * veche, fără `sheetDays`, are atâtea administrări câte spune schema: o zi omisă atunci se numără în continuare.
 */
function cureAmounts(ctx: Pick<CumulativeContext, "appts" | "sheets">, s: SheetRecord, o: { legacy?: boolean }): { amounts: Record<string, number>; noBsa: boolean } {
  if (o.legacy) return sheetAmounts(s);
  const others = otherDaySheets(ctx.sheets, s);
  // administrările din alte zile fără fișa lor se numără cu doza zilei 1: totalul nu iese prea mic
  const ownSheets = (d: SheetDrug) => others.filter((x) => x.drugs.some((y) => cumulativeKey(y.name) === cumulativeKey(d.name))).length;
  const r = sheetAmounts(s, (d) => Math.max(1, (d.sheetDays ? 1 + d.sheetDays.length : administrationsPerCycle(d.day)) - ownSheets(d)));
  for (const x of others) {
    const st = x.apptId ? ctx.appts.find((a) => a.id === x.apptId)?.st : undefined;
    if (st === "anulat" || st === "amanat") continue;
    const more = sheetAmounts(x);
    r.noBsa = r.noBsa || more.noBsa;
    for (const [k, v] of Object.entries(more.amounts)) r.amounts[k] = (r.amounts[k] || 0) + v;
  }
  return r;
}

export interface CumulativeContext {
  appts: Appointment[];
  sheets: SheetRecord[];
  limits: Record<string, unknown>;
  /** dozele anterioare: „cnp:<CNP>” (O4, etapa 3) sau, pentru pacienții fără CNP, cheia numelui */
  prior: Record<string, Record<string, number>>;
  /** CNP-urile cunoscute pentru fiecare nume (pacienți și fișe salvate), pentru dozele anterioare */
  patientCnps?: Record<string, string[]>;
}

/** Cheia dozelor anterioare pentru un CNP (O4: dozele anterioare se leagă de CNP). */
export const priorCnpKey = (cnp: string): string => "cnp:" + cnp;

/** CNP-urile valide cunoscute pentru fiecare nume, din pacienții salvați și din fișe. */
export function cnpsByName(patients: { fullName?: string; firstName?: string; lastName?: string; cnp?: string }[], sheets: Pick<SheetRecord, "fullName" | "cnp">[]): Record<string, string[]> {
  const out: Record<string, Set<string>> = {};
  const add = (name: unknown, cnp: unknown) => {
    const k = nameKey(name);
    const c = String(cnp || "").replace(/\D/g, "");
    if (!k || !validateCnp(c).isValid) return;
    (out[k] = out[k] || new Set()).add(c);
  };
  for (const p of patients || []) add(p.fullName || [p.lastName, p.firstName].filter(Boolean).join(" "), p.cnp);
  for (const s of sheets || []) add(s.fullName, s.cnp);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}

/*
 * O4 (etapa 3) – dozele anterioare pe CNP, compatibil cu versiunea veche:
 * - fiecare pacient cu CNP are intrarea lui, „cnp:<CNP>”;
 * - intrarea pe nume rămâne, ca „oglindă” pentru versiunea veche (care citește doar după nume):
 *   pentru fiecare medicament, cea mai mare doză dintre pacienții cu acest nume (la omonimi,
 *   versiunea veche nu-i poate deosebi; valoarea mai mare e cea prudentă pentru limită);
 * - un nume „legat” (are măcar o intrare pe CNP pentru CNP-urile lui) folosește doar intrările pe
 *   CNP; intrarea pe nume a unui nume nelegat se folosește ca până acum, cu avertisment când
 *   pacientul are CNP.
 */
type Prior = Record<string, Record<string, number>>;

/** Oglinda pe nume: maximul pe medicament din intrările pe CNP ale pacienților cu acest nume. */
export function priorMirror(prior: Prior, cnps: string[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const c of cnps)
    for (const [k, v] of Object.entries(prior[priorCnpKey(c)] || {})) if (Number(v) > 0) m[k] = Math.max(m[k] || 0, Number(v));
  return m;
}

/** Scrie (v > 0) sau șterge (v = 0) doza anterioară a unui CNP și reface oglinda pe nume. */
export function setPrior(prior: Prior, name: string, cnps: string[], cnp: string, drug: string, v: number): Prior {
  const out: Prior = JSON.parse(JSON.stringify(prior || {}));
  const k = priorCnpKey(cnp);
  out[k] = { ...(out[k] || {}) };
  if (v > 0) out[k][drug] = v;
  else delete out[k][drug];
  if (!Object.keys(out[k]).length) delete out[k];
  const key = nameKey(name);
  // fără nume cunoscut (CNP scris direct, pacient încă fără fișă): nicio oglindă pe nume (etapa 6:
  // apărea un rând fără nume, iar versiunea veche nu o găsea oricum)
  if (!key) return out;
  const mirror = priorMirror(out, [...new Set([...cnps, cnp])]);
  if (Object.keys(mirror).length) out[key] = mirror;
  else delete out[key];
  return out;
}

/** Un nume e „legat” când are o intrare pe CNP pentru unul dintre CNP-urile lui. */
const linked = (prior: Prior, cnps: string[]) => cnps.some((c) => !!prior[priorCnpKey(c)]);

/**
 * Leagă de CNP dozele anterioare introduse pe nume (o singură dată pentru fiecare nume nelegat):
 * un singur CNP cunoscut se leagă singur; la omonimi `choose` întoarce CNP-ul ales (sau null: rămân
 * pe nume). Intrarea pe nume rămâne (oglinda pentru versiunea veche).
 */
export function migratePrior(prior: Prior, cnps: Record<string, string[]>, choose: (name: string, cnps: string[]) => string | null = () => null): { prior: Prior; moved: string[]; kept: string[] } {
  const out: Prior = JSON.parse(JSON.stringify(prior || {}));
  const moved: string[] = [];
  const kept: string[] = [];
  for (const k of Object.keys(prior || {}).filter((x) => !x.startsWith("cnp:"))) {
    const list = cnps[k] || [];
    if (!list.length || linked(prior, list)) continue;
    const c = list.length === 1 ? list[0] : choose(k, list);
    if (c && list.includes(c)) {
      out[priorCnpKey(c)] = { ...prior[k] };
      moved.push(k);
    } else kept.push(k);
  }
  return { prior: out, moved, kept };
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
  /** totalul trece de doza recomandată la vârsta pacientului (bleomicina, 27.12.2026) */
  ageText?: string;
  /** totalul a ajuns la limita pacienților cu risc (doxorubicina 400 mg/m², 01.01.2027) */
  cautionText?: string;
}

export interface CumulativeOptions {
  cnp?: string;
  forAppt?: Appointment;
  planned?: Record<string, number>;
  excludeCycle?: number;
  excludeRegimen?: string;
  /** data curei în lucru: o cură efectuată cu același ciclu, dar la altă dată (schemă reluată), se adună */
  excludeDate?: string;
  excludeApptId?: string;
  /** schema în lucru are doxorubicină lipozomală */
  liposomal?: boolean;
  /** vârsta pacientului; fără ea, se ia din CNP (la ziua `today`) */
  age?: number;
  /** ziua de azi (ISO): cu ea se caută și curele trecute nemarcate „efectuat” (27.12.2026) */
  today?: string;
  /** regulile versiunii vechi (fără O2 și O4), doar pentru comparația exactă din teste */
  legacy?: boolean;
}


/** O cură trecută, cu fișă care are medicamente cumulative, dar nemarcată „efectuat” sau „redus”. */
export interface UnmarkedCure {
  date: string;
  regimenName: string;
  cycle: number;
  amounts: Record<string, number>;
  /** fișă fără suprafață corporală: doza pe m² nu se poate calcula */
  noBsa?: boolean;
  cnp?: string;
}

/**
 * Curele trecute ale pacientului cu fișă, dar nemarcate „efectuat”: dozele lor nu intră în total
 * (decizia medicului, 27.12.2026). Nu se semnalează: fișa curei în lucru, cele anulate sau amânate și
 * cele mutate la o dată care nu a trecut.
 */
function unmarkedCures(ctx: CumulativeContext, key: string, cnp: string | undefined, used: Set<string>, o: CumulativeOptions): UnmarkedCure[] {
  const today = o.today!;
  const candidates = ctx.sheets.filter((s) => {
    if (used.has(s.id) || (Number(s.day) || 1) > 1) return false;
    if (cnp && s.cnp ? s.cnp !== cnp : nameKey(s.fullName) !== key) return false;
    const date = sheetDate(s);
    if (!date || !(date < today) || (!(s.drugs || []).some((d) => d.dose > 0 && cumulativeKey(d.name)) && !otherDaySheets(ctx.sheets, s).length)) return false;
    return !(o.excludeCycle && s.cycle === Number(o.excludeCycle) && (!o.excludeRegimen || s.regimenId === o.excludeRegimen) && (!o.excludeDate || sameCureDate(date, o.excludeDate)));
  });
  if (!candidates.length) return [];
  const own = o.forAppt ? matchSheet(ctx.sheets, o.forAppt, o) : null;
  // programările pacientului și fișele lor, o singură dată (viteză, la istoric mare)
  const linkedIds = new Set(candidates.map((s) => s.apptId).filter(Boolean));
  const appts = ctx.appts.filter((a) => a.tip === "Cură" && !((Number((a as { zi?: unknown }).zi) || 1) > 1) && (linkedIds.has(a.id) || nameKey(a.cod) === key));
  const ids = new Set(appts.map((a) => a.id));
  const sheets = ctx.sheets.filter((s) => (s.apptId && ids.has(s.apptId)) || nameKey(s.fullName) === key);
  const bySheet = new Map<string, Appointment[]>();
  for (const a of appts) {
    const m = matchSheet(sheets, a, o);
    if (m && !m.far) bySheet.set(m.id, [...(bySheet.get(m.id) || []), a]);
  }
  const out: UnmarkedCure[] = [];
  const seen = new Set<string>();
  for (const s of candidates) {
    if (own && !own.far && own.id === s.id) continue;
    const mine = bySheet.get(s.id) || [];
    if (mine.some(isDone)) continue;
    if (mine.length && mine.every((a) => a.st === "anulat" || a.st === "amanat" || String(a.da) >= today)) continue;
    const date = sheetDate(s);
    const id = `${s.cnp || ""}|${s.regimenId}|${s.cycle}|${date}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const { amounts, noBsa } = cureAmounts(ctx, s, o);
    if (!noBsa && !Object.keys(amounts).length) continue; // vizita cu medicamentul cumulativ e anulată
    out.push({ date, regimenName: s.regimenName, cycle: s.cycle, amounts, ...(noBsa ? { noBsa } : {}), ...(s.cnp ? { cnp: s.cnp } : {}) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Pacientul are o fișă cu doxorubicină lipozomală, în afară de curele anulate sau amânate. */
function hadLiposomal(ctx: CumulativeContext, key: string, cnp: string | undefined): boolean {
  return ctx.sheets.some((s) => {
    if (cnp && s.cnp ? s.cnp !== cnp : nameKey(s.fullName) !== key) return false;
    const st = s.apptId ? ctx.appts.find((a) => a.id === s.apptId)?.st : undefined;
    return st !== "anulat" && st !== "amanat" && (s.drugs || []).some((d) => d.dose > 0 && isLiposomalAnthra(d.name));
  });
}

/** „12.11.2026, AC-T, ciclul 1 (Doxorubicină 60 mg/m²)” */
export function describeUnmarked(u: UnmarkedCure): string {
  const doses = CUMULATIVE_DRUGS.filter((c) => u.amounts[c.key] > 0).map((c) => `${c.label} ${amountText(round1(u.amounts[c.key]), c.abs ? "unități" : "mg/m²")}`);
  return `${dmy(u.date)}, ${u.regimenName}, ciclul ${u.cycle}${doses.length ? ` (${doses.join(", ")})` : ""}${u.noBsa ? " (doză necunoscută: fișa nu are suprafața corporală)" : ""}`;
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
    const own = matchSheet(ctx.sheets, o.forAppt, o);
    if (own && !own.mismatch && own.cnp) cnp = own.cnp;
    // programarea ține și CNP-ul (30.12.2026)
    else if (!o.legacy && validateCnp(o.forAppt.cnp as string).isValid) cnp = String(o.forAppt.cnp);
  }
  const cnps = new Set<string>();
  const done: Record<string, number> = {};
  const used = new Set<string>();
  let missingSheets = 0;
  let noBsa = 0;
  // O2 (etapa 3): o fișă legată de programare, dar pe alt nume, nu se adună (nici efectuată, nici
  // planificată); se numără, ca să apară un avertisment.
  let otherName = 0;
  for (const a of ctx.appts) {
    if (a.tip !== "Cură" || !isDone(a) || a.id === o.excludeApptId) continue;
    // vizitele din zilele 8/15 nu se adună separat: cura zilei 1 adună și fișele lor (`cureAmounts`)
    if ((Number((a as { zi?: unknown }).zi) || 1) > 1) continue;
    const sameName = nameKey(a.cod) === key;
    if (sameName && !o.legacy && differentCnp(a.cnp, cnp)) continue; // cura unui omonim
    const s = matchSheet(ctx.sheets, a, o);
    if (!sameName) {
      if (!(cnp && s && !s.weak && s.cnp === cnp)) continue;
    } else {
      if (!s) {
        missingSheets++;
        continue;
      }
      // același CNP pe fișă: același pacient, cu numele scris altfel – se adună
      if (s.mismatch && !o.legacy && !(cnp && s.cnp && s.cnp === cnp)) {
        otherName++;
        continue;
      }
      // Auditul 2: fișa e a altei cure (aceeași schemă și același ciclu, la altă dată); a acesteia a fost
      // suprascrisă la reluarea schemei (versiunile de dinainte): totalul e incomplet
      if (s.far && !o.legacy) {
        missingSheets++;
        continue;
      }
      if (s.cnp) cnps.add(s.cnp);
      if (cnp && s.cnp && s.cnp !== cnp) continue;
    }
    const beingRedone =
      !!o.excludeCycle && s!.cycle === o.excludeCycle && (!o.excludeRegimen || s!.regimenId === o.excludeRegimen) && (!o.excludeDate || sameCureDate(s!.treatmentDate || a.da, o.excludeDate));
    if (used.has(s!.id) || beingRedone) continue;
    used.add(s!.id);
    const r = cureAmounts(ctx, s!, o);
    if (r.noBsa) noBsa++;
    for (const [k, v] of Object.entries(r.amounts)) done[k] = (done[k] || 0) + v;
  }
  let planned = o.planned || {};
  // vizita din ziua 8/15 nu adaugă „planificat”: fișa zilei 1 a numărat deja ziua (release 2)
  if (!o.planned && o.forAppt && !isDone(o.forAppt) && !((Number((o.forAppt as { zi?: unknown }).zi) || 1) > 1)) {
    const s = matchSheet(ctx.sheets, o.forAppt, o);
    if (s && s.mismatch && !o.legacy && !(cnp && s.cnp && s.cnp === cnp)) otherName++;
    else if (s && !(s.far && !o.legacy)) planned = cureAmounts(ctx, s, o).amounts; // fișa altei cure nu e „planificat” (auditul 2)
  }
  // O4: dozele anterioare după CNP (cel dat, cel al fișei, sau singurul CNP cunoscut pentru nume)
  let prior: Record<string, number> = ctx.prior[key] || {};
  let priorByName = false;
  let priorOtherCnp = false;
  let priorDiffers = false;
  if (!o.legacy) {
    const known = ctx.patientCnps?.[key] || [];
    const own = cnp || (known.length === 1 ? known[0] : undefined);
    const all = [...new Set([...known, ...(own ? [own] : [])])];
    const nameVal = ctx.prior[key] || {};
    if (linked(ctx.prior, all)) {
      const byCnp = own ? ctx.prior[priorCnpKey(own)] : undefined;
      prior = { ...(byCnp || {}) };
      // altcineva cu același nume are doze anterioare, iar pacientul acesta nu (sau nu se știe cine e)
      priorOtherCnp = !byCnp && all.some((c) => c !== own && !!ctx.prior[priorCnpKey(c)]);
      // un singur pacient cu acest nume, dar oglinda pe nume diferă (schimbată pe un calculator cu
      // versiunea veche): se folosește valoarea mai mare și se semnalează
      if (byCnp && all.length === 1)
        for (const [k, v] of Object.entries(nameVal))
          if (Number(v) > 0 && Number(v) !== Number(prior[k] || 0)) {
            priorDiffers = true;
            prior[k] = Math.max(Number(v), Number(prior[k] || 0));
          }
    } else {
      prior = nameVal;
      priorByName = !!own && Object.keys(nameVal).length > 0;
    }
  }
  const age = o.today && !o.legacy ? (o.age ?? (cnp ? cnpAgeOn(cnp, o.today) : null)) : null;
  const rows: CumulativeRow[] = [];
  for (const { key: k, label, abs } of CUMULATIVE_DRUGS) {
    const d = done[k] || 0;
    const p = prior[k] || 0;
    const pl = planned[k] || 0;
    if (!(d > 0 || p > 0 || pl > 0)) continue;
    const total = d + p + pl;
    const limit = effectiveLimit(k, ctx.limits);
    const byAge = age ? DRUG_LIMITS[k]?.ageLimits?.find((x) => age >= x.from) : undefined;
    const over = !!limit && exceeds(total, limit, o.legacy);
    const caution = o.legacy || over ? undefined : DRUG_LIMITS[k]?.cumulativeCaution;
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
      over,
      // aceeași toleranță de rotunjire ca la limită: 5 × 80 mg/m² pot da 399.9
      ...(caution && total * 1.001 >= caution.from ? { cautionText: caution.text } : {}),
      ...(byAge && total > byAge.total ? { ageText: `la ${age} ani, RCP-ul recomandă o doză totală de ${abs ? byAge.range.split("–").map((x) => amountNumber(x, "unități")).join("–") + "\u00a0UI" : `${byAge.range} mg/m²`}` } : {}),
    });
  }
  const unmarked = o.today && !o.legacy ? unmarkedCures(ctx, key, cnp, used, o) : [];
  // medicamentele care ar trece de limită abia cu dozele curelor nemarcate
  const overWithUnmarked = rows
    .map((r) => ({ key: r.key, label: r.label, u: r.u, limit: r.limit, over: r.over, total: round1((done[r.key] || 0) + (prior[r.key] || 0) + (planned[r.key] || 0) + unmarked.reduce((n, x) => n + (x.amounts[r.key] || 0), 0)) }))
    .filter((r) => !r.over && !!r.limit && exceeds(r.total, r.limit, o.legacy) && (planned[r.key] || 0) > 0);
  // omonimi fără CNP dat: și curele nemarcate pot fi ale altui pacient
  for (const u of unmarked) if (u.cnp) cnps.add(u.cnp);
  // H2 (auditul terț, 06.12.2026): mai multe antracicline diferite la același pacient. Fiecare are
  // limita ei, fără factori de echivalență (decizia medicului); aplicația doar semnalează.
  const anthra = rows.filter((r) => ANTHRACYCLINES.has(r.key)).map((r) => r.label);
  const multiAnthra = !o.legacy && anthra.length > 1 ? anthra : undefined;
  const others = o.legacy ? [] : CUMULATIVE_DRUGS.filter((c) => ANTHRACYCLINES.has(c.key) && (rows.some((r) => r.key === c.key) || unmarked.some((u) => u.amounts[c.key] > 0))).map((c) => c.label);
  const liposomal = others.length > 0 && (o.liposomal || hadLiposomal(ctx, key, cnp)) ? others : undefined;
  return { rows, ...(multiAnthra ? { multiAnthra } : {}), ...(liposomal ? { liposomal } : {}), missingSheets: rows.length ? missingSheets : 0, noBsa: rows.length ? noBsa : 0, homonym: !cnp && cnps.size > 1, ...(otherName ? { otherName } : {}), ...(priorByName && rows.length ? { priorByName } : {}), ...(priorOtherCnp ? { priorOtherCnp } : {}), ...(priorDiffers ? { priorDiffers } : {}), ...(unmarked.length ? { unmarked } : {}), ...(overWithUnmarked.length ? { overWithUnmarked } : {}) };
}

/** One line of text for a cumulative row, as shown in the calculator and the scheduler. */
export function describeCumulativeRow(r: CumulativeRow): string {
  // la bleomicină, fiecare număr are unitatea lângă el („60 000 UI din fișele anterioare + 90 000 UI planificat”)
  const iu = r.u === "unități";
  const n = (v: number) => (iu ? amountText(v, r.u) : num(v));
  const parts = [r.done > 0 ? n(r.done) + (linkOn() ? " efectuat" : " din fișele anterioare") : "", r.prior > 0 ? n(r.prior) + " anterior" : "", r.planned > 0 ? n(r.planned) + " planificat" : ""].filter(Boolean);
  return (
    r.label +
    ": " +
    parts.join(" + ") +
    (parts.length > 1 ? " = " + n(r.total) : "") +
    (iu ? "" : " " + (r.u || "mg/m²")) +
    (r.limit ? " (limita " + n(r.limit) + ", " + r.pct + "%)" : " (fără limită setată)")
  );
}

/**
 * Fără legătura cu programatorul (30.12.2026): fiecare fișă generată e o cură administrată, în afară de cele bifate
 * „nu s-a administrat”. O greșeală duce astfel la un total prea mare, nu prea mic.
 */
export function sheetsAsCures(all: SheetRecord[]): { appts: Appointment[]; sheets: SheetRecord[] } {
  const sheets = all.filter((s) => !s.notGiven).map((s): SheetRecord & { apptId: string } => ({ ...s, apptId: "fisa:" + s.id }));
  const appts = sheets
    .filter((s) => (Number(s.day) || 1) === 1)
    .map((s) => ({ id: s.apptId, cod: s.fullName, ...(s.cnp ? { cnp: s.cnp } : {}), tip: "Cură", dur: 0, da: sheetDate(s), ti: "", st: "efectuat", cn: s.cycle, pid: s.regimenId, prot: s.regimenName }));
  return { appts, sheets };
}

/** Reads the cumulative context from storage (appointments, sheets, limits, prior doses). */
export function loadCumulativeContext(storage: Pick<Storage, "getItem"> = localStorage, o: { legacy?: boolean } = {}): CumulativeContext {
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
    sheets = Array.isArray(v) ? v.map(cleanSheet).filter((x): x is SheetRecord => !!x) : [];
  } catch {
    sheets = [];
  }
  const patients = parse<unknown>("onco_patients_v1", []);
  const fromSheets = !o.legacy && !linkOn() ? sheetsAsCures(sheets) : null;
  return {
    appts: fromSheets ? fromSheets.appts : Array.isArray(appts) ? (appts as Appointment[]) : [],
    sheets: fromSheets ? fromSheets.sheets : sheets,
    limits: parse(LIMITS_KEY, {}),
    prior: parse(PRIOR_KEY, {}),
    ...(o.legacy ? {} : { patientCnps: cnpsByName(Array.isArray(patients) ? (patients as never[]) : [], sheets) }),
  };
}
