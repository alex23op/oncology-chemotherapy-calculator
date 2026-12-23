// Auditul 2 (23.12.2026): „Revino” și combinarea dozelor anterioare, a limitelor și a zilelor blocate.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Appt } from "@/core/appointments";

type State = { A: Appt[]; B: any[] };
const json = (x: unknown) => JSON.stringify(x ?? null);

/** Anulează doar diferența dintre `before` și `after` din starea de acum (celelalte modificări rămân). */
export function undoChange(before: State, after: State, now: State): State {
  const byId = (l: any[]) => new Map(l.map((x) => [x.id, x]));
  const b = byId(before.A);
  const a = byId(after.A);
  const have = byId(now.A);
  const A: Appt[] = [];
  for (const x of now.A) {
    const old = b.get(x.id);
    const mine = a.get(x.id);
    if (!mine) A.push(x); // apărută după modificare (de exemplu de la un coleg)
    else if (!old) continue; // creată de modificarea anulată
    else {
      const y = { ...x };
      for (const k of new Set([...Object.keys(old), ...Object.keys(mine)])) {
        if (k === "v" || k === "upd" || json(old[k]) === json(mine[k])) continue;
        if (old[k] === undefined) delete y[k];
        else y[k] = old[k];
      }
      A.push(y);
    }
  }
  for (const x of before.A) if (!a.has(x.id) && !have.has(x.id)) A.push(x); // ștearsă de modificare
  const blockIds = (l: any[]) => new Set(l.map((x) => x.id));
  const bb = blockIds(before.B);
  const ab = blockIds(after.B);
  const B = now.B.filter((x) => bb.has(x.id) || !ab.has(x.id));
  for (const x of before.B) if (!ab.has(x.id) && !B.some((y) => y.id === x.id)) B.push(x);
  return { A, B };
}

type Flat = Record<string, any>;
type Stamps = Record<string, number>;

/** Dozele anterioare („R|pacient|medicament”), limitele („L|medicament”) și blocările („B|id”) ca valori separate. */
export function flatExtras(prior: Record<string, Record<string, number>>, limits: Record<string, unknown>, blocks: any[]): Flat {
  const out: Flat = {};
  for (const [pn, m] of Object.entries(prior || {})) for (const [k, v] of Object.entries(m || {})) out[`R|${pn}|${k}`] = v;
  for (const [k, v] of Object.entries(limits || {})) out[`L|${k}`] = v;
  for (const x of blocks || []) out[`B|${x.id}`] = x;
  return out;
}
export function cleanTS(t: unknown): Stamps {
  const out: Stamps = {};
  if (t && typeof t === "object" && !Array.isArray(t)) for (const [k, v] of Object.entries(t)) if (/^[RLB]\|/.test(k) && Number(v) > 0) out[k] = Number(v);
  return out;
}

/**
 * Combină două variante: pentru fiecare valoare câștigă cea modificată mai recent (și ștergerea e o
 * modificare); fără momente cunoscute, ca până acum: valoarea din fișier, altfel cea de aici.
 */
export function mergeStamped(local: Flat, tl: Stamps, file: Flat, tf: Stamps): { R: Record<string, Record<string, number>>; L: Record<string, number>; B: any[]; T: Stamps; unclear: { pn: string; drug: string; kept: unknown; other: unknown }[] } {
  const unclear: { pn: string; drug: string; kept: unknown; other: unknown }[] = [];
  const R: Record<string, Record<string, number>> = {};
  const L: Record<string, number> = {};
  const B: any[] = [];
  const T: Stamps = {};
  const seen = new Set<string>();
  for (const k of new Set([...Object.keys(local), ...Object.keys(file), ...Object.keys(tl), ...Object.keys(tf)])) {
    const a = tl[k] || 0;
    const f = tf[k] || 0;
    if (Math.max(a, f)) T[k] = Math.max(a, f);
    const v = a > f ? local[k] : f > a ? file[k] : (file[k] ?? local[k]);
    // fișier scris de versiunea veche (fără momente): nu se știe care doză anterioară e mai nouă
    if (k.startsWith("R|") && a && !f && file[k] !== undefined && json(file[k]) !== json(local[k]))
      unclear.push({ pn: k.slice(2, k.lastIndexOf("|")), drug: k.slice(k.lastIndexOf("|") + 1), kept: local[k] ?? "ștearsă", other: file[k] });
    if (v === undefined) continue;
    if (k.startsWith("R|")) {
      const cut = k.lastIndexOf("|");
      (R[k.slice(2, cut)] ||= {})[k.slice(cut + 1)] = v;
    } else if (k.startsWith("L|")) L[k.slice(2)] = v;
    else if (!seen.has(json(v))) {
      seen.add(json(v));
      B.push(v);
    }
  }
  return { R, L, B, T, unclear };
}
