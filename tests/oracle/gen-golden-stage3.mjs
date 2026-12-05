// Etapa 3: referințele programatorului care lipseau, luate din versiunea actuală prin interfață
// (clicuri și tastare în pagina programatorului), fiecare flux într-un profil nou:
//   S1 blocarea zilelor, „Revino”, deblocarea
//   S2 „Toate ciclurile” (seria), inclusiv dintr-o cură din trecut (O3)
//   S3 toxicitatea introdusă în formular și afișarea ei
//   S4 sincronizarea între două ferestre
//   S5 ștergerile marcate: păstrate 400 de zile
//   S6 combinarea la deschiderea unui fișier de date (Combină / Folosește fișierul / datele din browser)
//   S7 fișierul de date necriptat (la deschidere și la reîncărcarea automată)
//   S8 copiile zilnice în folder
// Folosire: node tests/oracle/gen-golden-stage3.mjs            (versiunea actuală → tests/golden/stage3)
//           TARGET=dist-single/oncologie.html OUT=/tmp/s3new node tests/oracle/gen-golden-stage3.mjs
//           ONLY=S1,S6 pentru câteva fluxuri
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, vault, writeJson, stable, FIXED_NOW } from "./runner.mjs";
import { addAppt } from "./sched-ui.mjs";
import { toScheduler, exportFile, decryptWithApp } from "./probes.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FILE = process.env.TARGET ? path.resolve(process.env.TARGET) : path.join(dir, ".cache/harness.html");
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.join(root, "tests/golden/stage3");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;

const KEYS = ["onco_programator_v1", "onco_programator_v1_hist", "onco_programator_v1_b", "onco_programator_v1_del", "onco_programator_cap"];
/** Ce a scris programatorul (prin seif, ca aplicația). */
const store = (f) =>
  f.evaluate((KEYS) => {
    const o = {};
    for (const k of KEYS) {
      try {
        o[k] = JSON.parse(localStorage.getItem(k));
      } catch {
        o[k] = localStorage.getItem(k);
      }
    }
    return o;
  }, KEYS);
const vis = async (f, sel) => {
  const l = f.locator(sel);
  if (!(await l.count())) return null;
  return (await l.first().isVisible()) ? (await l.first().innerText()).trim() : "";
};
const day = async (page, f, d) => {
  await f.fill("#gd", d);
  await f.dispatchEvent("#gd", "change");
  await page.waitForTimeout(250);
};
/** Ziua: banda de blocare, coloanele, programările din calendar. */
const dayView = async (page, f, d) => {
  await day(page, f, d);
  return { banner: await vis(f, "#bn"), events: await f.locator("#sc .ev").allInnerTexts(), cellClass: await f.locator(`#gr [data-k="${d}"]`).getAttribute("class").catch(() => null) };
};
// Ceasul e înghețat în teste; versiunea actuală face id-urile din ceas (O8), deci după fiecare
// programare ceasul avansează o secundă, ca programările să aibă id-uri diferite.
let tick = 0;
const add = async (page, f, o) => {
  await addAppt(page, f, o);
  tick += 1000;
  await page.clock.setFixedTime(FIXED_NOW.getTime() + tick);
};
const ap = (o) => ({ cod: "Popescu Ion", tip: "Cură", dur: 180, da: "2026-12-10", ti: "08:00", tr: "Chimioterapie", loc: 1, iv: 21, prot: "AC-T (Neoadjuvant) [Breast Cancer]", cn: 1, ...o });
const clickCard = async (page, f, d, cod, action) => {
  await day(page, f, d);
  await f.locator("#sc .ev", { hasText: cod }).first().click();
  await page.waitForTimeout(250);
  if (action) {
    await f.locator(`#ls button[data-a="${action}"]`).first().click();
    await page.waitForTimeout(400);
  }
};

const flows = {
  async S1_block_undo(page, f, app) {
    const r = {};
    await add(page, f, ap({ da: "2026-12-24" }));
    await f.locator("#blk summary").click();
    await f.fill("#ba", "2026-12-24");
    await f.fill("#bb", "2026-12-26");
    await f.fill("#bm", "sărbătoare legală");
    await f.click("#bkb");
    await page.waitForTimeout(400);
    r.blocked = { day: await dayView(page, f, "2026-12-24"), next: await dayView(page, f, "2026-12-25"), undo: await vis(f, "#undo"), store: await store(f) };
    // o programare într-o zi blocată cere confirmare (acceptată)
    await add(page, f, ap({ cod: "Ionescu Maria", da: "2026-12-25", loc: 2 }));
    r.inBlocked = { dialogs: app.dialogs.splice(0), day: await dayView(page, f, "2026-12-25") };
    // Revino: anulează ultima schimbare (blocarea a fost înaintea programării, deci întâi programarea)
    r.undoLabels = [];
    for (let i = 0; i < 3 && (await f.locator("#undo").isVisible()); i++) {
      r.undoLabels.push(await vis(f, "#undo"));
      await f.click("#undo");
      await page.waitForTimeout(300);
    }
    r.afterUndo = { day: await dayView(page, f, "2026-12-24"), store: await store(f) };
    // blocare din nou, apoi deblocare din banda zilei
    await f.locator("#blk summary").click();
    await f.fill("#ba", "2026-12-31");
    await f.fill("#bm", "");
    await f.click("#bkb");
    await page.waitForTimeout(300);
    await day(page, f, "2026-12-31");
    await f.locator("#bn button").click();
    await page.waitForTimeout(300);
    r.unblock = { dialogs: app.dialogs.splice(0), day: await dayView(page, f, "2026-12-31"), blocks: (await store(f)).onco_programator_v1_b };
    return r;
  },
  async S2_series(page, f, app) {
    const r = {};
    await add(page, f, ap({ da: "2026-12-10", cn: 1 }));
    await clickCard(page, f, "2026-12-10", "Popescu Ion", "se");
    r.panel = await vis(f, "#sr");
    await f.fill("#srt", "4");
    await f.dispatchEvent("#srt", "input");
    await page.waitForTimeout(300);
    r.panel4 = await vis(f, "#sr");
    await f.click("#srok");
    await page.waitForTimeout(500);
    r.afterConfirm = { dialogs: app.dialogs.splice(0), appts: (await store(f)).onco_programator_v1, undo: await vis(f, "#undo") };
    // O3: seria pornită dintr-o cură din trecut
    await add(page, f, ap({ cod: "Radu Cristian", da: "2026-10-01", cn: 1, iv: 21, loc: 2, st: "efectuat" }));
    await clickCard(page, f, "2026-10-01", "Radu Cristian", null);
    r.pastCardButtons = await f.locator("#ls button").allInnerTexts();
    const se = f.locator('#ls button[data-a="se"]');
    if (await se.count()) {
      await se.click();
      await page.waitForTimeout(400);
      r.pastPanel = await vis(f, "#sr");
    }
    return r;
  },
  async S3_toxicity(page, f) {
    const r = {};
    await add(page, f, ap({ da: "2026-11-20", st: "efectuat", tox: { nausea: 2, neutropenia: 3 }, cln: "reducere 20% data viitoare" }));
    await clickCard(page, f, "2026-11-20", "Popescu Ion", null);
    r.card = await vis(f, "#ls");
    // următoarea cură: formularul arată toxicitatea anterioară
    await f.click("#add");
    await f.fill("#cod", "Popescu Ion");
    await f.selectOption("#tip", { label: "Cură" });
    await f.fill("#da", "2026-12-11");
    await page.waitForTimeout(300);
    r.prevInForm = { tox: await vis(f, "#toxprev"), cln: await vis(f, "#clnprev") };
    await f.click("#cx");
    r.appts = (await store(f)).onco_programator_v1;
    return r;
  },
  async S4_sync(page, f, app) {
    const p2 = await app.ctx.newPage();
    await p2.goto(page.url());
    await vault(p2);
    const f2 = await toScheduler(p2);
    await add(page, f, ap({ da: "2026-12-10" }));
    await page.waitForTimeout(800);
    await day(p2, f2, "2026-12-10");
    const r = { otherWindow: await f2.locator("#sc .ev").allInnerTexts() };
    // capacitatea (paturi) se schimbă și în cealaltă fereastră
    await f.fill("#cap", "6");
    await f.dispatchEvent("#cap", "change");
    await page.waitForTimeout(800);
    r.capOther = await f2.inputValue("#cap");
    await p2.close();
    return r;
  },
  async S5_deleted_400(page, f) {
    const now = await f.evaluate(() => Date.now());
    await f.evaluate((now) => {
      localStorage.setItem("onco_programator_v1_del", JSON.stringify([{ id: "vechi", t: now - 401 * 864e5 }, { id: "aproape", t: now - 399 * 864e5 }, { id: "nou", t: now - 864e5 }, { id: "rau id!", t: now }, { x: 1 }]));
    }, now);
    await page.reload();
    await vault(page);
    f = await toScheduler(page);
    await add(page, f, ap({ da: "2026-12-10" }));
    await clickCard(page, f, "2026-12-10", "Popescu Ion", "dl");
    return { del: (await store(f)).onco_programator_v1_del };
  },
  async S6_merge(page, f, app) {
    const r = {};
    // fișierul: o programare comună modificată diferit, una doar în fișier
    await add(page, f, ap({ da: "2026-12-10", nt: "din fișier" }));
    await add(page, f, ap({ cod: "Ionescu Maria", da: "2026-12-11", loc: 2 }));
    const exported = await exportFile(page, f);
    // browserul: șterge Ionescu, schimbă nota la Popescu, adaugă Radu
    await clickCard(page, f, "2026-12-11", "Ionescu Maria", "dl");
    await clickCard(page, f, "2026-12-10", "Popescu Ion", "ed");
    await f.fill("#nt", "din browser");
    await f.click("#sv");
    await page.waitForTimeout(400);
    await add(page, f, ap({ cod: "Radu Cristian", da: "2026-12-12", loc: 3 }));
    const before = await store(f);
    for (const k of ["m", "f", "b"]) {
      await f.evaluate((s) => {
        for (const [key, v] of Object.entries(s)) if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, typeof v === "string" ? v : JSON.stringify(v));
      }, before);
      await page.reload();
      await vault(page);
      f = await toScheduler(page);
      app.vfile.data = exported;
      app.vfile.mtime += 1000;
      await f.click("#fopen");
      await page.waitForTimeout(800);
      const dialog = await vis(f, "#mg");
      await f.click({ m: "#mgm", f: "#mgf", b: "#mgb" }[k]);
      await page.waitForTimeout(1200);
      r[k] = { dialog, status: await vis(f, "#fst"), appts: (await store(f)).onco_programator_v1, file: JSON.parse(await decryptWithApp(page, app.vfile.data)) };
    }
    return r;
  },
  async S7_plain_file(page, f, app) {
    const r = {};
    await add(page, f, ap({ da: "2026-12-10" }));
    app.vfile.data = JSON.stringify({ v: 2, A: [{ id: "p1", cod: "Ionescu Maria", tip: "Cură", dur: 120, da: "2026-12-11", ti: "09:00", st: "programat", loc: 2 }] });
    app.vfile.mtime += 1000;
    await f.click("#fopen");
    await page.waitForTimeout(800);
    r.open = { dialogs: app.dialogs.splice(0), merge: await vis(f, "#mg"), status: await vis(f, "#fst") };
    if (await f.locator("#mg").isVisible()) {
      await f.click("#mgm");
      await page.waitForTimeout(1000);
    }
    r.afterOpen = { status: await vis(f, "#fst"), appts: (await store(f)).onco_programator_v1, fileIsEncrypted: !app.vfile.data.trim().startsWith("{\"v\":2,\"A\"") };
    // fișierul e înlocuit din afară cu unul necriptat: la revenirea în fereastră nu se combină
    app.vfile.data = JSON.stringify({ v: 2, A: [] });
    app.vfile.mtime += 1000;
    await f.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(1000);
    r.autoPlain = { status: await vis(f, "#fst"), reconnect: await f.locator("#frec").isVisible(), appts: (await store(f)).onco_programator_v1 };
    return r;
  },
  async S8_folder(page, f) {
    await f.locator("#bkd summary").click().catch(() => {});
    await f.click("#dnew");
    await page.waitForTimeout(800);
    await add(page, f, ap({ da: "2026-12-10" }));
    await page.waitForTimeout(800);
    const files = await page.evaluate(() => window.__dirFiles());
    const out = {};
    for (const [n, t] of Object.entries(files)) out[n] = JSON.parse(await decryptWithApp(page, t));
    return { status: await vis(f, "#bst"), files: out };
  },
};

const results = {};
for (const [name, fn] of Object.entries(flows)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  tick = 0;
  const app = await openApp(FILE, { fsMock: true });
  if (name.startsWith("S8")) {
    // un folder simulat (File System Access), în toate cadrele paginii
    const files = {};
    await app.ctx.exposeFunction("__dirPut", (n, d) => (files[n] = d));
    await app.ctx.exposeFunction("__dirFiles", () => files);
    await app.ctx.addInitScript(() => {
      window.showDirectoryPicker = async () => ({
        name: "copii-programari",
        kind: "directory",
        getFileHandle: async (n) => ({
          name: n,
          createWritable: async () => {
            let buf = "";
            return { write: async (d) => void (buf = String(d)), close: async () => window.__dirPut(n, buf) };
          },
        }),
        queryPermission: async () => "granted",
        requestPermission: async () => "granted",
      });
    });
    await app.page.reload();
  }
  await vault(app.page);
  const f = await toScheduler(app.page);
  await f.evaluate(() => (window.print = () => {}));
  try {
    const r = await fn(app.page, f, app);
    r.dialogsLeft = app.dialogs.slice();
    if (app.errors.length) r.pageErrors = app.errors.slice();
    results[name] = r;
    writeJson(path.join(OUT, name + ".json"), stable(r));
    console.log("ok", name);
  } catch (e) {
    console.log("EȘEC", name, e.message.split("\n").slice(0, 6).join(" / "));
  }
  await app.close();
}
