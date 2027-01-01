// Auditul extern (13.12.2026), în interfață:
//   STALE     fișa de la pasul 6 nu mai apare după schimbarea greutății sau a unei doze (C2)
//   CYCLE     O17: la o schemă fără doze dependente de ciclu, fișa rămâne după schimbarea ciclului
//   CNPOTHER  același CNP la alt nume: avertisment la pasul 1 și confirmare la „Salvează” (M10)
//   node tests/app/audit-extern.mjs [dist-single/oncologie.html]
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
  const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400004", foNumber: "FO-1", weight: "80", height: "178", age: "60", creatinine: "1" };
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
const GEN = "Generează fișa tratament";

const BREAST = 0;
const GYN = 3;
async function setCycle(pg, n) {
  await step(pg, "5.");
  await pg.fill("#cycle-number", String(n));
  await pg.waitForTimeout(500);
}
// numele medicamentelor de la „Calcul doze”
const doseNames = async (pg) => [0, await pg.locator("main h4.font-medium").allTextContents()];
async function generate(pg) {
  await step(pg, "4.");
  await pg.getByRole("button", { name: GEN }).click();
  await pg.waitForTimeout(1500);
}
const lastSheets = async (pg) => (await ls(pg, "onco_sheets_v1")).slice().sort((a, b) => a.savedAt - b.savedAt);

const checks = {
  async STALE(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "AC-T");
    await generate(pg);
    const n0 = (await lastSheets(pg)).length;
    await step(pg, "6.");
    check("STALE: fișa apare la pasul 6", await pg.locator("#protocol-print").isVisible());
    // greutatea schimbată după generare
    await step(pg, "1.");
    await pg.fill("#weight", "70");
    await pg.waitForTimeout(600);
    await step(pg, "6.");
    check("STALE: după schimbarea greutății, fișa nu mai apare", (await pg.locator("#protocol-print").count()) === 0);
    check("STALE: mesajul „Generați din nou fișa”", (await pg.getByTestId("sheet-stale").isVisible()) && /Datele pacientului, schema, premedicația, dozele sau observațiile s-au schimbat/.test(await pg.getByTestId("sheet-stale").innerText()));
    check("STALE: nu se salvează o fișă nouă", (await lastSheets(pg)).length === n0);
    await generate(pg);
    await step(pg, "6.");
    check("STALE: după o nouă generare, fișa apare din nou", await pg.locator("#protocol-print").isVisible());
    const w = (await lastSheets(pg)).at(-1);
    // 70 kg, 178 cm → BSA 1,87 (la 80 kg era 1,99)
    check("STALE: fișa nouă e calculată la 70 kg (BSA 1,87)", Math.abs(w?.bsa - 1.8711) < 0.0001, JSON.stringify(w).slice(0, 300));
    // doza modificată și salvată după generare
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Editează" }).first().click();
    await pg.getByLabel(/Introduceți procentul de reducere pentru/).first().fill("10");
    await pg.getByRole("button", { name: "Salvează", exact: true }).first().click();
    await pg.waitForTimeout(600);
    await step(pg, "6.");
    check("STALE: după modificarea unei doze, fișa nu mai apare", (await pg.locator("#protocol-print").count()) === 0 && (await pg.getByTestId("sheet-stale").isVisible()));
    await generate(pg);
    await step(pg, "6.");
    const dox = (await lastSheets(pg)).at(-1)?.drugs?.find((d) => d.name === "Doxorubicin");
    check("STALE: fișa generată din nou are doza redusă cu 10%", (await pg.locator("#protocol-print").isVisible()) && Math.abs((dox?.dose ?? 0) - 101) < 0.2, JSON.stringify(dox));
  },
  async CYCLE(app) {
    // schemă fără doze care depind de ciclu (O17): fișa rămâne valabilă la alt ciclu, chiar după
    // ce pasul 4 se redeschide (dozele altui ciclu nu contează pentru fișa generată)
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "4.");
    await pg.getByText("Salvează dozele").last().click();
    await pg.waitForTimeout(400);
    await generate(pg);
    await setCycle(pg, 2);
    await step(pg, "4.");
    await step(pg, "6.");
    check("CYCLE: fișa rămâne după schimbarea ciclului și redeschiderea pasului 4", await pg.locator("#protocol-print").isVisible(), (await pg.getByTestId("sheet-stale").count()) ? await pg.getByTestId("sheet-stale").innerText() : "");
    // doza modificată pentru noul ciclu, fără o nouă generare: fișa nu mai e valabilă
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Editează" }).first().click();
    await pg.getByLabel(/Introduceți procentul de reducere pentru/).first().fill("10");
    await pg.getByRole("button", { name: "Salvează", exact: true }).first().click();
    await pg.waitForTimeout(500);
    await step(pg, "6.");
    check("CYCLE: după o doză modificată în noul ciclu, fișa nu mai apare", (await pg.locator("#protocol-print").count()) === 0 && (await pg.getByTestId("sheet-stale").isVisible()));
    // generare în timpul editării: ciorna devine dozele salvate, fișa rămâne valabilă
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Editează" }).first().click();
    await pg.getByLabel(/Introduceți procentul de reducere pentru/).first().fill("20");
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    await step(pg, "6.");
    check("CYCLE: fișa generată din ciornă e valabilă", await pg.locator("#protocol-print").isVisible());
    await step(pg, "4.");
    check("CYCLE: pasul 4 nu mai e în editare după generare", (await pg.getByRole("button", { name: "Editează" }).count()) > 0);
    await step(pg, "6.");
    check("CYCLE: fișa rămâne valabilă", await pg.locator("#protocol-print").isVisible());
  },
  async CNPOTHER(app) {
    const pg = app.page;
    await fillPatient(pg);
    await pg.getByTestId("save-patient").click();
    await pg.waitForTimeout(500);
    check("CNPOTHER: fără avertisment la același pacient", (await pg.getByTestId("cnp-other-patient").count()) === 0);
    await pg.fill("#lastName", "Ionescu");
    await pg.waitForTimeout(400);
    check("CNPOTHER: avertisment la alt nume cu același CNP", /Popescu Ion/.test(await pg.getByTestId("cnp-other-patient").innerText()));
    await pg.getByTestId("save-patient").click();
    await pg.waitForTimeout(500);
    const msg = app.dialogs.map((d) => d.message).join(" | ");
    check("CNPOTHER: „Salvează” cere confirmare", /este salvat la pacientul Popescu Ion/.test(msg), msg);
    const saved = await ls(pg, "onco_patients_v1");
    check("CNPOTHER: refuzul păstrează pacientul inițial", saved.length === 1 && saved[0].lastName === "Popescu", JSON.stringify(saved.map((p) => p.lastName)));
  },
};
for (const [name, fn] of Object.entries(checks)) {
  const app = await openApp(FILE, { onDialog: (d) => !/este salvat la pacientul/.test(d.message()) });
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
