// Pagina calculatorului: antetul și asistentul în 6 pași, legătura din programator
// (?regimen=&appt=&cycle=) și efectele generării fișei, ca în versiunea actuală: fișa se
// salvează local (legată de programare, dacă e cazul), pacientul se salvează în listă și
// ciclul următor se propune în programator. Pasul 6 se scrie în etapa 2c.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FilePlus2, Info } from "lucide-react";
import { toast as radixToast } from "@/hooks/use-toast";
import { CANCER_TYPES } from "@/core/data";
import { cnpOwnedByOther, droppedPatientsMessage, keepTreatment, loadPatients, patientName, patientRecord, previousCreatinine, savePatients, upsertPatient, type SavedPatient } from "@/core/patients";
import { IN_TO_CM, ageOn, cnpBirthInfo, differentCnp, fullName, patientIdentity, validateCnp, weightKg } from "@/core/patient";
import { num } from "@/core/format";
import { formatDate } from "@/core/sheetView";
import { localIsoDay } from "../dates";
import { addDays, apptDay, dmy, isIsoDay, proposeExtraDays, proposeNextCycle, staleExtraDays, withdrawProposal } from "@/core/proposal";
import { choiceSpecFor, chosenIntervalDays, possibleExtraDays } from "@/core/dose";
import { applyPhase, phaseIntervalDays } from "@/core/phases";
import { Button } from "@/components/ui/button";
import { doseWorkKey, regimenWorkId, sheetBasis, sheetBasisChanged, stableJson, effectiveBsa } from "@/core/doseStep";
import { createSheetSaver, dayLink, doneSheetIds, doneSheetToReplace, loadSheets, removeStaleDaySheets, storedAppts, type SavedByGeneration, type SheetSource } from "@/core/sheets";
import { nameKey, nameKeySorted } from "@/core/text";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { sheetNumber } from "@/core/sheetStamp";
import { toast as sonner } from "sonner";
import type { Regimen } from "@/core/types";
import Header from "../components/Header";
import SaveButton from "../components/SaveButton";
import { useSmartNav } from "../smartNav";
import { usePersistence } from "../state/persistence";
import PatientForm from "../steps/PatientForm";
import SavedSheets from "../steps/SavedSheets";
import PatientSearch from "../steps/PatientSearch";
import RegimenSelector from "../steps/RegimenSelector";
import PhaseChooser from "../steps/PhaseChooser";
import RiskCard from "../steps/support/RiskCard";
import SupportiveSelection, { newGroupId, type Grouping } from "../steps/support/SupportiveSelection";
import DoseCalculator, { SHEET_TOAST } from "../steps/doses/DoseCalculator";
import TreatmentDetails from "../steps/TreatmentDetails";
import ReviewStep from "../steps/review/ReviewStep";
import SchedulerBox from "../steps/doses/SchedulerBox";
import { linkOn } from "@/core/link";
import StepBoundary from "../components/StepBoundary";
import { Section, Stepper, WizardProvider, useWizard } from "../wizard/Wizard";

/** Un singur „salvator” de fișe pe aplicație: regenerarea aceleiași fișe o înlocuiește. */
const saveSheet = createSheetSaver();

/**
 * Generarea curentă (auditul 2, 23.12.2026). Stă în afara componentei, ca trecerea Calculator →
 * Programări → Calculator să nu salveze și să nu propună totul din nou (o propunere ștearsă de medic
 * reapărea, iar fișa își pierdea legătura cu programarea).
 */
interface Run {
  /** ce a fost deja salvat / propus, pentru aceeași generare */
  savedSig?: string;
  proposedSig?: string;
  /** fișele scrise de această generare și cele înlocuite de ele (mutarea la alt ciclu) */
  sheets: SavedByGeneration;
  /** `fixed`: cura propunerii a fost tipărită sau efectuată; la alt ciclu, propunerea ei rămâne neatinsă */
  proposal: { src: unknown; who?: string; cycle?: number; fixed?: boolean; apptId?: string; extraIds?: Record<number, string> };
  /** programarea din legătură: fișa se leagă de ea doar pentru primul pacient */
  link?: { id: string; who: string | null };
  addToScheduler: boolean;
  visitDates: Record<number, string>;
  lastToast: string;
  /** fișa a fost tipărită sau exportată */
  done: boolean;
  /** CNP-ul pacientului căruia îi aparțin datele din formular */
  owner: string;
  /** „Nu, corectez datele”: numele și CNP-ul pentru care s-a răspuns deja */
  sameAs: string;
  /** pacientul ultimei fișe salvate (pentru corectarea CNP-ului) */
  saved?: { name: string; cnp: string };
}
const newRun = (link?: Run["link"]): Run => ({ sheets: new Map(), proposal: { src: null }, link, addToScheduler: linkOn(), visitDates: {}, lastToast: "", done: false, owner: "", sameAs: "" });
let run: Run = newRun();
/**
 * Fișele venite din formularul salvat (F5, deblocare, „Reia datele”) sunt deja salvate și propuse: nu se
 * mai scriu o dată (o propunere debifată sau ștearsă de medic reapărea). Id-urile, fără date despre
 * pacient, stau în sessionStorage, ca o schimbare ulterioară a ciclului să mute aceeași propunere.
 */
const restored = new WeakSet<object>();
const RUN_KEY = "oc_run";
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
};
const rememberRun = (treatment: unknown) => {
  try {
    const { proposal, link, addToScheduler, visitDates, done, sheets } = run;
    sessionStorage.setItem(
      RUN_KEY,
      JSON.stringify({ of: hash(stableJson(JSON.parse(JSON.stringify(treatment)))), apptId: proposal.apptId, extraIds: proposal.extraIds, cycle: proposal.cycle, fixed: proposal.fixed, link: link?.id, addToScheduler, visitDates, done, sheets: [...sheets].map(([d, x]) => [d, x.id]) }),
    );
  } catch {
    /* fără sessionStorage */
  }
};
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
const recallRun = (treatment: any) => {
  try {
    const r = JSON.parse(sessionStorage.getItem(RUN_KEY) || "null");
    if (!r || r.of !== hash(stableJson(JSON.parse(JSON.stringify(treatment))))) return;
    run.proposal = { src: treatment, who: patientIdentity(treatment.patient), cycle: r.cycle, fixed: r.fixed, apptId: r.apptId, extraIds: r.extraIds };
    run.addToScheduler = r.addToScheduler !== false;
    run.visitDates = r.visitDates || {};
    run.done = !!r.done;
    if (r.link && !run.link) run.link = { id: r.link, who: patientIdentity(treatment.patient) };
    const who = patientIdentity(treatment.patient) + "|" + (treatment.regimen?.id || "");
    run.sheets = new Map((r.sheets || []).map(([d, id]: [number, string]) => [d, { id, displaced: [], who }]));
  } catch {
    /* date vechi */
  }
};
/** navigarea din programator deja tratată (o remontare a paginii nu o tratează din nou) */
let handledLink = "";
/** identitatea unei generări: aceeași referință = aceeași fișă generată */
const treatmentIds = new WeakMap<object, number>();
let treatmentSeq = 0;
const treatmentId = (t: object) => {
  if (!treatmentIds.has(t)) treatmentIds.set(t, ++treatmentSeq);
  return treatmentIds.get(t);
};
const apptById = (id: string | undefined) => (id ? (storedAppts(localStorage) as { id?: string; cod?: string; cnp?: string; da?: string; st?: string }[]).find((a) => a?.id === id) : undefined);
type LinkAppt = { cod?: string; cnp?: string } | undefined;
/** Programarea e a acestui pacient (nume, în orice ordine, sau CNP)? */
const apptIsFor = (a: LinkAppt, p: { cnp?: unknown; fullName?: unknown } | undefined) => {
  if (!p) return false;
  const cod = a?.cod;
  // programarea ține și CNP-ul (30.12.2026): omonimii nu se confundă
  if (differentCnp(a?.cnp, p.cnp)) return false;
  const digits = String(cod || "").replace(/\D/g, "");
  return (!!nameKeySorted(String(p.fullName || "")) && nameKeySorted(String(p.fullName || "")) === nameKeySorted(String(cod || ""))) || (digits.length === 13 && digits === String(p.cnp || "").replace(/\D/g, ""));
};
/** Există mai mulți pacienți (CNP-uri diferite) cu numele din programare? */
const homonyms = (a: LinkAppt) => {
  if (a?.cnp) return false; // se știe care e
  const cod = a?.cod;
  const k = nameKeySorted(String(cod || ""));
  const all = [...loadPatients().map((p) => ({ n: patientName(p), c: p.cnp })), ...loadSheets().map((s) => ({ n: s.fullName, c: s.cnp }))];
  return !!k && new Set(all.filter((x) => x.c && nameKeySorted(x.n) === k).map((x) => x.c)).size > 1;
};
/** Data din programare, dacă nu a trecut (sau dacă acea cură e deja efectuată); altfel azi. */
const linkDate = (id: string | null | undefined) => {
  const a = apptById(id || undefined);
  const today = localIsoDay(new Date());
  return a && isIsoDay(a.da) && (a.da >= today || a.st === "efectuat" || a.st === "redus") ? a.da : today;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRegimen = Regimen & Record<string, any>;

/** Valorile salvate ale pacientului, în kg și cm (O25: datele vechi în lbs/inch se convertesc). */
function SavedValues({ p }: { p: SavedPatient }) {
  const n = (v: string) => parseFloat(v);
  // Valorile în kg/cm se arată exact cum sunt salvate; doar cele convertite se rotunjesc.
  const one = (x: number) => num(x, 1);
  const w = n(p.weight) > 0 ? `${p.weightUnit === "lbs" ? one(weightKg(n(p.weight), "lbs")) : n(p.weight)} kg` : "necompletată";
  const h = n(p.height) > 0 ? `${p.heightUnit === "inches" ? one(n(p.height) * IN_TO_CM) : n(p.height)} cm` : "necompletată";
  const last = previousCreatinine(p);
  const c = last ? `${last.value.replace(",", ".")} ${last.unit}${last.date ? ` (${formatDate(last.date)})` : ""}; completați valoarea de azi` : "necompletată";
  return (
    <ul className="list-disc pl-5 text-foreground">
      <li>Greutate: {w}</li>
      <li>Înălțime: {h}</li>
      <li>Creatinină: {c}</li>
      <li>Plafon de 2 m² pentru suprafața corporală: {p.bsaCapEnabled ? "pornit" : "oprit"}</li>
    </ul>
  );
}

/**
 * „Fișă nouă” (decizia din 07.12.2026): după confirmare se șterg datele pacientului, schema, premedicația
 * și dozele fișei curente; pacienții salvați, fișele salvate și programările rămân.
 */
function NewSheetButton({ onConfirm, testId }: { onConfirm: () => void; testId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} data-testid={testId}>
        <FilePlus2 className="h-4 w-4 mr-1" aria-hidden="true" />
        Fișă nouă
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent data-testid="confirm-new-sheet">
          <AlertDialogHeader>
            <AlertDialogTitle>Începeți o fișă nouă?</AlertDialogTitle>
            <AlertDialogDescription>
              Se șterg datele pacientului, schema, premedicația și dozele din fișa curentă. Pacienții salvați și programările rămân.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="new-sheet-cancel">Renunț</AlertDialogCancel>
            <AlertDialogAction
              data-testid="new-sheet-ok"
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              Fișă nouă
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function WizardContent({ onNewSheet, picked }: { /** pagina pornește din nou; `picked`: pacientul ales, de confirmat */ onNewSheet: (picked?: SavedPatient) => void; picked: SavedPatient | null }) {
  const { t } = useTranslation();
  const { autoJumpEnabled } = useSmartNav();
  const { goTo, activeStepId } = useWizard();
  const { state, setPatientData, setRegimenData, setSupportiveData, setDoseData, loadCount, markSessionComplete, resetAllData, startPatient } = usePersistence();
  // O23: datele pacientului vin doar din formular (starea salvată); pagina nu le mai scrie înapoi.
  const [addToScheduler, setAdd] = useState(run.addToScheduler);
  const setAddToScheduler = (v: boolean) => {
    run.addToScheduler = v;
    setAdd(v);
  };
  // Fișa generată la pasul 4 (păstrată în stare, ca acum: doseData.treatmentData).
  const [treatment, setTreatment] = useState<any>(() => {
    const td = state.doseData?.treatmentData || null;
    if (td && !run.savedSig) restored.add(td);
    return td;
  });
  // Auditul extern C2 (13.12.2026): amprenta datelor pacientului și a dozelor din momentul generării
  // (sheetBasis); o sesiune salvată înainte nu are amprentă și nu se verifică.
  const [treatmentBasis, setTreatmentBasis] = useState<string | null>(state.doseData?.treatmentBasis ?? null);
  const basisNow = sheetBasis(state.patientData, state.doseWork, state.supportiveData);
  useEffect(() => {
    const td = state.doseData?.treatmentData;
    if (td && td !== treatment) {
      restored.add(td);
      setTreatment(td);
      setTreatmentBasis(state.doseData?.treatmentBasis ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.doseData]);
  useEffect(() => {
    if (treatment)
      setDoseData({
        calculations: treatment.calculatedDrugs || [],
        treatmentData: treatment,
        ...(treatmentBasis ? { treatmentBasis } : {}),
      });
  }, [treatment, treatmentBasis, setDoseData]);
  const [baseRegimen, setBaseRegimen] = useState<AnyRegimen | null>(state.regimenData?.selectedRegimen ?? null);
  // Fazele (release 2, 09.12.2026): schema pentru ciclul curent – medicamentele și ritmul fazei.
  // Faza se propune după numărul ciclului; medicul o poate schimba (regimenData.phaseId).
  const manualPhase: string | null = state.regimenData?.phaseId ?? null;
  // faza aleasă de mână e a pacientului curent: la alt pacient, se revine la faza propusă
  const phaseWho = patientIdentity({ cnp: state.patientData?.cnp, fullName: state.patientData?.fullName });
  const phaseWhoRef = useRef(phaseWho);
  useEffect(() => {
    if (phaseWhoRef.current === phaseWho) return;
    phaseWhoRef.current = phaseWho;
    if (manualPhase) setRegimenData({ phaseId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseWho]);
  const cycleNow = Number(state.patientData?.cycleNumber) || 1;
  const regimen = useMemo<AnyRegimen | null>(() => {
    if (!baseRegimen) return null;
    // schema vine din datele curente: un formular salvat cu versiunea dinainte o avea pe cea veche
    // (de ex. cisplatină 60–80 la SCLC limitat, înlocuită pe 26.12.2026)
    const fresh = CANCER_TYPES.flatMap((c) => c.regimens).find((x) => x.id === baseRegimen.id) as AnyRegimen | undefined;
    const src = fresh || baseRegimen;
    return applyPhase(src, cycleNow, manualPhase) as AnyRegimen;
  }, [baseRegimen, cycleNow, manualPhase]);
  // altă schemă sau altă fază (aleasă de mână) decât cea a fișei generate (auditul 2)
  const otherRegimen = !!treatment && !!treatmentBasis && !!regimen && regimenWorkId(regimen) !== regimenWorkId(treatment.regimen);
  const basisChanged = !!treatment && (sheetBasisChanged(treatmentBasis, basisNow) || otherRegimen);
  // Pasul 3: riscul emetogen, lista aleasă și gruparea PEV (ca acum, păstrate în stare).
  const sd = state.supportiveData;
  const [risk, setRisk] = useState<string>(sd?.emetogenicRiskLevel || "minimal");
  const [premeds, setPremeds] = useState<any[]>(sd?.selectedPremedications || []);
  const [antiemetics, setAntiemetics] = useState<any[]>(sd?.selectedAntiemetics || []);
  const [grouping, setGrouping] = useState<Grouping>(sd?.groupedPremedications || { groups: [], individual: [] });
  // Zilele 8/15 (cetuximab săptămânal, 05.12.2026): premedicația fiecărei zile, aleasă separat.
  // Pornesc goale; „Copiază de la ziua 1/8” le completează; nimic precompletat.
  const extraDayList = useMemo(() => {
    const w = state.doseWork && regimen && state.doseWork.key === doseWorkKey(state.patientData, regimenWorkId(regimen)) ? state.doseWork : undefined;
    return possibleExtraDays(regimen, w?.choices);
  }, [regimen, state.doseWork, state.patientData]);
  // la altă schemă, premedicația zilelor 8/15 a schemei vechi nu se păstrează
  const regimenIdRef = useRef(regimen?.id);
  useEffect(() => {
    if (regimenIdRef.current === regimen?.id) return;
    const first = regimenIdRef.current === undefined;
    regimenIdRef.current = regimen?.id;
    if (!first) setExtraSupport({});
  }, [regimen?.id]);
  // Altă fază (release 2): zilele 8/15 sunt altele, iar premedicația aleasă era pentru medicamentele
  // fazei vechi. Premedicația zilelor 8/15 nu se păstrează; cea a zilei 1 rămâne, cu avertisment.
  const phaseRef = useRef<string | undefined>(regimen?.phase?.id);
  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);
  useEffect(() => {
    const id = regimen?.phase?.id;
    if (phaseRef.current === id) return;
    const before = phaseRef.current;
    phaseRef.current = id;
    if (before === undefined || id === undefined) return;
    setExtraSupport({});
    if (antiemetics.length || premeds.length) {
      const msg = `Faza schemei s-a schimbat (${regimen?.phase?.label}). Premedicația din pasul 3 era aleasă pentru faza anterioară: verificați-o.`;
      setPhaseNotice(msg);
      radixToast({ title: "Altă fază a schemei", description: msg, variant: "destructive" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regimen?.phase?.id]);
  const [supportDay, setSupportDay] = useState(1);
  const [extraSupport, setExtraSupport] = useState<Record<string, { selectedAntiemetics: any[]; groupedPremedications: Grouping; emetogenicRiskLevel?: string }>>(
    sd?.extraDays || {},
  );
  useEffect(() => {
    if (supportDay !== 1 && !extraDayList.includes(supportDay)) setSupportDay(1);
  }, [extraDayList, supportDay]);
  useEffect(() => {
    const d = state.supportiveData;
    if (!d) return;
    if (JSON.stringify(d.extraDays || {}) !== JSON.stringify(extraSupport)) setExtraSupport(d.extraDays || {});
    if (d.emetogenicRiskLevel !== risk) setRisk(d.emetogenicRiskLevel || "minimal");
    if (JSON.stringify(d.selectedPremedications) !== JSON.stringify(premeds)) setPremeds(d.selectedPremedications || []);
    if (JSON.stringify(d.selectedAntiemetics) !== JSON.stringify(antiemetics)) setAntiemetics(d.selectedAntiemetics || []);
    if (JSON.stringify(d.groupedPremedications) !== JSON.stringify(grouping)) setGrouping(d.groupedPremedications || { groups: [], individual: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.supportiveData]);
  // Ca acum: valorile pasului 3 se scriu în stare de la pornire (și la fiecare schimbare).
  useEffect(() => {
    setSupportiveData({
      emetogenicRiskLevel: risk,
      selectedPremedications: premeds,
      selectedAntiemetics: antiemetics,
      groupedPremedications: grouping,
      // doar când există (compatibil cu datele de acum)
      ...(Object.keys(extraSupport).length ? { extraDays: extraSupport } : {}),
    });
  }, [risk, premeds, antiemetics, grouping, extraSupport, setSupportiveData]);
  const dayData = (day: number) => extraSupport[String(day)] || { selectedAntiemetics: [], groupedPremedications: { groups: [], individual: [] } };
  const setDayData = useCallback(
    (day: number, patch: Partial<{ selectedAntiemetics: any[]; groupedPremedications: Grouping; emetogenicRiskLevel: string }>) =>
      setExtraSupport((all) => {
        const cur = all[String(day)] || { selectedAntiemetics: [], groupedPremedications: { groups: [], individual: [] } };
        const next = { ...cur, ...patch };
        return JSON.stringify(next) === JSON.stringify(cur) ? all : { ...all, [String(day)]: next };
      }),
    [],
  );
  /** Copiază premedicația altei zile (grupele PEV primesc id-uri noi, O18). */
  const copyDay = (from: number, to: number) => {
    const src = from === 1 ? { selectedAntiemetics: antiemetics, groupedPremedications: grouping } : dayData(from);
    const groups: Grouping["groups"] = [];
    for (const g of src.groupedPremedications.groups) groups.push({ ...g, id: newGroupId(groups), medications: g.medications.map((m) => ({ ...m })) });
    setDayData(to, {
      selectedAntiemetics: src.selectedAntiemetics.map((m: any) => ({ ...m })),
      groupedPremedications: { groups, individual: src.groupedPremedications.individual.map((m) => ({ ...m })) },
    });
  };
  // Medicamentele zilei 8/15: cele care se mai administrează în acea zi (cu doza de întreținere).
  const dayDrugs = (day: number) =>
    (regimen?.drugs || [])
      .filter((d: any) => (d.extraDays || []).includes(day) || (d.variants || []).some((v: any) => (v.extraDays || []).includes(day)))
      .map((d: any) => {
        const spec = choiceSpecFor({ dosage: d.extraDays ? d.dosage : (d.variants || []).find((v: any) => (v.extraDays || []).includes(day))?.dosage }, 2);
        return { ...d, dosage: String(spec?.kind === "loading" ? spec.options[1].value : d.dosage), day: `Day ${day}` };
      });
  const toAgents = (list: any[]) =>
    list.map((k) => ({
      name: k.name,
      category: k.category || "antiemetic",
      class: k.class,
      dosage: k.dosage,
      unit: k.unit,
      route: k.route,
      timing: k.timing,
      indication: k.indication,
      rationale: k.rationale,
      isRequired: true,
      isStandard: true,
      evidenceLevel: k.evidenceLevel,
      drugSpecific: [],
      administrationDuration: k.administrationDuration,
      weightBased: false,
      notes: k.notes,
      solvent: null,
    }));
  const fromAgents = (list: any[]) =>
    list.map((k) => ({
      name: k.name,
      class: k.class,
      mechanism: k.mechanism || k.class || "",
      dosage: k.dosage,
      unit: k.unit,
      route: k.route,
      timing: k.timing,
      duration: k.duration,
      indication: k.indication,
      evidenceLevel: k.evidenceLevel,
      notes: k.notes,
      category: k.category,
      rationale: k.rationale,
      administrationDuration: k.administrationDuration,
    }));
  const selectedAgents = useMemo(() => toAgents(antiemetics), [antiemetics]);
  const onSelection = useCallback((list: any[]) => {
    setPhaseNotice(null);
    setAntiemetics(fromAgents(list));
  }, []);

  // O24: pacientul încărcat așteaptă confirmarea valorilor; până atunci schema nu se alege.
  const [toConfirm, setToConfirm] = useState<SavedPatient | null>(picked);
  // După „Le modific”, schema din legătură (?regimen=) așteaptă până când utilizatorul
  // părăsește pasul „Date pacient”, ca să fie aleasă cu valorile corectate.
  const [editingValues, setEditingValues] = useState(false);
  useEffect(() => {
    if (editingValues && activeStepId !== "patient") setEditingValues(false);
  }, [editingValues, activeStepId]);

  useEffect(() => {
    const r = state.regimenData?.selectedRegimen;
    if (r && r !== baseRegimen) setBaseRegimen(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.regimenData]);
  useEffect(() => {
    if (baseRegimen) setRegimenData({ selectedRegimen: baseRegimen });
  }, [baseRegimen, setRegimenData]);

  /** Alegerea schemei: cere întâi greutatea, înălțimea, vârsta și sexul pacientului. */
  const selectRegimen = (r: AnyRegimen, stay = false) => {
    if (toConfirm) {
      radixToast({
        title: "Confirmați datele pacientului",
        description: "Răspundeți mai întâi dacă greutatea și înălțimea sunt cele de azi.",
        variant: "destructive",
      });
      return;
    }
    const p = state.patientData;
    if (!(p && p.weight && p.height && p.age && p.sex)) {
      radixToast({
        title: t("index.toasts.patientDataRequired.title"),
        description: t("index.toasts.patientDataRequired.description"),
        variant: "destructive",
      });
      return;
    }
    setBaseRegimen(r);
    // la altă schemă, faza aleasă de mână nu se păstrează
    if (r.id !== baseRegimen?.id) setRegimenData({ phaseId: null });
    radixToast({
      title: t("index.toasts.regimenSelected.title"),
      description: t("index.toasts.regimenSelected.description", {
        name: r.name,
      }),
    });
    if (autoJumpEnabled && !stay) goTo("support");
  };

  // Legătura din programator: #/?regimen=<id>&appt=<id>&cycle=<n>. Schema se alege automat
  // după ce sunt completate datele pacientului; fișa se leagă de programare, iar ciclul din
  // legătură completează numărul ciclului (O19).
  // Fișa cu datele din pasul 5 (ciclul și datele pot fi schimbate după generare).
  const sheet = useMemo(() => {
    if (!treatment) return treatment;
    const pd = state.patientData;
    if (!pd) return treatment;
    // Etapa 6 (auditul final): fișa e a pacientului pentru care a fost generată. Cu alt pacient în
    // formular (de exemplu următorul, după „Gata”), nu se mai salvează și nu se mai propune nimic
    // pentru pacientul anterior.
    const who = patientIdentity({ cnp: pd.cnp, fullName: pd.fullName || fullName(pd.firstName || "", pd.lastName || "") });
    if (who && who !== patientIdentity(treatment.patient)) return null;
    // Ciclul schimbat după generare, la o schemă cu doze care depind de ciclu (încărcare/întreținere,
    // variantele de amivantamab): fișa trebuie generată din nou la „Calcul doze”.
    const newCycle = Number(pd.cycleNumber) || 0;
    if (newCycle && newCycle !== (Number(treatment.patient?.cycleNumber) || 1) && cycleDependent(treatment.regimen)) return null;
    // Auditul extern C2: datele pacientului sau dozele s-au schimbat după generare
    if (basisChanged) return null;
    const now = {
      ...treatment,
      patient: {
        ...treatment.patient,
        cycleNumber: Number(pd.cycleNumber) || Number(treatment.patient?.cycleNumber) || 1, // O17
        treatmentDate: pd.treatmentDate || treatment.patient?.treatmentDate,
        nextCycleDate: pd.nextCycleDate ?? treatment.patient?.nextCycleDate,
      },
    };
    return { ...now, sheetNo: sheetNumber(now) };
  }, [treatment, state.patientData, basisChanged]);

  // Etapa 6: când fișa nu mai e valabilă pentru ciclul ales, medicul află de ce
  const cycleBlocked = !!treatment && !sheet && !!state.patientData && (() => {
    const pd = state.patientData;
    const who = patientIdentity({ cnp: pd.cnp, fullName: pd.fullName || fullName(pd.firstName || "", pd.lastName || "") });
    return (
      (!who || who === patientIdentity(treatment.patient)) &&
      Number(pd.cycleNumber) !== (Number(treatment.patient?.cycleNumber) || 1) &&
      // doar la schemele cu doze care depind de ciclu (auditul extern: altfel mesajul ar fi fals)
      cycleDependent(treatment.regimen)
    );
  })();
  // (fără mesaj trecător: avertismentul apare la pasul 6, ca să nu apară la fiecare tastă la pasul 1)
  const basisBlocked = basisChanged && !cycleBlocked && (() => {
    const pd = state.patientData;
    const who = pd && patientIdentity({ cnp: pd.cnp, fullName: pd.fullName || fullName(pd.firstName || "", pd.lastName || "") });
    return !who || who === patientIdentity(treatment.patient);
  })();
  useEffect(() => {
    if (cycleBlocked)
      radixToast({
        variant: "destructive",
        title: "Generați din nou fișa",
        description: "Ciclul s-a schimbat după generarea fișei, iar dozele acestei scheme depind de ciclu. Fișa nu se salvează până nu o generați din nou la „Calcul doze”.",
      });
  }, [cycleBlocked]);

  const [visitDates, setVisitDates] = useState<Record<number, string>>(run.visitDates);
  const mainSavedAt = useRef(0);
  const [relink, setRelink] = useState(0);
  // B-13 (01.01.2027): fișa care nu s-a putut salva se spune pe față; mesajul rămâne la „Revizuire & Print”
  const [saveError, setSaveError] = useState("");
  const cnpToasted = useRef(new Set<string>());
  /** Salvează fișele zilelor 8/15, legate de vizitele lor (dacă sunt propuse). */
  const saveExtraSheets = (c: any, ids: Record<number, string>, dates: Record<number, string> = run.visitDates): number[] => {
    const failed: number[] = [];
    if (!Array.isArray(c?.extraSheets)) return failed;
    for (const es of c.extraSheets) {
      try {
        // legătura cu vizita: cea nouă sau, altfel, cea pe care fișa zilei o avea deja
        const link = ids[es.day] ?? dayLink(loadSheets(), c.patient, c.regimen?.id || "", Number(c.patient?.cycleNumber) || 1, es.day, dates[es.day] || (isIsoDay(c.patient?.treatmentDate) ? addDays(c.patient.treatmentDate, es.day - 1) : undefined));
        saveSheet(
          {
            ...c,
            // data fișei e ziua respectivă a ciclului (etapa 3), ca pe fișa tipărită
            // (sau data vizitei propuse, când ziua teoretică e liberă ori ocupată; auditul 2)
            patient: isIsoDay(c.patient?.treatmentDate) ? { ...c.patient, treatmentDate: dates[es.day] || addDays(c.patient.treatmentDate, es.day - 1) } : c.patient,
            calculatedDrugs: es.calculatedDrugs,
            premedications: es.premedications,
            solventGroups: es.solventGroups,
            day: es.day,
          } as SheetSource,
          link,
          localStorage,
          (mainSavedAt.current || Date.now()) - es.day,
          run.sheets,
        );
      } catch (e) {
        console.warn("Fișa zilei " + es.day + " nu a putut fi salvată", e);
        failed.push(es.day);
      }
    }
    return failed;
  };
  // La fiecare fișă: se salvează local (legată de programarea din legătură, doar pentru
  // pacientul pentru care s-a deschis calculatorul) și pacientul intră în lista salvată.
  useEffect(() => {
    const c = sheet;
    if (!c || !Array.isArray(c.calculatedDrugs) || !c.calculatedDrugs.length || !c.patient?.fullName) return;
    const sig = treatmentId(treatment) + stableJson(c.patient);
    if (run.savedSig === sig) return;
    if (restored.has(treatment)) {
      restored.delete(treatment);
      recallRun(treatment);
      run.saved = { name: nameKey(treatment.patient?.fullName), cnp: String(treatment.patient?.cnp || "") };
      run.savedSig = sig;
      run.proposedSig = treatmentId(treatment) + "|" + run.addToScheduler + stableJson(c.patient);
      setAdd(run.addToScheduler);
      setVisitDates(run.visitDates);
      // dacă fișa sau pacientul lipsesc din stocare (intrare deteriorată), se salvează din nou
      const mine = nameKey(c.patient.fullName);
      const cyc = Number(c.patient.cycleNumber) || 1;
      if (loadSheets().some((x) => nameKey(x.fullName) === mine && x.regimenId === c.regimen?.id && x.cycle === cyc) && loadPatients().some((x) => nameKey(patientName(x)) === mine)) return;
    }
    run.savedSig = sig;
    const notSaved = (what: string) => {
      run.savedSig = undefined; // la următoarea modificare sau la „Salvează din nou” se încearcă iar
      const msg = `${what} Dozele cumulative vor fi incomplete.`;
      setSaveError(msg);
      // același id cu „generată cu succes”: mesajul roșu îl înlocuiește
      sonner.error(what, { id: SHEET_TOAST, description: "Dozele cumulative vor fi incomplete. Încercați din nou la pasul 6.", duration: 20000, className: "!bg-destructive !text-destructive-foreground", descriptionClassName: "!text-destructive-foreground" });
    };
    setSaveError("");
    let mainSaved = false;
    try {
      // Auditul 2 (3): ciclul sau data schimbate la pasul 5 duc fișa peste cea a unei cure efectuate
      const g = treatment.patient || {};
      const moved = Number(c.patient.cycleNumber) !== (Number(g.cycleNumber) || 1) || c.patient.treatmentDate !== g.treatmentDate;
      const over = moved ? doneSheetToReplace(loadSheets(), storedAppts(localStorage), { ...c.patient, regimenId: c.regimen?.id, cycle: Number(c.patient.cycleNumber) || 1 }) : null;
      if (over && over.id !== run.sheets.get(1)?.id) {
        radixToast({
          variant: "destructive",
          title: "Fișa NU a fost salvată",
          description: `Ciclul ${over.cycle} al acestei scheme este deja marcat „efectuat”${isIsoDay(over.treatmentDate) ? ` (fișa din ${dmy(over.treatmentDate)})` : ""}. Verificați numărul ciclului; ca să înlocuiți fișa efectuată, generați-o din nou la „Calcul doze”.`,
        });
        return;
      }
      // CNP corectat la același pacient (cel vechi era greșit sau medicul a răspuns „corectez datele”):
      // fișa, legătura și propunerea trec la CNP-ul nou; altfel farmacia primea dozele fișei vechi
      const me = { name: nameKey(c.patient.fullName), cnp: String(c.patient.cnp || "") };
      const was = run.saved;
      if (was && was.cnp !== me.cnp && was.name === me.name && (!validateCnp(was.cnp).isValid || run.sameAs === me.name + "|" + me.cnp)) {
        const who = patientIdentity(c.patient);
        for (const x of run.sheets.values()) x.who = who + "|" + (c.regimen?.id || "");
        if (run.link?.who) run.link.who = who;
        run.proposal.who = who;
      }
      run.saved = me;
      // cura fișei dinainte e deja efectuată: vizitele și propunerea ei nu se mută la alt ciclu
      const prevId = run.sheets.get(1)?.id;
      if (prevId && doneSheetIds(loadSheets(), storedAppts(localStorage)).has(prevId)) run.proposal.fixed = true;
      const planned = (storedAppts(localStorage) as { cod?: string; pid?: string; cn?: number; zi?: number; da?: string; st?: string }[]).find(
        (a) => a?.st === "programat" && !(Number(a.zi) > 1) && a.pid === c.regimen?.id && Number(a.cn) === (Number(c.patient.cycleNumber) || 1) && nameKey(a.cod) === me.name,
      );
      if (planned && isIsoDay(planned.da) && isIsoDay(c.patient.treatmentDate) && planned.da > addDays(c.patient.treatmentDate, 3))
        radixToast({
          title: "Verificați data tratamentului",
          description: `Ciclul ${planned.cn} este în programator pe ${dmy(planned.da)}, iar data de pe fișă este ${dmy(c.patient.treatmentDate)}.`,
        });
      const link = (() => {
        const L = run.link;
        if (!L) return undefined;
        const who = patientIdentity(c.patient);
        if (L.who === null || L.who === who) {
          L.who = who;
          // fișa altui ciclu nu se leagă de programare (i-ar înlocui fișa)
          const a = apptById(L.id) as { cn?: number } | undefined;
          if (a?.cn && Number(a.cn) !== (Number(c.patient.cycleNumber) || 1)) {
            radixToast({ title: "Fișa nu a fost legată de programare", description: `Programarea din care s-a deschis calculatorul este pentru ciclul ${a.cn}, iar fișa este pentru ciclul ${Number(c.patient.cycleNumber) || 1}.` });
            return undefined;
          }
          // o vizită din ziua 8/15 are fișa ei: fișa zilei 1 nu se leagă de ea (05.12.2026)
          if (apptDay(L.id) > 1) {
            radixToast({
              variant: "destructive",
              title: "Fișa zilei 1 NU a fost legată de programare",
              description: "Programarea din care s-a deschis calculatorul este o vizită din ziua 8 sau 15; aceasta primește fișa ei separată.",
            });
            return undefined;
          }
          return L.id;
        }
        run.link = undefined;
        radixToast({
          variant: "destructive",
          title: "Fișa NU a fost legată de programare",
          description: "Pacientul diferă de cel pentru care calculatorul a fost deschis din Programări. Fișa e salvată fără legătură.",
        });
        return undefined;
      })();
      const rec = saveSheet(c as SheetSource, link, localStorage, Date.now(), run.sheets);
      mainSavedAt.current = rec.savedAt;
      mainSaved = true;
      // fără programator: fișele zilelor omise acum (8/15), rămase de la generarea dinainte a acestei cure, se scot
      if (!linkOn())
        removeStaleDaySheets(c.patient, c.regimen?.id || "", Number(c.patient.cycleNumber) || 1, (c.extraSheets || []).map((x: { day: number }) => Number(x.day)), () => false, localStorage, isIsoDay(c.patient.treatmentDate) ? c.patient.treatmentDate : undefined);
      // Fișele zilelor 8/15 (05.12.2026): salvate separat, cu o oră de salvare înaintea fișei
      // zilei 1, ca programatorul vechi să lege tot fișa zilei 1 de programarea zilei 1.
      const failed = saveExtraSheets(c, {});
      if (failed.length) notSaved(`${failed.length > 1 ? "Fișele zilelor" : "Fișa zilei"} ${failed.join(", ")} NU ${failed.length > 1 ? "au fost salvate" : "a fost salvată"}.`);
      rememberRun(treatment);
    } catch (e) {
      console.warn("Fișa nu a putut fi salvată local", e);
      if (!mainSaved) notSaved("Fișa NU a fost salvată.");
    }
    try {
      // creatinina, unitatea ei și plafonul de 2 m² nu sunt pe fișă: se iau din formularul aceluiași pacient (B-02)
      const pd = state.patientData;
      const clinical = pd && patientIdentity(pd) === patientIdentity(c.patient) ? { creatinine: pd.creatinine, creatinineUnit: pd.creatinineUnit, bsaCapEnabled: pd.bsaCapEnabled } : {};
      const rec = c.patient && patientRecord({ ...c.patient, ...clinical }, c.regimen?.id && c.regimen.name ? { id: c.regimen.id, name: c.regimen.name } : undefined);
      if (rec) {
        const list = loadPatients();
        // auditul extern M10: nu se înlocuiește fără confirmare un alt pacient cu același CNP
        const other = cnpOwnedByOther(list, rec.cnp, rec);
        if (other) {
          // o singură dată pentru același CNP și același nume (fișa se recalculează des)
          const warnKey = `${rec.cnp}|${patientName(rec)}`;
          if (!cnpToasted.current.has(warnKey)) {
            cnpToasted.current.add(warnKey);
            radixToast({
              variant: "destructive",
              title: "Pacientul nu a fost salvat în listă",
              description: `CNP-ul ${rec.cnp} este salvat la pacientul ${patientName(other)}. Verificați CNP-ul; pentru a înlocui înregistrarea, folosiți „Salvează” la pasul 1.`,
            });
          }
        } else {
          const msg = droppedPatientsMessage(savePatients(upsertPatient(list, rec)));
          if (msg) radixToast({ title: "Lista pacienților salvați", description: msg });
        }
      }
    } catch (e) {
      console.warn("Pacientul nu a putut fi salvat local", e);
    }
  }, [sheet, relink]);

  // Ciclul următor se propune în programator („de confirmat”); debifarea retrage propunerea.
  // Fără legătura cu programatorul (30.12.2026) nu se propune nimic.
  useEffect(() => {
    if (!linkOn()) return;
    const c = sheet;
    if (!c || !Array.isArray(c.calculatedDrugs) || !c.calculatedDrugs.length || !c.patient?.fullName) return;
    // Auditul 2 (N8): aceeași fișă, deja propusă (revenire din Programări) – nu se propune din nou
    const done = treatmentId(treatment) + "|" + addToScheduler + stableJson(c.patient);
    if (run.proposedSig === done) return;
    run.proposedSig = done;
    // fișa regenerată pentru același pacient actualizează propunerea celei dinainte (verificarea, 10)
    const owner = patientIdentity(c.patient);
    if (run.proposal.src !== treatment) run.proposal = run.proposal.who === owner ? { ...run.proposal, src: treatment } : { src: treatment };
    const cyc = Number(c.patient.cycleNumber) || 1;
    if (run.proposal.fixed && run.proposal.cycle !== cyc) run.proposal = { src: treatment };
    run.proposal.who = owner;
    run.proposal.cycle = cyc;
    const days = new Set((c.extraSheets || []).map((x: any) => Number(x.day)));
    for (const [d, id] of Object.entries(run.proposal.extraIds || {}))
      if (!days.has(Number(d))) {
        withdrawProposal(id);
        delete run.proposal.extraIds![Number(d)];
      }
    const showVisits = (dates: Record<number, string>) => {
      run.visitDates = dates;
      setVisitDates((d) => (stableJson(d) === stableJson(dates) ? d : dates));
    };
    if (!addToScheduler) {
      // retrage și vizitele propuse pentru zilele 8/15 (cele confirmate rămân, cu fișa lor)
      const extraIds = run.proposal.extraIds || {};
      run.proposal.extraIds = undefined;
      const withdrawn: Record<number, string> = {};
      for (const [day, x] of Object.entries(extraIds)) {
        try {
          if (withdrawProposal(x)) withdrawn[Number(day)] = x;
        } catch (e) {
          console.warn(e);
        }
      }
      // fișele zilelor retrase rămân salvate, fără legătură
      showVisits({});
      for (const es of c.extraSheets || [])
        if (Number(es.day) in withdrawn)
          saveSheet(
            {
              ...c,
              patient: isIsoDay(c.patient?.treatmentDate) ? { ...c.patient, treatmentDate: addDays(c.patient.treatmentDate, es.day - 1) } : c.patient,
              calculatedDrugs: es.calculatedDrugs,
              premedications: es.premedications,
              solventGroups: es.solventGroups,
              day: es.day,
            } as SheetSource,
            undefined,
            localStorage,
            (mainSavedAt.current || Date.now()) - es.day,
            run.sheets,
          );
      const id = run.proposal.apptId;
      if (id) {
        run.proposal.apptId = undefined;
        try {
          if (withdrawProposal(id))
            radixToast({
              title: t("index.toasts.withdrawn", {
                defaultValue: "Propunerea din programator a fost retrasă",
              }),
            });
        } catch (e) {
          console.warn(e);
        }
      }
      return;
    }
    let k: ReturnType<typeof proposeNextCycle>;
    try {
      k = proposeNextCycle(c, localStorage, {
        replaceId: run.proposal.apptId,
      });
    } catch (e) {
      console.warn("Ciclul următor nu a putut fi propus în programator", e);
      return;
    }
    if (k.status === "ok") run.proposal.apptId = k.appt.id;
    else if (run.proposal.apptId) {
      const id = run.proposal.apptId;
      run.proposal.apptId = undefined;
      try {
        withdrawProposal(id);
      } catch (e) {
        console.warn(e);
      }
    }
    // Vizitele din zilele 8/15 (05.12.2026), cu fișele lor legate de ele. Zilele care nu mai sunt
    // pe fișa nouă (de ex. cetuximab trecut la 2 săptămâni): propunerile se retrag, fișele se scot;
    // o vizită deja confirmată rămâne, cu un avertisment.
    let extraMsg = "";
    try {
      const keepDays = (Array.isArray(c.extraSheets) ? c.extraSheets : []).map((x: any) => Number(x.day));
      const stale = staleExtraDays(c, keepDays);
      const confirmedIds = new Set(stale.confirmed.map((a) => a.id));
      removeStaleDaySheets(c.patient, c.regimen?.id || "", Number(c.patient?.cycleNumber) || 1, keepDays, (id) => confirmedIds.has(id));
      if (stale.confirmed.length)
        radixToast({
          variant: "destructive",
          title: "Vizite confirmate care nu mai sunt pe fișă",
          description: `În programator sunt confirmate vizite pentru ${stale.confirmed.map((a) => `ziua ${a.zi} (${dmy(a.da)})`).join(", ")}, dar fișa nouă nu le mai are. Anulează-le în programator dacă nu mai sunt necesare.`,
        });
    } catch (e) {
      console.warn(e);
    }
    if (Array.isArray(c.extraSheets) && c.extraSheets.length) {
      try {
        const res = proposeExtraDays(c, localStorage, { replaceIds: run.proposal.extraIds });
        const ids: Record<number, string> = {};
        // și vizitele deja confirmate („exists”): fișa zilei rămâne legată de ele
        for (const x of res) if ((x.status === "ok" || x.status === "exists") && x.appt) ids[x.day] = x.appt.id;
        run.proposal.extraIds = Object.fromEntries(res.filter((x) => x.status === "ok" && x.appt).map((x) => [x.day, x.appt!.id]));
        const dates: Record<number, string> = {};
        for (const x of res) if (x.appt && isIsoDay(x.appt.da)) dates[x.day] = x.appt.da;
        showVisits(dates);
        saveExtraSheets(c, ids, dates);
        extraMsg = res
          .map((x) => (x.status === "ok" ? `ziua ${x.day}: ${dmy(x.appt!.da)}, ora ${x.appt!.ti}${x.target && x.target !== x.appt!.da ? ` (la ${dmy(x.target)} nu se poate: zi liberă, blocată sau fără loc)` : ""}` : x.status === "noSlot" ? `ziua ${x.day}: nu s-a găsit loc` : x.status === "exists" ? `ziua ${x.day}: deja programată` : ""))
          .filter(Boolean)
          .join("; ");
      } catch (e) {
        console.warn("Zilele 8/15 nu au putut fi propuse în programator", e);
      }
    }
    const sig = `${c.patient.fullName}|${c.regimen?.id}|${c.patient.cycleNumber}|${k.status}|${k.status === "ok" ? k.appt.da + k.appt.ti : ""}|${extraMsg}`;
    if (run.lastToast === sig) return;
    run.lastToast = sig;
    if (extraMsg)
      radixToast({
        title: "Vizitele din zilele 8/15 au fost propuse în programator",
        description: `${extraMsg}. Rămân „de confirmat” până le confirmi în programator.`,
      });
    if (k.status === "ok")
      radixToast({
        title: t("index.toasts.scheduled.title", {
          defaultValue: "Ciclul următor a fost propus în programator",
        }),
        description: t("index.toasts.scheduled.description", {
          defaultValue: "Ciclul {{n}}: {{date}}, ora {{time}}, pat {{bed}}. Rămâne „de confirmat” până îl confirmi în programator.{{shift}}",
          n: k.appt.cn,
          date: dmy(k.appt.da),
          time: k.appt.ti,
          bed: k.appt.loc,
          shift: k.appt.da !== k.target ? ` (la ${dmy(k.target)} nu se poate: zi liberă, blocată sau fără loc)` : "",
        }),
      });
    else if (k.status === "needDate")
      radixToast({
        variant: "destructive",
        title: t("index.toasts.needNextDate.title", {
          defaultValue: "Alege data următorului ciclu",
        }),
        description: t("index.toasts.needNextDate.description", {
          defaultValue: "Schema nu are un interval cunoscut. Alege data în pasul „Detalii tratament”, ca ciclul să fie propus în programator.",
        }),
      });
    else if (k.status === "noSlot")
      radixToast({
        variant: "destructive",
        title: t("index.toasts.noSlot.title", {
          defaultValue: "Nu s-a găsit loc în programator",
        }),
        description: t("index.toasts.noSlot.description", {
          defaultValue: "Niciun loc liber în 14 zile după {{date}}. Programează manual.",
          date: dmy(k.target),
        }),
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, addToScheduler, treatment]);
  // după salvare și propunere: id-urile lor, pentru o reîncărcare a paginii
  useEffect(() => {
    if (treatment && run.savedSig) rememberRun(treatment);
  }, [sheet, addToScheduler, treatment]);

  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const apptParam = params.get("appt");
  // O19: ciclul din legătură completează numărul ciclului (modificabil în pasul 5).
  // Se aplică din nou după „Reia datele” (starea e înlocuită), cât timp legătura e activă.
  const cycleParam = params.get("cycle");
  const linkCycle = cycleParam && /^\d+$/.test(cycleParam) && +cycleParam > 0 && +cycleParam < 100 ? +cycleParam : null;
  /** ciclul și data din programarea din care s-a deschis calculatorul */
  const fromLink = (): Record<string, unknown> => ({ ...(linkCycle ? { cycleNumber: linkCycle } : {}), ...(apptParam ? { treatmentDate: linkDate(apptParam) } : {}) });
  // Auditul 2 (N1): calculatorul deschis dintr-o programare pornește cu fișa acelei programări. Datele
  // altui pacient (sau ale altui ciclu) rămase în formular nu se mai salvează la ea.
  /** legătura refuzată („Rămân la fișa curentă”): nici schema ei nu se mai alege, până dispare din adresă */
  const linkDeclined = useRef("");
  const [linkConflict, setLinkConflict] = useState<{ cod: string } | null>(null);
  const openFromLink = () => {
    const p = state.patientData;
    const appt = apptById(apptParam || undefined);
    const cod = appt?.cod;
    const twins = homonyms(appt);
    const samePatient = !twins && apptIsFor(appt, p);
    handledLink = location.key + apptParam;
    run = newRun({ id: apptParam!, who: null });
    const last = samePatient && p ? patientRecord(p) : null;
    // aceeași persoană, altă cură: creatinina se completează din nou, ca la pacientul ales din căutare
    startPatient(samePatient ? { ...p, creatinine: "", previousCreatinine: (last && previousCreatinine(last)) || p?.previousCreatinine || null, nextCycleDate: undefined, nextCycleManual: false, ...fromLink() } : fromLink());
    if (twins)
      radixToast({
        variant: "destructive",
        title: "Mai mulți pacienți cu acest nume",
        description: `Pentru programarea „${cod}” există pacienți cu CNP-uri diferite. Alegeți pacientul din căutare și verificați CNP-ul.`,
      });
    // același pacient, altă cură: valorile din formular se confirmă din nou (O24)
    onNewSheet(last || undefined);
  };
  const formHas = !!(state.patientData?.fullName || state.patientData?.cnp || state.patientData?.weight || state.regimenData?.selectedRegimen);
  useEffect(() => {
    if (!apptParam || handledLink === location.key + apptParam) return;
    const p = state.patientData;
    const appt = apptById(apptParam);
    if (!formHas) {
      handledLink = location.key + apptParam;
      run = newRun({ id: apptParam, who: null });
      setPatientData(fromLink());
      return;
    }
    if (!homonyms(appt) && apptIsFor(appt, p) && Number(p?.cycleNumber) === linkCycle && baseRegimen?.id === params.get("regimen")) {
      // aceeași fișă, redeschisă din programarea ei
      handledLink = location.key + apptParam;
      if (run.link?.id !== apptParam) {
        run.link = { id: apptParam, who: null };
        run.savedSig = undefined;
        setRelink((n) => n + 1); // fișa existentă se leagă acum, fără o nouă generare
      }
      setParams({}, { replace: true });
      return;
    }
    // un formular început și fără fișă generată nu se golește fără întrebare
    if (!apptIsFor(appt, p) && !treatment && !state.isSessionComplete && (p?.fullName || p?.cnp)) setLinkConflict({ cod: String(appt?.cod || "altă programare") });
    else openFromLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apptParam, location.key]);
  const loadedOnce = useRef(false);
  useEffect(() => {
    const first = !loadedOnce.current;
    loadedOnce.current = true;
    if (!linkCycle) return;
    if (!apptParam) return setPatientData(fromLink());
    if (first) return; // tratat mai sus
    // „Reia datele” cu legătura activă: fișa reluată e a altui pacient – legătura nu i se aplică
    const p = state.patientData;
    if ((p?.fullName || p?.cnp) && !apptIsFor(apptById(apptParam), p)) {
      run.link = undefined;
      setParams({}, { replace: true });
    } else setPatientData(fromLink());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadCount, setPatientData]);
  const regimenParam = params.get("regimen");
  const announced = useRef(false);
  useEffect(() => {
    if (!regimenParam || regimen || toConfirm || editingValues || linkConflict || linkDeclined.current === location.key + apptParam) return;
    // întâi se tratează programarea din legătură (mai sus): poate fi a altui pacient decât cel din formular
    if (apptParam && handledLink !== location.key + apptParam) return;
    const r = CANCER_TYPES.flatMap((c) => c.regimens).find((x) => x.id === regimenParam) as AnyRegimen | undefined;
    if (!r) return;
    const p = state.patientData;
    if (p && p.weight && p.height && p.age && p.sex) {
      // pacient reluat: rămâne la pasul 1 până se completează creatinina de azi
      selectRegimen(r, !p.creatinine && !!p.previousCreatinine);
      setParams({}, { replace: true });
    } else if (!announced.current) {
      announced.current = true;
      radixToast({
        title: t("index.toasts.deepLinkPending.title", {
          defaultValue: "Schemă pregătită",
        }),
        description: t("index.toasts.deepLinkPending.description", {
          defaultValue: "Completează datele pacientului; schema {{name}} va fi selectată automat.",
          name: r.name,
        }),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regimenParam, state.patientData, regimen, toConfirm, editingValues, linkConflict]);

  const savePatient = () => {
    const r = state.patientData && patientRecord(state.patientData, regimen ? { id: regimen.id, name: regimen.name } : undefined);
    if (!r) return;
    const list = loadPatients();
    const other = cnpOwnedByOther(list, r.cnp, r);
    if (other && !window.confirm(`CNP-ul ${r.cnp} este salvat la pacientul ${patientName(other)}. Dacă salvați, înregistrarea lui ${patientName(other)} va fi înlocuită cu ${patientName(r)}, iar dozele cumulative se vor aduna pe același CNP. Salvați totuși?`)) return;
    const msg = droppedPatientsMessage(savePatients(upsertPatient(list, keepTreatment(list, r))));
    if (msg) radixToast({ title: "Lista pacienților salvați", description: msg });
  };

  const newSheet = () => {
    resetAllData();
    run = newRun();
    setParams({}, { replace: true });
    onNewSheet();
  };

  /** Alt pacient, ales din căutare: fișă curată, cu valorile salvate de confirmat. */
  const pickPatient = (p: SavedPatient, data: Record<string, unknown>) => {
    const appt = apptParam ? apptById(apptParam) : undefined;
    run = newRun(apptParam ? { id: apptParam, who: null } : undefined);
    startPatient({ ...data, ...fromLink() });
    // programarea pe alt nume (nu un cod): medicul vede imediat
    if (appt && /\p{L}{2,}\s+\p{L}{2,}/u.test(String(appt.cod || "")) && !apptIsFor(appt, { cnp: p.cnp, fullName: patientName(p) }))
      radixToast({
        variant: "destructive",
        title: "Alt pacient decât în programare",
        description: `Calculatorul a fost deschis din programarea „${appt.cod}”${appt.cnp ? ` (CNP ${appt.cnp})` : ""}, iar pacientul ales este ${patientName(p)}${appt.cnp ? ` (CNP ${p.cnp})` : ""}. Verificați înainte de a genera fișa.`,
      });
    if (!regimenParam && p.lastRegimenId) setParams({ regimen: p.lastRegimenId });
    onNewSheet(p);
  };

  // Auditul 2 (1): alt pacient scris peste cel dinainte. La un CNP valid diferit (sau la alt nume după ce
  // fișa a fost tipărită) aplicația întreabă; „pacient nou” golește tot ce ținea de pacientul vechi.
  const [otherPatient, setOtherPatient] = useState<"cnp" | "name" | null>(null);
  const validCnp = validateCnp(state.patientData?.cnp || "").isValid ? String(state.patientData!.cnp) : "";
  const sheetCnp = String(treatment?.patient?.cnp || "");
  useEffect(() => {
    // proprietarul rămâne și după Calculator → Programări → Calculator (starea `run`)
    if (!run.owner && validateCnp(sheetCnp).isValid) run.owner = sheetCnp;
    if (!validCnp || run.owner === validCnp) return;
    if (run.owner && (baseRegimen || treatment || state.patientData?.weight || state.patientData?.creatinine)) setOtherPatient("cnp");
    else run.owner = validCnp;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validCnp, sheetCnp]);
  // alt nume ȘI alt CNP (chiar greșit sau gol) decât pe fișa generată: aproape sigur alt pacient
  const cnpNow = String(state.patientData?.cnp || "");
  const nameNow = nameKey(state.patientData?.fullName);
  const whoNow = nameNow + "|" + cnpNow;
  useEffect(() => {
    if (!treatment || otherPatient || !nameNow || run.sameAs === whoNow) return;
    if (nameNow === nameKey(treatment.patient?.fullName) || cnpNow === sheetCnp) return;
    if (cnpNow.length >= 13 || activeStepId !== "patient") setOtherPatient("cnp");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whoNow, activeStepId, treatment]);
  const onNameLeft = () => {
    const p = state.patientData;
    if (!run.done || !treatment || !p?.fullName || otherPatient) return;
    const k = nameKey(p.fullName);
    if (k === nameKey(treatment.patient?.fullName) || run.sameAs === whoNow || p.cnp !== treatment.patient?.cnp) return;
    setOtherPatient("name");
  };
  const startOther = () => {
    const p = state.patientData || {};
    const sameName = !!treatment && nameKey(p.fullName) === nameKey(treatment.patient?.fullName);
    const cnp = otherPatient === "cnp" ? p.cnp : "";
    const info = cnpBirthInfo(cnp);
    const today = localIsoDay(new Date());
    const age = info ? ageOn(info.birthDate, today) : null;
    const names = sameName && otherPatient === "cnp" ? {} : { firstName: p.firstName, lastName: p.lastName, fullName: p.fullName };
    run = newRun();
    setParams({}, { replace: true });
    startPatient({ ...names, cnp, ...(info ? { sex: info.sex } : {}), ...(age !== null ? { age: String(age) } : {}), cycleNumber: 1, treatmentDate: today });
    onNewSheet();
  };

  const pd = state.patientData;
  // intervalul ales prin variantă (pembrolizumab 400 mg → 42 de zile), din dozele pacientului curent
  const work = state.doseWork && regimen && state.doseWork.key === doseWorkKey(pd, regimenWorkId(regimen)) ? state.doseWork : undefined;
  // intervalul variantei sau, într-o fază cu ritm propriu (întreținere la 28/42 de zile), al fazei
  const intervalDays = chosenIntervalDays(regimen, work?.choices) ?? phaseIntervalDays(regimen);
  // recitite când se schimbă pacientul, pasul sau fișa
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const savedSheets = useMemo(() => (pd?.fullName ? loadSheets() : []), [pd?.fullName, pd?.cnp, activeStepId, sheet, saveError]);
  const pdWeight = pd ? weightKg(parseFloat(pd.weight), pd.weightUnit) : 0;
  const premedPatient = { bsa: effectiveBsa(Number(pd?.bsa) || 0, pd?.bsaCapEnabled), weight: pdWeight };

  // data vizitelor propuse apare și pe fișele zilelor 8/15 tipărite (auditul 2, N14)
  const sheetToPrint = useMemo(
    () => (sheet?.extraSheets?.some((x: any) => visitDates[x.day]) ? { ...sheet, extraSheets: sheet.extraSheets.map((x: any) => (visitDates[x.day] ? { ...x, visitDate: visitDates[x.day] } : x)) } : sheet),
    [sheet, visitDates],
  );

  return (
    <main className="container mx-auto px-4 py-6 space-y-6">
      <div className="flex justify-end">
        <NewSheetButton testId="new-sheet" onConfirm={newSheet} />
      </div>
      <Stepper />
      <Section id="patient" title={t("wizard.steps.patient", { defaultValue: "Patient data" })}>
        <StepBoundary name="Date pacient">
          <div className="space-y-4">
            <PatientSearch
              currentRegimen={regimen ? { id: regimen.id, name: regimen.name } : null}
              onPicked={pickPatient}
            />
            <PatientForm key={loadCount} onNameLeft={onNameLeft} />
            <SavedSheets sheets={savedSheets} patient={state.patientData} />
            <SaveButton testId="save-patient" onSaved={savePatient} />
          </div>
        </StepBoundary>
      </Section>
      <Section id="regimen" title={t("wizard.steps.regimen", { defaultValue: "Regimen selection" })}>
        <StepBoundary name="Selectare regim">
          <RegimenSelector onRegimenSelect={selectRegimen} />
          {regimen && baseRegimen && <PhaseChooser regimen={regimen} base={baseRegimen} cycle={cycleNow} manual={manualPhase} onChange={(id) => setRegimenData({ phaseId: id })} />}
        </StepBoundary>
      </Section>
      <Section id="support" title={t("wizard.steps.support", { defaultValue: "Supportive care" })}>
        <StepBoundary name="Îngrijiri suportive">
          {regimen ? (
            <div className="space-y-6">
              {extraDayList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Ziua din ciclu" data-testid="support-days">
                  {[1, ...extraDayList].map((d) => (
                    <Button key={d} type="button" size="sm" role="tab" aria-selected={supportDay === d} variant={supportDay === d ? "default" : "outline"} onClick={() => setSupportDay(d)}>
                      Ziua {d}
                    </Button>
                  ))}
                  <span className="text-xs text-muted-foreground">Premedicația se alege separat pentru fiecare zi cu administrare.</span>
                </div>
              )}
              {phaseNotice && (
                <div className="rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900" role="alert" data-testid="phase-premed-notice">
                  ⚠ {phaseNotice}{" "}
                  <button type="button" className="underline" onClick={() => setPhaseNotice(null)}>
                    Am verificat
                  </button>
                </div>
              )}
              {supportDay === 1 ? (
                <>
                  <RiskCard drugs={regimen.drugs.filter((d: any) => !d.skipDay1)} onRiskLevelChange={setRisk} />
                  <SupportiveSelection selectedAgents={selectedAgents} onSelectionChange={onSelection} groupedPremedications={grouping} onGroupingChange={setGrouping} patient={premedPatient} />
                </>
              ) : (
                <div className="space-y-6" data-testid={`support-day-${supportDay}`}>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => copyDay(1, supportDay)} data-testid="copy-from-1">
                      Copiază de la ziua 1
                    </Button>
                    {supportDay > 8 && extraDayList.includes(8) && (
                      <Button type="button" size="sm" variant="outline" onClick={() => copyDay(8, supportDay)} data-testid="copy-from-8">
                        Copiază de la ziua 8
                      </Button>
                    )}
                  </div>
                  <RiskCard key={`risk-${supportDay}`} drugs={dayDrugs(supportDay)} onRiskLevelChange={(l: string) => setDayData(supportDay, { emetogenicRiskLevel: l })} />
                  <SupportiveSelection
                    key={`sel-${supportDay}`}
                    selectedAgents={toAgents(dayData(supportDay).selectedAntiemetics)}
                    onSelectionChange={(list: any[]) => setDayData(supportDay, { selectedAntiemetics: fromAgents(list) })}
                    groupedPremedications={dayData(supportDay).groupedPremedications}
                    onGroupingChange={(g: Grouping) => setDayData(supportDay, { groupedPremedications: g })}
                    patient={premedPatient}
                  />
                </div>
              )}
              <SaveButton testId="save-support" />
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">{t("doseCalculator.emptyState")}</div>
          )}
        </StepBoundary>
      </Section>
      <Section id="doses" title={t("wizard.steps.doses", { defaultValue: "Dose calculation" })}>
        <StepBoundary name="Calcul doze">
          <DoseCalculator
            regimen={regimen}
            bsa={pd?.bsa || 0}
            weight={pdWeight}
            height={parseFloat(pd?.height || "0")}
            age={parseFloat(pd?.age || "0")}
            sex={pd?.sex || ""}
            creatinineClearance={pd?.creatinineClearance || 0}
            onGenerateSheet={(c, w) => {
              setTreatment(c);
              setTreatmentBasis(sheetBasis(state.patientData, w, state.supportiveData));
              // o fișă nouă după tipărire: propunerea celei tipărite rămâne
              if (run.done) run.proposal = { src: null };
              run.done = false;
              goTo("treatment");
            }}
            schedulerOption={
              linkOn() && <SchedulerBox
                regimen={regimen}
                cycle={Number(pd?.cycleNumber) || 1}
                nextDate={pd?.nextCycleDate}
                treatmentDate={pd?.treatmentDate}
                checked={addToScheduler}
                onChange={setAddToScheduler}
                onChooseDate={() => goTo("treatment")}
                intervalDays={intervalDays}
              />
            }
          />
        </StepBoundary>
      </Section>
      <Section
        id="treatment"
        title={t("wizard.steps.treatment", {
          defaultValue: "Treatment details",
        })}
      >
        {/* O20: pasul 5 nu mai trece singur la pasul 6. */}
        <StepBoundary name="Detalii tratament">
          <TreatmentDetails selectedRegimen={regimen} addToScheduler={addToScheduler} onAddToSchedulerChange={setAddToScheduler} intervalDays={intervalDays} />
        </StepBoundary>
      </Section>
      <Section id="review" title={t("wizard.steps.review", { defaultValue: "Review & Print" })}>
        <StepBoundary name="Revizuire & Print">
          <ReviewStep
            sheet={sheetToPrint}
            hasRegimen={!!regimen}
            staleMessage={
              basisBlocked
                ? "Datele pacientului, schema, premedicația, dozele sau observațiile s-au schimbat după generarea fișei. Generați din nou fișa la „Calcul doze”."
                : cycleBlocked
                  ? "Ciclul s-a schimbat după generarea fișei, iar dozele acestei scheme depind de ciclu. Generați din nou fișa la „Calcul doze”."
                  : undefined
            }
            saveError={saveError || undefined}
            onRetrySave={() => setRelink((n) => n + 1)}
            newSheetButton={<NewSheetButton testId="new-sheet-review" onConfirm={newSheet} />}
            onDone={() => {
              markSessionComplete();
              run.done = true;
              run.sheets = new Map();
              run.proposal.fixed = true;
              rememberRun(treatment);
              setTimeout(() => goTo("patient"), 100);
            }}
          />
        </StepBoundary>
      </Section>
      <AlertDialog open={!!toConfirm}>
        <AlertDialogContent data-testid="confirm-patient-values">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmați datele pacientului</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  {toConfirm && patientName(toConfirm)}: valori salvate{" "}
                  {toConfirm && Number.isFinite(toConfirm.savedAt) ? `pe ${new Date(toConfirm.savedAt).toLocaleDateString("ro-RO")}` : "la o dată necunoscută"}.
                </p>
                {toConfirm && <SavedValues p={toConfirm} />}
                <p>Sunt valorile de azi?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              data-testid="confirm-patient-edit"
              onClick={() => {
                setEditingValues(true);
                setToConfirm(null);
                goTo("patient");
                setTimeout(() => document.getElementById("weight")?.focus(), 300);
              }}
            >
              Le modific
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirm-patient-ok"
              onClick={() => {
                setToConfirm(null);
                if (state.patientData?.creatinine || !state.patientData?.previousCreatinine) return;
                goTo("patient");
                setTimeout(() => document.getElementById("creatinine")?.focus(), 300);
              }}
            >
              Sunt actuale
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!otherPatient}>
        <AlertDialogContent data-testid="other-patient">
          <AlertDialogHeader>
            <AlertDialogTitle>Este alt pacient?</AlertDialogTitle>
            <AlertDialogDescription>
              {otherPatient === "cnp" ? "CNP-ul introdus este diferit de cel dinainte." : "Numele este diferit de cel de pe fișa tipărită."} Pentru un pacient nou se golesc greutatea, înălțimea, creatinina, schema, premedicația și dozele
              pacientului anterior. Fișele și pacienții salvați rămân.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              data-testid="other-patient-same"
              onClick={() => {
                run.owner = validCnp || run.owner;
                run.sameAs = whoNow;
                setOtherPatient(null);
              }}
            >
              Nu, corectez datele
            </AlertDialogCancel>
            <AlertDialogAction data-testid="other-patient-new" onClick={startOther}>
              Da, pacient nou
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!linkConflict}>
        <AlertDialogContent data-testid="link-conflict">
          <AlertDialogHeader>
            <AlertDialogTitle>Formularul are o fișă neterminată</AlertDialogTitle>
            <AlertDialogDescription>
              În formular sunt datele pacientului {state.patientData?.fullName || state.patientData?.cnp}, fără fișă generată. Deschideți fișa pentru programarea „{linkConflict?.cod}”? Datele neterminate se șterg.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              data-testid="link-conflict-stay"
              onClick={() => {
                handledLink = location.key + apptParam;
                linkDeclined.current = handledLink;
                setLinkConflict(null);
                setParams({}, { replace: true });
              }}
            >
              Rămân la fișa curentă
            </AlertDialogCancel>
            <AlertDialogAction data-testid="link-conflict-open" onClick={openFromLink}>
              Deschid programarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="mt-8 p-4 bg-muted/30 rounded-lg border border-muted">
        <div className="flex items-start gap-3">
          <div className="p-1 bg-warning/20 rounded">
            <Info className="h-4 w-4 text-warning-foreground" />
          </div>
          <div className="text-sm">
            <h4 className="font-medium text-foreground mb-1">{t("index.disclaimer.title")}</h4>
            <p className="text-muted-foreground">{t("index.disclaimer.body")}</p>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Schema are doze care depind de ciclu: încărcare/întreținere sau variante legate de ciclu. */
function cycleDependent(
  regimen: { phases?: unknown[]; drugs?: { dosage?: unknown; everyNthCycle?: number; onlyCycles?: number[]; variants?: { cycleFrom?: number; cycleTo?: number }[] }[] } | null | undefined,
): boolean {
  // și schemele pe faze sau cu un medicament la fiecare al doilea ciclu (release 2)
  if (Array.isArray(regimen?.phases) && regimen!.phases.length) return true;
  return (regimen?.drugs || []).some(
    (d) =>
      choiceSpecFor({ dosage: String(d.dosage ?? "") })?.kind === "loading" ||
      Number(d.everyNthCycle) > 1 ||
      (d.onlyCycles || []).length > 0 ||
      // KEYNOTE-355: zilele de pembrolizumab se aleg pe ciclu
      ((d as { extraDaysOff?: unknown[] }).extraDaysOff || []).length > 0 ||
      (d.variants || []).some((v) => v.cycleFrom !== undefined || v.cycleTo !== undefined),
  );
}

export default function Calculator() {
  const { t } = useTranslation();
  // la ieșirea din pagină legătura se uită: aceeași programare, deschisă din nou, se tratează din nou
  useEffect(
    () => () => {
      handledLink = "";
    },
    [],
  );
  const [{ session, picked }, setSession] = useState<{ session: number; picked: SavedPatient | null }>({ session: 0, picked: null });
  const steps = [
    {
      id: "patient",
      title: t("wizard.steps.patient", { defaultValue: "Patient data" }),
    },
    {
      id: "regimen",
      title: t("wizard.steps.regimen", { defaultValue: "Regimen selection" }),
    },
    {
      id: "support",
      title: t("wizard.steps.support", { defaultValue: "Supportive care" }),
    },
    {
      id: "doses",
      title: t("wizard.steps.doses", { defaultValue: "Dose calculation" }),
    },
    {
      id: "treatment",
      title: t("wizard.steps.treatment", { defaultValue: "Treatment details" }),
    },
    {
      id: "review",
      title: t("wizard.steps.review", { defaultValue: "Review & Print" }),
    },
  ];
  return (
    <div className="min-h-screen bg-background">
      <Header />
      {/* „Fișă nouă”: pagina pornește din nou de la pasul 1, cu formularul gol */}
      <WizardProvider key={session} steps={steps} initialStepId="patient">
        <WizardContent picked={picked} onNewSheet={(p) => setSession((s) => ({ session: s.session + 1, picked: p ?? null }))} />
      </WizardProvider>
    </div>
  );
}
