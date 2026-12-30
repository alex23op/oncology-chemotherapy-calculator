// Observațiile de la „Calcul doze” și doza finală a carboplatinei (30.12.2026), în aplicația așa cum e livrată.
//   node tests/app/observatii.mjs [dist-single/oncologie.html] [folder pentru capturi]
import path from "node:path";
import { execFileSync } from "node:child_process";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const sheets = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
async function open(hash = "") {
  const app = await openApp(FILE, { link: null, hash });
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  await vault(app.page);
  await app.page.waitForTimeout(800);
  return app;
}
const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400012", foNumber: "FO-2026/123", weight: "80", height: "178", age: "60", creatinine: "1" };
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
const SHOTS = process.argv[3];
const generate = async (pg) => {
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1200);
};
const regimen = async (pg, id) => {
  await pg.evaluate((id) => { location.hash = "#/?regimen=" + id; }, id);
  await pg.waitForTimeout(900);
};
const sheetText = async (pg) => {
  await step(pg, "6.");
  return pg.locator("#protocol-print").innerText();
};
const blocked = (pg) => pg.getByText(/observațiile s-au schimbat după generarea fișei/).count();
const PAC = "Reacție alergică la ciclul 2 (eritem). Perfuzie începută lent.";
const CAR = "Doză redusă: trombocite 78.000/mm³";
const GEN = "Pacient cu cameră implantabilă.\nHemoleucogramă în ziua 10 <b>control</b>.";

{
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await regimen(pg, "lung-kn407"); // pembrolizumab, paclitaxel, carboplatină
  await step(pg, "4.");
  const order = await pg.locator("h4").allInnerTexts();
  const ix = (n) => order.filter((x) => /^(Pembrolizumab|Paclitaxel|Carboplatină)$/.test(x.trim())).findIndex((x) => x.trim() === n);
  const [pac, car] = [ix("Paclitaxel"), ix("Carboplatină")];
  const card = pg.locator(`xpath=//*[@data-testid="solvent-${car}"]/..`);
  // --- carboplatina: doza finală se scrie direct
  const calvert = /Doză calculată \(Calvert\)\s*([\d.]+) mg\s*AUC 6 × \(GFR \+ 25\) = ([\d.]+) mg/;
  let t = await card.innerText();
  const full = calvert.exec(t);
  check("carboplatina: doza Calvert și formula, „AUC 6”", !!full && full[1] === full[2] && !/AUC6/.test(t), t);
  check("fără editare, doza finală se vede", new RegExp("Doză finală\\s*" + full?.[1]).test(t), t);
  await pg.getByRole("button", { name: "Editează" }).first().click();
  const dose = pg.getByLabel("Introduceți doza finală pentru Carboplatină");
  check("doza finală e editabilă cu ajustarea 0%", (await dose.count()) === 1 && (await pg.getByLabel("Introduceți procentul de ajustare pentru Carboplatină").inputValue()) === "0");
  const target = Math.round(Number(full[1]) * 0.75 * 10) / 10;
  await dose.fill(String(target));
  await pg.waitForTimeout(200);
  check("procentul se calculează singur", (await pg.getByLabel("Introduceți procentul de ajustare pentru Carboplatină").inputValue()) === "25");
  await pg.getByLabel("Introduceți procentul de ajustare pentru Carboplatină").fill("0");
  await pg.waitForTimeout(200);
  check("la 0% caseta rămâne, cu doza întreagă", (await dose.count()) === 1 && Number(await dose.inputValue()) === Number(full[1]));
  await dose.fill(String(target));
  await pg.getByRole("button", { name: "Salvează", exact: true }).first().click();
  t = await card.innerText();
  check("după reducere, formula arată tot doza întreagă", calvert.exec(t)?.[1] === full[1] && calvert.exec(t)?.[2] === full[1] && new RegExp("Doză finală\\s*" + target.toFixed(1)).test(t), t);

  // --- observațiile, fără „Editează”
  await pg.getByTestId(`drug-note-${pac}`).fill(PAC);
  await pg.getByTestId(`drug-note-${car}`).fill(CAR);
  await pg.getByTestId("sheet-note-input").fill(GEN);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, "obs-doze.png"), fullPage: true });
  await generate(pg);
  t = await sheetText(pg);
  check("fișa: observațiile la medicamentele lor", t.includes("Observații: " + PAC) && t.includes("Observații: " + CAR) && (t.match(/Observații: /g) || []).length === 2, t);
  const rows = await pg.locator("#protocol-print tr.ms-drug-note").evaluateAll((l) => l.map((r) => r.previousElementSibling.innerText.split("\n")[0] + "|" + r.previousElementSibling.children[1].querySelector("strong").textContent));
  check("fiecare sub medicamentul ei", rows.map((r) => r.split("|")[1]).join() === (pac < car ? "Paclitaxel,Carboplatină" : "Carboplatină,Paclitaxel"), rows.join());
  check("caseta „Observații”: textul medicului, pe rânduri, ca text simplu", (await pg.getByTestId("sheet-note").locator("div").first().textContent()) === GEN);
  check("și două rânduri libere", (await pg.locator("#protocol-print .ms-obs-line").count()) === 2);
  check("„Doză finală”, „AUC 6”, doza modificată; fără „redusă cu”", /DOZĂ FINALĂ|Doză finală/i.test(t) && !/Doză calculată/i.test(t) && /AUC 6\s/.test(t) && !/AUC6/.test(t) && t.includes(String(target)) && !/redusă cu/i.test(t), t);
  check("volumul pe un singur rând", (await pg.locator("#protocol-print .ms-nowrap").evaluateAll((l) => l.every((e) => e.getClientRects().length === 1 && / mL$/.test(e.textContent)))) === true);
  if (SHOTS) await pg.locator("#protocol-print").screenshot({ path: path.join(SHOTS, "obs-fisa.png") });
  // --- modificate după generare: fișa veche nu se tipărește
  await step(pg, "4.");
  check("observațiile rămân scrise", (await pg.getByTestId(`drug-note-${pac}`).inputValue()) === PAC && (await pg.getByTestId("sheet-note-input").inputValue()) === GEN);
  await pg.getByTestId("sheet-note-input").fill(GEN + " În plus.");
  await pg.waitForTimeout(300);
  await step(pg, "6.");
  check("observație schimbată: cere fișă nouă", (await blocked(pg)) > 0);
  await step(pg, "4.");
  await pg.getByTestId("sheet-note-input").fill(GEN + "  ");
  await pg.waitForTimeout(300);
  await step(pg, "6.");
  check("pusă la loc (spațiile nu contează): fișa e bună", (await blocked(pg)) === 0);
  // --- „Nu se administrează”: medicamentul și observația lui nu apar
  await step(pg, "4.");
  await pg.locator(`[data-testid="omit-${pac}"]`).click();
  await pg.getByTestId("omit-ok").click();
  await pg.waitForTimeout(300);
  check("medicament omis: caseta lui dispare", !(await pg.getByTestId(`drug-note-${pac}`).count()));
  await generate(pg);
  t = await sheetText(pg);
  check("și observația lui nu e pe fișă", !t.includes(PAC) && t.includes(CAR), t);

  // Word
  const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByRole("button", { name: /DOCX/ }).click()]);
  const f = await dl.path();
  const xml = execFileSync("unzip", ["-p", f, "word/document.xml"], { encoding: "utf8", maxBuffer: 1e8 });
  const word = xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  check("Word: aceleași observații, fără medicamentul omis", !word.includes(PAC) && word.includes("Observații: " + CAR) && GEN.split("\n").every((x) => word.includes(x)), word.slice(0, 1500));
  check("Word: „Doză finală” și „AUC 6”", word.includes("Doză finală") && !word.includes("Doză calculată") && word.includes("AUC 6") && !word.includes("AUC6"));
  await pg.waitForTimeout(600);

  // fișa tipărită/exportată: la ciclul următor, fără „Fișă nouă”, observațiile nu se preiau
  await step(pg, "5.");
  await pg.fill("#cycle-number", "3");
  await pg.waitForTimeout(500);
  await step(pg, "4.");
  check("după export, ciclul următor: casete goale", (await pg.locator('[data-testid^="drug-note-"]').evaluateAll((l) => l.length >= 2 && l.every((e) => !e.value))) && (await pg.getByTestId("sheet-note-input").inputValue()) === "");

  // --- fișă nouă, același pacient: casetele pornesc goale
  await step(pg, "1.");
  await pg.getByTestId("new-sheet").click();
  await pg.getByTestId("new-sheet-ok").click();
  await pg.waitForTimeout(700);
  await fillPatient(pg);
  await regimen(pg, "lung-kn407");
  await step(pg, "4.");
  check("fișă nouă: observațiile sunt goale", (await pg.locator('[data-testid^="drug-note-"]').evaluateAll((l) => l.every((e) => !e.value))) && (await pg.getByTestId("sheet-note-input").inputValue()) === "");
  await generate(pg);
  t = await sheetText(pg);
  check("fără observații: niciun rând în plus, caseta goală", !(await pg.locator("#protocol-print .ms-drug-note").count()) && (await pg.locator("#protocol-print .ms-obs").textContent()) === "", t);
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
{ // ciclul corectat la pasul 5 (schemă fără faze) nu pierde textul și nu strică fișa
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await regimen(pg, "gi-colorectal-003");
  await step(pg, "4.");
  await pg.getByTestId("drug-note-0").fill("Parestezii gradul 1");
  await pg.getByTestId("sheet-note-input").fill("Observație generală");
  await generate(pg);
  await step(pg, "5.");
  await pg.fill("#cycle-number", "2");
  await pg.waitForTimeout(900);
  let t = await sheetText(pg);
  check("ciclul corectat: observațiile rămân pe fișă", t.includes("Parestezii gradul 1") && t.includes("Observație generală") && /CICLUL\s*2/i.test(t), t.slice(0, 600));
  await step(pg, "4.");
  check("și în casete", (await pg.getByTestId("drug-note-0").inputValue()) === "Parestezii gradul 1");
  await pg.getByTestId("drug-note-0").fill("Parestezii gradul 2");
  await pg.waitForTimeout(300);
  await step(pg, "6.");
  check("schimbate la noul ciclu: cere fișă nouă", (await blocked(pg)) > 0);
  // formularul reluat după închiderea aplicației
  await step(pg, "4.");
  await pg.waitForTimeout(900);
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(900);
  if (await pg.getByText("Reia datele").isVisible().catch(() => false)) await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(600);
  await step(pg, "4.");
  check("după redeschidere: observațiile sunt păstrate", (await pg.getByTestId("drug-note-0").inputValue()) === "Parestezii gradul 2" && (await pg.getByTestId("sheet-note-input").inputValue()) === "Observație generală");
  // altă schemă: casete goale
  await step(pg, "2.");
  await pg.fill("#global-search", "folfiri");
  await pg.getByRole("button", { name: "Calculează dozele pentru FOLFIRI", exact: true }).first().click();
  await pg.waitForTimeout(900);
  await step(pg, "4.");
  check("altă schemă: casete goale", (await pg.getByTestId("drug-note-0").inputValue()) === "" && (await pg.getByTestId("sheet-note-input").inputValue()) === "");
  await app.close();
}
{ // fișe separate: zilele 8 și 15
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await regimen(pg, "00696a"); // paclitaxel z1, 8, 15 + cetuximab z1, 15
  await step(pg, "4.");
  const names = (await pg.locator("h4").allInnerTexts()).map((x) => x.trim()).filter((x) => /^(Paclitaxel|Cetuximab)$/.test(x));
  await pg.getByTestId(`drug-note-${names.indexOf("Cetuximab")}`).fill("Rash gradul 2");
  await pg.getByTestId("sheet-note-input").fill("Pentru toate zilele");
  await generate(pg);
  await step(pg, "6.");
  const days = await pg.locator('[data-testid^="sheet-day-"]').evaluateAll((l) => l.map((e) => [e.dataset.testid, [...e.querySelectorAll("tr")].some((r) => /^\d+\s*Cetuximab/.test(r.innerText.trim())), /Rash gradul 2/.test(e.innerText), /Pentru toate zilele/.test(e.innerText)]));
  check("observația medicamentului, pe fiecare fișă pe care se află el", days.length === 3 && days.every((d) => d[1] === d[2]) && days.some((d) => !d[1]), JSON.stringify(days));
  check("observațiile generale, pe toate fișele", days.every((d) => d[3]), JSON.stringify(days));
  await app.close();
}
console.log(failures ? `\n${failures} verificări eșuate` : "\ntoate verificările au trecut");
process.exit(failures ? 1 : 0);
