// cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Fișele salvate de calculator (onco_sheets_v1). Citirea, potrivirea cu programarea și ștergerea
// vin din src/core/sheets (H9): aceeași implementare ca în calculator, care ține cont și de ziua
// fișei (8/15). Limitele de doză (pentru cumulative) sunt cele din src/core/data.
import { drugDisplayName } from "@/core/data";
import { NO_SOLVENT_ROUTE } from "@/core/doseStep";
import { dayText, durationText, solventText, unitText } from "@/core/sheetView";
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
    if (!cur || (Number(s.savedAt) || 0) > (Number(cur.savedAt) || 0)) out.set(s.id, s);
  });
  return [...out.values()];
}

/** Un medicament pe lista pentru farmacie, în română și cu „/zi” (auditul 2, N17). */
function pharmacyDrug(d) {
  const perDay = /\/day\b/.test(String(d.schemeDose || ""));
  const [, num, unit] = /^(\S+)\s+(.*)$/.exec(String(d.schemeDose || "")) || [null, String(d.schemeDose || ""), ""];
  return {
    name: drugDisplayName(String(d.name || "")),
    dose: String(d.dose ?? "") + " " + unitText(String(d.unit || "")) + (perDay ? "/zi" : ""),
    schemeDose: (num + " " + unitText(unit)).trim(),
    solvent: (solventText(d.solvent) + (d.volume ? " " + d.volume + " mL" : "")).trim() || (NO_SOLVENT_ROUTE.test(String(d.route || "")) ? "\u2013" : ""), // altfel solventul doar nu e notat pe fișă
    duration: durationText(d.duration),
    day: dayText(d.day)
  };
}

export { otherBoundSheets, sheetDate, unmarkedSheetIds, SHEETS_KEY, loadSheets, matchSheet, pruneSheets, pharmacyRows, pharmacyDrug, saveSheets, mergeSheets };
