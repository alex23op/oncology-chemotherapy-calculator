// cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Fișele salvate de calculator (onco_sheets_v1). Citirea, potrivirea cu programarea și ștergerea
// vin din src/core/sheets (H9): aceeași implementare ca în calculator, care ține cont și de ziua
// fișei (8/15). Limitele de doză (pentru cumulative) sunt cele din src/core/data.
import { drugDisplayName } from "@/core/data";
import { NO_SOLVENT_ROUTE } from "@/core/doseStep";
import { basisUnit, dayDoseText, doseTotal, pumpDuration } from "@/core/doseBasis";
import { dayText, durationText, schemeDoseText, solventCell, unitText } from "@/core/sheetView";
import { SHEETS_DEL, isGone, mergeMarks, recordChanges } from "@/core/deletions";
import { isProposed } from "./logic";
import { otherBoundSheets, sheetDate, unmarkedSheetIds, MAX_SHEETS, SHEETS_KEY, capSheets, cleanSheet, doneSheetIds, loadSheets, matchSheet, pruneSheets } from "@/core/sheets";

function pharmacyRows(A2, sheets, day) {
  return A2.filter((a) => a.da === day && a.tip === "Cur\u0103" && a.st !== "anulat" && a.st !== "amanat" && !isProposed(a)).sort((a, b) => a.ti.localeCompare(b.ti)).map((appt) => ({ appt, sheet: matchSheet(sheets, appt) }));
}
// C1 (06.12.2026): fișele curelor efectuate din `appts` nu se scot la depășirea limitei
function saveSheets(list, storage = localStorage, max = MAX_SHEETS, appts = []) {
  const sorted = list.slice().sort((a, b) => a.savedAt - b.savedAt);
  storage.setItem(SHEETS_KEY, JSON.stringify(capSheets(sorted, max, new Set([...doneSheetIds(sorted, appts), ...unmarkedSheetIds(sorted, appts)]))));
}
function mergeSheets(local, incoming) {
  const out = /* @__PURE__ */ new Map();
  local.forEach((s) => out.set(s.id, s));
  (Array.isArray(incoming) ? incoming : []).forEach((s) => {
    if (!s || typeof s !== "object" || !s.id || !Array.isArray(s.drugs) || !(Number(s.cycle) > 0)) return;
    s = Object.assign({}, cleanSheet(s), { id: String(s.id), cycle: Math.floor(Number(s.cycle)), premeds: Array.isArray(s.premeds) ? s.premeds.map(String) : [] });
    const cur = out.get(s.id);
    const a = Number(s.savedAt) || 0, b = cur ? Number(cur.savedAt) || 0 : -1;
    // la aceeași fișă câștigă bifa „nu s-a administrat” pusă ultima
    if (a > b || (a === b && (Number(s.mk) || 0) > (Number(cur.mk) || 0))) out.set(s.id, s);
  });
  return [...out.values()];
}

/**
 * Combină fișele cu cele din fișier: cele șterse (aici sau pe alt calculator) nu revin, în afară de fișele curelor
 * efectuate, care se păstrează mereu (C1). `restore`: import sau copie restaurată – fișele din ea se pun la loc.
 */
function combineSheets(incoming, marks, appts, restore, storage = localStorage) {
  const known = restore ? null : mergeMarks(SHEETS_DEL, marks, storage);
  const all = mergeSheets(loadSheets(storage), incoming);
  const back = (Array.isArray(incoming) ? incoming : []).filter((s) => s && s.id).map((s) => String(s.id));
  if (!known) {
    recordChanges(SHEETS_DEL, { restored: back }, storage);
    return all;
  }
  const done = doneSheetIds(all, appts, { far: true });
  const saved = all.filter((s) => done.has(s.id) && isGone(known, s.id, s.savedAt)).map((s) => s.id);
  if (saved.length) recordChanges(SHEETS_DEL, { restored: saved }, storage);
  return all.filter((s) => done.has(s.id) || !isGone(known, s.id, s.savedAt));
}

/** Un medicament pe lista pentru farmacie, în română și cu „/zi” (auditul 2, N17). */
function pharmacyDrug(d) {
  const [, num, unit] = /^(\S+)\s+(.*)$/.exec(String(d.schemeDose || "")) || [null, String(d.schemeDose || ""), ""];
  // doza pe zi și totalul, ca pe fișă (B-06, 31.12.2026)
  const row = { name: d.name, unit: unit || d.unit, day: d.day, route: d.route };
  const total = doseTotal(row, d.dose, d.solvent);
  return {
    name: drugDisplayName(String(d.name || "")),
    dose: /^(mg|units)$/.test(String(d.unit || "")) ? dayDoseText(row, d.dose) + (total ? (total.text.startsWith("×") ? " " : ", ") + total.text : "") : String(d.dose ?? "") + " " + unitText(String(d.unit || "")) + (/\/day\b/.test(unit || "") ? "/zi" : ""),
    schemeDose: schemeDoseText(num, unit && basisUnit(row)).trim(),
    solvent: solventCell(d) || (NO_SOLVENT_ROUTE.test(String(d.route || "")) ? "\u2013" : ""), // altfel solventul doar nu e notat pe fișă
    duration: pumpDuration(durationText(d.duration), row, d.solvent),
    day: dayText(d.day)
  };
}

export { otherBoundSheets, sheetDate, unmarkedSheetIds, SHEETS_KEY, loadSheets, matchSheet, pruneSheets, pharmacyRows, pharmacyDrug, saveSheets, mergeSheets, combineSheets };
