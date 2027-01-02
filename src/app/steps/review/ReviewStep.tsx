// Pasul 6, „Revizuire & Print”: fișa de tratament (cu fișele zilelor 8/15), orientarea Word-ului,
// exportul Word și tipărirea. După export sau tipărire sesiunea se încheie (formularul salvat se șterge) și
// aplicația revine la pasul 1. La tipărire, numai după ce medicul confirmă că fișa s-a tipărit: browserul nu spune
// dacă dialogul a fost închis fără tipărire (B-18, decizia medicului, 02.01.2027).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/hooks/use-toast";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sheetViews } from "@/core/sheetView";
import { buildPrintPages } from "./printPages";
import { Confirmations } from "../SavedSheets";
import TreatmentSheet from "./TreatmentSheet";

const ORIENTATION_KEY = "pdfOrientation";

interface Props {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sheet: any;
  hasRegimen: boolean;
  onDone: () => void;
  newSheetButton?: ReactNode;
  /** fișa generată nu mai e valabilă (ciclul, datele pacientului sau dozele s-au schimbat) */
  staleMessage?: string;
  /** fișa nu s-a putut salva (B-13): ce anume, cu buton de reîncercare */
  saveError?: string;
  onRetrySave?: () => void;
}

export default function ReviewStep({ sheet, hasRegimen, onDone, newSheetButton, staleMessage, saveError, onRetrySave }: Props) {
  const { t } = useTranslation();
  const [orientation, setOrientation] = useState<string>(() => {
    try {
      return localStorage.getItem(ORIENTATION_KEY) || "portrait";
    } catch {
      return "portrait";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(ORIENTATION_KEY, orientation);
    } catch {
      /* stocarea poate lipsi */
    }
  }, [orientation]);

  const [askPrinted, setAskPrinted] = useState(false);

  const ready = hasRegimen && !!sheet && Array.isArray(sheet.calculatedDrugs) && sheet.calculatedDrugs.length > 0;
  // Chiar înainte de tipărire (butonul „Print” sau Ctrl+P), fișa se împarte pe pagini care au toate datele pacientului.
  const printRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ready) return;
    let cleanup: (() => void) | null = null;
    const before = () => {
      cleanup?.();
      cleanup = null;
      if (!printRoot.current) return;
      try {
        cleanup = buildPrintPages(printRoot.current, sheetViews(sheet));
      } catch (e) {
        console.error("Împărțirea fișei pe pagini a eșuat", e);
        toast({
          title: "Verificați paginile tipărite",
          description: "Datele pacientului nu au putut fi puse pe fiecare pagină. Dacă fișa are mai multe pagini, scrieți numele de mână.",
          variant: "destructive",
        });
      }
    };
    const after = () => {
      cleanup?.();
      cleanup = null;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      after();
    };
  }, [ready, sheet]);

  if (!ready && staleMessage)
    return (
      <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive" role="alert" data-testid="sheet-stale">
        ⚠ {staleMessage}
      </div>
    );
  if (!ready)
    return (
      <div className="text-sm text-muted-foreground">
        {hasRegimen ? (sheet ? "Se încarcă fișa de tratament..." : "Completați calculul dozelor pentru a genera fișa de tratament.") : "Selectați un tip de cancer și un regim pentru a calcula dozele."}
      </div>
    );

  // Ca acum, după export sesiunea se încheie; dacă exportul eșuează, utilizatorul primește un
  // mesaj și rămâne la pasul 6 (versiunea actuală nu spunea nimic).
  const exportWord = async () => {
    try {
      const { downloadTreatmentDocx } = await import("../../export/treatmentDocx");
      await downloadTreatmentDocx({ ...sheet, orientation });
    } catch (e) {
      console.error("Exportul Word a eșuat", e);
      toast({
        title: t("index.toasts.exportError.title", { defaultValue: "Export Error" }),
        description: t("index.toasts.exportError.description", { defaultValue: "Failed to export treatment sheet." }),
        variant: "destructive",
      });
      return;
    }
    onDone();
  };
  const views = sheetViews(sheet);
  const print = () => {
    document.body.classList.add("printing-protocol");
    window.print();
    setTimeout(() => {
      document.body.classList.remove("printing-protocol");
      setAskPrinted(true);
    }, 1000);
  };

  return (
    <div className="space-y-4">
      {saveError && (
        <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive print:hidden" role="alert" data-testid="sheet-not-saved">
          ⚠ <strong>{saveError}</strong>{" "}
          <button type="button" className="underline" onClick={onRetrySave}>
            Salvează din nou
          </button>
        </div>
      )}
      <div id="protocol-print" ref={printRoot}>
        <TreatmentSheet treatmentData={sheet} />
      </div>
      {views[0].sheetNo && (
        <div className="text-sm text-muted-foreground print:hidden" data-testid="sheet-stamp">
          Fișa nr. <strong>{views[0].sheetNo}</strong>, generată {views[0].generated}. Numărul apare în subsolul fiecărei pagini tipărite și în Word.
          <Confirmations list={sheet.confirmations} />
          {sheet.confirmations?.length ? <div className="text-xs">Confirmările nu se tipăresc; rămân la „Fișele salvate ale pacientului” (Date pacient).</div> : null}
        </div>
      )}
      <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
        {newSheetButton}
        <Select value={orientation} onValueChange={setOrientation}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder={t("doseCalculator.orientation", { defaultValue: "Orientation" })} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="portrait">{t("doseCalculator.portrait", { defaultValue: "Portrait" })}</SelectItem>
            <SelectItem value="landscape">{t("doseCalculator.landscape", { defaultValue: "Landscape" })}</SelectItem>
          </SelectContent>
        </Select>
        <button className="inline-flex items-center gap-2 px-3 py-2 rounded border bg-background hover-scale" onClick={exportWord}>
          {t("doseCalculator.exportDocx")}
        </button>
        <button className="inline-flex items-center gap-2 px-3 py-2 rounded border bg-background hover-scale" onClick={print}>
          {t("doseCalculator.print")}
        </button>
      </div>
      <AlertDialog open={askPrinted} onOpenChange={setAskPrinted}>
        <AlertDialogContent data-testid="ask-printed" className="print:hidden">
          <AlertDialogHeader>
            <AlertDialogTitle>S-a tipărit fișa?</AlertDialogTitle>
            <AlertDialogDescription>Dacă s-a tipărit, formularul se golește pentru pacientul următor. Dacă nu, datele rămân și puteți tipări din nou.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="printed-no">Nu, rămân la fișă</AlertDialogCancel>
            <AlertDialogAction data-testid="printed-yes" onClick={onDone}>
              Da, s-a tipărit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
