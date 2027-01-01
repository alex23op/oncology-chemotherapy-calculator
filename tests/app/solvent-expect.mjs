// Solventul și volumul așteptate pe fișă fără nicio alegere a medicului (decizia din 29.12.2026), scrise
// independent de src/core/solvent.ts: 5-FU de cel puțin 22 h pe pompă; „bolus”/„push” (și 5-FU în 2-5 minute)
// ca bolus; altfel solventul schemei, cu volumul doar când schema are unul singur, altfel „___ mL”.
const NO_SOLVENT = /^\s*(po|p\.o\.|oral|im|i\.m\.|sc|s\.c\.|sq)\s*$/i;
// Volumele din documentul de referință (30.12.2026, revăzute la 01.01.2027), scrise separat de solvent-volumes.json.
const FIXED = { Oxaliplatin: 500, Irinotecan: 500, Leucovorin: 250, Cyclophosphamide: 500, Gemcitabine: 250, Pemetrexed: 100, Trastuzumab: 250, Pertuzumab: 250, Ramucirumab: 250, "Trastuzumab deruxtecan": 100, Bevacizumab: 100, Panitumumab: 100, "Ziv-aflibercept": 100, Cetuximab: 500, Atezolizumab: 250, Durvalumab: 250, Nivolumab: 100, Pembrolizumab: 100, Ipilimumab: 100, Topotecan: 250 };
function reference(d, dose) {
  if (FIXED[d.name]) return FIXED[d.name];
  const n = Number(String(d.dosage).replace(/[^\d.]/g, ""));
  if (d.name === "Carboplatin") return String(d.dosage + d.unit).includes("AUC") && n > 1.5 ? 500 : 250;
  if (d.name === "Cisplatin") return n > 25 ? 1000 : 500;
  if (d.name === "Paclitaxel") return n > 100 ? 500 : 250;
  if (d.name === "Docetaxel") return 500;
  if (d.name === "Etoposide") return dose >= 200 ? 1000 : 500;
  if (d.name === "Pegylated Liposomal Doxorubicin") return dose >= 90 ? 500 : 250;
  return undefined;
}
export function expectSolvent(d, dose) {
  if (NO_SOLVENT.test(String(d.route || ""))) return { solvent: "", cell: "–" };
  const t = String(d.administrationDuration || "");
  const hours = Number((t.match(/^(\d+)\s*(h|hours)/) || [])[1] || 0);
  if (d.name === "5-Fluorouracil" && hours >= 22) return { solvent: "Pompă elastomerică", cell: "Pompă elastomerică" };
  if (/^(bolus|push)/i.test(t) || (d.name === "5-Fluorouracil" && t.startsWith("2-5 min"))) return { solvent: "Bolus", cell: "Bolus" };
  const solvent = (d.availableSolvents || [])[0] || "Normal Saline 0.9%";
  const label = solvent === "D5W" ? "Glucoză 5%" : "NaCl 0,9%";
  const found = String(d.dilution || "").match(/[\d-]+(?=\s?mL)/g) || [];
  let v = reference(d, Number(dose));
  if (v);
  else if (found.length === 1 && !found[0].includes("-")) v = Number(found[0]);
  else if (!found.length && d.availableVolumes && (d.availableVolumes.length === 1 || d.printDefaultVolume)) v = d.availableVolumes[0];
  return v ? { solvent, volume: v, cell: `${label} ${v} mL` } : { solvent, volumePending: true, cell: `${label} ___ mL` };
}
/** Pune pe un medicament din referință valorile așteptate acum. */
export function applyExpected(target, d) {
  const { cell, ...x } = expectSolvent(d, target.dose ?? target.finalDose);
  void cell;
  delete target.volume;
  delete target.volumePending;
  return Object.assign(target, x);
}
