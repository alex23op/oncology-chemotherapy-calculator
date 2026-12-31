// Helpers to compare results with the oracle goldens (tests/golden).
import fs from "node:fs";
import path from "node:path";

export const GOLDEN = path.resolve(__dirname, "../../../tests/golden");
export const readGolden = <T = any>(rel: string): T => JSON.parse(fs.readFileSync(path.join(GOLDEN, rel), "utf8"));

/** JSON round-trip (drops undefined, like the stored goldens). */
export const plain = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Deep comparison; numbers equal within 1e-9 (relative), everything else exact. Returns differences. */
export function diff(a: unknown, b: unknown, p = "", out: string[] = [], limit = 20): string[] {
  if (out.length >= limit) return out;
  if (typeof a === "number" && typeof b === "number") {
    if (a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) return out;
    out.push(`${p}: ${a} != ${b}`);
    return out;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    if (Array.isArray(a) !== Array.isArray(b)) {
      out.push(`${p}: array/object mismatch`);
      return out;
    }
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    for (const k of keys) diff((a as any)[k], (b as any)[k], p + "." + k, out, limit);
    return out;
  }
  if (a !== b) out.push(`${p}: ${JSON.stringify(a)?.slice(0, 200)} != ${JSON.stringify(b)?.slice(0, 200)}`);
  return out;
}

/**
 * O2 (etapa 3, decizie din 04.12.2026): o fișă legată de programare, dar pe alt nume, e semnalată
 * („mismatch”) și dozele ei nu se adună la cumulative. În versiunea actuală, un nume fără cifre și
 * o fișă fără CNP treceau drept același pacient. Rezultatele de referință ale versiunii actuale se
 * ajustează aici, explicit, pentru cazurile atinse (programarea c2 a Georgescu Ana, fișa „Alt Nume”).
 */
export function withO2(results: any): any {
  const R = JSON.parse(JSON.stringify(results));
  const sorted = (s: unknown) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().split(/\s+/).sort().join(" ");
  for (const m of [...R.matchSheet, ...(R.calculator?.matchSheet || [])]) {
    const o = m.out;
    if (o && m.appt === "c2" && o.apptId === "c2" && sorted(o.fullName) !== sorted("Georgescu Ana")) o.mismatch = true;
  }
  for (const list of [R.cumulative, R.calculator?.cumulative || []])
    for (const q of list) {
      if (q.cod !== "Georgescu Ana" || q.o?.forAppt?.id !== "c2") continue;
      const keep = q.out.rows.map((r: any, i: number) => [r, q.text[i]]).filter(([r]: any) => !(r.planned > 0 && !r.done && !r.prior));
      q.out.rows = keep.map((x: any) => x[0]);
      q.text = keep.map((x: any) => x[1]);
      q.out.otherName = 1;
    }
  return R;
}

/**
 * O4 (etapa 3): cumulativele au un câmp nou, `priorByName` (dozele anterioare găsite doar pe
 * nume, deși pacientul are CNP). Versiunea actuală nu îl are; se scoate înainte de comparația cu
 * ea și se verifică separat (cumulative-o4.test.ts).
 */
export function withoutO4<T>(r: T): T {
  if (!r || typeof r !== "object") return r;
  const { priorByName: _p, ...rest } = r as any;
  void _p;
  return rest as T;
}

/**
 * Scrierea nouă a numerelor (B-05, B-12; decizia din 31.12.2026), aplicată textelor din versiunea veche: fără zerouri la
 * final („90.0 mg/m²” → „90 mg/m²”), iar bleomicina în UI („30 efectuat unități” → „30 000 UI efectuat”).
 */
export function numereNoi<T>(x: T): T {
  if (typeof x === "string") {
    let t: string = x.replace(/(\d)\.0+(?= (?:mg|g)\b)/g, "$1").replace(/(\d\.\d*[1-9])0+(?= (?:mg|g)\b)/g, "$1");
    if (/^Bleomicină: .*unități/.test(t))
      t = t.replace(" unități", "").replace(/\d+(?:\.\d+)?(?!\d|%|\.)/g, (n) => String(Math.round(Number(n) * 1000)).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0UI");
    return t as T;
  }
  if (Array.isArray(x)) return x.map(numereNoi) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, numereNoi(v)])) as T;
  return x;
}
