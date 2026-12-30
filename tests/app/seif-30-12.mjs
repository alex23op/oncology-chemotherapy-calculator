// Seiful după auditul din 29.12.2026: avertizarea rămâne cât timp salvările eșuează, iar o modificare făcută aici nu
// dispare când cealaltă fereastră salvează.
//   node tests/app/seif-30-12.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const set = (pg, k, v) => pg.evaluate(([k, v]) => localStorage.setItem(k, v), [k, v]);
const get = (pg, k) => pg.evaluate((k) => localStorage.getItem(k), k);
const flush = (pg) => pg.evaluate(() => window.__ocVault.flush());

{ // spațiu plin
  const app = await openApp(FILE);
  const pg = app.page;
  await vault(pg);
  let alerts = 0;
  pg.on("dialog", (d) => { if (/Spațiul de stocare/.test(d.message())) alerts++; });
  const banner = () => pg.locator("#oc-full").isVisible();
  // stocarea reală refuză scrierile cât timp `window.__full` e pornit
  await pg.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__full && String(k) !== "oc_vault") throw new DOMException("plin", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
  await set(pg, "t_a", "unu"); await flush(pg);
  check("cu spațiu: fără bandă", !(await banner()));
  await pg.evaluate(() => { window.__full = true; });
  await set(pg, "t_a", "doi"); await flush(pg); await pg.waitForTimeout(300);
  check("salvare eșuată: banda apare", await banner());
  await set(pg, "t_b", "trei"); await flush(pg); await pg.waitForTimeout(300);
  check("a doua salvare eșuată: banda rămâne, mesajul nu se repetă", (await banner()) && alerts === 1, String(alerts));
  await pg.emulateMedia({ media: "print" });
  check("banda nu se tipărește", !(await banner()));
  await pg.emulateMedia({ media: "screen" });
  await pg.evaluate(() => { window.__full = false; });
  await set(pg, "t_c", "patru"); await flush(pg); await pg.waitForTimeout(800);
  check("după eliberarea spațiului banda dispare", !(await banner()));
  await pg.reload();
  await vault(pg);
  const v = [await get(pg, "t_a"), await get(pg, "t_b"), await get(pg, "t_c")];
  check("toate modificările rămase au fost salvate", JSON.stringify(v) === '["doi","trei","patru"]', JSON.stringify(v));
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
{ // două ferestre
  const app = await openApp(FILE);
  const a = app.page;
  await vault(a);
  const b = await app.ctx.newPage();
  await b.goto(a.url());
  await vault(b);
  await set(a, "t_x", "din A"); await flush(a); await b.waitForTimeout(500);
  check("o modificare din A ajunge în B", (await get(b, "t_x")) === "din A", String(await get(b, "t_x")));
  // decriptarea din B este ținută pe loc, ca modificarea din B să cadă chiar în acel interval
  await b.evaluate(() => {
    const d = crypto.subtle.decrypt.bind(crypto.subtle);
    crypto.subtle.decrypt = async (...x) => { const r = await d(...x); await new Promise((y) => { window.__go = y; }); return r; };
  });
  await set(a, "t_x", "A nou"); await flush(a);
  await b.waitForFunction(() => window.__go, null, { polling: 50, timeout: 10000 });
  await set(b, "t_x", "B mai nou"); await flush(b);
  await b.evaluate(() => window.__go());
  await b.waitForTimeout(500);
  check("modificarea din B nu dispare", (await get(b, "t_x")) === "B mai nou", String(await get(b, "t_x")));
  check("și ajunge în A", (await get(a, "t_x")) === "B mai nou", String(await get(a, "t_x")));
  await app.close();
}
console.log(failures ? `\n${failures} verificări eșuate` : "\ntoate verificările au trecut");
process.exit(failures ? 1 : 0);
