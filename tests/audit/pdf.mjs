// Fișa tipărită, ca PDF, și textul fiecărei pagini (cu pdftotext, din poppler-utils).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** @returns {Promise<string[]>} textul paginilor, în ordine */
export async function paginiPdf(pg) {
  await pg.evaluate(() => document.body.classList.add("printing-protocol"));
  const pdf = await pg.pdf({ preferCSSPageSize: true, printBackground: true });
  await pg.evaluate(() => document.body.classList.remove("printing-protocol"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onco-pdf-"));
  try {
    const f = path.join(dir, "fisa.pdf");
    fs.writeFileSync(f, pdf);
    let text;
    try {
      text = execFileSync("pdftotext", ["-raw", f, "-"], { maxBuffer: 1 << 26 }).toString();
    } catch (e) {
      throw new Error("pdftotext nu a putut citi PDF-ul (e instalat poppler-utils?): " + e.message);
    }
    return text.split("\f").filter((t) => t.trim());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * B-04 (31.12.2026): fiecare pagină are pacientul, CNP-ul și F.O., iar „pagina 2 din 3” e corect, separat pentru fiecare fișă.
 * `fise`: numărul de fișe (ziua 1, 8, 15). @returns {string[]} problemele găsite
 */
export function paginiGresite(pagini, { nume, cnp, fo }, fise) {
  const out = [];
  const lipit = (t) => String(t).replace(/\s+/g, "");
  const nr = pagini.map((t, i) => {
    for (const v of [nume, cnp, fo]) if (!lipit(t).includes(lipit(v))) out.push(`pagina ${i + 1} fără „${v}”`);
    const m = [...t.matchAll(/C\d+\s+Z(\d+)(?:–\d+)?\s+·\s+Fișa\s+nr\.\s+\d{6}\s+·\s+pagina\s+(\d+)\s+din\s+(\d+)/g)];
    if (m.length !== 1) out.push(`pagina ${i + 1}: ${m.length} numerotări`);
    return m[0] ? m[0].slice(1).map(Number) : [0, 0, 0];
  });
  let k = 0, gasite = 0;
  while (k < nr.length) {
    const [zi, , total] = nr[k];
    gasite++;
    for (let j = 0; j < Math.max(total, 1); j++) if (String(nr[k + j]) !== String([zi, j + 1, total])) out.push(`numerotare: ${JSON.stringify(nr)}`);
    k += Math.max(total, 1);
  }
  if (gasite !== fise) out.push(`${gasite} fișe numerotate, ${fise} pe ecran`);
  return out;
}
