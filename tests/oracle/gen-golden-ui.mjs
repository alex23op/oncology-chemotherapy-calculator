// End-to-end goldens from the oracle UI: dose step, generated sheet, Word export,
// and the records written to storage. Also cross-checks that the dose values the UI
// computes are identical to the engine goldens (proves the harness copy is faithful).
//   node tests/oracle/gen-golden-ui.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { openApp, vault, writeJson } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const HARNESS = path.join(dir, ".cache/harness.html");
const OUT = path.join(root, "tests/golden/ui");
const patients = Object.fromEntries(
  JSON.parse(fs.readFileSync(path.join(root, "tests/golden/inputs/patients.json"), "utf8")).map((p) => [p.id, p]),
);
const CNP = {P01: "2690304400014", P02: "1960515400012", P03: "2510101400017", P04: "1760202400015", P05: "1480303400019", P06: "2460404400010", P07: "2660505400011", P09: "2560606400011"};

const CASES = [
  { id: "U01", patient: "P02-std-m", regimen: "gi-colorectal-003", pev: { meds: ["Ondansetron", "Dexametazonă"], solvent: "Ser fiziologic 0.9% 100ml" } },
  { id: "U02", patient: "P01-std-f", regimen: "carboplatin-paclitaxel-met" },
  { id: "U03", patient: "P06-crcl20", regimen: "00280a" },
  { id: "U04", patient: "P07-no-creat", regimen: "carboplatin-paclitaxel-met", expectNoSheet: true },
  { id: "U05", patient: "P04-obese", regimen: "ac-t-neoadj" },
  { id: "U06", patient: "P05-crcl40", regimen: "gi-colorectal-009" },
  { id: "U07", patient: "P01-std-f", regimen: "docetaxel-met", choose: 1, scenario: "c1-opt1" },
  { id: "U08", patient: "P02-std-m", regimen: "breast-tcph-adj", cycle: 2, choose: 1, scenario: "c2-opt1" },
  { id: "U09", patient: "P09-crcl55", regimen: "breast-ribociclib-ai-adj" },
  { id: "U10", patient: "P03-small-old", regimen: "nccn-sclc-lim-001", choose: 1, scenario: "c1-opt1" },
  // Over-limit final dose: the confirm dialog is declined -> no sheet.
  { id: "U11", patient: "P04-obese", regimen: "ac-t-neoadj", declineConfirm: true, expectNoSheet: true },
];

async function docxText(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const xml = await zip.file("word/document.xml").async("string");
  return xml
    .split(/<\/w:p>/)
    .map((p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""))
    .map((s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    .filter((s) => s.trim() !== "");
}

const summary = [];
for (const c of CASES.filter((x) => !process.env.ONLY || process.env.ONLY.split(",").includes(x.id))) {
  console.log("case", c.id);
  const pt = patients[c.patient];
  const engine = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/engine", `${c.patient}.json`), "utf8"));
  const app = await openApp(HARNESS, { onDialog: (d) => (c.declineConfirm && d.type() === "confirm" ? false : true) });
  const pg = app.page;
  await pg.setViewportSize({ width: 1300, height: 1800 });
  await vault(pg);
  const cycle = c.cycle || 1;
  const cnp = CNP[c.patient.slice(0, 3)];
  const seed = await pg.evaluate(({ pt, rid, cycle, cnp, choose }) => {
    const O = window.__oracle;
    const reg = O.Ln.flatMap((g) => g.regimens).find((r) => r.id === rid);
    const has = (v) => v !== null && v !== undefined && v !== "";
    const bsa = O.bsa(pt.weight, pt.height, "kg", "cm");
    const crcl = has(pt.creatinine) ? O.crcl(pt.age, pt.weight, pt.creatinine, pt.sex, "kg", "mg/dL") : 0;
    const eff = pt.bsaCap ? Math.min(bsa, 2) : bsa;
    const [last, ...rest] = ["Pacient", "Test" + rid.replace(/[^a-z0-9]/gi, "").slice(0, 6)];
    const pd = {
      firstName: rest.join(" ") || "Test", lastName: last, fullName: last + " " + (rest.join(" ") || "Test"), cnp, foNumber: "F-" + rid,
      weight: String(pt.weight), height: String(pt.height), age: String(pt.age), sex: pt.sex,
      creatinine: has(pt.creatinine) ? String(pt.creatinine) : "", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL",
      cycleNumber: cycle, treatmentDate: "2026-12-04", bsa, creatinineClearance: crcl, effectiveBsa: eff, bsaCapEnabled: !!pt.bsaCap,
    };
    const st = { patientData: pd, regimenData: { selectedRegimen: reg }, isSessionComplete: false, lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString() };
    if (choose !== undefined) {
      const choices = {};
      O.drugs(reg, eff, pt.weight, pt.age, crcl, {}, cycle).forEach((G, i) => { if (G.choiceSpec) choices[`${rid}|${i}`] = G.choiceSpec.options[choose].value; });
      st.doseWork = { key: `${O.__ocWho(pd)}|${rid}|${cycle}`, inputsKey: "seed", choices, saved: null };
    }
    localStorage.setItem("clinical-treatment-data", JSON.stringify(st));
    return { pd, choices: st.doseWork ? st.doseWork.choices : {} };
  }, { pt, rid: c.regimen, cycle, cnp, choose: c.choose });
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(800);
  await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(600);
  if (c.pev) {
    await pg.getByText("Îngrijiri suportive").first().click();
    await pg.waitForTimeout(800);
    await pg.getByText("Adaugă PEV nou").first().click();
    await pg.waitForTimeout(400);
    await pg.getByText("Fără solvent").first().click();
    await pg.getByRole("option", { name: c.pev.solvent }).click();
    await pg.getByText("Selectează medicamente pentru acest PEV...").click();
    for (const m of c.pev.meds) {
      await pg.getByPlaceholder("Caută medicament...").fill(m);
      await pg.waitForTimeout(200);
      await pg.getByText(m, { exact: true }).last().click();
    }
    await pg.keyboard.press("Escape");
    await pg.getByTestId("save-support").click();
    await pg.waitForTimeout(500);
  }
  await pg.getByText("Calcul doze").first().click();
  await pg.waitForTimeout(1200);
  const doseScreen = await pg.innerText("main");
  await pg.getByText("Salvează dozele").last().click();
  await pg.waitForTimeout(600);
  const afterSave = await pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data")));
  const saved = (afterSave.doseWork && afterSave.doseWork.saved) || [];

  // Fidelity: UI-computed doses must equal the engine golden for the same scenario.
  const scen = c.scenario || (cycle === 1 ? "c1-none" : "c2-none");
  const eng = engine.cases.find((x) => x.regimen === c.regimen && x.scenario === scen);
  if (!eng) throw new Error(`${c.id}: no engine case ${scen}`);
  const fields = ["calculatedDose", "finalDose", "pendingChoice", "adjustments", "doseAlert", "originalDosage", "selectedVolume", "selectedSolventType"];
  const mism = [];
  if (saved.length !== eng.drugs.length) mism.push(`count ${saved.length} vs ${eng.drugs.length}`);
  saved.forEach((G, i) => {
    for (const f of fields) {
      const a = JSON.stringify(G[f] ?? null), b = JSON.stringify(eng.drugs[i] ? eng.drugs[i][f] ?? null : null);
      if (a !== b) mism.push(`${G.drug.name}.${f}: ui=${a} engine=${b}`);
    }
  });
  if (mism.length) throw new Error(`${c.id} UI vs engine mismatch:\n` + mism.join("\n"));

  const genBtn = pg.getByText("Generează fișa tratament").last();
  const generateEnabled = await genBtn.isEnabled();
  if (!generateEnabled && !c.expectNoSheet) {
    fs.writeFileSync("/tmp/ui-debug-" + c.id + ".txt", await pg.innerText("main"));
    throw new Error(`${c.id}: generate button disabled (see /tmp/ui-debug-${c.id}.txt)`);
  }
  if (generateEnabled) {
    await genBtn.click();
    await pg.waitForTimeout(2000);
  }
  const toasts = await pg.evaluate(() => [...document.querySelectorAll("[data-sonner-toast]")].map((t) => t.innerText.trim()));
  const onReview = await pg.getByText("Exportă DOCX").isVisible().catch(() => false);
  const sheetText = !onReview ? null : await pg.evaluate(() => {
    const h = [...document.body.querySelectorAll("*")].find((e) => !/^(SCRIPT|STYLE|TEMPLATE|IFRAME)$/.test(e.tagName) && e.childElementCount === 0 && e.getClientRects().length > 0 && /FIȘĂ DE TRATAMENT CHIMIOTERAPIC/i.test(e.innerText || ""));
    if (!h) return null;
    let n = h;
    while (n && n !== document.body && !/Aplicația nu verifică/.test(n.innerText || "")) n = n.parentElement;
    return n && n !== document.body ? n.innerText : null;
  });
  let docx = null;
  if (process.env.DEBUG) fs.writeFileSync("/tmp/ui-after-" + c.id + ".txt", await pg.innerText("body"));
  if (sheetText) {
    const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
    const file = await dl.path();
    docx = { suggestedFilename: dl.suggestedFilename(), paragraphs: await docxText(file) };
  }
  if (!!sheetText === !!c.expectNoSheet) throw new Error(`${c.id}: sheet generated=${!!sheetText}, expected ${!c.expectNoSheet}`);
  const store = await pg.evaluate(() => {
    const j = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return localStorage.getItem(k); } };
    return { sheets: j("onco_sheets_v1"), patients: j("onco_patients_v1"), appts: j("onco_programator_v1"), hist: j("onco_programator_v1_hist"), form: j("clinical-treatment-data") };
  });
  if (app.errors.length) throw new Error(`${c.id} page errors:\n` + app.errors.join("\n"));
  writeJson(path.join(OUT, `${c.id}.json`), { case: c, seed, generateEnabled, dialogs: app.dialogs, doseScreen, savedDoses: saved, toasts, sheetText, docx, storage: store });
  summary.push(`${c.id} ${c.regimen} ${c.patient}: ${saved.length} drugs match engine; generate=${generateEnabled}; sheet=${!!sheetText}; docx=${docx ? docx.paragraphs.length + " paragraphs" : "-"}`);
  await app.close();
}
console.log(summary.join("\n"));
