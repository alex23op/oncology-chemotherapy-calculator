// Solventul și volumul la „Calcul doze” (deciziile medicului din 29.12.2026), în aplicație:
//   listele, „___ mL” pe fișă, 5-FU pe pompă, propunerea la ciclul următor după „Fișă nouă”, lista pentru farmacie.
//   node tests/app/solvent.mjs [dist-single/oncologie.html]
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
const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400004", foNumber: "FO-2026/123", weight: "80", height: "178", age: "60", creatinine: "1" };
async function fillPatient(pg) {
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  // sexul se completează din CNP (10.12.2026); se alege doar dacă nu e deja „Masculin”
  const sexBox = pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first();
  if ((await sexBox.innerText()).trim() !== "Masculin") {
    await sexBox.click();
    await pg.getByRole("option", { name: "Masculin", exact: true }).click();
  }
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

const pick = async (pg, box, option) => {
  await box.click();
  await pg.getByRole("option", { name: option, exact: true }).click();
  await pg.waitForTimeout(250);
};
const vol = (pg, d) => pg.getByRole("combobox", { name: `Volumul de solvent pentru ${d}` }).first();
const solv = (pg, d) => pg.getByRole("combobox", { name: `Solventul pentru ${d}` });
const generate = async (pg) => {
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1200);
};
const printed = async (pg) => {
  await step(pg, "6.");
  await pg.waitForTimeout(500);
  return pg.locator("#protocol-print").innerText();
};
{
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await pg.evaluate(() => { location.hash = "#/?regimen=gi-colorectal-003"; });
  await pg.waitForTimeout(900);
  await step(pg, "4.");
  check("fiecare medicament i.v. are casetă de solvent", (await pg.getByTestId("dose-solvent").count()) === 4);
  check("oxaliplatina: glucoză 5% și 500 mL, din documentul de referință", (await solv(pg, "Oxaliplatină").innerText()).trim() === "Glucoză 5%" && (await vol(pg, "Oxaliplatină").innerText()).trim() === "500 mL");
  const fu = [await solv(pg, "5-Fluorouracil").nth(0).innerText(), await solv(pg, "5-Fluorouracil").nth(1).innerText()].map((x) => x.trim());
  check("5-FU: bolus și pompă elastomerică", fu.join() === "Bolus,Pompă elastomerică", fu.join());
  await vol(pg, "Oxaliplatină").click();
  const opts = (await pg.getByRole("option").allInnerTexts()).join("|");
  check("volumele din listă", opts === "Alegeți|50 mL|100 mL|250 mL|500 mL|1000 mL", opts);
  await pg.keyboard.press("Escape");
  await solv(pg, "Oxaliplatină").click();
  const types = (await pg.getByRole("option").allInnerTexts()).join("|");
  check("tipurile din listă", types === "NaCl 0,9%|Glucoză 5%|Bolus|Pompă elastomerică|Fără solvent", types);
  await pg.keyboard.press("Escape");
  await pick(pg, vol(pg, "Oxaliplatină"), "Alegeți");
  await generate(pg);
  let t = await printed(pg);
  check("volum neales: „___ mL” pe fișă, fără întrebare despre el", /Oxaliplatină[\s\S]{0,200}Glucoză 5% ___ mL/.test(t) && !app.dialogs.some((d) => !/^Nu e aleasă nicio premedicație/.test(d.message)), t.slice(500, 1500));
  check("5-FU pe pompă, pe fișă", /2400 mg\/m²[\s\S]{0,40}Pompă elastomerică\s+46 h \(doza totală, pompă elastomerică\)/.test(t), t.slice(500, 1800));
  await step(pg, "4.");
  await pick(pg, vol(pg, "Oxaliplatină"), "1000 mL");
  await pick(pg, solv(pg, "Leucovorin").or(solv(pg, "Folinat de calciu")).or(pg.getByTestId("solvent-1").getByTestId("dose-solvent")).first(), "Glucoză 5%");
  await pick(pg, pg.getByTestId("solvent-1").getByTestId("dose-volume"), "100 mL");
  await generate(pg);
  t = await printed(pg);
  check("alegerile medicului pe fișă", /Glucoză 5% 1000 mL/.test(t) && /Glucoză 5% 100 mL/.test(t), t.slice(500, 1500));
  // ciclul următor, în altă sesiune: „Fișă nouă”, același pacient
  await step(pg, "1.");
  await pg.getByTestId("new-sheet").click();
  await pg.getByTestId("new-sheet-ok").click();
  await pg.waitForTimeout(700);
  await fillPatient(pg);
  await pg.evaluate(() => { location.hash = "#/?regimen=gi-colorectal-003"; });
  await pg.waitForTimeout(900);
  await step(pg, "5.");
  await pg.fill("#cycle-number", "2");
  await pg.waitForTimeout(900);
  await step(pg, "4.");
  check("ciclul 2: volumul de la ciclul 1 e propus", (await vol(pg, "Oxaliplatină").innerText()).trim() === "1000 mL" && (await pg.getByTestId("solvent-1").getByTestId("dose-volume").innerText()).trim() === "100 mL");
  check("ciclul 2: scrie de unde vine", /Ca pe fișa anterioară \(ciclul 1/.test(await pg.getByTestId("solvent-0").innerText()), await pg.getByTestId("solvent-0").innerText());
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT, fullPage: true });
  await generate(pg);
  t = await printed(pg);
  check("ciclul 2: pe fișă, fără altă alegere", /Glucoză 5% 1000 mL/.test(t) && /CICLUL\s*2\s*din 12/i.test(t), t.slice(0, 900));
  const last = (await sheets(pg)).filter((s) => s.cycle === 2).at(-1);
  check("fișa salvată păstrează alegerea pentru ciclul 3", last?.drugs?.[0]?.solventChosen === true && last.drugs[0].volume === 1000, JSON.stringify(last?.drugs?.[0]));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
