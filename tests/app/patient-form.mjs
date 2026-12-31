// Teste pentru deciziile O23, O24 și O25, pe fișierul construit (dist-single/oncologie.html):
// - O23: ce se tastează rămâne în câmp, iar valoarea salvată e aceeași cu cea afișată;
// - O25: greutatea doar în kg, înălțimea doar în cm;
// - O24: la încărcarea unui pacient salvat apare fereastra de confirmare, iar schema nu se
//   poate alege până la răspuns.
// Folosire: node tests/app/patient-form.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const saved = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}").patientData || {});
async function open(frozen) {
  const app = await openApp(FILE, { frozen });
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  await vault(app.page);
  await app.page.waitForTimeout(800);
  return app;
}
async function typeSlowly(pg, sel, text) {
  await pg.click(sel);
  await pg.keyboard.press("Control+A");
  await pg.keyboard.press("Backspace");
  for (const ch of text) {
    await pg.keyboard.type(ch);
    await pg.waitForTimeout(40 + Math.floor(Math.random() * 80));
  }
  await pg.waitForTimeout(900);
}

// O23 + O25, cu ceasul în mișcare (salvarea automată și validarea rulează ca în realitate).
{
  const app = await open(false);
  const pg = app.page;
  await pg.fill("#height", "178");
  for (const w of ["72.5", "65.05", "70.0", "0.9", "120", "72.5"]) {
    for (let run = 0; run < 3; run++) {
      await typeSlowly(pg, "#weight", w);
      const shown = await pg.inputValue("#weight");
      const s = await saved(pg);
      check(`greutatea „${w}” (încercarea ${run + 1}): afișat ${shown}, salvat ${s.weight}`, shown === w && s.weight === w && s.weightUnit === "kg", JSON.stringify({ shown, saved: s.weight, unit: s.weightUnit }));
    }
  }
  await typeSlowly(pg, "#height", "165.5");
  const s = await saved(pg);
  check("înălțimea tastată rămâne și se salvează", (await pg.inputValue("#height")) === "165.5" && s.height === "165.5" && s.heightUnit === "cm");
  const combos = await pg.locator("main button[role=combobox]").allInnerTexts();
  check("fără alegere lbs / inch (doar sexul și unitatea creatininei)", !combos.some((t) => /kg|lbs|cm|inch|in\b/.test(t)), JSON.stringify(combos));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// O24: încărcarea unui pacient salvat cere confirmare; schema așteaptă răspunsul.
{
  const app = await open(true);
  const pg = app.page;
  const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400004", foNumber: "FO-1", weight: "80", height: "178", age: "60", creatinine: "1" };
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  // sexul se completează din CNP (10.12.2026); se alege doar dacă nu e deja „Masculin”
  const sexBox = pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first();
  if ((await sexBox.innerText()).trim() !== "Masculin") {
    await sexBox.click();
    await pg.getByRole("option", { name: "Masculin", exact: true }).click();
  }
  await pg.getByTestId("patient-save-current").click();
  await pg.waitForTimeout(400);
  await pg.getByTestId("patient-search-input").fill("Pop");
  await pg.getByTestId("patient-result").first().click();
  await pg.waitForTimeout(600);
  const dlg = pg.getByTestId("confirm-patient-values");
  check("fereastra de confirmare apare la încărcare", await dlg.isVisible());
  const txt = (await dlg.innerText()).replace(/\s+/g, " ");
  check("arată valorile și data salvării", /Greutate: 80 kg/.test(txt) && /Înălțime: 178 cm/.test(txt) && /Creatinină: 1 mg\/dL/.test(txt) && /04\.12\.2026/.test(txt), txt);
  await pg.getByTestId("confirm-patient-edit").click();
  await pg.waitForTimeout(600);
  check("„Le modific” închide fereastra și pune cursorul pe greutate", !(await dlg.isVisible()) && (await pg.evaluate(() => document.activeElement?.id)) === "weight");
  // Din nou, cu un pacient salvat în lbs/inch (date vechi): valorile se convertesc la kg/cm.
  await pg.evaluate(() => {
    const l = JSON.parse(localStorage.getItem("onco_patients_v1"));
    l[0] = { ...l[0], weight: "176.4", weightUnit: "lbs", height: "70", heightUnit: "inches" };
    localStorage.setItem("onco_patients_v1", JSON.stringify(l));
  });
  // Lista se citește la deschiderea paginii (ca acum), deci pagina se redeschide.
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(900);
  // F5 (auditul 2, N16): formularul acestei ferestre se oferă imediat
  await pg.getByRole("button", { name: "Pornește cu formular gol" }).click();
  await pg.waitForTimeout(300);
  await pg.getByTestId("patient-search-input").fill("Pop");
  await pg.getByTestId("patient-result").first().click();
  await pg.waitForTimeout(600);
  const txt2 = (await dlg.innerText()).replace(/\s+/g, " ");
  check("datele vechi în lbs/inch apar în kg/cm", /Greutate: 80 kg/.test(txt2) && /Înălțime: 177\.8 cm/.test(txt2), txt2);
  await pg.getByTestId("confirm-patient-ok").click();
  await pg.waitForTimeout(800);
  const s = await saved(pg);
  check("după confirmare: câmpurile sunt în kg/cm", (await pg.inputValue("#weight")) === "80" && (await pg.inputValue("#height")) === "177.8" && s.weightUnit === "kg" && s.heightUnit === "cm", JSON.stringify({ w: s.weight, h: s.height }));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// O24 cu schemă salvată (legătura ?regimen=): schema așteaptă răspunsul; după „Le modific”
// așteaptă și ieșirea din pasul „Date pacient”; după „Sunt actuale” se alege imediat.
for (const answer of ["edit", "ok"]) {
  const app = await open(true);
  const pg = app.page;
  await pg.evaluate(() =>
    localStorage.setItem(
      "onco_patients_v1",
      JSON.stringify([
        { id: "1960515400004", firstName: "Ion", lastName: "Popescu", cnp: "1960515400004", foNumber: "FO-1", sex: "male", age: "60", weight: "72.25", weightUnit: "kg", height: "178", heightUnit: "cm", creatinine: "1", creatinineUnit: "mg/dL", bsaCapEnabled: false, lastRegimenId: "ac-t-neoadj", lastRegimenName: "AC-T (Neoadjuvant)", lastCycle: 1, savedAt: 1796367600000 },
      ]),
    ),
  );
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(900);
  await pg.getByTestId("patient-search-input").fill("Pop");
  await pg.getByTestId("patient-result").first().click();
  await pg.waitForTimeout(1200);
  const regimen = () => pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}").regimenData?.selectedRegimen?.id ?? null);
  const openSection = () => pg.evaluate(() => [...document.querySelectorAll("[data-state=open] > h3 button, h3 button[data-state=open]")].map((b) => b.innerText.trim()).join("|"));
  check(`[${answer}] cât timp fereastra e deschisă, schema nu e aleasă`, (await regimen()) === null);
  const txt = (await pg.getByTestId("confirm-patient-values").innerText()).replace(/\s+/g, " ");
  check(`[${answer}] greutatea în kg apare exact (72.25)`, /Greutate: 72\.25 kg/.test(txt), txt);
  if (answer === "edit") {
    await pg.getByTestId("confirm-patient-edit").click();
    await pg.waitForTimeout(1500);
    check("[edit] după „Le modific”, schema încă nu e aleasă", (await regimen()) === null);
    check("[edit] rămâne pe pasul pacientului, cursorul pe greutate", /Date pacient/.test(await openSection()) && (await pg.evaluate(() => document.activeElement?.id)) === "weight", await openSection());
    await typeSlowly(pg, "#weight", "74");
    await pg.locator("nav[aria-label=progress] button").filter({ hasText: "2." }).click();
    await pg.waitForTimeout(1500);
    check("[edit] după ieșirea din pasul pacientului, schema se alege", (await regimen()) === "ac-t-neoadj");
    check("[edit] cu greutatea corectată", (await saved(pg)).weight === "74");
  } else {
    await pg.getByTestId("confirm-patient-ok").click();
    await pg.waitForTimeout(1500);
    check("[ok] după „Sunt actuale”, schema se alege", (await regimen()) === "ac-t-neoadj");
  }
  check(`[${answer}] fără erori pe pagină`, app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
process.exit(failures ? 1 : 0);
