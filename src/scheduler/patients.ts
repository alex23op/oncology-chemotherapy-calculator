// cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Pacienții salvați (onco_patients_v1): citirea și salvarea din src/core/patients (H9), ca în
// calculator; combinarea la importul unui fișier e a programatorului.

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

export { PATIENTS_KEY, loadPatients, savePatients, mergePatients };
