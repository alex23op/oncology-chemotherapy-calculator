// Calculatorul fără legătura cu programatorul (30.12.2026), în aplicația așa cum e livrată: nimic propus în calendar,
// dozele cumulative din fișele generate, cu bifa „nu s-a administrat”.
//   node tests/app/fara-legatura.mjs [dist-single/oncologie.html]
import path from "node:path";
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
const appts = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]"));
const generate = async (pg) => {
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1200);
};
const regimen = async (pg, id) => {
  await pg.evaluate((id) => { location.hash = "#/?regimen=" + id; }, id);
  await pg.waitForTimeout(900);
};
const next = async (pg, id, cycle) => {
  await step(pg, "1.");
  await pg.getByTestId("new-sheet").click();
  await pg.getByTestId("new-sheet-ok").click();
  await pg.waitForTimeout(700);
  await fillPatient(pg);
  await regimen(pg, id);
  await step(pg, "5.");
  await pg.fill("#cycle-number", String(cycle));
  await pg.waitForTimeout(900);
  await step(pg, "4.");
};
const notice = (pg) => pg.getByTestId("cumulative-notice").innerText();

const app = await open();
const pg = app.page;
await fillPatient(pg);
await regimen(pg, "gi-colorectal-003");
await step(pg, "4.");
check("nicio propunere pentru programator la „Calcul doze”", !(await pg.getByText(/programator/i).count()), (await pg.getByText(/programator/i).allInnerTexts()).join(" | "));
check("ciclul 1: doar doza planificată", /Oxaliplatin[^\n]*85 planificat/.test(await notice(pg)) && !(await pg.getByTestId("cumulative-cures").count()), await notice(pg));
await generate(pg);
await step(pg, "5.");
check("nici la „Detalii tratament”", !(await pg.getByText(/programator/i).count()));
check("fișa e salvată, calendarul rămâne gol", (await sheets(pg)).length === 1 && (await appts(pg)).length === 0);

await next(pg, "gi-colorectal-003", 2);
let t = await notice(pg);
check("ciclul 2: fișa ciclului 1 e adunată", /85 din fișele anterioare \+ 85 planificat = 170/.test(t), t);
const cures = pg.getByTestId("cumulative-cures");
check("lista fișelor anterioare", /04\.12\.2026, mFOLFOX6, ciclul 1/.test(await cures.innerText()), t);
if (process.env.SHOT) await pg.getByTestId("cumulative-notice").screenshot({ path: process.env.SHOT });
await cures.locator("input").check();
await pg.waitForTimeout(300);
t = await notice(pg);
check("„nu s-a administrat”: nu se mai adună", /85 planificat/.test(t) && !/170/.test(t) && /nu s-a administrat/.test(t), t);
await cures.locator("input").uncheck();
await pg.waitForTimeout(300);
check("bifa se poate retrage", /= 170/.test(await notice(pg)));
await generate(pg);
await step(pg, "4.");
await generate(pg);
check("fișa generată de două ori rămâne una pe ciclu", (await sheets(pg)).map((s) => s.cycle).sort().join() === "1,2" && (await appts(pg)).length === 0);
await next(pg, "gi-colorectal-003", 3);
t = await notice(pg);
check("ciclul 3: două cure adunate, o singură dată fiecare", /170 din fișele anterioare \+ 85 planificat = 255/.test(t), t);
// BEP: bleomicina din zilele 8 și 15 se adună cu doza de pe fișa fiecărei zile; o zi omisă, nu
await next(pg, "gu-101", 1);
t = await notice(pg);
check("BEP: 90 000 UI planificate (90 de unități)", /Bleomicin[^\n]*90\s000\sUI planificat/.test(t), t);
await generate(pg);
const bep = async () => (await sheets(pg)).filter((s) => s.regimenId === "gu-101").map((s) => s.day || 1).sort((a, b) => a - b).join();
check("BEP: fișe pentru zilele 1, 8 și 15", (await bep()) === "1,8,15", await bep());
await step(pg, "4.");
await pg.getByLabel(/^Nu se administrează în ziua 15: Bleomicin/).click();
await pg.getByTestId("omit-ok").click();
await pg.waitForTimeout(400);
t = await notice(pg);
check("BEP fără ziua 15: 60 planificate", /Bleomicin[^\n]*60\s000\sUI planificat/.test(t), t);
await generate(pg);
check("BEP regenerat: fișa zilei 15 a dispărut", (await bep()) === "1,8", await bep());
await next(pg, "gu-101", 2);
t = await notice(pg);
check("ciclul 2: 60 din fișe + 90 planificat", /60\s000\sUI din fișele anterioare \+ 90\s000\sUI planificat = 150\s000\sUI/.test(t), t);
check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
await app.close();
console.log(failures ? `\n${failures} verificări eșuate` : "\ntoate verificările au trecut");
process.exit(failures ? 1 : 0);
