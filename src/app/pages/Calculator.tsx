// Pagina calculatorului: antetul și asistentul în 6 pași, legătura din programator
// (?regimen=&appt=&cycle=) și efectele generării fișei, ca în versiunea actuală: fișa se
// salvează local (legată de programare, dacă e cazul), pacientul se salvează în listă și
// ciclul următor se propune în programator. Pasul 6 se scrie în etapa 2c.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FilePlus2, Info } from "lucide-react";
import { toast as radixToast } from "@/hooks/use-toast";
import { CANCER_TYPES } from "@/core/data";
import { cnpOwnedByOther, droppedPatientsMessage, loadPatients, patientName, patientRecord, savePatients, upsertPatient, type SavedPatient } from "@/core/patients";
import { IN_TO_CM, fullName, patientIdentity, weightKg } from "@/core/patient";
import { addDays, apptDay, dmy, isIsoDay, proposeExtraDays, proposeNextCycle, staleExtraDays, withdrawProposal } from "@/core/proposal";
import { choiceSpecFor, chosenIntervalDays, possibleExtraDays } from "@/core/dose";
import { applyPhase, phaseIntervalDays } from "@/core/phases";
import { Button } from "@/components/ui/button";
import { doseWorkKey, regimenWorkId, sheetBasis, sheetBasisChanged } from "@/core/doseStep";
import { createSheetSaver, dayLink, loadSheets, removeStaleDaySheets, type SheetSource } from "@/core/sheets";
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
import type { Regimen } from "@/core/types";
import Header from "../components/Header";
import SaveButton from "../components/SaveButton";
import { useSmartNav } from "../smartNav";
import { usePersistence } from "../state/persistence";
import PatientForm from "../steps/PatientForm";
import PatientSearch from "../steps/PatientSearch";
import RegimenSelector from "../steps/RegimenSelector";
import PhaseChooser from "../steps/PhaseChooser";
import RiskCard from "../steps/support/RiskCard";
import SupportiveSelection, { newGroupId, type Grouping } from "../steps/support/SupportiveSelection";
import DoseCalculator from "../steps/doses/DoseCalculator";
import TreatmentDetails from "../steps/TreatmentDetails";
import ReviewStep from "../steps/review/ReviewStep";
import SchedulerBox from "../steps/doses/SchedulerBox";
import StepBoundary from "../components/StepBoundary";
import { Section, Stepper, WizardProvider, useWizard } from "../wizard/Wizard";

/** Un singur „salvator” de fișe pe aplicație: regenerarea aceleiași fișe o înlocuiește. */
const saveSheet = createSheetSaver();

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRegimen = Regimen & Record<string, any>;

/** Valorile salvate ale pacientului, în kg și cm (O25: datele vechi în lbs/inch se convertesc). */
function SavedValues({ p }: { p: SavedPatient }) {
  const n = (v: string) => parseFloat(v);
  // Valorile în kg/cm se arată exact cum sunt salvate; doar cele convertite se rotunjesc.
  const comma = (x: number | string) => String(x).replace(".", ",");
  const one = (x: number) => comma(Math.round(x * 10) / 10);
  const w = n(p.weight) > 0 ? `${p.weightUnit === "lbs" ? one(weightKg(n(p.weight), "lbs")) : comma(n(p.weight))} kg` : "necompletată";
  const h = n(p.height) > 0 ? `${p.heightUnit === "inches" ? one(n(p.height) * IN_TO_CM) : comma(n(p.height))} cm` : "necompletată";
  const c = n(p.creatinine) > 0 ? `${p.creatinine.replace(".", ",")} ${p.creatinineUnit}` : "necompletată";
  return (
    <ul className="list-disc pl-5 text-foreground">
      <li>Greutate: {w}</li>
      <li>Înălțime: {h}</li>
      <li>Creatinină: {c}</li>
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

function WizardContent({ onNewSheet }: { onNewSheet: () => void }) {
  const { t } = useTranslation();
  const { autoJumpEnabled } = useSmartNav();
  const { goTo, activeStepId } = useWizard();
  const { state, setPatientData, setRegimenData, setSupportiveData, setDoseData, loadCount, markSessionComplete, resetAllData } = usePersistence();
  // O23: datele pacientului vin doar din formular (starea salvată); pagina nu le mai scrie înapoi.
  const [formKey, setFormKey] = useState(0);
  const [addToScheduler, setAddToScheduler] = useState(true);
  // Fișa generată la pasul 4 (păstrată în stare, ca acum: doseData.treatmentData).
  const [treatment, setTreatment] = useState<any>(state.doseData?.treatmentData || null);
  // Auditul extern C2 (13.12.2026): amprenta datelor pacientului și a dozelor din momentul generării
  // (sheetBasis); o sesiune salvată înainte nu are amprentă și nu se verifică.
  const [treatmentBasis, setTreatmentBasis] = useState<string | null>(state.doseData?.treatmentBasis ?? null);
  const basisNow = sheetBasis(state.patientData, state.doseWork);
  useEffect(() => {
    const td = state.doseData?.treatmentData;
    if (td && td !== treatment) {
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
  const basisChanged = !!treatment && sheetBasisChanged(treatmentBasis, basisNow);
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
    // fazele vin din datele curente (o sesiune salvată înainte de release 2 nu le are)
    const fresh = CANCER_TYPES.flatMap((c) => c.regimens).find((x) => x.id === baseRegimen.id) as AnyRegimen | undefined;
    const src = fresh?.phases?.length ? fresh : baseRegimen;
    return applyPhase(src, cycleNow, manualPhase) as AnyRegimen;
  }, [baseRegimen, cycleNow, manualPhase]);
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
  const [toConfirm, setToConfirm] = useState<SavedPatient | null>(null);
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
  const selectRegimen = (r: AnyRegimen) => {
    if (toConfirm) {
      radixToast({
        title: "Confirmați datele pacientului",
        description: "Răspundeți mai întâi dacă greutatea, înălțimea și creatinina sunt cele de azi.",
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
    if (autoJumpEnabled) goTo("support");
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
    return {
      ...treatment,
      patient: {
        ...treatment.patient,
        cycleNumber: Number(pd.cycleNumber) || Number(treatment.patient?.cycleNumber) || 1, // O17
        treatmentDate: pd.treatmentDate || treatment.patient?.treatmentDate,
        nextCycleDate: pd.nextCycleDate ?? treatment.patient?.nextCycleDate,
      },
    };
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

  const mainSavedAt = useRef(0);
  const cnpToasted = useRef(new Set<string>());
  /** Salvează fișele zilelor 8/15, legate de vizitele lor (dacă sunt propuse). */
  const saveExtraSheets = (c: any, ids: Record<number, string>) => {
    if (!Array.isArray(c?.extraSheets)) return;
    for (const es of c.extraSheets) {
      try {
        // legătura cu vizita: cea nouă sau, altfel, cea pe care fișa zilei o avea deja
        const link = ids[es.day] ?? dayLink(loadSheets(), c.patient, c.regimen?.id || "", Number(c.patient?.cycleNumber) || 1, es.day);
        saveSheet(
          {
            ...c,
            // data fișei e ziua respectivă a ciclului (etapa 3), ca pe fișa tipărită
            patient: isIsoDay(c.patient?.treatmentDate) ? { ...c.patient, treatmentDate: addDays(c.patient.treatmentDate, es.day - 1) } : c.patient,
            calculatedDrugs: es.calculatedDrugs,
            premedications: es.premedications,
            day: es.day,
          } as SheetSource,
          link,
          localStorage,
          (mainSavedAt.current || Date.now()) - es.day,
        );
      } catch (e) {
        console.warn("Fișa zilei " + es.day + " nu a putut fi salvată", e);
      }
    }
  };
  // La fiecare fișă: se salvează local (legată de programarea din legătură, doar pentru
  // pacientul pentru care s-a deschis calculatorul) și pacientul intră în lista salvată.
  useEffect(() => {
    const c = sheet;
    if (!c || !Array.isArray(c.calculatedDrugs) || !c.calculatedDrugs.length || !c.patient?.fullName) return;
    try {
      const link = (() => {
        const L = apptRef.current;
        if (!L) return undefined;
        const who = patientIdentity(c.patient);
        if (L.who === null || L.who === who) {
          L.who = who;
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
        apptRef.current = undefined;
        radixToast({
          variant: "destructive",
          title: "Fișa NU a fost legată de programare",
          description: "Pacientul diferă de cel pentru care calculatorul a fost deschis din Programări. Fișa e salvată fără legătură.",
        });
        return undefined;
      })();
      const rec = saveSheet(c as SheetSource, link);
      mainSavedAt.current = rec.savedAt;
      // Fișele zilelor 8/15 (05.12.2026): salvate separat, cu o oră de salvare înaintea fișei
      // zilei 1, ca programatorul vechi să lege tot fișa zilei 1 de programarea zilei 1.
      saveExtraSheets(c, {});
    } catch (e) {
      console.warn("Fișa nu a putut fi salvată local", e);
    }
    try {
      const rec = c.patient && patientRecord(c.patient, c.regimen?.id && c.regimen.name ? { id: c.regimen.id, name: c.regimen.name } : undefined);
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
  }, [sheet]);

  // Ciclul următor se propune în programator („de confirmat”); debifarea retrage propunerea.
  const lastToast = useRef("");
  const proposal = useRef<{ src: unknown; apptId?: string; extraIds?: Record<number, string> }>({ src: null });
  useEffect(() => {
    const c = sheet;
    if (proposal.current.src !== treatment) proposal.current = { src: treatment };
    if (!c || !Array.isArray(c.calculatedDrugs) || !c.calculatedDrugs.length || !c.patient?.fullName) return;
    if (!addToScheduler) {
      // retrage și vizitele propuse pentru zilele 8/15 (cele confirmate rămân, cu fișa lor)
      const extraIds = proposal.current.extraIds || {};
      proposal.current.extraIds = undefined;
      const withdrawn: Record<number, string> = {};
      for (const [day, x] of Object.entries(extraIds)) {
        try {
          if (withdrawProposal(x)) withdrawn[Number(day)] = x;
        } catch (e) {
          console.warn(e);
        }
      }
      // fișele zilelor retrase rămân salvate, fără legătură
      for (const es of c.extraSheets || [])
        if (Number(es.day) in withdrawn)
          saveSheet({ ...c, calculatedDrugs: es.calculatedDrugs, premedications: es.premedications, day: es.day } as SheetSource, undefined, localStorage, (mainSavedAt.current || Date.now()) - es.day);
      const id = proposal.current.apptId;
      if (id) {
        proposal.current.apptId = undefined;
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
        replaceId: proposal.current.apptId,
      });
    } catch (e) {
      console.warn("Ciclul următor nu a putut fi propus în programator", e);
      return;
    }
    if (k.status === "ok") proposal.current.apptId = k.appt.id;
    else if (proposal.current.apptId) {
      const id = proposal.current.apptId;
      proposal.current.apptId = undefined;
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
        const res = proposeExtraDays(c, localStorage, { replaceIds: proposal.current.extraIds });
        const ids: Record<number, string> = {};
        // și vizitele deja confirmate („exists”): fișa zilei rămâne legată de ele
        for (const x of res) if ((x.status === "ok" || x.status === "exists") && x.appt) ids[x.day] = x.appt.id;
        proposal.current.extraIds = Object.fromEntries(res.filter((x) => x.status === "ok" && x.appt).map((x) => [x.day, x.appt!.id]));
        saveExtraSheets(c, ids);
        extraMsg = res
          .map((x) => (x.status === "ok" ? `ziua ${x.day}: ${dmy(x.appt!.da)}, ora ${x.appt!.ti}` : x.status === "noSlot" ? `ziua ${x.day}: nu s-a găsit loc` : x.status === "exists" ? `ziua ${x.day}: deja programată` : ""))
          .filter(Boolean)
          .join("; ");
      } catch (e) {
        console.warn("Zilele 8/15 nu au putut fi propuse în programator", e);
      }
    }
    const sig = `${c.patient.fullName}|${c.regimen?.id}|${c.patient.cycleNumber}|${k.status}|${k.status === "ok" ? k.appt.da + k.appt.ti : ""}|${extraMsg}`;
    if (lastToast.current === sig) return;
    lastToast.current = sig;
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
          shift: k.appt.da !== k.target ? ` (la ${dmy(k.target)} nu era loc liber)` : "",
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

  const [params, setParams] = useSearchParams();
  // Programarea din legătură: fișa se leagă de ea doar pentru primul pacient (vezi mai sus).
  const apptRef = useRef<{ id: string; who: string | null } | undefined>(undefined);
  const apptParam = params.get("appt");
  useEffect(() => {
    if (apptParam) apptRef.current = { id: apptParam, who: null };
  }, [apptParam]);
  // O19: ciclul din legătură completează numărul ciclului (modificabil în pasul 5).
  // Se aplică din nou după „Reia datele” (starea e înlocuită), cât timp legătura e activă.
  const cycleParam = params.get("cycle");
  const linkCycle = useRef<number | null>(null);
  if (linkCycle.current === null && cycleParam && /^\d+$/.test(cycleParam) && +cycleParam > 0 && +cycleParam < 100) linkCycle.current = +cycleParam;
  useEffect(() => {
    if (linkCycle.current) setPatientData({ cycleNumber: linkCycle.current });
  }, [loadCount, setPatientData]);
  const regimenParam = params.get("regimen");
  const announced = useRef(false);
  useEffect(() => {
    if (!regimenParam || regimen || toConfirm || editingValues) return;
    const r = CANCER_TYPES.flatMap((c) => c.regimens).find((x) => x.id === regimenParam) as AnyRegimen | undefined;
    if (!r) return;
    const p = state.patientData;
    if (p && p.weight && p.height && p.age && p.sex) {
      selectRegimen(r);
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
  }, [regimenParam, state.patientData, regimen, toConfirm, editingValues]);

  const savePatient = () => {
    const r = state.patientData && patientRecord(state.patientData, regimen ? { id: regimen.id, name: regimen.name } : undefined);
    if (!r) return;
    const list = loadPatients();
    const other = cnpOwnedByOther(list, r.cnp, r);
    if (other && !window.confirm(`CNP-ul ${r.cnp} este salvat la pacientul ${patientName(other)}. Dacă salvați, înregistrarea lui ${patientName(other)} va fi înlocuită cu ${patientName(r)}, iar dozele cumulative se vor aduna pe același CNP. Salvați totuși?`)) return;
    const msg = droppedPatientsMessage(savePatients(upsertPatient(list, r)));
    if (msg) radixToast({ title: "Lista pacienților salvați", description: msg });
  };

  const newSheet = () => {
    resetAllData();
    apptRef.current = undefined;
    linkCycle.current = null;
    setParams({}, { replace: true });
    onNewSheet();
  };

  const pd = state.patientData;
  // intervalul ales prin variantă (pembrolizumab 400 mg → 42 de zile), din dozele pacientului curent
  const work = state.doseWork && regimen && state.doseWork.key === doseWorkKey(pd, regimenWorkId(regimen)) ? state.doseWork : undefined;
  // intervalul variantei sau, într-o fază cu ritm propriu (întreținere la 28/42 de zile), al fazei
  const intervalDays = chosenIntervalDays(regimen, work?.choices) ?? phaseIntervalDays(regimen);
  const pdWeight = pd ? weightKg(parseFloat(pd.weight), pd.weightUnit) : 0;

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
              onPicked={(p) => {
                setFormKey((k) => k + 1);
                setToConfirm(p);
                setAddToScheduler(true);
                if (p.lastRegimenId && !regimen) setParams({ regimen: p.lastRegimenId });
              }}
            />
            <PatientForm key={`${formKey}-${loadCount}`} />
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
                  <SupportiveSelection selectedAgents={selectedAgents} onSelectionChange={onSelection} groupedPremedications={grouping} onGroupingChange={setGrouping} />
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
              setTreatmentBasis(sheetBasis(state.patientData, w));
              goTo("treatment");
            }}
            schedulerOption={
              <SchedulerBox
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
            sheet={sheet}
            hasRegimen={!!regimen}
            staleMessage={
              basisBlocked
                ? "Datele pacientului sau dozele s-au schimbat după generarea fișei. Generați din nou fișa la „Calcul doze”."
                : cycleBlocked
                  ? "Ciclul s-a schimbat după generarea fișei, iar dozele acestei scheme depind de ciclu. Generați din nou fișa la „Calcul doze”."
                  : undefined
            }
            newSheetButton={<NewSheetButton testId="new-sheet-review" onConfirm={newSheet} />}
            onDone={() => {
              markSessionComplete();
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
            <AlertDialogAction data-testid="confirm-patient-ok" onClick={() => setToConfirm(null)}>
              Sunt actuale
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
  const [session, setSession] = useState(0);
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
        <WizardContent onNewSheet={() => setSession((n) => n + 1)} />
      </WizardProvider>
    </div>
  );
}
