// Calendarul pe paturi (30.12.2026): paturile pe coloane, tragere, redimensionare, mutare și copiere în altă dată.
// Aici sunt doar regulile (fără DOM); interfața e la sfârșitul lui main.ts.
import { active, addDays, holiday, minutes, overlaps, type Appt } from "@/core/appointments";
import { nameKey } from "@/core/text";

export const OPEN = 8 * 60;
export const CLOSE = 20 * 60;
export const STEP = 15;
const two = (n: number) => String(n).padStart(2, "0");
export const hhmm = (m: number) => two(Math.floor(m / 60)) + ":" + two(m % 60);
export const snapTo = (m: number, step = STEP) => Math.round(m / step) * step;

/** Culorile coloanelor (text alb lizibil pe toate); de la al nouălea pat se reiau. */
const COLORS = ["#7352b8", "#237a68", "#7a1254", "#2563a8", "#9a5b13", "#4a7220", "#a63d40", "#3d4f8f"];
export const OTHER_COLOR = "#5a6675";
export const bedColor = (bed: number, beds: number) => (bed >= 1 && bed <= beds ? COLORS[(bed - 1) % COLORS.length] : OTHER_COLOR);
/** Coloana programării: patul ei sau 0 („Alte”: fără pat, sau un pat care nu mai există). */
export const columnOf = (a: { loc?: unknown }, beds: number) => (Number(a.loc) >= 1 && Number(a.loc) <= beds ? Number(a.loc) : 0);

/** Orele afișate: 08:00–20:00, extinse doar când o programare din zi e în afara lor. */
export function dayRange(list: { ti: string; dur: number }[]): [number, number] {
  let lo = OPEN;
  let hi = CLOSE;
  for (const a of list) {
    lo = Math.min(lo, Math.floor(minutes(a.ti) / 60) * 60);
    hi = Math.max(hi, Math.ceil((minutes(a.ti) + +a.dur) / 60) * 60);
  }
  return [lo, Math.min(hi, 1440)];
}

export const bedBusy = (list: Appt[], o: Appt, bed: number) => bed > 0 && list.some((b) => +b.loc === bed && overlaps(o, b));

/** Ce trebuie confirmat înainte de a pune programarea `o` acolo unde e (`old`: cum era; lipsă la una nouă). */
export function placeIssues(list: Appt[], o: Appt, old: Appt | undefined, blocks: { a: string; b: string; m?: string }[]): string[] {
  if (!active(o)) return [];
  const out: string[] = [];
  const dayNew = !old || old.da !== o.da;
  const timeNew = dayNew || old!.ti !== o.ti || +old!.dur !== +o.dur || !active(old!);
  if ((timeNew || +old!.loc !== +o.loc) && bedBusy(list, o, +o.loc)) out.push(`Patul ${o.loc} este ocupat în acest interval.`);
  const bl = blocks.find((x) => o.da >= x.a && o.da <= x.b);
  if (dayNew && bl) out.push(`Ziua este blocată${bl.m ? ` (${bl.m})` : ""}.`);
  const h = holiday(o.da);
  if (dayNew && h && !bl) out.push(`Este sărbătoare legală (${h}).`);
  if (timeNew && list.some((a) => nameKey(a.cod) === nameKey(o.cod) && overlaps(o, a))) out.push("Același pacient are deja o programare suprapusă.");
  const s = minutes(o.ti);
  if (timeNew && (s < OPEN || s + +o.dur > CLOSE)) out.push("Intervalul iese din programul 08:00–20:00.");
  return out;
}

/** Locul liber din ziua `da`: aceeași oră și același pat, altfel același pat la ora cea mai apropiată, apoi alt pat. */
export function placeOn(list: Appt[], o: Appt, da: string, beds: number): { ti: string; loc: number } | null {
  const want = minutes(o.ti);
  const loc = columnOf(o, beds);
  const ok = (m: number, bed: number) => {
    const p = { ...o, id: "__probe", da, ti: hhmm(m) };
    const rest = list.filter((x) => x.id !== o.id);
    return !bedBusy(rest, p, bed) && !rest.some((a) => nameKey(a.cod) === nameKey(o.cod) && overlaps(p, a));
  };
  if (ok(want, loc)) return { ti: o.ti, loc };
  const times: number[] = [];
  for (let m = OPEN; m + +o.dur <= CLOSE; m += STEP) times.push(m);
  times.sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b);
  const others = loc ? Array.from({ length: beds }, (_, i) => i + 1).filter((b) => b !== loc) : [];
  for (const b of others) if (ok(want, b)) return { ti: o.ti, loc: b };
  for (const b of [loc, ...others]) for (const m of times) if (ok(m, b)) return { ti: hhmm(m), loc: b };
  return null;
}

/** Copia unei programări: pacientul, patul, ora, durata și protocolul; ciclul, notele și statutul se iau de la zero. */
export const copyOf = (a: Appt, id: string, da: string): Appt => ({
  id, cod: a.cod, tip: a.tip, dur: a.dur, da, ti: a.ti, nt: "", st: "programat", mo: "", loc: +a.loc || 0, trat: a.trat || "", prot: a.prot || "", cn: 0, cyn: 0, an: [], cln: "",
  ...(a.pid ? { pid: a.pid } : {}), ...(a.cnp ? { cnp: a.cnp } : {}),
});

/** Poate fi scos ultimul pat? Nu, cât are programări active de azi încolo. */
export const bedInUse = (list: Appt[], bed: number, today: string) => list.filter((a) => +a.loc === bed && a.da >= today && active(a)).length;

/** Zilele unei luni pe 6 săptămâni, de luni. */
export function monthDays(y: number, m: number): string[] {
  const first = `${y}-${two(m + 1)}-01`;
  const start = addDays(first, -((new Date(first + "T00:00:00").getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
