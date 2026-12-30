// Calendarul pe paturi (30.12.2026), în aplicația așa cum e livrată: fără legătura cu calculatorul.
//   node tests/app/calendar-paturi.mjs [dist-single/oncologie.html] [folder pentru capturi]
import path from "node:path";
import { openApp, vault, TEST_PASSWORD } from "../oracle/runner.mjs";
import { toScheduler } from "../oracle/probes.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const SHOTS = process.argv[3];
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const KEY = "onco_programator_v1";
const list = (f) => f.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), KEY);
const by = async (f, cod) => (await list(f)).filter((a) => a.cod === cod);
const brief = (a) => a && [a.da, a.ti, a.dur, a.loc, a.tip, a.prot, a.cn, a.st].join("|");
let answer = true;
const asked = [];

const app = await openApp(FILE, { link: null, onDialog: (d) => (asked.push(d.message()), answer) });
const { page } = app;
await page.setViewportSize({ width: 1440, height: 900 });
await vault(page);
const f = await toScheduler(page);
const shot = async (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + ".png") });
/** Punctul de pe ecran pentru coloana `c` (0 = Pat 1) și ora dată. */
const at = async (c, time) => {
  const b = await f.locator(".co").nth(c).boundingBox();
  const [h, m] = time.split(":").map(Number);
  return { x: b.x + b.width / 2, y: b.y + ((h * 60 + m - 480) / 60) * 56 + 2 };
};
const drag = async (from, to) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
};
const ev = (cod) => f.locator(".co .ev", { hasText: cod });

// --- așezarea
check("3 paturi la pornire și „Alte”", (await f.locator(".ch").allInnerTexts()).map((t) => t.split("\n")[0]).join() === "Pat 1,Pat 2,Pat 3,Alte");
const hours = await f.locator(".ax span").allInnerTexts();
check("orele 08:00–20:00", hours[0] === "08:00" && hours.at(-1) === "19:00", hours.join());
for (const id of ["al", "al2", "prf", "anBox", "toxg", "iv", "fin", "tr", "cln"]) check(`#${id} nu se vede`, !(await f.locator("#" + id).isVisible()));
check("fără tipul „Analize”, cu „Rețetă”", await f.evaluate(() => { document.getElementById("add2").click(); const o = [...document.querySelectorAll("#tip option")].map((x) => x.textContent); document.getElementById("cx").click(); return o.join() === "Cură,Consultație,Imagistică,Rețetă"; }));

// --- programare nouă din clic pe calendar, doar cu numele
let p = await at(1, "09:00");
await page.mouse.click(p.x, p.y);
check("clic în calendar: patul și ora completate", (await f.inputValue("#lc")) === "2" && (await f.inputValue("#ti")) === "09:00");
await shot("formular");
await f.click("#sv");
check("fără nume nu se salvează", (await list(f)).length === 0 && /numele/.test(asked.at(-1) || ""));
await f.fill("#cod", "Popescu Ion");
await f.press("#cod", "Enter");
let [a] = await by(f, "Popescu Ion");
check("salvată cu detaliile goale", brief(a) === "2026-12-04|09:00|120|2|Cură||0|programat", brief(a));
check("fără analize", !(a.an || []).length);
// cu detalii
p = await at(0, "08:00");
await page.mouse.click(p.x, p.y);
await f.fill("#cod", "Ionescu Ana");
await f.fill("#pr", "mFOLFOX6");
await f.fill("#cn", "4");
await f.fill("#nt", "de văzut trombocitele");
await f.click("#sv");
[a] = await by(f, "Ionescu Ana");
check("cu protocol, ciclu și notițe", brief(a) === "2026-12-04|08:00|120|1|Cură|mFOLFOX6|4|programat" && a.nt === "de văzut trombocitele", brief(a));
// coloana „Alte”
p = await at(3, "10:00");
await page.mouse.click(p.x, p.y);
check("clic în „Alte”: rețetă, fără pat, 15 minute", (await f.inputValue("#tip")) === "Rețetă" && (await f.inputValue("#lc")) === "0" && (await f.inputValue("#dur")) === "15");
await f.fill("#cod", "Marin Elena");
await f.click("#sv");
check("rețeta e în „Alte”", (await f.locator(".co").nth(3).locator(".ev").count()) === 1);

// --- culoarea: după coloană, aceeași la „efectuat”
const colour = (cod) => ev(cod).evaluate((e) => getComputedStyle(e).backgroundColor);
const c1 = await colour("Ionescu Ana"), c2 = await colour("Popescu Ion"), c4 = await colour("Marin Elena");
check("culoare după coloană", new Set([c1, c2, c4]).size === 3);

// --- tragere pe alt pat și la altă oră
asked.length = 0;
let bx = await ev("Popescu Ion").boundingBox();
let to = await at(2, "11:30");
await drag({ x: bx.x + 40, y: bx.y + 10 }, { x: to.x, y: to.y + 10 });
[a] = await by(f, "Popescu Ion");
check("tras pe Pat 3, la 11:30", brief(a).startsWith("2026-12-04|11:30|120|3"), brief(a));
check("tragerea nu deschide formularul și nu întreabă", !(await f.locator("#fb").evaluate((e) => e.open)) && !asked.length, asked.join());
check("culoarea noii coloane", (await colour("Popescu Ion")) !== c2);
// lungire și scurtare
bx = await ev("Popescu Ion").boundingBox();
await drag({ x: bx.x + 60, y: bx.y + bx.height - 3 }, { x: bx.x + 60, y: bx.y + bx.height - 3 + 56 });
[a] = await by(f, "Popescu Ion");
check("lungit la 3 ore", a.dur === 180 && a.ti === "11:30", brief(a));
bx = await ev("Popescu Ion").boundingBox();
await drag({ x: bx.x + 60, y: bx.y + bx.height - 3 }, { x: bx.x + 60, y: bx.y + 5 });
[a] = await by(f, "Popescu Ion");
check("scurtat cel mult la 15 minute", a.dur === 15, brief(a));
await f.click("#undo");
[a] = await by(f, "Popescu Ion");
check("„Revino” pune durata la loc", a.dur === 180, brief(a));
// pat ocupat: întreabă; „nu” lasă programarea unde era
answer = false;
asked.length = 0;
bx = await ev("Popescu Ion").boundingBox();
to = await at(0, "08:30");
await drag({ x: bx.x + 40, y: bx.y + 10 }, { x: to.x, y: to.y + 10 });
[a] = await by(f, "Popescu Ion");
check("pat ocupat: întreabă, iar „nu” nu mută", /ocupat/.test(asked.join()) && a.loc === 3 && a.ti === "11:30", asked.join() + brief(a));
answer = true;
// renunțare cu Escape
bx = await ev("Popescu Ion").boundingBox();
await page.mouse.move(bx.x + 40, bx.y + 10);
await page.mouse.down();
await page.mouse.move(bx.x - 300, bx.y + 100, { steps: 5 });
await f.locator("body").press("Escape");
await page.mouse.up();
[a] = await by(f, "Popescu Ion");
check("Escape anulează tragerea", a.loc === 3 && a.ti === "11:30" && !(await f.locator(".gh").count()), brief(a));

// --- clic dreapta
await shot("zi");
await ev("Ionescu Ana").click({ button: "right" });
const items = await f.locator("#cm button").allInnerTexts();
check("meniul", items.join() === "Deschide,Mută în altă dată…,Copiază în altă dată…,Duplică în aceeași zi,Marchează „efectuat”,Șterge", items.join());
await f.click('#cm [data-c="copy"]');
await shot("copiere");
await f.click('#cd2 [data-k="2026-12-18"]');
let L = await by(f, "Ionescu Ana");
check("copiată: același pat, oră, protocol; ciclul și notele goale", L.length === 2 && brief(L[1]) === "2026-12-18|08:00|120|1|Cură|mFOLFOX6|0|programat" && !L[1].nt, L.map(brief).join(" "));
check("originalul e neschimbat", brief(L[0]) === "2026-12-04|08:00|120|1|Cură|mFOLFOX6|4|programat");
// mutare într-o zi în care locul e ocupat: propune altul
await ev("Popescu Ion").click({ button: "right" });
await f.click('#cm [data-c="move"]');
await f.click('#cd2 [data-m="1"]');
await f.click('#cd2 [data-m="-1"]');
await f.click('#cd2 [data-k="2026-12-07"]');
[a] = await by(f, "Popescu Ion");
check("mutată în altă dată, același pat și aceeași oră", brief(a).startsWith("2026-12-07|11:30|180|3"), brief(a));
// ziua cu locul ocupat
await f.evaluate((k) => { const l = JSON.parse(localStorage.getItem(k)); l.push({ id: "x1", cod: "Alt Pacient", tip: "Cură", da: "2026-12-08", ti: "11:00", dur: 240, loc: 3, st: "programat" }); localStorage.setItem(k, JSON.stringify(l)); window.dispatchEvent(new StorageEvent("storage", { key: k, newValue: JSON.stringify(l) })); }, KEY);
await f.fill("#gd", "2026-12-07");
await f.dispatchEvent("#gd", "change");
asked.length = 0;
await ev("Popescu Ion").click({ button: "right" });
await f.click('#cm [data-c="move"]');
await f.click('#cd2 [data-k="2026-12-08"]');
[a] = await by(f, "Popescu Ion");
check("loc ocupat în ziua aleasă: propune primul liber", /Primul loc potrivit: Pat 1, ora 11:30/.test(asked.join()) && brief(a).startsWith("2026-12-08|11:30|180|1"), asked.join() + brief(a));
// sărbătoare
asked.length = 0;
answer = false;
await f.fill("#gd", "2026-12-08");
await f.dispatchEvent("#gd", "change");
await ev("Popescu Ion").click({ button: "right" });
await f.click('#cm [data-c="move"]');
await f.click('#cd2 [data-k="2026-12-25"]');
[a] = await by(f, "Popescu Ion");
check("sărbătoare legală: întreabă", /sărbătoare/.test(asked.join()) && a.da === "2026-12-08", asked.join());
answer = true;
// duplicare
await ev("Popescu Ion").click({ button: "right" });
await f.click('#cm [data-c="dup"]');
L = await by(f, "Popescu Ion");
check("duplicată după original", L.length === 2 && brief(L[1]).startsWith("2026-12-08|14:30|180|1"), L.map(brief).join(" "));
await f.click("#undo");
// efectuat: bifă, nu se mai trage, fără „Mută”
await ev("Popescu Ion").click({ button: "right" });
await f.click('#cm [data-c="done"]');
check("bifa de „efectuat”", (await ev("Popescu Ion").innerText()).includes("✓"));
bx = await ev("Popescu Ion").boundingBox();
to = await at(1, "15:00");
await drag({ x: bx.x + 40, y: bx.y + 10 }, to);
[a] = await by(f, "Popescu Ion");
check("„efectuat” nu se trage", a.ti === "11:30" && a.loc === 1 && a.st === "efectuat", brief(a));
await ev("Popescu Ion").click({ button: "right" });
check("„efectuat”: fără „Mută”", !(await f.locator('#cm [data-c="move"]').count()));
await f.locator("body").press("Escape");
check("Escape închide meniul", !(await f.locator("#cm").isVisible()));
// formularul la o programare existentă
await ev("Popescu Ion").click();
check("clic deschide detaliile", (await f.inputValue("#cod")) === "Popescu Ion" && (await f.inputValue("#st")) === "efectuat");
await f.click("#fdl");
check("ștergere din formular", !(await by(f, "Popescu Ion")).length);
await f.click("#undo");
check("și înapoi", (await by(f, "Popescu Ion")).length === 1);

// --- paturi
await f.click("#bda");
check("+ Adaugă pat", (await f.locator(".ch").count()) === 5 && (await f.evaluate(() => localStorage.getItem("onco_programator_cap"))) === "4");
await f.click("#bdx");
check("patul gol se scoate", (await f.locator(".ch").count()) === 4);
asked.length = 0;
await f.click("#bdx");
check("patul cu programări viitoare nu se scoate", /Mutați-le/.test(asked.join()) && (await f.locator(".ch").count()) === 4, asked.join());

// --- programare în afara orelor: ziua se extinde; la una nouă se întreabă
await f.click("#td2");
asked.length = 0;
await f.click("#add2");
await f.fill("#cod", "Dobre Vasile");
await f.fill("#ti", "06:30");
await f.click("#sv");
check("în afara programului: întreabă, iar ziua se extinde", /08:00–20:00/.test(asked.join()) && (await f.locator(".ax span").first().innerText()) === "06:00", asked.join());

// --- săptămâna
await f.click("#vw");
await shot("saptamana");
check("săptămâna arată programările", (await f.locator(".wc .ev").count()) >= 3);
await f.locator(".wc .ev", { hasText: "Marin Elena" }).click();
check("clic în săptămână deschide detaliile, fără să schimbe vederea", (await f.inputValue("#cod")) === "Marin Elena" && (await f.locator(".wkg").count()) === 1);
await f.click("#cx");
await f.click("#vd");

// --- tipărirea zilei: fără analize și fără doze
await f.evaluate(() => { window.print = () => {}; });
await f.click("#mnu");
await shot("meniu");
await f.click("#prtb");
const pr = await f.locator("#prt").evaluate((e) => e.textContent);
check("„Tipărește ziua”", /Ionescu Ana/.test(pr) && /mFOLFOX6, ciclul 4/.test(pr) && !/Analize|mg/.test(pr), pr.slice(0, 200));
await f.click("#mnx");

// --- „Șterge toate datele”
const wipe = async (word, pw) => {
  await f.fill("#wpw", word);
  await f.fill("#wpp", pw);
  await f.click("#wpg");
};
await f.click("#mnu");
await f.click("#wpo");
await shot("stergere");
check("fereastra spune ce se șterge", /6 programări, 0 pacienți, 0 fișe/.test(await f.locator("#wpt").innerText()), await f.locator("#wpt").innerText());
await wipe("da", TEST_PASSWORD);
check("fără cuvântul ȘTERGE nu șterge", /ȘTERGE/.test(await f.locator("#wpe").innerText()));
await wipe("ȘTERGE", "gresita-123");
check("cu parola greșită nu șterge", /Parola/.test(await f.locator("#wpe").innerText()) && (await list(f)).length === 6);
await f.evaluate(() => { window.showSaveFilePicker = async () => { throw new DOMException("x", "AbortError"); }; });
await wipe("sterge", TEST_PASSWORD);
await page.waitForTimeout(300);
check("export anulat: nu șterge nimic", /nu s-a șters nimic/.test(await f.locator("#wpe").innerText()) && (await list(f)).length === 6);
await page.exposeFunction("__saved", (t) => { app.saved = t; });
await f.evaluate(() => { window.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (t) => window.parent.__saved(t), close: async () => {} }) }); });
// a doua fereastră deschisă și deblocată: nu are voie să scrie datele înapoi
const other = await app.ctx.newPage();
await other.goto(page.url().split("#")[0]);
await vault(other);
await page.bringToFront();
await wipe("ȘTERGE", TEST_PASSWORD);
await page.waitForSelector("#oc-lock #p2", { timeout: 20000 });
check("exportul a fost scris, criptat", typeof app.saved === "string" && app.saved.length > 100 && !app.saved.includes("Popescu"));
await other.waitForSelector("#oc-lock #p2", { timeout: 20000 });
check("și cealaltă fereastră pornește de la zero", true);
await page.waitForTimeout(800);
const left = await page.evaluate(() => Object.keys(window.localStorage));
check("stocarea e goală", left.filter((k) => /ocenc|oc_vault|onco/.test(k)).length === 0, left.join());
const copies = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open("onco_prog", 2); r.onsuccess = () => { const s = r.result.transaction(["b", "h"]); const q = s.objectStore("b").count(), w = s.objectStore("h").count(); s.oncomplete = () => res(q.result + w.result); }; }));
check("copiile și legăturile cu fișierele sunt șterse", copies === 0, String(copies));
await vault(page, "alta-parola-456");
const g = await toScheduler(page);
check("aplicația pornește de la zero, cu altă parolă", (await list(g)).length === 0 && (await g.locator(".ch").count()) === 4);
check("fără erori", app.errors.length === 0, app.errors.join(" | ").slice(0, 400));
await app.close();
console.log(failures ? `\n${failures} verificări eșuate` : "\ntoate verificările au trecut");
process.exit(failures ? 1 : 0);
