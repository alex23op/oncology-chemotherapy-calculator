// Riscul emetogen al schemei (pasul 3), ca în versiunea actuală: fiecare medicament primește
// nivelul din `emetogenic-risk.json` (prima intrare al cărei nume e conținut în numele
// medicamentului; doza peste prag poate ridica nivelul), iar riscul total e cel mai mare.
// AC (doxorubicină + ciclofosfamidă) e întotdeauna risc înalt. Medicamentele neclasificate
// sunt considerate risc scăzut.
import data from "./data/emetogenic-risk.json";

export type RiskLevel = "minimal" | "low" | "moderate" | "high";
interface DrugRule {
  drugName: string;
  riskLevel: RiskLevel;
  doseDependency?: { threshold: number; unit: string; higherRisk: RiskLevel };
  notes?: string;
}
export interface LevelInfo {
  level: RiskLevel;
  risk: string;
  description: string;
  timeframe: { acute: string; delayed: string };
}
export const RISK_LEVELS = data.levels as Record<RiskLevel, LevelInfo>;
const RULES = data.drugs as DrugRule[];
const ORDER: Record<RiskLevel, number> = { minimal: 0, low: 1, moderate: 2, high: 3 };

export interface DrugRisk<D> {
  drug: D;
  riskLevel: RiskLevel;
  /** Nota, ca în versiunea actuală (în engleză, cu sufixul pragului de doză). */
  notes?: string;
  /** Pentru afișare: nota fără sufix și pragul de doză depășit, ca să poată fi traduse separat. */
  baseNotes?: string;
  doseThreshold?: { threshold: number; unit: string };
}
export function classifyEmetogenicRisk<D extends { name: string; dosage?: string | number }>(drugs: D[]): { overallRisk: RiskLevel; drugRisks: DrugRisk<D>[] } {
  let overall: RiskLevel = "minimal";
  const drugRisks: DrugRisk<D>[] = [];
  for (const d of drugs) {
    const rule = RULES.find((r) => d.name.toLowerCase().includes(r.drugName.toLowerCase()));
    if (rule) {
      let level = rule.riskLevel;
      let notes = rule.notes;
      let doseThreshold: DrugRisk<D>["doseThreshold"];
      if (rule.doseDependency && d.dosage && parseFloat(String(d.dosage)) >= rule.doseDependency.threshold) {
        level = rule.doseDependency.higherRisk;
        notes = `${notes || ""} (Dose ≥${rule.doseDependency.threshold}${rule.doseDependency.unit})`.trim();
        doseThreshold = { threshold: rule.doseDependency.threshold, unit: rule.doseDependency.unit };
      }
      drugRisks.push({ drug: d, riskLevel: level, notes, baseNotes: rule.notes, ...(doseThreshold ? { doseThreshold } : {}) });
      if (ORDER[level] > ORDER[overall]) overall = level;
    } else {
      drugRisks.push({ drug: d, riskLevel: "low", notes: "Risk level not classified", baseNotes: "Risk level not classified" });
      if (ORDER.low > ORDER[overall]) overall = "low";
    }
  }
  const names = drugs.map((d) => d.name.toLowerCase());
  if (names.some((n) => n.includes("doxorubicin") || n.includes("adriamycin")) && names.some((n) => n.includes("cyclophosphamide"))) overall = "high";
  return { overallRisk: overall, drugRisks };
}
