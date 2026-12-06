// Etapa 5: punctele minore din audit (L4, L6, L9, L11) verificate prin interfață.
//   node tests/app/stage5.mjs [dist-single/oncologie.html]
// L2 și L5 sunt în testele unitare (dose-step.test.ts) și în cod (erorile prinse).
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { openApp, vault, dumpRaw, TEST_PASSWORD } from "../oracle/runner.mjs";
import { toScheduler } from "../oracle/probes.mjs";
import { addAppt } from "../oracle/sched-ui.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "EȘEC"}  ${name}${!ok && detail ? "\n      " + detail : ""}`);
}
const ap = (o) => ({ cod: "Popescu Ion", tip: "Consultație", dur: 30, da: "2026-12-04", ti: "10:00", ...o });

const checks = {
  // L4: formularul ajunge în seif când fereastra se ascunde, fără să aștepte cele 500 ms.
  async L4_hidden(app) {
    const { page } = app;
    await vault(page);
    await page.evaluate(() => (location.hash = "#/"));
    await page.waitForTimeout(1200);
    await page.fill("#lastName", "Ionescu");
    // fereastra se ascunde imediat după tastare
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // înainte de cele 500 ms: scrierea criptată trebuie să fie deja în stocare
    await page.waitForTimeout(200);
    const raw = await dumpRaw(page);
    check("L4: formularul criptat în stocare la ascunderea ferestrei (înainte de 500 ms)", !!raw.ls["ocenc:clinical-treatment-data"] && !raw.ls["clinical-treatment-data"], JSON.stringify(Object.keys(raw.ls)));
  },
  // L4 + M1: o tastă apăsată în timpul blocării nu face formularul să dispară după deblocare.
  async L4_lock_keystroke(app) {
    const { page } = app;
    await vault(page);
    await page.evaluate(() => (location.hash = "#/"));
    await page.waitForTimeout(1200);
    await page.fill("#lastName", "Ionescu");
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.__ocVault.lock());
    await page.waitForTimeout(350);
    await page.keyboard.type("x");
    await page.waitForSelector("#oc-lock #p", { timeout: 20000 });
    await page.fill("#oc-lock #p", TEST_PASSWORD);
    await page.click("#oc-lock #go");
    await page.waitForSelector("#oc-lock", { state: "hidden", timeout: 20000 });
    await page.waitForTimeout(1500);
    const v = await page.inputValue("#lastName").catch(() => null);
    check("L4/M1: formularul e reluat după blocare, chiar cu o tastă apăsată în timpul blocării", !!v && v.startsWith("Ionescu"), String(v));
  },
  // L6: adresa calculatorului venită dintr-un fișier importat nu se mai deschide; butonul
  // „Calculator” al programării deschide calculatorul din aplicație.
  async L6_calc_link(app) {
    const { page, ctx } = app;
    await vault(page);
    const f = await toScheduler(page);
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "l6-")), "import.json");
    fs.writeFileSync(tmp, JSON.stringify({ v: 1, U: "https://exemplu.invalid/rau", A: [{ id: "l6a", cod: "Popescu Ion", tip: "Cură", dur: 60, da: "2026-12-04", ti: "10:00", st: "programat", trat: "Chimioterapie", prot: "AC-T (Neoadjuvant) [Breast Cancer]", pid: "ac-t-neoadj", cn: 1 }] }));
    await f.click("#im");
    await f.setInputFiles("#fl", tmp);
    await page.waitForTimeout(2500);
    check("L6: nu mai există linkul „calculator.html”", (await f.locator('a[href="calculator.html"]').count()) === 0);
    const opened = [];
    ctx.on("page", (p) => opened.push(p.url()));
    await f.locator("#sc .ev", { hasText: "Popescu Ion" }).first().click();
    await page.waitForTimeout(300);
    await f.locator('#ls button[data-a="calc"]').click();
    await page.waitForTimeout(1500);
    check("L6: nu se deschide nicio fereastră nouă", opened.length === 0, JSON.stringify(opened));
    check("L6: calculatorul se deschide în aplicație cu schema programării", /#\/\?regimen=ac-t-neoadj/.test(page.url()), page.url());
  },
  // L9: prima pornire în două ferestre deodată: un singur seif; cealaltă fereastră trece la deblocare.
  async L9_two_windows(app) {
    const { page, ctx } = app;
    const p2 = await ctx.newPage();
    await p2.goto(page.url());
    await page.waitForSelector("#oc-lock #p1");
    await p2.waitForSelector("#oc-lock #p1");
    for (const [p, pw] of [[page, TEST_PASSWORD], [p2, "alta-parola-999"]]) {
      await p.fill("#oc-lock #p1", pw);
      await p.fill("#oc-lock #p2", pw);
    }
    // ambele apasă „Creează parola” aproape deodată
    await Promise.all([page.click("#oc-lock #go"), p2.click("#oc-lock #go")]);
    await page.waitForTimeout(6000);
    const shows = async (p) => ({ code: (await p.locator("#oc-lock #cd").count()) > 0, er: (await p.locator("#oc-lock #er").innerText().catch(() => "")).trim(), unlock: (await p.locator("#oc-lock #p").count()) > 0 });
    const a = await shows(page), b = await shows(p2);
    check("L9: o singură fereastră a creat seiful", a.code !== b.code, JSON.stringify({ a, b }));
    const winner = a.code ? page : p2, loser = a.code ? p2 : page;
    const pw = a.code ? TEST_PASSWORD : "alta-parola-999";
    await winner.check("#oc-lock #ok");
    await winner.click("#oc-lock #go");
    await winner.waitForSelector("#oc-lock", { state: "hidden" });
    const f = await toScheduler(winner);
    await addAppt(winner, f, ap({}));
    await winner.waitForTimeout(1000);
    await loser.waitForTimeout(3000);
    await loser.waitForSelector("#oc-lock #p", { timeout: 15000 });
    await loser.fill("#oc-lock #p", pw);
    await loser.click("#oc-lock #go");
    await loser.waitForSelector("#oc-lock", { state: "hidden", timeout: 20000 });
    const f2 = await toScheduler(loser);
    const codes = await f2.evaluate(() => JSON.parse(localStorage.getItem("onco_programator_v1") || "[]").map((x) => x.cod));
    check("L9: cealaltă fereastră deblochează cu parola creată și vede datele", codes.includes("Popescu Ion"), JSON.stringify(codes));
    check("L9: fără erori pe pagini", !app.errors.length, app.errors.join(" / ").slice(0, 300));
    await p2.close();
  },
  // L9: fereastra care doar arată „Creează parola” trece singură la deblocare.
  async L9_switch(app) {
    const { page, ctx } = app;
    const p2 = await ctx.newPage();
    await p2.goto(page.url());
    await p2.waitForSelector("#oc-lock #p1");
    await vault(page);
    await p2.waitForTimeout(1500);
    check("L9: cealaltă fereastră arată deblocarea", (await p2.locator("#oc-lock #p").count()) > 0 && (await p2.locator("#oc-lock #p1").count()) === 0);
    await p2.close();
  },
  // L11: prima copie a zilei rămâne; copia zilei se rescrie la fiecare salvare.
  async L11_first_copy(app) {
    const { page } = app;
    await vault(page);
    const f = await toScheduler(page);
    await f.locator("#bkd summary").click().catch(() => {});
    await f.click("#dnew");
    await page.waitForTimeout(1500);
    await addAppt(page, f, ap({ cod: "Pacient Unu" }));
    await page.waitForTimeout(1500);
    await addAppt(page, f, ap({ cod: "Pacient Doi", ti: "11:00" }));
    await page.waitForTimeout(1500);
    const files = await page.evaluate(() => window.__dirFiles());
    const names = Object.keys(files).sort();
    check("L11: copia zilei și prima copie a zilei", JSON.stringify(names) === JSON.stringify(["programari-2026-12-04-prima.json", "programari-2026-12-04.json"]), JSON.stringify(names));
    const open = (t) => page.evaluate(async (t) => JSON.parse(await window.__ocVault.openFile(t)).A.map((a) => a.cod).sort(), t);
    const first = await open(files["programari-2026-12-04-prima.json"]);
    // o primă copie goală (scriere întreruptă) se rescrie
    await page.evaluate(() => window.__dirPut("programari-2026-12-04-prima.json", ""));
    await addAppt(page, f, ap({ cod: "Pacient Trei", ti: "12:00" }));
    await page.waitForTimeout(1500);
    const files2 = await page.evaluate(() => window.__dirFiles());
    check("L11: prima copie goală se rescrie", (files2["programari-2026-12-04-prima.json"] || "").length > 0);
    const day = await open(files["programari-2026-12-04.json"]);
    check("L11: prima copie nu se rescrie", !first.includes("Pacient Doi"), JSON.stringify(first));
    check("L11: copia zilei are ultima stare", day.includes("Pacient Unu") && day.includes("Pacient Doi"), JSON.stringify(day));
  },
};

for (const [name, fn] of Object.entries(checks)) {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) continue;
  // L4: ceasul curge (cu ceasul înghețat toate salvările au același moment și problema nu apare)
  const app = await openApp(FILE, { fsMock: true, onDialog: () => true, frozen: !name.startsWith("L4") });
  if (name.startsWith("L11")) {
    // folder simulat, cu „NotFoundError” pentru fișierele care lipsesc (ca în Chrome)
    const files = {};
    await app.ctx.exposeFunction("__dirPut", (n, d) => (files[n] = d));
    await app.ctx.exposeFunction("__dirHas", (n) => n in files);
    await app.ctx.exposeFunction("__dirFiles", () => files);
    await app.ctx.addInitScript(() => {
      window.showDirectoryPicker = async () => ({
        name: "copii", kind: "directory",
        getFileHandle: async (n, o) => {
          if (!(o && o.create) && !(await window.__dirHas(n))) throw new DOMException("lipsă", "NotFoundError");
          // ca în Chrome: fișierul (gol) apare imediat la creare, conținutul la închidere
          if (o && o.create && !(await window.__dirHas(n))) await window.__dirPut(n, "");
          return { name: n, getFile: async () => { const t = (await window.__dirFiles())[n] || ""; return { size: t.length, text: async () => t }; }, createWritable: async () => { let buf = ""; return { write: async (d) => void (buf = String(d)), close: async () => window.__dirPut(n, buf) }; } };
        },
        queryPermission: async () => "granted", requestPermission: async () => "granted",
      });
    });
    await app.page.reload();
  }
  try {
    await fn(app);
  } catch (e) {
    check(name, false, e.message.split("\n").slice(0, 3).join(" / "));
  }
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
