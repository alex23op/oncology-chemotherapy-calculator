// Printed sheet + Word export for EVERY regimen (one standard patient, cycle 1, regimen premedications
// as the app offers them, choice drugs set to their first option). Each case starts from cleared
// app data, so cases are independent.
//   node tests/oracle/gen-golden-sheets.mjs        (about 20-30 minutes)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { openApp, vault, writeJson } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const HARNESS = path.join(dir, ".cache/harness.html");
const OUT = process.env.OUT_DIR || path.join(root, "tests/golden/sheets");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;

async function docxText(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const xml = await zip.file("word/document.xml").async("string");
  return xml.split(/<\/w:p>/)
    .map((p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""))
    .map((s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    .filter((s) => s.trim() !== "");
}

const app = await openApp(HARNESS);
const pg = app.page;
await pg.setViewportSize({ width: 1300, height: 1800 });
await vault(pg);
const ids = await pg.evaluate(() => window.__oracle.Ln.flatMap((g) => g.regimens.map((r) => r.id)));
const results = [];
for (const rid of ids) {
  if (ONLY && !ONLY.includes(rid)) continue;
  app.dialogs.length = 0;
  await pg.evaluate((rid) => {
    const O = window.__oracle;
    for (const k of ["onco_programator_v1", "onco_programator_v1_hist", "onco_sheets_v1", "onco_patients_v1"]) localStorage.removeItem(k);
    const reg = O.Ln.flatMap((g) => g.regimens).find((r) => r.id === rid);
    const pd = {
      firstName: "Ion", lastName: "Popescu", fullName: "Popescu Ion", cnp: "1960515400012", foNumber: "F-1",
      weight: "80", height: "178", age: "60", sex: "male", creatinine: "1", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL",
      cycleNumber: 1, treatmentDate: "2026-12-04", bsa: 1.98, creatinineClearance: 88.89, effectiveBsa: 1.98,
    };
    const choices = {};
    O.drugs(reg, 1.98, 80, 60, 88.89, {}, 1).forEach((G, i) => { if (G.choiceSpec) choices[`${rid}|${i}`] = G.choiceSpec.options[0].value; });
    localStorage.setItem("clinical-treatment-data", JSON.stringify({
      patientData: pd, regimenData: { selectedRegimen: reg }, isSessionComplete: false,
      lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString(),
      doseWork: { key: `${O.__ocWho(pd)}|${rid}|1`, inputsKey: "seed", choices, saved: null },
    }));
  }, rid);
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(500);
  await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(400);
  await pg.getByText("Calcul doze").first().click();
  await pg.waitForTimeout(800);
  await pg.getByText("Salvează dozele").last().click();
  await pg.waitForTimeout(300);
  const gen = pg.getByText("Generează fișa tratament").last();
  const enabled = await gen.isEnabled();
  let sheetText = null, docx = null, landedOnReview = null;
  if (enabled) {
    await gen.click();
    await pg.waitForTimeout(1200);
    // Regimens without a known interval stop at "Detalii tratament" (next-cycle date); the sheet is in the last step.
    landedOnReview = await pg.getByText("Exportă DOCX").isVisible().catch(() => false);
    if (!landedOnReview) {
      await pg.getByText("Revizuire & Print").first().click();
      await pg.waitForTimeout(1000);
    }
    if (await pg.getByText("Exportă DOCX").isVisible().catch(() => false)) {
      sheetText = await pg.evaluate(() => {
        const h = [...document.body.querySelectorAll("*")].find((e) => !/^(SCRIPT|STYLE|TEMPLATE|IFRAME)$/.test(e.tagName) && e.childElementCount === 0 && e.getClientRects().length > 0 && /FIȘĂ DE TRATAMENT CHIMIOTERAPIC/i.test(e.innerText || ""));
        let n = h;
        while (n && n !== document.body && !/Aplicația nu verifică/.test(n.innerText || "")) n = n.parentElement;
        return n && n !== document.body ? n.innerText : null;
      });
      const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
      docx = { suggestedFilename: dl.suggestedFilename(), paragraphs: await docxText(await dl.path()) };
    }
  }
  if (process.env.DUMP) fs.writeFileSync("/tmp/shdbg/" + rid + ".txt", await pg.innerText("body"));
  const toasts = await pg.evaluate(() => [...document.querySelectorAll("[data-sonner-toast]")].map((t) => t.innerText.trim()));
  const sheets = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
  results.push({ regimen: rid, generateEnabled: enabled, landedOnReview, dialogs: app.dialogs.slice(), toasts, sheetText, docx, sheetRecord: sheets[0] || null });
  process.stdout.write(enabled && sheetText ? "." : enabled ? "x" : "-");
}
if (app.errors.length) throw new Error("page errors:\n" + app.errors.join("\n"));
await app.close();
// Write in 4 files to keep each reviewable.
const chunk = Math.ceil(results.length / 4);
for (let i = 0; i < 4; i++) writeJson(path.join(OUT, `sheets-${i + 1}.json`), results.slice(i * chunk, (i + 1) * chunk));
console.log("\n", results.length, "regimens;", results.filter((r) => r.sheetText).length, "sheets;", results.filter((r) => !r.generateEnabled).length, "blocked");
