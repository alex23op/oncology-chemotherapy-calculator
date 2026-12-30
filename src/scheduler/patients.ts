// cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Pacienții salvați (onco_patients_v1): citirea și salvarea din src/core/patients (H9), ca în
// calculator; combinarea la importul unui fișier e a programatorului.

import { PATIENTS_DEL, fingerprint, isGone, mergeMarks, recordChanges } from "@/core/deletions";
import { PATIENTS_KEY, cleanPatient, loadPatients, savePatients } from "@/core/patients";

function mergePatients(local, incoming) {
  const out = /* @__PURE__ */ new Map();
  local.forEach((p) => out.set(p.id, p));
  (Array.isArray(incoming) ? incoming : []).forEach((p) => {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id) return;
    p = cleanPatient(p);
    const cur = out.get(p.id);
    if (!cur || (Number(p.savedAt) || 0) > (Number(cur.savedAt) || 0)) out.set(p.id, p);
  });
  return [...out.values()];
}

/** Combină pacienții cu cei din fișier; cei șterși nu revin. `restore`: import sau copie restaurată. */
function combinePatients(incoming, marks, restore, storage = localStorage) {
  const known = restore ? null : mergeMarks(PATIENTS_DEL, marks, storage);
  const all = mergePatients(loadPatients(storage), incoming);
  if (!known) {
    recordChanges(PATIENTS_DEL, { restored: all.map((p) => fingerprint(p.id)) }, storage);
    return all;
  }
  return all.filter((p) => !isGone(known, fingerprint(p.id), p.savedAt));
}

export { PATIENTS_KEY, loadPatients, savePatients, mergePatients, combinePatients };
