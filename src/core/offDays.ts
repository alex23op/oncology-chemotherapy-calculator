// Zilele de administrare de după ziua 1 care cad în weekend sau de sărbătoare legală (decizia
// medicului, 23.12.2026: „dacă ziua 2 pică în weekend, de dat avertizare”). Doar avertisment: data
// ciclului și zilele rămân cele teoretice, medicul hotărăște.
import { drugDisplayName } from "./data";
import { addDays, dmy, holiday, isIsoDay, weekend } from "./appointments";
import type { Drug } from "./types";

type DayDrug = Pick<Drug, "name" | "day" | "route"> & { extraDays?: number[]; administrationDuration?: string };

/** Zilele în care se vine la administrare: „Days 1-3” → 1, 2, 3. Fără medicația orală și fără pompa de 46–48 h. */
export function visitDaysOf(d: DayDrug): number[] {
  if (/^\s*(po|p\.o\.|oral)/i.test(String(d.route || ""))) return [];
  const out = new Set<number>(d.extraDays || []);
  const m = /^\s*(?:days?|zilele|ziua)?\s*(\d[\d\s,–-]*)/i.exec(String(d.day || ""));
  const pump = /infuzor|elastomeric/i.test(String(d.administrationDuration || ""));
  for (const part of (m?.[1] || "").split(",")) {
    const [a, b] = part.split(/[-–]/).map((x) => parseInt(x, 10));
    if (!(a >= 1)) continue;
    out.add(a);
    if (b > a && b - a < 7 && !pump) for (let i = a + 1; i <= b; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

const NAMES = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"];

export interface OffDay {
  day: number;
  date: string;
  why: string;
  drugs: string[];
}
export function offDays(drugs: DayDrug[] | undefined, treatmentDate: string): OffDay[] {
  if (!isIsoDay(treatmentDate)) return [];
  const by = new Map<number, string[]>();
  for (const d of drugs || [])
    for (const n of visitDaysOf(d)) {
      if (n < 2) continue;
      const name = drugDisplayName(d.name);
      const l = by.get(n) || by.set(n, []).get(n)!;
      if (!l.includes(name)) l.push(name);
    }
  const out: OffDay[] = [];
  for (const [day, names] of [...by].sort((a, b) => a[0] - b[0])) {
    const date = addDays(treatmentDate, day - 1);
    const h = holiday(date);
    if (h || weekend(date)) out.push({ day, date, why: h ? `sărbătoare legală: ${h}` : NAMES[new Date(date + "T00:00:00").getDay()], drugs: names });
  }
  return out;
}
export const offDayText = (x: OffDay): string => `Ziua ${x.day}: ${dmy(x.date)} (${x.why}) – ${x.drugs.join(", ")}`;
