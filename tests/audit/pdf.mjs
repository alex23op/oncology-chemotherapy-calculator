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
