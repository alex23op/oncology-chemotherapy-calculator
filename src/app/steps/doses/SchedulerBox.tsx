// Căsuța „Propune ciclul următor în programator”, din pasul 4, ca în versiunea actuală: arată
// ce se va propune (ciclul și data), dacă e ultimul ciclu sau dacă lipsește data.
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cycleIntervalDays } from "@/core/catalog";
import { addDays, dmy, isIsoDay, plannedCycles } from "@/core/proposal";
import type { Regimen } from "@/core/types";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface SchedulerBoxProps {
  regimen: Regimen | null;
  cycle: number;
  nextDate?: string;
  treatmentDate?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  onChooseDate?: () => void;
  /** intervalul ales prin variantă, peste al schemei */
  intervalDays?: number | null;
}

export default function SchedulerBox({ regimen, cycle, nextDate, treatmentDate, checked, onChange, onChooseDate, intervalDays }: SchedulerBoxProps) {
  const { t } = useTranslation();
  const planned = plannedCycles({ cy: String(regimen?.cycles ?? "") });
  const last = planned > 0 && cycle >= planned;
  const interval = regimen ? intervalDays || cycleIntervalDays({ cycleLength: regimen.cycleLength, schedule: regimen.schedule }) : 0;
  const from = treatmentDate || today();
  const date = nextDate && isIsoDay(nextDate) ? nextDate : interval && isIsoDay(from) ? addDays(from, interval) : "";
  const needDate = checked && !last && !date;
  return (
    <div className="space-y-2 rounded-lg border p-3" data-testid="scheduler-box">
      <div className="flex items-center gap-2">
        <Checkbox id="add-to-scheduler" data-testid="add-to-scheduler" checked={checked} onCheckedChange={(x) => onChange(x === true)} />
        <Label htmlFor="add-to-scheduler" className="cursor-pointer">
          {t("treatmentDetails.addToScheduler", { defaultValue: "Propune ciclul următor în programator (de confirmat)" })}
        </Label>
      </div>
      {checked && last && (
        <p className="text-xs text-muted-foreground" data-testid="scheduler-last">
          {t("treatmentDetails.lastCycle", { defaultValue: "Acesta este ultimul ciclu al schemei: nu se propune alt ciclu." })}
        </p>
      )}
      {checked && !last && date && (
        <p className="text-xs text-muted-foreground" data-testid="scheduler-info">
          {t("treatmentDetails.willPropose", {
            defaultValue: "Ciclul {{n}} va fi propus în programator pe {{date}} sau în prima zi liberă după, și rămâne „de confirmat” până îl confirmi acolo.",
            n: cycle + 1,
            date: dmy(date).replace(/\./g, "/"),
          })}
        </p>
      )}
      {needDate && (
        <p className="text-xs font-medium text-destructive" data-testid="scheduler-need-date">
          {t("treatmentDetails.needDate", { defaultValue: "Schema nu are un interval cunoscut: alege data următorului ciclu ca să fie propus în programator." })}
          {onChooseDate && (
            <button type="button" className="ml-2 underline" onClick={onChooseDate} data-testid="scheduler-choose-date">
              {t("treatmentDetails.chooseDate", { defaultValue: "Alege data" })}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
