// Text helpers shared by the calculator and the scheduler.

/** Lower case, without diacritics (combining marks U+0300–U+036F removed after NFD). */
export function foldDiacritics(s: unknown): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Name key used to compare patient names: trimmed, single spaces, lower case, no diacritics. */
export function nameKey(s: unknown): string {
  return foldDiacritics(String(s || "").trim().replace(/\s+/g, " "));
}

/** Same as nameKey, with the words sorted (so "Ion Popescu" equals "Popescu Ion"). */
export function nameKeySorted(s: unknown): string {
  return nameKey(s).split(" ").sort().join(" ");
}

export const round1 = (n: number): number => Math.round(n * 10) / 10;

const pad2 = (n: number): string => (n < 10 ? "0" : "") + n;

/** YYYY-MM-DD from year, zero-based month, day. */
export function isoDate(y: number, m0: number, d: number): string {
  return y + "-" + pad2(m0 + 1) + "-" + pad2(d);
}

/** YYYY-MM-DD from a date string or timestamp; "" when invalid. */
export function toIsoDay(v: unknown): string {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const d = v ? new Date(v as string | number) : null;
  return d && !isNaN(+d) ? isoDate(d.getFullYear(), d.getMonth(), d.getDate()) : "";
}

/**
 * Câte administrări are un medicament într-un ciclu, după ziua din schemă: „Day 1” → 1,
 * „Days 2,9,16” → 3, „Days 1-3” → 3. Altceva („Daily”, „Continuous”) → 1. Folosit la dozele
 * cumulative (etapa 6: bleomicina din BEP, zilele 2, 9 și 16, se număra o singură dată).
 */
export function administrationsPerCycle(day: unknown): number {
  const m = String(day ?? "").match(/^\s*Days?\s+([\d\s,–-]+)\s*$/i);
  if (!m) return 1;
  let n = 0;
  for (const part of m[1].split(",")) {
    const r = part.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (r) n += Math.max(1, Number(r[2]) - Number(r[1]) + 1);
    else if (/^\d+$/.test(part.trim())) n += 1;
  }
  return n || 1;
}
