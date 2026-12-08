// Shared types of the clinical core. Field names match the stored data and the regimen JSON:
// they are data-compatibility keys (see docs/pas5/INVENTAR.md §7) and must not be renamed.

export interface Drug {
  name: string; // English name: lookup key for limits, renal rules and cumulative doses
  dosage: string; // e.g. "75", "AUC5", "75-100", "8 loading, then 6"
  unit: string; // "mg/m²", "mg/kg", "mg", "AUC", "g/m²", "mg/m²/day", "units", ...
  route?: string;
  day?: string;
  notes?: string;
  administrationDuration?: string;
  solvent?: string;
  availableSolvents?: string[];
  availableVolumes?: number[];
  volume?: number;
  drugClass?: string;
  /** variantele între care alege medicul la „Calcul doze” (cetuximab, pembrolizumab; 05.12.2026) */
  variants?: DrugVariant[];
  /** zilele în care se mai administrează doza de întreținere în ciclu (cetuximab săptămânal) */
  extraDays?: number[];
  [k: string]: unknown;
}

/** O variantă de administrare a unui medicament din schemă. */
export interface DrugVariant {
  id: string;
  /** textul butonului */
  label: string;
  dosage: string;
  /** intervalul ciclului pentru această variantă (zile), dacă diferă de al schemei */
  intervalDays?: number;
  extraDays?: number[];
  /** doza din fiecare zi suplimentară, când diferă de doza de întreținere (amivantamab, 06.12.2026) */
  extraDoses?: Record<string, number>;
  /** durata administrării pe zile („1”, „2”, „8”…), când diferă de cea a medicamentului */
  durations?: Record<string, string>;
  /** pentru ce pacienți e varianta: greutate (kg; minWeight inclus, maxWeight exclus) și ciclu */
  minWeight?: number;
  maxWeight?: number;
  cycleFrom?: number;
  cycleTo?: number;
}

/** O administrare în afara zilei 1 (zilele 8, 15 de cetuximab), cu fișa ei. */
export interface ExtraAdministration {
  day: number;
  dosage: number;
  /** doza calculată (întreținere × suprafața corporală) */
  calculatedDose: number;
  /** doza de pe fișă; medicul o poate modifica (05.12.2026) */
  finalDose: number;
  /** durata administrării din această zi (din variantă), dacă diferă */
  duration?: string;
}

export interface Regimen {
  id: string;
  name: string;
  schedule?: string;
  cycleLength?: number;
  cycles?: number | string | null;
  subtype?: string;
  category?: string;
  lineOfTherapy?: string;
  drugs: Drug[];
  [k: string]: unknown;
}

export interface CancerType {
  id: string;
  name: string;
  regimens: Regimen[];
  [k: string]: unknown;
}

export interface LimitInfo {
  maxPerCycle?: number | Record<string, number>;
  maxCumulative?: number;
  unit: string;
  warnings?: string;
  renalAdjustment?: { crclThreshold: number; adjustment: string };
  maxConcentration?: number;
  concentrationUnit?: string;
  gfrCap?: number;
  /** doza totală maximă în mg, verificată pe lângă limita în unitatea ei (05.12.2026) */
  maxTotalMg?: number;
  /** alegerea variantei de limită după doza din schemă (metotrexat, 05.12.2026) */
  variantByProtocolDose?: { unit?: string; below?: number; atMost?: number; key: string }[];
  /** limita e pe totalul ciclului: doza × administrările din ciclu (cisplatină, etopozid; 08.12.2026) */
  perCycleTotal?: boolean;
}

export interface DoseAlert {
  isExceeded: true;
  warning: string;
  suggestedAction: string;
}

export type ChoiceSpec =
  | { kind: "range"; min: number; max: number; options: { id: "lower" | "upper"; value: number }[] }
  | { kind: "loading"; options: { id: "loading" | "maintenance"; value: number }[]; suggestedId: "loading" | "maintenance" }
  | { kind: "variant"; options: { id: string; value: number; label: string }[] };

/** One drug line of the dose step, as the calculator computes and stores it (doseWork.saved). */
export interface DrugCalculation {
  calculatedDose: number;
  finalDose: number;
  reductionPercentage: number;
  doseAlert?: DoseAlert;
  concentrationAlert?: undefined;
  adjustments?: string[];
  drug: Drug;
  choiceSpec: ChoiceSpec | null;
  /** alegerea variantei (cetuximab la 2 săptămâni, pembrolizumab 400 mg), dacă schema are variante */
  variantSpec?: ChoiceSpec | null;
  variantId?: string;
  /** varianta aleasă nu se potrivește cu greutatea sau ciclul pacientului (06.12.2026) */
  variantWarning?: string;
  /** administrările din zilele 8/15 (doza de întreținere) */
  extraAdministrations?: ExtraAdministration[];
  pendingChoice: boolean;
  originalDosage: string;
  selected: boolean;
  notes: string;
  administrationDuration?: string;
  selectedSolventType: string;
  selectedVolume: number;
  solvent: string;
  volume?: number;
  [k: string]: unknown;
}

/** Context for checks on a final (possibly edited) dose. */
export interface DoseContext {
  bsa: number;
  weight: number;
  crcl: number;
  schedule?: string;
}

export interface SheetDrug {
  name: string;
  dose: number;
  unit: string;
  schemeDose?: string;
  route?: string;
  day?: string;
  solvent?: string;
  volume?: number;
  duration?: string;
}

/** A saved treatment sheet (storage key onco_sheets_v1). */
export interface SheetRecord {
  id: string;
  apptId?: string;
  fullName: string;
  cnp?: string;
  regimenId: string;
  regimenName: string;
  cycle: number;
  bsa?: number;
  treatmentDate?: string;
  savedAt: number;
  drugs: SheetDrug[];
  premeds?: string[];
  [k: string]: unknown;
}

/** Scheduler appointment (storage key onco_programator_v1); short field names are the stored format. */
export interface Appointment {
  id: string;
  cod: string; // patient name (or code)
  tip: string; // "Cură", "Consultație", ...
  dur: number;
  da: string; // YYYY-MM-DD
  ti: string; // HH:MM
  st: string; // programat / efectuat / redus / amanat / anulat
  cn?: number; // cycle number
  pid?: string; // regimen id
  prot?: string; // protocol label
  [k: string]: unknown;
}
