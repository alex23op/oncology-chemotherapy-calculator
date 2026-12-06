// Etapa 4: referințele seifului care lipseau, luate din versiunea actuală prin interfață, fiecare
// flux într-un profil nou:
//   V1 blocarea după inactivitate (implicit 15 minute; „oc_lock_minutes”)
//   V2 blocarea în toate ferestrele (butonul „Blochează” într-o fereastră)
//   V3 schimbarea parolei (parola veche greșită, parole care nu coincid, reușita; cealaltă fereastră
//      se blochează; deblocarea cu parola nouă; parola veche nu mai merge)
//   V4 „Am uitat parola” (cod greșit, reușita, datele rămân; fișierul salvat cu parola veche se deschide)
//   V5 formularul după blocare (O7 / M1)
// Folosire: node tests/oracle/gen-golden-stage4.mjs            (versiunea actuală → tests/golden/stage4)
//           TARGET=dist-single/oncologie.html OUT=/tmp/s4new node tests/oracle/gen-golden-stage4.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, vault, writeJson, stable, dumpRaw, TEST_PASSWORD, FIXED_NOW } from "./runner.mjs";
import { addAppt } from "./sched-ui.mjs";
import { toScheduler } from "./probes.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FILE = process.env.TARGET ? path.resolve(process.env.TARGET) : path.join(dir, ".cache/harness.html");
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.join(root, "tests/golden/stage4");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const NEWPW = "parola-noua-12345";

const lockShown = (page) => page.locator("#oc-lock").isVisible();
const lockText = async (page) => ((await lockShown(page)) ? (await page.locator("#oc-lock .bx").innerText()).trim() : null);
const codes = (f) => f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]").map((a) => a.cod).sort());
const keysOf = (raw) => Object.keys(raw.ls).sort();
async function unlockWith(page, pw) {
  await page.fill("#oc-lock #p", pw);
  await page.click("#oc-lock #go");
  await page.waitForTimeout(3000);
  return { locked: await lockShown(page), error: (await page.locator("#oc-lock #er").innerText().catch(() => "")).trim() };
}
const ap = (o) => ({ cod: "Popescu Ion", tip: "Cură", da: "2026-12-10", tr: "Chimioterapie", iv: 21, cn: 1, ...o });

const flows = {
  async V1_idle(app) {
    const { page } = app;
    const r = {};
    await page.clock.runFor(14 * 60e3);
    await page.waitForTimeout(300);
    r.after14 = await lockText(page);
    await page.mouse.move(10, 10);
    await page.clock.runFor(14 * 60e3);
    await page.waitForTimeout(300);
    r.after28withActivity = await lockText(page);
    await page.clock.runFor(2 * 60e3);
    await page.waitForTimeout(2000);
    r.after16idle = await lockText(page);
    // limita din „oc_lock_minutes” (maximum 30)
    await page.evaluate(() => localStorage.setItem("oc_lock_minutes", "3"));
    r.unlock = await unlockWith(page, TEST_PASSWORD);
    await page.clock.runFor(4 * 60e3);
    await page.waitForTimeout(2000);
    r.after4with3 = await lockText(page);
    return r;
  },
  async V2_lock_all(app) {
    const { page, ctx } = app;
    const p2 = await ctx.newPage();
    await p2.goto(page.url());
    await vault(p2);
    const r = { before: [await lockShown(page), await lockShown(p2)] };
    await page.click("#oc-lk");
    await page.waitForTimeout(2500);
    r.after = { first: await lockText(page), second: await lockText(p2) };
    await p2.close();
    return r;
  },
  async V3_change_password(app) {
    const { page, ctx } = app;
    let f = await toScheduler(page);
    await addAppt(page, f, ap({}));
    const p2 = await ctx.newPage();
    await p2.goto(page.url());
    await vault(p2);
    const r = {};
    await page.click("#oc-pw");
    r.screen = await lockText(page);
    const tryChange = async (old, a, b) => {
      await page.fill("#oc-lock #p0", old);
      await page.fill("#oc-lock #p1", a);
      await page.fill("#oc-lock #p2", b);
      await page.click("#oc-lock #go");
      await page.waitForTimeout(3000);
      return { locked: await lockShown(page), error: (await page.locator("#oc-lock #er").innerText().catch(() => "")).trim() };
    };
    r.wrongOld = await tryChange("gresita-12345", NEWPW, NEWPW);
    r.mismatch = await tryChange(TEST_PASSWORD, NEWPW, NEWPW + "x");
    r.short = await tryChange(TEST_PASSWORD, "scurta", "scurta");
    r.ok = await tryChange(TEST_PASSWORD, NEWPW, NEWPW);
    r.dialogs = app.dialogs.splice(0).map((d) => d.message);
    await page.waitForTimeout(2500);
    r.otherWindow = await lockText(p2);
    await p2.close();
    await page.reload();
    r.oldPw = await unlockWith(page, TEST_PASSWORD);
    r.newPw = await unlockWith(page, NEWPW);
    f = await toScheduler(page);
    r.data = await codes(f);
    r.rawKeys = keysOf(await dumpRaw(page));
    return r;
  },
  async V4_forgot(app) {
    const { page } = app;
    let f = await toScheduler(page);
    await addAppt(page, f, ap({}));
    await f.click("#fnew");
    await page.waitForTimeout(1200);
    const fileWithOld = app.vfile.data;
    await page.click("#oc-lk");
    await page.waitForTimeout(2500);
    const r = { lockScreen: await lockText(page) };
    await page.click("#oc-lock #fg");
    r.recoveryScreen = await lockText(page);
    const reset = async (code, a, b) => {
      await page.fill("#oc-lock #c", code);
      await page.fill("#oc-lock #p1", a);
      await page.fill("#oc-lock #p2", b);
      await page.click("#oc-lock #go");
      await page.waitForTimeout(4000);
      return { locked: await lockShown(page), error: (await page.locator("#oc-lock #er").innerText().catch(() => "")).trim() };
    };
    r.wrongCode = await reset("AAAA-BBBB-CCCC-DDDD-EEEE", NEWPW, NEWPW);
    r.ok = await reset(app.code, NEWPW, NEWPW);
    f = await toScheduler(page);
    r.data = await codes(f);
    // fișierul de date scris înainte, cu parola veche: se deschide (cere parola veche sau codul)
    app.vfile.data = fileWithOld;
    app.vfile.mtime += 1000;
    r.openOldFile = await page.evaluate(async (t) => {
      try {
        return { ok: true, n: JSON.parse(await window.__ocVault.openFile(t)).A.length };
      } catch (e) {
        return { ok: false, wrongPassword: !!(e && e.wrongPassword) };
      }
    }, fileWithOld);
    r.openOldFileWithCode = await page.evaluate(
      async ([t, c]) => {
        try {
          return { ok: true, n: JSON.parse(await window.__ocVault.openFile(t, { secret: c })).A.length };
        } catch (e) {
          return { ok: false };
        }
      },
      [fileWithOld, app.code],
    );
    await page.reload();
    r.newPwAfterReload = await unlockWith(page, NEWPW);
    return r;
  },
  async V5_form_after_lock(app) {
    const { page } = app;
    await page.evaluate(() => (location.hash = "#/"));
    await page.waitForTimeout(1200);
    await page.fill("#lastName", "Ionescu");
    await page.fill("#firstName", "Maria");
    await page.fill("#weight", "64");
    await page.waitForTimeout(1200);
    const r = {};
    await page.click("#oc-lk");
    await page.waitForTimeout(3000);
    await unlockWith(page, TEST_PASSWORD);
    await page.waitForTimeout(1500);
    r.after1min = {
      lastName: await page.inputValue("#lastName").catch(() => null),
      weight: await page.inputValue("#weight").catch(() => null),
      recoveryDialog: await page.getByText("Date nesalvate detectate").isVisible().catch(() => false),
    };
    // după 6 minute: versiunea actuală oferă „Reia datele”
    await page.clock.runFor(6 * 60e3);
    await page.click("#oc-lk").catch(() => {});
    await page.waitForTimeout(3000);
    if (await lockShown(page)) await unlockWith(page, TEST_PASSWORD);
    await page.waitForTimeout(1500);
    r.after6min = {
      lastName: await page.inputValue("#lastName").catch(() => null),
      recoveryDialog: await page.getByText("Date nesalvate detectate").isVisible().catch(() => false),
    };
    return r;
  },
};

for (const [name, fn] of Object.entries(flows)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  // V1, V5: ceasul curge (pentru inactivitate și vârsta formularului)
  const app = await openApp(FILE, { fsMock: true, onDialog: () => true, frozen: !/^V[15]/.test(name) });
  app.code = await vault(app.page);
  try {
    const r = await fn(app);
    if (app.errors.length) r.pageErrors = app.errors.slice();
    writeJson(path.join(OUT, name + ".json"), stable(r));
    console.log("ok", name);
  } catch (e) {
    console.log("EȘEC", name, e.message.split("\n").slice(0, 4).join(" / "));
  }
  await app.close();
}
void FIXED_NOW;
