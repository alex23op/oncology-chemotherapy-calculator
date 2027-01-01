// Urmele unei fișe generate (pasul 10; B-15, P-06, P-08; deciziile medicului, 01.01.2027):
// - ora generării, aceeași pe ecran, la tipărire și în Word (înainte era ora la care se privea fișa);
// - un număr scurt, pe fiecare pagină, ca două foi ale aceluiași ciclu să se deosebească;
// - întrebările la care medicul a răspuns „da”, păstrate numai în aplicație (nu se tipăresc).
// Versiunea aplicației nu se scrie nicăieri (decizia medicului).

export interface SheetStamp {
  /** momentul generării (ms) */
  generatedAt: number;
  /** numărul generării, din care se face numărul fișei */
  seed: number;
  confirmations?: string[];
}

/** Întrebarea fără „Generezi totuși fișa?”: rămâne ce a confirmat medicul. */
export const confirmationText = (q: string): string => q.replace(/\s*(Pe fișă va scrie „[^”]*”\.\s*)?(Generezi totuși|Înlocuiți)\s+fiș(a|ele)\?\s*$/, "").trim();

export function stampSheet<T extends object>(sheet: T, confirmed: string[], now = Date.now(), rand: () => number = Math.random): T & SheetStamp {
  const confirmations = confirmed.map(confirmationText).filter(Boolean);
  return { ...sheet, generatedAt: now, seed: Math.floor(rand() * 2 ** 32), ...(confirmations.length ? { confirmations } : {}) };
}

interface Numbered {
  generatedAt?: unknown;
  seed?: unknown;
  patient?: { cycleNumber?: unknown; treatmentDate?: unknown; nextCycleDate?: unknown };
}
/**
 * Numărul fișei, 6 cifre. Ciclul și datele se pot schimba și după generare (pasul 5): fișa cu alte date are alt număr,
 * iar aceeași fișă tipărită de două ori are același număr. Gol la fișele generate cu o versiune mai veche.
 */
export function sheetNumber(t: Numbered | null | undefined): string {
  if (!t || typeof t.seed !== "number") return "";
  const text = [t.seed, t.generatedAt, Number(t.patient?.cycleNumber) || 1, t.patient?.treatmentDate ?? "", t.patient?.nextCycleDate ?? ""].join("|");
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return String(100000 + (h % 900000));
}

/** „04.12.2026, 09:00:04”; gol când ora generării nu se știe. */
export function generatedText(at: unknown): string {
  return typeof at === "number" && at > 0 ? new Date(at).toLocaleString("ro-RO") : "";
}
