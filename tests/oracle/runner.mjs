// Shared runner: opens an HTML build (oracle harness or new build) in Chrome with a
// fresh, throw-away profile and a fixed clock. Never touches a real user profile.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

export const FIXED_NOW = new Date("2026-12-04T09:00:00+02:00"); // Friday
export const TEST_PASSWORD = "parola-test-123";
export const CHROME = process.env.CHROME || "/usr/bin/google-chrome";

export async function openApp(htmlPath, { now = FIXED_NOW, profileDir, hash = "", frozen = true, onDialog, fsMock = false, seed = 0x9e3779b9, link = true } = {}) {
  const userDataDir = profileDir || fs.mkdtempSync(path.join(os.tmpdir(), "onco-test-profile-"));
  const ctx = await chromium.launchPersistentContext(userDataDir, {
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--allow-file-access-from-files", "--disable-background-networking", "--disable-sync", "--disable-component-update", "--no-first-run", "--no-default-browser-check"],
    locale: "ro-RO",
    timezoneId: "Europe/Bucharest",
    acceptDownloads: true,
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.stack ? e.stack : e)));
  const dialogs = [];
  page.on("dialog", async (d) => {
    dialogs.push({ type: d.type(), message: d.message() });
    const r = onDialog ? await onDialog(d) : undefined;
    if (r === false) await d.dismiss();
    else await d.accept(typeof r === "string" ? r : undefined);
  });
  // Optional File System Access mock (all frames): one virtual file, readable/writable from the test.
  const vfile = { name: "programari-oncologie.json", data: "", mtime: 1000, writes: 0 };
  if (fsMock) {
    await ctx.exposeFunction("__vfRead", () => vfile.data);
    await ctx.exposeFunction("__vfMtime", () => vfile.mtime);
    await ctx.exposeFunction("__vfWrite", (d) => { vfile.data = d; vfile.mtime += 1000; vfile.writes++; });
    await ctx.addInitScript(() => {
      const mk = () => ({
        name: "programari-oncologie.json", kind: "file",
        getFile: async () => { const m = await window.__vfMtime(); const t = await window.__vfRead(); return { lastModified: m, text: async () => t, name: "programari-oncologie.json" }; },
        createWritable: async () => { let buf = ""; return { write: async (d) => { buf = typeof d === "string" ? d : String(d); }, close: async () => { await window.__vfWrite(buf); } }; },
        queryPermission: async () => "granted", requestPermission: async () => "granted", isSameEntry: async () => true,
      });
      window.showSaveFilePicker = async () => mk();
      window.showOpenFilePicker = async () => [mk()];
    });
  }
  // frozen: Date.now() always returns `now` (timers keep running); otherwise time flows from `now`.
  if (frozen) await page.clock.setFixedTime(now);
  else await page.clock.install({ time: now });
  // Legătura calculator–programator e oprită în aplicație (30.12.2026, src/core/link.ts); testele scrise pentru ea o
  // pornesc, ca să rămână verificată. `link: null` = aplicația așa cum e livrată.
  if (link !== null) await ctx.addInitScript((v) => { window.__OC_LINK = v; window.__OC_BOARD = !v; }, link);
  // Deterministic Math.random in every frame (seeded PRNG), so generated ids are reproducible.
  await ctx.addInitScript((seed) => {
    let x = seed >>> 0 || 1;
    Math.random = () => {
      x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
      return x / 4294967296;
    };
  }, seed);
  await page.goto("file://" + path.resolve(htmlPath) + hash);
  return {
    ctx,
    page,
    errors,
    dialogs,
    vfile,
    userDataDir,
    async close({ keepProfile = false } = {}) {
      await ctx.close();
      if (!keepProfile && !profileDir) fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

// Completes the vault setup or unlock screen. Returns the recovery code on setup.
export async function vault(page, pw = TEST_PASSWORD, timeout = 30000) {
  await page.waitForSelector("#oc-lock", { timeout });
  const setup = (await page.locator("#oc-lock #p1").count()) && !(await page.locator("#oc-lock #c").count());
  if (setup) {
    await page.fill("#oc-lock #p1", pw);
    await page.fill("#oc-lock #p2", pw);
    await page.click("#oc-lock #go");
    await page.waitForSelector("#oc-lock #cd", { timeout });
    const code = await page.innerText("#oc-lock #cd");
    await page.check("#oc-lock #ok");
    await page.click("#oc-lock #go");
    await page.waitForSelector("#oc-lock", { state: "hidden", timeout });
    return code;
  }
  await page.fill("#oc-lock #p", pw);
  await page.click("#oc-lock #go");
  await page.waitForSelector("#oc-lock", { state: "hidden", timeout });
  return null;
}

// Raw storage dump (bypasses the vault's localStorage shim via a fresh iframe).
export async function dumpRaw(page) {
  return page.evaluate(async () => {
    const fr = document.createElement("iframe");
    fr.style.display = "none";
    document.body.appendChild(fr);
    const R = fr.contentWindow.localStorage;
    const ls = {};
    for (let i = 0; i < R.length; i++) {
      const k = R.key(i);
      ls[k] = R.getItem(k);
    }
    const snaps = await new Promise((res) => {
      const q = indexedDB.open("onco_prog", 2);
      q.onupgradeneeded = () => {
        const d = q.result;
        ["h", "b"].forEach((n) => d.objectStoreNames.contains(n) || d.createObjectStore(n));
      };
      q.onsuccess = () => {
        const d = q.result;
        const tx = d.transaction("b");
        const st = tx.objectStore("b");
        const keys = st.getAllKeys();
        const vals = st.getAll();
        tx.oncomplete = () => {
          res(keys.result.map((k, i) => ({ key: k, value: vals.result[i] })));
          d.close();
        };
      };
      q.onerror = () => res([]);
    });
    fr.remove();
    return { ls, snaps };
  });
}

// Stable JSON (sorted keys) for golden files.
export function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) o[k] = stable(v[k]);
    return o;
  }
  return v;
}
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(stable(data), null, 1) + "\n");
}

// Writes a raw storage dump (from dumpRaw) into the shared file:// origin using a page
// without app code, so no vault shim can interfere. Call before opening the app.
export async function restoreRaw(ctx, dump, blankPath) {
  const pg = await ctx.newPage();
  await pg.goto("file://" + path.resolve(blankPath));
  await pg.evaluate(async (dump) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(dump.ls || {})) localStorage.setItem(k, v);
    await new Promise((res, rej) => {
      const q = indexedDB.open("onco_prog", 2);
      q.onupgradeneeded = () => {
        const d = q.result;
        ["h", "b"].forEach((n) => d.objectStoreNames.contains(n) || d.createObjectStore(n));
      };
      q.onsuccess = () => {
        const d = q.result;
        const tx = d.transaction("b", "readwrite");
        const st = tx.objectStore("b");
        st.clear();
        for (const s of dump.snaps || []) st.put(s.value, s.key);
        tx.oncomplete = () => { d.close(); res(); };
        tx.onerror = () => rej(tx.error);
      };
      q.onerror = () => rej(q.error);
    });
  }, dump);
  await pg.close();
}

// Reads the app-visible (decrypted) values of the given keys through the app's own localStorage.
export async function readAppKeys(page, keys) {
  return page.evaluate((keys) => {
    const o = {};
    for (const k of keys) {
      const v = localStorage.getItem(k);
      try { o[k] = v === null ? null : JSON.parse(v); } catch { o[k] = v; }
    }
    return o;
  }, keys);
}
