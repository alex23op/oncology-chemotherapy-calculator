// Fișa de tratament (pasul 6): textul afișat pe fișa tipărită și în Word, din datele fișei
// generate la „Calcul doze”. Fișa tipărită și Word-ul folosesc același model, ca să nu difere.
// Formatarea e cea din versiunea actuală (oncologie.html: _s, vT, bT, wT, Ji, xT, nm, CT, i7),
// plus diferențele decise: numele medicamentelor în română (O16), textele clinice traduse
// (ziua, durata) și fișele separate ale zilelor 8/15 (05.12.2026).
import { shownCycles } from "./catalog";
import { adminDays, basisUnit, dayDoseText, doseTotal, pumpDuration, type DoseTotal } from "./doseBasis";
import { iuText, num } from "./format";
import handlingJson from "./data/drug-handling.json";
import { generatedText, sheetNumber } from "./sheetStamp";
import { premedDoseText, type PremedPatient } from "./premedDose";
import { GFR_CAP, hasNoDoseCheck } from "./dose";
import { phaseLine } from "./phases";
import { clinicalText, drugDisplayName } from "./data";
import { addDays } from "./proposal";
import { foldDiacritics } from "./text";

/** Suprafața folosită la doze; cu plafonul activ, și cea calculată: „2 m² (plafon 2 m²; calculată 2.33 m²)”. */
export const bsaText = (used: unknown, calculated?: unknown): string =>
  used ? `${num(used, 2)} m²${Number(calculated) > Number(used) ? ` (plafon 2 m²; calculată ${num(calculated, 2)} m²)` : ""}` : "";

/** Data în format românesc (zz.ll.aaaa); textul nerecunoscut rămâne neschimbat. */
export function formatDate(v: unknown): string {
  if (!v) return "";
  const t = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00`) : new Date(t);
  return isNaN(d.getTime()) ? t : d.toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Cratima dintre cifre devine linie scurtă (–), ca pe fișa actuală. */
const enDash = (s: string) => s.replace(/(\d)\s*-\s*(\d)/g, "$1–$2");

/** Ziua administrării: traducerea verificată, altfel regula fișei actuale („Days 1-3” → „Zilele 1–3”). */
export function dayText(v: unknown): string {
  const t = String(v ?? "");
  if (!t) return "";
  const tr = clinicalText("days", t);
  if (tr !== t) return enDash(tr);
  const m = t.match(/^\s*Days?\s+(.+?)\s*$/i);
  if (!m) return t;
  const n = m[1].replace(/\s*-\s*/g, "–");
  return /[–,]/.test(n) ? `Zilele ${n}` : `Ziua ${n}`;
}

/** Durata administrării: traducerea verificată, altfel regula fișei actuale. */
export function durationText(v: unknown): string {
  const t = String(v ?? "");
  if (!t) return "";
  const tr = clinicalText("durations", t);
  if (tr !== t) return enDash(tr);
  return t
    .replace(/(\d)\s*-\s*(\d)/g, "$1–$2")
    .replace(/\bminutes?\b/gi, "min")
    .replace(/\bhours?\b/gi, "h")
    .replace(/\bfirst infusion\b/gi, "prima perfuzie")
    .replace(/\bthen\b/gi, "apoi");
}

const NOTE_TEXT: Record<string, string> = { "continuous infusion": "Perfuzie continuă", bolus: "Bolus" };
const noteText = (v: unknown) => (v ? (NOTE_TEXT[String(v).trim().toLowerCase()] ?? clinicalText("drugNotes", String(v))) : "");

/**
 * Unitățile pe fișă, în română (etapa 6): „units” → „unități”, „/day” → „/zi”. Dozele bleomicinei se scriu în UI,
 * cu tot cu număr: `schemeDoseText` și `doseText` (format.ts).
 */
export function unitText(u: unknown): string {
  const t = String(u ?? "");
  return t === "units" ? "unități" : t.replace(/\/day$/, "/zi");
}

/** Numărul cu `digits` zecimale; gol dacă nu e număr. */
export function fixed(v: unknown, digits = 0): string {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return isNaN(n) ? "" : n.toFixed(digits);
}

export function sexText(v: unknown): string {
  const e = String(v ?? "").trim().toLowerCase();
  if (["male", "m", "masculin"].includes(e)) return "Masculin";
  if (["female", "f", "feminin"].includes(e)) return "Feminin";
  return String(v ?? "");
}

/** Solventul: NaCl 0,9% / Glucoză 5% în forma fișei actuale. */
export function solventText(v: unknown): string {
  const e = String(v ?? "").trim();
  if (/^(no-solvent|no solvent|none)$/i.test(e)) return "fără solvent";
  const m = e.match(/^(.*?)[\s,]*(\d+)\s*ml$/i);
  const r = (m ? m[1] : e)
    .trim()
    .toLowerCase()
    .replace(/^solu[tț]ie\s+/, "")
    .replace(/\s+/g, " ");
  const vol = m ? ` ${m[2]} mL` : "";
  if (/^(ns|normal saline( 0[.,]9%)?|nacl 0[.,]9%|sodium chloride 0[.,]9%|ser fiziologic( 0[.,]9%)?)$/.test(r)) return `NaCl 0,9%${vol}`;
  if (/^(d5w|dextrose 5%|glucose 5%|gluco(z|s)[aă] 5%)$/.test(r)) return `Glucoză 5%${vol}`;
  return e;
}

/** Solventul cu volumul: „Glucoză 5% 500 mL”; volum neales: „Glucoză 5% ___ mL” (29.12.2026). */
export function solventCell(d: { solvent?: unknown; volume?: unknown; volumePending?: unknown }): string {
  return `${solventText(d.solvent)}${d.volume ? ` ${d.volume} mL` : d.volumePending ? " ___ mL" : ""}`.trim();
}

/** Momentul premedicației („30 minutes before chemotherapy” → „30 min înainte de chimioterapie”). */
export function timingText(v: unknown): string {
  return v
    ? String(v)
        .replace(/(\d+)\s*minutes?\s+before\s+chemotherapy/gi, "$1 min înainte de chimioterapie")
        .replace(/(\d+)\s*hours?\s+before\s+chemotherapy/gi, "$1 h înainte de chimioterapie")
        .replace(/(\d+)\s*minutes?\s+after\s+chemotherapy/gi, "$1 min după chimioterapie")
        .replace(/\bbefore chemotherapy\b/gi, "înainte de chimioterapie")
        .replace(/\bafter chemotherapy\b/gi, "după chimioterapie")
    : "";
}

/** Numele pacientului: „Nume Prenume” din câmpurile separate, dacă lipsește numele complet. */
function personName(first = "", last = ""): string {
  const n = String(first).trim();
  const r = String(last).trim();
  return !n && !r ? "" : n ? (r ? `${r} ${n}` : n) : r;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- fișele vechi salvate au forme diferite
type Any = Record<string, any>;

export interface PremedRow {
  kind: "group" | "med" | "note";
  text?: string;
  name?: string;
  dose?: string;
  /** al doilea rând al dozei: „2.5 fiole de 8 mg” (B-09, 01.01.2027) */
  doseNote?: string;
  route?: string;
  /** observațiile PEV-ului (o singură căsuță pe PEV; goală dacă medicul nu a scris nimic) */
  note?: string;
  /**
   * căsuța de observații a PEV-ului se întinde pe atâtea rânduri (la primul medicament al PEV-ului);
   * 0: rândul e acoperit de căsuța de mai sus (09.12.2026)
   */
  noteSpan?: number;
}
export interface DrugRow {
  nr: number;
  name: string;
  /** calea și ziua („IV · Ziua 1”) */
  sub: string;
  /** notele schemei, notele dozei, lipsa limitei */
  notes: string;
  /** îngroșat, sub nume: „NUMAI INTRAVENOS” (P-04, 01.01.2027); gol la celelalte */
  warning: string;
  /** observația scrisă de medic la „Calcul doze” (30.12.2026); goală: rândul nu apare */
  observation: string;
  schemeDose: string;
  finalDose: string;
  /** „× 4 zile = 7400 mg în pompă”, „doza totală” (B-06, 31.12.2026) */
  doseTotal?: DoseTotal;
  solvent: string;
  duration: string;
  /** zilele, fiecare cu căsuța „Adm.” și ora ei; gol = o singură căsuță (02.01.2027) */
  days: number[];
}
export interface SheetView {
  /** 1 pentru fișa principală, 8/15 pentru fișele separate */
  day: number;
  regimenName: string;
  /** rândul de sub titlu: numele schemei, iar la fișele 8/15 și ziua */
  regimenLine: string;
  cycle: string;
  cycles?: string;
  patientRows: [string, string][][];
  premeds: PremedRow[] | null;
  drugs: DrugRow[];
  /** zilele fișei, când un medicament se dă mai multe zile la rând: căsuțele premedicației și „C1 Z1–5”; altfel gol */
  days: number[];
  clinicalNotes: string;
  nextCycleDate: string;
  /** numărul fișei și ora generării; goale la fișele generate cu o versiune mai veche */
  sheetNo: string;
  generated: string;
}

function premedRows(premedications: Any | undefined, solventGroups: Any | undefined, patient: PremedPatient): PremedRow[] | null {
  const groups: Any[] = solventGroups?.groups ?? [];
  const individual: Any[] = solventGroups?.individual ?? [];
  const inGroups = new Set([...groups.flatMap((g) => (g.medications || []).map((m: Any) => m.name)), ...individual.map((m) => m.name)]);
  const p = premedications || {};
  const rest = [...(p.antiemetics || []), ...(p.infusionReactionProphylaxis || []), ...(p.gastroprotection || []), ...(p.organProtection || []), ...(p.other || [])].filter(
    (m: Any) => !inGroups.has(m.name),
  );
  if (!groups.length && !individual.length && !rest.length) return null;
  // Observațiile (decizia din 09.12.2026): o singură căsuță pe PEV, cu ce a scris medicul la PEV;
  // goală dacă nu a scris nimic. Fără observații pe fiecare medicament și fără texte implicite.
  const med = (m: Any): PremedRow => {
    const t = premedDoseText(m, patient);
    return { kind: "med", name: m.name, dose: t.main, ...(t.note ? { doseNote: t.note } : {}), route: m.route || "" };
  };
  const rows: PremedRow[] = [];
  const block = (meds: Any[], note: string) =>
    meds.forEach((m, j) => rows.push({ ...med(m), ...(j === 0 ? { note, noteSpan: meds.length } : { noteSpan: 0 }) }));
  groups.forEach((g, i) => {
    rows.push({ kind: "group", text: `PEV ${i + 1} · ${solventText(g.solvent)}` });
    const meds: Any[] = g.medications || [];
    const note = String(g.notes || "").trim();
    if (meds.length) block(meds, note);
    else if (note) rows.push({ kind: "note", text: `Observații: ${note}` });
  });
  // numai PEV-uri goale: se văd pe fișă, dar se spune că nu s-a ales nimic
  if (!individual.length && !rest.length && !groups.some((g) => (g.medications || []).length || String(g.notes || "").trim())) rows.push({ kind: "note", text: NO_PREMED });
  // premedicația din afara PEV-urilor: o căsuță comună
  const other = [...individual, ...rest];
  if (other.length) {
    if (groups.length) rows.push({ kind: "group", text: "Fără PEV" });
    block(other, "");
  }
  return rows;
}

/** Fișa fără nicio premedicație aleasă (B-10; decizia medicului, 01.01.2027). */
export const NO_PREMED = "Premedicație: NEALEASĂ";

const HANDLING = handlingJson.drugs as Record<string, { text?: string; strong?: string; source: string }>;
/** Cum se administrează i.v., sub medicament: filtru, lumină, materiale, „NUMAI INTRAVENOS” (data/drug-handling.json). */
export const drugHandling = (name: unknown, route: unknown): { text?: string; strong?: string } =>
  /^\s*IV/i.test(String(route ?? "")) && Object.prototype.hasOwnProperty.call(HANDLING, String(name)) ? HANDLING[String(name)] : {};


/** Doza din schemă; carboplatina: „AUC 5”, nu „AUC5 AUC” (30.12.2026). */
export function schemeDoseText(dosage: unknown, unit: unknown): string {
  const d = String(dosage ?? "");
  if (unit === "units" && /^\s*\d+(\.\d+)?\s*$/.test(d)) return iuText(d);
  return unit === "AUC" ? `AUC ${d.replace(/^\s*AUC\s*/i, "")}` : `${d} ${unitText(unit as string)}`;
}

/**
 * Formula Calvert, când clearance-ul trece de plafonul de 125 mL/min (B-11, 31.12.2026): cine reface calculul cu
 * clearance-ul de pe fișă vede de ce doza e mai mică. Gol, dacă plafonul nu a intervenit.
 */
export function calvertCapText(d: { unit?: unknown; dosage?: unknown }, crcl: unknown): string {
  const c = Number(crcl);
  if (d.unit !== "AUC" || !(c > GFR_CAP)) return "";
  return `${schemeDoseText(d.dosage, "AUC")} × (${GFR_CAP} + 25); clearance ${num(c, c < GFR_CAP + 0.5 ? 1 : 0)}, plafonat la ${GFR_CAP} mL/min`;
}

function drugRows(list: Any[], crcl?: unknown): DrugRow[] {
  return (list || []).map((n, i) => {
    const total = doseTotal(n, n.finalDose, n.solvent);
    return {
    nr: i + 1,
    name: drugDisplayName(String(n.name ?? "")),
    sub: [n.route, dayText(n.day)].filter(Boolean).join(" · "),
    notes: [noteText(n.notes), drugHandling(n.name, n.route).text, calvertCapText(n, crcl), n.adjustmentNotes, hasNoDoseCheck(n.name, n.maxDoseMg) ? "fără verificare de doză maximă în aplicație" : ""].filter(Boolean).join(" · "),
    warning: drugHandling(n.name, n.route).strong || "",
    observation: String(n.observation ?? "").trim(),
    schemeDose: schemeDoseText(n.dosage, basisUnit(n)),
    finalDose: dayDoseText(n, n.finalDose),
    ...(total ? { doseTotal: total } : {}),
    solvent: solventCell(n) || "–",
    duration: pumpDuration(durationText(n.administrationDuration), n, n.solvent) || "–",
    days: adminDays(n, n.solvent),
    };
  });
}

/** Zilele unei fișe: de la ziua ei până la ultima zi cu căsuță; gol, dacă fișa are o singură zi. */
function sheetDays(day: number, drugs: DrugRow[]): number[] {
  const last = Math.max(day, ...drugs.flatMap((d) => d.days));
  return last > day ? Array.from({ length: last - day + 1 }, (_, i) => day + i) : [];
}

function patientRows(t: Any, treatmentDate: unknown): [string, string][][] {
  const ageSex = [t.age ? `${t.age} ani` : "", sexText(t.sex)].filter(Boolean).join(" · ");
  const wh = [t.weight ? `${fixed(t.weight, 1).replace(/\.0$/, "")} kg` : "", t.height ? `${fixed(t.height)} cm` : ""].filter(Boolean).join(" · ");
  return [
    [
      ["Pacient", t.fullName || personName(t.firstName, t.lastName)],
      ["Nr. F.O.", t.foNumber || ""],
    ],
    [
      ["CNP", t.cnp || ""],
      ["Diagnostic", t.diagnosis || ""],
    ],
    // un rând întreg; gol, rămâne linia de completat de mână (decizia medicului, 02.01.2027)
    [["Alergii", t.allergies || ""]],
    [
      ["Vârstă · sex", ageSex],
      ["Greutate · înălțime", wh],
    ],
    [
      ["Suprafață corporală", bsaText(t.bsa, t.calculatedBsa)],
      ["Clearance creatinină", t.creatinineClearance ? `${fixed(t.creatinineClearance)} mL/min` : ""],
    ],
    [
      ["Data tratamentului", formatDate(treatmentDate)],
      ["Următorul ciclu", formatDate(t.nextCycleDate)],
    ],
  ];
}

/**
 * Fișele de tipărit: fișa zilei 1, apoi câte o fișă pentru fiecare zi 8/15 (pagini separate).
 * La zilele 8/15, data tratamentului e ziua respectivă a ciclului.
 */
export function sheetViews(td: Any): SheetView[] {
  const p: Any = td?.patient || {};
  const reg: Any = td?.regimen || {};
  const base = {
    regimenName: String(reg.name ?? ""),
    cycle: String(p.cycleNumber ?? ""),
    cycles: shownCycles(reg.cycles) || undefined,
    clinicalNotes: String(td?.clinicalNotes || ""),
    nextCycleDate: p.nextCycleDate ? formatDate(p.nextCycleDate) : "",
    sheetNo: String(td?.sheetNo ?? sheetNumber(td)),
    generated: generatedText(td?.generatedAt),
  };
  // faza schemei (release 2): „AC-T (Neoadjuvant) · Faza 2 din 2: Paclitaxel (ciclurile 5–8)”
  const ph = phaseLine(reg.phase);
  const line = ph ? `${base.regimenName} · ${ph}` : base.regimenName;
  const mainDrugs = drugRows(td?.calculatedDrugs || [], p.creatinineClearance);
  const main: SheetView = {
    ...base,
    day: 1,
    regimenLine: line,
    patientRows: patientRows(p, p.treatmentDate),
    premeds: premedRows(td?.premedications, td?.solventGroups, p),
    drugs: mainDrugs,
    days: sheetDays(1, mainDrugs),
  };
  const extra = (Array.isArray(td?.extraSheets) ? td.extraSheets : []).map(
    (x: Any): SheetView => {
      const drugs = drugRows(x.calculatedDrugs || [], p.creatinineClearance);
      return {
      ...base,
      day: Number(x.day),
      regimenLine: `${line} · Ziua ${x.day}`,
      // data vizitei propuse în programator, dacă diferă de ziua teoretică (sâmbătă → luni; auditul 2)
      patientRows: patientRows(p, /^\d{4}-\d{2}-\d{2}$/.test(String(x.visitDate || "")) ? x.visitDate : /^\d{4}-\d{2}-\d{2}$/.test(String(p.treatmentDate || "")) ? addDays(p.treatmentDate, Number(x.day) - 1) : ""),
      premeds: premedRows(x.premedications, x.solventGroups, p),
      drugs,
      days: sheetDays(Number(x.day), drugs),
      };
    },
  );
  return [main, ...extra];
}

/** Ciclul și ziua fișei, pe fiecare pagină: „C1 Z8”, „C1 Z1–5” (decizia medicului, 02.01.2027). */
export const cycleDay = (v: SheetView): string =>
  [v.cycle && `C${v.cycle}`, `Z${v.days.length ? `${v.days[0]}–${v.days[v.days.length - 1]}` : v.day}`].filter(Boolean).join("\u00a0");

/**
 * Datele care apar pe fiecare pagină a fișei (B-04; decizia medicului, 31.12.2026):
 * `who`: pacientul, CNP-ul și F.O.; `what`: schema, ciclul, ziua și data tratamentului.
 */
export function pageIdentity(v: SheetView): { who: string; what: string } {
  const val = (label: string) => v.patientRows.flat().find(([l]) => l === label)?.[1] || "";
  const cnp = val("CNP"), fo = val("Nr. F.O."), date = val("Data tratamentului");
  return {
    who: [val("Pacient"), cnp && `CNP ${cnp}`, fo && `F.O. ${fo}`].filter(Boolean).join(" · "),
    // „· Ziua 8” din titlul fișei nu se repetă lângă „C1 Z8”
    what: [v.regimenLine.replace(/ · Ziua \d+$/, ""), cycleDay(v), date].filter(Boolean).join(" · "),
  };
}

/** Subsolul fiecărei pagini, înainte de „pagina 1 din 2”: pacientul, ciclul, ziua și numărul fișei. */
export const pageFoot = (v: SheetView): string => [pageIdentity(v).who, cycleDay(v), v.sheetNo && `Fișa\u00a0nr.\u00a0${v.sheetNo}`].filter(Boolean).join(" · ");

/** Numele fișierului Word, ca acum. */
export function docxFileName(td: Any, today: string): string {
  return `fisa-tratament-${td.patient.cnp}-${foldDiacritics(td.regimen.name).replace(/[^a-z0-9]+/g, "-")}-ciclul${td.patient.cycleNumber}-${today}.docx`;
}

/** Rândul de jos al fișei tipărite (prima linie). */
export function footerLine(v: SheetView): string {
  return `${v.generated ? `Generat ${v.generated} · ` : ""}${v.regimenName} · Ciclul ${v.cycle}${v.day > 1 ? ` · Ziua ${v.day}` : ""}${v.nextCycleDate ? ` · Următorul ciclu ${v.nextCycleDate}` : ""}`;
}
export const FOOTER_ALPHA = "Document generat automat de o versiune alpha; necesită verificare clinică înainte de administrare.";
/** Numai în Word, pe fiecare pagină (P-09). */
export const WORD_EDITABLE = "Document editabil: verificați cu fișa din aplicație.";
export const FOOTER_LIMITS = "Aplicația nu verifică: funcția hepatică, interacțiunile, contraindicațiile după biomarkeri, doza maximă pentru medicamentele fără limită.";
