// Release 2 al verificării schemelor (09.12.2026), în interfață:
//   PHASE  AC-T pe faze: ciclul 5 → paclitaxel; faza aleasă de medic; faza pe fișă
//   DAY8   EMA-CO: ciclofosfamida și vincristina doar pe fișa zilei 8
//   KN355  pembrolizumab în zilele 8/15/22 implicit omis; activat pe ziua 22; omiterea unei zile cere confirmare
//   IPI    CheckMate 9LA: ipilimumab omis implicit în ciclul 2; în ciclul 3, faza de întreținere
//   HIDDEN dublurile nu apar în listă
//   PREMED o căsuță de observații pe PEV, goală dacă nu se scrie nimic (09.12.2026)
//   CNP    vârsta (la data tratamentului) și sexul din CNP, doar în câmpurile goale (10.12.2026)
//   node tests/app/release2.mjs [dist-single/oncologie.html]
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
  async PHASE(app) {
    const pg = app.page;
    await fillPatient(pg);
    await setCycle(pg, 5);
    await chooseRegimen(pg, BREAST, "AC-T (Neoadjuvant)");
    await step(pg, "2.");
    const box = pg.getByTestId("phase-chooser");
    check("PHASE: alegerea fazei apare la pasul 2", await box.isVisible());
    check("PHASE: ciclul 5 propune faza 2 (paclitaxel)", (await pg.getByTestId("phase-t").getAttribute("aria-checked")) === "true", await box.innerText());
    await step(pg, "4.");
    const n1 = await doseNames(pg);
    check("PHASE: la „Calcul doze” doar paclitaxel", n1[1].includes("Paclitaxel") && !n1[1].some((x) => /Doxorubicin|Ciclofosfamid/.test(x)), JSON.stringify(n1[1]));
    await generate(pg);
    const s = (await lastSheets(pg)).at(-1);
    check("PHASE: fișa salvată are doar paclitaxel", JSON.stringify((s?.drugs || []).map((d) => d.name)) === '["Paclitaxel"]', JSON.stringify(s?.drugs?.map((d) => d.name)));
    await step(pg, "6.");
    const printed = await pg.locator("#protocol-print").innerText();
    check("PHASE: faza apare pe fișă", /Faza 2 din 2: Paclitaxel \(ciclurile 5–8\)/.test(printed), printed.slice(0, 300));
    // faza aleasă de medic
    await step(pg, "2.");
    await pg.getByTestId("phase-ac").click();
    await pg.waitForTimeout(500);
    check("PHASE: faza aleasă de mână e semnalată", await pg.getByTestId("phase-manual").isVisible());
    await step(pg, "4.");
    const n2 = await doseNames(pg);
    check("PHASE: faza 1 aleasă → doxorubicină + ciclofosfamidă", n2[1].some((x) => /Doxorubicin/.test(x)) && !n2[1].includes("Paclitaxel"), JSON.stringify(n2[1]));
  },
  async DAY8(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, GYN, "EMA-CO");
    await step(pg, "4.");
    check("DAY8: ciclofosfamida marcată „doar în ziua 8”", (await pg.locator("[data-testid^=only-extra-]").count()) === 2);
    await generate(pg);
    const all = await lastSheets(pg);
    const d1 = all.find((x) => (Number(x.day) || 1) === 1);
    const d8 = all.find((x) => Number(x.day) === 8);
    const names1 = (d1?.drugs || []).map((d) => d.name);
    check("DAY8: fișa zilei 1 fără ciclofosfamidă și vincristină", !!d1 && !names1.includes("Cyclophosphamide") && !names1.includes("Vincristine") && names1.includes("Methotrexate"), JSON.stringify(names1));
    check("DAY8: fișa zilei 8 cu ciclofosfamidă și vincristină", JSON.stringify((d8?.drugs || []).map((d) => d.name).sort()) === '["Cyclophosphamide","Vincristine"]', JSON.stringify(d8?.drugs?.map((d) => d.name)));
  },
  async KN355(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "Pembrolizumab + Chemotherapy (TNBC)");
    await step(pg, "4.");
    check("KN355: pembrolizumab omis implicit în zilele 8, 15, 22", (await pg.getByTestId("omit-0-8").isChecked()) && (await pg.getByTestId("omit-0-15").isChecked()) && (await pg.getByTestId("omit-0-22").isChecked()));
    await pg.getByTestId("omit-0-22").click();
    await pg.waitForTimeout(300);
    check("KN355: activarea zilei 22 fără confirmare", !(await pg.getByTestId("confirm-omit").isVisible()) && !(await pg.getByTestId("omit-0-22").isChecked()));
    await pg.getByTestId("omit-1-8").click();
    check("KN355: omiterea unei zile cere confirmare", await pg.getByTestId("confirm-omit").isVisible());
    await pg.getByTestId("omit-ok").click();
    await pg.waitForTimeout(300);
    await generate(pg);
    const all = await lastSheets(pg);
    const days = [...new Set(all.map((x) => Number(x.day) || 1))].sort((a, b) => a - b);
    check("KN355: fișe pentru zilele 1, 15, 22 (ziua 8 fără medicamente)", JSON.stringify(days) === "[1,15,22]", JSON.stringify(days));
    const d22 = all.find((x) => Number(x.day) === 22);
    check("KN355: ziua 22 doar pembrolizumab", JSON.stringify((d22?.drugs || []).map((d) => d.name)) === '["Pembrolizumab"]');
  },
  async IPI(app) {
    const pg = app.page;
    await fillPatient(pg);
    await setCycle(pg, 2);
    await chooseRegimen(pg, 1, "Nivolumab + Ipilimumab + Carboplatin + Paclitaxel");
    await step(pg, "4.");
    check("IPI: ciclul 2 → ipilimumab „Nu se administrează” implicit", await pg.getByTestId("omitted-1").isVisible());
    check("IPI: mesajul spune că schema nu îl prevede", /Schema nu îl prevede în ciclul 2/.test(await pg.getByTestId("omitted-1").innerText()));
    await pg.getByTestId("omit-1").click();
    await pg.waitForTimeout(300);
    check("IPI: medicul îl poate activa", (await pg.getByTestId("omitted-1").count()) === 0);
    await setCycle(pg, 3);
    await step(pg, "4.");
    const n = await doseNames(pg);
    check("IPI: ciclul 3 → întreținere nivolumab + ipilimumab", n[1].length >= 2 && !n[1].some((x) => /Carboplatin|Paclitaxel/.test(x)) && (await pg.getByTestId("omitted-1").count()) === 0, JSON.stringify(n[1]));
  },
  async PREMED(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, 1, "Carboplatin AUC5 + Etoposide 100 mg/m²");
    await step(pg, "3.");
    await pg.getByText("Adaugă PEV nou").first().click();
    await pg.waitForTimeout(300);
    await pg.getByText("Selectează medicamente pentru acest PEV...").click();
    for (const m of ["Ondansetron", "Dexametazonă"]) {
      await pg.getByPlaceholder("Caută medicament...").fill(m);
      await pg.waitForTimeout(200);
      await pg.getByText(m, { exact: true }).last().click();
    }
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(300);
    check("PREMED: fără „Note utilizator” la medicamente", (await pg.getByText("Note utilizator").count()) === 0);
    check("PREMED: o căsuță „Observații” pe PEV", (await pg.getByText("Observații (apar pe fișă la acest PEV)").count()) === 1);
    const save = pg.getByTestId("save-support");
    if (await save.count()) await save.click();
    await generate(pg);
    await step(pg, "6.");
    const obs = pg.locator("#protocol-print td.ms-pev-obs");
    check("PREMED: pe fișă, o singură căsuță pentru cele 2 medicamente ale PEV-ului", (await obs.count()) === 1 && (await obs.first().getAttribute("rowspan")) === "2");
    check("PREMED: necompletată, căsuța e goală", (await obs.first().innerText()).trim() === "");
    const printed = await pg.locator("#protocol-print").innerText();
    check("PREMED: fără textul implicit „înainte de chimioterapie”", !/înainte de chimioterapie/.test(printed));
    // cu observații scrise la PEV
    await step(pg, "3.");
    await pg.getByPlaceholder("Opțional. Dacă nu completați, căsuța rămâne goală pe fișă.").fill("Dexametazona în 15 min");
    if (await save.count()) await save.click();
    await generate(pg);
    await step(pg, "6.");
    check("PREMED: observațiile scrise apar în căsuța PEV-ului", (await pg.locator("#protocol-print td.ms-pev-obs").first().innerText()).trim() === "Dexametazona în 15 min");
  },
  async CNP(app) {
    const pg = app.page;
    // 1960515400012: bărbat, născut 15.05.1996; vârsta la data de azi
    const now = new Date();
    const age = now.getFullYear() - 1996 - (now.getMonth() + 1 < 5 || (now.getMonth() + 1 === 5 && now.getDate() < 15) ? 1 : 0);
    await pg.fill("#cnp", "1960515400012");
    await pg.waitForTimeout(400);
    check("CNP: vârsta completată din CNP", (await pg.inputValue("#age")) === String(age), await pg.inputValue("#age"));
    const sexText = await pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first().innerText();
    check("CNP: sexul completat din CNP", sexText.trim() === "Masculin", sexText);
    check("CNP: fără avertisment când se potrivesc", (await pg.getByTestId("age-cnp-mismatch").count()) === 0 && (await pg.getByTestId("sex-cnp-mismatch").count()) === 0);
    await pg.fill("#age", String(age + 5));
    await pg.waitForTimeout(400);
    check("CNP: vârsta scrisă de medic rămâne, cu avertisment", (await pg.inputValue("#age")) === String(age + 5) && (await pg.getByTestId("age-cnp-mismatch").isVisible()));
    // alt CNP: vârsta deja scrisă nu se schimbă
    await pg.fill("#cnp", "2960515400014");
    await pg.waitForTimeout(400);
    check("CNP: la alt CNP, vârsta și sexul scrise nu se schimbă; avertismente", (await pg.inputValue("#age")) === String(age + 5) && (await pg.getByTestId("sex-cnp-mismatch").isVisible()));
  },
  async HIDDEN(app) {
    const pg = app.page;
    await fillPatient(pg);
    await step(pg, "2.");
    await pg.locator("main .border.rounded-lg.p-4").nth(1).locator("button").first().click();
    await pg.waitForTimeout(500);
    const names = await pg.locator("main h4").allTextContents();
    check("HIDDEN: o singură schemă Pembrolizumab Monotherapy", names.filter((x) => x.trim() === "Pembrolizumab Monotherapy").length === 1, JSON.stringify(names.filter((x) => /Pembro/.test(x))));
    check("HIDDEN: dublurile ascunse", !names.some((x) => /Osimertinib \(EGFR-mutated\)|Alectinib \(ALK-rearranged\)/.test(x)));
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
