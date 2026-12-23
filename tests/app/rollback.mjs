// Regula 6 (PLAN.md): revenirea la versiunea veche. Versiunea nouă scrie, prin interfață, într-un
// profil de browser: pacient salvat, fișă generată, formular neterminat, programări (una ștearsă),
// fișierul de date și un export. Apoi versiunea actuală (tests/oracle/oncologie-oracle.html),
// deschisă în ACELAȘI profil (aceeași parolă), trebuie să le vadă pe toate. La final, o modificare
// făcută în versiunea veche trebuie văzută de cea nouă.
//   node tests/app/rollback.mjs [dist-single/oncologie.html]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, vault, FIXED_NOW } from "../oracle/runner.mjs";
import { toScheduler, calculatorProbe, formRestoreProbe, exportFile } from "../oracle/probes.mjs";
import { addAppt } from "../oracle/sched-ui.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ORACLE = path.resolve(dir, "../oracle/oncologie-oracle.html");
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), "rollback-profile-"));
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && detail ? "\n      " + detail : ""}`);
}
const at = (min) => new Date(FIXED_NOW.getTime() + min * 60e3);
const appts = (f) => f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]"));
const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400012", foNumber: "FO-2026/123", weight: "80", height: "178", age: "60", creatinine: "1" };
const step = async (pg, label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await pg.waitForTimeout(500);
};

// ---- 1. versiunea nouă scrie
const A = await openApp(FILE, { profileDir: PROFILE, fsMock: true, onDialog: () => true, now: at(0) });
let written = {};
try {
  const pg = A.page;
  await pg.setViewportSize({ width: 1300, height: 1800 });
  await vault(pg);
  await pg.waitForTimeout(800);
  // fișa: AC-T pentru Popescu Ion (salvează și pacientul)
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  // sexul se completează din CNP (10.12.2026); se alege doar dacă nu e deja „Masculin”
  const sexBox = pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first();
  if ((await sexBox.innerText()).trim() !== "Masculin") {
    await sexBox.click();
    await pg.getByRole("option", { name: "Masculin", exact: true }).click();
  }
  await pg.waitForTimeout(600);
  await step(pg, "2.");
  await pg.locator("main .border.rounded-lg.p-4").nth(0).locator("button").first().click();
  await pg.waitForTimeout(500);
  await pg.locator(`xpath=//h4[normalize-space(text())="AC-T (Neoadjuvant)"]/ancestor::div[contains(@class,"p-3")][1]//button[normalize-space()="Calculează dozele"]`).first().click();
  await pg.waitForTimeout(800);
  await step(pg, "4.");
  await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
  await pg.waitForTimeout(1500);
  written.sheets = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
  written.patients = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_patients_v1") || "[]"));
  check("versiunea nouă: fișa și pacientul sunt salvate", written.sheets.length === 1 && written.patients.length === 1, JSON.stringify([written.sheets.length, written.patients.length]));
  // programări: două noi, una ștearsă; fișierul de date conectat
  const f = await toScheduler(pg);
  await f.click("#fnew");
  await pg.waitForTimeout(1200);
  await addAppt(pg, f, { cod: "Popescu Ion", tip: "Consultație", dur: 30, da: "2026-12-04", ti: "10:00", nt: "din versiunea nouă" });
  await addAppt(pg, f, { cod: "Pacient Sters", tip: "Consultație", dur: 30, da: "2026-12-04", ti: "11:00" });
  await f.locator("#sc .ev", { hasText: "Pacient Sters" }).first().click();
  await pg.waitForTimeout(300);
  await f.locator('#ls button[data-a="dl"]').click();
  await pg.waitForTimeout(1500);
  written.appts = (await appts(f)).map((a) => a.cod).sort();
  written.dataFile = A.vfile.data;
  written.export = await exportFile(pg, f);
  check("versiunea nouă: programarea ștearsă lipsește", !written.appts.includes("Pacient Sters") && written.appts.includes("Popescu Ion"), JSON.stringify(written.appts));
  // formular neterminat pentru alt pacient
  await pg.evaluate(() => (location.hash = "#/"));
  await pg.waitForTimeout(800);
  await pg.getByRole("button", { name: /Pacient nou|Resetează|Șterge datele/ }).first().click().catch(() => {});
  await pg.waitForTimeout(500);
  await pg.fill("#lastName", "Ionescu");
  await pg.fill("#firstName", "Maria");
  await pg.fill("#weight", "64");
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.waitForTimeout(500);
  check("versiunea nouă: fără erori pe pagină", !A.errors.length, A.errors.join(" / ").slice(0, 300));
} finally {
  await A.close({ keepProfile: true });
}

// ---- 2. versiunea veche, în același profil, 10 minute mai târziu
const B = await openApp(ORACLE, { profileDir: PROFILE, fsMock: true, onDialog: () => true, now: at(10) });
try {
  const pg = B.page;
  await vault(pg);
  await pg.waitForTimeout(1500);
  const calc = await calculatorProbe(pg);
  check("versiunea veche: găsește pacientul salvat după nume", /Popescu/.test(calc["patientSearch:Popescu"] || ""), String(calc["patientSearch:Popescu"]).slice(0, 200));
  check("versiunea veche: găsește pacientul după CNP", /Popescu/.test(calc["patientSearch:1960515400012"] || ""), String(calc["patientSearch:1960515400012"]).slice(0, 200));
  const form = await formRestoreProbe(pg);
  check("versiunea veche: oferă reluarea formularului neterminat", form.resumePrompt === true, JSON.stringify(form).slice(0, 200));
  check("versiunea veche: formularul reluat are pacientul", (form.patientInputs || []).some((x) => x === "lastName=Ionescu") && (form.patientInputs || []).some((x) => x === "weight=64"), JSON.stringify(form.patientInputs));
  const sheets = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
  check("versiunea veche: fișa salvată, cu aceleași doze", sheets.length === 1 && JSON.stringify(sheets[0].drugs.map((d) => [d.name, d.dose])) === JSON.stringify(written.sheets[0].drugs.map((d) => [d.name, d.dose])), JSON.stringify(sheets.map((s) => s.drugs)).slice(0, 300));
  const f = await toScheduler(pg);
  const codes = (await appts(f)).map((a) => a.cod).sort();
  check("versiunea veche: aceleași programări (cea ștearsă lipsește)", JSON.stringify(codes) === JSON.stringify(written.appts), JSON.stringify(codes));
  await f.evaluate(() => {
    const d = document.getElementById("hsd");
    d.open = true;
    d.dispatchEvent(new Event("toggle"));
  });
  await pg.waitForTimeout(400);
  check("versiunea veche: istoricul se deschide", (await f.locator("#hl").innerText()).length > 0);
  // o modificare în versiunea veche (nota programării)
  await f.locator("#sc .ev", { hasText: "Popescu Ion" }).first().click();
  await pg.waitForTimeout(300);
  await f.locator('#ls button[data-a="ed"]').click();
  await pg.waitForTimeout(300);
  await f.fill("#nt", "modificată în versiunea veche");
  await f.click("#sv");
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.__ocVault && window.__ocVault.flush && window.__ocVault.flush());
  await pg.waitForTimeout(500);
  check("versiunea veche: fără erori pe pagină", !B.errors.length, B.errors.join(" / ").slice(0, 300));
} finally {
  await B.close({ keepProfile: true });
}

// ---- 3. versiunea veche citește fișierul de date și exportul scrise de cea nouă (alt profil)
for (const [what, run] of [
  ["fișierul de date", async (o, f) => { o.vfile.data = written.dataFile; await f.click("#fopen"); }],
  ["exportul", async (o, f) => {
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rb-")), "export.json");
    fs.writeFileSync(tmp, written.export);
    await f.click("#im").catch(() => {});
    await f.setInputFiles("#fl", tmp);
  }],
]) {
  const o = await openApp(ORACLE, { fsMock: true, onDialog: () => true, now: at(20) });
  try {
    await vault(o.page);
    const f = await toScheduler(o.page);
    await run(o, f);
    await o.page.waitForTimeout(4000);
    const codes = (await appts(f)).map((a) => a.cod).sort();
    check(`versiunea veche deschide ${what} scris de cea nouă`, JSON.stringify(codes) === JSON.stringify(written.appts), JSON.stringify(codes));
    const sh = await f.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]").length);
    check(`${what}: fișa ajunge și în versiunea veche`, sh === 1, String(sh));
    check(`${what}: fără erori pe pagină`, !o.errors.length, o.errors.join(" / ").slice(0, 300));
  } finally {
    await o.close();
  }
}

// ---- 4. înapoi la versiunea nouă: vede modificarea făcută în cea veche
const C = await openApp(FILE, { profileDir: PROFILE, fsMock: true, onDialog: () => true, now: at(30) });
try {
  await vault(C.page);
  const f = await toScheduler(C.page);
  // propunerea ciclului 2 nu se mai reface la revenirea în calculator (auditul 2), deci e prima în listă
  const a = (await appts(f)).find((x) => x.cod === "Popescu Ion" && x.tip === "Consultație");
  check("versiunea nouă vede modificarea din versiunea veche", a && a.nt === "modificată în versiunea veche", JSON.stringify(a && a.nt));
  check("versiunea nouă: fără erori pe pagină", !C.errors.length, C.errors.join(" / ").slice(0, 300));
} finally {
  await C.close();
}
fs.rmSync(PROFILE, { recursive: true, force: true });
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
