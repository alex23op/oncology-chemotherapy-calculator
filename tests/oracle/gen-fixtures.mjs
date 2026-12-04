// Creates data-compatibility fixtures with REAL app versions:
//   vault-v2  : current version (the oracle)            -> encrypted, file envelope onco_enc:2
//   vault-v1  : version before H5-H8 (vault v1)           -> encrypted, file envelope onco_enc:1
//   plain     : version before encryption (step 3)        -> plaintext storage and exports
// For each: a raw browser-profile dump (localStorage + IndexedDB snapshots), the scheduler
// Export file, the shared data file ("Fișier nou"), and the app-visible (decrypted) values.
//   node tests/oracle/gen-fixtures.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { openApp, vault, dumpRaw, readAppKeys, writeJson, TEST_PASSWORD } from "./runner.mjs";
import { APP_KEYS } from "./app-keys.mjs";
import { addAppt, UI_APPTS } from "./sched-ui.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FIX = path.join(root, "tests/fixtures");
const sched = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/scheduler/scheduler-functions.json"), "utf8")).inputs;



const VERSIONS = [
  { kind: "vault-v2", html: path.join(dir, "oncologie-oracle.html"), encrypted: true },
  { kind: "vault-v1", html: path.join(FIX, "source-versions/oncologie-vault-v1.html"), encrypted: true },
  { kind: "plain", html: path.join(FIX, "source-versions/oncologie-plain.html"), encrypted: false },
  // The original version as received (before the audit): the one most likely used with real data.
  { kind: "original", html: path.join(FIX, "source-versions/oncologie-original.html"), encrypted: false },
];

const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

async function schedulerFrame(page) {
  for (let i = 0; i < 80; i++) {
    for (const f of page.frames()) if (f !== page.mainFrame() && (await f.$("#ex").catch(() => null))) return f;
    await page.waitForTimeout(250);
  }
  throw new Error("scheduler frame not found");
}

async function generateSheet(page, { encrypted }) {
  // Patient + regimen via the app's own persisted form state, then the real UI flow.
  const pd = {
    firstName: "Ion", lastName: "Popescu", fullName: "Popescu Ion", cnp: "1960515400012", foNumber: "F-123",
    weight: "80", height: "178", age: "60", sex: "male", creatinine: "1", weightUnit: "kg", heightUnit: "cm",
    creatinineUnit: "mg/dL", cycleNumber: 3, treatmentDate: "2026-12-04", bsa: 1.98, creatinineClearance: 88.89, effectiveBsa: 1.98,
  };
  const regimen = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/engine/reference-data.json"), "utf8"))
    .regimens.flatMap((g) => g.regimens).find((r) => r.id === "ac-t-neoadj");
  await page.evaluate(({ pd, regimen }) => {
    localStorage.setItem("clinical-treatment-data", JSON.stringify({ patientData: pd, regimenData: { selectedRegimen: regimen }, isSessionComplete: false, lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString() }));
    localStorage.setItem("chemo-app-favorite-regimens", JSON.stringify(["ac-t-neoadj", "gi-colorectal-003"]));
  }, { pd, regimen });
  if (encrypted) await page.evaluate(() => window.__ocVault.flush());
  await page.reload();
  if (encrypted) await vault(page);
  await page.waitForTimeout(800);
  await page.getByText("Reia datele").click();
  await page.waitForTimeout(600);
  await page.getByText("Îngrijiri suportive").first().click();
  await page.waitForTimeout(800);
  await page.getByText("Adaugă PEV nou").first().click();
  await page.waitForTimeout(300);
  await page.getByText("Fără solvent").first().click();
  await page.getByRole("option", { name: "Ser fiziologic 0.9% 100ml" }).click();
  await page.getByText("Selectează medicamente pentru acest PEV...").click();
  for (const m of ["Ondansetron", "Dexametazonă"]) {
    await page.getByPlaceholder("Caută medicament...").fill(m);
    await page.waitForTimeout(200);
    await page.getByText(m, { exact: true }).last().click();
  }
  await page.keyboard.press("Escape");
  const saveSupport = page.getByTestId("save-support");
  if (await saveSupport.count()) await saveSupport.click();
  await page.getByText("Calcul doze").first().click();
  await page.waitForTimeout(1200);
  // Edited doses, so a restored form can be told apart from a freshly recomputed one:
  // doxorubicin reduced 20%, cyclophosphamide final dose typed by hand, paclitaxel time changed.
  await page.getByText("Editează").first().click();
  await page.waitForTimeout(400);
  await page.getByLabel("Introduceți procentul de reducere pentru Doxorubicin").fill("20");
  await page.getByLabel("Introduceți doza finală pentru {drug}").nth(1).fill("1100");
  // (older versions have no editable administration time)
  const tm = page.getByLabel("Introduceți timpul de administrare pentru Paclitaxel");
  if ((await tm.count()) && (await tm.isEditable().catch(() => false))) await tm.fill("3 ore", { timeout: 3000 });
  await page.waitForTimeout(300);
  await page.getByText("Salvează dozele").last().click();
  await page.waitForTimeout(500);
  await page.getByText("Generează fișa tratament").last().click();
  await page.waitForTimeout(2000);
  if (!(await page.getByText("Exportă DOCX").isVisible())) throw new Error("sheet not generated");
  const saved = await page.evaluate(() => (JSON.parse(localStorage.getItem("clinical-treatment-data")).doseWork || {}).saved || []);
  const fd = Object.fromEntries(saved.map((g) => [g.drug.name, g.finalDose]));
  if (!(fd.Doxorubicin < 118.8) || fd.Cyclophosphamide !== 1100) throw new Error("dose edits not saved: " + JSON.stringify(fd));
}

for (const V of VERSIONS) {
  console.log("==", V.kind);
  const app = await openApp(V.html, { fsMock: true });
  const { page } = app;
  await page.setViewportSize({ width: 1300, height: 1800 });
  let recoveryCode = null;
  if (V.encrypted) recoveryCode = await vault(page);
  await page.waitForTimeout(800);
  await generateSheet(page, V);

  // Scheduler data through the app's own storage API (encrypted by the vault where present).
  await page.evaluate(({ appts, sheets, prior, limits }) => {
    const cur = JSON.parse(localStorage.getItem("onco_programator_v1") || "[]");
    localStorage.setItem("onco_programator_v1", JSON.stringify(cur.concat(appts)));
    // Sheets of the scheduler dataset (homonym with another CNP, name-order swap, mismatch, no BSA, liposomal).
    const sh = JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]");
    localStorage.setItem("onco_sheets_v1", JSON.stringify(sh.concat(sheets)));
    localStorage.setItem("onco_programator_v1_b", JSON.stringify([{ id: "blk1", a: "2026-12-24", b: "2026-12-26", m: "Crăciun" }]));
    localStorage.setItem("onco_programator_v1_lim", JSON.stringify(limits));
    localStorage.setItem("onco_programator_v1_prior", JSON.stringify(prior));
    localStorage.setItem("onco_programator_v1_p", JSON.stringify(["Protocol propriu X"]));
    localStorage.setItem("onco_programator_v1_calc", "oncologie.html");
    localStorage.setItem("onco_programator_v1_del", JSON.stringify([{ id: "zz-sters", t: Date.now() - 864e5 }]));
    localStorage.setItem("onco_programator_v1_view", "w");
    localStorage.setItem("onco_programator_cap", "3");
  }, { appts: sched.appts, sheets: sched.sheets, prior: sched.prior, limits: { Doxorubicin: 400 } });
  if (V.encrypted) await page.evaluate(() => window.__ocVault.flush());

  await page.evaluate(() => { location.hash = "#/programari"; });
  await page.reload();
  if (V.encrypted) await vault(page);
  const fr = await schedulerFrame(page);
  await page.waitForTimeout(1500);
  // Appointments created through this version's own form.
  for (const o of UI_APPTS) await addAppt(page, fr, o);
  const nAppts = await fr.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]").length);
  if (nAppts !== sched.appts.length + UI_APPTS.length + 1) throw new Error(`${V.kind}: scheduler sees ${nAppts} appointments`);

  // Export file.
  const [dl] = await Promise.all([page.waitForEvent("download"), fr.click("#ex")]);
  const exportText = fs.readFileSync(await dl.path(), "utf8");
  await page.waitForTimeout(500);
  // Shared data file ("Fișier nou").
  await fr.click("#fnew");
  for (let i = 0; i < 40 && !app.vfile.data; i++) await page.waitForTimeout(250);
  if (!app.vfile.data) throw new Error(`${V.kind}: data file not written`);
  await page.waitForTimeout(1000);

  // Re-import the export (creates an automatic snapshot in IndexedDB, as a real import does).
  const tmp = path.join(app.userDataDir, "reimport.json");
  fs.writeFileSync(tmp, exportText);
  await fr.setInputFiles("#fl", tmp);
  await page.waitForTimeout(2500);

  const visible = await readAppKeys(page, APP_KEYS);
  const raw = await dumpRaw(page);
  if (V.encrypted && Object.keys(raw.ls).some((k) => APP_KEYS.includes(k))) throw new Error(`${V.kind}: plaintext app key in raw storage`);
  const out = path.join(FIX, V.kind);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "export-programari-oncologie.json"), exportText);
  fs.writeFileSync(path.join(out, "datafile-programari-oncologie.json"), app.vfile.data);
  writeJson(path.join(out, "profile-raw.json"), raw);
  writeJson(path.join(out, "app-visible.json"), visible);
  writeJson(path.join(out, "meta.json"), {
    kind: V.kind, sourceHtml: path.relative(root, V.html), sourceSha256: sha(V.html), password: V.encrypted ? TEST_PASSWORD : null,
    recoveryCode, createdAt: "2026-12-04T09:00:00+02:00 (frozen clock)", appointments: nAppts,
    exportEnvelope: exportText.slice(0, 20), datafileEnvelope: app.vfile.data.slice(0, 20),
    rawKeys: Object.keys(raw.ls).sort(), idbSnapshots: raw.snaps.length,
  });
  if (app.errors.length) throw new Error(`${V.kind} page errors:\n` + app.errors.join("\n"));
  console.log(V.kind, "appts", nAppts, "export", exportText.slice(0, 16), "datafile", app.vfile.data.slice(0, 16), "raw keys", Object.keys(raw.ls).length, "snaps", raw.snaps.length);
  await app.close();
}

// Legacy formats derived from the original version export: a bare array, and old labels without pid.
const plainExport = JSON.parse(fs.readFileSync(path.join(FIX, "original/export-programari-oncologie.json"), "utf8"));
fs.mkdirSync(path.join(FIX, "legacy"), { recursive: true });
fs.writeFileSync(path.join(FIX, "legacy/bare-array.json"), JSON.stringify(plainExport.A, null, 1));
// Appointments as written by older versions: no pid, old free-text protocol labels, no upd stamps.
const old = plainExport.A.slice(0, 6).map((a) => {
  const { pid, upd, ...rest } = a;
  return { ...rest, prot: a.prot ? a.prot.replace(/ \[.*$/, "") : "FOLFOX" };
});
fs.writeFileSync(path.join(FIX, "legacy/old-labels-no-pid.json"), JSON.stringify({ v: 1, cap: 2, A: old }, null, 1));
console.log("done");
