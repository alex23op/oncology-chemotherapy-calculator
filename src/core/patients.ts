// Lista pacienților salvați („onco_patients_v1” în localStorage), ca în versiunea actuală:
// cheia pacientului e CNP-ul (13 cifre) sau, fără CNP, numele normalizat; se păstrează cel
// mult 2000 de pacienți, cei mai noi. Căutarea: după CNP (cifre) sau după toate cuvintele
// din nume, fără diacritice; cele mai recente primele, cel mult 8.
import { PATIENTS_DEL, fingerprint, recordChanges } from "./deletions";
import { localDay, nameKey } from "./text";

export const PATIENTS_KEY = "onco_patients_v1";

export interface SavedPatient {
  id: string;
  firstName: string;
  lastName: string;
  cnp: string;
  foNumber: string;
  /** diagnosticul de pe fișă, opțional (02.01.2027) */
  diagnosis?: string;
  /** alergiile de pe fișă, text liber (02.01.2027); "" = șterse de medic, lipsă = nu s-a scris nimic */
  allergies?: string;
  sex: string;
  age: string;
  weight: string;
  weightUnit: string;
  height: string;
  heightUnit: string;
  creatinine: string;
  creatinineUnit: string;
  /** ziua în care s-a salvat creatinina (31.12.2026); lipsește la pacienții salvați înainte */
  creatinineDate?: string;
  bsaCapEnabled: boolean;
  lastRegimenId?: string;
  lastRegimenName?: string;
  lastCycle?: number;
  lastTreatmentDate?: string;
  savedAt: number;
}

const str = (v: unknown): string => (typeof v == "string" ? v : typeof v == "number" && isFinite(v) ? String(v) : "");
const isoDay = (ms: number): string => {
  const d = new Date(ms);
  return Number.isFinite(d.getTime()) ? localDay(d) : "";
};
/** Numele afișat: „Nume Prenume”. */
export const patientName = (p: { lastName: string; firstName: string }): string => `${p.lastName} ${p.firstName}`.trim();

function patientId(p: { cnp?: unknown; fullName?: string; lastName?: unknown; firstName?: unknown }): string {
  const cnp = str(p.cnp).replace(/\D/g, "");
  if (cnp.length === 13) return cnp;
  return nameKey(p.fullName?.trim() || `${str(p.lastName)} ${str(p.firstName)}`);
}

/** Datele formularului -> înregistrarea de pacient salvat (null fără nume și fără CNP). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function patientRecord(d: Record<string, any>, regimen?: { id: string; name: string }, now = Date.now()): SavedPatient | null {
  let firstName = str(d.firstName).trim();
  let lastName = str(d.lastName).trim();
  if (!firstName && !lastName && d.fullName) {
    const parts = String(d.fullName).trim().split(/\s+/);
    lastName = parts[0] || "";
    firstName = parts.slice(1).join(" ");
  }
  const id = patientId({ ...d, firstName, lastName });
  if (!id) return null;
  const cycle = Number(d.cycleNumber);
  return {
    id,
    firstName,
    lastName,
    cnp: str(d.cnp).replace(/\D/g, ""),
    foNumber: str(d.foNumber),
    ...(str(d.diagnosis).trim() ? { diagnosis: str(d.diagnosis).trim() } : {}),
    ...(typeof d.allergies === "string" ? { allergies: d.allergies.trim() } : {}),
    sex: str(d.sex),
    age: str(d.age),
    weight: str(d.weight),
    weightUnit: str(d.weightUnit) || "kg",
    height: str(d.height),
    heightUnit: str(d.heightUnit) || "cm",
    creatinine: str(d.creatinine),
    creatinineUnit: str(d.creatinineUnit) || "mg/dL",
    ...(str(d.creatinine).trim() ? { creatinineDate: isoDay(now) } : {}),
    bsaCapEnabled: !!d.bsaCapEnabled,
    lastRegimenId: regimen?.id,
    lastRegimenName: regimen?.name,
    lastCycle: Number.isFinite(cycle) && cycle > 0 ? Math.floor(cycle) : undefined,
    lastTreatmentDate: /^\d{4}-\d{2}-\d{2}$/.test(str(d.treatmentDate)) ? str(d.treatmentDate) : undefined,
    savedAt: now,
  };
}

/** Etapa 6 (M3): câmpurile de text ale pacientului sunt text (un import cu un CNP numeric oprea căutarea). */
const TEXT_FIELDS = ["firstName", "lastName", "cnp", "foNumber", "diagnosis", "allergies", "sex", "age", "weight", "weightUnit", "height"] as const;
export function cleanPatient(p: SavedPatient): SavedPatient {
  if (TEXT_FIELDS.every((k) => p[k] === undefined || typeof p[k] === "string")) return p;
  const out = { ...p } as SavedPatient;
  for (const k of TEXT_FIELDS) if (out[k] !== undefined && typeof out[k] !== "string") (out as unknown as Record<string, unknown>)[k] = out[k] === null ? "" : String(out[k]);
  return out;
}

export function loadPatients(store: Pick<Storage, "getItem"> = localStorage): SavedPatient[] {
  try {
    const v = JSON.parse(store.getItem(PATIENTS_KEY) || "[]");
    return Array.isArray(v) ? v.filter((p) => !!p && typeof p == "object" && typeof p.id == "string" && !!p.id).map(cleanPatient) : [];
  } catch {
    return [];
  }
}

/** Salvează lista (cel mult `max`, cei mai noi). Întoarce pacienții scoși din listă (auditul extern, 13.12.2026). */
export function savePatients(list: SavedPatient[], store: Pick<Storage, "setItem"> = localStorage, max = 2000): SavedPatient[] {
  const sorted = list.slice().sort((a, b) => a.savedAt - b.savedAt);
  const dropped = sorted.length > max ? sorted.slice(0, sorted.length - max) : [];
  // pacienții scoși de medic (sau uniți cu altă înregistrare) rămân scoși și după combinarea cu fișierul de date
  if ("getItem" in store) {
    const all = store as Storage;
    const now = new Set(list.map((p) => p.id));
    const removed = loadPatients(all).filter((p) => !now.has(p.id)).map((p) => fingerprint(p.id));
    if (removed.length) recordChanges(PATIENTS_DEL, { removed }, all);
  }
  store.setItem(PATIENTS_KEY, JSON.stringify(sorted.slice(-max)));
  return dropped;
}

/** Mesajul când lista plină a scos pacienți (cei salvați cel mai demult). */
export function droppedPatientsMessage(dropped: SavedPatient[]): string | null {
  if (!dropped.length) return null;
  return `Lista pacienților salvați are deja 2000 de înregistrări: s-a scos ${dropped.length === 1 ? "pacientul salvat" : `${dropped.length} pacienți salvați`} cel mai demult (${dropped.map(patientName).join(", ")}). Fișele și programările lor rămân.`;
}

/**
 * Salvarea pacientului fără fișă generată („Salvează” la pasul 1; auditul 2): ultimul ciclu rămâne cel
 * al ultimei fișe. Un pacient încă netratat nu are „ultimul ciclu” (altfel era propus la ciclul 2).
 */
export function keepTreatment(list: SavedPatient[], r: SavedPatient): SavedPatient {
  const old = list.find((x) => x.id === r.id);
  const sameRegimen = !!old && (!r.lastRegimenId || old.lastRegimenId === r.lastRegimenId);
  return {
    ...r,
    lastRegimenId: r.lastRegimenId ?? old?.lastRegimenId,
    lastRegimenName: r.lastRegimenId ? r.lastRegimenName : old?.lastRegimenName,
    lastCycle: sameRegimen ? old?.lastCycle : undefined,
    lastTreatmentDate: sameRegimen ? old?.lastTreatmentDate : undefined,
  };
}

/** Ultima creatinină salvată, cu ziua ei: la ciclul următor câmpul rămâne gol, iar valoarea se arată alături. */
export interface PreviousCreatinine {
  value: string;
  unit: string;
  date: string;
}
export function previousCreatinine(p: SavedPatient): PreviousCreatinine | null {
  const value = str(p.creatinine).trim();
  if (!(parseFloat(value.replace(",", ".")) > 0)) return null;
  return { value, unit: str(p.creatinineUnit) || "mg/dL", date: p.creatinineDate || isoDay(p.savedAt) };
}

/**
 * Adaugă sau înlocuiește pacientul. Un pacient cu CNP înlocuiește și o înregistrare fără CNP
 * cu același nume (aceeași persoană, salvată înainte să aibă CNP). Salvat cu creatinina necompletată,
 * pacientul păstrează ultima valoare, cu ziua ei (B-02, 31.12.2026).
 */
export function upsertPatient(list: SavedPatient[], p: SavedPatient): SavedPatient[] {
  const key = nameKey(patientName(p));
  const replaced = (r: SavedPatient) => r.id === p.id || (!!p.cnp && !r.cnp && nameKey(patientName(r)) === key);
  const old = str(p.creatinine).trim() ? null : list.filter(replaced).map(previousCreatinine).filter((c) => !!c).pop();
  // alergiile notate înainte nu se pierd când pacientul e scris din nou fără ele; se șterg numai dacă medicul golește câmpul
  const allergies = p.allergies === undefined ? list.filter(replaced).map((r) => str(r.allergies).trim()).filter(Boolean).pop() : undefined;
  return list
    .filter((r) => !replaced(r))
    .concat({ ...p, ...(allergies ? { allergies } : {}), ...(old ? { creatinine: old.value, creatinineUnit: old.unit, creatinineDate: old.date } : {}) });
}

/** Alergiile notate la pacientul salvat cu același CNP sau nume, pentru formularul fără alergii; "" dacă nu sunt. */
export function savedAllergies(list: SavedPatient[], d: Parameters<typeof patientId>[0]): string {
  const id = patientId(d);
  return id ? list.filter((r) => r.id === id).map((r) => str(r.allergies).trim()).filter(Boolean).pop() ?? "" : "";
}

/**
 * Auditul extern M10 (13.12.2026): pacientul salvat cu același CNP, dar cu alt nume (un CNP
 * introdus greșit ar înlocui fără mesaj înregistrarea celuilalt pacient, iar dozele cumulative le-ar
 * aduna pe amândouă). null dacă nu există.
 */
export function cnpOwnedByOther(list: SavedPatient[], cnp: unknown, name: { lastName?: unknown; firstName?: unknown }): SavedPatient | null {
  const c = str(cnp).replace(/\D/g, "");
  if (c.length !== 13) return null;
  const key = nameKey(`${str(name.lastName)} ${str(name.firstName)}`.trim());
  if (!key) return null;
  return list.find((r) => str(r.cnp).replace(/\D/g, "") === c && nameKey(patientName(r)) !== key) ?? null;
}

export const removePatient = (list: SavedPatient[], id: string): SavedPatient[] => list.filter((p) => p.id !== id);

export function searchPatients(list: SavedPatient[], query: string, max = 8): SavedPatient[] {
  const q = query.trim();
  if (!q) return [];
  const digits = q.replace(/\D/g, "");
  const byCnp = digits.length >= 3 && digits.length >= q.replace(/\s/g, "").length - 1;
  const words = nameKey(q).split(" ").filter(Boolean);
  return list
    .filter((p) => (byCnp ? String(p.cnp ?? "").includes(digits) : words.every((w) => nameKey(`${p.lastName} ${p.firstName}`).includes(w))))
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, max);
}
