// Data-compatibility scenarios: a build must open, show and write back the data made by real
// older versions (fixtures in tests/fixtures).
//   node tests/oracle/run-compat.mjs [path/to/app.html] [--write-golden]
// --write-golden (oracle only): outcomes become tests/golden/compat/*.json (refused on exceptions).
// Otherwise each outcome is compared with its golden:
//   strict -> must be identical (data the app stores, what it shows, security flags);
//   info   -> differences are reported but do not fail (dialog wording, incidental key names).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp as openAppRaw, vault, dumpRaw, readAppKeys, restoreRaw, stable, writeJson, FIXED_NOW, TEST_PASSWORD } from "./runner.mjs";
import { APP_KEYS } from "./app-keys.mjs";
import { toScheduler, schedulerProbe, calculatorProbe, formRestoreProbe, exportFile, decryptWithApp } from "./probes.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FIX = path.join(root, "tests/fixtures");
const GOLD = path.join(root, "tests/golden/compat");
const BLANK = path.join(dir, "blank.html");
const args = process.argv.slice(2);
const WRITE = args.includes("--write-golden");
const HTML = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(dir, "oncologie-oracle.html"));
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const ORACLE = path.join(dir, "oncologie-oracle.html");
// What a build writes must stay readable by the CURRENT version (oracle): PCs not yet updated,
// or a rollback. Opens `text` as the shared data file in a fresh oracle profile; returns its scheduler probe.
async function oracleOpens(text) {
  const o = await openApp(ORACLE, { fsMock: true });
  try {
    o.vfile.data = text;
    await vault(o.page);
    const g = await toScheduler(o.page);
    await g.click("#fopen");
    await o.page.waitForTimeout(4000);
    const r = await outcome(o.page, o, { calc: false });
    return { scheduler: r.strict.scheduler, appts: (r.strict.data.onco_programator_v1 || []).length, sheets: (r.strict.data.onco_sheets_v1 || []).length, pageErrors: o.errors.length };
  } finally { await o.close(); }
}
async function oracleImports(file) {
  const o = await openApp(ORACLE);
  try {
    await vault(o.page);
    const g = await toScheduler(o.page);
    await g.setInputFiles("#fl", file);
    await o.page.waitForTimeout(3500);
    const r = await outcome(o.page, o, { calc: false });
    return { scheduler: r.strict.scheduler, appts: (r.strict.data.onco_programator_v1 || []).length, sheets: (r.strict.data.onco_sheets_v1 || []).length, pageErrors: o.errors.length, dialogs: o.dialogs.map((d) => d.type) };
  } finally { await o.close(); }
}
const meta = (k) => JSON.parse(fs.readFileSync(path.join(FIX, k, "meta.json"), "utf8"));
const rawOf = (k) => JSON.parse(fs.readFileSync(path.join(FIX, k, "profile-raw.json"), "utf8"));
const OTHER_PASSWORD = "alta-parola-999";
// Each scenario gets its own random seed, so ids it generates cannot collide with fixture ids.
let SEED = 1;
// Scenarios run 10 minutes after the fixtures were made (fixtures: 09:00, frozen). New ids are based on
// Date.now(), so running at the very same frozen instant would collide with fixture ids.
const SCENARIO_NOW = new Date(FIXED_NOW.getTime() + 10 * 60e3);
const openApp = (html, o = {}) => openAppRaw(html, { seed: SEED, now: SCENARIO_NOW, ...o });
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const at = (ms) => new Date(FIXED_NOW.getTime() + ms);
const H = 3600e3;

async function outcome(page, app, { sched = true, calc = true, extra = {} } = {}) {
  // The saved form is older than 5 minutes: the app offers to restore it (modal). Restore it.
  await page.evaluate(() => { if (location.hash.startsWith("#/programari")) location.hash = "#/"; });
  await page.waitForTimeout(600);
  const resumeOffered = await page.getByText("Reia datele").isVisible().catch(() => false);
  if (resumeOffered) { await page.getByText("Reia datele").click(); await page.waitForTimeout(600); }
  extra = { resumeOffered, ...extra };
  const keys = await readAppKeys(page, APP_KEYS);
  if (keys["clinical-treatment-data"] && typeof keys["clinical-treatment-data"] === "object") delete keys["clinical-treatment-data"].lastUpdated;
  const strict = { data: keys, ...extra };
  if (sched) strict.scheduler = await schedulerProbe(page, await toScheduler(page));
  if (calc) strict.calculator = await calculatorProbe(page);
  const raw = await dumpRaw(page);
  strict.security = {
    plaintextAppKeys: Object.keys(raw.ls).filter((k) => APP_KEYS.includes(k)),
    quarantined: Object.keys(raw.ls).filter((k) => k.startsWith("ocbad:")).length,
    encryptedAppKeys: APP_KEYS.filter((k) => ("ocenc:" + k) in raw.ls),
    lockVisible: await page.locator("#oc-lock").isVisible().catch(() => false),
    pageErrors: app.errors.length,
  };
  strict.snapshots = { count: raw.snaps.length, plaintext: raw.snaps.filter((s) => typeof s.value === "string" && /"cod"\s*:/.test(s.value)).length };
  const info = { dialogs: app.dialogs.map((d) => d.type + ": " + d.message.slice(0, 200)), rawKeyNames: Object.keys(raw.ls).sort() };
  return { strict, info };
}

async function restoredProfile(kind, { now, password = TEST_PASSWORD, mutate } = {}) {
  const a = await openApp(BLANK, now ? { now } : {});
  const raw = rawOf(kind);
  if (mutate) mutate(raw);
  await restoreRaw(a.ctx, raw, BLANK);
  await a.page.goto("file://" + HTML);
  return a;
}
async function freshImport(file, { password = TEST_PASSWORD, onDialog } = {}) {
  const a = await openApp(HTML, { onDialog });
  await vault(a.page, password);
  const f = await toScheduler(a.page);
  await f.setInputFiles("#fl", file);
  await a.page.waitForTimeout(3500);
  return a;
}

const scenarios = {};
// 1. Profiles as they are on disk.
scenarios["profile-vault-v2"] = async () => {
  const a = await restoredProfile("vault-v2");
  await vault(a.page);
  return [a, await outcome(a.page, a)];
};
scenarios["profile-vault-v2-wrong-password"] = async () => {
  const a = await restoredProfile("vault-v2");
  await a.page.waitForSelector("#oc-lock #p");
  await a.page.fill("#oc-lock #p", "parola-gresita-1");
  await a.page.click("#oc-lock #go");
  await a.page.waitForTimeout(4000);
  const raw = await dumpRaw(a.page);
  return [a, { strict: { error: await a.page.locator("#oc-lock #er").innerText().catch(() => null), stillLocked: await a.page.locator("#oc-lock").isVisible(), rawUnchanged: JSON.stringify(stable(raw.ls)) === JSON.stringify(stable(rawOf("vault-v2").ls)) }, info: {} }];
};
for (const [name, how] of [["profile-vault-v1-activate", "activate"], ["profile-vault-v1-later", "later"]]) {
  scenarios[name] = async () => {
    const a = await restoredProfile("vault-v1");
    await a.page.waitForSelector("#oc-lock #p");
    await a.page.fill("#oc-lock #p", TEST_PASSWORD);
    await a.page.click("#oc-lock #go");
    await a.page.waitForSelector("#oc-lock #c", { timeout: 30000 });
    const screen = (await a.page.locator("#oc-lock h1").innerText()).trim();
    if (how === "activate") {
      await a.page.fill("#oc-lock #c", meta("vault-v1").recoveryCode);
      await a.page.click("#oc-lock #go");
    } else await a.page.click("#oc-lock #bk");
    await a.page.waitForSelector("#oc-lock", { state: "hidden", timeout: 30000 });
    return [a, await outcome(a.page, a, { extra: { activationScreen: screen } })];
  };
}
for (const kind of ["plain", "original"]) {
  scenarios[`profile-${kind}-migrate`] = async () => {
    const a = await restoredProfile(kind);
    const code = await vault(a.page);
    return [a, await outcome(a.page, a, { extra: { askedNewPassword: !!code } })];
  };
}
// 2. The saved form (patient, regimen, saved doses) as the user finds it later.
for (const [name, kind, ms] of [["form-restore-3h-vault-v2", "vault-v2", 3 * H], ["form-restore-25h-vault-v2", "vault-v2", 25 * H], ["form-restore-2min-vault-v2", "vault-v2", 2 * 60e3], ["form-restore-3h-original", "original", 3 * H]]) {
  scenarios[name] = async () => {
    const a = await restoredProfile(kind, { now: at(ms) });
    await vault(a.page);
    await a.page.waitForTimeout(800);
    const form = await formRestoreProbe(a.page);
    return [a, await outcome(a.page, a, { sched: false, calc: false, extra: { form } })];
  };
}
// 3. Vault robustness on a real profile.
scenarios["profile-vault-v2-corrupt-entry"] = async () => {
  const a = await restoredProfile("vault-v2", { mutate: (raw) => {
    const k = "ocenc:onco_patients_v1";
    const o = JSON.parse(raw.ls[k]);
    const f = Object.keys(o).filter((x) => typeof o[x] === "string").sort((x, y) => o[y].length - o[x].length)[0];
    const i = Math.floor(o[f].length / 2);
    o[f] = o[f].slice(0, i) + (o[f][i] === "A" ? "B" : "A") + o[f].slice(i + 1);
    raw.ls[k] = JSON.stringify(o);
  } });
  await vault(a.page);
  return [a, await outcome(a.page, a)];
};
scenarios["profile-vault-v2-injected-plaintext"] = async () => {
  const a = await restoredProfile("vault-v2", { mutate: (raw) => {
    raw.ls.onco_programator_v1 = JSON.stringify([{ id: "inj", cod: "Pacient Injectat", tip: "Cură", dur: 60, da: "2026-12-04", ti: "07:00", st: "programat" }]);
    raw.ls.onco_programator_v1_lim = JSON.stringify({ Doxorubicin: 99999 });
  } });
  await vault(a.page);
  return [a, await outcome(a.page, a)];
};
scenarios["profile-vault-v2-snapshot-restore"] = async () => {
  const a = await restoredProfile("vault-v2");
  await vault(a.page);
  let f = await toScheduler(a.page);
  await a.page.evaluate(() => { localStorage.setItem("onco_programator_v1", "[]"); });
  await a.page.reload();
  await vault(a.page);
  f = await toScheduler(a.page);
  const before = await f.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]").length);
  await f.evaluate(() => { document.getElementById("bkd").open = true; });
  await a.page.waitForTimeout(1500);
  const list = (await f.innerText("#bl")).trim();
  const btn = f.locator("#bl button", { hasText: "Restaurează" }).last();
  if (await btn.count()) await btn.click();
  await a.page.waitForTimeout(2500);
  return [a, await outcome(a.page, a, { extra: { apptsBeforeRestore: before, backupList: list } })];
};
// 4. Files imported into a fresh profile with the same password.
for (const [name, file] of [
  ["import-v2-export", "vault-v2/export-programari-oncologie.json"],
  ["import-v1-export", "vault-v1/export-programari-oncologie.json"],
  ["import-plain-export", "plain/export-programari-oncologie.json"],
  ["import-original-export", "original/export-programari-oncologie.json"],
  ["import-legacy-bare-array", "legacy/bare-array.json"],
  ["import-legacy-old-labels", "legacy/old-labels-no-pid.json"],
  ["import-evil-xss", "legacy/evil-xss.json"],
  ["import-malformed-not-json", "legacy/malformed-not-json.json"],
  ["import-invalid-dates", "legacy/invalid-dates.json"],
  ["import-wrong-shape", "legacy/wrong-shape.json"],
  ["import-all-invalid", "legacy/all-invalid.json"],
]) scenarios[name] = async () => { const a = await freshImport(path.join(FIX, file)); return [a, await outcome(a.page, a)]; };
// 5. Files encrypted with another password.
for (const [name, kind, how] of [
  ["import-v2-export-otherpw-recovery", "vault-v2", "recovery"], ["import-v2-export-otherpw-oldpassword", "vault-v2", "password"],
  ["import-v1-export-otherpw-oldpassword", "vault-v1", "password"], ["import-v1-export-otherpw-recovery", "vault-v1", "recovery"],
]) scenarios[name] = async () => {
  const m = meta(kind);
  const a = await freshImport(path.join(FIX, kind, "export-programari-oncologie.json"), { password: OTHER_PASSWORD, onDialog: (d) => (d.type() === "prompt" ? (how === "recovery" ? m.recoveryCode : m.password) : true) });
  await a.page.waitForTimeout(3000);
  return [a, await outcome(a.page, a)];
};
// 6. Shared data file: open, check what the app wrote back, reopen the written file elsewhere.
for (const kind of ["vault-v2", "vault-v1", "plain", "original"]) {
  scenarios[`open-datafile-${kind}`] = async () => {
    const a = await openApp(HTML, { fsMock: true });
    a.vfile.data = fs.readFileSync(path.join(FIX, kind, "datafile-programari-oncologie.json"), "utf8");
    await vault(a.page);
    let f = await toScheduler(a.page);
    await f.click("#fopen");
    await a.page.waitForTimeout(4000);
    // A user change, so the file is written back.
    f = await toScheduler(a.page);
    await f.fill("#gd", "2026-12-07");
    await f.dispatchEvent("#gd", "change");
    await f.click("#add");
    await f.fill("#cod", "Pacient Nou Scris");
    await f.fill("#ti", "16:00");
    await f.fill("#dur", "30");
    await f.click("#sv");
    await a.page.waitForTimeout(2500);
    const written = a.vfile.data;
    const plain = await decryptWithApp(a.page, written);
    const out = await outcome(a.page, a, { extra: { fileWrites: a.vfile.writes, writtenEncrypted: /^\{"onco_enc":2/.test(written), writtenPayload: JSON.parse(plain) } });
    // The written file must open in a fresh profile (same password).
    const b = await openApp(HTML, { fsMock: true });
    b.vfile.data = written;
    await vault(b.page);
    const g = await toScheduler(b.page);
    await g.click("#fopen");
    await b.page.waitForTimeout(4000);
    out.strict.reopenedElsewhere = (await outcome(b.page, b, { calc: false })).strict.scheduler;
    await b.close();
    out.strict.oracleReadsWritten = await oracleOpens(written);
    return [a, out];
  };
}
// 7. Export from a real profile, then import into a fresh profile.
scenarios["export-roundtrip-vault-v2"] = async () => {
  const a = await restoredProfile("vault-v2");
  await vault(a.page);
  const f = await toScheduler(a.page);
  const text = await exportFile(a.page, f);
  const payload = JSON.parse(await decryptWithApp(a.page, text));
  await a.close();
  const tmp = path.join(fs.mkdtempSync("/tmp/onco-rt-"), "export.json");
  fs.writeFileSync(tmp, text);
  const oracleRead = await oracleImports(tmp);
  const b = await freshImport(tmp);
  return [b, await outcome(b.page, b, { extra: { exportEncrypted: /^\{"onco_enc":2/.test(text), exportPayload: payload, oracleReadsExport: oracleRead } })];
};

// Diferențe acceptate (decise), aplicate înainte de comparația strictă:
// - id-ul fișei salvate are un sufix aleator („<ms>-xxxxx”); sufixul depinde de câte numere
//   aleatoare a consumat interfața înainte, deci se compară doar forma lui;
// - ecranul „Calcul doze” (text): numele medicamentelor, zilele și duratele în română (tabelele
//   verificate de utilizator), „deschis/închis” pentru cititorul de ecran, alegerea volumului (O15).
const RO_DRUGS = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/drug-display-names.ro.json"), "utf8"));
const RO_CLIN = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/clinical-text.ro.json"), "utf8"));
const DRUGS = RO_DRUGS;
const NAMES_RE = new RegExp(`(?<![\\p{L}\\p{N}_-])(${Object.keys(DRUGS).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}_])`, "gu");
const namesInText = (t) => t.replace(NAMES_RE, (m) => DRUGS[m] ?? m);
const roLine = (l) => {
  if (l.startsWith("⚠")) return namesInText(l);
  if (Object.prototype.hasOwnProperty.call(RO_DRUGS, l)) return RO_DRUGS[l];
  if (Object.prototype.hasOwnProperty.call(RO_CLIN.durations || {}, l)) return RO_CLIN.durations[l];
  const m = l.match(/^(.* • .*) • (.*)$/);
  if (m && Object.prototype.hasOwnProperty.call(RO_CLIN.days || {}, m[2])) return `${m[1]} • ${RO_CLIN.days[m[2]]}`;
  return l.replace(/ expanded$/, " deschis").replace(/ collapsed$/, " închis");
};
function accepted(x, side) {
  const walk = (v, key) => {
    if (typeof v === "string") {
      if (/^\d{13}-[a-z0-9]{5}$/.test(v)) return v.slice(0, 14) + "*";
      if (key === "doseScreen")
        return side === "oracle" ? v.split("\n").map(roLine).join("\n") : v.replace(/Volum solvent\n\d+(\.\d+)? ml\n/g, "");
      return v;
    }
    if (Array.isArray(v)) return v.map((e) => walk(e, key));
    // M7 (etapa 4): versiunea programării / a marcajului de ștergere („v”, întreg pozitiv) e nouă;
    // o valoare greșită rămâne și apare ca diferență.
    if (v && typeof v === "object")
      return Object.fromEntries(Object.entries(v).filter(([k, e]) => !(side === "app" && k === "v" && ("id" in v || "t" in v) && Number.isInteger(e) && e > 0)).map(([k, e]) => [k, walk(e, k)]));
    return v;
  };
  return walk(x, "");
}

// Diferențele decise în etapa 3 (O2, O4 și altele), fixate în tests/golden/compat-decided.json:
// lista exactă a diferențelor rămase după `accepted`, revizuită o dată; orice altă diferență e eșec.
// Refacere: DECIDED_WRITE=1 node tests/oracle/run-compat.mjs dist-single/oncologie.html
const DECIDED_FILE = path.join(root, "tests/golden/compat-decided.json");
const decided = fs.existsSync(DECIDED_FILE) ? JSON.parse(fs.readFileSync(DECIDED_FILE, "utf8")) : {};
const decidedNew = {};
function lineDiff(a, b) {
  const x = a.split("\n"), y = b.split("\n");
  const L = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) (i++, j++);
    else if (j < y.length && (i === x.length || L[i][j + 1] >= L[i + 1][j])) out.push("+ " + y[j++]);
    else out.push("- " + x[i++]);
  }
  return out;
}
function allDiffs(a, b, p = "", out = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (typeof a === "string" && typeof b === "string" && (a.includes("\n") || b.includes("\n"))) {
    for (const l of lineDiff(a, b)) out.push(`${p}: ${l}`);
  } else if (a && b && typeof a == "object" && typeof b == "object") {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) allDiffs(a[k], b[k], `${p}.${k}`, out);
  } else out.push(`${p}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
  return out;
}

let failed = 0;
for (const [name, fn] of Object.entries(scenarios)) {
  if (ONLY && !ONLY.includes(name)) continue;
  let app, out;
  SEED = hash(name);
  try {
    [app, out] = await fn();
  } catch (e) {
    out = { exception: String(e && e.message ? e.message : e).split("\n")[0] };
    if (process.env.DEBUG) console.error(e);
  } finally {
    if (app) await app.close().catch(() => {});
  }
  const gfile = path.join(GOLD, `${name}.json`);
  if (WRITE) {
    if (out.exception) {
      failed++;
      console.log("REFUSED (exception)", name, out.exception);
      continue;
    }
    writeJson(gfile, out);
    console.log("wrote", name);
    continue;
  }
  if (!fs.existsSync(gfile)) { failed++; console.log("FAIL", name, "(no golden)"); continue; }
  const want = JSON.parse(fs.readFileSync(gfile, "utf8"));
  const norm = (x) => JSON.stringify(stable(JSON.parse(JSON.stringify(x ?? null))));
  const A = JSON.parse(norm(accepted(want.strict, "oracle"))), B = JSON.parse(norm(accepted(out.strict, "app")));
  const diffs = out.exception ? [] : allDiffs(A, B, "strict");
  if (diffs.length) decidedNew[name] = diffs;
  const sameAsDecided = diffs.length > 0 && JSON.stringify(decided[name] || null) === JSON.stringify(diffs);
  const okStrict = !out.exception && (diffs.length === 0 || sameAsDecided || !!process.env.DECIDED_WRITE);
  const okInfo = norm(want.info) === norm(out.info);
  if (!okStrict) failed++;
  console.log(okStrict ? (okInfo && !diffs.length ? "ok  " : "ok* ") : "FAIL", name, sameAsDecided ? "(diferențe decise)" : okStrict && !okInfo ? "(info differs: dialogs/key names)" : out.exception ? out.exception : diffs.slice(0, 4).join(" | "));
  if (!okStrict || !okInfo) fs.writeFileSync(path.join("/tmp", `compat-${name}.actual.json`), JSON.stringify(stable(out), null, 1));
}
if (process.env.DECIDED_WRITE) {
  fs.writeFileSync(DECIDED_FILE, JSON.stringify(ONLY ? { ...decided, ...decidedNew } : decidedNew, null, 1) + "\n");
  console.log("scris", DECIDED_FILE, Object.keys(decidedNew).length, "scenarii cu diferențe decise – revizuiește");
}
if (failed) {
  console.error(`${failed} scenario(s) failed (actual output in /tmp/compat-*.actual.json)`);
  process.exit(1);
}
