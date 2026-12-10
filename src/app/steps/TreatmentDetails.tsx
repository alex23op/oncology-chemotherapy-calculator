// Pasul 5, „Detalii tratament”, ca în versiunea actuală: numărul ciclului, data administrării,
// data ciclului următor (completată automat după intervalul schemei, până când medicul o alege
// el), căsuța pentru programator și informațiile protocolului.
//
// Schimbări decise: O17 – numărul ciclului se salvează ca număr; O20 – pasul nu mai trece singur
// la pasul 6 (nici la deschidere, nici la modificări).
import { cnpAgeOn } from "@/core/patient";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { addDays, format, isValid, parseISO } from "date-fns";
import { toast } from "sonner";
import { Calendar as CalendarIcon, Clock } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { cycleIntervalDays } from "@/core/catalog";
import type { Regimen } from "@/core/types";
import { usePersistence } from "../state/persistence";
import SchedulerBox from "./doses/SchedulerBox";
import { clinicalText } from "@/core/data";

type Details = { cycleNumber: number; treatmentDate: string; nextCycleDate?: string };
const iso = (d: Date) => format(d, "yyyy-MM-dd");
/** O17: numărul ciclului ca număr (datele vechi pot avea text, de exemplu „2”). */
const cycleOf = (v: unknown) => {
  const n = parseInt(String(v ?? ""), 10);
  return n > 0 ? n : 1;
};

const dateButton = (empty: boolean) =>
  cn(
    "w-full justify-start text-left font-normal",
    "flex h-10 rounded-md border border-input bg-background px-3 py-2",
    "text-sm ring-offset-background placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-50",
    empty && "text-muted-foreground",
  );

export interface TreatmentDetailsProps {
  selectedRegimen: Regimen | null;
  addToScheduler?: boolean;
  onAddToSchedulerChange?: (v: boolean) => void;
  /** intervalul ales prin variantă (pembrolizumab 400 mg → 42 de zile), peste al schemei */
  intervalDays?: number | null;
}

export default function TreatmentDetails({ selectedRegimen: t, addToScheduler = true, onAddToSchedulerChange, intervalDays }: TreatmentDetailsProps) {
  const { t: tr } = useTranslation();
  const { state, setPatientData } = usePersistence();
  const [o, setO] = useState<Details>(() => {
    const today = iso(new Date());
    const p = state.patientData;
    return p
      ? { cycleNumber: cycleOf(p.cycleNumber), treatmentDate: p.treatmentDate || today, nextCycleDate: p.nextCycleDate }
      : { cycleNumber: 1, treatmentDate: today, nextCycleDate: undefined };
  });
  const cnpAge = o.treatmentDate ? cnpAgeOn(state.patientData?.cnp, o.treatmentDate) : null;
  // Ciclul din legătura programatorului (O19) poate sosi după deschiderea pasului.
  useEffect(() => {
    const c = state.patientData?.cycleNumber;
    if (c !== undefined && cycleOf(c) !== o.cycleNumber) setO((x) => ({ ...x, cycleNumber: cycleOf(c) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.patientData?.cycleNumber]);
  const pdRef = useRef(state.patientData);
  pdRef.current = state.patientData;
  const change = useCallback(
    (k: keyof Details, v: Details[keyof Details]) => {
      const p = { ...o, [k]: v };
      setO(p);
      // Ca acum se scriu toate trei, dar ciclul doar când e cel schimbat sau lipsește: altfel
      // o valoare veche din acest pas ar rescrie ciclul din legătura programatorului (O19).
      const { cycleNumber, ...rest } = p;
      setPatientData(k === "cycleNumber" || pdRef.current?.cycleNumber === undefined ? p : rest);
      void cycleNumber;
    },
    [o, setPatientData],
  );
  const interval = t ? intervalDays || cycleIntervalDays({ cycleLength: t.cycleLength, schedule: t.schedule }) : 0;
  const nextFrom = useCallback(
    (day: string) => {
      const d = parseISO(day);
      return interval && isValid(d) ? iso(addDays(d, interval)) : undefined;
    },
    [interval],
  );
  // Data ciclului următor aleasă de medic nu se mai recalculează (până la altă schemă).
  const chosen = useRef(!!o.nextCycleDate && o.nextCycleDate !== nextFrom(o.treatmentDate));
  const regimenId = useRef(t?.id);
  useEffect(() => {
    if (regimenId.current !== t?.id) {
      regimenId.current = t?.id;
      chosen.current = false;
    }
  }, [t?.id]);
  useEffect(() => {
    if (!t || chosen.current) return;
    const b = nextFrom(o.treatmentDate);
    if ((b ?? "") !== (o.nextCycleDate ?? "")) change("nextCycleDate", b ?? "");
  }, [t, o.treatmentDate, o.nextCycleDate, nextFrom, change]);

  const onCycle = (raw: string) => {
    const d = parseInt(raw, 10);
    if (isNaN(d) || d <= 0) return;
    change("cycleNumber", d);
    if (t?.cycles) {
      const max = typeof t.cycles === "number" ? t.cycles : parseInt(String(t.cycles).split("-")[1] || String(t.cycles), 10);
      if (max && d > max) toast.error(`Numărul ciclului depășește maximul permis (${max}) pentru acest regim`);
    }
  };
  const onDate = (k: "treatmentDate" | "nextCycleDate", d: Date | undefined) => {
    if (!d) return;
    if (k === "nextCycleDate") chosen.current = true;
    change(k, iso(d));
  };
  const shown = (day: string) => format(parseISO(day), "dd/MM/yyyy");

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-primary">
          <Clock className="h-5 w-5" />
          {tr("treatmentDetails.title", { defaultValue: "Detalii Tratament" })}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="cycle-number">{tr("doseCalculator.cycleLabel")}</Label>
          <Input
            id="cycle-number"
            type="number"
            min="1"
            max={t?.cycles && typeof t.cycles === "number" ? t.cycles : 99}
            value={o.cycleNumber}
            onChange={(e) => onCycle(e.target.value)}
            className="w-32"
          />
          {t?.cycles && <p className="text-xs text-muted-foreground">Maximum: {t.cycles} cicluri</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="treatment-date">{tr("doseCalculator.treatmentDateLabel")}</Label>
          <Popover>
            <PopoverTrigger asChild>
              <button className={dateButton(!o.treatmentDate)}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {o.treatmentDate ? shown(o.treatmentDate) : <span>Selectați data</span>}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar mode="single" selected={o.treatmentDate ? parseISO(o.treatmentDate) : undefined} onSelect={(d) => onDate("treatmentDate", d)} initialFocus />
            </PopoverContent>
          </Popover>
          {/* vârsta din CNP la data aleasă, dacă diferă de cea din pasul 1 (10.12.2026) */}
          {cnpAge !== null && String(state.patientData?.age ?? "").trim() !== "" && Number(state.patientData?.age) !== cnpAge && (
            <p className="text-sm text-amber-700" role="alert" data-testid="age-cnp-date-mismatch">
              ⚠ La această dată, din CNP: {cnpAge} ani (la pasul 1: {state.patientData?.age}). Corectați vârsta la pasul 1 dacă e cazul (intră în clearance-ul la creatinină).
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="next-cycle-date">
            {tr("doseCalculator.nextCycleDateLabel")}
            {interval > 0 && <span className="ml-2 text-xs text-muted-foreground">(Auto: +{interval} zile)</span>}
          </Label>
          <Popover>
            <PopoverTrigger asChild>
              <button className={dateButton(!o.nextCycleDate)}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {o.nextCycleDate ? shown(o.nextCycleDate) : <span>Selectați data următorului ciclu</span>}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar mode="single" selected={o.nextCycleDate ? parseISO(o.nextCycleDate) : undefined} onSelect={(d) => onDate("nextCycleDate", d)} initialFocus />
            </PopoverContent>
          </Popover>
          <p className="text-xs text-muted-foreground">Data poate fi editată manual dacă este necesar</p>
        </div>
        <SchedulerBox
          regimen={t}
          cycle={o.cycleNumber}
          nextDate={o.nextCycleDate}
          treatmentDate={o.treatmentDate}
          checked={addToScheduler}
          onChange={(v) => onAddToSchedulerChange?.(v)}
          intervalDays={intervalDays}
        />
        {t && (
          <div className="mt-4 p-3 bg-muted/30 rounded-lg">
            <h4 className="text-sm font-medium mb-2">Informații Protocol</h4>
            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                <strong>Regim:</strong> {t.name}
              </p>
              <p>
                <strong>Program:</strong> {clinicalText("schedules", t.schedule)}
              </p>
              {t.cycleLength && (
                <p>
                  <strong>Durata ciclu:</strong> {t.cycleLength} zile
                </p>
              )}
              {t.cycles && (
                <p>
                  <strong>Cicluri totale:</strong> {t.cycles}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
