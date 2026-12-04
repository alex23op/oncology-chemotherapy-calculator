// Cadrul asistentului: cei 6 pași (lista de sus) și secțiunile pliabile, ca în versiunea actuală.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useSmartNav } from "../smartNav";

export interface Step {
  id: string;
  title: string;
}
interface WizardCtx {
  steps: Step[];
  activeStepId: string;
  goTo: (id: string) => void;
  next: () => void;
  prev: () => void;
}
const Ctx = createContext<WizardCtx | null>(null);
export function useWizard(): WizardCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWizard trebuie folosit în WizardProvider");
  return c;
}

export function WizardProvider({ steps, initialStepId, children }: { steps: Step[]; initialStepId: string; children: ReactNode }) {
  const [activeStepId, setActive] = useState(initialStepId);
  const ids = useRef(steps.map((s) => s.id));
  const goTo = useCallback((id: string) => setActive(id), []);
  const next = useCallback(() => {
    const i = ids.current.indexOf(activeStepId);
    if (i >= 0 && i < ids.current.length - 1) setActive(ids.current[i + 1]);
  }, [activeStepId]);
  const prev = useCallback(() => {
    const i = ids.current.indexOf(activeStepId);
    if (i > 0) setActive(ids.current[i - 1]);
  }, [activeStepId]);
  const value = useMemo(() => ({ steps, activeStepId, goTo, next, prev }), [steps, activeStepId, goTo, next, prev]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Lista pașilor (sus): pasul curent, cei terminați (✓) și cei următori. */
export function Stepper() {
  const { steps, activeStepId, goTo } = useWizard();
  const active = steps.findIndex((s) => s.id === activeStepId);
  return (
    <nav aria-label="progress" className="mb-4">
      <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2">
        {steps.map((s, i) => {
          const st = activeStepId === s.id ? "active" : active > i ? "done" : "pending";
          return (
            <li key={s.id}>
              <button
                onClick={() => goTo(s.id)}
                aria-current={st === "active" ? "step" : undefined}
                className={`w-full text-left px-3 py-2 rounded border transition ${
                  st === "active" ? "bg-primary text-primary-foreground border-primary" : st === "done" ? "bg-muted/50 border-muted" : "bg-background border-muted"
                } hover-scale`}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span
                    className={`inline-flex items-center justify-center h-5 w-5 rounded-full border ${
                      st === "active"
                        ? "bg-primary-foreground text-primary"
                        : st === "done"
                          ? "bg-success/10 text-success border-success/30"
                          : "bg-muted text-muted-foreground border-muted"
                    }`}
                    aria-hidden={true}
                  >
                    {st === "done" ? "✓" : i + 1}
                  </span>
                  <span>
                    {i + 1}. {s.title}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * O secțiune pliabilă a asistentului. Cu „restrângere automată” activă e deschisă doar
 * secțiunea pasului curent; la deschidere se derulează la ea și, cu „salt automat”, se
 * pune cursorul în primul câmp.
 */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const { activeStepId, goTo } = useWizard();
  const { autoCollapseEnabled, autoJumpEnabled } = useSmartNav();
  const open = autoCollapseEnabled ? activeStepId === id : true;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.parentElement?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (!autoJumpEnabled) return;
    const t = setTimeout(() => {
      const a = document.activeElement;
      if (a && a !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      ref.current?.querySelector<HTMLElement>('input, select, textarea, button, [tabindex]:not([tabindex="-1"])')?.focus();
    }, 200);
    return () => clearTimeout(t);
  }, [open, autoJumpEnabled]);
  return (
    <Accordion type="single" collapsible value={open ? id : ""} className="w-full">
      <AccordionItem value={id}>
        <AccordionTrigger onClick={() => goTo(id)}>{title}</AccordionTrigger>
        <AccordionContent>
          <span className="sr-only" aria-live="polite">
            {open ? `${title} deschis` : `${title} închis`}
          </span>
          <div ref={ref} className="animate-fade-in">
            {children}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
