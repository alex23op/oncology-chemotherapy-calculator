// Etapa 3: modificările de comportament ale programatorului, verificate prin interfață.
//   O8  id-urile programărilor au sufix aleator
//   O3  „Toate ciclurile” nu propune date din trecut
//   O2  fișa pe alt nume nu se adună la cumulative (avertisment)
//   O4  dozele anterioare pe CNP (mutarea celor pe nume, alegerea la omonimi)
//   zilele 8/15: butoanele, editarea, alertele, scadența ciclului următor
// Folosire: node tests/app/scheduler-stage3.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault } from "../oracle/runner.mjs";
import { addAppt } from "../oracle/sched-ui.mjs";
import { toScheduler, exportFile } from "../oracle/probes.mjs";
import { fileURLToPath } from "node:url";
const ORACLE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../oracle/.cache/harness.html");

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const POP = "1960515400012";
const POP2 = "2851231123454";
const get = (f, k) => f.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), k);
/** Pornește programatorul cu datele date (scrise prin seif, apoi pagina reîncărcată). */
async function start(data = {}, onDialog) {
  const app = await openApp(FILE, { onDialog });
  await vault(app.page);
  let f = await toScheduler(app.page);
  if (Object.keys(data).length) {
    await f.evaluate((d) => Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), data);
    await app.page.evaluate(() => window.__ocVault.flush());
    await app.page.reload();
    await vault(app.page);
    f = await toScheduler(app.page);
  }
  return { app, page: app.page, f };
}
const day = async (page, f, d) => {
  await f.fill("#gd", d);
  await f.dispatchEvent("#gd", "change");
  await page.waitForTimeout(250);
};
const open = async (page, f, d, cod) => {
  await day(page, f, d);
  await f.locator("#sc .ev", { hasText: cod }).first().click();
  await page.waitForTimeout(250);
};
const ap = (o) => ({ id: o.id, cod: "Popescu Ion", tip: "Cură", dur: 180, da: o.da, ti: "08:00", st: "programat", loc: 1, trat: "Chimioterapie", prot: "AC-T (Neoadjuvant) [Breast Cancer]", pid: "ac-t-neoadj", cn: 1, an: [], nt: "", mo: "", cln: "", ...o });

// O8
{
  const { app, page, f } = await start();
  for (const da of ["2026-12-10", "2026-12-11"]) await addAppt(page, f, { cod: "Popescu Ion", tip: "Cură", da, tr: "Chimioterapie", iv: 21, cn: 1 });
  const ids = (await get(f, "onco_programator_v1")).map((a) => a.id);
  check("O8: id-uri diferite în aceeași milisecundă (ceas înghețat)", ids.length === 2 && ids[0] !== ids[1], JSON.stringify(ids));
  check("O8: id = ceasul + 4 caractere aleatoare", ids.every((x) => /^\d{13}[a-z0-9]{4}$/.test(x)), JSON.stringify(ids));
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
// O3
{
  const { app, page, f } = await start({ onco_programator_v1: [ap({ id: "r1", da: "2026-10-01", st: "efectuat", iv: 21 })] });
  await open(page, f, "2026-10-01", "Popescu Ion");
  await f.locator('#ls button[data-a="se"]').click();
  await page.waitForTimeout(300);
  const rows = await f.locator("#srl tr").allInnerTexts();
  check("O3: primul ciclu propus nu e în trecut (azi, 04.12.2026)", /04\.12\.2026/.test(rows[1] || ""), rows[1]);
  check("O3: întârzierea afișată", /întârziere 43 zile \(scadența 22\.10\.2026\)/.test(rows[1] || ""), rows[1]);
  check("O3: următorul ciclu de la cel propus", /25\.12\.2026|28\.12\.2026/.test(rows[2] || ""), rows[2]);
  await app.close();
}
// zilele 8/15
{
  const appts = [
    ap({ id: "d1", da: "2026-11-20", st: "efectuat", iv: 21 }),
    ap({ id: "d15", da: "2026-12-04", st: "efectuat", zi: 15, dur: 60, nt: "Cetuximab – ziua 15 a ciclului 1" }),
    ap({ id: "z8", cod: "Ionescu Maria", da: "2026-12-11", zi: 8, pr: true, dur: 60, nt: "Cetuximab – ziua 8 a ciclului 2", cn: 2 }),
  ];
  const { app, page, f } = await start({ onco_programator_v1: appts });
  const alerts = await f.locator("#al2").innerText();
  check("8/15: alerta spune ziua, nu „ciclul propus”", alerts.includes("ziua 8 a ciclului 2 propusă din calculator"), alerts);
  check("8/15: scadența ciclului următor de la ziua 1 (11.12.2026), nu de la ziua 15", alerts.includes("scadentă 11.12.2026"), alerts);
  await open(page, f, "2026-12-11", "Ionescu Maria");
  const buttons = await f.locator("#ls button").allInnerTexts();
  check("8/15: fără „Calculator”, „Propune următoarea”, „Toate ciclurile” la vizita zilei 8", !buttons.some((b) => /Calculator|Propune următoarea|Toate ciclurile/.test(b)), buttons.join(","));
  check("8/15: cardul arată ziua", (await f.locator("#ls").innerText()).includes("ziua 8"));
  await f.locator('#ls button[data-a="ed"]').click();
  await page.waitForTimeout(300);
  await f.fill("#nt", "mutată la 9:00");
  await f.fill("#ti", "09:00");
  await f.click("#sv");
  await page.waitForTimeout(400);
  const z8 = (await get(f, "onco_programator_v1")).find((a) => a.id === "z8");
  check("8/15: editarea păstrează ziua 8 și nu adaugă intervalul schemei", z8.zi === 8 && z8.iv === undefined && z8.ti === "09:00" && z8.pr === true, JSON.stringify(z8));
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
// O2
{
  const sheet = { id: "s2", apptId: "a2", fullName: "Alt Nume", cnp: "", cycle: 2, regimenId: "ac-t-neoadj", regimenName: "AC-T", bsa: 2, savedAt: 1764000000000, premeds: [], drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }] };
  const { app, page, f } = await start({
    onco_programator_v1: [ap({ id: "a2", da: "2026-12-03", st: "efectuat", cn: 2 })],
    onco_sheets_v1: [sheet],
  });
  await open(page, f, "2026-12-03", "Popescu Ion");
  const card = await f.locator("#ls").innerText();
  check("O2: fișa pe alt nume semnalată pe card", card.includes("pe numele „Alt Nume”"), card);
  check("O2: dozele ei nu se adună (avertisment)", card.includes("pe alt nume: dozele nu sunt adunate"), card);
  check("O2: fără rând de doză cumulată din fișa pe alt nume", !card.includes("Doză cumulată"), card);
  await app.close();
}
// O4
{
  const prompts = [];
  const alerts = [];
  const patients = [
    { id: "p1", fullName: "Popescu Ion", firstName: "Ion", lastName: "Popescu", cnp: POP, savedAt: 1 },
    { id: "p2", fullName: "Popescu Ion", firstName: "Ion", lastName: "Popescu", cnp: POP2, savedAt: 2 },
    { id: "p3", fullName: "Stan Elena", firstName: "Elena", lastName: "Stan", cnp: "2700101400011", savedAt: 3 },
  ];
  const { app, page, f } = await start(
    { onco_patients_v1: patients, onco_programator_v1_prior: { "popescu ion": { Doxorubicin: 120 }, "stan elena": { Epirubicin: 90 }, "fara cnp": { Doxorubicin: 50 } } },
    (d) => (d.type() === "prompt" ? (prompts.push(d.message()), [POP, POP2].sort().indexOf(POP2) + 1 + "") : (d.type() === "alert" && alerts.push(d.message()), true)),
  );
  const P = await get(f, "onco_programator_v1_prior");
  check("O4: la pornire se întreabă pentru omonimi", prompts.length === 1 && prompts[0].includes("popescu ion") && prompts[0].includes(POP2), JSON.stringify(prompts));
  check(
    "O4: dozele legate de CNP-ul ales și de singurul CNP; intrările pe nume rămân (pentru versiunea veche)",
    JSON.stringify(P) === JSON.stringify({ "popescu ion": { Doxorubicin: 120 }, "stan elena": { Epirubicin: 90 }, "fara cnp": { Doxorubicin: 50 }, [`cnp:${POP2}`]: { Doxorubicin: 120 }, "cnp:2700101400011": { Epirubicin: 90 } }),
    JSON.stringify(P),
  );
  check("O4: mesaj despre legarea automată", alerts.some((m) => m.includes("legate de CNP-ul pacientului pentru: popescu ion, stan elena")), JSON.stringify(alerts));
  // a doua pornire nu mai întreabă
  await page.reload();
  await vault(page);
  const f2 = await toScheduler(page);
  check("O4: mutarea se face o singură dată", prompts.length === 1, JSON.stringify(prompts));
  // o doză nouă pentru un nume cu doi pacienți: se alege pacientul
  await f2.locator("#cumd summary").click();
  await f2.fill("#cpn", "Popescu Ion");
  await f2.selectOption("#cpk", "Epirubicin");
  await f2.fill("#cpv", "45");
  await f2.click("#cpa");
  await page.waitForTimeout(400);
  const P2 = await get(f2, "onco_programator_v1_prior");
  check("O4: doza nouă la CNP-ul ales; oglinda pe nume refăcută", P2[`cnp:${POP2}`]?.Epirubicin === 45 && P2["popescu ion"]?.Epirubicin === 45 && P2["popescu ion"]?.Doxorubicin === 120 && prompts.length === 2, JSON.stringify(P2));
  const list = await f2.locator("#cpr").innerText();
  check("O4: lista arată numele și CNP-ul; oglinzile pe nume nu apar", list.includes(`Popescu Ion, CNP ${POP2}`) && list.includes("fara cnp (pe nume)") && !list.includes("popescu ion (pe nume)"), list);
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
// Regula 6 + O4: după legarea de CNP, versiunea veche (care citește dozele anterioare după nume)
// le vede în continuare; „Copiază” lipsește la vizitele din zilele 8/15.
{
  const sheet = { id: "s1", apptId: "a1", fullName: "Popescu Ion", cnp: POP, cycle: 1, regimenId: "ac-t-neoadj", regimenName: "AC-T", bsa: 2, savedAt: 1764000000000, premeds: [], drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }] };
  const { app, page, f } = await start({
    onco_programator_v1: [ap({ id: "a1", da: "2026-12-03", st: "efectuat" }), ap({ id: "z8", da: "2026-12-10", zi: 8, dur: 60 })],
    onco_sheets_v1: [sheet],
    onco_programator_v1_prior: { "popescu ion": { Doxorubicin: 400 } },
  });
  const P = await get(f, "onco_programator_v1_prior");
  check("O4: legat automat (un singur CNP), numele păstrat", P[`cnp:${POP}`]?.Doxorubicin === 400 && P["popescu ion"]?.Doxorubicin === 400, JSON.stringify(P));
  await open(page, f, "2026-12-10", "Popescu Ion");
  check("8/15: fără „Copiază” la vizita zilei 8", !(await f.locator("#ls button").allInnerTexts()).some((b) => /Copiază/.test(b)));
  await open(page, f, "2026-12-03", "Popescu Ion");
  const card = await f.locator("#ls").innerText();
  check("O4: cardul nou arată doza anterioară (pe CNP)", card.includes("60 efectuat + 400 anterior"), card);
  const exported = await exportFile(page, f);
  await app.close();
  const o = await openApp(ORACLE, { fsMock: true });
  o.vfile.data = exported;
  await vault(o.page);
  const g = await toScheduler(o.page);
  await g.click("#fopen");
  await o.page.waitForTimeout(3000);
  await open(o.page, g, "2026-12-03", "Popescu Ion");
  const old = await g.locator("#ls").innerText();
  check("regula 6: versiunea veche vede doza anterioară după legarea de CNP", old.includes("60 efectuat + 400 anterior"), old);
  await o.close();
}
// Auditul, pasul 2: sincronizarea cu fișierul de date (o scriere pe salvare; fără suprascrierea
// modificărilor făcute în altă parte: se combină)
{
  const app = await openApp(FILE, { fsMock: true });
  const page = app.page;
  await vault(page);
  const f = await toScheduler(page);
  await f.click("#fnew");
  await page.waitForTimeout(1000);
  const w0 = app.vfile.writes;
  await addAppt(page, f, { cod: "Popescu Ion", tip: "Cură", da: "2026-12-10", tr: "Chimioterapie", iv: 21, cn: 1 });
  await page.waitForTimeout(800);
  check("audit 2: o singură scriere în fișier pe salvare", app.vfile.writes - w0 === 1, `${app.vfile.writes - w0} scrieri`);
  // altă fereastră/calculator scrie în fișier o programare nouă
  const other = await page.evaluate(async (t) => JSON.parse(await window.__ocVault.openFile(t)), app.vfile.data);
  other.A.push({ id: "extern1", cod: "Ionescu Maria", tip: "Cură", dur: 120, da: "2026-12-11", ti: "09:00", st: "programat", loc: 2, upd: Date.parse("2026-12-04T09:00:00+02:00") });
  app.vfile.data = await page.evaluate(async (o) => window.__ocVault.sealFile(JSON.stringify(o)), other);
  app.vfile.mtime += 1000;
  await page.clock.setFixedTime(Date.parse("2026-12-04T09:00:05+02:00"));
  await addAppt(page, f, { cod: "Radu Cristian", tip: "Cură", da: "2026-12-12", tr: "Chimioterapie", iv: 21, cn: 1, loc: 3 });
  await page.waitForTimeout(1500);
  const file = await page.evaluate(async (t) => JSON.parse(await window.__ocVault.openFile(t)), app.vfile.data);
  const cods = file.A.map((a) => a.cod).sort();
  check("audit 2: modificarea din altă parte nu e suprascrisă (se combină)", JSON.stringify(cods) === JSON.stringify(["Ionescu Maria", "Popescu Ion", "Radu Cristian"]), JSON.stringify(cods));
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
