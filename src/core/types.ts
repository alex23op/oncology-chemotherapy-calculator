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
  /** la mai multe volume, primul apare pe fișă și fără alegere (ipilimumab 250 mL, 27.12.2026) */
  printDefaultVolume?: boolean;
  volume?: number;
  drugClass?: string;
  /** variantele între care alege medicul la „Calcul doze” (cetuximab, pembrolizumab; 05.12.2026) */
  variants?: DrugVariant[];
  /** zilele în care se mai administrează doza de întreținere în ciclu (cetuximab săptămânal) */
  extraDays?: number[];
  /**
   * zilele din extraDays marcate implicit „Nu se administrează”; medicul le poate activa
   * (pembrolizumab în KEYNOTE-355, ziua 8/15; release 2, 09.12.2026)
   */
  extraDaysOff?: number[];
  /** medicamentul nu se dă în ziua 1, doar în zilele din extraDays (EMA-CO: CO în ziua 8) */
  skipDay1?: boolean;
  /**
   * se administrează doar la fiecare al n-lea ciclu, din ciclul 1 (ipilimumab la 6 săptămâni în
   * cicluri de 21 de zile: 2 → ciclurile 1, 3, 5…); în celelalte cicluri apare „Nu se administrează”
   */
  everyNthCycle?: number;
  /** doza de la care avertizează schema, în locul celei din recommended-max.json (panitumumab 9 mg/kg la 21 de zile; 01.01.2027) */
  recommendedMax?: number;
  /** doza maximă pe administrare din RCP, în mg, pentru schema aceasta; numai avertisment (metotrexat 1 mg/kg: 60 mg; 02.01.2027) */
  recommendedMaxMg?: number;
  /** limita schemei pentru perfuzia continuă, în locul celei generale (5-FU la FOLFOXIRI; 01.01.2027) */
  maxContinuous?: number;
  /**
   * se administrează doar în aceste cicluri (auditul extern C1, 13.12.2026: tremelimumab doar în
   * ciclul 1); în celelalte apare „Nu se administrează”, iar medicul îl poate debifa
   */
  onlyCycles?: number[];
  [k: string]: unknown;
}

/**
 * O fază a schemei (release 2, 09.12.2026): AC-T (AC, apoi paclitaxel), inducție și întreținere.
 * Faza se alege după numărul ciclului (fromCycle–toCycle), iar medicul o poate schimba.
 */
export interface RegimenPhase {
  id: string;
  /** textul afișat („Întreținere: atezolizumab”) */
  label: string;
  fromCycle: number;
  toCycle?: number;
  /** medicamentele fazei: indici în regimen.drugs (aceleași date) ... */
  use?: number[];
  /** ... sau medicamente proprii (doză sau ritm diferite: dostarlimab 1000 mg la 42 de zile) */
  drugs?: Drug[];
  schedule?: string;
  cycleLength?: number;
  note?: string;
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
  /** „Nu se administrează” în această zi (release 2, 09.12.2026) */
  omitted?: boolean;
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
  /** fazele schemei (release 2); fără faze, toate medicamentele în fiecare ciclu */
  phases?: RegimenPhase[];
  /** ascunsă din listă (dubluri, indicații retrase); rămâne pentru datele salvate */
  hidden?: boolean;
  /** numele de dinainte (30.12.2026, 02.01.2027): programările vechi rămân recunoscute după eticheta lor */
  formerName?: string;
  /** schema care o înlocuiește în listă, dacă e cazul */
  replacedBy?: string;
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
  /**
   * limita pe zi la administrarea în mai multe zile la rând (auditul extern, 13.12.2026): `dailyUnit` =
   * doza schemei e în mg/m²/zi, fără bolus (5-FU); `ivDailyRange` = i.v., „Days a-b” (topotecan)
   */
  maxPerDay?: { value: number; when: "dailyUnit" | "ivDailyRange"; label: string; action: string };
  /** avertisment (nu limită) de la un total mai mic, pentru pacienții cu risc (doxorubicina; 01.01.2027) */
  cumulativeCaution?: { from: number; text: string };
  /** doza totală și cea săptămânală după vârstă, în unitatea limitei (bleomicina, RCP; 27.12.2026) */
  ageLimits?: { from: number; total: number; range: string; weekly: number }[];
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
  /** volumul solventului nu a fost ales: „___ mL” (29.12.2026) */
  volumePending?: boolean;
  /** solventul sau volumul a fost ales de medic: se propune la ciclul următor */
  solventChosen?: boolean;
  duration?: string;
  /** medicament cumulativ dat și în zilele 8/15: zilele cu fișa lor, fără cele omise (30.12.2026) */
  sheetDays?: number[];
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
