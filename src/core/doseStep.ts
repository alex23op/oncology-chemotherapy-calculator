// Logica pasului „Calcul doze”, fără interfață: BSA-ul efectiv, cheile care leagă dozele salvate
// de pacient și de datele de intrare, modificarea unei linii, proiecția dozelor cumulative și
// verificările plus datele pentru generarea fișei de tratament.
import { renalBand } from "./renal";
import { cumulativeFor, cumulativeKey, isLiposomalAnthra, type CumulativeContext } from "./cumulative";
import { CUMULATIVE_DRUGS } from "./data";
import { finalDoseAlert, sheetNote } from "./dose";
import { administrationsPerCycle } from "./text";
import { cnpMessage, creatinineMgDl, patientIdentity, validateCnp, validatePatientSafe, weightKg } from "./patient";
import { dayDoseText } from "./doseBasis";
import { amountText, doseEdited, doseText, roundDose, ROUNDING_STEP_MG } from "./format";
import { premedMissing, type PremedItemDose } from "./premedDose";
import { formatDate, schemeDoseText } from "./sheetView";
import { NO_SOLVENT_ROUTE, lineSolvent, needsSolvent, solventIssue } from "./solvent";
import type { DrugCalculation, Regimen } from "./types";

/** BSA-ul folosit la doze: limitat la 2 m² când limita e activă. */
export const effectiveBsa = (bsa: number, capEnabled?: boolean): number => (capEnabled ? Math.min(bsa, 2) : bsa);

/** Dozele salvate aparțin unui pacient, unei scheme și unui ciclu (C1). */
/** Id-ul schemei pentru dozele salvate: cu faza, dacă schema are faze (release 2). */
export function regimenWorkId(r: { id?: string; phase?: { id: string } } | null | undefined): string | undefined {
  return r?.id && r.phase ? `${r.id}#${r.phase.id}` : r?.id;
}

/**
 * Dozele salvate se potrivesc cu schema curentă: aceeași cheie sau, pentru o sesiune salvată înainte
 * de faze (release 2, cheia fără fază), aceleași medicamente pe aceleași poziții (AC-T, faza 1:
 * doxorubicina și ciclofosfamida rămân; faza 2, paclitaxel, nu).
 */
export function storedWorkFor<W extends { key?: string; saved?: { drug?: { name?: string } }[] | null }>(
  w: W | null | undefined,
  key: string,
  legacyKey: string,
  drugNames: string[],
): W | undefined {
  if (!w) return undefined;
  if (w.key === key) return w;
  if (legacyKey === key || w.key !== legacyKey) return undefined;
  const saved = w.saved || [];
  // doar liniile fazei (paclitaxelul din faza 2 nu rămâne în faza 1)
  return saved.length >= drugNames.length && drugNames.every((n, i) => saved[i]?.drug?.name === n) ? { ...w, saved: saved.slice(0, drugNames.length) } : undefined;
}

export function doseWorkKey(patient: { cnp?: string; fullName?: string; cycleNumber?: number | string } | null | undefined, regimenId: string | undefined): string {
  const cycle = (patient && patient.cycleNumber) || 1;
  return `${patientIdentity(patient)}|${regimenId ?? ""}|${cycle}`;
}

export { NO_SOLVENT_ROUTE };

/**
 * Solventul și volumul de pe fișă (29.12.2026): alegerea medicului sau cele ale schemei. `volumePending`: volum
 * neales, pe fișă „___ mL”. `solventChosen`: ales de medic, deci propus la ciclul următor.
 */
function sheetSolvent(q: DrugCalculation): { solvent: string; volume?: number; volumePending?: true; solventChosen?: true } {
  if (!needsSolvent(q.drug)) return { solvent: "", volume: undefined };
  const s = lineSolvent(q as Parameters<typeof lineSolvent>[0]);
  return { solvent: s.value, volume: s.volume, ...(s.pending ? { volumePending: true as const } : {}), ...(q.solventChoice || q.volumeChosen ? { solventChosen: true as const } : {}) };
}

/** JSON cu cheile sortate, pentru comparații care nu depind de ordinea câmpurilor. */
export const stableJson = (x: unknown): string =>
  JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

/** Observațiile scrise la „Calcul doze” (30.12.2026), fără cele goale: la medicamente și cea generală. */
export function writtenNotes(w: { notes?: Record<string, string>; sheetNote?: string } | null | undefined): { notes?: Record<string, string>; sheetNote?: string } {
  const notes = Object.fromEntries(Object.entries(w?.notes || {}).map(([k, v]) => [k, String(v ?? "").trim()]).filter(([, v]) => v));
  const sheetNote = String(w?.sheetNote ?? "").trim();
  return { ...(Object.keys(notes).length ? { notes } : {}), ...(sheetNote ? { sheetNote } : {}) };
}

/**
 * Auditul extern C2 (13.12.2026): amprenta datelor din care s-a generat fișa – datele pacientului
 * folosite la doze (aceleași ca la „Calcul doze”) și dozele de la pasul 4 (alegerile, dozele
 * salvate, volumele, „Nu se administrează”), cu cheia lor (pacient, schemă, ciclu). Vezi
 * sheetBasisChanged. Auditul 2 (N5): și numele, CNP-ul, F.O. și premedicația, care apar pe fișă.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sheetBasis(pd: any, work: any, support?: any): string {
  const bsa = effectiveBsa(Number(pd?.bsa) || 0, pd?.bsaCapEnabled);
  const weight = pd ? weightKg(parseFloat(pd.weight), pd.weightUnit) : 0;
  const w = work || {};
  return stableJson({
    inputs: doseInputsKey(bsa, weight, parseFloat(pd?.age || "0"), pd?.creatinineClearance || 0),
    creatinine: creatinineMgDl(pd?.creatinine, pd?.creatinineUnit) || 0,
    who: [String(pd?.fullName ?? "").trim(), String(pd?.cnp ?? "").trim(), String(pd?.foNumber ?? "").trim(), ...(String(pd?.diagnosis ?? "").trim() ? [String(pd.diagnosis).trim()] : []), ...(String(pd?.allergies ?? "").trim() ? [`Alergii: ${String(pd.allergies).trim()}`] : [])],
    ...(support
      ? {
          support: {
            a: support.selectedAntiemetics || [],
            p: support.selectedPremedications || [],
            g: support.groupedPremedications || { groups: [], individual: [] },
            d: Object.fromEntries(Object.entries(support.extraDays || {}).map(([k, v]) => [k, { a: (v as { selectedAntiemetics?: unknown })?.selectedAntiemetics || [], g: (v as { groupedPremedications?: unknown })?.groupedPremedications || null }])),
          },
        }
      : {}),
    key: w.key ?? null,
    work: { choices: w.choices || {}, saved: w.saved ?? null, volumes: w.volumes || {}, omitted: w.omitted || {}, ...(w.solvents && Object.keys(w.solvents).length ? { solvents: w.solvents } : {}), ...writtenNotes(w) },
  });
}

/**
 * Fișa generată cu amprenta `atGeneration` nu mai e valabilă: s-au schimbat datele pacientului
 * sau dozele pasului 4. După schimbarea ciclului (altă cheie), pasul 4 doar redeschis nu contează
 * (schimbarea ciclului are regula ei, O17), dar dozele alese sau salvate pentru noul ciclu da.
 */
export function sheetBasisChanged(atGeneration: string | null | undefined, now: string): boolean {
  if (!atGeneration) return false;
  try {
    const a = JSON.parse(atGeneration);
    const b = JSON.parse(now);
    if (a.inputs !== b.inputs || a.creatinine !== b.creatinine) return true;
    if ((a.who && stableJson(a.who) !== stableJson(b.who)) || (a.support && b.support && stableJson(a.support) !== stableJson(b.support))) return true;
    if (a.key === b.key) return stableJson(a.work) !== stableJson(b.work);
    // altă cheie (de obicei alt ciclu): pasul 4 doar redeschis, fără nimic ales sau salvat, nu
    // schimbă fișa; dozele alese sau salvate pentru noul ciclu trebuie să fie aceleași
    const w = b.work || {};
    // solventul și volumul rămân la schimbarea ciclului (29.12.2026): aceleași alegeri nu schimbă fișa
    const kept = (k: "volumes" | "solvents") => !Object.keys(w[k] || {}).length || stableJson(w[k]) === stableJson(a.work?.[k] || {});
    const empty = !Object.keys(w.choices || {}).length && w.saved == null && kept("volumes") && kept("solvents") && !Object.keys(w.omitted || {}).length &&
      // observațiile rămân și ele la schimbarea ciclului; modificate după generare, cer fișă nouă
      stableJson(writtenNotes(w)) === stableJson(writtenNotes(a.work));
    return !empty && stableJson(a.work) !== stableJson(b.work);
  } catch {
    return false;
  }
}

/**
 * O reducere (pct > 0) sau o majorare (pct < 0) și rândul din schemă pe care a fost făcută. Numele nu ajunge:
 * 5-FU are două rânduri la FOLFOX, bolus și perfuzie (auditul din 30.12.2026, B-01).
 */
export interface CarriedEdit {
  name: string;
  pct: number;
  dosage?: string;
  unit?: string;
  day?: string;
}
/** Modificările făcute la alt număr de ciclu, care se pot aplica și la ciclul curent. */
export interface CarriedEdits {
  cycle: string;
  /** modificările dozelor din ziua 1 */
  edits: CarriedEdit[];
  /** după „Aplică”: modificările al căror rând nu s-a găsit sigur; medicul le face de mână */
  left?: CarriedEdit[];
  /** marcajele „Nu se administrează” puse de medic (cheile din pasul 4) */
  omitted: Record<string, boolean>;
  /** doze din zilele 8/15 modificate: nu se copiază, doar se semnalează */
  extraDays: string[];
}
/**
 * Auditul 2 (N11): dozele se țin pe ciclu, dar numărul ciclului se cere după doze. Când se schimbă
 * doar ciclul (același pacient, aceeași schemă și fază), modificările făcute la ciclul vechi se
 * propun la cel nou; medicul le aplică sau nu.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function carriedEdits(work: any, workKey: string): CarriedEdits | null {
  const from = String(work?.key ?? "");
  const cut = (k: string) => k.slice(0, k.lastIndexOf("|"));
  if (!from || from === workKey || cut(from) !== cut(workKey)) return null;
  const saved: DrugCalculation[] = Array.isArray(work.saved) ? work.saved : [];
  const edits = saved.filter((q) => q?.drug?.name && Math.abs(Number(q.reductionPercentage) || 0) >= 0.1).map((q) => ({
    name: q.drug.name,
    pct: Number(q.reductionPercentage),
    dosage: String(q.drug.dosage),
    unit: q.drug.unit,
    day: q.drug.day,
  }));
  const extraDays = saved.flatMap((q) =>
    (q?.extraAdministrations || []).filter((x) => x.calculatedDose !== undefined && doseEdited(x.finalDose, x.calculatedDose)).map((x) => `${q.drug.name}|${x.day}`),
  );
  // doar „Nu se administrează”; un medicament activat în afara ciclului lui nu se propune la altul
  const omitted: Record<string, boolean> = Object.fromEntries(Object.entries((work.omitted || {}) as Record<string, boolean>).filter(([, v]) => v));
  if (!edits.length && !extraDays.length && !Object.keys(omitted).length) return null;
  return { cycle: from.slice(from.lastIndexOf("|") + 1), edits, omitted, extraDays };
}

/**
 * Aplică modificările de la alt ciclu, fiecare pe rândul ei: același medicament, aceeași doză din schemă, aceeași zi.
 * Dacă rândul nu se găsește sigur (altă doză la ciclul nou, doză încă nealeasă, date salvate de o versiune mai veche),
 * modificarea NU se aplică și se întoarce în `left`.
 */
export function applyCarriedEdits(lines: DrugCalculation[], edits: CarriedEdit[]): { lines: DrugCalculation[]; left: CarriedEdit[] } {
  let out = lines;
  const left: CarriedEdit[] = [];
  for (const e of edits) {
    const hits = lines.flatMap((q, k) =>
      !q.pendingChoice && q.drug.name === e.name && String(q.drug.dosage) === e.dosage && q.drug.unit === e.unit && q.drug.day === e.day ? [k] : [],
    );
    if (hits.length === 1) out = applyDoseEdit(out, hits[0], "reductionPercentage", String(e.pct)).lines;
    else left.push(e);
  }
  return { lines: out, left };
}

/**
 * Ce rămâne când se schimbă doar numărul ciclului (același pacient, aceeași schemă și fază): solventul și
 * volumul alese (29.12.2026) și observațiile scrise (30.12.2026). După o fișă tipărită sau exportată
 * (`closed`), ciclul nou pornește fără observații: nu se preiau de la o cură la alta (decizia medicului).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sameSeriesWork(work: any, workKey: string): { volumes?: Record<string, number>; solvents?: Record<string, any>; notes?: Record<string, string>; sheetNote?: string } {
  const from = String(work?.key ?? "");
  const cut = (k: string) => k.slice(0, k.lastIndexOf("|"));
  if (!from || cut(from) !== cut(workKey)) return {};
  return {
    ...(work.volumes ? { volumes: work.volumes } : {}),
    ...(work.solvents ? { solvents: work.solvents } : {}),
    ...(from !== workKey && work.closed ? {} : writtenNotes(work)),
  };
}

/** Datele din care s-au calculat dozele salvate; când se schimbă, dozele salvate sunt vechi. */
export function doseInputsKey(bsa: number, weight: unknown, age: unknown, crcl: unknown): string {
  return `${Math.round(bsa * 1e6)}|${weight}|${age}|${crcl ?? ""}`;
}

export type EditableField = "finalDose" | "reductionPercentage" | "solvent" | "notes" | "administrationDuration";

/**
 * Aplică o modificare a utilizatorului pe o linie. Doza finală modificată actualizează
 * reducerea %; reducerea % modificată recalculează doza finală. O doză finală cu peste 10% mai
 * mare decât cea calculată întoarce un avertisment (doza rămâne: decide medicul).
 * L2 (etapa 5): doza finală nu poate fi negativă, iar reducerea nu poate trece de 100%
 * (o valoare negativă rămâne majorare, ca până acum, dar nu sub -100%).
 */
export function applyDoseEdit(
  lines: DrugCalculation[],
  index: number,
  field: EditableField | string,
  value: string,
): { lines: DrugCalculation[]; increaseWarning?: string } {
  const out = [...lines];
  const V = { ...out[index] };
  let increaseWarning: string | undefined;
  if (field === "finalDose") {
    // nici valori absurde (de exemplu 1e300, pe care câmpul numeric le lasă să treacă)
    const q = Math.min(1e6, Math.max(0, parseFloat(value) || 0));
    V.finalDose = q;
    // doza calculată, doar rotunjită, nu e o modificare
    if (V.calculatedDose > 0) V.reductionPercentage = doseEdited(q, V.calculatedDose) ? Math.round((1 - q / V.calculatedDose) * 100 * 10) / 10 : 0;
    if (q > V.calculatedDose * 1.1) {
      const pct = Math.round((q / V.calculatedDose - 1) * 100);
      increaseWarning = `Atenție! Doza pentru ${V.drug.name} este cu ${pct}% mai mare decât doza calculată. Verificați și confirmați dacă doza este corectă.`;
    }
  } else if (field === "reductionPercentage") {
    const q = Math.min(100, Math.max(-100, parseFloat(value) || 0));
    V.reductionPercentage = q;
    V.finalDose = roundDose(V.calculatedDose * (1 - q / 100));
  } else if (field === "solvent") {
    V.solvent = value;
    V.selectedSolventType = value;
  } else if (field === "notes") V.notes = value;
  else if (field === "administrationDuration") V.administrationDuration = value;
  out[index] = V;
  return { lines: out, increaseWarning };
}

/**
 * Dozele cumulative, cu dozele planificate pe această fișă (pe m² din BSA-ul efectiv), fără
 * același ciclu al aceleiași scheme, dacă a fost deja făcut. Null când nu e nimic de afișat.
 *
 * Bleomicina (unități absolute) nu se împarte la BSA (D4; versiunea veche o împărțea, O14).
 */
export function plannedCumulative(
  patient: { fullName?: string; cnp?: string; treatmentDate?: string; age?: number | string } | null | undefined,
  bsa: number,
  lines: DrugCalculation[] | null | undefined,
  cycle: number | string,
  regimenId: string | undefined,
  ctx: () => CumulativeContext,
  today?: string,
) {
  const name = patient?.fullName;
  if (!name || !(bsa > 0)) return null;
  const planned: Record<string, number> = {};
  (lines || []).forEach((S) => {
    const k = cumulativeKey(S.drug.name);
    if (!k || S.selected === false || S.pendingChoice || !(S.finalDose > 0) || S.drug.unit === "AUC") return;
    // D4 (O14, confirmed 04.12.2026): bleomycin counts in absolute units, as everywhere else.
    const abs = CUMULATIVE_DRUGS.find((c) => c.key === k)?.abs;
    // fiecare administrare din ciclu (etapa 6: bleomicina în zilele 2, 9, 16)
    // zilele 8/15 cu fișă separată: doza scrisă în ziua lor, fără zilele omise (30.12.2026)
    const extra = S.extraAdministrations;
    const mg = extra?.length
      ? (S.drug.skipDay1 ? 0 : S.finalDose) + extra.reduce((n, x) => n + (x.omitted ? 0 : Number(x.finalDose) || 0), 0)
      : S.finalDose * administrationsPerCycle(S.drug.day);
    if (mg > 0) planned[k] = (planned[k] || 0) + (abs ? mg : mg / bsa);
  });
  // fără medicamente cumulative în schemă: doar dacă sunt cure trecute nemarcate (27.12.2026)
  const liposomal = (lines || []).some((q) => q.selected !== false && q.finalDose > 0 && isLiposomalAnthra(q.drug.name));
  const relevant = Object.keys(planned).length > 0 || liposomal;
  if (!relevant && !today) return null;
  try {
    const res = cumulativeFor(ctx(), name, {
      planned,
      liposomal,
      excludeCycle: cycle as number,
      excludeRegimen: regimenId,
      excludeDate: patient?.treatmentDate || undefined,
      cnp: String(patient?.cnp || "").replace(/\D/g, "") || undefined,
      ...(today ? { today } : {}),
      ...(Number(patient?.age) > 0 ? { age: Number(patient?.age) } : {}),
    });
    return relevant || res.unmarked ? res : null;
  } catch {
    return null;
  }
}

export interface PremedItem {
  name: string;
  category?: string;
  [k: string]: unknown;
}

/** Grupează premedicația aleasă pentru fișă, ca versiunea actuală. */
export function groupPremedications(antiemetics: PremedItem[], selected: PremedItem[]) {
  const lc = (q: PremedItem) => q.name.toLowerCase();
  return {
    antiemetics,
    infusionReactionProphylaxis: selected.filter((q) => q.category === "antihistamine" || lc(q).includes("allerg")),
    gastroprotection: selected.filter((q) => q.category === "h2_blocker" || lc(q).includes("gastro")),
    organProtection: selected.filter((q) => q.category === "corticosteroid" && lc(q).includes("protect")),
    other: selected.filter(
      (q) =>
        q.category === "other" ||
        (!["antihistamine", "h2_blocker"].includes(q.category as string) && !lc(q).includes("allerg") && !lc(q).includes("gastro") && !lc(q).includes("protect")),
    ),
  };
}

/** Observația medicului la un medicament, pe fiecare fișă pe care se află el; lipsă când e goală. */
const observationOf = (q: DrugCalculation): { observation?: string } => {
  const t = String((q as { observation?: unknown }).observation ?? "").trim();
  return t ? { observation: t } : {};
};

export interface GenerateInput {
  patient: Record<string, any> | null | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any -- stored form data
  /** Liniile calculate acum (pentru „nu există calcule” și dozele nealese). */
  computed: DrugCalculation[];
  /** Liniile afișate (salvate sau în editare); acestea ajung pe fișă. */
  shown: DrugCalculation[] | null | undefined;
  stale: boolean;
  regimen: Regimen;
  bsa: number; // effective BSA
  weight: number;
  crcl: number;
  age: unknown;
  height: unknown;
  sex: unknown;
  supportiveData?: {
    selectedAntiemetics?: PremedItem[];
    selectedPremedications?: PremedItem[];
    groupedPremedications?: unknown;
    /** premedicația zilelor 8/15 (cetuximab săptămânal, 05.12.2026) */
    extraDays?: Record<string, { selectedAntiemetics?: PremedItem[]; groupedPremedications?: unknown }>;
  } | null;
  /** Întrebarea când o doză finală depășește limita; false anulează. */
  confirm: (message: string) => boolean;
  /** Numele afișat al medicamentului în mesaje (implicit, numele din date). */
  displayName?: (name: string) => string;
  /** Textul notelor de pe fișă, cu numele afișate (implicit, neschimbat). */
  displayText?: (text: string) => string;
  /** observațiile generale, în caseta „Observații” a fișei (30.12.2026) */
  sheetNote?: string;
  /** intervalul ciclului ales prin variantă (pembrolizumab 400 mg → 42 de zile) */
  intervalDays?: number | null;
  /** fișa curei deja efectuate pe care fișa nouă o înlocuiește (auditul 2) */
  replacesDone?: { date?: string } | null;
  /** dozele cumulative ale pacientului, cu cele de pe fișa nouă (27.12.2026) */
  cumulative?: ReturnType<typeof plannedCumulative>;
  /** ziua de azi; fără ea, data tratamentului nu se verifică */
  today?: string;
}

export type GenerateResult = { ok: false; error: string } | { ok: false; cancelled: true } | { ok: true; sheet: Record<string, unknown> };

/** Peste acest procent de scădere față de doza calculată, aplicația întreabă la generare (decizia medicului, 31.12.2026). */
export const ASK_BELOW_PERCENT = 50;

/**
 * Întrebările despre doze, înainte de generarea fișei (auditul din 30.12.2026):
 * - B-03: doza finală cu peste 50% mai mică decât cea calculată („1.500” scris în loc de 1500);
 * - P-05: ziua 1 redusă, dar zilele 8/15 rămase la doza întreagă.
 * `lines`: medicamentele care se administrează.
 */
export function doseQuestions(lines: DrugCalculation[], dn: (name: string) => string = (x) => x): string[] {
  const out: string[] = [];
  const small = (q: DrugCalculation, calc: number, fin: number, percent: number | null, day?: number) => {
    // jumătate de zecime: o doză redusă exact cu 50% și rotunjită la 0,1 mg nu e o scădere mai mare
    if (!(calc > 0) || !(percent !== null ? percent > ASK_BELOW_PERCENT : fin < calc * (1 - ASK_BELOW_PERCENT / 100) - ROUNDING_STEP_MG)) return;
    const pct = Math.round((1 - fin / calc) * 1000) / 10;
    const mg = (x: number) => (day ? doseText(x, q.drug.unit) : dayDoseText(q.drug, x));
    out.push(`${dn(q.drug.name)}${day ? ` (ziua ${day})` : ""}: doza finală, ${mg(fin)}, este cu ${pct}% mai mică decât cea calculată, ${mg(roundDose(calc))}.`);
  };
  for (const q of lines) {
    if (!q.drug.skipDay1) small(q, Number(q.calculatedDose), Number(q.finalDose), Number(q.reductionPercentage) || 0);
    for (const x of q.extraAdministrations || []) if (!x.omitted) small(q, Number(x.calculatedDose), Number(x.finalDose), null, x.day);
    const r = q.drug.skipDay1 ? null : extraDoseReductionWarning(q);
    if (r) out.push(`${dn(q.drug.name)}: doza din ziua 1 este redusă cu ${r.percent}%, dar cea din ${r.days.map((d) => `ziua ${d}`).join(" și ")} a rămas întreagă.`);
  }
  return out;
}

/** De la câte zile în urmă întreabă aplicația dacă data tratamentului e corectă: 1, deci și ieri (P-14, decizia medicului, 02.01.2027). */
export const ASK_PAST_DAYS = 1;
/** „Data tratamentului, 10.01.2025, este în trecut (acum 722 de zile).”; null pentru azi sau o dată viitoare. */
export function pastDateText(treatmentDate: unknown, today: string | undefined): string | null {
  const ms = (x: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x ?? "")) ? Date.parse(`${x}T00:00:00Z`) : NaN);
  const days = Math.round((ms(today) - ms(treatmentDate)) / 86400000);
  if (!(days >= ASK_PAST_DAYS)) return null;
  const ago = days === 1 ? "ieri" : `acum ${days}${days % 100 >= 20 || days % 100 === 0 ? " de" : ""} zile`;
  return `Data tratamentului, ${formatDate(String(treatmentDate))}, este în trecut (${ago}).`;
}

/** De ce nu se poate genera fișa, pe scurt, lângă buton (B-17, decizia medicului, 02.01.2027). Gol = se poate. */
export function generateBlocks(g: {
  patient: Record<string, unknown> | null | undefined;
  shown: DrugCalculation[];
  pending: DrugCalculation[];
  stale: boolean;
  validity: { isValid: boolean; errors: string[] };
  displayName?: (name: string) => string;
}): string[] {
  const dn = g.displayName ?? ((x: string) => x);
  const names = (l: DrugCalculation[]) => l.map((q) => dn(q.drug.name)).join(", ");
  const out: string[] = [];
  const missing = [!g.patient?.cnp && "CNP", !g.patient?.fullName && "numele pacientului"].filter(Boolean);
  if (missing.length) out.push(`Lipsește: ${missing.join(", ")} (la „Date pacient”).`);
  if (!g.validity.isValid) out.push(`De corectat la „Date pacient”: ${g.validity.errors.join("; ")}`);
  if (g.stale) out.push("Datele pacientului s-au schimbat: apăsați întâi „Recalculează”.");
  if (g.pending.length) out.push(`Alegeți doza pentru: ${names(g.pending)}.`);
  const given = g.shown.filter((q) => q.selected !== false);
  if (!g.shown.length) out.push("Nu există doze calculate.");
  else if (!given.length) out.push("Toate medicamentele sunt marcate „Nu se administrează”.");
  const zero = given.filter((q) => !(Number(q.finalDose) > 0) && !g.pending.some((x) => x.drug.name === q.drug.name));
  if (zero.length) out.push(`Doză lipsă sau 0 pentru: ${names(zero)}. Verificați greutatea, înălțimea și creatinina.`);
  return out;
}

/** Verifică, în ordine, dacă fișa se poate genera și construiește datele fișei. */
export function generateSheet(g: GenerateInput): GenerateResult {
  const d = g.patient;
  const dn = g.displayName ?? ((x: string) => x);
  if (!d) return { ok: false, error: 'Vă rugăm să completați datele pacientului în secțiunea "Date pacient"' };
  if (!d.cnp) return { ok: false, error: "Vă rugăm să introduceți CNP-ul pacientului" };
  if (!d.fullName) return { ok: false, error: "Vă rugăm să introduceți numele pacientului" };
  if (!g.computed.length) return { ok: false, error: "Nu există calcule de doze disponibile" };
  const pending = g.computed.filter((q, k) => q.pendingChoice && g.shown?.[k]?.selected !== false).map((q) => dn(q.drug.name));
  if (pending.length) return { ok: false, error: `Alegeți doza pentru: ${pending.join(", ")}, înainte de a genera fișa` };
  if (g.stale)
    return {
      ok: false,
      error: "Datele pacientului s-au schimbat după salvarea dozelor. Apasă „Recalculează” înainte de a genera fișa.",
    };
  const pv = validatePatientSafe(d);
  if (!pv.isValid) return { ok: false, error: "Datele pacientului au erori. Corectează-le în pasul „Date pacient”." };
  // „Nu se administrează” (07.12.2026): medicamentul omis de medic nu se verifică și nu apare pe fișă.
  const given = (g.shown || []).filter((q) => q.selected !== false);
  if (Array.isArray(g.shown) && g.shown.length && !given.length)
    return { ok: false, error: "Toate medicamentele sunt marcate „Nu se administrează”. Debifați cel puțin un medicament pentru a genera fișa." };
  // medicamentele doar din ziua 8 (EMA-CO: CO) nu sunt pe fișa zilei 1 (release 2)
  const day1 = given.filter((q) => !q.drug.skipDay1);
  if (given.length && !day1.length)
    return { ok: false, error: "Fișa zilei 1 nu are niciun medicament (toate sunt marcate „Nu se administrează”). Debifați cel puțin un medicament din ziua 1." };
  const missing = day1.filter((q) => !(Number(q.finalDose) > 0)).map((q) => dn(q.drug.name));
  if (missing.length)
    return { ok: false, error: `Doză lipsă sau 0 pentru: ${missing.join(", ")}. Completează datele pacientului (creatinină, greutate, înălțime).` };
  // zilele 8/15: doza lipsă sau 0 oprește generarea, ca la ziua 1
  // „Nu se administrează” într-o zi 8/15 (release 2): ziua aceea nu se verifică și nu apare pe fișă
  const extraLines = (g.shown || []).flatMap((q) =>
    q.selected === false ? [] : (q.extraAdministrations || []).filter((x) => !x.omitted).map((x) => ({ x, q: extraLine(q, x) })),
  );
  const missingExtra = extraLines.filter(({ x }) => !(Number(x.finalDose) > 0)).map(({ q, x }) => `${dn(q.drug.name)} (ziua ${x.day})`);
  if (missingExtra.length) return { ok: false, error: `Doză lipsă sau 0 pentru: ${missingExtra.join(", ")}. Completează doza în pasul dozelor.` };
  const cx = { bsa: g.bsa, weight: g.weight, crcl: g.crcl, schedule: g.regimen.schedule };
  const over = [
    ...day1.filter((q) => finalDoseAlert(q, cx)).map((q) => dn(q.drug.name)),
    ...extraLines.filter(({ q }) => finalDoseAlert(q, cx)).map(({ q, x }) => `${dn(q.drug.name)} (ziua ${x.day})`),
  ];
  // H1, H3, H5 (auditul terț, 06.12.2026): avertismentele grave ale datelor pacientului cer confirmare
  // CNP invalid (decizia medicului, 30.12.2026): confirmare, nu blocare – pacienții fără CNP românesc există
  const cnp = validateCnp(d.cnp);
  if (cnp.isValid === false && !g.confirm(`${cnpMessage(cnp.reason).replace(/^Vă rugăm să introduceți un CNP valid de 13 cifre$/, "CNP-ul nu are 13 cifre")} (${d.cnp}). Dozele cumulative se leagă de CNP. Dacă pacientul nu are CNP românesc, puteți continua. Generezi totuși fișa?`))
    return { ok: false, cancelled: true };
  // creatinina goală sau 0: clearance-ul lipsește, deci nici ajustările renale nu se verifică (31.12.2026)
  const noCreatinine = !(parseFloat(String(d.creatinine ?? "").replace(",", ".")) > 0);
  const ask = [...(pv.critical || []), ...(noCreatinine ? ["Creatinina nu este completată: clearance-ul nu se poate calcula, iar dozele nu sunt verificate după funcția renală."] : [])];
  if (ask.length && !g.confirm(`${ask.join(" ")} Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  const past = pastDateText(d.treatmentDate, g.today);
  if (past && !g.confirm(`${past} Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  const doses = doseQuestions(given, dn);
  if (doses.length && !g.confirm(`${doses.join(" ")} Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  const wrongVariant = (g.shown || []).filter((q) => q.selected !== false && q.variantWarning).map((q) => `${dn(q.drug.name)}: ${q.variantWarning}`);
  // Auditul 2 (23.12.2026): cura cu acest ciclu e deja efectuată; fișa ei intră în dozele cumulative
  if (
    g.replacesDone &&
    !g.confirm(
      `Ciclul ${Number(d.cycleNumber) || 1} al acestei scheme este deja marcat „efectuat”${g.replacesDone.date ? ` (fișa din ${formatDate(g.replacesDone.date)})` : ""}. Fișa nouă o înlocuiește, iar dozele cumulative se schimbă. Dacă este alt ciclu, renunțați și schimbați întâi numărul ciclului. Înlocuiți fișa?`,
    )
  )
    return { ok: false, cancelled: true };
  if (wrongVariant.length && !g.confirm(`${wrongVariant.join(" ")} Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  if (over.length && !g.confirm(`Doza finală depășește limita din aplicație pentru: ${over.join(", ")}. Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  // Decizia medicului (27.12.2026): contraindicația renală și limita cumulativă depășită cer confirmare
  const risks = [
    ...new Set(
      given
        .filter((q) => !q.pendingChoice && (!q.drug.skipDay1 || (q.extraAdministrations || []).some((x) => !x.omitted)) && renalBand(q.drug, g.crcl)?.kind === "contraindicated")
        .map((q) => `${dn(q.drug.name)} este contraindicat la clearance-ul creatininei de ${Math.floor(g.crcl * 10) / 10} mL/min, conform datelor din aplicație.`),
    ),
    ...(g.cumulative?.rows || []).filter((r) => r.over && r.planned > 0).map((r) => `Doza cumulativă de ${r.label} ajunge la ${amountText(r.total, r.u)} și depășește limita de ${amountText(r.limit, r.u)}.`),
    ...(g.cumulative?.overWithUnmarked || []).map((r) => `Cu dozele curelor trecute nemarcate „efectuat”, ${r.label} ajunge la ${amountText(r.total, r.u)} și depășește limita de ${amountText(r.limit, r.u)}.`),
  ];
  if (risks.length && !g.confirm(`${risks.join(" ")} Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  // Solvent nepotrivit (29.12.2026): cere confirmare, nu blochează
  const wrongSolvent = [...new Set(given.filter((q) => needsSolvent(q.drug)).map((q) => solventIssue(q.drug, lineSolvent(q as Parameters<typeof lineSolvent>[0]).id)).filter(Boolean))];
  if (wrongSolvent.length && !g.confirm(`${(g.displayText ?? ((x: string) => x))(wrongSolvent.join(" "))} Generezi totuși fișa?`)) return { ok: false, cancelled: true };
  const sd = g.supportiveData || {};
  // Zilele 8/15 (05.12.2026): o fișă separată pe zi; o zi fără premedicație cere confirmare.
  const extra = extraSheetsFor(g.shown || [], sd, g.displayText, cx);
  // B-10 (decizia medicului, 01.01.2027): și la ziua 1, la orice schemă, fără nicio excepție
  const first = { premedications: groupPremedications(sd.selectedAntiemetics || [], sd.selectedPremedications || []), solventGroups: (sd.groupedPremedications || { groups: [], individual: [] }) as ExtraSheet["solventGroups"] };
  const days = [{ day: 1, ...first }, ...extra];
  const sheets = extra.length ? "fișele" : "fișa";
  const noPremed = days.filter((x) => !hasPremed(x)).map((x) => `ziua ${x.day}`);
  const which = noPremed.length > 1 ? `${noPremed.slice(0, -1).join(", ")} și ${noPremed[noPremed.length - 1]}` : noPremed[0];
  const ask1 = extra.length ? `Nu e aleasă premedicația pentru ${which}.` : "Nu e aleasă nicio premedicație.";
  if (noPremed.length && !g.confirm(`${ask1} Pe fișă va scrie „Premedicație: NEALEASĂ”. Generezi totuși ${sheets}?`)) return { ok: false, cancelled: true };
  // B-09: medicament ales fără doză și fără număr de fiole
  const noDose = days.flatMap((x) => premedItems(x).filter((m) => premedMissing(m, { bsa: g.bsa, weight: g.weight })).map((m) => `${m.name}${extra.length ? ` (ziua ${x.day})` : ""}`));
  if (noDose.length && !g.confirm(`Premedicație fără doză: ${noDose.join(", ")}. Pe fișă va scrie „doză necompletată”. Generezi totuși ${sheets}?`)) return { ok: false, cancelled: true };
  const sheet = {
    patient: {
      fullName: d.fullName,
      cnp: d.cnp,
      foNumber: d.foNumber,
      ...(String(d.diagnosis ?? "").trim() ? { diagnosis: String(d.diagnosis).trim() } : {}),
      ...(String(d.allergies ?? "").trim() ? { allergies: String(d.allergies).trim() } : {}),
      cycleNumber: Number(d.cycleNumber) || 1, // O17: ca număr (datele vechi pot avea text)
      treatmentDate: d.treatmentDate,
      nextCycleDate: d.nextCycleDate,
      age: g.age,
      weight: g.weight,
      height: g.height,
      bsa: g.bsa,
      // H3: cu plafonul activ, fișa arată și suprafața calculată
      ...(d.bsaCapEnabled && Number(d.bsa) > g.bsa ? { calculatedBsa: Number(d.bsa) } : {}),
      creatinineClearance: g.crcl,
      sex: g.sex,
    },
    regimen: g.regimen,
    calculatedDrugs: Array.isArray(g.shown)
      ? day1.map((q) => ({
          name: q.drug.name,
          ...q.drug,
          calculatedDose: q.calculatedDose,
          finalDose: q.finalDose,
          adjustmentNotes: ((n) => (n && g.displayText ? g.displayText(n) : n))(sheetNote(q, cx)),
          preparationInstructions: q.preparationInstructions,
          administrationDuration: q.administrationDuration || q.drug.administrationDuration,
          ...sheetSolvent(q),
          ...observationOf(q),
          // dozele cumulative: zilele 8/15 se adună din fișele lor, cu doza scrisă acolo (30.12.2026)
          ...(q.extraAdministrations?.length && cumulativeKey(q.drug.name) ? { sheetDays: q.extraAdministrations.filter((x) => !x.omitted).map((x) => x.day) } : {}),
        }))
      : [],
    premedications: groupPremedications(sd.selectedAntiemetics || [], sd.selectedPremedications || []),
    solventGroups: sd.groupedPremedications || { groups: [], individual: [] },
    clinicalNotes: String(g.sheetNote ?? "").trim(),
    preparingPharmacist: "",
    verifyingNurse: "",
    bsaCapEnabled: d.bsaCapEnabled,
    effectiveBsa: g.bsa,
    ...(extra.length ? { extraSheets: extra } : {}),
    ...(g.intervalDays ? { intervalDays: g.intervalDays } : {}),
  };
  return { ok: true, sheet };
}

/**
 * Modificarea dozei unei zile 8/15 (05.12.2026): medicul poate schimba orice doză; aplicația doar
 * avertizează. Întoarce liniile noi și dacă doza a crescut peste cea calculată.
 */
export function applyExtraDoseEdit(lines: DrugCalculation[], index: number, day: number, value: string): { lines: DrugCalculation[]; increase: boolean } {
  const v = parseFloat(String(value).replace(",", "."));
  let increase = false;
  const out = lines.map((q, k) => {
    if (k !== index || !q.extraAdministrations) return q;
    return {
      ...q,
      extraAdministrations: q.extraAdministrations.map((x) => {
        if (x.day !== day) return x;
        const finalDose = Number.isFinite(v) && v >= 0 ? v : 0;
        // dozele salvate înainte de 05.12.2026 nu au calculatedDose: atunci doza de pe fișă e cea calculată
        const calculatedDose = x.calculatedDose ?? x.finalDose;
        if (finalDose > calculatedDose + ROUNDING_STEP_MG) increase = true;
        return { ...x, calculatedDose, finalDose };
      }),
    };
  });
  return { lines: out, increase };
}

/**
 * Avertismentul când doza din ziua 1 a fost redusă, dar dozele zilelor 8/15 au rămas cele calculate.
 * Întoarce procentul reducerii din ziua 1 și zilele rămase nemodificate, sau null.
 */
export function extraDoseReductionWarning(q: DrugCalculation): { percent: number; days: number[] } | null {
  const calc = Number(q.calculatedDose) || 0;
  const fin = Number(q.finalDose) || 0;
  // o rotunjire mică (sub 1%, de exemplu la flacon) nu e o reducere
  if (!q.extraAdministrations?.length || !(calc > 0) || !(fin <= calc * 0.99)) return null;
  const days = q.extraAdministrations.filter((x) => !x.omitted && x.finalDose >= (x.calculatedDose ?? x.finalDose) - ROUNDING_STEP_MG).map((x) => x.day);
  return days.length ? { percent: Math.round((1 - fin / calc) * 100), days } : null;
}

/** Fișa separată a unei zile 8/15: medicamentele zilei (doza de întreținere) și premedicația ei. */
export interface ExtraSheet {
  day: number;
  /** durata vizitei în programator (minute): suma administrărilor din ziua respectivă */
  visitMinutes: number;
  /** numele medicamentelor zilei, pentru nota vizitei din programator */
  drugNames: string[];
  calculatedDrugs: Record<string, unknown>[];
  premedications: ReturnType<typeof groupPremedications>;
  solventGroups: { groups: unknown[]; individual: unknown[] };
}

type DayPremed = Pick<ExtraSheet, "premedications" | "solventGroups">;
/** Medicamentele de premedicație ale unei zile: cele de pe PEV-uri, apoi cele din afara lor (o singură dată). */
const premedItems = (x: DayPremed): PremedItemDose[] => {
  const groups = (x.solventGroups.groups || []) as { medications?: PremedItemDose[] }[];
  const all = [...groups.flatMap((v) => v.medications || []), ...((x.solventGroups.individual || []) as PremedItemDose[]), ...(Object.values(x.premedications).flat() as PremedItemDose[])].filter((m) => m?.name);
  return all.filter((m, i) => all.findIndex((n) => n.name === m.name) === i || groups.some((v) => (v.medications || []).includes(m)));
};
/** Un PEV gol nu e premedicație; un PEV cu observații scrise de medic este. */
const hasPremed = (x: DayPremed) =>
  premedItems(x).length > 0 || ((x.solventGroups.groups || []) as { notes?: unknown }[]).some((v) => String(v.notes ?? "").trim());

/** Minutele administrării de întreținere din textul duratei („60 minutes (maintenance)”), altfel 60. */
export function maintenanceMinutes(text: unknown): number {
  const t = String(text || "");
  // și textul modificat în română: „90 de minute”, „2 ore”, „1,5 ore”
  const m = t.match(/(\d+)\s*(?:de\s+)?min\w*\s*\((maintenance|întreținere)\)/i) || t.match(/^\s*(\d+)\s*(?:de\s+)?min/i);
  if (m) return Number(m[1]);
  const h = t.match(/^\s*(\d+(?:[.,]\d+)?)\s*(?:de\s+)?(?:h|or[eă])/i);
  return h ? Math.round(parseFloat(h[1].replace(",", ".")) * 60) : 60;
}

/** Linia de doză a unei zile 8/15, pentru verificări (limita, nota de pe fișă). */
function extraLine(q: DrugCalculation, x: NonNullable<DrugCalculation["extraAdministrations"]>[number]): DrugCalculation {
  return {
    ...q,
    calculatedDose: x.calculatedDose ?? x.finalDose,
    finalDose: x.finalDose,
    reductionPercentage: 0,
    doseAlert: undefined,
    drug: { ...q.drug, dosage: String(x.dosage) },
  } as DrugCalculation;
}

/**
 * Durata administrării în zilele 8/15: durata de întreținere din text, iar la cetuximab fără ea,
 * 60 de minute (decizia medicului: 120 de minute la încărcare, 60 de la a doua administrare).
 * Altfel, durata din ziua 1 (de exemplu paclitaxel „60 minutes”).
 */
export function extraDayDuration(q: DrugCalculation, x?: { duration?: string }): string {
  if (x?.duration) return x.duration;
  const t = String(q.administrationDuration || q.drug.administrationDuration || "");
  const m = t.match(/(\d+)\s*(?:de\s+)?min\w*\s*\((maintenance|întreținere)\)/i);
  if (m) return `${m[1]} min`;
  if (q.drug.name === "Cetuximab") return "60 min";
  return t;
}

function extraSheetsFor(
  shown: DrugCalculation[],
  sd: NonNullable<GenerateInput["supportiveData"]>,
  displayText: ((t: string) => string) | undefined,
  cx: { bsa: number; weight: number; crcl: number; schedule?: string },
): ExtraSheet[] {
  const byDay = new Map<number, ExtraSheet>();
  for (const q of shown) {
    if (q.selected === false) continue;
    for (const x of q.extraAdministrations || []) {
      if (x.omitted) continue;
      const own = sd.extraDays?.[String(x.day)] || {};
      const e =
        byDay.get(x.day) ??
        ({
          day: x.day,
          visitMinutes: 0,
          drugNames: [],
          calculatedDrugs: [],
          premedications: groupPremedications(own.selectedAntiemetics || [], []),
          solventGroups: (own.groupedPremedications as ExtraSheet["solventGroups"]) || { groups: [], individual: [] },
        } as ExtraSheet);
      // nota de pe fișă: doza calculată când medicul a modificat-o (05.12.2026), apoi notele
      // și alarma de limită pentru doza zilei, ca la ziua 1
      const line = extraLine(q, x);
      const changed = doseEdited(x.finalDose, line.calculatedDose);
      const base = sheetNote(line, cx);
      const parts = [
        changed ? `Doză modificată de medic; doza calculată: ${doseText(roundDose(Number(line.calculatedDose)), q.drug.unit)} (${schemeDoseText(x.dosage, q.drug.unit)})` : "",
        base ? base.replace(/^⚠ /, "") : "",
      ].filter(Boolean);
      const notes = parts.length ? "⚠ " + parts.join(" • ") : undefined;
      const { variants: _v, extraDays: _e, ...drug } = q.drug;
      void _v;
      void _e;
      const duration = extraDayDuration(q, x);
      e.calculatedDrugs.push({
        name: q.drug.name,
        ...drug,
        // carboplatina AUC: ca în ziua 1 („AUC2”), nu doar numărul
        dosage: q.drug.unit === "AUC" ? String(q.drug.dosage) : String(x.dosage),
        day: `Day ${x.day}`,
        calculatedDose: line.calculatedDose,
        finalDose: x.finalDose,
        adjustmentNotes: notes && displayText ? displayText(notes) : notes,
        administrationDuration: duration,
        // solventul și volumul ca în ziua 1 (paclitaxel 500 mL)
        ...sheetSolvent(q),
        ...observationOf(q),
      });
      // medicamentele zilei se administrează unul după altul (ziua 15: paclitaxel, apoi cetuximab)
      // perfuzia prelungită (5-FU 24 h la FLOT) continuă pe pompă: nu ține locul în programator
      const min = maintenanceMinutes(duration);
      e.visitMinutes += min >= 12 * 60 ? 0 : min;
      e.drugNames.push(displayText ? displayText(q.drug.name) : q.drug.name);
      byDay.set(x.day, e);
    }
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}
