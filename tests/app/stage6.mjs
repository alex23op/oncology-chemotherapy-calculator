// Etapa 6, auditul final: scenariile găsite în interfață.
//   H-A  dozele vechi nu se mai pot salva ca fiind la zi după schimbarea datelor pacientului;
//   M-A  alt pacient în formular după o fișă: nimic nu se mai salvează pentru pacientul anterior;
//   M-B  ciclul schimbat după generare, la o schemă cu doze pe cicluri: fișa trebuie generată din nou.
//   node tests/app/stage6.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && detail ? "\n      " + detail : ""}`);
}
const sheets = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
const patients = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("onco_patients_v1") || "[]"));
const step = async (pg, label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await pg.waitForTimeout(500);
};
async function fillPatient(pg, o = {}) {
  const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400012", foNumber: "FO-1", weight: "80", height: "178", age: "60", creatinine: "1", ...o };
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
const BREAST = 0, LUNG = 1;

const checks = {
  async HA_stale_save(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "AC-T (Neoadjuvant)");
    await step(pg, "4.");
    await pg.getByTestId("save-doses").click();
    await pg.waitForTimeout(500);
    await step(pg, "1.");
    await pg.fill("#weight", "50");
    await pg.waitForTimeout(600);
    await step(pg, "4.");
    check("H-A: avertismentul „date schimbate” apare", await pg.getByTestId("dose-stale").isVisible());
    check("H-A: „Salvează dozele” e dezactivat", await pg.getByTestId("save-doses").isDisabled());
    check("H-A: „Generează fișa” e dezactivat", await pg.getByRole("button", { name: "Generează fișa tratament" }).isDisabled());
    await pg.getByTestId("dose-stale").getByRole("button", { name: "Recalculează" }).click();
    await pg.waitForTimeout(500);
    check("H-A: după „Recalculează” se poate genera", await pg.getByRole("button", { name: "Generează fișa tratament" }).isEnabled());
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    const s = (await sheets(pg)).at(-1);
    check("H-A: fișa are suprafața corporală nouă", s && s.bsa < 1.8, JSON.stringify(s && s.bsa));
  },
  async MA_next_patient(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "AC-T (Neoadjuvant)");
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    const before = await sheets(pg);
    const pBefore = await patients(pg);
    check("M-A: o fișă pentru Popescu", before.length === 1, String(before.length));
    // alt pacient în formular, apoi alt ciclu
    await step(pg, "1.");
    await pg.fill("#lastName", "Ionescu");
    await pg.fill("#firstName", "Maria");
    await pg.fill("#cnp", "2850101400016");
    await pg.waitForTimeout(800);
    // auditul 2: aplicația întreabă dacă e alt pacient; și la răspunsul greșit fișa veche rămâne
    await pg.getByTestId("other-patient-same").click();
    await pg.waitForTimeout(400);
    await step(pg, "5.");
    await pg.fill("#cycle-number", "4");
    await pg.waitForTimeout(1200);
    const after = await sheets(pg);
    check("M-A: nicio fișă nouă pentru pacientul anterior", after.length === 1 && after[0].cycle === 1, JSON.stringify(after.map((x) => [x.fullName, x.cycle])));
    const pAfter = await patients(pg);
    check("M-A: pacientul anterior rămâne cu ciclul lui", JSON.stringify(pAfter) === JSON.stringify(pBefore), JSON.stringify(pAfter).slice(0, 300));
  },
  async MB_cycle_after_generation(app) {
    const pg = app.page;
    await fillPatient(pg, { weight: "70" });
    await chooseRegimen(pg, LUNG, "Amivantamab + Carboplatin + Pemetrexed");
    await step(pg, "4.");
    const box = pg.locator('[data-testid^="dose-variant-"]').first();
    await box.getByRole("button").first().click();
    await pg.waitForTimeout(400);
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    const before = await sheets(pg);
    check("M-B: fișa ciclului 1 (zilele 1, 2, 8, 15)", before.length === 4 && before.every((x) => x.cycle === 1), JSON.stringify(before.map((x) => [x.cycle, x.day])));
    app.dialogs.length = 0;
    await step(pg, "5.");
    await pg.fill("#cycle-number", "3");
    await pg.waitForTimeout(1500);
    const after = await sheets(pg);
    check("M-B: fără fișe noi cu ciclul 3 și doza ciclului 1", after.length === 4 && after.every((x) => x.cycle === 1), JSON.stringify(after.map((x) => [x.cycle, x.day])));
    check("M-B: mesajul „Generați din nou fișa”", (await pg.getByText("Generați din nou fișa").count()) > 0);
    // generată din nou la ciclul 3: avertismentul variantei (ciclul 1 ales) cere confirmare
    await step(pg, "4.");
    check("M-B: la noul ciclu varianta trebuie aleasă din nou", (await pg.getByText("Mod de administrare nealeas").count()) > 0);
    await pg.locator('[data-testid^="dose-variant-"]').first().getByRole("button").first().click();
    await pg.waitForTimeout(400);
    check("M-B: avertismentul variantei pe ecran", (await pg.locator('[data-testid^="variant-warning-"]').count()) > 0);
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    check("M-B: la generare, confirmare pentru varianta ciclului 1 aleasă în ciclul 3", app.dialogs.some((d) => /Varianta aleasă nu se potrivește/.test(d.message)), JSON.stringify(app.dialogs.map((d) => d.message)));
  },
};

for (const [name, fn] of Object.entries(checks)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  const app = await openApp(FILE, { onDialog: () => true });
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  // L3: politica de conținut nu trebuie să blocheze nimic din aplicație
  const csp = [];
  app.page.on("console", (m) => /Content Security Policy|Refused to/i.test(m.text()) && csp.push(m.text()));
  try {
    await vault(app.page);
    await app.page.waitForTimeout(800);
    await fn(app);
    check(`${name}: fără erori pe pagină`, !app.errors.length, app.errors.join(" / ").slice(0, 300));
    check(`${name}: nimic blocat de politica de conținut`, !csp.length, csp.join(" / ").slice(0, 300));
  } catch (e) {
    check(name, false, e.message.split("\n").slice(0, 3).join(" / "));
  }
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
