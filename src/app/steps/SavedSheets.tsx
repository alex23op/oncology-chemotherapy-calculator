// „Fișele salvate ale pacientului” (pasul 10, 01.01.2027): numărul fișei, ora generării și ce a confirmat medicul la
// generare. Confirmările se văd numai aici, nu se tipăresc (decizia medicului). Fără fișe salvate nu apare nimic.
import { formatDate } from "@/core/sheetView";
import { generatedText } from "@/core/sheetStamp";
import { patientSheets } from "@/core/sheets";
import type { SheetRecord } from "@/core/types";

export default function SavedSheets({ sheets, patient }: { sheets: SheetRecord[]; patient: { fullName?: string; cnp?: string } | null | undefined }) {
  const list = patient?.fullName ? patientSheets(sheets, patient) : [];
  if (!list.length) return null;
  return (
    <details className="rounded-md border p-3 text-sm print:hidden" data-testid="saved-sheets">
      <summary className="cursor-pointer font-medium">Fișele salvate ale pacientului ({list.length})</summary>
      <p className="mt-2 text-xs text-muted-foreground">
        La fiecare ciclu se păstrează ultima fișă generată. O foaie tipărită cu alt număr este o versiune mai veche.
      </p>
      <ul className="mt-2 space-y-2">
        {list.map((s) => (
          <li key={s.id} className="border-t pt-2">
            <div>
              {s.no ? <strong>Nr. {String(s.no)}</strong> : <span className="text-muted-foreground">Fără număr (versiune mai veche a aplicației)</span>} · {s.regimenName} · Ciclul {s.cycle} ·{" "}
              {formatDate(s.treatmentDate)}
            </div>
            {generatedText(s.generatedAt) && <div className="text-xs text-muted-foreground">Generată {generatedText(s.generatedAt)}</div>}
            <Confirmations list={s.confirmations} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Ce a confirmat medicul la generare; folosit și la „Revizuire & Print”, în afara fișei. */
export function Confirmations({ list }: { list: unknown }) {
  if (!Array.isArray(list) || !list.length) return null;
  return (
    <div className="mt-1 text-xs">
      <div className="font-medium">Confirmat la generare:</div>
      <ul className="list-disc pl-5">
        {list.map((c, i) => (
          <li key={i}>{String(c)}</li>
        ))}
      </ul>
    </div>
  );
}
