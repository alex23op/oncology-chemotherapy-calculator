// Defectele găsite la auditul din 30.12.2026 și încă nereparate (defecte-cunoscute.json).
// Cât timp un defect e în listă, testul lui trece DOAR dacă defectul e încă prezent. După reparare, testul cere
// scoaterea lui din listă; de atunci, revenirea defectului pică testul.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "defecte-cunoscute.json");

/** @param {string} suita */
export function verificari(suita) {
  const cunoscute = new Map(JSON.parse(fs.readFileSync(FILE, "utf8")).filter((d) => d.suita === suita).map((d) => [d.cheie, d]));
  const vazute = new Set();
  const esecuri = [];
  let bune = 0;
  /** Verificare obișnuită: trebuie să fie corectă. */
  const check = (nume, ok, detaliu = "") => {
    if (ok) bune++;
    else esecuri.push(nume);
    console.log(`${ok ? "ok    " : "EȘEC  "} ${nume}${ok ? "" : "  " + (typeof detaliu === "string" ? detaliu : JSON.stringify(detaliu))}`);
  };
  /**
   * Verificarea unui defect din audit. `corect` = comportamentul cerut; `prezent` = defectul, exact cum a fost găsit.
   * Dacă nu e nici una, nici alta (de exemplu, testul nu mai găsește câmpul), verificarea pică.
   */
  const defect = (cheie, corect, prezent, detaliu = "") => {
    const d = cunoscute.get(cheie);
    vazute.add(cheie);
    if (!d) return check(cheie, corect, detaliu);
    if (corect) check(`${cheie}: reparat? Scoateți-l din tests/audit/defecte-cunoscute.json`, false, detaliu);
    else if (!prezent) check(`${cheie}: nici corect, nici defectul cunoscut`, false, detaliu);
    else console.log(`defect ${cheie}: ${d.titlu} (pasul ${d.pas})`);
  };
  /** La final: toate defectele din listă au fost căutate. Întoarce codul de ieșire. */
  const gata = ({ partial = false } = {}) => {
    if (!partial) for (const k of cunoscute.keys()) if (!vazute.has(k)) check(`${k}: defectul din listă nu a fost căutat`, false);
    const n = [...cunoscute.keys()].filter((k) => vazute.has(k)).length;
    console.log(esecuri.length ? `\n${esecuri.length} verificări eșuate` : `\ntoate verificările au trecut (${bune}); defecte cunoscute, încă nereparate: ${n}`);
    return esecuri.length ? 1 : 0;
  };
  return { check, defect, gata };
}
