// Regimen catalog for the scheduler: cycle interval, treatment type, recommended analyses, and the
// protocol label stored in appointments ("prot"). The label format is a data-compatibility key.
import { TREATMENT_CATALOG as T } from "./data";
import type { CancerType, Regimen } from "./types";

/** Numărul de cicluri de afișat; 999 înseamnă „fără număr fix” și nu se arată (decizia medicului, 28.12.2026). */
export const shownCycles = (cycles: unknown): string => (!cycles || Number(cycles) >= 999 ? "" : String(cycles));

/** Days between cycles, from cycleLength or parsed from the schedule text; 0 when unknown. */
export function cycleIntervalDays(r: Pick<Regimen, "cycleLength" | "schedule">): number {
  if (r.cycleLength) return r.cycleLength;
  const e = String(r.schedule || "").toLowerCase();
  let n: RegExpMatchArray | null;
  if ((n = e.match(/q\s?(\d+)\s?d/))) return +n[1];
  if ((n = e.match(/q\s?(\d+)\s?w/))) return +n[1] * 7;
  if ((n = e.match(/every\s+(\d+)\s+days/))) return +n[1];
  if ((n = e.match(/every\s+(\d+)\s+weeks/))) return +n[1] * 7;
  if ((n = e.match(/(\d+)-day cycle/))) return +n[1];
  if ((n = e.match(/(\d+)\s*days?\s*on\W+(\d+)\s*days?\s*off/))) return +n[1] + +n[2];
  if ((n = e.match(/(\d+)\s*weeks?\s*on\W+(\d+)\s*weeks?\s*off/))) return (+n[1] + +n[2]) * 7;
  return /^weekly|weekly/.test(e) && !/continuous|daily/.test(e) ? 7 : 0;
}

export interface CatalogEntry {
  id: string;
  n: string; // regimen name
  s: string; // subtype (or cancer type name)
  ca: string; // category
  ln: string; // line of therapy
  sc: string; // schedule
  iv: number; // interval in days (0 = unknown)
  cy: string; // number of cycles
  tr: string; // treatment type
  an: string[]; // recommended analyses
  l: string; // protocol label (unique)
  o?: string; // eticheta de dinainte, când diferă (programările salvate cu ea rămân recunoscute)
  ph?: { f: number; t?: number; iv: number }[]; // fazele cu ritm diferit (întreținere la 28/42 de zile)
  h?: 1; // schemă ascunsă (dublură): nu se propune, dar rămâne recunoscută
}

/** Intervalul fiecărei faze, doar când nu sunt toate la fel. */
function phaseIntervals(r: Regimen): Pick<CatalogEntry, "ph"> {
  const ph = (r.phases || []).map((p) => ({
    f: p.fromCycle || 1,
    ...(p.toCycle !== undefined ? { t: p.toCycle } : {}),
    iv: (p.cycleLength || p.schedule ? cycleIntervalDays({ cycleLength: p.cycleLength, schedule: p.schedule }) : 0) || cycleIntervalDays(r),
  }));
  return new Set(ph.map((x) => x.iv)).size > 1 ? { ph } : {};
}
/** Faza unui ciclu în catalog (după ultima, ultima), sau undefined la schemele cu un singur ritm. */
export const catalogPhase = (e: Pick<CatalogEntry, "ph"> | undefined | null, cycle: number) =>
  e?.ph && (e.ph.find((p) => cycle >= p.f && (p.t === undefined || cycle <= p.t)) ?? e.ph[e.ph.length - 1]);

const re = (s: string) => new RegExp(s, "i");

/** Builds the catalog sent to the scheduler (window.__CAT__). */
export function buildCatalog(types: CancerType[]): CatalogEntry[] {
  const immuno = re(T.immunotherapyPattern);
  const her2Drug = re(T.her2DrugPattern);
  const her2Ab = re(T.her2AntibodyPattern);
  const anthra = re(T.anthracyclinePattern);
  const all: { r: Regimen; ct: string }[] = [];
  types.forEach((a) => (a.regimens || []).forEach((r) => all.push({ r, ct: a.name })));
  const count: Record<string, number> = {};
  const out: (CatalogEntry & { k?: string })[] = [];
  all.forEach(({ r, ct }) => {
    const drugs = (r.drugs || []).map((b) => ({ n: b.name, cl: (b.drugClass as string) || "" }));
    const names = drugs.map((b) => b.n).join(" | ");
    const isImmuno = drugs.some((b) => b.cl === "immunotherapy") || immuno.test(names);
    const isHer2 = her2Drug.test(names) && her2Ab.test(names);
    let tr = "Chimioterapie";
    if (isImmuno) tr = "Imunoterapie";
    else if (isHer2) tr = "Anti-HER2";
    else if (drugs.some((b) => b.cl === "chemotherapy")) tr = "Chimioterapie";
    else if (drugs.length && drugs.every((b) => b.cl === "hormone")) tr = "Hormonoterapie";
    else if (drugs.length && drugs.every((b) => b.cl === "targeted" || b.cl === "hormone")) tr = "Terapie țintită";
    const an: string[] = [];
    if (isImmuno) an.push(...T.immunoAnalyses);
    if (isHer2 || anthra.test(names)) an.push("Ecocardiografie/FEVS");
    if (/cisplatin/i.test(names)) an.push("Mg/K/PO4");
    const s = (r.subtype as string) || ct;
    (T.markersBySubtype[s] || []).forEach((b) => an.push(b));
    const x: CatalogEntry & { k?: string } = {
      id: r.id,
      n: r.name,
      s,
      ca: (r.category as string) || "",
      ln: (r.lineOfTherapy as string) || "",
      sc: r.schedule || "",
      iv: cycleIntervalDays(r),
      cy: r.cycles == null ? "" : String(r.cycles),
      tr,
      an,
      l: "",
      ...(r.hidden ? { h: 1 as const } : {}),
      ...phaseIntervals(r),
    };
    const k = x.n + "|" + x.s;
    // o dublură ascunsă nu mai adaugă stadiul și linia la numele celei rămase (30.12.2026)
    if (!r.hidden) count[k] = (count[k] || 0) + 1;
    x.k = k;
    out.push(x);
  });
  out.forEach((a) => {
    let s = a.n + " [" + a.s + "]";
    if (count[a.k as string] > 1 || a.h) s += " (" + [a.ca, a.ln].filter(Boolean).join(", ") + ")";
    a.l = s;
    delete a.k;
  });
  // eticheta de dinainte de 30.12.2026: numele cu stadiu și, la dubluri (și ascunse), categoria și linia
  const former = all.map(({ r, ct }) => ({ k: ((r.formerName as string) || r.name) + "|" + ((r.subtype as string) || ct), n: (r.formerName as string) || r.name }));
  const formerCount: Record<string, number> = {};
  former.forEach((x) => (formerCount[x.k] = (formerCount[x.k] || 0) + 1));
  const formerLabels = out.map((a, i) => former[i].n + " [" + a.s + "]" + (formerCount[former[i].k] > 1 ? " (" + [a.ca, a.ln].filter(Boolean).join(", ") + ")" : ""));
  const labels: Record<string, number> = {};
  out.forEach((a) => (labels[a.l] = (labels[a.l] || 0) + 1));
  out.forEach((a) => {
    if (labels[a.l] > 1) a.l += " #" + a.id;
  });
  formerLabels.forEach((l, i) => {
    const full = formerLabels.filter((x) => x === l).length > 1 ? l + " #" + out[i].id : l;
    if (full !== out[i].l) out[i].o = full;
  });
  return out;
}
