// Pasul 4, „Calcul doze”, ca în versiunea actuală: dozele calculate pentru schema aleasă,
// alegerea dozei din interval sau a dozei de încărcare, editarea dozelor (reducere %, doză
// finală, timp de administrare), dozele cumulative, „Salvează dozele” și generarea fișei.
//
// Schimbări decise (docs/pas5/PLAN.md):
// - O15, extinsă pe 29.12.2026: la fiecare medicament i.v. se aleg aici tipul de solvent și volumul;
//   verificarea concentrației și fișa folosesc volumul ales (src/core/solvent.ts).
// - O12: eticheta pentru cititorul de ecran a câmpului „Doză finală” conține numele medicamentului.
// - Numele medicamentelor, zilele și duratele se afișează în română (doar afișare; datele rămân),
//   inclusiv în mesajele alarmelor și în notele renale (decizia din 05.12.2026).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Calculator, FileText, Save, SquarePen, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DecimalInput } from "@/components/ui/decimal-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { clinicalText, drugDisplayName, drugNamesInText } from "@/core/data";
import { basisUnit, dayDoseText, doseBasis, doseTotal, pumpDuration } from "@/core/doseBasis";
import { amountText, doseFromInput, doseText, doseToInput, num, roundDose } from "@/core/format";
import { phaseIntervalDays, phaseLine, type PhaseInfo } from "@/core/phases";
import { calculateRegimen, choiceKey, chosenIntervalDays, finalDoseChecks, hasNoDoseCheck, isValidChoice, recommendedDoseNote, variantKey } from "@/core/dose";
import { applyDoseEdit, applyExtraDoseEdit, extraDoseReductionWarning, doseInputsKey, doseWorkKey, regimenWorkId, storedWorkFor, effectiveBsa, applyCarriedEdits, carriedEdits, generateBlocks, generateSheet, plannedCumulative, sameSeriesWork, stableJson, writtenNotes, type CarriedEdit, type CarriedEdits } from "@/core/doseStep";
import { doneSheetToReplace, loadSheets, storedAppts } from "@/core/sheets";
import { Textarea } from "@/components/ui/textarea";
import { bsaText, calvertCapText, schemeDoseText, unitText } from "@/core/sheetView";
import { linkOn } from "@/core/link";
import { stampSheet } from "@/core/sheetStamp";
import { patientCures, sameCureDate, setNotGiven, sheetDate } from "@/core/sheets";
import { describeCumulativeRow, describeUnmarked, liposomalText, loadCumulativeContext, multiAnthraText } from "@/core/cumulative";
import { SOLVENTS, SOLVENT_VOLUMES, hasVolume, lineSolvent, lowConcentration, needsSolvent, previousSolvents, solventIssue, withSolvent, type SolventId } from "@/core/solvent";
import { creatinineMgDl, validatePatientSafe } from "@/core/patient";
import { dmy } from "@/core/appointments";
import type { Drug, DrugCalculation, Regimen } from "@/core/types";
import { usePersistence } from "../../state/persistence";

type Line = DrugCalculation & { volumeChosen?: boolean; solventChoice?: SolventId; observation?: string };

export interface DoseCalculatorProps {
  regimen: Regimen | null;
  bsa: number;
  weight: number;
  height: number;
  age: number;
  sex: string;
  creatinineClearance: number;
  /** `work`: dozele pasului 4 din care s-a generat fișa (amprenta fișei, auditul extern C2) */
  onGenerateSheet?: (sheet: Record<string, unknown>, work: Record<string, unknown>) => void;
  schedulerOption?: ReactNode;
}

const name = (q: { drug: { name: string } }) => drugDisplayName(q.drug.name);
const duration = (q: Line) => clinicalText("durations", (q.administrationDuration || q.drug.administrationDuration || "") as string);

/** Ce se scrie în câmpul dozei finale: pe zi, pe administrare sau doza întregii perfuzii (B-06). */
const editUnit = (d: Line["drug"]): string => {
  if (d.unit === "units") return "UI";
  const kind = doseBasis(d).kind;
  return kind === "perDay" ? "mg/zi" : kind === "perDose" ? "mg pe administrare" : kind === "total" ? "mg, doza totală" : "mg";
};

/** „5-Fluorouracil 2400 mg/m² −25%”: doza din schemă spune care rând, când medicamentul are mai multe. */
const editText = (e: CarriedEdit) =>
  `${drugDisplayName(e.name)}${e.dosage ? " " + schemeDoseText(e.dosage, e.unit ?? "") : ""} ${e.pct > 0 ? "−" : "+"}${num(Math.abs(e.pct))}%`;

/** „Docetaxel 75 mg/m² −25%, Ciclofosfamidă: nu se administrează”. */
function carriedText(c: CarriedEdits, t: Regimen): string {
  return [
    ...c.edits.map(editText),
    ...Object.entries(c.omitted).map(([k, off]) => {
      const [i, day] = k.split("@");
      return `${drugDisplayName(t.drugs[Number(i)]?.name ?? "")}${day ? ` ziua ${day}` : ""}: ${off ? "nu se administrează" : "se administrează"}`;
    }),
    ...c.extraDays.map((x) => `${drugDisplayName(x.split("|")[0])} ziua ${x.split("|")[1]}: doză modificată`),
  ].join(", ");
}

/** Ziua de azi, după ceasul calculatorului (AAAA-LL-ZZ). */
const localToday = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

/**
 * Solventul și volumul (decizia medicului, 29.12.2026): tipul precompletat cu cel preferat, volumul din listă.
 * Volum neales: pe fișă apare „___ mL”. Alegerile de la ultima fișă a pacientului se propun singure.
 */
function SolventBox({ q, k, from, onSolvent, onVolume }: { q: Line; k: number; from?: string; onSolvent: (v: SolventId) => void; onVolume: (v: number) => void }) {
  if (!needsSolvent(q.drug)) return null;
  const s = lineSolvent(q as Parameters<typeof lineSolvent>[0]);
  const issue = solventIssue(q.drug, s.id);
  const diluted = q.pendingChoice ? null : lowConcentration(q.drug.name, q.finalDose, s.volume);
  const volumes = [...new Set([...SOLVENT_VOLUMES, ...(s.volume ? [s.volume] : [])])].sort((a, b) => a - b);
  return (
    <div className="mt-4 text-sm" data-testid={`solvent-${k}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Label className="text-muted-foreground">Solvent</Label>
        <Select value={s.id} onValueChange={(v) => onSolvent(v as SolventId)}>
          <SelectTrigger className="h-8 w-48" aria-label={`Solventul pentru ${name(q)}`} data-testid="dose-solvent">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SOLVENTS.map((x) => (
              <SelectItem key={x.id} value={x.id}>
                {x.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasVolume(s.id) && (
          <>
            <Label className="text-muted-foreground">Volum</Label>
            <Select value={String(s.volume ?? 0)} onValueChange={(v) => onVolume(Number(v))}>
              <SelectTrigger className={cn("h-8 w-32", s.pending && "border-amber-500")} aria-label={`Volumul de solvent pentru ${name(q)}`} data-testid="dose-volume">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Alegeți</SelectItem>
                {volumes.map((v) => (
                  <SelectItem key={v} value={String(v)}>
                    {v} mL
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
      </div>
      {s.pending && <p className="mt-1 text-xs text-muted-foreground">Volum neales: pe fișă apare „___ mL”.</p>}
      {from && <p className="mt-1 text-xs text-muted-foreground" data-testid={`solvent-from-${k}`}>{from}</p>}
      {issue && (
        <p className="mt-1 text-xs font-semibold text-red-700" role="alert" data-testid={`solvent-warning-${k}`}>
          ⚠ {drugNamesInText(issue)}
        </p>
      )}
      {diluted && (
        <p className="mt-1 text-xs text-amber-800" role="status" data-testid={`solvent-diluted-${k}`}>
          ⚠ {diluted}
        </p>
      )}
    </div>
  );
}

/** mesajul de după generare; la o salvare nereușită, pagina îl înlocuiește (B-13) */
// eslint-disable-next-line react-refresh/only-export-components
export const SHEET_TOAST = "fisa-generata";

export default function DoseCalculator({ regimen: t, bsa, weight: n, height: r, age: i, sex: a, creatinineClearance: s, onGenerateSheet, schedulerOption }: DoseCalculatorProps) {
  const { t: tr } = useTranslation();
  const { state, setDoseWork, saveNow } = usePersistence();
  const d = state.patientData;
  const p = effectiveBsa(bsa, d?.bsaCapEnabled);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Line[]>([]);
  const cycle = Number(d?.cycleNumber) || 1; // O17: numărul ciclului ca număr
  // creatinina serică, pentru verificarea cisplatinei la repetarea curei (05.12.2026)
  const crMgDl = creatinineMgDl(d?.creatinine, d?.creatinineUnit);
  const workKey = doseWorkKey(d, regimenWorkId(t));
  const inputsKey = doseInputsKey(p, n, i, s);
  // cheia fără fază (sesiune salvată înainte de release 2)
  const legacyKey = doseWorkKey(d, t?.id);
  const drugNames = (t?.drugs || []).map((x) => x.name);
  const stored = storedWorkFor(state.doseWork, workKey, legacyKey, drugNames);
  // pasul redeschis după corectarea ciclului: rămân solventul, volumul și observațiile
  const [series] = useState(() => (stored ? {} : sameSeriesWork(state.doseWork, workKey)));
  const closed = !!state.doseWork?.closed && state.doseWork?.key === workKey;
  const [saved, setSaved] = useState<Line[] | null>(stored?.saved ?? null);
  const [choices, setChoices] = useState<Record<string, number>>(stored?.choices ?? {});
  const [savedInputs, setSavedInputs] = useState<string>(stored?.inputsKey ?? inputsKey);
  // O15: volumele alese, după poziția medicamentului în schemă
  const [volumes, setVolumes] = useState<Record<string, number>>(stored?.volumes ?? series.volumes ?? {});
  // tipul de solvent ales, tot după poziție (29.12.2026)
  const [solvents, setSolvents] = useState<Record<string, SolventId>>(stored?.solvents ?? series.solvents ?? {});
  // observațiile (30.12.2026): la fiecare medicament, după poziție, și cea generală; separat de doze, deci se scriu
  // fără „Editează” și rămân după „Recalculează”
  const [notes, setNotes] = useState<Record<string, string>>(stored?.notes ?? series.notes ?? {});
  const [sheetNote, setSheetNote] = useState<string>(stored?.sheetNote ?? series.sheetNote ?? "");
  // „Nu se administrează” (07.12.2026), după poziția medicamentului în schemă, ca volumele: separat de
  // doze, ca să rămână bifat după „Recalculează” și să nu facă dozele „salvate” (și apoi vechi).
  // valori explicite: true = omis, false = administrat (și când schema îl omite implicit:
  // ipilimumab în ciclurile pare, pembrolizumab în zilele 8/15/22 din KEYNOTE-355; release 2).
  // Cheia: poziția medicamentului („2”) sau poziția și ziua („2@8”).
  const [omitted, setOmittedMap] = useState<Record<string, boolean>>(stored?.omitted ?? {});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const stale = !!saved && savedInputs !== inputsKey;
  const keyRef = useRef(workKey);
  // Auditul 2 (N11): reducerile făcute la alt număr de ciclu, propuse la cel curent
  const carriedFor = (w: typeof stored) => (w?.saved ? (w.carried?.left ? w.carried : null) : (w?.carried ?? carriedEdits(state.doseWork, workKey)));
  const [carried, setCarried] = useState<CarriedEdits | null>(() => carriedFor(stored));

  const computed: Line[] = useMemo(
    () => (t ? calculateRegimen(t, { bsa: p, weight: n, age: i, crcl: s, creatinineMgDl: crMgDl, sex: a }, choices, cycle) : []),
    [t, p, n, i, s, a, choices, cycle, crMgDl],
  );

  const savedRef = useRef(saved);
  savedRef.current = saved;
  const inputsRef = useRef(savedInputs);
  inputsRef.current = savedInputs;
  // Ca acum: la un calcul nou, liniile neschimbate (aceeași doză, aceeași alegere, aceeași doză
  // calculată) își păstrează modificările; dozele salvate nu se înlocuiesc cât timp sunt vechi.
  useEffect(() => {
    if (computed.length === 0) return;
    const keepStale = !!savedRef.current && inputsRef.current !== inputsKey;
    const merge = (prev: Line[] | null | undefined) =>
      computed.map((c, k) => {
        const v = prev?.[k];
        // o linie salvată înainte ca schema să primească zilele 8/15 (sau altă zi) se recalculează
        const sameDays =
          v &&
          v.drug.day === c.drug.day &&
          JSON.stringify((v.extraAdministrations || []).map((x) => [x.day, x.dosage])) === JSON.stringify((c.extraAdministrations || []).map((x) => [x.day, x.dosage]));
        // datele medicamentului din schemă trebuie să fie aceleași (o sesiune salvată înainte de o
        // corectură a schemei – durată, diluție, notă – primește datele noi; 07.12.2026)
        // (ordinea câmpurilor nu contează: datele salvate pot avea cheile sortate)
        const sameDrug = v && stableJson(v.drug) === stableJson(c.drug);
        return v && sameDays && sameDrug && !!v.pendingChoice === !!c.pendingChoice && v.calculatedDose === c.calculatedDose ? v : c;
      });
    setDraft((prev) => merge(prev));
    if (!keepStale) setSaved((prev) => (prev ? merge(prev) : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computed]);

  // Alt pacient, altă schemă sau alt ciclu: se încarcă dozele salvate pentru acestea (sau nimic).
  useEffect(() => {
    if (keyRef.current === workKey) return;
    // același pacient, aceeași schemă și fază, alt ciclu: solventul și volumul alese rămân (29.12.2026)
    const cut = (x: string) => x.slice(0, x.lastIndexOf("|"));
    const sameSeries = cut(keyRef.current) === cut(workKey);
    keyRef.current = workKey;
    const w = storedWorkFor(state.doseWork, workKey, legacyKey, drugNames);
    setChoices(w?.choices ?? {});
    setSaved(w?.saved ?? null);
    setSavedInputs(w?.inputsKey ?? inputsKey);
    setVolumes((v) => w?.volumes ?? (sameSeries ? v : {}));
    setSolvents((v) => w?.solvents ?? (sameSeries ? v : {}));
    // ciclul corectat pe aceeași fișă nu pierde ce s-a scris; altă schemă sau alt pacient pornesc goale
    setNotes((v) => w?.notes ?? (sameSeries && !state.doseWork?.closed ? v : {}));
    setSheetNote((v) => w?.sheetNote ?? (sameSeries && !state.doseWork?.closed ? v : ""));
    setOmittedMap(w?.omitted ?? {});
    setEditing(false);
    setCarried(carriedFor(w));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workKey]);
  const applyCarried = () => {
    if (!carried) return;
    const { lines, left } = applyCarriedEdits(computed, carried.edits);
    if (carried.edits.length > left.length) {
      setSaved(lines);
      setSavedInputs(inputsKey);
    }
    if (Object.keys(carried.omitted).length) setOmittedMap(carried.omitted);
    // ce nu s-a putut pune sigur pe rândul lui rămâne scris, până când medicul confirmă că a văzut
    setCarried(left.length ? { cycle: carried.cycle, edits: [], omitted: {}, extraDays: [], left } : null);
  };

  const work = useCallback(
    (sv: Line[] | null, ik: string) => ({
      key: workKey,
      inputsKey: ik,
      choices,
      saved: sv,
      ...(Object.keys(volumes).length ? { volumes } : {}),
      ...(Object.keys(solvents).length ? { solvents } : {}),
      ...writtenNotes({ notes, sheetNote }),
      ...(Object.keys(omitted).length ? { omitted } : {}),
      ...(carried ? { carried } : {}),
      ...(closed ? { closed } : {}),
    }),
    [closed, workKey, choices, volumes, solvents, notes, sheetNote, omitted, carried],
  );
  useEffect(() => {
    if (!t || keyRef.current !== workKey) return;
    if (!(Object.keys(choices).length > 0 || saved || Object.keys(volumes).length > 0 || Object.keys(solvents).length > 0 || Object.keys(omitted).length > 0 || Object.keys(writtenNotes({ notes, sheetNote })).length > 0) && !state.doseWork) return;
    setDoseWork(work(saved, savedInputs));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choices, saved, savedInputs, workKey, volumes, solvents, notes, sheetNote, omitted, carried]);

  const choose = useCallback((index: number, value: number) => t && setChoices((c) => ({ ...c, [choiceKey(t.id, index)]: value })), [t]);
  const chooseVariant = useCallback((index: number, value: number) => t && setChoices((c) => ({ ...c, [variantKey(t.id, index)]: value })), [t]);

  // Solventul și volumul (29.12.2026): ce a ales medicul acum, altfel ce a ales la ultima fișă a pacientului
  const previous = useMemo(() => {
    try {
      return previousSolvents(loadSheets(), { fullName: d?.fullName, cnp: d?.cnp }, t);
    } catch {
      return { solvents: {}, volumes: {} } as ReturnType<typeof previousSolvents>;
    }
    // `cycle`: fișa ciclului dinainte poate fi salvată între timp
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.fullName, d?.cnp, t, cycle]);
  const chosenSolvents = useMemo(() => ({ solvents: { ...previous.solvents, ...solvents }, volumes: { ...previous.volumes, ...volumes } }), [previous, solvents, volumes]);

  // Liniile afișate: în editare, ciorna; altfel cele salvate sau cele calculate. Volumul ales
  // (O15) se aplică peste ele.
  const base = editing ? draft : (saved ?? computed);
  const shown: Line[] = useMemo(
    () =>
      base
        .map((q, k) => withSolvent(q as Line & { drug: Drug }, k, chosenSolvents) as Line)
        .map((q, k) => (notes[k] ? { ...q, observation: notes[k] } : q))
        .map((q, k) => (String(k) in omitted ? { ...q, selected: !omitted[k] } : q))
        .map((q, k) =>
          q.extraAdministrations?.some((x) => `${k}@${x.day}` in omitted)
            ? { ...q, extraAdministrations: q.extraAdministrations.map((x) => (`${k}@${x.day}` in omitted ? { ...x, omitted: omitted[`${k}@${x.day}`] } : x)) }
            : q,
        ),
    [base, chosenSolvents, notes, omitted],
  );
  const chooseVolume = (k: number, v: number) => setVolumes((m) => ({ ...m, [k]: v }));
  const chooseSolvent = (k: number, v: SolventId) => setSolvents((m) => ({ ...m, [k]: v }));
  const solventFrom = (k: number) =>
    previous.from && !(k in volumes) && !(k in solvents) && (k in previous.solvents || k in previous.volumes)
      ? `Ca pe fișa anterioară (ciclul ${previous.from.cycle}${previous.from.date ? `, ${dmy(previous.from.date)}` : ""}).`
      : undefined;
  // o doză de ales nu blochează fișa dacă medicamentul nu se administrează
  const pending = computed.filter((q, k) => q.pendingChoice && shown[k]?.selected !== false);

  // „Nu se administrează” (07.12.2026): medicul omite un medicament din schemă pentru acest ciclu.
  // Medicamentul omis nu apare pe fișă și nu oprește generarea; se poate reactiva oricând.
  // ce se omite, de confirmat: medicamentul întreg sau o zi 8/15 (release 2)
  const [toOmit, setToOmit] = useState<{ k: number; day?: number } | null>(null);
  const setOmitted = (k: number, omit: boolean, day?: number) => setOmittedMap((m) => ({ ...m, [day ? `${k}@${day}` : String(k)]: omit }));

  // curele din fișele anterioare, cu bifa „nu s-a administrat” (fără legătura cu programatorul, 30.12.2026)
  const [cureMarks, setCureMarks] = useState(0);
  const cures = useMemo(
    () => (linkOn() || !d?.fullName ? [] : patientCures(loadSheets(), d).filter((s) => !(s.regimenId === t?.id && s.cycle === Number(cycle) && sameCureDate(sheetDate(s), d?.treatmentDate)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d?.fullName, d?.cnp, d?.treatmentDate, cycle, t?.id, cureMarks],
  );
  const cumulative = useMemo(
    () => plannedCumulative(d, p, shown, cycle, t?.id, loadCumulativeContext, localToday()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shown, d?.fullName, d?.cnp, d?.treatmentDate, d?.age, p, cycle, t?.id, cureMarks],
  );

  const edit = useCallback(
    (index: number, field: string, value: string) =>
      setDraft((lines) => {
        const res = applyDoseEdit(lines, index, field, value);
        if (res.increaseWarning) {
          const q = res.lines[index];
          const pct = Math.round((q.finalDose / q.calculatedDose - 1) * 100);
          toast.warning(
            tr(
              "doseCalculator.doseIncreaseWarning",
              "Atenție! Doza pentru {{drug}} este cu {{percent}}% mai mare decât doza calculată. Verificați și confirmați dacă doza este corectă.",
              { drug: name(q), percent: pct },
            ),
            { duration: 8000, action: { label: tr("doseCalculator.understood", "Am înțeles"), onClick: () => {} } },
          );
        }
        return res.lines;
      }),
    [tr],
  );

  // Dozele zilelor 8/15 se pot modifica (05.12.2026); aplicația doar avertizează.
  const editExtra = useCallback(
    (index: number, day: number, value: string) =>
      setDraft((lines) => {
        const res = applyExtraDoseEdit(lines, index, day, value);
        if (res.increase)
          toast.warning(`Atenție! Doza din ziua ${day} pentru ${name(res.lines[index])} este mai mare decât doza calculată. Verificați și confirmați dacă doza este corectă.`, {
            duration: 8000,
          });
        return res.lines;
      }),
    [],
  );

  // Etapa 6 (auditul final, C1): cu datele pacientului schimbate după salvare, dozele salvate nu se
  // mai pot salva din nou ca fiind la zi (ar fi primit noile date fără să fie recalculate); doar
  // „Recalculează”.
  const replacesDone = (() => {
    try {
      const x = doneSheetToReplace(loadSheets(), storedAppts(localStorage), {
        fullName: d?.fullName,
        cnp: d?.cnp,
        regimenId: t?.id,
        cycle,
        treatmentDate: d?.treatmentDate,
      });
      return x ? { date: x.treatmentDate } : null;
    } catch {
      return null;
    }
  });
  const staleRefused = () => {
    toast.error("Datele pacientului s-au schimbat după salvarea dozelor. Apasă întâi „Recalculează”.");
  };
  const saveEdits = () => {
    if (stale) return staleRefused();
    setSaved(draft);
    setSavedInputs(inputsKey);
    setEditing(false);
    toast.success(tr("doseCalculator.editsSaved", "Modificările au fost salvate cu succes"));
  };
  const saveDoses = () => {
    if (stale) return staleRefused();
    const lines = editing ? draft : (saved ?? computed);
    setSaved(lines);
    setSavedInputs(inputsKey);
    setEditing(false);
    setSavedAt(saveNow({ doseWork: work(lines, inputsKey) }));
    toast.success(tr("doseCalculator.dosesSaved", "Dozele au fost salvate"));
  };
  const recalculate = () => {
    setSaved(null);
    setSavedInputs(inputsKey);
    setDraft(computed);
    setEditing(false);
  };
  const startEdit = () => {
    if (stale) return staleRefused();
    setDraft(saved ?? computed);
    setEditing(true);
  };
  const cancelEdit = () => {
    setDraft(saved ?? computed);
    setEditing(false);
  };

  const validity = validatePatientSafe(d);
  const cx = t ? { bsa: p, weight: n, crcl: s, schedule: t.schedule } : null;
  const blocks = generateBlocks({ patient: d, shown, pending, stale, validity, displayName: drugDisplayName });

  const generate = () => {
    if (!t) return;
    const confirmed: string[] = []; // întrebările la care medicul a răspuns „da” (P-06)
    const res = generateSheet({
      patient: d,
      computed,
      shown,
      stale,
      regimen: t,
      bsa: p,
      weight: n,
      crcl: s,
      age: i,
      height: r,
      sex: a,
      supportiveData: state.supportiveData,
      confirm: (m) => {
        const yes = window.confirm(m);
        if (yes) confirmed.push(m);
        return yes;
      },
      displayName: drugDisplayName,
      displayText: drugNamesInText,
      // intervalul variantei sau al fazei (întreținere la 28/42 de zile; release 2)
      intervalDays: chosenIntervalDays(t, choices) ?? phaseIntervalDays(t),
      sheetNote,
      replacesDone: replacesDone(),
      // recitite acum: o cură poate fi marcată între timp în programator
      cumulative: plannedCumulative(d, p, shown, cycle, t.id, loadCumulativeContext, localToday()),
      today: localToday(),
    });
    if (!res.ok) {
      if ("error" in res) toast.error(res.error);
      return;
    }
    // Auditul extern C2: fișa generată în timpul editării are dozele din ciornă; ciorna devine dozele
    // salvate, ca pasul 4 să arate ce e pe fișă.
    const used = editing ? work(draft, inputsKey) : work(saved, savedInputs);
    if (editing) {
      setSaved(draft);
      setSavedInputs(inputsKey);
      setEditing(false);
    }
    onGenerateSheet?.(stampSheet(res.sheet, confirmed), used);
    toast.success(tr("doseCalculator.sheetGenerated", "Fișa de tratament a fost generată cu succes"), { id: SHEET_TOAST });
  };

  if (!t)
    return (
      <Card className="w-full">
        <CardContent className="p-6 text-center text-muted-foreground">{tr("doseCalculator.noRegimenSelected", "Nu a fost selectat niciun regim")}</CardContent>
      </Card>
    );

  const editButtons = (
    <div className="flex items-center gap-2">
      {editing && (
        <Button variant="ghost" size="sm" onClick={cancelEdit} className="flex items-center gap-1">
          {tr("doseCalculator.cancel", "Anulează")}
        </Button>
      )}
      <Button variant={editing ? "default" : "outline"} size="sm" onClick={editing ? saveEdits : startEdit} disabled={stale} className="flex items-center gap-1">
        {editing ? <Save className="h-4 w-4" /> : <SquarePen className="h-4 w-4" />}
        {editing ? tr("doseCalculator.save", "Salvează") : tr("doseCalculator.edit", "Editează")}
      </Button>
    </div>
  );

  const durationField = (q: Line, k: number) =>
    editing ? (
      <Input
        value={clinicalText("durations", (q.administrationDuration ?? q.drug.administrationDuration ?? "") as string)}
        onChange={(e) => edit(k, "administrationDuration", e.target.value)}
        className="mt-1 h-8"
        placeholder={tr("doseCalculator.administrationDurationPlaceholder", "ex: 30 minute, 1-2 ore")}
        aria-label={tr("doseCalculator.administrationDurationAria", "Introduceți timpul de administrare pentru {{drug}}", { drug: name(q) })}
      />
    ) : (
      <p className="font-medium">{pumpDuration(duration(q), q.drug, lineSolvent(q as Parameters<typeof lineSolvent>[0]).value) || "-"}</p>
    );

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-primary">
          <Calculator className="h-5 w-5" />
          {tr("doseCalculator.title", "Calcul Doze")}
          {" - "}
          {t.name}
        </CardTitle>
        {(t as { phase?: PhaseInfo }).phase && (
          <p className="text-sm font-medium text-blue-900" data-testid="dose-phase">
            {phaseLine((t as { phase?: PhaseInfo }).phase)}
            {(t as { phase?: PhaseInfo }).phase!.manual ? " — aleasă de dvs." : ""}
          </p>
        )}
        {p > 0 && (
          <p className="text-sm text-muted-foreground" data-testid="dose-bsa">
            Suprafață corporală folosită: <span className="font-medium text-foreground">{bsaText(p, bsa)}</span>
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">{tr("doseCalculator.drugCalculations", "Calculele de doze")}</h3>
            {editButtons}
          </div>
          {stale && (
            <Alert className="border-amber-500 bg-amber-50 text-amber-900" role="alert" data-testid="dose-stale">
              <TriangleAlert className="h-4 w-4 !text-amber-700" />
              <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {tr(
                    "doseCalculator.staleSaved",
                    "Datele pacientului (greutate, înălțime, vârstă sau creatinină) s-au schimbat după salvarea dozelor. Dozele afișate sunt cele salvate și pot fi vechi.",
                  )}
                </span>
                <Button size="sm" variant="outline" onClick={recalculate}>
                  {tr("doseCalculator.recalculate", "Recalculează")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {carried?.left && (
            <Alert className="border-red-500 bg-red-50 text-red-900" role="alert" data-testid="dose-carried-left">
              <TriangleAlert className="h-4 w-4" />
              <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Nu s-a aplicat modificarea de la ciclul {carried.cycle}: {carried.left.map(editText).join(", ")}. Doza din schemă este alta la
                  ciclul {cycle} sau nu a fost aleasă încă. Modificați doza cu butonul „Editează”, dacă e cazul.
                </span>
                <Button size="sm" variant="outline" onClick={() => setCarried(null)} data-testid="dose-carried-left-ok">
                  Am văzut
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {carried && !carried.left && !saved && !editing && (
            <Alert className="border-amber-500 bg-amber-50 text-amber-900" role="alert" data-testid="dose-carried">
              <TriangleAlert className="h-4 w-4 !text-amber-700" />
              <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  La ciclul {carried.cycle} ați făcut modificări: {carriedText(carried, t)}. La ciclul {cycle} sunt afișate dozele întregi.
                  {carried.extraDays.length > 0 && " Dozele din zilele 8/15 nu se copiază: modificați-le din nou dacă e cazul."}
                </span>
                <span className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={applyCarried} data-testid="dose-carried-apply">
                    Aplică aceleași modificări
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setCarried(null)}>
                    Doze întregi
                  </Button>
                </span>
              </AlertDescription>
            </Alert>
          )}
          {!validity.isValid && (
            <Alert className="border-red-500 bg-red-50 text-red-900" role="alert" data-testid="patient-invalid">
              <TriangleAlert className="h-4 w-4" />
              <AlertDescription>
                {"Datele pacientului au erori: " +
                  validity.errors.join("; ") +
                  ". Corectează-le în pasul „Date pacient”. Dozele de mai jos nu sunt valabile, iar fișa nu se poate genera până atunci."}
              </AlertDescription>
            </Alert>
          )}
          {pending.length > 0 && (
            <Alert className="border-amber-500 bg-amber-50 text-amber-900" role="alert">
              <TriangleAlert className="h-4 w-4 !text-amber-700" />
              <AlertDescription>
                {tr(
                  "doseCalculator.choice.alert",
                  "Doza următoarelor medicamente are interval sau doză de încărcare: {{drugs}}. Alegeți doza pentru pacient; fișa nu se poate genera până atunci.",
                  { drugs: pending.map(name).join(", ") },
                )}
              </AlertDescription>
            </Alert>
          )}
          {cumulative && (cumulative.rows.length > 0 || cumulative.unmarked) && (
            <Alert
              className={cn(
                "border-blue-400 bg-blue-50 text-blue-900",
                (cumulative.missingSheets > 0 || !!cumulative.unmarked || cumulative.rows.some((g) => g.ageText || g.cautionText)) && "border-amber-500 bg-amber-50 text-amber-900",
                cumulative.rows.some((g) => g.over) && "border-red-500 bg-red-50 text-red-900",
              )}
              role="status"
              data-testid="cumulative-notice"
            >
              <AlertDescription>
                <p className="font-medium mb-1">Doze cumulative (antracicline, oxaliplatin, bleomicină, mitomicină)</p>
                {cumulative.rows.map((g) => (
                  <p key={g.key}>
                    {g.over ? "⚠ " : ""}
                    {describeCumulativeRow(g)}
                    {g.over ? " – depășește limita" : ""}
                    {g.ageText && (
                      <strong className="text-amber-800" data-testid="cumulative-age">
                        {" "}
                        ⚠ {g.ageText}
                      </strong>
                    )}
                    {g.cautionText && (
                      <strong className="text-amber-800" data-testid="cumulative-caution">
                        {" "}
                        ⚠ {g.cautionText}
                      </strong>
                    )}
                  </p>
                ))}
                {cumulative.multiAnthra && (
                  <p className="text-sm mt-1 font-semibold" data-testid="cumulative-multi-anthra">
                    ⚠ {multiAnthraText(cumulative.multiAnthra)}
                  </p>
                )}
                {cumulative.liposomal && (
                  <p className="text-sm mt-1 font-semibold" data-testid="cumulative-liposomal">
                    ⚠ {liposomalText(cumulative.liposomal)}
                  </p>
                )}
                {cumulative.homonym && (
                  <p className="text-xs mt-1 font-semibold">⚠ Există fișe cu CNP diferite pentru acest nume: totalul poate amesteca pacienți. Verificați.</p>
                )}
                {cumulative.priorByName && (
                  <p className="text-xs mt-1 font-semibold">⚠ Dozele anterioare sunt introduse pe nume, nu pe CNP: pot fi ale unui omonim. Verificați în Programări → Doze cumulative.</p>
                )}
                {cumulative.priorOtherCnp && (
                  <p className="text-xs mt-1 font-semibold">⚠ Există doze anterioare pentru alt pacient cu același nume (alt CNP); nu sunt adunate aici. Verificați pacientul.</p>
                )}
                {cumulative.priorDiffers && (
                  <p className="text-xs mt-1 font-semibold">⚠ Dozele anterioare diferă între versiuni (modificate pe un calculator cu versiunea veche); s-a folosit valoarea mai mare. Verificați în Programări → Doze cumulative.</p>
                )}
                {cumulative.otherName && (
                  <p className="text-xs mt-1 font-semibold">⚠ Fișe legate de programările pacientului sunt pe alt nume: dozele lor nu sunt adunate. Verificați.</p>
                )}
                {cumulative.missingSheets > 0 && (
                  <p className="text-sm mt-1 font-semibold text-amber-800" data-testid="cumulative-incomplete">
                    ⚠ Total incomplet:{" "}
                    {cumulative.missingSheets === 1
                      ? "o cură efectuată nu are fișă salvată, iar dozele ei nu sunt incluse. Dacă a conținut aceste medicamente"
                      : cumulative.missingSheets + " cure efectuate nu au fișă salvată, iar dozele lor nu sunt incluse. Dacă au conținut aceste medicamente"}
                    , adăugați dozele ca „anterioare” (Programări → Doze cumulative).
                  </p>
                )}
                {cumulative.unmarked && (
                  <div className="text-sm mt-1 font-semibold text-amber-800" data-testid="cumulative-unmarked">
                    <p>⚠ Cure trecute nemarcate „efectuat”: dozele lor nu sunt incluse în total.</p>
                    {cumulative.unmarked.map((u) => (
                      <p key={`${u.date}|${u.regimenName}|${u.cycle}`}>• {describeUnmarked(u)}</p>
                    ))}
                    {cumulative.overWithUnmarked?.map((r) => (
                      <p key={r.key}>
                        Cu ele, {r.label} ajunge la {amountText(r.total, r.u)} și depășește limita de {amountText(r.limit, r.u)}.
                      </p>
                    ))}
                    <p className="font-normal">Dacă au fost administrate, marcați-le „efectuat” în Programări; dacă nu, „anulat”. O cură fără programare se adaugă întâi în Programări, la data ei, cu aceeași schemă și același ciclu. Dacă dozele sunt deja trecute ca „anterioare”, nu le marcați „efectuat”: s-ar aduna de două ori.</p>
                  </div>
                )}
                {cures.length > 0 && (
                  <div className="text-sm mt-2 border-t border-current/20 pt-2" data-testid="cumulative-cures">
                    <p className="font-medium">Fișele anterioare se socotesc administrate. Bifați ce nu s-a administrat:</p>
                    {cures.map((s) => {
                      const twin = cures.some((x) => x.id !== s.id && !x.notGiven && !s.notGiven && x.regimenId === s.regimenId && x.cycle === s.cycle);
                      return (
                        <label key={s.id} className="flex items-start gap-2 mt-1 cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={!!s.notGiven}
                            onChange={(e) => {
                              setNotGiven(s.id, e.target.checked);
                              setCureMarks((n) => n + 1);
                            }}
                          />
                          <span>
                            <span className={cn(s.notGiven && "line-through opacity-70")}>
                              {sheetDate(s).split("-").reverse().join(".")}, {s.regimenName}, ciclul {s.cycle}
                            </span>
                            {s.notGiven ? " – nu s-a administrat" : ""}
                            {twin ? <strong> ⚠ același ciclu are două fișe; bifați-o pe cea neadministrată</strong> : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
                {cumulative.noBsa > 0 && <p className="text-xs mt-1">{cumulative.noBsa} fișe vechi nu au BSA salvat și nu sunt incluse.</p>}
                <p className="text-xs mt-1">Limita este cea din aplicație sau cea setată în Programări → Doze cumulative; decizia îți aparține.</p>
              </AlertDescription>
            </Alert>
          )}
          {shown.map((q, k) => {
            const checks = finalDoseChecks(q, cx);
            // zilele 8/15 cu altă doză decât ziua 1: avertismentul lor, cu ziua în față
            for (const x of q.extraAdministrations || []) {
              const n = x.omitted ? null : recommendedDoseNote({ ...q, finalDose: x.finalDose }, cx);
              if (n && !checks.includes(n)) checks.push(`Ziua ${x.day}: ${n}`);
            }
            const total = doseTotal(q.drug, q.finalDose, lineSolvent(q as Parameters<typeof lineSolvent>[0]).value);
            const spec = q.choiceSpec;
            const onCustom = (raw: string) => {
              if (!spec || spec.kind !== "range") return;
              const v = parseFloat(raw.replace(",", "."));
              if (isValidChoice(spec, v)) choose(k, v);
              else toast.error(tr("doseCalculator.choice.outOfRange", "Valoarea trebuie să fie între {{min}} și {{max}}", { min: spec.min, max: spec.max }));
            };
            const off = q.selected === false;
            const header = (
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h4 className={cn("font-medium", off && "line-through text-muted-foreground")}>{name(q)}</h4>
                  <p className="text-sm text-muted-foreground">
                    {schemeDoseText(q.pendingChoice ? q.originalDosage : q.drug.dosage, basisUnit(q.drug))}
                    {" • "}
                    {q.drug.route}
                    {q.drug.day && ` • ${clinicalText("days", q.drug.day)}`}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <Checkbox
                    checked={off}
                    onCheckedChange={(c) => (c ? setToOmit({ k }) : setOmitted(k, false))}
                    aria-label={`Nu se administrează: ${name(q)}`}
                    data-testid={`omit-${k}`}
                  />
                  Nu se administrează
                </label>
              </div>
            );
            if (off)
              return (
                <div key={`${q.drug.name}-${k}`} className="border border-dashed rounded-lg p-4 bg-muted/30" data-testid={`omitted-${k}`}>
                  {header}
                  <p className="text-sm text-muted-foreground">
                    {q.cycleSkipped && !(String(k) in omitted)
                      ? `Schema nu îl prevede în ciclul ${cycle}${q.drug.notes ? ` (${clinicalText("drugNotes", String(q.drug.notes))})` : ""}. Debifați dacă îl administrați.`
                      : "Nu se administrează în acest ciclu. Medicamentul nu apare pe fișa de tratament."}
                  </p>
                </div>
              );
            return (
              <div key={`${q.drug.name}-${k}`} className={cn("border rounded-lg p-4", q.pendingChoice && "border-amber-500")}>
                {header}
                {!q.pendingChoice && (q.adjustments?.length || q.doseAlert?.isExceeded) && (
                  <div className="mb-3 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900" role="alert" data-testid={`dose-notice-${k}`}>
                    {q.adjustments?.map((x, j) => <p key={j}>⚠ {drugNamesInText(x)}</p>)}
                    {q.doseAlert?.isExceeded && (
                      <p>
                        ⚠ {drugNamesInText(q.doseAlert.warning)}
                        {q.doseAlert.suggestedAction ? ` ${clinicalText("limitWarnings", q.doseAlert.suggestedAction)}` : ""}
                      </p>
                    )}
                  </div>
                )}
                {checks.length > 0 && (
                  <div className="mb-3 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900" role="alert" data-testid={`dose-check-${k}`}>
                    {checks.map((x, j) => (
                      <p key={j}>⚠ {drugNamesInText(x)}</p>
                    ))}
                  </div>
                )}
                {!q.pendingChoice && hasNoDoseCheck(q.drug && q.drug.name) && (
                  <p className="mb-3 text-xs text-muted-foreground" data-testid={`no-limit-${k}`}>
                    Fără verificare de doză maximă în aplicație pentru acest medicament.
                  </p>
                )}
                {q.variantSpec && (
                  // Varianta de administrare (05.12.2026): cetuximab la 14 zile, pembrolizumab 200/400.
                  <div className="mb-3 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900" data-testid={`dose-variant-${k}`}>
                    <p className="font-medium mb-1">Alegeți modul de administrare:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {q.variantSpec.options.map((o) => {
                        const on = q.variantId === o.id;
                        return (
                          <Button key={o.id} type="button" size="sm" variant={on ? "default" : "outline"} onClick={() => chooseVariant(k, o.value)} aria-pressed={on}>
                            {"label" in o ? o.label : o.id}
                          </Button>
                        );
                      })}
                    </div>
                    {!q.variantId && <p className="mt-1 text-xs font-medium">Mod de administrare nealeas</p>}
                    {q.variantWarning && (
                      <p className="mt-1 text-xs font-semibold text-red-700" role="alert" data-testid={`variant-warning-${k}`}>
                        ⚠ {q.variantWarning}
                      </p>
                    )}
                  </div>
                )}
                {spec && (!q.variantSpec || q.variantId) && (
                  <div className="mb-3 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900" data-testid={`dose-choice-${k}`}>
                    <p className="font-medium mb-1">
                      {spec.kind === "range"
                        ? tr("doseCalculator.choice.rangeHint", "Doza are interval ({{min}}–{{max}} {{unit}}). Alegeți doza pentru acest pacient.", {
                            min: spec.min,
                            max: spec.max,
                            unit: unitText(q.drug.unit),
                          })
                        : tr("doseCalculator.choice.loadingHint", "Doză de încărcare și doză de întreținere. Alegeți doza pentru acest ciclu (ciclul {{cycle}}).", { cycle })}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {spec.options.map((o) => {
                        const on = !q.pendingChoice && Number(q.drug.dosage) === o.value;
                        return (
                          <Button key={o.id} type="button" size="sm" variant={on ? "default" : "outline"} onClick={() => choose(k, o.value)} aria-pressed={on}>
                            {String(tr(`doseCalculator.choice.${o.id}`, o.id))}
                            {": "}
                            {schemeDoseText(o.value, q.drug.unit)}
                            {spec.kind === "loading" &&
                              spec.suggestedId === o.id &&
                              ` (${tr("doseCalculator.choice.recommended", "recomandat pentru ciclul {{cycle}}", { cycle })})`}
                          </Button>
                        );
                      })}
                      {spec.kind === "range" && (
                        <span className="flex items-center gap-1">
                          <Label className="text-xs">{tr("doseCalculator.choice.custom", "Altă valoare")}</Label>
                          <Input
                            type="text"
                            inputMode="decimal"
                            className="h-8 w-24"
                            aria-label={tr("doseCalculator.choice.custom", "Altă valoare")}
                            defaultValue=""
                            onKeyDown={(e) => e.key === "Enter" && onCustom((e.target as HTMLInputElement).value)}
                            onBlur={(e) => e.target.value !== "" && onCustom(e.target.value)}
                          />
                        </span>
                      )}
                    </div>
                    {q.pendingChoice ? (
                      <p className="mt-1 text-xs font-medium">{tr("doseCalculator.choice.pending", "Doză nealeasă")}</p>
                    ) : (
                      <p className="mt-1 text-xs">{tr("doseCalculator.choice.chosen", "Doză aleasă: {{value}} {{unit}}", { value: q.drug.dosage, unit: unitText(q.drug.unit) })}</p>
                    )}
                  </div>
                )}
                {q.drug.skipDay1 ? (
                  // EMA-CO: CO doar în ziua 8 (release 2); doza zilei e mai jos, pe fișa zilei 8
                  <div className="text-sm" data-testid={`only-extra-${k}`}>
                    <p className="font-medium">
                      Doar în ziua {(q.extraAdministrations || []).map((x) => x.day).join(", ")}: nu apare pe fișa zilei 1.
                    </p>
                    <div className="mt-2">
                      <Label className="text-muted-foreground">{tr("doseCalculator.administrationDuration", "Timp de administrare")}</Label>
                      {durationField(q, k)}
                    </div>
                  </div>
                ) : (
                  <>
                {q.drug.unit === "AUC" ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <Label className="text-muted-foreground">Doză calculată (Calvert)</Label>
                      <p className="font-medium text-lg">{doseText(roundDose(q.calculatedDose), q.drug.unit)}</p>
                      <p className="text-xs text-muted-foreground mt-1" data-testid={`calvert-${k}`}>
                        {calvertCapText(q.drug, s) || `${schemeDoseText(q.drug.dosage, "AUC")} × (GFR + 25) = ${doseText(roundDose(q.calculatedDose), q.drug.unit)}`}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Ajustare (%)</Label>
                      {editing ? (
                        <DecimalInput
                          allowNegative
                          value={q.reductionPercentage || 0}
                          onValueChange={(v) => edit(k, "reductionPercentage", v)}
                          min="-100"
                          max="100"
                          className="mt-1 h-8"
                          step="0.1"
                          placeholder="0, -10, 25"
                          aria-label={tr("doseCalculator.adjustPercentAria", "Introduceți procentul de ajustare pentru {{drug}}", { drug: name(q) })}
                        />
                      ) : (
                        <p className="font-medium">
                          {q.reductionPercentage ? `${q.reductionPercentage > 0 ? "Reducere" : "Majorare"}: ${Math.abs(q.reductionPercentage)}%` : "0%"}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label className="text-muted-foreground">{tr("doseCalculator.finalDose", "Doză finală")}</Label>
                      {editing ? (
                        <DecimalInput
                          value={doseToInput(q.finalDose, q.drug.unit)}
                          onValueChange={(v) => edit(k, "finalDose", doseFromInput(v, q.drug.unit))}
                          className="mt-1 h-8"
                          min="0"
                          step="0.1"
                          aria-label={tr("doseCalculator.finalDoseAria", "Introduceți doza finală pentru {{drug}}", { drug: name(q) })}
                        />
                      ) : (
                        <p className="font-medium text-lg text-accent">{doseText(q.finalDose, q.drug.unit)}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <Label className="text-muted-foreground">{tr("doseCalculator.calculatedDose", "Doză calculată")}</Label>
                      <p className="font-medium text-lg">{dayDoseText(q.drug, roundDose(q.calculatedDose))}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Reducere (%)</Label>
                      {editing ? (
                        <DecimalInput
                          allowNegative
                          value={q.reductionPercentage || 0}
                          onValueChange={(v) => edit(k, "reductionPercentage", v)}
                          min="-100"
                          max="100"
                          className="mt-1 h-8"
                          step="0.1"
                          placeholder="10, 25"
                          aria-label={tr("doseCalculator.reductionPercentAria", "Introduceți procentul de reducere pentru {{drug}}", { drug: name(q) })}
                        />
                      ) : (
                        <p className="font-medium">{q.reductionPercentage ? `${q.reductionPercentage > 0 ? "Reducere" : "Majorare"}: ${Math.abs(q.reductionPercentage)}%` : "0%"}</p>
                      )}
                    </div>
                    <div>
                      <Label className="text-muted-foreground">{tr("doseCalculator.finalDose", "Doză finală")}{editing && ` (${editUnit(q.drug)})`}</Label>
                      {editing ? (
                        <DecimalInput
                          value={doseToInput(q.finalDose, q.drug.unit)}
                          onValueChange={(v) => edit(k, "finalDose", doseFromInput(v, q.drug.unit))}
                          className="mt-1 h-8"
                          min="0"
                          step="0.1"
                          aria-label={tr("doseCalculator.finalDoseAria", "Introduceți doza finală pentru {{drug}}", { drug: name(q) })}
                        />
                      ) : (
                        <p className="font-medium text-lg text-accent">{dayDoseText(q.drug, q.finalDose)}</p>
                      )}
                      {total && (
                        <p className={cn("text-xs mt-1", total.pump ? "font-semibold" : "text-muted-foreground")} data-testid={`dose-total-${k}`}>
                          {total.text}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label className="text-muted-foreground">{tr("doseCalculator.administrationDuration", "Timp de administrare")}</Label>
                      {durationField(q, k)}
                    </div>
                  </div>
                )}
                {q.drug.unit === "AUC" && (
                  <div className="mt-4">
                    <Label className="text-muted-foreground">{tr("doseCalculator.administrationDuration", "Timp de administrare")}</Label>
                    {durationField(q, k)}
                  </div>
                )}
                  </>
                )}
                <SolventBox q={q} k={k} from={solventFrom(k)} onSolvent={(v) => chooseSolvent(k, v)} onVolume={(v) => chooseVolume(k, v)} />
                {q.selected !== false && (
                  <div className="mt-3 text-sm">
                    <Label htmlFor={`drug-note-${k}`} className="text-muted-foreground">
                      Observații (opțional, apar pe fișă la acest medicament)
                    </Label>
                    <Textarea
                      id={`drug-note-${k}`}
                      data-testid={`drug-note-${k}`}
                      rows={1}
                      maxLength={400}
                      className="mt-1 min-h-9 py-1.5 bg-background"
                      placeholder="ex. reacție anterioară, motivul reducerii dozei"
                      value={notes[k] ?? ""}
                      onChange={(e) => setNotes((m) => ({ ...m, [k]: e.target.value }))}
                    />
                  </div>
                )}
                {Array.isArray(q.extraAdministrations) && q.extraAdministrations.length > 0 && (
                  // Zilele 8/15 de cetuximab: doza de întreținere, cu fișă separată (05.12.2026).
                  <div className="mt-4 rounded-md border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900" data-testid={`extra-days-${k}`}>
                    {q.extraAdministrations.map((x) => (
                      <div key={x.day} className={cn("flex flex-wrap items-center gap-2 py-0.5", x.omitted && "opacity-60")} data-testid={`extra-row-${k}-${x.day}`}>
                        <label className="flex items-center gap-1 cursor-pointer select-none">
                          <Checkbox
                            checked={!!x.omitted}
                            onCheckedChange={(c) => (c ? setToOmit({ k, day: x.day }) : setOmitted(k, false, x.day))}
                            aria-label={`Nu se administrează în ziua ${x.day}: ${name(q)}`}
                            data-testid={`omit-${k}-${x.day}`}
                          />
                          <span className="text-xs">Nu se administrează</span>
                        </label>
                        <span>
                          Ziua {x.day}: {schemeDoseText(x.dosage, q.drug.unit)} = {doseText(roundDose(x.calculatedDose ?? x.finalDose), q.drug.unit)} calculat
                        </span>
                        {editing ? (
                          <>
                          <DecimalInput
                            value={doseToInput(x.finalDose, q.drug.unit)}
                            onValueChange={(v) => editExtra(k, x.day, doseFromInput(v, q.drug.unit))}
                            className="h-8 w-28"
                            min="0"
                            step="0.1"
                            data-testid={`extra-dose-${k}-${x.day}`}
                            aria-label={`Doza finală pentru ${name(q)}, ziua ${x.day}`}
                          />
                          {q.drug.unit === "units" && " UI"}
                          </>
                        ) : (
                          <span>
                            → doza pe fișă: <strong data-testid={`extra-final-${k}-${x.day}`}>{doseText(x.finalDose, q.drug.unit)}</strong>
                          </span>
                        )}
                        <span className="text-blue-800/80">{linkOn() ? "(fișă separată, vizită separată în programator)" : "(fișă separată)"}</span>
                      </div>
                    ))}
                    {(() => {
                      const w = extraDoseReductionWarning(q);
                      return w ? (
                        <p className="mt-2 font-medium text-amber-800" data-testid={`extra-reduction-warning-${k}`}>
                          ⚠ Doza din ziua 1 a fost redusă cu {w.percent}%, dar doza din ziua {w.days.join(" și ziua ")} a rămas cea calculată. Verificați și modificați-o
                          dacă este cazul (butonul „Editează”).
                        </p>
                      ) : null;
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {schedulerOption}
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4">
          <Label htmlFor="sheet-note" className="text-base font-medium">
            Observații pe fișa de tratament
          </Label>
          <p className="text-sm text-muted-foreground mb-2">Apar în caseta „Observații” de la finalul fișei. Opțional.</p>
          <Textarea id="sheet-note" data-testid="sheet-note-input" rows={3} maxLength={1500} className="bg-background" value={sheetNote} onChange={(e) => setSheetNote(e.target.value)} />
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:justify-end pt-4 border-t">
          {blocks.length > 0 && (
            <div id="generate-blocked" className="basis-full text-sm text-amber-800 sm:text-right" role="status" data-testid="generate-blocked">
              <strong>Fișa nu se poate genera încă.</strong> {blocks.join(" ")}
            </div>
          )}
          {editButtons}
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={saveDoses} disabled={stale} className="flex items-center gap-1" data-testid="save-doses">
              <Save className="h-4 w-4" />
              {tr("doseCalculator.saveDoses", "Salvează dozele")}
            </Button>
            {savedAt && (
              <span className="text-xs text-muted-foreground" data-testid="doses-saved-at">
                {tr("common.savedAt", "Salvat ✓ {{time}}", { time: savedAt })}
              </span>
            )}
          </div>
          <Button
            onClick={generate}
            className="flex items-center gap-2"
            disabled={blocks.length > 0}
            aria-describedby={blocks.length > 0 ? "generate-blocked" : undefined}
          >
            <FileText className="h-4 w-4" />
            {tr("doseCalculator.generateSheet", "Generează fișa tratament")}
          </Button>
        </div>
      </CardContent>
      <AlertDialog open={toOmit !== null} onOpenChange={(o) => !o && setToOmit(null)}>
        <AlertDialogContent data-testid="confirm-omit">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Nu se administrează {toOmit && shown[toOmit.k] ? name(shown[toOmit.k]) : ""}
              {toOmit?.day ? ` în ziua ${toOmit.day}` : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Medicamentul nu va apărea pe fișa de tratament (nici pe fișele zilelor 8/15). Îl puteți reactiva oricând debifând căsuța.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="omit-cancel">Renunț</AlertDialogCancel>
            <AlertDialogAction
              data-testid="omit-ok"
              onClick={() => {
                if (toOmit) setOmitted(toOmit.k, true, toOmit.day);
                setToOmit(null);
              }}
            >
              Nu se administrează
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
