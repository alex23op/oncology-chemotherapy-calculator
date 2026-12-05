// Teste pentru deciziile din pașii 4–5, pe fișierul construit (dist-single/oncologie.html):
// - O15: volumul de solvent ales la „Calcul doze” ajunge pe fișă; fără alegere, ca acum;
// - O19: ciclul din legătura programatorului (&cycle=) completează numărul ciclului;
// - O17: numărul ciclului se salvează ca număr;
// - O20: pasul 5 nu trece singur la pasul 6 (cu „salt automat” activ);
// - M2: paclitaxel 200 mg/m² la 3 săptămâni nu mai dă alarmă; peste limită, da.
// Folosire: node tests/app/doses-treatment.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const form = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}"));
const sheets = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
async function open(hash = "") {
  const app = await openApp(FILE, { frozen: true, hash });
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  await vault(app.page);
  await app.page.waitForTimeout(800);
  return app;
}
const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400012", foNumber: "FO-2026/123", weight: "80", height: "178", age: "60", creatinine: "1" };
async function fillPatient(pg) {
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  await pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first().click();
  await pg.getByRole("option", { name: "Masculin", exact: true }).click();
  await pg.waitForTimeout(600);
}
const step = async (pg, label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await pg.waitForTimeout(500);
};
async function chooseRegimen(pg, cancerIdx, name) {
  await step(pg, "2.");
  await pg.locator("main .border.rounded-lg.p-4").nth(cancerIdx).locator("button").first().click();
  await pg.waitForTimeout(500);
  await pg.locator(`xpath=//h4[normalize-space(text())="${name}"]/ancestor::div[contains(@class,"p-3")][1]//button[normalize-space()="Calculează dozele"]`).first().click();
  await pg.waitForTimeout(800);
}
const BREAST = 0, LUNG = 1;

// O15 + O20 + O17: AC-T, volumul de doxorubicină ales, fișa generată.
{
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await chooseRegimen(pg, BREAST, "AC-T (Neoadjuvant)");
  await step(pg, "4.");
  check("selectorul de volum apare doar la medicamentele cu mai multe volume", (await pg.getByTestId("dose-volume").count()) >= 1);
  await pg.getByTestId("dose-volume").first().click();
  await pg.getByRole("option", { name: "250 ml" }).click();
  await pg.waitForTimeout(400);
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1200);
  const f = await form(pg);
  const drugs = f.doseData?.treatmentData?.calculatedDrugs || [];
  const dox = drugs.find((d) => d.name === "Doxorubicin");
  const cyc = drugs.find((d) => d.name === "Cyclophosphamide");
  check("O15: volumul ales (250 ml) e pe fișă", dox && dox.volume === 250, JSON.stringify(dox && dox.volume));
  check("O15: fără alegere, volumul nu apare (ca acum)", cyc && cyc.volume === undefined, JSON.stringify(cyc && cyc.volume));
  const sh = (await sheets(pg)).at(-1);
  check("fișa salvată local are volumul ales", !!sh && JSON.stringify(sh).includes("250"), JSON.stringify(sh && sh.drugs));
  // după generare, asistentul e la pasul 5; o schimbare a ciclului nu mută la pasul 6 (O20)
  const open5 = await pg.locator("#cycle-number").isVisible();
  check("după generare, pasul 5 e deschis", open5);
  await pg.fill("#cycle-number", "3");
  await pg.waitForTimeout(800);
  check("O20: după schimbarea ciclului, pasul 5 rămâne deschis", await pg.locator("#cycle-number").isVisible());
  const f2 = await form(pg);
  check("O17: ciclul se salvează ca număr", f2.patientData?.cycleNumber === 3, JSON.stringify(f2.patientData?.cycleNumber));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// O19: ciclul din legătura programatorului.
{
  const app = await open("#/?regimen=ac-t-neoadj&appt=a1&cycle=4");
  const pg = app.page;
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  const f = await form(pg);
  check("O19: ciclul din legătură (4) e completat", f.patientData?.cycleNumber === 4, JSON.stringify(f.patientData?.cycleNumber));
  await step(pg, "5.");
  check("O19: pasul 5 arată ciclul 4", (await pg.inputValue("#cycle-number")) === "4");
  await step(pg, "4.");
  check("O19: cardul pentru programator propune ciclul 5", (await pg.getByTestId("scheduler-info").innerText()).includes("Ciclul 5"));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// M2: paclitaxel 200 mg/m² (schema pulmonară) fără alarmă; o doză finală peste 200, cu alarmă.
{
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await chooseRegimen(pg, LUNG, "Nivolumab + Ipilimumab + Carboplatin + Paclitaxel");
  await step(pg, "4.");
  const text = await pg.locator("main").innerText();
  check("M2: fără alarmă la paclitaxel 200 mg/m²", !/Paclitaxel \(200\.0 mg\/m²\) depășește/.test(text));
  await pg.getByRole("button", { name: "Editează" }).first().click();
  const idx = await pg.locator("h4").allInnerTexts();
  const k = idx.findIndex((x) => x === "Paclitaxel");
  await pg.locator(`input[aria-label="Introduceți doza finală pentru Paclitaxel"]`).fill("420");
  await pg.waitForTimeout(400);
  check("M2: peste 200 mg/m², alarma apare", (await pg.locator("main").innerText()).includes("depășește limita recomandată de 200"), `card ${k}`);
  await app.close();
}

console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
