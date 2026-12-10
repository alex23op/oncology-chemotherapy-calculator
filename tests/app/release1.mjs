// Release 1 al verificării schemelor (07.12.2026), în interfață:
//   OMIT  „Nu se administrează”: confirmare; medicamentul omis nu apare pe fișă; fișa se generează;
//   NEW   „Fișă nouă”: confirmare; se șterg pacientul, schema și dozele; pacienții salvați,
//         fișele salvate și programările rămân.
//   node tests/app/release1.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && detail ? "\n      " + detail : ""}`);
}
const ls = (pg, k) => pg.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), k);
const step = async (pg, label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await pg.waitForTimeout(500);
};
async function fillPatient(pg) {
  const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400012", foNumber: "FO-1", weight: "80", height: "178", age: "60", creatinine: "1" };
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  // sexul se completează din CNP (10.12.2026); se alege doar dacă nu e deja „Masculin”
  const sexBox = pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first();
  if ((await sexBox.innerText()).trim() !== "Masculin") {
    await sexBox.click();
    await pg.getByRole("option", { name: "Masculin", exact: true }).click();
  }
  await pg.waitForTimeout(600);
}
async function chooseRegimen(pg, cancerIdx, name) {
  await step(pg, "2.");
  await pg.locator("main .border.rounded-lg.p-4").nth(cancerIdx).locator("button").first().click();
  await pg.waitForTimeout(500);
  await pg.locator(`xpath=//h4[normalize-space(text())="${name}"]/ancestor::div[contains(@class,"p-3")][1]//button[normalize-space()="Calculează dozele"]`).first().click();
  await pg.waitForTimeout(800);
}
const LUNG = 1;
const GEN = "Generează fișa tratament";

const checks = {
  async OMIT(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, LUNG, "Carboplatin AUC5 + Etoposide 100 mg/m²");
    await step(pg, "4.");
    const names = await pg.locator("main h4.font-medium").allTextContents();
    // renunțare: nimic nu se schimbă
    await pg.getByTestId("omit-1").click();
    check("OMIT: confirmarea apare", await pg.getByTestId("confirm-omit").isVisible());
    await pg.getByTestId("omit-cancel").click();
    await pg.waitForTimeout(300);
    check("OMIT: „Renunț” lasă medicamentul pe fișă", (await pg.getByTestId("omitted-1").count()) === 0);
    // omis
    check("OMIT: Etopozid e al doilea medicament", names.includes("Etopozid"), JSON.stringify(names));
    const omittedName = await pg.getByTestId("omit-1").locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]//h4").textContent();
    await pg.getByTestId("omit-1").click();
    await pg.getByTestId("omit-ok").click();
    await pg.waitForTimeout(400);
    check("OMIT: medicamentul apare ca „Nu se administrează”", await pg.getByTestId("omitted-1").isVisible());
    check("OMIT: „Generează fișa” rămâne activ", await pg.getByRole("button", { name: GEN }).isEnabled());
    await pg.getByRole("button", { name: GEN }).click();
    await pg.waitForTimeout(1500);
    const s = (await ls(pg, "onco_sheets_v1")).at(-1);
    const drugs = (s?.drugs || []).map((d) => d.name);
    // în fișa salvată numele sunt cele din schemă (engleză): Carboplatin + Etoposide → doar Carboplatin
    check("OMIT: fișa salvată nu conține medicamentul omis", !!s && JSON.stringify(drugs) === JSON.stringify(["Carboplatin"]), JSON.stringify({ omittedName, drugs }));
    await step(pg, "6.");
    const printed = await pg.locator("#protocol-print").innerText();
    check("OMIT: fișa tipărită nu conține medicamentul omis", !printed.includes(omittedName), omittedName);
    check("OMIT: fișa tipărită conține celălalt medicament", printed.includes("Carboplatină"), JSON.stringify(names));
    // reactivare
    await step(pg, "4.");
    await pg.getByTestId("omit-1").click();
    await pg.waitForTimeout(300);
    check("OMIT: debifarea readuce medicamentul fără confirmare", (await pg.getByTestId("omitted-1").count()) === 0 && !(await pg.getByTestId("confirm-omit").isVisible()));
    // omiterea rămâne după salvarea dozelor, schimbarea greutății și „Recalculează”
    await pg.getByTestId("omit-1").click();
    await pg.getByTestId("omit-ok").click();
    await pg.getByTestId("save-doses").click();
    await pg.waitForTimeout(400);
    await step(pg, "1.");
    await pg.fill("#weight", "75");
    await pg.waitForTimeout(600);
    await step(pg, "4.");
    await pg.getByTestId("dose-stale").getByRole("button", { name: "Recalculează" }).click();
    await pg.waitForTimeout(500);
    check("OMIT: după „Recalculează” medicamentul rămâne omis", await pg.getByTestId("omitted-1").isVisible());
    await pg.getByRole("button", { name: GEN }).click();
    await pg.waitForTimeout(1500);
    const s2 = (await ls(pg, "onco_sheets_v1")).at(-1);
    check("OMIT: fișa generată după recalcul nu conține medicamentul omis", JSON.stringify((s2?.drugs || []).map((d) => d.name)) === JSON.stringify(["Carboplatin"]));
    await step(pg, "4.");
    await pg.getByTestId("omit-1").click();
    await pg.waitForTimeout(300);
    // toate omise: fișa nu se poate genera
    await pg.getByTestId("omit-0").click();
    await pg.getByTestId("omit-ok").click();
    await pg.getByTestId("omit-1").click();
    await pg.getByTestId("omit-ok").click();
    await pg.waitForTimeout(300);
    check("OMIT: cu toate medicamentele omise, „Generează fișa” e dezactivat", await pg.getByRole("button", { name: GEN }).isDisabled());
  },
  async NEW(app) {
    const pg = app.page;
    await fillPatient(pg);
    await pg.getByTestId("save-patient").click();
    await pg.waitForTimeout(500);
    await chooseRegimen(pg, LUNG, "Carboplatin AUC5 + Etoposide 100 mg/m²");
    await step(pg, "4.");
    await pg.getByRole("button", { name: GEN }).click();
    await pg.waitForTimeout(1500);
    const before = { p: await ls(pg, "onco_patients_v1"), s: await ls(pg, "onco_sheets_v1"), a: await pg.evaluate(() => Object.keys(localStorage).filter((k) => /appoint|programar/i.test(k)).map((k) => localStorage.getItem(k)).join("|")) };
    check("NEW: un pacient salvat și o fișă salvată", before.p.length === 1 && before.s.length === 1, JSON.stringify([before.p.length, before.s.length]));
    await step(pg, "6.");
    await pg.getByTestId("new-sheet-review").click();
    check("NEW: confirmarea apare", await pg.getByTestId("confirm-new-sheet").isVisible());
    await pg.getByTestId("new-sheet-cancel").click();
    await pg.waitForTimeout(300);
    check("NEW: „Renunț” păstrează fișa", (await pg.locator("#protocol-print").count()) === 1);
    await pg.getByTestId("new-sheet").click();
    await pg.getByTestId("new-sheet-ok").click();
    await pg.waitForTimeout(1000);
    check("NEW: formularul pacientului e gol", (await pg.inputValue("#lastName")) === "" && (await pg.inputValue("#cnp")) === "" && (await pg.inputValue("#weight")) === "");
    check("NEW: pasul 1 e activ", (await pg.locator("nav[aria-label=progress] [aria-current=step]").innerText()).includes("1"));
    await step(pg, "4.");
    check("NEW: nicio schemă și nicio doză", (await pg.getByRole("button", { name: GEN }).count()) === 0);
    await step(pg, "6.");
    check("NEW: nicio fișă de revizuit", (await pg.locator("#protocol-print").count()) === 0);
    const after = { p: await ls(pg, "onco_patients_v1"), s: await ls(pg, "onco_sheets_v1"), a: await pg.evaluate(() => Object.keys(localStorage).filter((k) => /appoint|programar/i.test(k)).map((k) => localStorage.getItem(k)).join("|")) };
    check("NEW: pacienții salvați, fișele salvate și programările rămân", JSON.stringify(after) === JSON.stringify(before));
    // după reîncărcare formularul rămâne gol (nu revine fișa veche)
    await pg.reload();
    await vault(pg);
    await pg.waitForTimeout(1000);
    check("NEW: după reîncărcare nu se oferă reluarea fișei vechi", (await pg.getByText("Datele anterioare").count()) === 0 && (await pg.inputValue("#lastName")) === "");
  },
};

for (const [name, fn] of Object.entries(checks)) {
  const app = await openApp(FILE, { onDialog: () => true });
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  try {
    await vault(app.page);
    await app.page.waitForTimeout(800);
    await fn(app);
    check(`${name}: fără erori pe pagină`, !app.errors.length, app.errors.join(" / ").slice(0, 300));
  } catch (e) {
    check(name, false, e.message.split("\n").slice(0, 3).join(" / "));
  }
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
