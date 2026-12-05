// Romanian only (decision of 04.12.2026). ro.json is the dictionary of the current app
// (732 keys), extracted from it on 04.12.2026; it is now the editable source of the texts.
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ro from "./ro.json";

i18n.use(initReactI18next).init({
  resources: { ro: { translation: ro } },
  lng: "ro",
  fallbackLng: "ro",
  supportedLngs: ["ro"],
  interpolation: { escapeValue: false },
});

export default i18n;

// Al doilea dicționar al versiunii actuale, folosit când cheia lipsește din cel principal.
const FALLBACK_RO: Record<string, string> = {
  "unifiedSelector.solvent": "Solvent",
  "unifiedSelector.selectSolventDesc": "Selectați solventul pentru acest PEV",
  "doseCalculator.solvents.waterForInjection": "Apă pentru preparate injectabile",
  "doseCalculator.selectSolvent": "Selectează solventul",
  "solventGroups.pevNumber": "PEV {{number}}",
  "solventGroups.individual": "Medicamente individuale",
  "solventGroups.unassigned": "Medicamente neasignate",
  "solventGroups.dropHere": "Trageți medicamentele aici pentru a le grupa",
  "solventGroups.noIndividual": "Niciun medicament individual",
  "solventGroups.validation.title": "Vă rugăm să corectați următoarele probleme:",
  "solventGroups.validation.noSolvent": "{{pev}} PEV: Niciun solvent selectat",
  "solventGroups.validation.emptyPev": "{{pev}} PEV: Niciun medicament asignat",
};
const looksLikeKey = (s: unknown) => typeof s == "string" && s.includes(".") && !s.includes(" ") && /^[a-zA-Z0-9._-]+$/.test(s);
const humanize = (key: string) =>
  (key.split(".").pop() || key)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

/**
 * Traducerea „sigură” a versiunii actuale (pasul 3 și pasul 4): dicționarul principal, apoi
 * dicționarul de rezervă, apoi textul implicit, apoi cheia transformată în cuvinte.
 */
export function tSafe(key: string, fallback?: string, vars?: Record<string, unknown>): string {
  try {
    const v = i18n.t(key, vars as never) as unknown as string;
    if (v === key || looksLikeKey(v)) {
      const f = FALLBACK_RO[key];
      if (f) return vars && f.includes("{{") ? f.replace(/\{\{(\w+)\}\}/g, (m, k) => String(vars[k] || "") || m) : f;
      return fallback || humanize(key);
    }
    return v;
  } catch {
    return FALLBACK_RO[key] || fallback || humanize(key);
  }
}
