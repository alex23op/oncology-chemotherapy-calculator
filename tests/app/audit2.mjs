// Auditul 2 (23.12.2026), în interfață: câte un test pentru fiecare problemă găsită.
//   node tests/app/audit2.mjs [dist-single/oncologie.html] [NUME1,NUME2]
import fs from "node:fs";
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  const d = typeof detail === "string" ? detail : JSON.stringify(detail);
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && d ? "\n      " + d.slice(0, 900) : ""}`);
}
const A_KEY = "onco_programator_v1", S_KEY = "onco_sheets_v1", P_KEY = "onco_patients_v1";
const GEN = "Generează fișa tratament";
const BREAST = 0;
const CNP_A = "1960515400004", CNP_B = "2960515400006";
const ls = (pg, k) => pg.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), k);
const put = async (pg, o) => {
  await pg.evaluate((o) => Object.entries(o).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), o);
  await pg.evaluate(() => window.__ocVault.flush());
};
const form = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data") || "{}"));
const wait = (pg, ms) => pg.waitForTimeout(ms);
const step = async (pg, label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await wait(pg, 500);
};
async function fillPatient(pg) {
  const P = { lastName: "Popescu", firstName: "Ion", cnp: CNP_A, foNumber: "FO-1", weight: "80", height: "178", age: "60", creatinine: "1" };
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  await wait(pg, 600);
}
async function chooseRegimen(pg, cancerIdx, name) {
  await step(pg, "2.");
  await pg.locator("main .border.rounded-lg.p-4").nth(cancerIdx).locator("button").first().click();
  await wait(pg, 500);
  await pg.locator(`xpath=//h4[normalize-space(text())="${name}"]/ancestor::div[contains(@class,"p-3")][1]//button[normalize-space()="Calculează dozele"]`).first().click();
  await wait(pg, 800);
}
/** Pacient nou, schema, (varianta), generarea; întoarce textul fișei. */
async function sheetFor(pg, id, cycle, pick, weight) {
  await fillPatient(pg);
  if (weight) await pg.fill("#weight", weight);
  await wait(pg, 600);
  await go(pg, "#/?regimen=" + id);
  if (cycle) { await step(pg, "5."); await pg.fill("#cycle-number", String(cycle)); await wait(pg, 600); }
  await step(pg, "4.");
  if (typeof pick === "string") { await pg.locator("main").getByRole("button", { name: new RegExp(pick) }).first().click(); await wait(pg, 300); }
  else if (pick) { await pg.locator("main").getByText(pick).first().click(); await wait(pg, 300); }
  await generate(pg);
  await step(pg, "6.");
  return pg.locator("#protocol-print").innerText();
}
async function generate(pg) {
  await step(pg, "4.");
  await pg.getByRole("button", { name: GEN }).click();
  await wait(pg, 1500);
}
async function volumeOnSheet(app, id, re) {
  const pg = app.page;
  await fillPatient(pg);
  await go(pg, `#/?regimen=${id}`);
  await generate(pg);
  await step(pg, "6.");
  const t = await pg.locator("#protocol-print").innerText();
  check(`volumul pe fișă: ${id}`, re.test(t), t.slice(500, 1600));
}
async function reduceFirst(pg, pct) {
  await step(pg, "4.");
  await pg.getByRole("button", { name: "Editează" }).first().click();
  await pg.getByLabel(/Introduceți procentul de reducere pentru/).first().fill(String(pct));
  await pg.getByRole("button", { name: "Salvează", exact: true }).first().click();
  await wait(pg, 500);
}
async function printSheet(pg) {
  await step(pg, "6.");
  await pg.evaluate(() => { window.print = () => {}; });
  await pg.getByRole("button", { name: /Print|Tip/ }).last().click();
  await wait(pg, 1300);
  // B-18 (02.01.2027): sesiunea se încheie numai după „Da, s-a tipărit”
  await pg.getByTestId("printed-yes").click();
  await wait(pg, 800);
}
async function pick(pg, name) {
  if (!(await pg.locator('[data-testid="patient-search-input"]').isVisible())) await step(pg, "1.");
  await pg.fill('[data-testid="patient-search-input"]', name);
  await wait(pg, 400);
  await pg.getByTestId("patient-result").first().click();
  await wait(pg, 500);
}
const newSheet = async (pg) => {
  await pg.getByTestId("new-sheet").click();
  await pg.getByTestId("new-sheet-ok").click();
  await wait(pg, 800);
};
const go = async (pg, hash) => {
  await pg.evaluate((h) => { location.hash = h; }, hash);
  await wait(pg, 1300);
};
const card = async (pg, f, d, cod) => {
  await day(pg, f, d);
  await f.locator("#sc .ev", { hasText: cod }).first().click();
  await wait(pg, 250);
};
const visible = async (pg, id) => (await pg.getByTestId(id).count()) > 0;
const sched = async (pg) => {
  await go(pg, "#/programari");
  const h = await pg.waitForSelector("iframe");
  const f = await h.contentFrame();
  await f.waitForSelector("#add", { state: "attached" });
  return f;
};
const day = async (pg, f, d) => {
  await f.fill("#gd", d);
  await f.dispatchEvent("#gd", "change");
  await wait(pg, 250);
};
const MARIA = { id: CNP_B, firstName: "Maria", lastName: "Ionescu", cnp: CNP_B, foNumber: "FO-9", sex: "female", age: "30", weight: "55", weightUnit: "kg", height: "160", heightUnit: "cm", creatinine: "0.8", creatinineUnit: "mg/dL", bsaCapEnabled: false, lastRegimenId: "gi-colorectal-folfoxiri", lastRegimenName: "FOLFOXIRI", lastCycle: 2, savedAt: 1 };
const ap = (o) => ({ cod: "Popescu Ion", tip: "Cură", dur: 120, da: "2026-12-04", ti: "08:00", st: "programat", loc: 1, trat: "Chimioterapie", prot: "AC", cn: 1, an: [], nt: "", mo: "", v: 1, upd: 1, ...o });
/** Fișa generată acum devine o cură efectuată la data dată. */
const makeDone = async (pg, dates) => {
  const S = await ls(pg, S_KEY);
  const s = S.at(-1);
  await put(pg, {
    [S_KEY]: dates.map((d, i) => ({ ...s, id: "s" + (i + 1), cycle: i + 1, treatmentDate: d, apptId: "d" + (i + 1), savedAt: s.savedAt - 1e6 + i })),
    [A_KEY]: dates.map((d, i) => ap({ id: "d" + (i + 1), da: d, st: "efectuat", cn: i + 1, prot: s.regimenName, pid: s.regimenId })),
  });
  return s;
};
const brief = async (pg) => (await ls(pg, S_KEY)).map((s) => [s.fullName, s.cycle, s.treatmentDate, s.apptId || null]);

const checks = {
  async NEXTPAT(app) { // grava 1
    const pg = app.page;
    await put(pg, { [P_KEY]: [MARIA] });
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "3.");
    await pg.locator("main button:visible").filter({ hasText: /^Adaugă PEV nou$/ }).first().click();
    await wait(pg, 400);
    await pg.locator("main textarea:visible, main input[placeholder^='Opțional']:visible").first().fill("NOTA LUI A");
    await wait(pg, 500);
    await reduceFirst(pg, 20);
    await generate(pg);
    await pick(pg, "Ionescu");
    await pg.getByTestId("confirm-patient-ok").click();
    await wait(pg, 1200);
    const g = await form(pg);
    check("NEXTPAT: din căutare, schema pacientei alese", g.regimenData?.selectedRegimen?.name === "FOLFOXIRI", g.regimenData?.selectedRegimen?.name);
    check("NEXTPAT: PEV-ul pacientului dinainte a dispărut", !JSON.stringify(g).includes("NOTA LUI A"));
    await generate(pg);
    await step(pg, "6.");
    const t = await pg.locator("#protocol-print").innerText();
    check("NEXTPAT: fișa e a pacientei, fără datele lui A", /Ionescu/.test(t) && !/NOTA LUI A|Popescu/.test(t), t);
  },
  async OTHERCNP(app) { // grava 1, tastat peste
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await step(pg, "1.");
    await pg.fill("#lastName", "Ionescu");
    await pg.fill("#firstName", "Maria");
    await pg.fill("#cnp", CNP_B);
    await wait(pg, 500);
    check("OTHERCNP: întreabă la alt CNP", await visible(pg, "other-patient"));
    await pg.getByTestId("other-patient-new").click();
    await wait(pg, 900);
    const p = await form(pg);
    check("OTHERCNP: pacient nou: numele rămâne, greutatea și schema nu", p.patientData?.fullName === "Ionescu Maria" && p.patientData?.sex === "female" && !p.patientData?.weight && !p.regimenData?.selectedRegimen, p.patientData);
    check("OTHERCNP: nu mai întreabă", !(await visible(pg, "other-patient")));
  },
  async OTHERNAME(app) { // grava 1, alt nume după tipărire, fără CNP schimbat
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await printSheet(pg);
    await step(pg, "1.");
    await pg.fill("#lastName", "Ionescu");
    await pg.locator("#lastName").blur();
    await wait(pg, 400);
    check("OTHERNAME: întreabă la alt nume, după tipărire", await visible(pg, "other-patient"));
    await pg.getByTestId("other-patient-same").click();
    await wait(pg, 400);
    check("OTHERNAME: „același pacient” păstrează datele", (await pg.inputValue("#weight")) === "80");
  },
  async LINKOTHER(app) { // grava 2
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await put(pg, { [A_KEY]: [...(await ls(pg, A_KEY)), ap({ id: "b3", cod: "Ionescu Maria", da: "2026-12-07", ti: "10:00", loc: 2, prot: "FOLFOXIRI", cn: 3, pid: "gi-colorectal-folfoxiri" })], [P_KEY]: [...(await ls(pg, P_KEY)), MARIA] });
    await go(pg, "#/programari");
    await go(pg, "#/?regimen=gi-colorectal-folfoxiri&appt=b3&cycle=3");
    const f = await form(pg);
    check("LINKOTHER: formular curat, cu ciclul și data programării", !f.patientData?.fullName && f.patientData?.cycleNumber === 3 && f.patientData?.treatmentDate === "2026-12-07", f.patientData);
    check("LINKOTHER: nicio fișă a lui A la programarea lui B", (await ls(pg, S_KEY)).every((s) => s.apptId !== "b3"));
    await pick(pg, "Ionescu");
    await pg.getByTestId("confirm-patient-ok").click();
    await wait(pg, 1200);
    await generate(pg);
    const s = (await ls(pg, S_KEY)).find((x) => x.apptId === "b3");
    check("LINKOTHER: fișa lui B e legată, la ciclul 3 și data programării", s?.fullName === "Ionescu Maria" && s?.cycle === 3 && s?.treatmentDate === "2026-12-07", await brief(pg));
  },
  async LINKUNFINISHED(app) {
    const pg = app.page;
    await fillPatient(pg);
    await put(pg, { [A_KEY]: [ap({ id: "b3", cod: "Ionescu Maria", cn: 3, pid: "gi-colorectal-folfoxiri" })] });
    await go(pg, "#/?regimen=gi-colorectal-folfoxiri&appt=b3&cycle=3");
    check("LINKUNFINISHED: formularul început nu se golește fără întrebare", (await visible(pg, "link-conflict")) && (await form(pg)).patientData?.weight === "80");
    await pg.getByTestId("link-conflict-stay").click();
    await wait(pg, 700);
    const f = await form(pg);
    check("LINKUNFINISHED: „rămân” păstrează pacientul și ciclul lui", f.patientData?.fullName === "Popescu Ion" && f.patientData?.cycleNumber !== 3 && !f.regimenData?.selectedRegimen, f.patientData);
  },
  async REOPEN(app) { // cura redeschisă din programarea ei rămâne la ciclul ei
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    const s = (await ls(pg, S_KEY)).at(-1);
    await put(pg, { [A_KEY]: [ap({ id: "a1", cn: 1, pid: s.regimenId, prot: s.regimenName })] });
    await newSheet(pg);
    await go(pg, `#/?regimen=${s.regimenId}&appt=a1&cycle=1`);
    await pick(pg, "Popescu");
    await pg.getByTestId("confirm-patient-ok").click();
    await wait(pg, 1200);
    check("REOPEN: ciclul din programare, nu următorul", (await form(pg)).patientData?.cycleNumber === 1, (await form(pg)).patientData?.cycleNumber);
  },
  async CYCLE12(app) { // grava 3
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await makeDone(pg, ["2026-11-30"]);
    await newSheet(pg);
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "5.");
    await pg.fill("#cycle-number", "2");
    await wait(pg, 600);
    await generate(pg);
    await step(pg, "5.");
    await pg.locator("#cycle-number").press("Control+A");
    await pg.locator("#cycle-number").pressSequentially("12", { delay: 60 });
    await wait(pg, 1000);
    const b = await brief(pg);
    check("CYCLE12: „12” nu atinge fișa efectuată a ciclului 1", b.length === 2 && b.some((x) => x[1] === 1 && x[2] === "2026-11-30") && b.some((x) => x[1] === 12), b);
  },
  async DONEOVER(app) { // grava 3: întrebare înainte de a înlocui o cură efectuată
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await makeDone(pg, ["2026-12-03"]);
    await newSheet(pg);
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    app.answer = false;
    const n = app.dialogs.length;
    await generate(pg);
    check("DONEOVER: avertizează", /efectuat/.test(app.dialogs.slice(n).map((d) => d.message).join()), app.dialogs);
    check("DONEOVER: la „Anulează” fișa efectuată rămâne", JSON.stringify(await brief(pg)) === JSON.stringify([["Popescu Ion", 1, "2026-12-03", "d1"]]), await brief(pg));
    app.answer = true;
    await generate(pg);
    const b = await brief(pg);
    check("DONEOVER: medicul poate înlocui; fișa păstrează programarea", b.length === 1 && b[0][2] === "2026-12-04" && b[0][3] === "d1", b);
  },
  async RECHALLENGE(app) { // grava 4
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "AC-T");
    await generate(pg);
    await makeDone(pg, ["2026-03-02", "2026-03-23", "2026-04-14"]);
    await newSheet(pg);
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "AC-T");
    await step(pg, "4.");
    const cum = async () => (await pg.locator("main").innerText()).split("\n").find((l) => /Doxorubicin.*(efectuat|planificat)/.test(l)) || "";
    check("RECHALLENGE: 180 efectuat + 60 planificat", /180 efectuat \+ 60 planificat = 240/.test(await cum()), await cum());
    await generate(pg);
    check("RECHALLENGE: fișele vechi rămân toate", (await brief(pg)).length === 4, await brief(pg));
    // fără premedicație, aplicația întreabă mereu (B-10, 01.01.2027)
    check("RECHALLENGE: fără întrebare inutilă", app.dialogs.every((d) => /^Nu e aleasă nicio premedicație/.test(d.message)), app.dialogs);
    await step(pg, "4.");
    check("RECHALLENGE: totalul e același după generare", /= 240/.test(await cum()), await cum());
  },
  async BADCNP(app) { // verificarea independentă: alt pacient cu CNP greșit la o cifră
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await step(pg, "1.");
    await pg.fill("#lastName", "Ionescu");
    await pg.fill("#cnp", "2960515400007");
    await wait(pg, 600);
    check("BADCNP: întreabă și la un CNP invalid", await visible(pg, "other-patient"));
    await pg.getByTestId("other-patient-same").click();
    await generate(pg);
    check("BADCNP: fișa primului pacient rămâne", (await brief(pg)).some((x) => x[0] === "Popescu Ion"), await brief(pg));
  },
  async BYPASS(app) { // CNP incomplet, ocol prin Programări, CNP completat
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "1.");
    await pg.fill("#lastName", "Ionescu");
    await pg.fill("#cnp", "29605154000");
    await wait(pg, 700);
    await go(pg, "#/programari");
    await go(pg, "#/");
    await pg.fill("#cnp", CNP_B);
    await wait(pg, 600);
    check("BYPASS: întrebarea apare și după ocolul prin Programări", await visible(pg, "other-patient"));
  },
  async MOVEDONE(app) { // C1 deschis din programare, tipărit, efectuat; apoi ciclul 2
    const pg = app.page;
    const AC = "Dose-Dense AC-T";
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, AC);
    await generate(pg);
    const s = (await ls(pg, S_KEY)).at(-1);
    await newSheet(pg);
    await put(pg, { [S_KEY]: [], [A_KEY]: [ap({ id: "a1", pid: s.regimenId, prot: s.regimenName })] });
    await go(pg, "#/programari");
    await go(pg, `#/?regimen=${s.regimenId}&appt=a1&cycle=1`);
    await fillPatient(pg);
    await generate(pg);
    await go(pg, "#/programari");
    await put(pg, { [A_KEY]: (await ls(pg, A_KEY)).map((a) => (a.id === "a1" ? { ...a, st: "efectuat" } : a)) });
    await go(pg, "#/");
    await step(pg, "5.");
    await pg.fill("#cycle-number", "2");
    await wait(pg, 900);
    await generate(pg);
    const b = await brief(pg);
    check("MOVEDONE: fișa C1 efectuată rămâne, C2 se adaugă nelegată", b.length === 2 && b.some((x) => x[1] === 1 && x[3] === "a1") && b.some((x) => x[1] === 2 && x[3] !== "a1"), b);
    await step(pg, "4.");
    const t = await pg.getByTestId("cumulative-notice").innerText();
    check("MOVEDONE: 60 efectuat + 60 planificat", /60 efectuat \+ 60 planificat = 120/.test(t), t);
    check("MOVEDONE: fără întrebare falsă", !app.dialogs.some((d) => /efectuat/.test(d.message)), app.dialogs);
  },
  async DAYSDONE(app) { // fișele și vizitele zilelor 8/15 ale curei începute rămân la trecerea la ciclul următor
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=" + (await pg.evaluate(() => "paclitaxel-weekly-met")));
    await generate(pg);
    const v = (l) => l.filter((a) => a.zi > 1).map((a) => [a.id, a.cn, a.zi, a.da]);
    const s0 = (await ls(pg, S_KEY)).map((s) => [s.id, s.cycle, s.day || 1]);
    const v0 = v(await ls(pg, A_KEY));
    const s = (await ls(pg, S_KEY)).find((x) => !(x.day > 1));
    await put(pg, { [A_KEY]: [...(await ls(pg, A_KEY)), ap({ id: "d1", pid: s.regimenId, prot: s.regimenName, st: "efectuat", loc: 3 })] });
    await step(pg, "5.");
    await pg.fill("#cycle-number", "2");
    await wait(pg, 900);
    await generate(pg);
    const S = await ls(pg, S_KEY), V = v(await ls(pg, A_KEY));
    check("DAYSDONE: fișele ciclului 1 (zilele 1, 8, 15) rămân", s0.length === 3 && s0.every(([id, c]) => S.some((x) => x.id === id && x.cycle === c)) && S.length === 6, [s0, S.map((x) => [x.id, x.cycle, x.day])]);
    check("DAYSDONE: vizitele ciclului 1 rămân", v0.length === 2 && v0.every((a) => V.some((b) => JSON.stringify(a) === JSON.stringify(b))), [v0, V]);
    check("DAYSDONE: propunerea ciclului 2 rămâne", (await ls(pg, A_KEY)).some((a) => a.cn === 2 && !(a.zi > 1)), await ls(pg, A_KEY));
  },
  async FIXCNP(app) { // CNP greșit, corectat: programarea ia fișa nouă
    const pg = app.page;
    await put(pg, { [A_KEY]: [ap({ id: "a1", pid: "tc-adj", prot: "TC" })] });
    await go(pg, "#/?regimen=tc-adj&appt=a1&cycle=1");
    await fillPatient(pg);
    await step(pg, "1.");
    await pg.fill("#cnp", "1960515400005");
    await wait(pg, 500);
    await generate(pg);
    await step(pg, "1.");
    await pg.fill("#cnp", CNP_A);
    await pg.fill("#weight", "60");
    await wait(pg, 700);
    await generate(pg);
    const S = await ls(pg, S_KEY);
    check("FIXCNP: o singură fișă, cu CNP-ul corect, legată", S.length === 1 && S[0].cnp === CNP_A && S[0].apptId === "a1" && +S[0].drugs[0].dose < 140, S.map((x) => [x.cnp, x.apptId, x.drugs[0].dose]));
  },
  async REOPEN2(app) { // aceeași programare, deschisă a doua oară
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    const s = (await ls(pg, S_KEY)).at(-1);
    await newSheet(pg);
    await put(pg, { [S_KEY]: [], [A_KEY]: [ap({ id: "a3", da: "2026-12-07", cn: 3, pid: s.regimenId, prot: s.regimenName })] });
    const open = async () => {
      const f = await sched(pg);
      await card(pg, f, "2026-12-07", "Popescu");
      await f.locator('button[data-a="calc"]').first().click();
      await wait(pg, 1200);
    };
    await open();
    await newSheet(pg);
    await open();
    await fillPatient(pg);
    await generate(pg);
    check("REOPEN2: ciclul, data și legătura programării", JSON.stringify(await brief(pg)) === JSON.stringify([["Popescu Ion", 3, "2026-12-07", "a3"]]), await brief(pg));
  },
  async HOMONYM(app) {
    const pg = app.page;
    await put(pg, { [P_KEY]: [{ ...MARIA, id: "1850101400003", cnp: "1850101400003", firstName: "Ion", lastName: "Popescu", sex: "male" }], [A_KEY]: [ap({ id: "h1", cn: 2, pid: "ac-t-neoadj" })] });
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await go(pg, "#/programari");
    await go(pg, "#/?regimen=ac-t-neoadj&appt=h1&cycle=2");
    const p = (await form(pg)).patientData;
    check("HOMONYM: la omonimi, formularul pornește gol", !p?.cnp && !p?.weight, p);
  },
  async LOCK(app) { // propunerea debifată nu reapare după reîncărcare
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "4.");
    await pg.getByTestId("add-to-scheduler").first().click();
    await generate(pg);
    await wait(pg, 900);
    await pg.reload();
    await vault(pg);
    await wait(pg, 1000);
    await pg.getByRole("button", { name: "Reia datele" }).click();
    await wait(pg, 1200);
    check("LOCK: propunerea debifată nu reapare", (await ls(pg, A_KEY)).length === 0, await ls(pg, A_KEY));
    await step(pg, "6.");
    check("LOCK: fișa e la loc", /Popescu/.test(await pg.locator("#protocol-print").innerText()));
  },
  async PASTE(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Editează" }).first().click();
    const f = pg.getByLabel(/Introduceți doza finală pentru/).last();
    await f.fill("1.234,5");
    await wait(pg, 200);
    check("PASTE: „1.234,5” = 1234,5", Number(await f.inputValue()) === 1234.5, await f.inputValue());
  },
  async COMMA(app) { // grava 5
    const pg = app.page;
    await fillPatient(pg);
    for (const [id, v] of [["weight", "72,5"], ["creatinine", "0,85"]]) {
      await pg.fill("#" + id, "");
      await pg.locator("#" + id).pressSequentially(v, { delay: 30 });
    }
    await wait(pg, 700);
    const p = (await form(pg)).patientData;
    check("COMMA: 72,5 kg și 0,85 mg/dL", p.weight === "72.5" && p.creatinine === "0.85", p);
    await pg.fill("#creatinine", "12");
    await wait(pg, 500);
    const al = (await pg.locator("main [role=alert]").allInnerTexts()).join(" ");
    check("COMMA: avertisment la creatinină 12", /renală/i.test(al), al);
  },
  async NAMES(app) {
    const pg = app.page;
    await pg.locator("#lastName").pressSequentially("Popescu Ionescu", { delay: 20 });
    await pg.locator("#firstName").pressSequentially("Ana Maria", { delay: 20 });
    await pg.locator("#foNumber").pressSequentially("FO 12", { delay: 20 });
    await pg.locator("#foNumber").blur();
    await wait(pg, 700);
    const p = (await form(pg)).patientData;
    check("NAMES: spațiu în nume și în F.O.", p.lastName === "Popescu Ionescu" && p.firstName === "Ana Maria" && p.foNumber === "FO 12", p);
  },
  async OFFDAYS(app) { // ziua 2 în weekend: avertisment la pasul 5 (04.12.2026 e vineri)
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=nccn-sclc-lim-001");
    await step(pg, "5.");
    const t = await pg.getByTestId("off-days").innerText();
    check("OFFDAYS: zilele 2 și 3, cu data și medicamentul", /Ziua 2: 05\.12\.2026 \(sâmbătă\) – Etopozid/.test(t) && /Ziua 3: 06\.12\.2026 \(duminică\)/.test(t), t);
    await wait(pg, 1000); // formularul se salvează cu întârziere
    check("OFFDAYS: data ciclului următor rămâne cea teoretică (21 de zile)", (await form(pg)).patientData?.nextCycleDate === "2026-12-25", (await form(pg)).patientData?.nextCycleDate);
  },
  async SELPER(app) { // selpercatinib sub 50 kg: 120 mg sugerat
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#weight", "48");
    await wait(pg, 600);
    await go(pg, "#/?regimen=gi-colorectal-044");
    await step(pg, "4.");
    const t = await pg.getByTestId("dose-notice-0").innerText();
    check("SELPER: avertisment cu doza sugerată", /48 kg \(sub 50 kg\).*160 mg pe priză/.test(t) && /Doza sugerată: 120 mg de două ori pe zi/.test(t), t);
    app.answer = false;
    await pg.getByRole("button", { name: GEN }).click();
    await wait(pg, 600);
    check("SELPER: la 160 mg cere confirmare", app.dialogs.some((d) => /Selpercatinib/.test(d.message)), app.dialogs);
  },
  async DECIZII(app) { // foaia „Decizii”, 26.12.2026: pe ecran și pe fișă
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=nccn-ovarian-001");
    await step(pg, "4.");
    let t = await pg.locator("main").innerText();
    check("DECIZII: ovar, ciclul 1: bevacizumab neprevăzut, dar poate fi activat", /Schema nu îl prevede în ciclul 1/.test(t), t.slice(-1200));
    await generate(pg);
    await step(pg, "6.");
    t = await pg.locator("#protocol-print").innerText();
    check("DECIZII: fișa ciclului 1 nu are bevacizumab", /Paclitaxel/.test(t) && !/^.*Bevacizumab\s.*mg/m.test(t), t);
    await newSheet(pg);
    await fillPatient(pg);
    await go(pg, "#/?regimen=gyn-gtn-emaco-cns");
    await generate(pg);
    await step(pg, "6.");
    t = await pg.locator("#protocol-print").innerText();
    check("DECIZII: EMA-CO cerebral: 24 de ore și acid folinic la 8 ore × 9 doze", /Perfuzie de 24 de ore/.test(t) && /La 8 ore × 9 doze, începând la 32 h/.test(t), t);
  },
  async MTXDAYS(app) { // vizitele zilelor 3, 5, 7 rămân la 48 de ore, și în weekend (04.12.2026 e vineri)
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=gyn-gtn-mtx-1mgkg");
    await generate(pg);
    const v = (await ls(pg, A_KEY)).filter((a) => a.zi > 1).map((a) => [a.zi, a.da]).sort();
    check("MTXDAYS: 06.12, 08.12, 10.12", JSON.stringify(v) === JSON.stringify([[3, "2026-12-06"], [5, "2026-12-08"], [7, "2026-12-10"]]), v);
    await step(pg, "5.");
    check("MTXDAYS: avertisment pentru duminică", /Ziua 3: 06\.12\.2026 \(duminică\)/.test(await pg.getByTestId("off-days").innerText()));
  },
  async OLDFORM(app) { // formular salvat cu versiunea dinainte (cisplatină 60–80, ales 80): se calculează cu 75
    const pg = app.page;
    const old = JSON.parse(fs.readFileSync(new URL("./fixtures/sclc-lim-60-80.json", import.meta.url)));
    await fillPatient(pg);
    await go(pg, "#/?regimen=nccn-sclc-lim-001");
    await reduceFirst(pg, 10); // linii salvate în formular
    await wait(pg, 900);
    const saved = await pg.evaluate((old) => {
      const k = "clinical-treatment-data", f = JSON.parse(localStorage.getItem(k));
      f.regimenData.selectedRegimen = old;
      f.doseWork.choices = { [old.id + "|0"]: 80 };
      const l = f.doseWork.saved[0], r = 80 / 75;
      l.drug = { ...old.drugs[0], dosage: "80" };
      l.calculatedDose *= r; l.finalDose *= r;
      f.lastUpdated = new Date().toISOString();
      localStorage.setItem(k, JSON.stringify(f));
      return f.doseWork.saved.length;
    }, old);
    check("OLDFORM: formularul are doze salvate", saved === 2, saved);
    await pg.evaluate(() => window.__ocVault.flush());
    await pg.reload();
    await vault(pg);
    await wait(pg, 1000);
    await pg.getByRole("button", { name: "Reia datele" }).click();
    await wait(pg, 1000);
    await generate(pg);
    await step(pg, "6.");
    const txt = await pg.locator("#protocol-print").innerText();
    check("OLDFORM: fișa are 75 mg/m², nu 80", /75 mg\/m²/.test(txt) && !/\b80 mg\/m²/.test(txt), txt.slice(0, 900));
  },
  async FLOTDURVA(app) { // 27.12.2026
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=gi-gastric-flot-durvalumab");
    await generate(pg);
    const a = await ls(pg, A_KEY);
    check("FLOTDURVA: ziua 15 și ciclul 2 la 28 de zile", a.some((x) => x.zi === 15 && x.da === "2026-12-18") && a.some((x) => !(x.zi > 1) && x.cn === 2 && x.iv === 28 && x.da === "2027-01-04") /* 01.01 e liber */, a.map((x) => [x.zi, x.cn, x.da, x.iv]));
    await step(pg, "6.");
    const d1 = await pg.locator("#protocol-print").innerText();
    check("FLOTDURVA: ziua 1 cu durvalumab și FLOT", ["Durvalumab", "Docetaxel", "Oxaliplatin", "5-Fluorouracil"].every((n) => d1.includes(n)) && /1500 mg/.test(d1) && /Faza 1 din 3/.test(d1), d1.slice(0, 900));
    check("FLOTDURVA: oxaliplatina în glucoză 5%", /Oxaliplatină[\s\S]{0,160}Glucoză 5%/.test(d1), d1.slice(0, 1500));
    const s = await ls(pg, S_KEY);
    const d15 = s.find((x) => x.day === 15 || x.zi === 15 || /-?15$/.test(String(x.sheetDay ?? "")));
    check("FLOTDURVA: fișa zilei 15, fără durvalumab", !!d15 && d15.drugs.length === 4 && !JSON.stringify(d15.drugs).includes("urvalumab"), s.map((x) => [Object.keys(x).join(), x.drugs?.length]));
    check("FLOTDURVA: vizita din ziua 15, 5 ore (fără perfuzia de 24 h)", a.find((x) => x.zi === 15)?.dur === 300, a.map((x) => x.dur));
  },
  // volumele de pe fișă (27.12.2026)
  async VOLEMACO(app) { await volumeOnSheet(app, "nccn-gtn-002", /Metotrexat[\s\S]{0,60}\s300 mg\/m²[\s\S]{0,60}NaCl 0,9% 1000 mL/); },
  async VOLEMACNS(app) { await volumeOnSheet(app, "gyn-gtn-emaco-cns", /Metotrexat[\s\S]{0,200}\s1000 mg\/m²[\s\S]{0,60}NaCl 0,9% 1000 mL/); },
  async VOLTOPO(app) { await volumeOnSheet(app, "nccn-sclc-2l-001", /Topotecan[\s\S]{0,160}NaCl 0,9% 250 mL/); },
  async VOLEMAEP(app) { await volumeOnSheet(app, "nccn-gtn-003", /Metotrexat[\s\S]{0,200}NaCl 0,9% 1000 mL/); },
  async VOLIPICRC(app) {
    await volumeOnSheet(app, "gi-colorectal-033", /Ipilimumab[\s\S]{0,220}NaCl 0,9% 100 mL/);
    await step(app.page, "4.");
    check("VOLIPICRC: volumul se poate alege", (await app.page.getByTestId("dose-volume").count()) === 2);
  },
  async VOLIPI(app) {
    const pg = app.page;
    await volumeOnSheet(app, "nccn-lung-met-002", /Ipilimumab[\s\S]{0,220}NaCl 0,9% 100 mL/);
    const ipi = await pg.locator("#protocol-print").innerText();
    check("VOLIPI: carboplatina în glucoză 5%", /Carboplatină[\s\S]{0,120}Glucoză 5%/.test(ipi), ipi.slice(500, 1800));
    await step(pg, "4.");
    await pg.getByRole("combobox", { name: "Volumul de solvent pentru Ipilimumab" }).click();
    await pg.getByRole("option", { name: "50 mL", exact: true }).click();
    await generate(pg);
    await step(pg, "6.");
    const t50 = await pg.locator("#protocol-print").innerText();
    check("VOLIPI: volumul ales de medic (50 mL)", /Ipilimumab[\s\S]{0,220}NaCl 0,9% 50 mL/.test(t50), t50.slice(500, 1500));
    const last = (await ls(pg, S_KEY)).at(-1);
    check("VOLIPI: și pe fișa salvată", last?.drugs?.find((d) => d.name === "Ipilimumab")?.volume === 50, last?.drugs);
  },
  async RENALCONFIRM(app) { // 27.12.2026: contraindicația renală cere confirmare la generare
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#creatinine", "4");
    await wait(pg, 600);
    await go(pg, "#/?regimen=nccn-sclc-lim-001");
    await step(pg, "4.");
    app.answer = false;
    await pg.getByRole("button", { name: GEN }).click();
    await wait(pg, 800);
    const m = app.dialogs.map((d) => d.message).join(" | ");
    check("RENALCONFIRM: întrebarea numește medicamentul și clearance-ul", /Cisplatină este contraindicat la clearance-ul creatininei de \d+(\.\d)? mL\/min/.test(m), m);
    check("RENALCONFIRM: la „nu”, fișa nu se generează", (await ls(pg, S_KEY)).length === 0);
    app.answer = true;
    await generate(pg);
    check("RENALCONFIRM: la „da”, fișa se generează", (await ls(pg, S_KEY)).length === 1);
  },
  async UNMARKED(app) { // 27.12.2026: cura trecută nemarcată „efectuat”, în calculator și în programator
    const pg = app.page;
    const s1 = { id: "s1", fullName: "Popescu Ion", cnp: CNP_A, regimenId: "ac-t-neoadj", regimenName: "AC-T (Neoadjuvant)", cycle: 1, bsa: 2, treatmentDate: "2026-11-13", savedAt: Date.parse("2026-11-13"), drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg", day: "Day 1" }] };
    await put(pg, { [S_KEY]: [s1], [A_KEY]: [ap({ id: "a1", da: "2026-11-13", cn: 1, pid: "ac-t-neoadj", prot: "AC-T" }), ap({ id: "a2", da: "2026-12-04", cn: 2, pid: "ac-t-neoadj", prot: "AC-T" })] });
    await fillPatient(pg);
    await go(pg, "#/?regimen=ac-t-neoadj");
    await step(pg, "4.");
    const t = (await pg.getByTestId("cumulative-unmarked").count()) ? await pg.getByTestId("cumulative-unmarked").innerText() : "";
    check("UNMARKED: calculatorul arată cura, cu data și doza", /13\.11\.2026, AC-T \(Neoadjuvant\), ciclul 1 \(Doxorubicină 60 mg\/m²\)/.test(t), t || (await pg.locator("main").innerText()).slice(0, 900));
    // cura de azi, ciclul 2, cu fișa ei
    await put(pg, { [S_KEY]: [s1, { ...s1, id: "s2", cycle: 2, treatmentDate: "2026-12-04", savedAt: Date.parse("2026-12-04") }] });
    const f = await sched(pg);
    await card(pg, f, "2026-12-04", "Popescu");
    const w = await f.locator("[data-unmarked]").allInnerTexts();
    check("UNMARKED: și programatorul", w.some((x) => /13\.11\.2026/.test(x)), w);
  },
  async UNMARKEDKEEP(app) { // cura nemarcată nu dispare când se generează alta cu același ciclu
    const pg = app.page;
    const s1 = { id: "s1", fullName: "Popescu Ion", cnp: CNP_A, regimenId: "ac-t-neoadj", regimenName: "AC-T (Neoadjuvant)", cycle: 1, bsa: 2, apptId: "a1", treatmentDate: "2026-10-23", savedAt: Date.parse("2026-10-23"), drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg", day: "Day 1" }] };
    await put(pg, { [S_KEY]: [s1], [A_KEY]: [ap({ id: "a1", da: "2026-10-23", cn: 1, pid: "ac-t-neoadj", prot: "AC-T" })] });
    await fillPatient(pg);
    await go(pg, "#/?regimen=ac-t-neoadj");
    await generate(pg);
    check("UNMARKEDKEEP: fișa veche rămâne", (await ls(pg, S_KEY)).some((s) => s.id === "s1") && (await ls(pg, S_KEY)).length === 2, (await ls(pg, S_KEY)).map((s) => s.id));
    await step(pg, "4.");
    check("UNMARKEDKEEP: avertismentul rămâne", await visible(pg, "cumulative-unmarked"));
    app.answer = true;
    await generate(pg);
    check("UNMARKEDKEEP: fișa regenerată în aceeași zi nu se dublează", (await ls(pg, S_KEY)).length === 2, (await ls(pg, S_KEY)).map((s) => s.id));
    const f = await sched(pg);
    await card(pg, f, "2026-10-23", "Popescu");
    await f.locator('#ls button[data-a="ok"]').first().click();
    await wait(pg, 800);
    await go(pg, "#/");
    await step(pg, "4.");
    check("UNMARKEDKEEP: după „efectuat”, se adună și avertismentul dispare", !(await visible(pg, "cumulative-unmarked")) && /60 efectuat/.test(await pg.getByTestId("cumulative-notice").innerText()), await pg.locator("main").innerText().then((t) => t.slice(0, 1200)));
  },
  async UNMARKEDLINK(app) { // calculatorul deschis din programarea trecută, nemarcată: fișa ei rămâne
    const pg = app.page;
    const s1 = { id: "s1", fullName: "Popescu Ion", cnp: CNP_A, regimenId: "ac-t-neoadj", regimenName: "AC-T (Neoadjuvant)", cycle: 1, bsa: 2, apptId: "a1", treatmentDate: "2026-11-13", savedAt: Date.parse("2026-11-13"), drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg", day: "Day 1" }] };
    await put(pg, { [S_KEY]: [s1], [A_KEY]: [ap({ id: "a1", da: "2026-11-13", cn: 1, pid: "ac-t-neoadj", prot: "AC-T" })] });
    const f = await sched(pg);
    await card(pg, f, "2026-11-13", "Popescu");
    await f.locator('#ls button[data-a="calc"]').first().click();
    await wait(pg, 1200);
    await step(pg, "1.");
    await fillPatient(pg);
    await generate(pg);
    const S = await ls(pg, S_KEY);
    check("UNMARKEDLINK: fișa din 13.11 rămâne", S.some((s) => s.id === "s1") && S.length === 2, S.map((s) => [s.id, s.treatmentDate, s.apptId]));
    await step(pg, "4.");
    check("UNMARKEDLINK: avertismentul rămâne", await visible(pg, "cumulative-unmarked"));
    const f2 = await sched(pg);
    await card(pg, f2, "2026-11-13", "Popescu");
    check("UNMARKEDLINK: cardul arată ambele fișe", /13\.11\.2026 și 04\.12\.2026/.test((await f2.locator("[data-two-sheets]").allInnerTexts()).join()), await f2.locator("#ls").innerText());
    app.answer = false;
    await f2.locator('#ls button[data-a="ok"]').first().click();
    await wait(pg, 300);
    check("UNMARKEDLINK: „Efectuat” întreabă; la „nu” rămâne nemarcată", (await ls(pg, A_KEY)).find((a) => a.id === "a1").st === "programat" && app.dialogs.some((d) => /fișe la date diferite/.test(d.message)), app.dialogs);
    app.answer = true;
    await f2.locator('#ls button[data-a="ok"]').first().click();
    await wait(pg, 300);
    check("UNMARKEDLINK: la „da” se marchează", (await ls(pg, A_KEY)).find((a) => a.id === "a1").st === "efectuat");
  },
  async RESTARTDAY8(app) { // schemă reluată, cu ciclul vechi nemarcat: ziua 8 are data nouă
    const pg = app.page;
    const id = "gemcitabine-carboplatin-met", base = { fullName: "Popescu Ion", cnp: CNP_A, regimenId: id, regimenName: "Gemcitabine/Carboplatin", cycle: 1, bsa: 2, savedAt: Date.parse("2026-03-10"), drugs: [{ name: "Gemcitabine", dose: 2000, unit: "mg", day: "Day 1" }] };
    await put(pg, {
      [S_KEY]: [{ ...base, id: "s1", apptId: "a1", treatmentDate: "2026-03-10" }, { ...base, id: "s8", day: 8, apptId: "a8", treatmentDate: "2026-03-17" }],
      [A_KEY]: [ap({ id: "a1", da: "2026-03-10", pid: id }), ap({ id: "a8", da: "2026-03-17", pid: id, zi: 8 }), ap({ id: "a2", da: "2026-03-31", pid: id, cn: 2 })],
    });
    await fillPatient(pg);
    await go(pg, `#/?regimen=${id}`);
    await generate(pg);
    const A = await ls(pg, A_KEY), S = await ls(pg, S_KEY);
    check("RESTARTDAY8: vizita din ziua 8 se propune pe 11.12", A.some((a) => a.zi === 8 && a.da === "2026-12-11"), A.map((a) => [a.cn, a.zi, a.da]));
    check("RESTARTDAY8: și ciclul 2 nou", A.some((a) => a.cn === 2 && !(a.zi > 1) && a.da > "2026-12-04"), A.map((a) => [a.cn, a.zi, a.da]));
    const d8 = S.filter((s) => Number(s.day) === 8).at(-1);
    check("RESTARTDAY8: fișa zilei 8 are data 11.12", d8?.treatmentDate === "2026-12-11" && d8?.apptId !== "a8", S.map((s) => [s.day, s.treatmentDate, s.apptId]));
  },
  async AGERENAL(app) { // 27.12.2026: bleomicina după vârstă; talazoparib la clearance 30–59
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#age", "82");
    await wait(pg, 600);
    await go(pg, "#/?regimen=gu-101");
    await step(pg, "4.");
    const m = await pg.locator("main").innerText();
    check("AGERENAL: bleomicina, cel mult 15 pe săptămână la 82 de ani", /la vârsta de 82 ani, RCP-ul recomandă cel mult 15\s000\sUI pe săptămână pentru Bleomicină/.test(m), m.slice(0, 1500));
  },
  async AGETOTAL(app) {
    const pg = app.page;
    await put(pg, { onco_programator_v1_prior: { ["cnp:" + CNP_A]: { Bleomycin: 180 } } });
    await fillPatient(pg);
    await pg.fill("#age", "75");
    await wait(pg, 600);
    await go(pg, "#/?regimen=gu-101");
    await step(pg, "4.");
    const t = (await visible(pg, "cumulative-age")) ? await pg.getByTestId("cumulative-age").innerText() : "";
    check("AGETOTAL: doza totală după vârstă", /la 75 ani, RCP-ul recomandă o doză totală de 150\s000–200\s000\sUI/.test(t), t || (await pg.locator("main").innerText()).slice(0, 1500));
  },
  async RCPGREUTATE(app) { // 27.12.2026: tremelimumab și durvalumab la greutate mică; darolutamidă
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#weight", "30");
    await wait(pg, 600);
    await go(pg, "#/?regimen=gi-018");
    await step(pg, "4.");
    const m = await pg.locator("main").innerText();
    check("RCPGREUTATE: tremelimumab 120 mg, durvalumab 600 mg sugerat", /120 mg \(4 mg\/kg/.test(m) && /600 mg \(20 mg\/kg/.test(m), m.slice(0, 2000));
  },
  async DARORENAL(app) {
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#creatinine", "3.2");
    await wait(pg, 600);
    await go(pg, "#/?regimen=nccn-gu-201");
    await step(pg, "4.");
    const m = await pg.locator("main").innerText();
    check("DARORENAL: 300 mg de două ori pe zi la eGFR 15–29", /doza de început 300 mg de două ori pe zi/.test(m), m.slice(0, 2000));
  },
  async OLARENAL(app) { // 29.12.2026
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#creatinine", "2.2");
    await wait(pg, 600);
    await go(pg, "#/?regimen=nccn-gu-202");
    await step(pg, "4.");
    const m = await pg.locator("main").innerText();
    check("OLARENAL: 200 mg de două ori pe zi la clearance 31–50, doza rămâne 300", /RCP Lynparza: 200 mg de două ori pe zi/.test(m) && /300 mg/.test(m), m.slice(0, 2000));
  },
  async NIVOIPI2L(app) {
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=gi-colorectal-nivo-ipi-2l");
    await generate(pg);
    const a = await ls(pg, A_KEY);
    check("NIVOIPI2L: ciclul 2 la 21 de zile", a.some((x) => x.cn === 2 && x.iv === 21), a.map((x) => [x.cn, x.da, x.iv]));
    await step(pg, "6.");
    const d = await pg.locator("#protocol-print").innerText();
    check("NIVOIPI2L: fișa cu nivolumab 3 mg/kg și ipilimumab în 100 mL", /3 mg\/kg/.test(d) && /Ipilimumab[\s\S]{0,220}100 mL/.test(d) && /Faza 1 din 2/.test(d), d.slice(0, 1200));
  },
  async SANNOI(app) { // 28.12.2026: THP și KEYNOTE-522
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=breast-kn522-neoadj");
    await generate(pg);
    const a = await ls(pg, A_KEY);
    check("SANNOI: KN-522, zilele 8 și 15, ciclul 2 la 21 de zile", [8, 15].every((z) => a.some((x) => x.zi === z)) && a.some((x) => x.cn === 2 && x.iv === 21), a.map((x) => [x.zi, x.cn, x.da, x.iv]));
    await step(pg, "6.");
    const d = await pg.locator("#protocol-print").innerText();
    check("SANNOI: KN-522, fișa zilei 1, faza 1 din 3", ["Pembrolizumab", "Paclitaxel", "Carboplatin"].every((n) => d.includes(n)) && !/Doxorubicin/.test(d) && /Faza 1 din 3/.test(d), d.slice(0, 1500));
    const s = await ls(pg, S_KEY);
    const zile = s.filter((x) => x.drugs?.length === 1 && /aclitaxel/.test(JSON.stringify(x.drugs)));
    check("SANNOI: KN-522, zilele 8 și 15 doar cu paclitaxel", zile.length === 2, s.map((x) => x.drugs?.length));
  },
  async UROMVAC(app) { // 28.12.2026: MVAC la 14 zile, metotrexat ziua 1, restul ziua 2
    const pg = app.page;
    const d = await sheetFor(pg, "gu-ddmvac");
    const s = await ls(pg, S_KEY);
    const zi = (n) => (s.find((x) => (x.day || 1) === n)?.drugs || []).map((x) => x.name).join();
    check("UROMVAC: ziua 1 și ziua 2", /^Meth?otrex[a-z]*$/.test(zi(1)) && /Vinblast.*Doxorub.*Cisplat/.test(zi(2)), [zi(1), zi(2)]);
    check("UROMVAC: fișa", /Metotrexat/.test(d) && /18\.12\.2026/.test(d), d.slice(0, 1500));
  },
  async UROTIP(app) {
    const d = await sheetFor(app.page, "gu-tip");
    check("UROTIP: paclitaxel, cisplatină, mesna, ifosfamidă", /Paclitaxel[\s\S]*Cisplatină[\s\S]*Mesna[\s\S]*Ifosfamidă/i.test(d) && /din 4/.test(d), d.slice(0, 1800));
  },
  async URONIAGARA(app) {
    const d = await sheetFor(app.page, "gu-durvalumab-gc-periop", 5);
    check("URONIAGARA: ciclul 5, doar durvalumab, la 28 de zile", /Durvalumab\s+IV/.test(d) && !/Cisplatină\s+IV/.test(d) && /01\.01\.2027/.test(d), d.slice(0, 1200));
  },
  async UROABI(app) {
    const d = await sheetFor(app.page, "gu-abiraterone-mcrpc");
    check("UROABI: abirateronă 1000 mg + prednison 10 mg", /Abirateronă[\s\S]*1000 mg[\s\S]*Prednison[\s\S]*10 mg/.test(d) && !/999|undefined|NaN/.test(d), d.slice(0, 1500));
  },
  async GYNPLD(app) {
    const d = await sheetFor(app.page, "gyn-ovarian-carbo-pld");
    check("GYNPLD: doxorubicină liposomală 30 mg/m² în glucoză", /Doxorubicină liposomală pegilată[\s\S]*30 mg\/m²[\s\S]*Glucoză 5%/.test(d) && /01\.01\.2027/.test(d), d.slice(0, 1500));
  },
  async GYNDUOE(app) { // 29.12.2026
    const d = await sheetFor(app.page, "gyn-endometrial-durva-olaparib", 7);
    check("GYNDUOE: ciclul 7, durvalumab + olaparib de două ori pe zi", /Durvalumab\s+IV/.test(d) && /Olaparib\s+PO[\s\S]*300 mg/.test(d) && !/Carboplatină\s+IV/.test(d) && /01\.01\.2027/.test(d), d.slice(0, 1500));
  },
  async HNPERIOP(app) {
    const d = await sheetFor(app.page, "hn-pembro-periop", 3);
    check("HNPERIOP: ciclul 3, pembrolizumab + cisplatină cu nota de risc", /Pembrolizumab\s+IV/.test(d) && /Cisplatină\s+IV/.test(d) && /risc înalt/.test(d) && /din 17/.test(d), d.slice(0, 1500));
  },
  async HNPACCET(app) {
    const d = await sheetFor(app.page, "00696a", 8);
    check("HNPACCET: ciclul 8, fără număr maxim", /CICLUL\s+8\s+DATE PACIENT/i.test(d), d.slice(0, 500));
  },
  async GIRAINBOW(app) { // 28.12.2026: RAINBOW; ciclul fără „din 999”
    const pg = app.page;
    const d = await sheetFor(pg, "gi-gastric-rainbow");
    const s = await ls(pg, S_KEY);
    const zi = (n) => (s.find((x) => (x.day || 1) === n)?.drugs || []).map((x) => x.name);
    check("GIRAINBOW: zilele 1, 8 și 15", zi(1).length === 2 && zi(8).length === 1 && zi(15).length === 2, [zi(1), zi(8), zi(15)]);
    check("GIRAINBOW: fără „din 999” pe fișă", /CICLUL\s+1\s+DATE PACIENT/i.test(d) && !/999/.test(d), d.slice(0, 500));
    await step(pg, "5.");
    const m = await pg.locator("main").innerText();
    check("GIRAINBOW: fără „999” la detalii", !/999/.test(m), m.slice(0, 800));
  },
  async GITOGA(app) {
    const d = await sheetFor(app.page, "gi-gastric-toga", 7, "ntreținere");
    check("GITOGA: ciclul 7, doar trastuzumab", /Trastuzumab\s+IV/.test(d) && !/Cisplatin\s+IV/.test(d) && /Faza 2 din 2/.test(d), d.slice(0, 1200));
  },
  async GIMFOLF(app) {
    const d = await sheetFor(app.page, "gi-pancreas-mfolfirinox-adj");
    check("GIMFOLF: irinotecan 150, fără bolus", /150 mg\/m²/.test(d) && (d.match(/Fluorouracil\s+IV/g) || []).length === 1 && /din 12/.test(d), d.slice(0, 1500));
  },
  async PLKN407(app) { // 28.12.2026: KEYNOTE-407
    const d = await sheetFor(app.page, "lung-kn407");
    check("PLKN407: ciclul 1", ["Pembrolizumab", "Paclitaxel", "Carboplatin"].every((n) => d.includes(n)) && /Faza 1 din 2/.test(d), d.slice(0, 1200));
  },
  async PLPACIFIC(app) { // 28.12.2026: durvalumab după radiochimioterapie
    const pg = app.page;
    const d = await sheetFor(pg, "lung-durvalumab-pacific");
    const a = await ls(pg, A_KEY);
    check("PLPACIFIC: 1500 mg, ciclul 2 la 28 de zile", /Durvalumab/.test(d) && /1500 mg/.test(d) && a.some((x) => x.cn === 2 && x.iv === 28), [a.map((x) => [x.cn, x.iv]), d.slice(0, 1200)]);
  },
  async PLPAPILLON(app) { // 28.12.2026: din ciclul 5, fără carboplatină
    const d = await sheetFor(app.page, "esmo-lung-001", 5, /Din ciclul 3, sub 80 kg/, "70");
    check("PLPAPILLON: ciclul 5, faza 2", /Amivantamab/.test(d) && /1750 mg/.test(d) && /Pemetrexed/.test(d) && !/Carboplatin\s+IV/.test(d) && /Faza 2 din 2/.test(d), d.slice(0, 1500));
  },
  async SANTHP(app) {
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=breast-thp-met");
    await step(pg, "4.");
    // medicul alege doza de încărcare la pertuzumab și trastuzumab
    const inc = pg.locator("main").getByRole("button", { name: /ncărcare|oading/ });
    for (let i = 0, n = await inc.count(); i < n; i++) await inc.nth(i).click();
    const rad = pg.locator("main").getByRole("radio", { name: /ncărcare|oading/ });
    for (let i = 0, n = await rad.count(); i < n; i++) await rad.nth(i).click();
    await generate(pg);
    await step(pg, "6.");
    const d = await pg.locator("#protocol-print").innerText();
    check("SANTHP: ciclul 1 cu dozele de încărcare", /840 mg/.test(d) && /640 mg/.test(d) && /Docetaxel/.test(d) && /Faza 1 din 2/.test(d), d.slice(0, 1500));
  },
  async TCF323(app) { // 28.12.2026: TCF cu cisplatină 100 mg/m²
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=00323a");
    await generate(pg);
    const a = await ls(pg, A_KEY);
    check("TCF323: ciclul 2 la 21 de zile", a.some((x) => x.cn === 2 && x.iv === 21), a.map((x) => [x.cn, x.da, x.iv]));
    await step(pg, "6.");
    const d = await pg.locator("#protocol-print").innerText();
    check("TCF323: fișa cu cisplatină 100 mg/m², 198 mg", /Cisplatin[\s\S]{0,60}100 mg\/m²\s+198 mg/.test(d), d.slice(0, 1500));
  },
  async TALARENAL(app) {
    const pg = app.page;
    await fillPatient(pg);
    await pg.fill("#creatinine", "1.6");
    await wait(pg, 600);
    await go(pg, "#/?regimen=nccn-gu-203");
    await step(pg, "4.");
    const m = await pg.locator("main").innerText();
    check("TALARENAL: 0.35 mg la clearance 30–59", /0\.35 mg o dată pe zi/.test(m), m.slice(0, 1500));
  },
  async COPYPID(app) { // „Propune următoarea” păstrează schema, și cu numele vechi
    const pg = app.page;
    await put(pg, { [A_KEY]: [ap({ id: "a1", prot: "Cisplatin + Etoposide + RT [SCLC]", pid: "nccn-sclc-lim-001", cyn: 4, iv: 21 })] });
    const f = await sched(pg);
    await card(pg, f, "2026-12-04", "Popescu");
    await f.locator('#ls button[data-a="cp"]').first().click();
    await f.locator("#sv").click();
    await wait(pg, 300);
    const n = (await ls(pg, A_KEY)).find((a) => a.id !== "a1");
    check("COPYPID: schema și totalul de cicluri", n?.pid === "nccn-sclc-lim-001" && n?.cyn === 4 && n?.cn === 2, n);
  },
  async INTERVAL(app) { // grava 6
    const pg = app.page;
    await fillPatient(pg);
    await go(pg, "#/?regimen=nccn-lung-met-003");
    await step(pg, "4.");
    const v = pg.locator("main input[type=radio]:visible, main [role=radio]:visible, main button[aria-pressed]:visible");
    const next = async () => { await step(pg, "5."); await wait(pg, 900); return (await form(pg)).patientData?.nextCycleDate; };
    await v.nth(0).click();
    const a = await next();
    await step(pg, "4.");
    await v.nth(1).click();
    const b = await next();
    check("INTERVAL: 200 mg la 21 de zile, 400 mg la 42", a === "2026-12-25" && b === "2027-01-15", [a, b]);
  },
  async PHARMACY(app) { // grava 7 + PEV pe listă + română
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    const s = (await ls(pg, S_KEY)).at(-1);
    await put(pg, {
      [S_KEY]: [{ ...s, id: "old", apptId: undefined, treatmentDate: "2026-03-02", drugs: s.drugs.map((d) => ({ ...d, dose: "999" })) }],
      [A_KEY]: [ap({ id: "a1", pid: s.regimenId, prot: s.regimenName }), ap({ id: "p9", cod: "Alt Pacient", ti: "12:00", pr: true })],
    });
    await go(pg, "#/programari");
    const f = await sched(pg);
    await card(pg, f, "2026-12-04", "Popescu");
    await f.evaluate(() => { window.print = () => {}; });
    check("PHARMACY: cardul spune „Fișă nesalvată”, cu data celei vechi", /Fișă nesalvată.*02\.03\.2026/.test(await f.locator("#ls").innerText()), await f.locator("#ls").innerText());
    const list = async () => { await f.evaluate(() => document.getElementById("prf").click()); return f.evaluate(() => document.getElementById("prt").textContent); };
    let t = await list();
    check("PHARMACY: dozele fișei vechi nu se listează", !t.includes("999") && /02\.03\.2026/.test(t), t);
    check("PHARMACY: anunță cura propusă, neconfirmată", /neconfirmată, nu este pe listă/.test(t), t);
    await f.evaluate(() => document.getElementById("prtb").click());
    t = await f.evaluate(() => document.getElementById("prt").textContent);
    check("PRINTDAY: propunerea apare „de confirmat”", /de confirmat/.test(t), t);
    await put(pg, { [S_KEY]: [{ ...s, id: "new", apptId: "a1", premeds: ["Dexametazonă 20 mg"] }] });
    await wait(pg, 300);
    t = await list();
    check("PHARMACY: fișa bună, în română, cu premedicația", /148[.,]5 mg/.test(t) && /Ziua 1/.test(t) && /Dexametazonă/.test(t) && !/Day|saline|minutes|dextrose/i.test(t), t);
  },
  async PEVSTORED(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await step(pg, "3.");
    await pg.locator("main button:visible").filter({ hasText: /^Adaugă PEV nou$/ }).first().click();
    await wait(pg, 400);
    await pg.getByText("Selectează medicamente pentru acest PEV...").first().click();
    await wait(pg, 500);
    const name = "Ondansetron";
    await pg.getByPlaceholder("Caută medicament...").fill(name);
    await wait(pg, 200);
    await pg.getByText(name, { exact: true }).last().click();
    await pg.keyboard.press("Escape");
    await wait(pg, 500);
    await generate(pg);
    const s = (await ls(pg, S_KEY)).at(-1);
    check("PEVSTORED: medicamentul din PEV ajunge pe lista pentru farmacie", s.premeds?.some((x) => x.includes(name.split(" ")[0])), [name, s.premeds]);
  },
  async STALE(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    await step(pg, "1.");
    await pg.fill("#foNumber", "FO-2");
    await wait(pg, 500);
    await step(pg, "6.");
    check("STALE: F.O. schimbat după generare: fișa veche nu se tipărește", await visible(pg, "sheet-stale"));
    await step(pg, "1.");
    await pg.fill("#foNumber", "FO-1");
    await wait(pg, 500);
    await step(pg, "3.");
    await pg.locator("main button:visible").filter({ hasText: /^Adaugă PEV nou$/ }).first().click();
    await wait(pg, 600);
    await step(pg, "6.");
    check("STALE: premedicație schimbată după generare", await visible(pg, "sheet-stale"));
  },
  async CARRIED(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "AC-T");
    await reduceFirst(pg, 25);
    await step(pg, "5.");
    await pg.fill("#cycle-number", "2");
    await wait(pg, 700);
    await step(pg, "4.");
    check("CARRIED: reducerea de la alt ciclu e anunțată", await visible(pg, "dose-carried"));
    if (await visible(pg, "dose-carried")) await pg.getByTestId("dose-carried-apply").click();
    await wait(pg, 500);
    await generate(pg);
    const s = (await ls(pg, S_KEY)).at(-1);
    check("CARRIED: aplicată, ajunge pe fișă (−25%)", s?.cycle === 2 && Math.abs(+s.drugs[0].dose - 89.1) < 0.2, s?.drugs?.map((d) => d.dose));
  },
  async NEVERTREATED(app) {
    const pg = app.page;
    await fillPatient(pg);
    await pg.getByTestId("save-patient").click();
    await wait(pg, 500);
    await pg.fill('[data-testid="patient-search-input"]', "Popescu");
    await wait(pg, 400);
    check("NEVERTREATED: apare în căutare imediat după „Salvează”", await visible(pg, "patient-result"));
    await newSheet(pg);
    await pick(pg, "Popescu");
    await pg.getByTestId("confirm-patient-ok").click();
    await wait(pg, 800);
    check("NEVERTREATED: ciclul 1, nu 2", ((await form(pg)).patientData?.cycleNumber || 1) === 1, (await form(pg)).patientData);
  },
  async F5(app) {
    const pg = app.page;
    await fillPatient(pg);
    await wait(pg, 900);
    await pg.reload();
    await vault(pg);
    await wait(pg, 1000);
    const b = pg.getByRole("button", { name: "Reia datele" });
    check("F5: formularul se oferă imediat", (await b.count()) === 1);
    if (await b.count()) await b.click();
    await wait(pg, 600);
    check("F5: greutatea e la loc", (await pg.inputValue("#weight")) === "80");
  },
  async DELETEDPROPOSAL(app) {
    const pg = app.page;
    await fillPatient(pg);
    await chooseRegimen(pg, BREAST, "TC");
    await generate(pg);
    const n = (await ls(pg, A_KEY)).length;
    await go(pg, "#/programari");
    await put(pg, { [A_KEY]: [] });
    await go(pg, "#/");
    await wait(pg, 800);
    check("DELETEDPROPOSAL: propunerea ștearsă nu reapare", n === 1 && (await ls(pg, A_KEY)).length === 0, [n, await ls(pg, A_KEY)]);
  },
  async FORM(app) { // „Anulează”, protocol necatalogat, sărbătoare
    const pg = app.page;
    await put(pg, { [A_KEY]: [ap({ id: "a1", prot: "Protocol vechi", pid: "ac-t-neoadj", cyn: 8 })] });
    const f = await sched(pg);
    await card(pg, f, "2026-12-04", "Popescu");
    await f.locator('#ls button[data-a="ed"]').first().click();
    await f.fill("#nt", "verificat");
    await f.locator("#sv").click();
    let L = await ls(pg, A_KEY);
    check("FORM: editarea păstrează schema și totalul de cicluri", L[0].pid === "ac-t-neoadj" && L[0].cyn === 8 && L[0].nt === "verificat", L);
    await f.locator('#ls button[data-a="ed"]').first().click();
    await f.locator("#cx").click();
    await f.locator("#ft").click();
    await f.fill("#cod", "Alt Pacient");
    await f.fill("#ti", "14:00");
    await f.locator("#sv").click();
    L = await ls(pg, A_KEY);
    check("FORM: după „Anulează”, formularul nu suprascrie programarea", L.length === 2 && L.some((a) => a.id === "a1" && a.cod === "Popescu Ion"), L);
    await f.locator("#add").click();
    await f.fill("#cod", "Trei");
    await f.fill("#da", "2026-12-25");
    const n = app.dialogs.length;
    await f.locator("#sv").click();
    check("FORM: avertizează la sărbătoare legală", /Crăciun/.test(app.dialogs.slice(n).map((d) => d.message).join()), app.dialogs);
  },
  async UNDO(app) {
    const pg = app.page;
    await put(pg, { [A_KEY]: [ap({ id: "a1" })] });
    const f = await sched(pg);
    await card(pg, f, "2026-12-04", "Popescu");
    await f.locator('#ls button[data-a="ok"]').first().click();
    await wait(pg, 300);
    // un coleg adaugă o programare în altă fereastră
    const p2 = await app.ctx.newPage();
    await p2.goto(pg.url().split("#")[0]);
    await vault(p2);
    await wait(p2, 800);
    await put(p2, { [A_KEY]: [...(await ls(p2, A_KEY)), ap({ id: "c1", cod: "Coleg Unu", ti: "12:00" })] });
    await wait(pg, 500);
    await f.locator("#undo").click();
    await wait(pg, 400);
    const L = await ls(pg, A_KEY);
    check("UNDO: „Revino” păstrează programarea colegului", L.length === 2 && L.find((a) => a.id === "a1").st === "programat", L);
  },
  async SERIES(app) {
    const pg = app.page;
    await put(pg, { [A_KEY]: [ap({ id: "a1", pid: "ac-t-neoadj", cyn: 4, iv: 21, st: "efectuat" }), ap({ id: "a2", pid: "ac-t-neoadj", cn: 2, da: "2026-12-28", pr: true })] });
    const f = await sched(pg);
    await card(pg, f, "2026-12-04", "Popescu");
    await f.locator('#ls button[data-a="se"]').first().click();
    check("SERIES: ciclul propus apare ca atare", /deja propus/.test(await f.locator("#srl").innerText()), await f.locator("#srl").innerText());
    await f.locator("#srok").click();
    const L = (await ls(pg, A_KEY)).map((a) => a.cn).sort();
    check("SERIES: fiecare ciclu o singură dată", JSON.stringify(L) === "[1,2,3,4]", L);
  },
  async PRIOR(app) { // doza anterioară corectată nu revine la combinarea cu fișierul
    const pg = app.page;
    await put(pg, { [A_KEY]: [ap({ id: "a1" })] });
    const f = await sched(pg);
    await f.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    await wait(pg, 500);
    const setPrior = (v) => f.evaluate((v) => {
      document.getElementById("cpn").value = "Popescu Ion";
      document.getElementById("cpv").value = v;
      document.getElementById("cpa").click();
    }, v);
    const prior = () => pg.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1_prior") || localStorage.getItem(Object.keys(localStorage).find((k) => /prior/i.test(k) && !/mig/i.test(k))) || "{}"));
    await setPrior("300,5");
    const p1 = JSON.stringify(await prior());
    check("PRIOR: virgula zecimală", /300\.5/.test(p1), p1);
    // bleomicina se scrie în UI și se ține în unități (B-05, 31.12.2026)
    const bleo = async (v) => {
      await f.evaluate(() => { document.getElementById("cpk").value = "Bleomycin"; });
      await setPrior(v);
    };
    await bleo("270 000");
    const pb = Object.values(await prior())[0];
    const lista = await f.locator("#cpr").innerText();
    check("PRIOR: bleomicina scrisă în UI, ținută în unități", pb.Bleomycin === 270 && /Bleomicină: 270\s000\sUI/.test(lista), JSON.stringify(pb) + lista);
    app.dialogs.length = 0;
    await bleo("270");
    check("PRIOR: „270” din obișnuință: întrebare", app.dialogs.some((d) => /270 UI înseamnă doar 0\.27 unități \(270 unități = 270\s000 UI|270 UI înseamnă doar 0\.27 unități \(270 unități = 270\s000\sUI/.test(d.message)), JSON.stringify(app.dialogs));
    await bleo("0");
    await f.evaluate(() => { const i = document.querySelector('[data-lim="Bleomycin"]'); i.value = "300000"; i.dispatchEvent(new Event("change", { bubbles: true })); });
    const lim = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1_lim") || "{}"));
    check("PRIOR: limita bleomicinei, scrisă în UI", lim.Bleomycin === 300 && /aplicație: 400\s000\sUI/.test(await f.locator("#cuml").innerText()), JSON.stringify(lim));
    await f.evaluate(() => { const i = document.querySelector('[data-lim="Bleomycin"]'); i.value = ""; i.dispatchEvent(new Event("change", { bubbles: true })); document.getElementById("cpk").selectedIndex = 0; });
    await f.evaluate(() => { document.getElementById("bkd").open = true; document.getElementById("fnew").click(); });
    await wait(pg, 1200);
    const old = { data: app.vfile.data };
    await setPrior("200");
    await wait(pg, 1200);
    // un coleg cu datele vechi rescrie fișierul: aici se combină automat
    app.vfile.data = old.data;
    app.vfile.mtime += 5000;
    await f.evaluate(() => window.dispatchEvent(new Event("focus")));
    await wait(pg, 1800);
    const p2 = JSON.stringify(await prior());
    check("PRIOR: după combinare rămâne valoarea corectată", old.data.length > 50 && /200/.test(p2) && !/300/.test(p2), p2);
  },
};

const only = (process.argv[3] || "").split(",").filter(Boolean);
for (const [name, fn] of Object.entries(checks)) {
  if (only.length && !only.includes(name)) continue;
  let app;
  app = await openApp(FILE, { fsMock: name === "PRIOR", frozen: name !== "PRIOR", onDialog: () => app?.answer });
  app.answer = true;
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  try {
    await vault(app.page);
    await wait(app.page, 800);
    await fn(app);
    check(`${name}: fără erori în pagină`, app.errors.length === 0, app.errors.join(" | "));
  } catch (e) {
    check(`${name}: scenariul a rulat până la capăt`, false, e.message.split("\n").slice(0, 5).join(" / "));
  }
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "Toate verificările au trecut");
process.exit(failures ? 1 : 0);
