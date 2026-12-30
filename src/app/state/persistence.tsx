// Starea formularului (pacient, schemă, tratament suportiv, doze) și păstrarea ei în
// localStorage sub cheia „clinical-treatment-data”, ca în versiunea actuală:
// - salvare automată la 500 ms după fiecare schimbare;
// - la pornire: datele mai vechi de 24 de ore se șterg; un formular neterminat, nemodificat
//   de cel puțin 5 minute sau salvat chiar de această fereastră (F5), se oferă spre reluare („Reia datele”);
// - M1 (etapa 4): după blocarea aplicației, formularul neterminat se reia singur;
// - o sesiune marcată ca terminată se șterge.
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { fullName } from "@/core/patient";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type FormState = {
  patientData?: Record<string, any>;
  regimenData?: Record<string, any>;
  supportiveData?: Record<string, any>;
  doseData?: any;
  doseWork?: any;
  lastUpdated?: string;
  isSessionComplete?: boolean;
};

export const FORM_KEY = "clinical-treatment-data";
const RECOVERY_AFTER_MIN = 5;
/** Semnalul pus de seif la blocare (sessionStorage, doar în fereastra blocată). */
const RESUME_AFTER_LOCK = "oc_resume_form";
/** Momentul ultimei salvări a formularului făcute de această fereastră (sessionStorage): după blocare se
 * reia doar formularul ei, nu al altei ferestre deschise (care poate fi alt pacient). */
const MINE = "oc_form_mine";
const markMineNow = (t?: string) => {
  try {
    if (t) sessionStorage.setItem(MINE, t);
  } catch {
    /* fără sessionStorage: nu se reia singur */
  }
};
/** Marcajul se pune doar după ce scrierea criptată a ajuns în stocare: la o închidere sau o
 * reîncărcare în timpul criptării, marcajul rămâne la salvarea anterioară, care e și cea păstrată. */
const markMine = (t?: string) => {
  const v = (window as unknown as { __ocVault?: { flush?: () => Promise<unknown> } }).__ocVault;
  if (v && typeof v.flush === "function") v.flush().then(() => markMineNow(t), () => undefined);
  else markMineNow(t);
};
const EXPIRE_AFTER_H = 24;
const SAVE_ERROR = "Nu s-au putut salva datele local. Vă rugăm să nu închideți aplicația.";

const hasContent = (s: FormState) =>
  !!(s.patientData?.firstName || s.patientData?.lastName || s.patientData?.fullName || s.patientData?.cnp || s.patientData?.weight || s.patientData?.height) ||
  !!s.regimenData?.selectedRegimen ||
  !!(s.doseData?.calculations && s.doseData.calculations.length > 0);
const minutesSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 60000;
const worthSaving = (s: FormState) =>
  !(!s || Object.keys(s).length === 0 || (Object.keys(s).length === 1 && s.lastUpdated) || s.isSessionComplete);
const same = (a: unknown, b: unknown) => {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

type Action =
  | { type: "SET_PATIENT_DATA" | "SET_REGIMEN_DATA" | "SET_SUPPORTIVE_DATA"; payload: Record<string, any> }
  | { type: "SET_DOSE_DATA" | "SET_DOSE_WORK"; payload: any }
  | { type: "MARK_SESSION_COMPLETE" | "RESET_ALL" }
  | { type: "LOAD_FROM_STORAGE"; payload: FormState };

const touched = () => ({ lastUpdated: new Date().toISOString(), isSessionComplete: false });

function reducer(s: FormState, a: Action): FormState {
  switch (a.type) {
    case "SET_PATIENT_DATA":
      return same({ ...s.patientData, ...a.payload }, s.patientData) ? s : { ...s, patientData: { ...s.patientData, ...a.payload }, ...touched() };
    case "SET_REGIMEN_DATA":
      return same({ ...s.regimenData, ...a.payload }, s.regimenData) ? s : { ...s, regimenData: { ...s.regimenData, ...a.payload }, ...touched() };
    case "SET_SUPPORTIVE_DATA":
      return same({ ...s.supportiveData, ...a.payload }, s.supportiveData)
        ? s
        : { ...s, supportiveData: { ...s.supportiveData, ...a.payload }, ...touched() };
    case "SET_DOSE_DATA":
      return same(a.payload, s.doseData) ? s : { ...s, doseData: a.payload, ...touched() };
    case "SET_DOSE_WORK":
      return same(a.payload, s.doseWork) ? s : { ...s, doseWork: a.payload, ...touched() };
    case "MARK_SESSION_COMPLETE":
      return {
        ...s,
        // fișa e făcută: observațiile ei nu trec la ciclul următor
        ...(s.doseWork ? { doseWork: { ...s.doseWork, closed: true } } : {}),
        isSessionComplete: true,
        lastUpdated: new Date().toISOString(),
      };
    case "LOAD_FROM_STORAGE":
      return a.payload;
    case "RESET_ALL":
      return {};
    default:
      return s;
  }
}

/** Citește formularul salvat; formatul vechi (doar „fullName”) se împarte în nume și prenume. */
function parseStored(raw: string): FormState {
  const s = JSON.parse(raw);
  const p = s.patientData;
  if (p?.fullName && !p.firstName && !p.lastName) {
    const parts = p.fullName.trim().split(" ");
    if (parts.length === 1) {
      p.firstName = parts[0];
      p.lastName = "";
    } else if (parts.length >= 2) {
      p.lastName = parts[0];
      p.firstName = parts.slice(1).join(" ");
    }
  }
  return s;
}

interface Ctx {
  state: FormState;
  setPatientData: (p: Record<string, any>) => void;
  setRegimenData: (p: Record<string, any>) => void;
  setSupportiveData: (p: Record<string, any>) => void;
  setDoseData: (p: any) => void;
  setDoseWork: (p: any) => void;
  /** Salvează imediat; întoarce ora salvării (hh:mm). */
  saveNow: (extra?: Partial<FormState>) => string;
  resetAllData: () => void;
  /** Alt pacient (auditul 2): datele date rămân, restul formularului (schemă, premedicație, doze, fișă) se golește. */
  startPatient: (patientData: Record<string, any>) => void;
  markSessionComplete: () => void;
  hasPersistedData: boolean;
  /** Crește la fiecare încărcare din afara formularului („Reia datele”, ștergerea tuturor datelor). */
  loadCount: number;
}
const PersistenceContext = createContext<Ctx | undefined>(undefined);

export function PersistenceProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, {});
  const [hasPersistedData, setHasPersistedData] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recovered, setRecovered] = useState<FormState | null>(null);
  const [loadCount, setLoadCount] = useState(0);

  useEffect(() => {
    // M1 (etapa 4): semnalul pus de seif la blocare se consumă întotdeauna, înainte de orice altă regulă
    let afterLock = false;
    let mine: string | null = null;
    try {
      afterLock = sessionStorage.getItem(RESUME_AFTER_LOCK) === "1";
      mine = sessionStorage.getItem(MINE);
      sessionStorage.removeItem(RESUME_AFTER_LOCK);
    } catch {
      afterLock = false;
    }
    try {
      const raw = localStorage.getItem(FORM_KEY);
      if (!raw) return;
      const s = parseStored(raw);
      if (s.lastUpdated && minutesSince(s.lastUpdated) >= EXPIRE_AFTER_H * 60) {
        localStorage.removeItem(FORM_KEY);
        return;
      }
      // M1: după blocarea aplicației (inclusiv după inactivitate), formularul neterminat se reia singur,
      // oricât de recent a fost salvat, dar doar dacă ultima salvare e a acestei ferestre
      if (afterLock && hasContent(s) && !s.isSessionComplete && !!s.lastUpdated && s.lastUpdated === mine) {
        dispatch({ type: "LOAD_FROM_STORAGE", payload: s });
        setLoadCount((n) => n + 1);
        toast.success("Formularul a fost reluat după deblocare.");
        return;
      }
      // Auditul 2 (N16): reîncărcarea paginii (F5) în primele 5 minute pierdea formularul; dacă ultima
      // salvare e chiar a acestei ferestre, se oferă reluarea imediat
      const own = !!mine && s.lastUpdated === mine;
      if (s.lastUpdated && hasContent(s) && !s.isSessionComplete && (own || minutesSince(s.lastUpdated) >= RECOVERY_AFTER_MIN)) {
        setRecovered(s);
        setHasPersistedData(true);
        setShowRecovery(true);
      } else if (s.isSessionComplete) localStorage.removeItem(FORM_KEY);
    } catch {
      localStorage.removeItem(FORM_KEY);
    }
  }, []);

  // salvarea care așteaptă cele 500 ms; L4 (etapa 5): se face imediat când fereastra se ascunde sau
  // se închide, ca ultimele modificări să ajungă în seif
  const pendingSave = useRef<(() => void) | null>(null);
  useEffect(() => {
    let t = 0 as unknown as ReturnType<typeof setTimeout>;
    const write = () => {
      clearTimeout(t);
      pendingSave.current = null;
      if (!worthSaving(state)) return;
      try {
        localStorage.setItem(FORM_KEY, JSON.stringify(state));
        markMine(state.lastUpdated);
      } catch {
        toast.error(SAVE_ERROR);
      }
    };
    pendingSave.current = write;
    t = setTimeout(write, 500);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => {
    const now = () => pendingSave.current?.();
    const onHidden = () => {
      if (document.visibilityState === "hidden") now();
    };
    window.addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, []);

  const setPatientData = useCallback((payload: Record<string, any>) => dispatch({ type: "SET_PATIENT_DATA", payload }), []);
  const setRegimenData = useCallback((payload: Record<string, any>) => dispatch({ type: "SET_REGIMEN_DATA", payload }), []);
  const setSupportiveData = useCallback((payload: Record<string, any>) => dispatch({ type: "SET_SUPPORTIVE_DATA", payload }), []);
  const setDoseData = useCallback((payload: any) => dispatch({ type: "SET_DOSE_DATA", payload }), []);
  const setDoseWork = useCallback((payload: any) => dispatch({ type: "SET_DOSE_WORK", payload }), []);
  const current = useRef(state);
  current.current = state;
  const saveNow = useCallback((extra?: Partial<FormState>) => {
    const now = new Date();
    try {
      if (worthSaving(current.current)) {
        localStorage.setItem(FORM_KEY, JSON.stringify({ ...current.current, ...extra, lastUpdated: now.toISOString() }));
        markMine(now.toISOString());
      }
    } catch {
      toast.error(SAVE_ERROR);
    }
    return now.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  }, []);
  const resetAllData = () => {
    dispatch({ type: "RESET_ALL" });
    setLoadCount((n) => n + 1);
    localStorage.removeItem(FORM_KEY);
    setHasPersistedData(false);
    toast.success("Fișă nouă: datele fișei curente au fost șterse. Pacienții salvați și programările rămân.");
  };
  const startPatient = useCallback((patientData: Record<string, any>) => {
    dispatch({ type: "LOAD_FROM_STORAGE", payload: { patientData, ...touched() } });
    setLoadCount((n) => n + 1);
  }, []);
  const markSessionComplete = () => {
    dispatch({ type: "MARK_SESSION_COMPLETE" });
    setTimeout(() => {
      localStorage.removeItem(FORM_KEY);
      setHasPersistedData(false);
    }, 100);
  };
  const answerRecovery = (resume: boolean) => {
    if (resume && recovered) {
      dispatch({ type: "LOAD_FROM_STORAGE", payload: recovered });
      setLoadCount((n) => n + 1);
      toast.success("Datele anterioare au fost restaurate cu succes.");
    } else {
      localStorage.removeItem(FORM_KEY);
      setHasPersistedData(false);
    }
    setShowRecovery(false);
    setRecovered(null);
  };

  const p = recovered?.patientData;
  return (
    <PersistenceContext.Provider
      value={{ state, setPatientData, setRegimenData, setSupportiveData, setDoseData, setDoseWork, saveNow, resetAllData, startPatient, markSessionComplete, hasPersistedData, loadCount }}
    >
      {children}
      {showRecovery && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg shadow-lg max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Date nesalvate detectate</h3>
            <p className="text-sm text-muted-foreground mb-6">
              S-au detectat date nesalvate dintr-o sesiune anterioară{" "}
              {recovered?.lastUpdated && <>din {new Date(recovered.lastUpdated).toLocaleString("ro-RO")}</>}
              {p && (p.firstName || p.lastName || p.fullName) && <> pentru pacientul "{fullName(p.firstName, p.lastName) || p.fullName}"</>}
              . Doriți să continuați cu aceste date?
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => answerRecovery(false)} className="px-4 py-2 text-sm border rounded hover:bg-muted">
                Pornește cu formular gol
              </button>
              <button onClick={() => answerRecovery(true)} className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90">
                Reia datele
              </button>
            </div>
          </div>
        </div>
      )}
    </PersistenceContext.Provider>
  );
}

export function usePersistence(): Ctx {
  const c = useContext(PersistenceContext);
  if (!c) throw new Error("usePersistence trebuie folosit în PersistenceProvider");
  return c;
}
