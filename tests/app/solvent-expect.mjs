// Solventul și volumul așteptate pe fișă fără nicio alegere a medicului (decizia din 29.12.2026), scrise
// independent de src/core/solvent.ts: 5-FU de cel puțin 22 h pe pompă; „bolus”/„push” (și 5-FU în 2-5 minute)
// ca bolus; altfel solventul schemei, cu volumul doar când schema are unul singur, altfel „___ mL”.
const NO_SOLVENT = /^\s*(po|p\.o\.|oral|im|i\.m\.|sc|s\.c\.|sq)\s*$/i;
export function expectSolvent(d) {
  if (NO_SOLVENT.test(String(d.route || ""))) return { solvent: "", cell: "–" };
  const t = String(d.administrationDuration || "");
  const hours = Number((t.match(/^(\d+)\s*(h|hours)/) || [])[1] || 0);
  if (d.name === "5-Fluorouracil" && hours >= 22) return { solvent: "Pompă elastomerică", cell: "Pompă elastomerică" };
  if (/^(bolus|push)/i.test(t) || (d.name === "5-Fluorouracil" && t.startsWith("2-5 min"))) return { solvent: "Bolus", cell: "Bolus" };
  const solvent = (d.availableSolvents || [])[0] || "Normal Saline 0.9%";
  const label = solvent === "D5W" ? "Glucoză 5%" : "NaCl 0,9%";
  const found = String(d.dilution || "").match(/[\d-]+(?=\s?mL)/g) || [];
  let v;
  if (found.length === 1 && !found[0].includes("-")) v = Number(found[0]);
  else if (!found.length && d.availableVolumes && (d.availableVolumes.length === 1 || d.printDefaultVolume)) v = d.availableVolumes[0];
  return v ? { solvent, volume: v, cell: `${label} ${v} mL` } : { solvent, volumePending: true, cell: `${label} ___ mL` };
}
/** Pune pe un medicament din referință valorile așteptate acum. */
export function applyExpected(target, d) {
  const { cell, ...x } = expectSolvent(d);
  void cell;
  delete target.volume;
  delete target.volumePending;
  return Object.assign(target, x);
}
