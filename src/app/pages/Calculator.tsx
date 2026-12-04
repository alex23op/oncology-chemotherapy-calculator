// Pagina calculatorului: antetul și asistentul în 6 pași. Etapa 2a: pașii 1–2 (pacient,
// schemă), legătura din programator (?regimen=&appt=) și cadrul celorlalți pași; pașii 3–6
// se scriu în etapele 2b–2c.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Info } from "lucide-react";
import { toast as radixToast } from "@/hooks/use-toast";
import { CANCER_TYPES } from "@/core/data";
import { loadPatients, patientRecord, savePatients, upsertPatient } from "@/core/patients";
import type { Regimen } from "@/core/types";
import Header from "../components/Header";
import SaveButton from "../components/SaveButton";
import { useSmartNav } from "../smartNav";
import { usePersistence } from "../state/persistence";
import PatientForm, { type PatientChange } from "../steps/PatientForm";
import PatientSearch from "../steps/PatientSearch";
import RegimenSelector from "../steps/RegimenSelector";
import { Section, Stepper, WizardProvider, useWizard } from "../wizard/Wizard";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRegimen = Regimen & Record<string, any>;

function WizardContent() {
  const { t } = useTranslation();
  const { autoJumpEnabled } = useSmartNav();
  const { goTo } = useWizard();
  const { state, setPatientData, setRegimenData } = usePersistence();
  const [patient, setPatient] = useState<PatientChange | Record<string, any> | null>(state.patientData ?? null);
  const [formKey, setFormKey] = useState(0);
  const [, setAddToScheduler] = useState(true);
  const [regimen, setRegimen] = useState<AnyRegimen | null>(state.regimenData?.selectedRegimen ?? null);

  // Datele reluate din formularul salvat ajung în pagină.
  useEffect(() => {
    if (state.patientData && state.patientData !== patient) setPatient(state.patientData);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.patientData]);
  useEffect(() => {
    const r = state.regimenData?.selectedRegimen;
    if (r && r !== regimen) setRegimen(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.regimenData]);
  useEffect(() => {
    if (patient) setPatientData(patient);
  }, [patient, setPatientData]);
  useEffect(() => {
    if (regimen) setRegimenData({ selectedRegimen: regimen });
  }, [regimen, setRegimenData]);

  /** Alegerea schemei: cere întâi greutatea, înălțimea, vârsta și sexul pacientului. */
  const selectRegimen = (r: AnyRegimen) => {
    const p = state.patientData;
    if (!(p && p.weight && p.height && p.age && p.sex)) {
      radixToast({
        title: t("index.toasts.patientDataRequired.title"),
        description: t("index.toasts.patientDataRequired.description"),
        variant: "destructive",
      });
      return;
    }
    setRegimen(r);
    radixToast({ title: t("index.toasts.regimenSelected.title"), description: t("index.toasts.regimenSelected.description", { name: r.name }) });
    if (autoJumpEnabled) goTo("support");
  };

  // Legătura din programator: #/?regimen=<id>&appt=<id>&cycle=<n>. Schema se alege automat
  // după ce sunt completate datele pacientului. (Legarea fișei de programare și ciclul din
  // legătură – O19 – vin în etapa 2b.)
  const [params, setParams] = useSearchParams();
  const regimenParam = params.get("regimen");
  const announced = useRef(false);
  useEffect(() => {
    if (!regimenParam || regimen) return;
    const r = CANCER_TYPES.flatMap((c) => c.regimens).find((x) => x.id === regimenParam) as AnyRegimen | undefined;
    if (!r) return;
    const p = state.patientData;
    if (p && p.weight && p.height && p.age && p.sex) {
      selectRegimen(r);
      setParams({}, { replace: true });
    } else if (!announced.current) {
      announced.current = true;
      radixToast({
        title: t("index.toasts.deepLinkPending.title", { defaultValue: "Schemă pregătită" }),
        description: t("index.toasts.deepLinkPending.description", {
          defaultValue: "Completează datele pacientului; schema {{name}} va fi selectată automat.",
          name: r.name,
        }),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regimenParam, state.patientData, regimen]);

  const savePatient = () => {
    const r = state.patientData && patientRecord(state.patientData, regimen ? { id: regimen.id, name: regimen.name } : undefined);
    if (r) savePatients(upsertPatient(loadPatients(), r));
  };

  return (
    <main className="container mx-auto px-4 py-6 space-y-6">
      <Stepper />
      <Section id="patient" title={t("wizard.steps.patient", { defaultValue: "Patient data" })}>
        <div className="space-y-4">
          <PatientSearch
            currentRegimen={regimen ? { id: regimen.id, name: regimen.name } : null}
            onPicked={(p) => {
              setFormKey((k) => k + 1);
              setAddToScheduler(true);
              if (p.lastRegimenId && !regimen) setParams({ regimen: p.lastRegimenId });
            }}
          />
          <PatientForm key={formKey} onPatientDataChange={setPatient} />
          <SaveButton testId="save-patient" onSaved={savePatient} />
        </div>
      </Section>
      <Section id="regimen" title={t("wizard.steps.regimen", { defaultValue: "Regimen selection" })}>
        <RegimenSelector onRegimenSelect={selectRegimen} />
      </Section>
      <Section id="support" title={t("wizard.steps.support", { defaultValue: "Supportive care" })}>
        <div className="text-sm text-muted-foreground">{regimen ? "Pasul se construiește în etapa 2b." : t("doseCalculator.emptyState")}</div>
      </Section>
      <Section id="doses" title={t("wizard.steps.doses", { defaultValue: "Dose calculation" })}>
        <div className="text-sm text-muted-foreground">Pasul se construiește în etapa 2b.</div>
      </Section>
      <Section id="treatment" title={t("wizard.steps.treatment", { defaultValue: "Treatment details" })}>
        <div className="text-sm text-muted-foreground">Pasul se construiește în etapa 2b.</div>
      </Section>
      <Section id="review" title={t("wizard.steps.review", { defaultValue: "Review & Print" })}>
        <div className="text-sm text-muted-foreground">
          {regimen ? "Completați calculul dozelor pentru a genera fișa de tratament." : "Selectați un tip de cancer și un regim pentru a calcula dozele."}
        </div>
      </Section>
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

export default function Calculator() {
  const { t } = useTranslation();
  const steps = [
    { id: "patient", title: t("wizard.steps.patient", { defaultValue: "Patient data" }) },
    { id: "regimen", title: t("wizard.steps.regimen", { defaultValue: "Regimen selection" }) },
    { id: "support", title: t("wizard.steps.support", { defaultValue: "Supportive care" }) },
    { id: "doses", title: t("wizard.steps.doses", { defaultValue: "Dose calculation" }) },
    { id: "treatment", title: t("wizard.steps.treatment", { defaultValue: "Treatment details" }) },
    { id: "review", title: t("wizard.steps.review", { defaultValue: "Review & Print" }) },
  ];
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <WizardProvider steps={steps} initialStepId="patient">
        <WizardContent />
      </WizardProvider>
    </div>
  );
}

