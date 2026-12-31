// Corecturile programatorului după auditul din 29.12.2026, în aplicație: ștergerile rămân, copia de siguranță la
// „Folosește fișierul”, „Toate ciclurile” cu întreținere în alt ritm, omonimii, datele imposibile.
//   node tests/app/programator-30-12.mjs [dist-single/oncologie.html]
import path from "node:path";
import { openApp, vault, dumpRaw } from "../oracle/runner.mjs";
import { toScheduler } from "../oracle/probes.mjs";

const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
const A1 = "1960515400004", A2 = "2851231120002";
const get = (pg, k) => pg.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), k);
async function start(data, o = {}) {
  const app = await openApp(FILE, { fsMock: true, ...o });
  await vault(app.page);
  await app.page.evaluate((d) => Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), data);
  await app.page.evaluate(() => window.__ocVault.flush());
  await app.page.reload();
  await vault(app.page);
  return { app, pg: app.page, f: await toScheduler(app.page) };
}
const sheet = (i, o = {}) => ({ id: "s" + i, fullName: "Test Pacient" + i, cnp: A1, regimenId: "tc-adj", regimenName: "TC", cycle: 1, bsa: 2, treatmentDate: "2026-10-0" + i, savedAt: 1.79e12 + i, drugs: [{ name: "Cyclophosphamide", dose: 1200, unit: "mg" }], premeds: [], ...o });
const patient = (cnp, first) => ({ id: cnp, firstName: first, lastName: "Test", cnp, savedAt: 1.79e12, weight: "70", weightUnit: "kg", height: "170", heightUnit: "cm", creatinine: "1", creatinineUnit: "mg/dL", sex: "male", age: "50", foNumber: "1" });
const ap = (o) => ({ cod: "Test Pacient", tip: "Cură", dur: 120, da: "2026-12-10", ti: "08:00", st: "programat", loc: 1, trat: "Chimioterapie", an: [], nt: "", mo: "", cln: "", ...o });
const day = async (pg, f, d) => {
  await f.fill("#gd", d);
  await f.dispatchEvent("#gd", "change");
  await pg.waitForTimeout(250);
};

{ // fișele și pacienții șterși
  const { app, pg, f } = await start({ onco_sheets_v1: [1, 2, 3].map((i) => sheet(i)), onco_patients_v1: [patient(A1, "Unu"), patient(A2, "Doi")], onco_programator_v1: [ap({ id: "a1", tip: "Consultație" })] });
  await f.click("#fnew");
  await pg.waitForTimeout(1500);
  await f.evaluate(() => { document.getElementById("bkd").open = true; document.getElementById("sha").click(); });
  await pg.waitForTimeout(1500);
  check("„Șterge toate fișele” le scoate și din fișierul de date", (await get(pg, "onco_sheets_v1")).length === 0 && app.vfile.writes >= 2, String(app.vfile.writes));
  await pg.evaluate(() => { location.hash = "#/"; });
  await pg.waitForTimeout(800);
  await pg.getByPlaceholder(/Caut/).first().fill("Test Unu");
  await pg.waitForTimeout(400);
  await pg.getByLabel(/terge pacientul/).first().click();
  await pg.waitForTimeout(400);
  const g = await toScheduler(pg);
  await g.click("#fopen");
  await pg.waitForTimeout(2500);
  check("după redeschiderea fișierului, fișele nu revin", (await get(pg, "onco_sheets_v1")).length === 0);
  const P = await get(pg, "onco_patients_v1");
  check("pacientul șters nu revine, celălalt rămâne", P.length === 1 && P[0].cnp === A2, JSON.stringify(P.map((x) => x.cnp)));
  check("CNP-ul șters nu rămâne în marcaj", !JSON.stringify(await get(pg, "onco_patients_v1_del")).includes(A1));
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
{ // „Folosește fișierul”: copie de siguranță întâi
  const { app, pg, f } = await start({ onco_programator_v1: [ap({ id: "a1", cod: "Om Unu" })] });
  await f.click("#fnew");
  await pg.waitForTimeout(1500);
  const file = app.vfile.data;
  await pg.evaluate((d) => localStorage.setItem("onco_programator_v1", JSON.stringify(d)), [ap({ id: "a2", cod: "Om Doi" }), ap({ id: "a3", cod: "Om Trei", loc: 2 })]);
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  const g = await toScheduler(pg);
  app.vfile.data = file;
  await g.click("#fopen");
  await pg.waitForTimeout(1500);
  await g.click("#mgf");
  await pg.waitForTimeout(2000);
  check("s-au folosit datele din fișier", (await get(pg, "onco_programator_v1")).map((x) => x.id).join() === "a1");
  check("programările din browser sunt într-o copie automată", (await dumpRaw(pg)).snaps.length === 1);
  await g.evaluate(() => { document.getElementById("bkd").open = true; });
  await pg.waitForTimeout(1200);
  check("copia are cele 2 programări", /2 programări/.test(await g.innerText("#bl")), await g.innerText("#bl"));
  await g.locator("#bl button").first().click();
  await pg.waitForTimeout(1500);
  check("copia se poate restaura", (await get(pg, "onco_programator_v1")).map((x) => x.id).sort().join() === "a2,a3");
  await app.close();
}
{ // „Toate ciclurile” la o schemă cu întreținere la 42 de zile
  const { app, pg, f } = await start({ onco_programator_v1: [ap({ id: "e5", cod: "Popa Ana", da: "2026-12-04", st: "efectuat", pid: "nccn-endometrial-002", prot: "x", cn: 5, cyn: 20, iv: 21 })] });
  await day(pg, f, "2026-12-04");
  await f.locator("#sc .ev", { hasText: "Popa Ana" }).first().click();
  await pg.waitForTimeout(250);
  await f.locator('#ls button[data-a="se"]').click();
  await pg.waitForTimeout(400);
  const t = await f.innerText("#sr");
  const d = [...t.matchAll(/(\d\d)\.(\d\d)\.(20\d\d)\t/g)].map((m) => Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5);
  check("ritmul întreținerii e anunțat", /din ciclul 7, la 42 de zile/.test(t), t.slice(0, 400));
  check("ciclul 6 și 7 la 21 de zile, apoi la 42 (± zile libere)", d[1] - d[0] >= 21 && d[1] - d[0] < 28 && d[2] - d[1] >= 42 && d[2] - d[1] < 49, JSON.stringify(d.slice(0, 5)));
  await app.close();
}
{ // omonimi: cardul arată CNP-ul, iar editarea îl păstrează
  const { app, pg, f } = await start({ onco_patients_v1: [{ ...patient(A1, "Ion"), lastName: "Popescu" }, { ...patient(A2, "Ion"), lastName: "Popescu" }], onco_programator_v1: [ap({ id: "o1", cod: "Popescu Ion", cnp: A2, pid: "tc-adj", prot: "TC [Breast Cancer]", cn: 2 })] });
  await day(pg, f, "2026-12-10");
  await f.locator("#sc .ev", { hasText: "Popescu Ion" }).first().click();
  await pg.waitForTimeout(250);
  check("cardul arată CNP-ul la omonimi", (await f.innerText("#ls")).includes("CNP " + A2));
  await f.locator('#ls button[data-a="ed"]').click();
  await f.fill("#ti", "09:30");
  await f.click("#sv");
  await pg.waitForTimeout(500);
  const [a] = await get(pg, "onco_programator_v1");
  check("editarea păstrează CNP-ul", a.cnp === A2 && a.ti === "09:30", JSON.stringify(a));
  // calculatorul deschis din programare: celălalt Popescu Ion nu e luat drept pacientul ei
  await pg.evaluate(() => { location.hash = "#/"; });
  await pg.waitForTimeout(500);
  await pg.fill("#lastName", "Popescu");
  await pg.fill("#firstName", "Ion");
  await pg.fill("#cnp", A1);
  await pg.waitForTimeout(700);
  await pg.evaluate(() => { location.hash = "#/?regimen=tc-adj&appt=o1&cycle=2"; });
  await pg.waitForTimeout(800);
  check("legătura întreabă înainte de a folosi datele altui omonim", await pg.getByTestId("link-conflict").isVisible());
  check("fără erori", app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
{ // import cu date imposibile
  const { app, pg, f } = await start({});
  await f.setInputFiles("#fl", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ v: 1, A: [ap({ id: "b1" }), ap({ id: "b2", da: "2026-13-45" }), ap({ id: "b3", ti: "99:99" })] })) });
  await pg.waitForTimeout(1500);
  check("datele imposibile sunt refuzate", (await get(pg, "onco_programator_v1")).map((x) => x.id).join() === "b1");
  check("cu mesaj", app.dialogs.some((d) => /2 programări din fișier au fost ignorate/.test(d.message)), JSON.stringify(app.dialogs.map((d) => d.message.slice(0, 90))));
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
