// Auditul terț (06.12.2026), verificat prin interfață:
//   C1  fișele curelor efectuate nu se șterg (butoanele din programator); totalul incomplet e marcat;
//       avertismentul de spațiu la 70%;
//   H1  creatinina în unitate greșită: avertisment roșu și confirmare la generare;
//   H2  mai multe antracicline: semnalare în programator;
//   H3  plafonul de 2,0 m² apare pe fișă;
//   H5  eroarea din lista „De programat / de verificat” e arătată.
//   node tests/app/audit-tert.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";
import { toScheduler } from "../oracle/probes.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && detail ? "\n      " + detail : ""}`);
}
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
async function schedWith(app, data) {
  let f = await toScheduler(app.page);
  await f.evaluate((d) => Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), data);
  await app.page.evaluate(() => window.__ocVault.flush());
  await app.page.reload();
  await vault(app.page);
  return toScheduler(app.page);
}
const BREAST = 0;
const OLD = Date.parse("2025-01-10T09:00:00+02:00");
const ap = (o) => ({ cod: "Popescu Ion", tip: "Cură", dur: 180, ti: "08:00", st: "efectuat", loc: 1, trat: "Chimioterapie", prot: "AC-T (Neoadjuvant) [Breast Cancer]", pid: "ac-t-neoadj", an: [], nt: "", mo: "", cln: "", ...o });
const sh = (o) => ({ fullName: "Popescu Ion", cnp: "1960515400012", regimenId: "ac-t-neoadj", regimenName: "AC-T (Neoadjuvant)", bsa: 2, savedAt: OLD, premeds: [], ...o });

const checks = {
  async C1_delete_buttons(app) {
    const f = await schedWith(app, {
      onco_programator_v1: [ap({ id: "a1", da: "2025-01-10", cn: 1 }), ap({ id: "a2", da: "2025-02-10", cn: 2, st: "programat" })],
      onco_sheets_v1: [
        sh({ id: "s1", apptId: "a1", cycle: 1, drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }] }),
        sh({ id: "s2", apptId: "a2", cycle: 2, drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }] }),
        sh({ id: "s3", fullName: "Alt Pacient", cnp: "", regimenId: "x", cycle: 1, drugs: [] }),
      ],
    });
    await f.locator("#bkd summary").click();
    await app.page.waitForTimeout(300);
    check("C1: textul de lângă butoane spune că fișele curelor efectuate rămân", (await f.locator("#bkd").innerText()).includes("Fișele curelor efectuate nu se șterg"));
    await f.click("#shp");
    await app.page.waitForTimeout(500);
    let ids = await f.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]").map((x) => x.id));
    check("C1: „mai vechi de 30 de zile” păstrează fișa curei efectuate", JSON.stringify(ids) === '["s1"]', JSON.stringify(ids));
    check("C1: mesajul după ștergere", app.dialogs.some((d) => /Au fost șterse 2 fișe\. Au rămas 1/.test(d.message)), JSON.stringify(app.dialogs.map((d) => d.message)));
    await f.click("#sha");
    await app.page.waitForTimeout(500);
    ids = await f.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]").map((x) => x.id));
    check("C1: „șterge toate celelalte” păstrează fișa curei efectuate", JSON.stringify(ids) === '["s1"]', JSON.stringify(ids));
  },
  async C1_H2_cumulative_notes(app) {
    const f = await schedWith(app, {
      onco_programator_v1: [
        ap({ id: "a1", da: "2025-01-10", cn: 1 }),
        ap({ id: "a2", da: "2025-02-10", cn: 2 }),
        ap({ id: "a3", da: "2025-03-10", cn: 3 }),
      ],
      onco_sheets_v1: [
        sh({ id: "s1", apptId: "a1", cycle: 1, drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }] }),
        sh({ id: "s3", apptId: "a3", cycle: 3, drugs: [{ name: "Epirubicin", dose: 180, unit: "mg" }] }),
      ],
    });
    await f.fill("#gd", "2025-03-10");
    await f.dispatchEvent("#gd", "change");
    await app.page.waitForTimeout(300);
    await f.locator("#sc .ev", { hasText: "Popescu" }).first().click();
    await app.page.waitForTimeout(300);
    const txt = await f.locator("body").innerText();
    check("C1: „Total incomplet” pentru cura efectuată fără fișă", /Total incomplet/.test(txt) && /O cură efectuată nu are fișă salvată/.test(txt), txt.slice(0, 400));
    check("H2: semnalarea antraciclinelor diferite", /mai multe antracicline diferite: Doxorubicină, Epirubicină\./.test(txt));
  },
  async H5_render_more(app) {
    const f = await toScheduler(app.page);
    check("H5: fără mesaj de eroare în mod normal", (await f.locator("#rmerr").count()) === 0);
    await f.evaluate(() => document.getElementById("al2").remove());
    await f.fill("#gd", "2026-12-10");
    await f.dispatchEvent("#gd", "change");
    await app.page.waitForTimeout(300);
    check("H5: eroarea din listă e arătată", await f.locator("#rmerr").isVisible());
    check("H5: textul mesajului", /nu au putut fi afișate/.test(await f.locator("#rmerr").innerText().catch(() => "")));
    app.errors.length = 0; // eroarea provocată de test
  },
  async C1_storage_warning(app) {
    const pg = app.page;
    check("C1: fără avertisment de spațiu la o bază mică", (await pg.locator("#oc-warn").count()) === 0);
    await pg.evaluate(() => {
      const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      const n = 3_700_000, b = new Uint8Array(n);
      for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536)));
      let s = "";
      for (let i = 0; i < n; i += 8192) s += Array.from(b.subarray(i, i + 8192), (x) => A[x & 63]).join("");
      localStorage.setItem("oc_test_big", s);
    });
    await pg.evaluate(() => window.__ocVault.flush());
    await pg.waitForTimeout(3000);
    const w = pg.locator("#oc-warn");
    check("C1: avertismentul de spațiu apare peste 70%", await w.isVisible(), String(await pg.evaluate(() => window.__ocVault.usage())));
    check("C1: textul avertismentului", /ocupat în proporție de \d+%/.test(await w.innerText().catch(() => "")) && /Export/.test(await w.innerText().catch(() => "")));
    await w.getByRole("button", { name: "Am înțeles" }).click();
    check("C1: avertismentul se închide", (await pg.locator("#oc-warn").count()) === 0);
  },
  async H1_H3_patient(app) {
    const pg = app.page;
    await fillPatient(pg, { creatinine: "88" });
    await pg.waitForTimeout(500);
    const crit = pg.getByTestId("patient-critical");
    check("H1: avertismentul roșu pentru unitatea creatininei", await crit.isVisible());
    check("H1: textul", /Creatinina 88 mg\/dL.*pare a fi în µmol\/L/.test(await crit.innerText().catch(() => "")));
    await pg.fill("#creatinine", "1");
    await pg.fill("#weight", "120");
    await pg.fill("#height", "190");
    await pg.waitForTimeout(600);
    check("H1: avertismentul dispare cu valoarea corectă", (await pg.getByTestId("patient-critical").count()) === 0);
    await pg.locator("#bsaCapEnabled").click();
    await pg.waitForTimeout(500);
    await chooseRegimen(pg, BREAST, "AC-T (Neoadjuvant)");
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    const td = await pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}").doseData?.treatmentData?.patient);
    check("H3: datele fișei au suprafața calculată", td && td.bsa === 2 && td.calculatedBsa > 2, JSON.stringify(td && [td.bsa, td.calculatedBsa]));
    await step(pg, "6.");
    const body = (await pg.locator("#protocol-print").first().textContent()) || "";
    check("H3: fișa arată plafonul și suprafața calculată", /2\.00 m² \(plafon 2\.0 m²; calculată 2\.\d\d m²\)/.test(body), body.slice(body.indexOf("Suprafa"), body.indexOf("Suprafa") + 120) + " / " + (await pg.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]").map((s) => s.bsa)))));
    // H1 la generare: creatinina greșită cere confirmare
    await step(pg, "1.");
    await pg.fill("#creatinine", "88");
    await pg.waitForTimeout(600);
    await step(pg, "4.");
    const rc = pg.getByTestId("dose-stale").getByRole("button", { name: "Recalculează" });
    if (await rc.count()) {
      await rc.click();
      await pg.waitForTimeout(500);
    }
    app.dialogs.length = 0;
    await pg.getByRole("button", { name: "Generează fișa tratament" }).click();
    await pg.waitForTimeout(1500);
    check("H1: la generare, confirmare pentru unitatea creatininei", app.dialogs.some((d) => /Creatinina 88 mg\/dL.*Generezi totuși fișa\?/.test(d.message)), JSON.stringify(app.dialogs.map((d) => d.message)));
    // la redeschidere, avertismentul roșu se vede fără nicio modificare
    await pg.evaluate(() => {
      const k = "clinical-treatment-data";
      const d = JSON.parse(localStorage.getItem(k) || "{}");
      d.patientData = { ...(d.patientData || {}), lastName: "Popescu", firstName: "Ion", fullName: "Popescu Ion", cnp: "1960515400012", weight: "80", height: "178", age: "60", sex: "male", creatinine: "88", creatinineUnit: "mg/dL" };
      d.isSessionComplete = false;
      d.lastUpdated = new Date(Date.now() - 10 * 60000).toISOString(); // „Reia datele” după 5 minute
      localStorage.setItem(k, JSON.stringify(d));
    });
    await pg.evaluate(() => window.__ocVault.flush());
    await pg.reload();
    await vault(pg);
    await pg.waitForTimeout(800);
    if (await pg.getByText("Reia datele").isVisible().catch(() => false)) await pg.getByText("Reia datele").click();
    await pg.waitForTimeout(800);
    await step(pg, "1.");
    check("H1: avertismentul roșu apare și la redeschidere", await pg.getByTestId("patient-critical").isVisible().catch(() => false), "creatinina: " + (await pg.inputValue("#creatinine").catch(() => "?")) + " / " + (await pg.locator("main").innerText()).slice(0, 300));
  },
};

for (const [name, fn] of Object.entries(checks)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  const app = await openApp(FILE, { onDialog: () => true, frozen: !name.startsWith("C1_storage") });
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
