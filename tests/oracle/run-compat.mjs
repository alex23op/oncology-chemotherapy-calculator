// Data-compatibility scenarios: an app build must open the fixtures made by real older versions.
//   node tests/oracle/run-compat.mjs [path/to/app.html] [--write-golden]
// With --write-golden (only meaningful for the oracle) the outcomes become tests/golden/compat/*.json.
// Without it, outcomes are compared with those goldens; any difference fails.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, vault, dumpRaw, readAppKeys, restoreRaw, stable, writeJson, TEST_PASSWORD } from "./runner.mjs";
import { APP_KEYS } from "./app-keys.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FIX = path.join(root, "tests/fixtures");
const GOLD = path.join(root, "tests/golden/compat");
const BLANK = path.join(dir, "blank.html");
const args = process.argv.slice(2);
const WRITE = args.includes("--write-golden");
const HTML = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(dir, "oncologie-oracle.html"));
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const meta = (k) => JSON.parse(fs.readFileSync(path.join(FIX, k, "meta.json"), "utf8"));
const OTHER_PASSWORD = "alta-parola-999";

async function frame(page) {
  for (let i = 0; i < 80; i++) {
    for (const f of page.frames()) if (f !== page.mainFrame() && (await f.$("#ex").catch(() => null))) return f;
    await page.waitForTimeout(250);
  }
  throw new Error("scheduler frame not found");
}
async function toScheduler(page) {
  await page.evaluate(() => { location.hash = "#/programari"; });
  const f = await frame(page);
  await page.waitForTimeout(1500);
  return f;
}
// Outcome = what the app shows/stores after the scenario (decrypted, as the app sees it).
async function outcome(page, app, extra = {}) {
  const keys = await readAppKeys(page, APP_KEYS);
  if (keys["clinical-treatment-data"] && typeof keys["clinical-treatment-data"] === "object") delete keys["clinical-treatment-data"].lastUpdated;
  const raw = await dumpRaw(page);
  const plaintextLeak = Object.keys(raw.ls).filter((k) => APP_KEYS.includes(k));
  const quarantined = Object.keys(raw.ls).filter((k) => k.startsWith("ocbad:"));
  const lockVisible = await page.locator("#oc-lock").isVisible().catch(() => false);
  return {
    keys, plaintextLeak, quarantined, lockVisible,
    rawKeyNames: Object.keys(raw.ls).sort(),
    idbSnapshots: raw.snaps.length,
    snapshotsPlaintext: raw.snaps.filter((s) => typeof s.value === "string" && /"cod"\s*:/.test(s.value)).length,
    dialogs: app.dialogs.map((d) => d.type + ": " + d.message.slice(0, 160)),
    pageErrors: app.errors.length,
    ...extra,
  };
}

const scenarios = {
  // 1. Profiles restored as they are on disk.
  async "profile-vault-v2"() {
    const a = await openApp(BLANK);
    await restoreRaw(a.ctx, JSON.parse(fs.readFileSync(path.join(FIX, "vault-v2/profile-raw.json"), "utf8")), BLANK);
    await a.page.goto("file://" + HTML);
    await vault(a.page, TEST_PASSWORD);
    await toScheduler(a.page);
    return [a, await outcome(a.page, a)];
  },
  async "profile-vault-v2-wrong-password"() {
    const a = await openApp(BLANK);
    await restoreRaw(a.ctx, JSON.parse(fs.readFileSync(path.join(FIX, "vault-v2/profile-raw.json"), "utf8")), BLANK);
    await a.page.goto("file://" + HTML);
    await a.page.waitForSelector("#oc-lock #p");
    await a.page.fill("#oc-lock #p", "parola-gresita-1");
    await a.page.click("#oc-lock #go");
    await a.page.waitForTimeout(4000);
    const err = await a.page.locator("#oc-lock #er").innerText().catch(() => null);
    const raw = await dumpRaw(a.page);
    return [a, { error: err, stillLocked: await a.page.locator("#oc-lock").isVisible(), rawKeyNames: Object.keys(raw.ls).sort(), quarantined: Object.keys(raw.ls).filter((k) => k.startsWith("ocbad:")) }];
  },
  async "profile-vault-v1-activate"() {
    const a = await openApp(BLANK);
    await restoreRaw(a.ctx, JSON.parse(fs.readFileSync(path.join(FIX, "vault-v1/profile-raw.json"), "utf8")), BLANK);
    await a.page.goto("file://" + HTML);
    await a.page.waitForSelector("#oc-lock #p");
    await a.page.fill("#oc-lock #p", TEST_PASSWORD);
    await a.page.click("#oc-lock #go");
    await a.page.waitForSelector("#oc-lock #c", { timeout: 30000 });
    const screen = (await a.page.locator("#oc-lock h1").innerText()).trim();
    await a.page.fill("#oc-lock #c", meta("vault-v1").recoveryCode);
    await a.page.click("#oc-lock #go");
    await a.page.waitForSelector("#oc-lock", { state: "hidden", timeout: 30000 });
    await toScheduler(a.page);
    return [a, await outcome(a.page, a, { activationScreen: screen })];
  },
  async "profile-vault-v1-later"() {
    const a = await openApp(BLANK);
    await restoreRaw(a.ctx, JSON.parse(fs.readFileSync(path.join(FIX, "vault-v1/profile-raw.json"), "utf8")), BLANK);
    await a.page.goto("file://" + HTML);
    await a.page.waitForSelector("#oc-lock #p");
    await a.page.fill("#oc-lock #p", TEST_PASSWORD);
    await a.page.click("#oc-lock #go");
    await a.page.waitForSelector("#oc-lock #bk", { timeout: 30000 });
    await a.page.click("#oc-lock #bk");
    await a.page.waitForSelector("#oc-lock", { state: "hidden", timeout: 30000 });
    await toScheduler(a.page);
    return [a, await outcome(a.page, a)];
  },
  async "profile-plain-migrate"() {
    const a = await openApp(BLANK);
    await restoreRaw(a.ctx, JSON.parse(fs.readFileSync(path.join(FIX, "plain/profile-raw.json"), "utf8")), BLANK);
    await a.page.goto("file://" + HTML);
    const code = await vault(a.page, TEST_PASSWORD);
    await toScheduler(a.page);
    return [a, await outcome(a.page, a, { gotRecoveryCode: !!code })];
  },
  // 2. Files imported into a fresh profile with the same password.
  ...Object.fromEntries([
    ["import-v2-export", "vault-v2/export-programari-oncologie.json"],
    ["import-v1-export", "vault-v1/export-programari-oncologie.json"],
    ["import-plain-export", "plain/export-programari-oncologie.json"],
    ["import-legacy-bare-array", "legacy/bare-array.json"],
    ["import-legacy-old-labels", "legacy/old-labels-no-pid.json"],
  ].map(([name, file]) => [name, async () => {
    const a = await openApp(HTML);
    await vault(a.page, TEST_PASSWORD);
    const f = await toScheduler(a.page);
    await f.setInputFiles("#fl", path.join(FIX, file));
    await a.page.waitForTimeout(3000);
    return [a, await outcome(a.page, a)];
  }])),
  // 3. Files encrypted with another password: the app asks for the old password or the recovery code.
  ...Object.fromEntries([
    ["import-v2-export-otherpw-recovery", "vault-v2", "recovery"],
    ["import-v2-export-otherpw-oldpassword", "vault-v2", "password"],
    ["import-v1-export-otherpw-oldpassword", "vault-v1", "password"],
    ["import-v1-export-otherpw-recovery", "vault-v1", "recovery"],
  ].map(([name, kind, how]) => [name, async () => {
    const m = meta(kind);
    const a = await openApp(HTML, { onDialog: (d) => (d.type() === "prompt" ? (how === "recovery" ? m.recoveryCode : m.password) : true) });
    await vault(a.page, OTHER_PASSWORD);
    const f = await toScheduler(a.page);
    await f.setInputFiles("#fl", path.join(FIX, kind, "export-programari-oncologie.json"));
    await a.page.waitForTimeout(6000);
    return [a, await outcome(a.page, a)];
  }])),
  // 4. Shared data file opened with "Deschide fișier" (File System Access mocked).
  ...Object.fromEntries(["vault-v2", "vault-v1", "plain"].map((kind) => [`open-datafile-${kind}`, async () => {
    const a = await openApp(HTML, { fsMock: true });
    a.vfile.data = fs.readFileSync(path.join(FIX, kind, "datafile-programari-oncologie.json"), "utf8");
    await vault(a.page, TEST_PASSWORD);
    const f = await toScheduler(a.page);
    await f.click("#fopen");
    await a.page.waitForTimeout(4000);
    const fst = await f.locator("#fst").innerText().catch(() => null);
    return [a, await outcome(a.page, a, { fileStatus: fst, fileWrites: a.vfile.writes })];
  }])),
};

const results = {};
let failed = 0;
for (const [name, fn] of Object.entries(scenarios)) {
  if (ONLY && !ONLY.includes(name)) continue;
  let app, out;
  try {
    [app, out] = await fn();
  } catch (e) {
    out = { exception: String(e && e.message ? e.message : e).split("\n")[0] };
  }
  if (app) await app.close();
  results[name] = out;
  const gfile = path.join(GOLD, `${name}.json`);
  if (WRITE) {
    writeJson(gfile, out);
    console.log("wrote", name, out.exception ? "EXCEPTION " + out.exception : "");
  } else {
    const want = fs.existsSync(gfile) ? JSON.stringify(stable(JSON.parse(fs.readFileSync(gfile, "utf8")))) : null;
    const got = JSON.stringify(stable(JSON.parse(JSON.stringify(out))));
    const ok = want === got;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", name);
    if (!ok) fs.writeFileSync(path.join("/tmp", `compat-${name}.actual.json`), JSON.stringify(stable(out), null, 1));
  }
}
if (failed) {
  console.error(`${failed} scenario(s) differ from the golden outcomes (actual output in /tmp/compat-*.actual.json)`);
  process.exit(1);
}
