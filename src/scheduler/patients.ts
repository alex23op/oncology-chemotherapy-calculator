// @ts-nocheck – cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Pacienții salvați (onco_patients_v1), ca în calculator.

var PATIENTS_KEY = "onco_patients_v1";
function loadPatients(storage = localStorage) {
  try {
    const v = JSON.parse(storage.getItem(PATIENTS_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => !!x && typeof x === "object" && typeof x.id === "string" && !!x.id) : [];
  } catch {
    return [];
  }
}
function savePatients(list, storage = localStorage, max = 2e3) {
  storage.setItem(PATIENTS_KEY, JSON.stringify(list.slice().sort((a, b) => a.savedAt - b.savedAt).slice(-max)));
}
function mergePatients(local, incoming) {
  const out = /* @__PURE__ */ new Map();
  local.forEach((p) => out.set(p.id, p));
  (Array.isArray(incoming) ? incoming : []).forEach((p) => {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id) return;
    const cur = out.get(p.id);
    if (!cur || (Number(p.savedAt) || 0) > (Number(cur.savedAt) || 0)) out.set(p.id, p);
  });
  return [...out.values()];
}

export { PATIENTS_KEY, loadPatients, savePatients, mergePatients };
