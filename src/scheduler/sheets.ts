// cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Fișele salvate de calculator (onco_sheets_v1). Citirea, potrivirea cu programarea și ștergerea
// vin din src/core/sheets (H9): aceeași implementare ca în calculator, care ține cont și de ziua
// fișei (8/15). Limitele de doză (pentru cumulative) sunt cele din src/core/data.
import { isProposed } from "./logic";
import { MAX_SHEETS, SHEETS_KEY, capSheets, cleanSheet, doneSheetIds, loadSheets, matchSheet, pruneSheets } from "@/core/sheets";

function pharmacyRows(A2, sheets, day) {
  return A2.filter((a) => a.da === day && a.tip === "Cur\u0103" && a.st !== "anulat" && a.st !== "amanat" && !isProposed(a)).sort((a, b) => a.ti.localeCompare(b.ti)).map((appt) => ({ appt, sheet: matchSheet(sheets, appt) }));
}
// C1 (06.12.2026): fișele curelor efectuate din `appts` nu se scot la depășirea limitei
function saveSheets(list, storage = localStorage, max = MAX_SHEETS, appts = []) {
  const sorted = list.slice().sort((a, b) => a.savedAt - b.savedAt);
  storage.setItem(SHEETS_KEY, JSON.stringify(capSheets(sorted, max, doneSheetIds(sorted, appts))));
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

export { SHEETS_KEY, loadSheets, matchSheet, pruneSheets, pharmacyRows, saveSheets, mergeSheets };
