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
const BREAST = 0, LUNG = 1;

// O15 + O20 + O17: AC-T, volumul de doxorubicină ales, fișa generată.
{
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await chooseRegimen(pg, BREAST, "AC-T");
  await step(pg, "4.");
  check("solventul și volumul apar la fiecare medicament i.v.", (await pg.getByTestId("dose-volume").count()) === 2 && (await pg.getByTestId("dose-solvent").count()) === 2);
  check("volum neclar în schemă (50-100 mL): de ales", (await pg.getByTestId("dose-volume").first().innerText()).trim() === "Alegeți");
  check("volum clar în schemă: precompletat (ciclofosfamidă 500 mL)", (await pg.getByTestId("dose-volume").nth(1).innerText()).trim() === "500 mL");
  await pg.getByTestId("dose-volume").first().click();
  await pg.getByRole("option", { name: "250 mL" }).click();
  await pg.waitForTimeout(400);
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1200);
  const f = await form(pg);
  const drugs = f.doseData?.treatmentData?.calculatedDrugs || [];
  const dox = drugs.find((d) => d.name === "Doxorubicin");
  const cyc = drugs.find((d) => d.name === "Cyclophosphamide");
  check("O15: volumul ales (250 ml) e pe fișă", dox && dox.volume === 250, JSON.stringify(dox && dox.volume));
  check("volumul schemei e pe fișă fără alegere", cyc && cyc.volume === 500 && !cyc.solventChosen, JSON.stringify(cyc && cyc.volume));
  const sh = (await sheets(pg)).at(-1);
  const shDox = sh && sh.drugs.find((d) => d.name === "Doxorubicin");
  check("fișa salvată local are volumul ales", !!shDox && shDox.volume === 250, JSON.stringify(shDox));
  // după generare, asistentul e la pasul 5; o schimbare a ciclului nu mută la pasul 6 (O20)
  const open5 = await pg.locator("#cycle-number").isVisible();
  check("după generare, pasul 5 e deschis", open5);
  await pg.fill("#cycle-number", "3");
  await pg.waitForTimeout(1400); // ciclul se preia la 350 ms după ultima cifră (auditul 2), apoi se salvează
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
  check("M2: fără alarmă la paclitaxel 200 mg/m²", !/Paclitaxel \(200(\.0)? mg\/m²\) depășește/.test(text));
  await pg.getByRole("button", { name: "Editează" }).first().click();
  const idx = await pg.locator("h4").allInnerTexts();
  const k = idx.findIndex((x) => x === "Paclitaxel");
  await pg.locator(`input[aria-label="Introduceți doza finală pentru Paclitaxel"]`).fill("420");
  await pg.waitForTimeout(400);
  check("M2: peste 200 mg/m², alarma apare", (await pg.locator("main").innerText()).includes("depășește limita recomandată de 200"), `card ${k}`);
  await app.close();
}

// O19 după „Reia datele”: ciclul din legătură rămâne și când se reia o sesiune cu alt ciclu.
{
  const app = await open();
  const pg = app.page;
  await fillPatient(pg);
  await pg.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("clinical-treatment-data"));
    s.patientData.cycleNumber = 2;
    s.lastUpdated = new Date(Date.now() - 3 * 3600e3).toISOString();
    localStorage.setItem("clinical-treatment-data", JSON.stringify(s));
    // programarea din legătură e a aceluiași pacient (a altuia nu se mai aplică; auditul 2)
    localStorage.setItem("onco_programator_v1", JSON.stringify([{ id: "a1", cod: "Popescu Ion", tip: "Cură", dur: 120, da: "2026-12-04", ti: "08:00", st: "programat", loc: 1, prot: "x", pid: "ac-t-neoadj", cn: 4, an: [] }]));
  });
  await pg.evaluate(() => window.__ocVault.flush());
  // replaceState: hash-ul se schimbă fără ca pagina deschisă să reacționeze (ca la o legătură nouă)
  await pg.evaluate(() => history.replaceState(null, "", "#/?regimen=ac-t-neoadj&appt=a1&cycle=4"));
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(800);
  await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(800);
  // cu ceasul înghețat salvarea automată nu rulează; se citește din pasul 5
  await step(pg, "5.");
  const shown = await pg.inputValue("#cycle-number");
  check("O19: după „Reia datele”, ciclul din legătură (4) rămâne", shown === "4", shown);
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// O1 în interfață: pemetrexed 500 mg/m² (limită neschimbată), BSA rotunjit în sus – doza
// depășește limita cu mai puțin de 0,05 mg, deci fără alarmă; o depășire reală, cu alarmă.
{
  const app = await open();
  const pg = app.page;
  P.weight = "55";
  await fillPatient(pg);
  P.weight = "80";
  await chooseRegimen(pg, LUNG, "Pembrolizumab + Cisplatin + Pemetrexed");
  await step(pg, "4.");
  const text = await pg.locator("main").innerText();
  check("O1: pemetrexed 844.4 mg (500.004 mg/m², din rotunjire) fără alarmă", text.includes("844.4 mg") && !/Pemetrexed \([\d.]+ mg\/m²\) depășește/.test(text));
  await pg.getByRole("button", { name: "Editează" }).first().click();
  await pg.locator(`input[aria-label="Introduceți doza finală pentru Pemetrexed"]`).fill("846");
  await pg.waitForTimeout(400);
  check("O1: la 846 mg (depășire reală), alarma apare", (await pg.locator("main").innerText()).includes("depășește limita recomandată de 500"));
  await app.close();
}

// Decizii clinice (05.12.2026): pembrolizumab 400 mg → ciclul următor la 42 de zile;
// cetuximab la 14 zile: varianta săptămânală (ziua 8) sau 500 mg/m² la 2 săptămâni.
{
  const app = await open("#/?regimen=nccn-lung-met-003");
  const pg = app.page;
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  await step(pg, "4.");
  check("pembrolizumab: modul de administrare se alege", (await pg.getByTestId("dose-variant-0").count()) === 1);
  check("pembrolizumab: fișa nu se poate genera înainte de alegere", !(await pg.getByRole("button", { name: "Generează fișa tratament" }).isEnabled()));
  await pg.getByRole("button", { name: "400 mg la 42 de zile" }).click();
  await pg.waitForTimeout(500);
  check("pembrolizumab 400 mg: doza 400 mg", (await pg.locator("main").innerText()).includes("400 mg"));
  const info = await pg.getByTestId("scheduler-info").innerText();
  const td = await pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}").patientData?.treatmentDate);
  check("pembrolizumab 400 mg: ciclul următor propus la 42 de zile", !!td && info.includes(new Date(new Date(td + "T00:00:00").getTime() + 42 * 864e5).toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\./g, "/")), info + " / " + td);
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
{
  const app = await open("#/?regimen=gi-colorectal-008");
  const pg = app.page;
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  await step(pg, "4.");
  const k = (await pg.locator("h4").allInnerTexts()).findIndex((x) => x === "Cetuximab");
  await pg.getByTestId(`dose-variant-${k}`).getByRole("button").first().click();
  await pg.waitForTimeout(400);
  await pg.getByTestId(`dose-choice-${k}`).getByRole("button").first().click();
  await pg.waitForTimeout(400);
  const extra = await pg.getByTestId(`extra-days-${k}`).innerText();
  check("cetuximab săptămânal: ziua 8 cu 250 mg/m², fișă separată", /Ziua 8: 250 mg\/m² = [\d.]+ mg/.test(extra), extra);
  await pg.getByTestId(`dose-variant-${k}`).getByRole("button").nth(1).click();
  await pg.waitForTimeout(400);
  check("cetuximab la 2 săptămâni: fără ziua 8", (await pg.getByTestId(`extra-days-${k}`).count()) === 0);
  check("cetuximab la 2 săptămâni: 500 mg/m² fără alarmă", !(await pg.locator(`[data-testid=dose-notice-${k}]`).count()));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// Zilele 8/15 de cetuximab (CAPEOX + cetuximab): premedicația pe zile, fișele separate, vizitele.
{
  const app = await open("#/?regimen=gi-colorectal-011");
  const pg = app.page;
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  await step(pg, "3.");
  check("pasul 3: zilele 1, 8 și 15", (await pg.getByTestId("support-days").innerText()).replace(/\s+/g, " ").includes("Ziua 1 Ziua 8 Ziua 15"));
  await pg.getByTestId("support-days").getByRole("tab", { name: "Ziua 8", exact: true }).click();
  await pg.waitForTimeout(300);
  check("ziua 8 pornește goală", (await pg.getByTestId("support-day-8").innerText()).length > 0 && (await pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}").supportiveData?.extraDays?.["8"])) === undefined);
  await pg.getByTestId("support-days").getByRole("tab", { name: "Ziua 1", exact: true }).click();
  await step(pg, "4.");
  const k = (await pg.locator("h4").allInnerTexts()).findIndex((x) => x === "Cetuximab");
  await pg.getByTestId(`dose-choice-${k}`).getByRole("button").first().click();
  await pg.waitForTimeout(400);
  check("pasul 4: zilele 8 și 15 afișate", (await pg.getByTestId(`extra-days-${k}`).innerText()).includes("Ziua 15"));
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1500);
  check("fără premedicație la zilele 8/15: se cere confirmare", app.dialogs.some((d) => d.message.includes("Nu e aleasă premedicația pentru ziua 1, ziua 8 și ziua 15")), JSON.stringify(app.dialogs));
  const st = await pg.evaluate(() => ({ s: JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"), a: JSON.parse(localStorage.getItem("onco_programator_v1") || "[]") }));
  const days = st.s.map((x) => x.day || 1).sort((a, b) => a - b);
  check("fișele salvate: ziua 1, 8 și 15", JSON.stringify(days) === "[1,8,15]", JSON.stringify(days));
  const visits = st.a.filter((x) => x.zi).map((x) => [x.zi, x.pr, x.dur]);
  check("vizitele zilelor 8 și 15 propuse „de confirmat”, de 60 de minute", JSON.stringify(visits.sort()) === "[[15,true,60],[8,true,60]]", JSON.stringify(visits));
  const linked = st.s.filter((x) => x.day > 1).every((x) => st.a.some((a) => a.id === x.apptId && a.zi === x.day));
  check("fișele zilelor 8/15 legate de vizitele lor", linked);
  check("ciclul următor rămâne propus (nu e retras de vizitele zilelor 8/15)", st.a.some((x) => !x.zi && x.pr && x.cn === 2), JSON.stringify(st.a.map((x) => [x.cn, x.zi, x.pr])));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

// Ziua 8 la FOLFOX + cetuximab: regenerarea păstrează legătura fișei cu vizita confirmată; trecerea
// la 500 mg/m² la 2 săptămâni retrage vizita neconfirmată și scoate fișa zilei 8.
async function folfoxWeekly(pg) {
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  await step(pg, "4.");
  const k = (await pg.locator("h4").allInnerTexts()).findIndex((x) => x === "Cetuximab");
  await pg.getByTestId(`dose-variant-${k}`).getByRole("button").first().click();
  await pg.waitForTimeout(300);
  await pg.getByTestId(`dose-choice-${k}`).getByRole("button").first().click();
  await pg.waitForTimeout(300);
  return k;
}
const generate = async (pg) => {
  await step(pg, "4.");
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1500);
};
const stored = (pg) => pg.evaluate(() => ({ s: JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"), a: JSON.parse(localStorage.getItem("onco_programator_v1") || "[]") }));
{
  const app = await open("#/?regimen=gi-colorectal-008");
  const pg = app.page;
  const k = await folfoxWeekly(pg);
  await generate(pg);
  let st = await stored(pg);
  check("FOLFOX săptămânal: vizita zilei 8 propusă", st.a.some((x) => x.zi === 8 && x.pr));
  await step(pg, "4.");
  await pg.getByTestId(`dose-variant-${k}`).getByRole("button").nth(1).click();
  await pg.waitForTimeout(300);
  await generate(pg);
  st = await stored(pg);
  check("după trecerea la 2 săptămâni: vizita neconfirmată a zilei 8 e retrasă", !st.a.some((x) => x.zi === 8), JSON.stringify(st.a.map((x) => [x.cn, x.zi, x.pr])));
  check("după trecerea la 2 săptămâni: fișa zilei 8 e scoasă", !st.s.some((x) => x.day === 8), JSON.stringify(st.s.map((x) => x.day || 1)));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
{
  const app = await open("#/?regimen=gi-colorectal-008");
  const pg = app.page;
  await folfoxWeekly(pg);
  await generate(pg);
  // asistenta confirmă vizita din ziua 8 în programator
  await pg.evaluate(() => {
    const a = JSON.parse(localStorage.getItem("onco_programator_v1") || "[]").map((x) => (x.zi === 8 ? { ...x, pr: false } : x));
    localStorage.setItem("onco_programator_v1", JSON.stringify(a));
  });
  const visit = (await stored(pg)).a.find((x) => x.zi === 8);
  // medicul corectează ceva și regenerează fișa
  await step(pg, "1.");
  await pg.fill("#weight", "79");
  await pg.waitForTimeout(800);
  await step(pg, "4.");
  const rc = pg.getByRole("button", { name: "Recalculează" });
  if (await rc.count()) await rc.click();
  await pg.waitForTimeout(400);
  await generate(pg);
  const st = await stored(pg);
  const s8 = st.s.filter((x) => x.day === 8);
  check("regenerare: fișa zilei 8 rămâne legată de vizita confirmată", s8.length === 1 && s8[0].apptId === visit.id, JSON.stringify(s8.map((x) => x.apptId)) + " / " + visit.id);
  check("regenerare: nu apare a doua vizită pentru ziua 8", st.a.filter((x) => x.zi === 8).length === 1);
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
// Dozele zilelor 8/15 se pot modifica; avertisment când doza din ziua 1 e redusă, iar ele nu.
{
  const app = await open("#/?regimen=gi-colorectal-011");
  const pg = app.page;
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  await step(pg, "4.");
  const k = (await pg.locator("h4").allInnerTexts()).findIndex((x) => x === "Cetuximab");
  await pg.getByTestId(`dose-choice-${k}`).getByRole("button").first().click();
  await pg.waitForTimeout(300);
  const calc8 = parseFloat(await pg.getByTestId(`extra-final-${k}-8`).innerText());
  await pg.getByRole("button", { name: "Editează" }).first().click();
  await pg.getByLabel("Introduceți procentul de reducere pentru Cetuximab").fill("20");
  await pg.waitForTimeout(200);
  check("reducere în ziua 1: avertisment pentru zilele 8 și 15", /redusă cu 20%.*ziua 8 și ziua 15/.test(await pg.getByTestId(`extra-reduction-warning-${k}`).innerText()));
  const d8 = Math.round(calc8 * 0.8 * 10) / 10;
  await pg.getByTestId(`extra-dose-${k}-8`).fill(String(d8));
  await pg.waitForTimeout(200);
  check("după modificarea zilei 8: avertismentul rămâne doar pentru ziua 15", /ziua 15/.test(await pg.getByTestId(`extra-reduction-warning-${k}`).innerText()) && !/ziua 8/.test(await pg.getByTestId(`extra-reduction-warning-${k}`).innerText()));
  await pg.getByRole("button", { name: "Salvează", exact: true }).first().click();
  await pg.waitForTimeout(300);
  check("doza zilei 8 salvată", (await pg.getByTestId(`extra-final-${k}-8`).innerText()).startsWith(`${d8} mg`));
  await generate(pg);
  const st = await stored(pg);
  const s8 = st.s.find((x) => x.day === 8);
  const cet = s8?.drugs?.find((x) => x.name === "Cetuximab");
  check("fișa salvată a zilei 8 are doza modificată (pentru farmacie)", !!cet && Math.abs(cet.dose - d8) < 0.01, JSON.stringify(cet));
  const s15 = st.s.find((x) => x.day === 15)?.drugs?.find((x) => x.name === "Cetuximab");
  check("fișa zilei 15 are doza calculată (nemodificată)", !!s15 && Math.abs(s15.dose - calc8) < 0.01, JSON.stringify(s15));
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
// Paclitaxel + cetuximab (28 de zile): fișe și vizite pentru ziua 8 (paclitaxel) și 15 (paclitaxel + cetuximab).
{
  const app = await open("#/?regimen=00696a");
  const pg = app.page;
  await fillPatient(pg);
  await pg.waitForTimeout(800);
  await step(pg, "3.");
  const tabs = await pg.getByRole("tab").allInnerTexts();
  check("pasul 3: tab-uri pentru ziua 1, 8 și 15", ["Ziua 1", "Ziua 8", "Ziua 15"].every((x) => tabs.some((t) => t.includes(x))), JSON.stringify(tabs));
  await step(pg, "4.");
  const k = (await pg.locator("h4").allInnerTexts()).findIndex((x) => x === "Paclitaxel");
  check("paclitaxel: zilele 8 și 15 afișate", (await pg.getByTestId(`extra-days-${k}`).innerText()).includes("Ziua 15"));
  await generate(pg);
  const st = await stored(pg);
  const a8 = st.a.find((x) => x.zi === 8), a15 = st.a.find((x) => x.zi === 15);
  check("vizita zilei 8: paclitaxel, 60 de minute, de confirmat", !!a8 && a8.pr && a8.dur === 60 && /^Paclitaxel – ziua 8/.test(a8.nt), JSON.stringify(a8));
  check("vizita zilei 15: paclitaxel + cetuximab, 120 de minute", !!a15 && a15.dur === 120 && /^Paclitaxel \+ Cetuximab – ziua 15/.test(a15.nt), JSON.stringify(a15));
  const s8 = st.s.find((x) => x.day === 8), s15 = st.s.find((x) => x.day === 15), s1 = st.s.find((x) => !x.day || x.day === 1);
  check("fișa zilei 8: doar paclitaxel", JSON.stringify(s8?.drugs?.map((x) => x.name)) === '["Paclitaxel"]', JSON.stringify(s8?.drugs));
  check("fișa zilei 15: paclitaxel și cetuximab", JSON.stringify(s15?.drugs?.map((x) => x.name)) === '["Paclitaxel","Cetuximab"]', JSON.stringify(s15?.drugs));
  check("fișa zilei 1: ambele medicamente, doar ziua 1", s1?.drugs?.length === 2 && s1.drugs.every((x) => x.day === "Day 1"), JSON.stringify(s1?.drugs?.map((x) => x.day)));
  check("fișele zilelor legate de vizitele lor", s8?.apptId === a8?.id && s15?.apptId === a15?.id);
  check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}

console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
