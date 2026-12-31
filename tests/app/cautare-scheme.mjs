// Lista de scheme și căutarea (deciziile medicului din 29–30.12.2026), în aplicație:
//   fără etichetele de stadiu și linie, căutare în fiecare categorie și în toate, o dublură ascunsă continuă.
//   node tests/app/cautare-scheme.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const app = await openApp(FILE);
const pg = app.page;
await pg.setViewportSize({ width: 1300, height: 1500 });
await vault(pg);
await pg.evaluate(() => localStorage.setItem("chemo-app-favorite-regimens", JSON.stringify(["gi-colorectal-002"])));
await pg.evaluate(() => window.__ocVault.flush());
await pg.reload();
await vault(pg);
await pg.waitForTimeout(500);
const step = async (label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await pg.waitForTimeout(400);
};
const names = (root = pg) => root.locator('[aria-label^="Selectează schema"] h4').allInnerTexts();
await step("2.");
const cats = pg.locator("main .border.rounded-lg.p-4");
for (let i = 0; i < 6; i++) {
  await cats.nth(i).locator("button").first().click();
  await pg.waitForTimeout(250);
  const box = cats.nth(i).locator('input[id^="contextual-search-"]');
  const title = await cats.nth(i).locator("h3").innerText();
  check(`${title}: caseta de căutare apare imediat, cu cursorul în ea`, (await box.count()) === 1 && (await box.evaluate((e) => e === document.activeElement)));
  const n = (await names(cats.nth(i))).length;
  check(`${title}: numărul de scheme`, (await cats.nth(i).getByTestId("regimen-count").innerText()).startsWith(String(n)) && n > 15, String(n));
  // cardurile fără etichetele de stadiu și linie (textul descrierii rămâne)
  const tags = await cats.nth(i).locator('[aria-label^="Selectează schema"] div.inline-flex').allInnerTexts();
  check(`${title}: fără etichete de stadiu și linie`, tags.length > 0 && !tags.some((x) => /^(neoadjuvant|adjuvant|metastatic|avansat|întreținere|linia .*|prima linie|a doua linie)$/i.test(x.trim())), tags.slice(0, 6).join("|"));
  await cats.nth(i).locator("button").first().click();
  await pg.waitForTimeout(150);
}
// mamar: caută, numără, golește
await cats.nth(0).locator("button").first().click();
await pg.waitForTimeout(250);
await pg.keyboard.type("ciclofosfamida docetaxel");
await pg.waitForTimeout(500);
let l = await names(cats.nth(0));
check("mamar: două cuvinte, fără diacritice", l.length > 0 && l.length < 8 && l.includes("TC"), l.join("|"));
await pg.getByLabel("Goliți căutarea").click();
await pg.waitForTimeout(300);
check("golirea readuce toată lista", (await names(cats.nth(0))).length > 15);
await pg.keyboard.type("zzzz");
await pg.waitForTimeout(400);
check("fără rezultat: mesaj", /Niciun regim găsit pentru "zzzz"/.test(await cats.nth(0).innerText()));
await cats.nth(0).locator("button").first().click();
// în toate categoriile
await pg.fill("#global-search", "folfox");
await pg.waitForTimeout(400);
const g = pg.getByTestId("global-results");
l = await names(g);
check("folfox din toate categoriile, fără să se deschidă una", l.length > 5 && l.includes("mFOLFOX6"), l.join("|"));
check("dublurile FOLFOX nu mai apar", !l.some((x) => /^FOLFOX( \(|$)/.test(x)), l.join("|"));
check("scrie unde e fiecare", /colorectal/i.test(await g.getByTestId("regimen-place").first().innerText()), await g.getByTestId("regimen-place").first().innerText());
check("favorita FOLFOX (Adjuvant) a trecut la mFOLFOX6", (await g.locator('[aria-label="Selectează schema mFOLFOX6"]').getByLabel("Scoate de la favorite").count()) === 1);
if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });
await pg.fill("#global-search", "mamar");
await pg.waitForTimeout(300);
check("numele unei categorii arată categoria", (await cats.count()) >= 1 && /mamar/i.test(await cats.first().innerText()));
await pg.fill("#global-search", "zzzz");
await pg.waitForTimeout(300);
check("nimic găsit: mesaj", (await pg.getByText("Nu s-au găsit", { exact: false }).count()) >= 1);
// alegerea din rezultate
await step("1.");
for (const [k, v] of Object.entries({ lastName: "Popescu", firstName: "Ion", cnp: "1960515400004", foNumber: "F1", weight: "80", height: "178", creatinine: "1" })) await pg.fill("#" + k, v);
await pg.waitForTimeout(600);
await step("2.");
await pg.fill("#global-search", "folfox");
await pg.waitForTimeout(400);
await pg.locator('[aria-label="Calculează dozele pentru mFOLFOX6"]').first().click();
await pg.waitForTimeout(700);
await step("4.");
check("schema aleasă din căutarea generală", /mFOLFOX6/.test(await pg.locator("main").innerText()));
// un pacient aflat pe o dublură ascunsă o continuă
await pg.getByTestId("new-sheet").click();
await pg.getByTestId("new-sheet-ok").click();
await pg.waitForTimeout(600);
for (const [k, v] of Object.entries({ lastName: "Popescu", firstName: "Ion", cnp: "1960515400004", foNumber: "F1", weight: "80", height: "178", creatinine: "1" })) await pg.fill("#" + k, v);
await pg.waitForTimeout(500);
await pg.evaluate(() => { location.hash = "#/?regimen=gi-colorectal-002"; });
await pg.waitForTimeout(900);
await step("4.");
check("programarea veche pe FOLFOX (Adjuvant) se deschide cu schema ei", /FOLFOX \(Adjuvant\)/.test(await pg.locator("main").innerText()));
// programatorul: lista de protocoale
await pg.evaluate(() => { location.hash = "#/programari"; });
await pg.waitForTimeout(1500);
const f = pg.frames().find((x) => x !== pg.mainFrame() && x.url().startsWith("about:srcdoc"));
const opts = await f.evaluate(() => [...document.querySelectorAll("#pl option")].map((o) => o.value));
check("programator: fără dubluri și fără stadiu în listă", opts.includes("AC-T [Breast Cancer]") && opts.includes("mFOLFOX6 [Colorectal]") && !opts.some((o) => /\((Neoa|A)djuvant|metastatic|first-line/.test(o)), opts.filter((o) => /djuvant|metastatic|line/.test(o)).join("|"));
check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
await app.close();
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
