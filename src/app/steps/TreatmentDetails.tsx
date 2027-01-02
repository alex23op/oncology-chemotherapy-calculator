// Pasul 5, „Detalii tratament”, ca în versiunea actuală: numărul ciclului, data administrării,
// data ciclului următor (completată automat după intervalul schemei, până când medicul o alege
// el), căsuța pentru programator și informațiile protocolului.
//
// Schimbări decise: O17 – numărul ciclului se salvează ca număr; O20 – pasul nu mai trece singur
// la pasul 6 (nici la deschidere, nici la modificări).
import { cnpAgeOn } from "@/core/patient";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { cycleIntervalDays, shownCycles } from "@/core/catalog";
import type { Regimen } from "@/core/types";
import { usePersistence } from "../state/persistence";
import SchedulerBox from "./doses/SchedulerBox";
import { linkOn } from "@/core/link";
import { pastDateText } from "@/core/doseStep";
import { localDay } from "@/core/text";
import { clinicalText } from "@/core/data";
import { offDays, offDayText } from "@/core/offDays";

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
  // Auditul 2 (23.12.2026): valorile vin direct din starea formularului. Înainte pasul avea copia lui și,
  // rămas deschis, arăta datele pacientului anterior.
  const p = state.patientData;
  const cycleNumber = cycleOf(p?.cycleNumber);
  const treatmentDate: string = p?.treatmentDate || localDay();
  const nextCycleDate: string | undefined = p?.nextCycleDate || undefined;
  const o = useMemo<Details>(() => ({ cycleNumber, treatmentDate, nextCycleDate }), [cycleNumber, treatmentDate, nextCycleDate]);
  const cnpAge = o.treatmentDate ? cnpAgeOn(state.patientData?.cnp, o.treatmentDate) : null;
  const pdRef = useRef(state.patientData);
  pdRef.current = state.patientData;
  const change = useCallback(
    (k: keyof Details, v: Details[keyof Details], extra: Record<string, unknown> = {}) => {
      const { cycleNumber: c, ...rest } = o;
      setPatientData({ ...rest, ...(pdRef.current?.cycleNumber === undefined ? { cycleNumber: c } : {}), [k]: v, ...extra });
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
  // Data ciclului următor aleasă de medic nu se mai recalculează (până la altă schemă). Marcajul e în
  // stare (auditul 2, N3): înainte se ghicea, iar o dată automată veche (la 21 de zile) părea aleasă de
  // medic după trecerea la un interval de 42 de zile.
  const manual = !!p?.nextCycleManual;
  const regimenId = useRef(t?.id);
  useEffect(() => {
    if (regimenId.current === t?.id) return;
    regimenId.current = t?.id;
    if (manual) setPatientData({ nextCycleManual: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t?.id]);
  useEffect(() => {
    if (!t || manual) return;
    const b = nextFrom(o.treatmentDate);
    if ((b ?? "") !== (o.nextCycleDate ?? "")) change("nextCycleDate", b ?? "");
  }, [t, manual, o.treatmentDate, o.nextCycleDate, nextFrom, change]);

  // Numărul ciclului se scrie după ce s-a terminat de tastat (sau la ieșirea din câmp): „12” nu mai
  // trece prin ciclul 1.
  const [cycleText, setCycleText] = useState<string | null>(null);
  const cycleTimer = useRef<ReturnType<typeof setTimeout>>();
  const pendingCycle = useRef<string | null>(null);
  const commitRef = useRef<() => void>(() => undefined);
  commitRef.current = () => {
    clearTimeout(cycleTimer.current);
    const raw = pendingCycle.current;
    pendingCycle.current = null;
    setCycleText(null);
    if (raw !== null) onCycle(raw);
  };
  // la închiderea pasului în timp ce se tasta, valoarea nu se pierde
  useEffect(() => () => commitRef.current(), []);
  const typeCycle = (raw: string) => {
    setCycleText(raw);
    pendingCycle.current = raw;
    clearTimeout(cycleTimer.current);
    if (raw !== "") cycleTimer.current = setTimeout(() => commitRef.current(), 350);
  };

  const onCycle = (raw: string) => {
    const d = parseInt(raw, 10);
    if (isNaN(d) || d <= 0) return;
    if (d !== o.cycleNumber || pdRef.current?.cycleNumber !== d) change("cycleNumber", d);
    if (t?.cycles) {
      const max = typeof t.cycles === "number" ? t.cycles : parseInt(String(t.cycles).split("-")[1] || String(t.cycles), 10);
      if (max && d > max) toast.error(`Numărul ciclului depășește maximul permis (${max}) pentru acest regim`);
    }
  };
  const onDate = (k: "treatmentDate" | "nextCycleDate", d: Date | undefined) => {
    if (!d) return;
    // P-14 (02.01.2027): o dată veche se confirmă la alegere, pentru că fișa deja generată o preia
    const past = k === "treatmentDate" ? pastDateText(iso(d), localDay()) : null;
    if (past && !window.confirm(`${past} Păstrați data?`)) return;
    change(k, iso(d), k === "nextCycleDate" ? { nextCycleManual: true } : {});
  };
  // decizia medicului (23.12.2026): ziua 2 (sau alta) în weekend ori de sărbătoare se semnalează
  const off = useMemo(() => offDays(t?.drugs, o.treatmentDate), [t, o.treatmentDate]);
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
            value={cycleText ?? o.cycleNumber}
            onChange={(e) => typeCycle(e.target.value)}
            onBlur={() => commitRef.current()}
            className="w-32"
          />
          {shownCycles(t?.cycles) && <p className="text-xs text-muted-foreground">Maximum: {shownCycles(t?.cycles)} cicluri</p>}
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
        {off.length > 0 && (
          <div className="text-sm text-amber-700 space-y-1" role="alert" data-testid="off-days">
            <p>⚠ Zile de administrare în weekend sau de sărbătoare:</p>
            <ul className="list-disc pl-5">
              {off.map((x) => (
                <li key={x.day}>{offDayText(x)}</li>
              ))}
            </ul>
            <p>Verificați dacă se pot administra atunci sau alegeți altă dată pentru ziua 1.</p>
          </div>
        )}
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
        {linkOn() && <SchedulerBox
          regimen={t}
          cycle={o.cycleNumber}
          nextDate={o.nextCycleDate}
          treatmentDate={o.treatmentDate}
          checked={addToScheduler}
          onChange={(v) => onAddToSchedulerChange?.(v)}
          intervalDays={intervalDays}
        />}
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
              {shownCycles(t.cycles) && (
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
