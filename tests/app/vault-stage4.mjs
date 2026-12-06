// Etapa 4: verificările schimbărilor decise (M1, M3, M7) și ale atacurilor asupra seifului și
// fișierului de date care nu sunt deja în scenariile de compatibilitate (run-compat.mjs).
//   node tests/app/vault-stage4.mjs [dist-single/oncologie.html]
// Fiecare verificare pornește într-un profil nou de browser.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openApp, vault, dumpRaw, TEST_PASSWORD, FIXED_NOW } from "../oracle/runner.mjs";
import { toScheduler } from "../oracle/probes.mjs";
import { addAppt } from "../oracle/sched-ui.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && detail ? "\n      " + detail : ""}`);
}
const lockShown = (page) => page.locator("#oc-lock").isVisible();
async function unlock(page, pw = TEST_PASSWORD) {
  await page.waitForSelector("#oc-lock #p", { timeout: 20000 });
  await page.fill("#oc-lock #p", pw);
  await page.click("#oc-lock #go");
  await page.waitForSelector("#oc-lock", { state: "hidden", timeout: 20000 });
}
const codes = (f) => f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]").map((a) => a.cod).sort());
const appts = (f) => f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]"));
const ap = (o) => ({ cod: "Popescu Ion", tip: "Consultație", dur: 30, da: "2026-12-10", ti: "08:00", ...o });
/** Raw localStorage of the page's origin, bypassing the vault (fresh iframe). */
const rawSet = (page, k, v) =>
  page.evaluate(([k, v]) => {
    const fr = document.createElement("iframe");
    fr.style.display = "none";
    document.body.appendChild(fr);
    if (v === null) fr.contentWindow.localStorage.removeItem(k);
    else fr.contentWindow.localStorage.setItem(k, v);
    fr.remove();
  }, [k, v]);

const checks = {
  // M1: formularul neterminat se reia după blocarea din inactivitate (și după butonul „Blochează”
  // – fluxul V5 din stage4-compare.mjs).
  async M1_idle(app) {
    const { page } = app;
    await page.evaluate(() => (location.hash = "#/"));
    await page.waitForTimeout(1200);
    await page.fill("#lastName", "Ionescu");
    await page.fill("#weight", "64");
    await page.waitForTimeout(1200);
    await page.clock.runFor(16 * 60e3);
    await page.waitForTimeout(2500);
    check("M1: blocat după 15 minute de inactivitate", await lockShown(page));
    await unlock(page);
    await page.waitForTimeout(1500);
    const v = { lastName: await page.inputValue("#lastName").catch(() => null), weight: await page.inputValue("#weight").catch(() => null) };
    check("M1: după deblocare formularul e reluat", v.lastName === "Ionescu" && v.weight === "64", JSON.stringify(v));
    check("M1: fără întrebarea „Reia datele”", !(await page.getByText("Date nesalvate detectate").isVisible().catch(() => false)));
    // semnalul e consumat: o reîncărcare simplă (fără blocare) nu reia singură formularul
    const flag = await page.evaluate(() => sessionStorage.getItem("oc_resume_form"));
    check("M1: semnalul de reluare e consumat", flag === null, String(flag));
  },
  // M1: o fereastră nouă (altă sesiune) nu primește semnalul altei ferestre.
  async M1_other_window(app) {
    const { page, ctx } = app;
    await page.evaluate(() => (location.hash = "#/"));
    await page.waitForTimeout(1200);
    await page.fill("#lastName", "Ionescu");
    await page.waitForTimeout(1200);
    await page.click("#oc-lk");
    await page.waitForTimeout(2500);
    const p2 = await ctx.newPage();
    await p2.goto(page.url());
    await unlock(p2);
    await p2.waitForTimeout(1500);
    const v = await p2.inputValue("#lastName").catch(() => null);
    check("M1: altă fereastră nu reia singură formularul", v === "", String(v));
    await p2.close();
  },
  // M1: ferestrele deschise în timpul blocării (blocate și ele) nu primesc formularul altei ferestre.
  async M1_open_windows(app) {
    const { page, ctx } = app;
    await page.evaluate(() => (location.hash = "#/"));
    const p2 = await ctx.newPage();
    await p2.clock.install({ time: FIXED_NOW });
    await p2.goto(page.url());
    await unlock(p2);
    await p2.waitForTimeout(1000);
    await p2.fill("#lastName", "Popescu");
    await p2.fill("#weight", "80");
    await p2.waitForTimeout(1500);
    await page.waitForTimeout(500);
    await page.fill("#lastName", "Ionescu");
    await page.fill("#weight", "55");
    await page.waitForTimeout(1500);
    await page.click("#oc-lk");
    await page.waitForTimeout(3000);
    await unlock(page);
    await page.waitForTimeout(1500);
    await unlock(p2);
    await p2.waitForTimeout(1500);
    const w1 = { lastName: await page.inputValue("#lastName").catch(() => null), weight: await page.inputValue("#weight").catch(() => null) };
    const w2 = { lastName: await p2.inputValue("#lastName").catch(() => null), weight: await p2.inputValue("#weight").catch(() => null) };
    check("M1: fereastra care a blocat își reia formularul", w1.lastName === "Ionescu" && w1.weight === "55", JSON.stringify(w1));
    check("M1: cealaltă fereastră NU primește pacientul altei ferestre", w2.lastName !== "Ionescu" && w2.weight !== "55", JSON.stringify(w2));
    await p2.close();
  },
  // M7: după un import (sau o restaurare) cu date mai vechi, o modificare nouă câștigă în fața unei
  // variante vechi venite din fișier.
  async M7_edit_after_import(app) {
    const { page } = app;
    const f = await toScheduler(page);
    await addAppt(page, f, ap({ cod: "Pacient X", da: "2026-12-04", ti: "11:00", nt: "e1" }));
    const v1 = (await appts(f)).find((a) => a.cod === "Pacient X");
    const editNote = async (t) => {
      await f.locator("#sc .ev", { hasText: "Pacient X" }).first().click();
      await page.waitForTimeout(300);
      await f.locator('#ls button[data-a="ed"]').click();
      await page.waitForTimeout(300);
      await f.fill("#nt", t);
      await f.click("#sv");
      await page.waitForTimeout(800);
    };
    await editNote("e2");
    await editNote("e3");
    const v3 = (await appts(f)).find((a) => a.cod === "Pacient X");
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "m7i-")), "import.json");
    fs.writeFileSync(tmp, JSON.stringify({ v: 1, A: [v1] }));
    await f.click("#im");
    await f.setInputFiles("#fl", tmp);
    await page.waitForTimeout(2500);
    await editNote("FINAL");
    const fin = (await appts(f)).find((a) => a.cod === "Pacient X");
    check("M7: după import, modificarea nouă are versiune peste cea văzută", fin && fin.nt === "FINAL" && fin.v > v3.v, JSON.stringify({ v3: v3.v, fin: fin && [fin.nt, fin.v] }));
  },
  // M3: un fișier importat cu istoric, zile blocate, ștergeri, protocoale stricate nu mai strică
  // programatorul (cardurile și istoricul merg, și după reîncărcare).
  async M3_bad_import(app) {
    const { page } = app;
    const f = await toScheduler(page);
    const bad = {
      v: 1,
      A: [{ id: "imp1", cod: "Pacient Import", tip: "Consultație", dur: 30, da: "2026-12-04", ti: "10:00", st: "programat" }],
      H: [null, 5, "text", [], { t: "nu-e-numar" }, { t: 1796367600000, id: "imp1", cod: "Pacient Import", a: "importată" }, { t: 1, id: { x: 1 }, cod: null, a: ["x"] }],
      B: [null, { a: "2026-12-24", b: "2026-12-26", m: "Crăciun" }, { a: "azi", b: 3 }],
      X: [null, 7, { i: "zz", t: "x" }],
      P: [5, null, "Protocol bun"],
      S: "stricat",
      Q: { nu: "listă" },
    };
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "m3-")), "import.json");
    fs.writeFileSync(tmp, JSON.stringify(bad));
    await f.click("#im");
    await f.setInputFiles("#fl", tmp);
    await page.waitForTimeout(3000);
    check("M3: programarea importată apare", (await codes(f)).includes("Pacient Import"), JSON.stringify(await codes(f)));
    check("M3: cardul se vede în zi", (await f.locator("text=Pacient Import").count()) > 0);
    await f.evaluate(() => {
      const d = document.getElementById("hsd");
      d.open = true;
      d.dispatchEvent(new Event("toggle"));
    });
    await page.waitForTimeout(500);
    const hl = await f.locator("#hl").innerText();
    check("M3: istoricul se deschide și arată intrarea bună", /importată/.test(hl), hl.slice(0, 200));
    const stored = await f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1_hist") || "[]"));
    check("M3: istoricul păstrat are doar intrări valide", stored.every((e) => e && typeof e.t === "number" && typeof e.id === "string" && typeof e.a === "string"), JSON.stringify(stored).slice(0, 300));
    await page.reload();
    await unlock(page);
    const f2 = await toScheduler(page);
    check("M3: după reîncărcare cardul e tot acolo", (await f2.locator("text=Pacient Import").count()) > 0);
    check("M3: fără erori pe pagină", !app.errors.length, app.errors.join(" / ").slice(0, 300));
  },
  // M3: un import care eșuează la jumătate lasă datele de dinainte.
  async M3_failed_import(app) {
    const { page } = app;
    const f = await toScheduler(page);
    await addAppt(page, f, ap({ cod: "Pacient Existent" }));
    const before = await codes(f);
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "m3b-")), "import.json");
    fs.writeFileSync(tmp, JSON.stringify({ v: 1, A: [{ cod: "Fără dată" }] }));
    app.dialogs.length = 0;
    await f.click("#im");
    await f.setInputFiles("#fl", tmp);
    await page.waitForTimeout(2500);
    check("M3: import invalid → mesaj „Fișier invalid”", app.dialogs.some((d) => /Fișier invalid/.test(d.message)), JSON.stringify(app.dialogs.map((d) => d.message)));
    check("M3: import invalid → datele rămân", JSON.stringify(await codes(f)) === JSON.stringify(before), JSON.stringify(await codes(f)));
  },
  // M7: modificarea făcută pe un calculator cu ceasul în urmă câștigă, pentru că e mai nouă (versiunea).
  async M7_clock_behind(app) {
    const { page } = app;
    const f = await toScheduler(page);
    await f.click("#fnew");
    await page.waitForTimeout(1200);
    await addAppt(page, f, ap({ cod: "Pacient Comun", nt: "de la A", da: "2026-12-04", ti: "11:00" }));
    await page.waitForTimeout(1500);
    const shared = app.vfile.data;
    // calculatorul B: aceeași parolă, ceasul cu o oră în urmă; deschide fișierul și modifică nota
    const b = await openApp(FILE, { fsMock: true, onDialog: () => true, now: new Date(FIXED_NOW.getTime() - 3600e3) });
    try {
      await vault(b.page);
      b.vfile.data = shared;
      const fb = await toScheduler(b.page);
      await fb.click("#fopen");
      await b.page.waitForTimeout(3000);
      const before = (await appts(fb)).find((a) => a.cod === "Pacient Comun");
      check("M7: B a deschis fișierul lui A", !!before, JSON.stringify(await codes(fb)));
      // editare prin interfață: deschide cardul, schimbă nota, salvează
      await fb.locator("#sc .ev", { hasText: "Pacient Comun" }).first().click();
      await b.page.waitForTimeout(300);
      await fb.locator('#ls button[data-a="ed"]').click();
      await b.page.waitForTimeout(300);
      await fb.fill("#nt", "de la B");
      await fb.click("#sv");
      await b.page.waitForTimeout(2000);
      const afterB = (await appts(fb)).find((a) => a.cod === "Pacient Comun");
      check("M7: B are ceasul în urmă (upd mai mic)", afterB && before && afterB.upd < before.upd, JSON.stringify({ b: afterB && afterB.upd, a: before && before.upd }));
      check("M7: versiunea crește la modificare", afterB && before && afterB.v === before.v + 1, JSON.stringify({ before: before && before.v, after: afterB && afterB.v }));
      // A primește fișierul scris de B
      app.vfile.data = b.vfile.data;
      app.vfile.mtime += 5000;
      await f.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page.waitForTimeout(3000);
      const onA = (await appts(f)).find((a) => a.cod === "Pacient Comun");
      check("M7: A vede modificarea lui B, deși ceasul lui B e în urmă", onA && onA.nt === "de la B", JSON.stringify(onA && { nt: onA.nt, v: onA.v }));
    } finally {
      await b.close();
    }
  },
  // M7: fișierul schimbat de altcineva cu aceeași dată de modificare nu se suprascrie.
  async M7_same_mtime(app) {
    const { page } = app;
    const f = await toScheduler(page);
    await f.click("#fnew");
    await page.waitForTimeout(1200);
    await addAppt(page, f, ap({ cod: "Pacient A" }));
    await page.waitForTimeout(1500);
    // alt calculator adaugă o programare; sistemul de fișiere păstrează aceeași dată de modificare
    const other = await page.evaluate(async (t) => {
      const d = JSON.parse(await window.__ocVault.openFile(t));
      d.A.push({ id: "altul1", cod: "Pacient Altul", tip: "Consultație", dur: 30, da: "2026-12-11", ti: "09:00", st: "programat", upd: 1, v: 1 });
      return window.__ocVault.sealFile(JSON.stringify(d));
    }, app.vfile.data);
    app.vfile.data = other;
    const writes = app.vfile.writes;
    await addAppt(page, f, ap({ cod: "Pacient B", ti: "11:00" }));
    await page.waitForTimeout(3500);
    const inFile = await page.evaluate(async (t) => JSON.parse(await window.__ocVault.openFile(t)).A.map((a) => a.cod).sort(), app.vfile.data);
    check("M7: programarea celuilalt calculator nu se pierde", inFile.includes("Pacient Altul"), JSON.stringify(inFile));
    check("M7: noua programare ajunge în fișier", inFile.includes("Pacient B"), JSON.stringify(inFile));
    check("M7: s-a scris în fișier după combinare", app.vfile.writes > writes);
    check("M7: aplicația vede ambele", (await codes(f)).includes("Pacient Altul"), JSON.stringify(await codes(f)));
  },
  // H5: o intrare criptată mutată sub alt nume (de exemplu istoricul pus în locul limitelor) nu e
  // acceptată: e pusă deoparte, iar aplicația nu o folosește.
  async H5_moved_key(app) {
    const { page } = app;
    const f = await toScheduler(page);
    await addAppt(page, f, ap({}));
    await f.evaluate(() => localStorage.setItem("onco_programator_v1_lim", JSON.stringify({ Doxorubicin: 450 })));
    await page.evaluate(() => window.__ocVault.flush && window.__ocVault.flush());
    await page.waitForTimeout(800);
    const raw = await dumpRaw(page);
    await rawSet(page, "ocenc:onco_programator_v1_lim", raw.ls["ocenc:onco_programator_v1_hist"]);
    app.dialogs.length = 0;
    await page.reload();
    await unlock(page);
    const f2 = await toScheduler(page);
    const lim = await f2.evaluate(() => localStorage.getItem("onco_programator_v1_lim"));
    check("H5: intrarea mutată nu e folosită", !lim || !/creat|programare/.test(lim), String(lim).slice(0, 200));
    const raw2 = await dumpRaw(page);
    check("H5: intrarea mutată e pusă deoparte", Object.keys(raw2.ls).some((k) => k.startsWith("ocbad:")), JSON.stringify(Object.keys(raw2.ls)));
    check("H5: programările rămân", (await codes(f2)).includes("Popescu Ion"));
  },
  // H5: o cheie necriptată pusă din afară (alt program) e mutată deoparte, nu folosită.
  async H5_plain_injection(app) {
    const { page } = app;
    await rawSet(page, "onco_patients_v1", JSON.stringify([{ id: "x", lastName: "Injectat", firstName: "P", cnp: "1960515400012" }]));
    await rawSet(page, "onco_programator_v1_lim", JSON.stringify({ Doxorubicin: 99999 }));
    await page.click("#oc-lk");
    await page.waitForTimeout(2500);
    await unlock(page);
    const seen = await page.evaluate(() => [localStorage.getItem("onco_patients_v1"), localStorage.getItem("onco_programator_v1_lim")]);
    check("H5: datele injectate necriptat nu sunt folosite", !String(seen[0]).includes("Injectat") && !String(seen[1]).includes("99999"), JSON.stringify(seen));
    const raw = await dumpRaw(page);
    const plain = Object.keys(raw.ls).filter((k) => /^onco_/.test(k));
    check("H5: nu rămân chei de date necriptate", !plain.length, JSON.stringify(plain));
  },
  // H8: fișierul conectat e înlocuit în timpul lucrului cu un JSON necriptat: nu e încărcat
  // fără întrebare și nu e suprascris.
  async H8_plain_swap(app) {
    const { page } = app;
    const f = await toScheduler(page);
    await f.click("#fnew");
    await page.waitForTimeout(1200);
    await addAppt(page, f, ap({ cod: "Pacient Real" }));
    await page.waitForTimeout(1500);
    const plain = JSON.stringify({ v: 1, A: [{ id: "inj", cod: "Pacient Injectat", tip: "Analize", dur: 15, da: "2026-12-04", ti: "07:00", st: "programat" }] });
    app.vfile.data = plain;
    app.vfile.mtime += 5000;
    await f.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(3000);
    check("H8: datele din fișierul necriptat nu sunt încărcate", !(await codes(f)).includes("Pacient Injectat"), JSON.stringify(await codes(f)));
    check("H8: fișierul nu e suprascris", app.vfile.data === plain);
    const st = (await f.locator("#fst").innerText()).trim();
    check("H8: mesaj în bara fișierului", st.length > 0, st);
  },
};

for (const [name, fn] of Object.entries(checks)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  const app = await openApp(FILE, { fsMock: true, onDialog: () => true, frozen: !/^M1/.test(name) });
  try {
    await vault(app.page);
    await fn(app);
  } catch (e) {
    check(name, false, e.message.split("\n").slice(0, 3).join(" / "));
  }
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
