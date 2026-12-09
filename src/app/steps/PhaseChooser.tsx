// Faza schemei (release 2, 09.12.2026): AC-T (AC, apoi paclitaxel), inducție și întreținere.
// Faza se propune după numărul ciclului; medicul o poate schimba. Medicamentele, premedicația și
// dozele din pașii următori sunt cele ale fazei.
import { Button } from "@/components/ui/button";
import { phaseCycles, phaseForCycle, type PhaseInfo } from "@/core/phases";
import type { Regimen } from "@/core/types";

interface Props {
  /** schema pentru ciclul curent (cu faza aplicată) */
  regimen: Regimen & { phase?: PhaseInfo };
  /** schema din listă (toate fazele) */
  base: Regimen;
  cycle: number;
  manual: string | null;
  onChange: (phaseId: string | null) => void;
}

export default function PhaseChooser({ regimen, cycle, manual, onChange }: Props) {
  const phases = regimen.phases || [];
  if (!phases.length || !regimen.phase) return null;
  const suggested = phaseForCycle(regimen, cycle);
  const current = regimen.phase;
  return (
    <div className="mt-4 rounded-lg border border-blue-300 bg-blue-50 p-4 text-sm text-blue-950" data-testid="phase-chooser">
      <p className="font-medium">
        Schema are {phases.length} faze. Ciclul {cycle}: faza {current.index}, {current.label} ({phaseCycles(current)}).
      </p>
      {current.note && <p className="mt-1">{current.note}</p>}
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Faza schemei">
        {phases.map((p, i) => {
          const on = p.id === current.id;
          return (
            <Button
              key={p.id}
              type="button"
              size="sm"
              role="radio"
              aria-checked={on}
              variant={on ? "default" : "outline"}
              data-testid={`phase-${p.id}`}
              onClick={() => onChange(p.id === suggested?.id ? null : p.id)}
            >
              {i + 1}. {p.label}
              {p.id === suggested?.id ? " (propusă)" : ""}
            </Button>
          );
        })}
      </div>
      {current.manual ? (
        <p className="mt-2 font-medium text-amber-800" data-testid="phase-manual">
          ⚠ Faza aleasă de dvs., nu cea propusă pentru ciclul {cycle} ({suggested?.label}).{" "}
          <button type="button" className="underline" onClick={() => onChange(null)}>
            Revin la faza propusă
          </button>
        </p>
      ) : (
        <p className="mt-2 text-blue-900/80">Faza se propune după numărul ciclului (pasul 5). Premedicația și dozele sunt cele ale fazei.</p>
      )}
    </div>
  );
}
