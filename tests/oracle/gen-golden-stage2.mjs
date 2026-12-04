// Stage 2.0: oracle goldens for calculator flows not covered yet, driven through the real UI
// (typing, clicking), each in a fresh profile.
//   node tests/oracle/gen-golden-stage2.mjs            ONLY=F1,F3 to run some
// Output: tests/golden/ui-stage2/<flow>.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { openApp, vault, writeJson } from "./runner.mjs";
import { addAppt } from "./sched-ui.mjs";
import { toScheduler } from "./probes.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const HARNESS = path.join(dir, ".cache/harness.html");
const OUT = path.join(root, "tests/golden/ui-stage2");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const STEPS = ["1. Date pacient", "2. Selectare regim", "3. Îngrijiri suportive", "4. Calcul doze", "5. Detalii tratament", "6. Revizuire & Print"];
const P = { last: "Popescu", first: "Ion", cnp: "1960515400012", fo: "F-77", weight: "80", height: "178", age: "60", sex: "Masculin", creat: "1" };

async function docxText(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const xml = await zip.file("word/document.xml").async("string");
  return xml.split(/<\/w:p>/).map((p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")).filter((s) => s.trim() !== "");
}
const main = (pg) => pg.innerText("main").then((t) => t.trim());
// Every toast shown since the flow started, in order of appearance (toasts expire, so a
// snapshot of the visible ones depends on timing).
const toasts = (pg) => pg.evaluate(() => (window.__toastLog || []).slice());
const watchToasts = (pg) => pg.evaluate(() => {
  window.__toastLog = [];
  const seen = new WeakSet();
  const scan = () => document.querySelectorAll("[data-sonner-toast], ol li[role=status]").forEach((t) => {
    const txt = t.innerText.trim();
    if (!seen.has(t) && txt) { seen.add(t); window.__toastLog.push(txt); }
  });
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true });
});
const store = (pg) =>
  pg.evaluate(() => {
    const j = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return localStorage.getItem(k); } };
    const f = j("clinical-treatment-data");
    if (f && typeof f === "object") delete f.lastUpdated;
    return { patients: j("onco_patients_v1"), sheets: j("onco_sheets_v1"), appts: j("onco_programator_v1"), form: f };
  });
async function step(pg, i) {
  await pg.getByText(STEPS[i], { exact: true }).click();
  await pg.waitForTimeout(700);
}
async function fillPatient(pg, p = P) {
  await pg.fill("#lastName", p.last);
  await pg.fill("#firstName", p.first);
  await pg.fill("#cnp", p.cnp);
  await pg.fill("#foNumber", p.fo);
  await pg.fill("#weight", p.weight);
  await pg.fill("#height", p.height);
  await pg.fill("#age", p.age);
  await pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first().click();
  await pg.getByRole("option", { name: p.sex, exact: true }).click();
  await pg.fill("#creatinine", p.creat);
  await pg.waitForTimeout(500);
}
async function chooseRegimen(pg, cancer, name) {
  await step(pg, 1);
  const card = pg.locator(`xpath=//*[normalize-space(text())=${JSON.stringify(cancer)}]/ancestor::*[.//button[normalize-space()='Selectează' or normalize-space()='Selectat']][1]`);
  const sel = card.getByRole("button", { name: "Selectează", exact: true });
  if (await sel.count()) await sel.first().click();
  await pg.waitForTimeout(500);
  await pg.locator(`xpath=//*[normalize-space(text())=${JSON.stringify(name)}]/ancestor::*[.//button[normalize-space()='Calculează dozele']][1]//button[normalize-space()='Calculează dozele']`).first().click();
  await pg.waitForTimeout(900);
}
async function addPev(pg, solvent, meds) {
  await pg.getByText("Adaugă PEV nou").first().click();
  await pg.waitForTimeout(300);
  await pg.getByText("Fără solvent").last().click();
  await pg.getByRole("option", { name: solvent }).click();
  await pg.getByText("Selectează medicamente pentru acest PEV...").last().click();
  for (const m of meds) {
    await pg.getByPlaceholder("Caută medicament...").fill(m);
    await pg.waitForTimeout(200);
    await pg.getByText(m, { exact: true }).last().click();
  }
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(200);
}
async function generate(pg) {
  await step(pg, 3);
  await pg.getByText("Salvează dozele").last().click();
  await pg.waitForTimeout(400);
  await pg.getByText("Generează fișa tratament").last().click();
  await pg.waitForTimeout(1500);
  if (!(await pg.getByText("Exportă DOCX").isVisible().catch(() => false))) await step(pg, 5);
}
async function sheetAndDocx(pg) {
  const sheetText = await pg.evaluate(() => {
    const h = [...document.body.querySelectorAll("*")].find((e) => !/^(SCRIPT|STYLE|TEMPLATE|IFRAME)$/.test(e.tagName) && e.childElementCount === 0 && e.getClientRects().length > 0 && /FIȘĂ DE TRATAMENT CHIMIOTERAPIC/i.test(e.innerText || ""));
    let n = h;
    while (n && n !== document.body && !/Aplicația nu verifică/.test(n.innerText || "")) n = n.parentElement;
    return n && n !== document.body ? n.innerText : null;
  });
  const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
  return { sheetText, docx: { suggestedFilename: dl.suggestedFilename(), paragraphs: await docxText(await dl.path()) } };
}

const flows = {
  // Every step's visible text: empty app, then filled step by step, up to the generated sheet.
  async F1_step_texts(pg) {
    const r = { empty: {}, filled: {} };
    for (let i = 0; i < 6; i++) { await step(pg, i); r.empty[STEPS[i]] = await main(pg); }
    await step(pg, 0);
    await fillPatient(pg);
    r.filled[STEPS[0]] = await main(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    r.afterChooseRegimen = await main(pg);
    await step(pg, 1);
    r.filled[STEPS[1]] = await main(pg);
    await step(pg, 2);
    r.filled[STEPS[2]] = await main(pg);
    await step(pg, 3);
    r.filled[STEPS[3]] = await main(pg);
    await pg.getByText("Salvează dozele").last().click();
    await pg.waitForTimeout(400);
    r.doseAfterSave = await main(pg);
    await step(pg, 4);
    r.filled[STEPS[4]] = await main(pg);
    await step(pg, 5);
    r.filled[STEPS[5]] = await main(pg);
    await step(pg, 3);
    await pg.getByText("Generează fișa tratament").last().click();
    await pg.waitForTimeout(1500);
    r.afterGenerate = await main(pg);
    r.toasts = await toasts(pg);
    r.storage = await store(pg);
    return r;
  },
  // Saved patients: save, search by name and CNP, load (with its warning), delete.
  async F2_saved_patients(pg) {
    const r = {};
    await fillPatient(pg);
    await pg.getByTestId("patient-save-current").click();
    await pg.waitForTimeout(600);
    r.afterSave = { toasts: await toasts(pg), patients: (await store(pg)).patients };
    await fillPatient(pg, { ...P, last: "Ionescu", first: "Maria", cnp: "2851231123454", sex: "Feminin", weight: "62", height: "160", age: "41", creat: "0.7" });
    await pg.getByTestId("patient-save-current").click();
    await pg.waitForTimeout(600);
    r.afterSave2 = { patients: (await store(pg)).patients };
    for (const q of ["Pop", "ionescu", "1960515", "zzz"]) {
      await pg.getByTestId("patient-search-input").fill(q);
      await pg.waitForTimeout(400);
      r["search:" + q] = (await pg.getByTestId("patient-search").innerText()).trim();
    }
    await pg.getByTestId("patient-search-input").fill("Pop");
    await pg.waitForTimeout(400);
    await pg.getByTestId("patient-result").first().click();
    await pg.waitForTimeout(600);
    r.afterLoad = { main: await main(pg), toasts: await toasts(pg), form: (await store(pg)).form };
    await pg.getByTestId("patient-search-input").fill("ionescu");
    await pg.waitForTimeout(400);
    const del = pg.getByTestId("patient-remove");
    r.deleteButtons = await del.count();
    if (r.deleteButtons) {
      await del.first().click();
      await pg.waitForTimeout(600);
    }
    r.afterDelete = { patients: (await store(pg)).patients, toasts: await toasts(pg), search: (await pg.getByTestId("patient-search").innerText()).trim() };
    return r;
  },
  // Saved doses become stale when patient data change; "Recalculează".
  async F3_recalculate(pg) {
    const r = {};
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await step(pg, 3);
    await pg.getByText("Salvează dozele").last().click();
    await pg.waitForTimeout(400);
    r.saved = (await store(pg)).form.doseWork;
    await step(pg, 0);
    await pg.fill("#weight", "90");
    await pg.waitForTimeout(500);
    await step(pg, 3);
    r.staleScreen = await main(pg);
    r.generateEnabledWhenStale = await pg.getByText("Generează fișa tratament").last().isEnabled();
    await pg.getByText("Generează fișa tratament").last().click().catch(() => {});
    await pg.waitForTimeout(600);
    r.toastsWhenStale = await toasts(pg);
    const rec = pg.getByText("Recalculează", { exact: true });
    r.recalcButtons = await rec.count();
    if (r.recalcButtons) { await rec.first().click(); await pg.waitForTimeout(600); }
    r.afterRecalc = await main(pg);
    r.doseWorkAfter = (await store(pg)).form.doseWork;
    return r;
  },
  // Per-step "Salvează" button and its "Salvat ✓ hh:mm".
  async F4_save_button(pg) {
    await fillPatient(pg);
    await pg.getByTestId("save-patient").click();
    await pg.waitForTimeout(500);
    return { main: await main(pg), toasts: await toasts(pg), form: (await store(pg)).form };
  },
  // Two PEV groups with different solvents on one sheet.
  async F5_multi_pev(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await step(pg, 2);
    await addPev(pg, "Ser fiziologic 0.9% 100ml", ["Ondansetron", "Dexametazonă"]);
    // The app keys PEV groups by Date.now(); with the frozen clock two groups would share
    // one id (a test artifact, not app behaviour), so step the frozen clock by one minute.
    await pg.clock.setFixedTime(1796367600000 + 60000);
    await addPev(pg, "Glucoză 5% 250ml", ["Famotidină i.v."]);
    const sup = await main(pg);
    const save = pg.getByTestId("save-support");
    if (await save.count()) await save.click();
    await generate(pg);
    return { supportiveScreen: sup, ...(await sheetAndDocx(pg)), toasts: await toasts(pg), storage: await store(pg) };
  },
  // Deep link from a scheduler appointment: #/?regimen=&appt=&cycle=
  async F6_deep_link(pg) {
    const f = await toScheduler(pg);
    await addAppt(pg, f, { cod: "Popescu Ion", tip: "Cură", dur: 180, da: "2026-12-04", ti: "10:00", tr: "Chimioterapie", loc: 1, iv: 21, prot: "AC-T (Neoadjuvant) [Breast Cancer] (neoadjuvant)", cn: 2 });
    const appt = await f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1")).find((a) => a.cod === "Popescu Ion"));
    const r = { appt };
    await pg.evaluate((id) => { location.hash = `#/?regimen=ac-t-neoadj&appt=${id}&cycle=2`; }, appt.id);
    await pg.waitForTimeout(1200);
    r.onArrival = await main(pg);
    await fillPatient(pg);
    await pg.waitForTimeout(800);
    r.afterPatient = await main(pg);
    await step(pg, 1);
    r.regimenStep = await main(pg);
    await generate(pg);
    r.toasts = await toasts(pg);
    r.storage = await store(pg);
    const g = await toScheduler(pg);
    await g.fill("#gd", "2026-12-04");
    await g.dispatchEvent("#gd", "change");
    await pg.waitForTimeout(300);
    await g.locator(`#sc .ev[data-i="${appt.id}"]`).click();
    await pg.waitForTimeout(200);
    r.schedulerCard = (await g.innerText("#ls")).trim();
    return r;
  },
  // Next-cycle proposal created on generate, then withdrawn by unticking the box.
  async F7_withdraw_proposal(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await generate(pg);
    const r = { afterGenerate: await store(pg) };
    await step(pg, 4);
    r.detailsScreen = await main(pg);
    const box = pg.getByTestId("add-to-scheduler");
    r.checkedBefore = await box.getAttribute("data-state");
    await box.click();
    await pg.waitForTimeout(800);
    r.checkedAfter = await box.getAttribute("data-state");
    r.toasts = await toasts(pg);
    r.afterWithdraw = await store(pg);
    r.detailsAfter = await main(pg);
    return r;
  },
};

for (const [name, fn] of Object.entries(flows)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  const app = await openApp(HARNESS);
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  await vault(app.page);
  await app.page.waitForTimeout(800);
  await watchToasts(app.page);
  let out;
  try {
    out = await fn(app.page);
  } catch (e) {
    await app.close();
    throw new Error(`${name}: ${e.message.split("\n")[0]}`);
  }
  out.dialogs = app.dialogs;
  if (app.errors.length) throw new Error(`${name} page errors:\n${app.errors.join("\n")}`);
  writeJson(path.join(OUT, `${name}.json`), out);
  console.log("ok", name);
  await app.close();
}
