// Scenariile din auditul din 30.12.2026, pe aplicația exact cum e livrată (fără legătura cu programatorul).
// Defectele încă nereparate sunt în tests/audit/defecte-cunoscute.json (vezi tests/audit/README.md).
//   node tests/app/scenarii-audit.mjs [dist-single/oncologie.html] [filtru, de ex. B-01]
import fs from "node:fs";
import JSZip from "jszip";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verificari } from "../audit/defecte.mjs";
import { paginiGresite, paginiPdf } from "../audit/pdf.mjs";
import { openApp, vault } from "../oracle/runner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv[3];
const { check, defect, gata } = verificari("scenarii");
const SCHEME = new Map(JSON.parse(fs.readFileSync(path.join(root, "src/core/data/regimens.json"), "utf8")).flatMap((g) => g.regimens.map((r) => [r.id, r])));

let raspuns = true; // răspunsul la întrebările aplicației
const app = await openApp(FILE, { link: null, frozen: false, onDialog: () => raspuns });
const pg = app.page;
await pg.setViewportSize({ width: 1300, height: 1800 });
await vault(pg);

// ---- ajutoare -------------------------------------------------------------------------------
const wait = (ms) => pg.waitForTimeout(ms);
const PAS = { pacient: "Date pacient", detalii: "Detalii tratament", doze: "Calcul doze", fisa: "Revizuire & Print" };
const pas = async (nume) => {
  await pg.getByText(PAS[nume]).first().click();
  await wait(700);
};
const ls = (k) => pg.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), k);
const intrebari = () => app.dialogs.map((d) => d.message).join("\n");
// 60 de ani la 04.12.2026
const PACIENT = {
  firstName: "Test", lastName: "Fictiv", fullName: "Fictiv Test", cnp: "1660515400005", foNumber: "F-1", weight: "70", height: "175", age: "60",
  sex: "male", creatinine: "1", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", cycleNumber: 1, treatmentDate: "2026-12-04",
};
/** Pornește de la un formular completat (reluat după 3 ore) și ajunge la „Calcul doze”. */
async function start(schema, pacient = {}, { pastreaza = false, premedicatie } = {}) {
  app.dialogs.length = 0;
  await pg.evaluate(({ p, r, pastreaza, premedicatie }) => {
    if (!pastreaza) for (const k of ["onco_sheets_v1", "onco_patients_v1"]) localStorage.removeItem(k);
    localStorage.setItem("clinical-treatment-data", JSON.stringify({
      patientData: p, regimenData: { selectedRegimen: r }, ...(premedicatie ? { supportiveData: premedicatie } : {}),
      isSessionComplete: false, lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString(),
    }));
  }, { p: { ...PACIENT, ...pacient }, r: SCHEME.get(schema), pastreaza, premedicatie });
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  await pg.getByText("Reia datele").click();
  await wait(400);
  await pas("doze");
}
/** Textul rândurilor de medicamente de la „Calcul doze”. */
const doze = () => pg.evaluate(() => [...document.querySelectorAll("h4.font-medium")].map((h) => h.closest(".border.rounded-lg")?.innerText.replace(/\n+/g, " | ")).filter(Boolean));
const ecranDoze = () => pg.evaluate(() => document.querySelector('[data-testid="save-doses"]').closest(".w-full").innerText);
const genereaza = async () => {
  const b = pg.getByText("Generează fișa tratament").last();
  if (!(await b.isEnabled())) return false;
  await b.click();
  await wait(700);
  return true;
};
const fise = async () => {
  await pas("fisa");
  return pg.evaluate(() => [...document.querySelectorAll("#protocol-print .ms")].map((e) => e.innerText));
};
const salveaza = async () => {
  await pg.getByText("Salvează dozele").last().click();
  await wait(400);
};
const editeaza = async () => {
  await pg.getByText("Editează").first().click();
  await wait(200);
};
const primaDoza = async () => {
  await pg.getByTestId("dose-choice-0").getByRole("button").first().click();
  await wait(200);
};
/** Doza finală din rândul de fișă care are doza de schemă dată. */
const dozaPeFisa = (fisa, schema) => (fisa.match(new RegExp(`\\t${schema.replace(/[/.]/g, "\\$&")}\\t([^\\t]+)`)) || [])[1];
const fisaNoua = async () => {
  await pg.getByTestId("new-sheet-review").click();
  await wait(200);
  await pg.getByTestId("new-sheet-ok").click();
  await wait(700);
};
/** Alege pacientul salvat; întoarce textul ferestrei de confirmare. */
const alegePacientul = async () => {
  await pg.getByTestId("patient-search-input").fill("Fictiv");
  await wait(300);
  await pg.getByTestId("patient-result").first().click();
  await wait(600);
  const text = await pg.getByTestId("confirm-patient-values").innerText();
  await pg.getByTestId("confirm-patient-ok").click();
  await wait(700);
  return text;
};
const pev = (medicamente, n = 1, note = "") => ({
  emetogenicRiskLevel: "high", selectedPremedications: [], selectedAntiemetics: [],
  groupedPremedications: { individual: [], groups: Array.from({ length: n }, (_, i) => ({ id: `group-${i + 1}`, solvent: "Normal Saline 0.9% 100 mL", notes: note, medications: medicamente })) },
});
const med = (name, dosage, unit, extra = {}) => ({ name, dosage, unit, route: "IV", timing: "", category: "other", ...extra });

// ---- scenarii -------------------------------------------------------------------------------
const S = {
  async "B-01 reducerea preluată la ciclul următor"() {
    await start("gi-colorectal-003");
    await editeaza();
    await pg.getByLabel(/procentul de reducere pentru 5-Fluorouracil/i).nth(1).fill("25");
    await wait(200);
    await salveaza();
    await pas("detalii");
    await pg.fill("#cycle-number", "2");
    await pg.locator("#cycle-number").blur();
    await wait(600);
    await pas("doze");
    await pg.getByTestId("dose-carried-apply").click();
    await wait(400);
    await genereaza();
    const [f] = await fise();
    const d = [(/400 mg\/m²\t([\d.]+ mg)\tBolus/.exec(f) || [])[1], (/2400 mg\/m²\t([\d.]+ mg)/.exec(f) || [])[1]];
    defect("B-01", d[0] === "739.3 mg" && d[1] === "3326.7 mg", d[0] === "554.4 mg" && d[1] === "4435.5 mg", d);
  },
  async "B-01 reducerea fără rând sigur nu se aplică"() {
    // trastuzumabul are altă doză de la ciclul 2 (încărcare, apoi întreținere); docetaxelul, aceeași
    await start("breast-tcph-adj");
    for (let k = 0; k < 8; k++) {
      const b = pg.getByTestId(`dose-choice-${k}`);
      if (await b.count()) await b.getByRole("button", { name: /recomandat/ }).first().click();
      await wait(100);
    }
    await editeaza();
    await pg.getByLabel(/procentul de reducere pentru Docetaxel/i).first().fill("25");
    await pg.getByLabel(/procentul de reducere pentru Trastuzumab/i).first().fill("10");
    await wait(200);
    await salveaza();
    await pas("detalii");
    await pg.fill("#cycle-number", "2");
    await pg.locator("#cycle-number").blur();
    await wait(600);
    await pas("doze");
    const anunt = await pg.getByTestId("dose-carried").innerText();
    check("anunțul spune medicamentul și doza din schemă", /Docetaxel 75 mg\/m² −25%/.test(anunt) && /Trastuzumab 8 mg\/kg −10%/.test(anunt), anunt);
    await pg.getByTestId("dose-carried-apply").click();
    await wait(400);
    const ramas = await pg.getByTestId("dose-carried-left").innerText();
    check("trastuzumab: nu se aplică, medicul vede ce a rămas de făcut", /Trastuzumab 8 mg\/kg −10%/.test(ramas) && !/Docetaxel/.test(ramas), ramas);
    const rand = (n) => doze().then((d) => d.find((x) => x.startsWith(n)) || "");
    check("docetaxel: reducerea se aplică", /Reducere: 25%/.test(await rand("Docetaxel")), await rand("Docetaxel"));
    check("trastuzumab: fără reducere", !/Reducere: \d/.test(await rand("Trastuzumab")), await rand("Trastuzumab"));
    // mesajul rămâne după reîncărcarea paginii, până la „Am văzut” (formularul se salvează cu o mică întârziere)
    await wait(1500);
    await pg.evaluate(() => window.__ocVault.flush());
    await pg.reload();
    await vault(pg);
    if (await pg.getByText("Reia datele").count()) await pg.getByText("Reia datele").click();
    await wait(500);
    await pas("doze");
    check("mesajul rămâne după reîncărcare", (await pg.getByTestId("dose-carried-left").count()) === 1);
    await pg.getByTestId("dose-carried-left-ok").click();
    await wait(300);
    check("„Am văzut” închide mesajul", (await pg.getByTestId("dose-carried-left").count()) === 0);
    for (let k = 0; k < 8; k++) {
      const b = pg.getByTestId(`dose-choice-${k}`);
      if (await b.count()) await b.getByRole("button", { name: /recomandat/ }).first().click();
      await wait(100);
    }
    await genereaza();
    const [f] = await fise();
    check("pe fișă: docetaxel 104 mg, trastuzumab 420 mg", dozaPeFisa(f, "75 mg/m²") === "104 mg" && dozaPeFisa(f, "6 mg/kg") === "420 mg", f);
  },
  async "B-02 plafonul de 2 m² și creatinina pacientului salvat"() {
    await start("docetaxel-met", { weight: "110", height: "185", bsaCapEnabled: true });
    await primaDoza();
    await genereaza();
    const [p] = await ls("onco_patients_v1");
    defect("B-02 creatinina rămâne la pacientul salvat", p?.creatinine === "1" && p?.creatinineDate === "2026-12-04", p?.creatinine === "", p);
    const [f1] = await fise();
    check("plafonul de 2 m²: docetaxel 150 mg, scris pe fișă", dozaPeFisa(f1, "75 mg/m²") === "150 mg" && /plafon 2 m²; calculată 2\.33 m²/.test(f1), f1.slice(0, 600));
    // ciclul următor: pacientul se alege din lista salvată
    await fisaNoua();
    const text = await alegePacientul();
    defect("B-02 fereastra de confirmare arată plafonul", /Plafon de 2 m²[^\n]*pornit/.test(text), /Greutate: 110 kg/.test(text), text);
    check("fereastra arată ultima creatinină, cu data ei", /Creatinină: 1 mg\/dL \(04\.12\.2026\)/.test(text), text);
    check("rămâne la pasul 1, cu cursorul pe creatinină", (await pg.locator("#creatinine").count()) === 1 && (await pg.evaluate(() => document.activeElement?.id)) === "creatinine");
    check("creatinina e goală, iar ultima valoare apare alături", (await pg.inputValue("#creatinine")) === "" && /Completați valoarea de azi.*1 mg\/dL, din 04\.12\.2026/.test(await pg.getByTestId("previous-creatinine").innerText()));
    defect("B-02 plafonul nu se pierde după generare", (await pg.locator("#bsaCapEnabled").getAttribute("aria-checked")) === "true", (await pg.inputValue("#weight")) === "110", "plafonul s-a oprit");
    // salvat cu creatinina goală: ultima valoare nu se șterge
    await pg.getByTestId("patient-save-current").click();
    await wait(400);
    check("salvat fără creatinină, pacientul păstrează ultima valoare", (await ls("onco_patients_v1"))[0]?.creatinine === "1");
    await pg.fill("#creatinine", "1.4");
    await wait(600);
    check("după completare, avertismentul dispare", !/Completați/.test(await pg.getByTestId("previous-creatinine").innerText()));
    await pas("doze");
    await primaDoza();
    await genereaza();
    const [f2] = await fise();
    check("ciclul 2: tot 150 mg", dozaPeFisa(f2, "75 mg/m²") === "150 mg" && /CICLUL\n2/.test(f2), f2.slice(0, 300));
    const q = await ls("onco_patients_v1");
    check("un singur pacient salvat, cu creatinina nouă și plafonul", q.length === 1 && q[0].creatinine === "1.4" && q[0].bsaCapEnabled === true, q);
  },
  async "plafonul de 2 m², sub și peste"() {
    for (const [kg, cm, plafon, sc, doza] of [["80", "180", true, "2 m²", "149.7 mg"], ["83", "178", false, "2.01 m²", "150.9 mg"], ["83", "178", true, "2 m² (plafon 2 m²; calculată 2.01 m²)", "150 mg"], ["110", "185", false, "2.33 m²", "174.9 mg"]]) {
      await start("docetaxel-met", { weight: kg, height: cm, bsaCapEnabled: plafon });
      await primaDoza();
      const ecran = await ecranDoze();
      await genereaza();
      const [f] = await fise();
      const d = [(/Suprafață corporală\t([^\t]+)/.exec(f) || [])[1], dozaPeFisa(f, "75 mg/m²")];
      check(`${kg} kg, ${cm} cm, plafon ${plafon ? "pornit" : "oprit"}`, d[0] === sc && d[1] === doza, d);
      if (kg === "110") defect("P-07", ecran.includes(`Suprafață corporală folosită: ${sc}`), /174\.8/.test(ecran), ecran.slice(0, 200));
      else check(`„Calcul doze” arată suprafața: ${sc}`, ecran.includes(`Suprafață corporală folosită: ${sc}`), ecran.slice(0, 200));
    }
  },
  async "B-03 doza finală „1.500”"() {
    const peFisa = {};
    for (const v of ["1.500", "1500", "1.234,5"]) {
      await start("gemcitabine-carboplatin-met");
      await editeaza();
      const c = pg.getByLabel(/doza finală pentru Gemcitabin/i).first();
      await c.fill(v);
      await c.blur();
      await wait(300);
      const avertisment = await pg.evaluate(() => [...document.querySelectorAll("[data-sonner-toast], [role=alert]")].map((x) => x.innerText).join("\n"));
      await salveaza();
      const ok = await genereaza();
      peFisa[v] = ok ? dozaPeFisa((await fise())[0], "1000 mg/m²") : "negenerată";
      // corect: medicul e întrebat sau avertizat despre doză (pragul îl alege medicul), ori fișa nu iese
      if (v === "1.500") defect("B-03", !ok || /gemcitabin/i.test(intrebari() + avertisment), peFisa[v] === "1.5 mg", [peFisa[v], intrebari()]);
    }
    // decizia medicului (31.12.2026): scădere de 50% fără întrebare, de 51% cu întrebare; „Anulează” oprește fișa
    for (const [pct, intreaba] of [["50", false], ["51", true]]) {
      await start("tc-adj", {}, { premedicatie: pev([med("Dexametazonă", "8", "mg")]) });
      await editeaza();
      await pg.getByLabel(/procentul de reducere/i).first().fill(pct);
      await wait(200);
      await salveaza();
      raspuns = !intreaba;
      await genereaza();
      raspuns = true;
      check(`reducere de ${pct}%: ${intreaba ? "întreabă, iar „Anulează” oprește fișa" : "fără întrebare"}`, /mai mică decât cea calculată/.test(intrebari()) === intreaba && (await ls("onco_sheets_v1")).length === (intreaba ? 0 : 1), intrebari());
    }
    check("„1500” și „1.234,5” ajung întregi pe fișă", peFisa["1500"] === "1500 mg" && peFisa["1.234,5"] === "1234.5 mg", peFisa);
  },
  async "B-04 paginile fișei tipărite"() {
    const lung = { firstName: "Alexandru-Constantin Mihail Ștefan", lastName: "Fictivescu-Popîrțăceanu", fullName: "Fictivescu-Popîrțăceanu Alexandru-Constantin Mihail Ștefan", foNumber: "F-12345" };
    const cine = { nume: lung.fullName, cnp: PACIENT.cnp, fo: "F.O. F-12345" };
    const meds = [med("Dexametazonă", "8", "mg"), med("Ondansetron", "8", "mg"), med("Famotidină", "20", "mg")];
    const parti = async (f) => {
      const zip = await JSZip.loadAsync(fs.readFileSync(f));
      const text = async (n) => (await zip.file(n).async("string")).replace(/<w:instrText[^>]*>/g, " ").replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ");
      const nume = Object.keys(zip.files);
      return { antet: await Promise.all(nume.filter((n) => /word\/header\d+\.xml/.test(n)).map(text)), subsol: await Promise.all(nume.filter((n) => /word\/footer\d+\.xml/.test(n)).map(text)) };
    };
    // o fișă lungă, apoi o schemă cu trei fișe (zilele 1, 8, 15), și pe ecran îngust
    for (const [schema, nPev, fiseAsteptate, latime] of [["gi-colorectal-folfoxiri-bev", 4, 1, 1300], ["tcap-neoadj", 5, 3, 700]]) {
      await pg.setViewportSize({ width: latime, height: 1800 });
      await start(schema, lung, { premedicatie: pev(meds, nPev, "Observație fictivă, pentru o fișă lungă.") });
      await genereaza();
      const ecran = await fise();
      const pagini = await paginiPdf(pg);
      check(`${schema}: ${fiseAsteptate} fișe, prima pe cel puțin 2 pagini`, ecran.length === fiseAsteptate && pagini.length > fiseAsteptate, [ecran.length, pagini.length]);
      const rele = paginiGresite(pagini, cine, fiseAsteptate);
      check(`${schema}: fiecare pagină are pacientul, CNP-ul, F.O. și „pagina X din Y” pe fișă`, rele.length === 0, rele);
      const a2 = pagini[1].replace(/\s+/g, " ");
      check(`${schema}: pagina 2 începe cu pacientul, apoi schema, ciclul, ziua și data`, a2.trim().startsWith(cine.nume) && / · C1 Z1 · 04\.12\.2026/.test(a2.slice(0, 260)), a2.slice(0, 260));
      // la fișa lungă, medicamentele continuă pe pagina 2; la cealaltă, acolo rămân doar observațiile și semnăturile
      if (schema === "gi-colorectal-folfoxiri-bev") check(`${schema}: capul de tabel se repetă`, /\(continuare\)\s+NR\.\s+MEDICAMENT/i.test(a2), a2.slice(0, 400));
      // niciun rând pierdut sau dublat la împărțire
      const tot = pagini.join(" ").replace(/\s+/g, " ");
      const premed = tot.split("Dexametazonă").length - 1;
      check(`${schema}: premedicația apare o singură dată`, premed === nPev, premed);
      check(`${schema}: după tipărire, ecranul e ca înainte`, (await pg.locator(".ms-pages").count()) === 0 && JSON.stringify(await pg.evaluate(() => [...document.querySelectorAll("#protocol-print .ms")].map((e) => e.innerText))) === JSON.stringify(ecran));
      const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
      const w = await parti(await dl.path());
      check(`${schema}: Word, antetul paginilor următoare`, w.antet.filter((t) => t.includes(cine.nume) && t.includes(cine.cnp) && t.includes(cine.fo) && / · C1 Z\d+ · /.test(t) && /\.12\.2026/.test(t)).length === fiseAsteptate, w.antet);
      const total = fiseAsteptate === 1 ? "NUMPAGES" : "SECTIONPAGES";
      check(`${schema}: Word, subsolul fiecărei pagini`, w.subsol.length === 2 * fiseAsteptate && w.subsol.every((t) => t.includes(cine.cnp) && new RegExp(`pagina\\s+PAGE\\s+din\\s+${total}`).test(t)), w.subsol);
      await wait(1500);
    }
    await pg.setViewportSize({ width: 1300, height: 1800 });
  },
  async "B-05 unitatea bleomicinei"() {
    await start("gu-101");
    const rand = (await doze())[0];
    await genereaza();
    const [f] = await fise();
    // decizia medicului (31.12.2026): UI; 30 de unități USP = 30 000 UI
    check("B-05 pe fișă: 30 000 UI, la doza din schemă și la doza finală", dozaPeFisa(f, "30\u00a0000\u00a0UI") === "30\u00a0000\u00a0UI", f);
    check("B-05 pe ecran: aceeași unitate", /Doză calculată \| 30\s000\sUI/.test(rand) && /Doză finală \| 30\s000\sUI/.test(rand) && !/\d mg/.test(rand) && !/unități(?! USP)/.test(rand), rand.slice(0, 300));
    check("B-05 fișa salvată rămâne în unități (ca fișele vechi)", (await ls("onco_sheets_v1")).every((s) => s.drugs.some((d) => d.name === "Bleomycin" && d.dose === 30 && d.unit === "units")));
    // doza se scrie în UI, și în zilele 8 și 15
    await start("gu-101");
    await editeaza();
    const camp = pg.getByLabel(/doza finală pentru/i).first();
    check("B-05 câmpul dozei e în UI", (await camp.inputValue()) === "30000" && /Doză finală \(UI\)/.test((await doze())[0]), await camp.inputValue());
    await camp.fill("22500");
    for (const z of [8, 15]) await pg.getByTestId(`extra-dose-0-${z}`).fill("22 500");
    await wait(200);
    await salveaza();
    await genereaza();
    const f3 = await fise();
    check("B-05 22 500 UI pe toate cele trei fișe", f3.length === 3 && f3.every((x) => dozaPeFisa(x, "30\u00a0000\u00a0UI") === "22\u00a0500\u00a0UI"), f3.map((x) => dozaPeFisa(x, "30\u00a0000\u00a0UI")));
    // „30”, din obișnuință: aplicația întreabă, iar „Anulează” oprește fișa
    await start("gu-101");
    await editeaza();
    await pg.getByLabel(/doza finală pentru/i).first().fill("30");
    await wait(200);
    await salveaza();
    raspuns = false;
    await genereaza();
    raspuns = true;
    check("B-05 „30” scris în loc de 30000: întrebare, iar fișa nu se generează", /doza finală, 30\sUI, este cu 99\.9% mai mică decât cea calculată, 30\s000\sUI/.test(intrebari()) && (await ls("onco_sheets_v1")).length === 0, intrebari());
  },
  async "B-06 doza pe zi și conținutul pompei"() {
    const sp = (t) => t.replace(/\u00a0/g, " ");
    const rand5fu = async () => sp((await doze()).find((x) => /^5-Fluorouracil/.test(x)) || "");
    const fisa = async () => sp((await fise())[0]);
    await start("00315a");
    check("pe ecran: 1848.1 mg/zi × 4 zile = 7392.4 mg în pompă", /1848\.1 mg\/zi \| × 4 zile = 7392\.4 mg în pompă/.test(await rand5fu()), await rand5fu());
    // doza redusă de medic: totalul se schimbă odată cu ea, pe ecran, pe fișă și în Word
    await editeaza();
    check("la „Editează”, câmpul spune că doza e pe zi", /Doză finală \(mg\/zi\)/.test(await rand5fu()), await rand5fu());
    await pg.getByLabel(/doza finală pentru 5-Fluorouracil/i).fill("1500");
    await wait(200);
    await salveaza();
    check("pe ecran, după reducere: 6000 mg în pompă", /1500 mg\/zi \| × 4 zile = 6000 mg în pompă/.test(await rand5fu()), await rand5fu());
    await genereaza();
    const f = await fisa();
    check("pe fișă: 1000 mg/m²/zi, 1500 mg/zi × 4 zile = 6000 mg în pompă, 24 de ore pe zi, 4 zile", /1000 mg\/m²\/zi\t1500 mg\/zi\n× 4 zile = 6000 mg în pompă\s+Pompă elastomerică\t24 de ore pe zi, 4 zile/.test(f), f.slice(400, 1500).replace(/\n/g, "⏎"));
    check("în fișa salvată rămâne doza pe zi", (await ls("onco_sheets_v1"))[0].drugs.some((d) => d.name === "5-Fluorouracil" && d.dose === 1500));
    const pdf = (await paginiPdf(pg)).join(" ").replace(/\s+/g, " ");
    check("în PDF: × 4 zile = 6000 mg în pompă", /× 4 zile = 6000 mg în pompă/.test(pdf), pdf.slice(0, 1500));
    const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
    const word = (await (await JSZip.loadAsync(fs.readFileSync(await dl.path()))).file("word/document.xml").async("string")).replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ");
    check("în Word: 1500 mg/zi, × 4 zile = 6000 mg în pompă", /1500 mg\/zi\n× 4 zile = 6000 mg în pompă\n/.test(word), word.slice(0, 1500));
    await wait(1500);
    await start("gi-008");
    await genereaza();
    const flot = await fisa();
    check("FLOT: 5-FU 4805.2 mg, doza totală, 24 h", /4805\.2 mg\ndoza totală\s+Pompă elastomerică\t24 h, din ziua 1/.test(flot), flot.slice(400, 1700).replace(/\n/g, "⏎"));
    await start("gu-vip");
    await genereaza();
    const vip = await fisa();
    check("mesna: 443.6 mg × 3 pe zi", /240 mg\/m²\t443\.6 mg × 3 pe zi\t/.test(vip), vip.slice(400));
  },
  async "B-07, B-08 volumul"() {
    await start("gi-colorectal-folfoxiri", { weight: "35", height: "145" });
    await genereaza();
    const [f] = await fise();
    // decizia medicului (01.01.2027): oxaliplatina mereu în 500 mL; nota cu 250 mL a fost scoasă
    const [, mg, vol] = /85 mg\/m²\t([\d.]+) mg\tGlucoză 5% (\d+) mL/.exec(f) || [];
    check("B-07 o singură valoare: oxaliplatină 102.1 mg în 500 mL, fără nota cu 250 mL", mg === "102.1" && vol === "500" && !/250 mL glucoză/.test(f) && /Înaintea 5-FU/.test(f), [mg, vol, f.slice(400, 1200)]);
    await start("gyn-ovarian-carbo-pld");
    await editeaza();
    const v = {};
    for (const x of ["89.9", "90", "90.1"]) {
      await pg.getByLabel(/doza finală pentru/i).first().fill(x);
      await wait(250);
      v[x] = (await pg.getByTestId("dose-volume").first().innerText()).trim();
    }
    check("doxorubicină lipozomală: sub 90 mg 250 mL, peste 90 mg 500 mL", v["89.9"] === "250 mL" && v["90.1"] === "500 mL", v);
    check("B-08 doxorubicină lipozomală: la exact 90 mg, 500 mL", v["90"] === "500 mL", v);
    // volumele schimbate de medic la 01.01.2027, și avertismentul de diluție (doar pe ecran)
    await start("nccn-sclc-2l-001");
    const avert = pg.getByTestId("solvent-diluted-0");
    check("topotecan 250 mL: avertisment pe ecran", /11(\.\d)? µg\/mL în 250 mL, sub intervalul din RCP: 25–50 µg\/mL/.test(await avert.innerText()), await avert.innerText());
    await genereaza();
    check("fără întrebare și fără nota pe fișă", !/Concentrație/.test(intrebari()) && !/Concentrație/.test((await fise())[0]), intrebari());
    for (const [schema, medicament] of [["tc-adj", "Docetaxel"], ["00419a", "Carboplatină"]]) {
      await start(schema);
      await genereaza();
      const t = (await fise())[0];
      check(`${schema}: ${medicament} în 500 mL`, new RegExp(`${medicament}[\\s\\S]*?\\d mg\\t(NaCl 0,9%|Glucoză 5%) 500 mL`).test(t), t.slice(400, 1200));
    }
  },
  async "B-09 dozele premedicației"() {
    await start("gu-vip", {}, { premedicatie: pev([med("Dexrazoxan", "300", "mg/m²"), med("Dexametazonă", "8", "mg", { unitCount: 2, unitType: "fiole" })]) });
    await genereaza();
    const [f] = await fise();
    // celula medicamentului, apoi doza cu cele două rânduri ale ei
    const dupa = (n) => f.slice(f.indexOf(n), f.indexOf(n) + 140).replace(/\s+/g, " ");
    check("B-09 doza pe m² este și calculată", /^Dexrazoxan 554\.4 mg 300 mg\/m²; 2\.22 flacoane de 250 mg/.test(dupa("Dexrazoxan")), dupa("Dexrazoxan"));
    check("B-09 lângă fiole rămâne doza în mg", /^Dexametazonă 16 mg 2 fiole de 8 mg/.test(dupa("Dexametazonă")), dupa("Dexametazonă"));
    const [salvata] = await ls("onco_sheets_v1");
    check("B-09 și pe lista pentru farmacie", JSON.stringify(salvata.premeds) === JSON.stringify(["Dexrazoxan 554.4 mg (300 mg/m²; 2.22 flacoane de 250 mg)", "Dexametazonă 16 mg (2 fiole de 8 mg)"]), JSON.stringify(salvata.premeds));
    check("premedicație aleasă: nicio întrebare", app.dialogs.length === 0, intrebari());
  },
  async "B-09 câmpurile dozei"() {
    await start("tc-adj");
    await pg.getByText("Îngrijiri suportive").first().click();
    await wait(700);
    await pg.locator("main button:visible").filter({ hasText: /^Adaugă PEV nou$/ }).first().click();
    await wait(200);
    for (const n of ["Dexametazonă", "Atropină", "Dexrazoxan"]) {
      await pg.getByText("Selectează medicamente pentru acest PEV...").first().click();
      await pg.getByPlaceholder(/Caut/i).last().fill(n);
      await wait(150);
      await pg.getByText(n, { exact: true }).last().click();
      await pg.keyboard.press("Escape");
      await wait(200);
    }
    const camp = (c, n) => pg.getByLabel(`${c} ${n}`, { exact: true });
    const val = (c, n) => camp(c, n).inputValue();
    check("doza din catalog și fiola din listă", (await val("Doză totală", "Dexametazonă")) === "8" && (await val("Număr de unități", "Dexametazonă")) === "1" && (await val("Conținut", "Dexametazonă")) === "8");
    await camp("Doză totală", "Dexametazonă").fill("20");
    check("20 mg → 2.5 fiole", (await val("Număr de unități", "Dexametazonă")) === "2.5", await val("Număr de unități", "Dexametazonă"));
    await camp("Număr de unități", "Dexametazonă").fill("1,5");
    check("1,5 fiole → 12 mg", (await val("Doză totală", "Dexametazonă")) === "12", await val("Doză totală", "Dexametazonă"));
    await camp("Doză totală", "Dexametazonă").fill("20");
    check("interval în catalog: doza rămâne goală, cu mesaj", (await val("Doză totală", "Atropină")) === "" && /Doza din catalog: 0\.25-1 mg; 1 fiolă are 1 mg/.test(await pg.getByTestId("premed-missing").innerText()));
    check("300 mg/m²: calculată singură", (await val("Doză totală", "Dexrazoxan")) === "554.4", await val("Doză totală", "Dexrazoxan"));
    await pas("doze");
    await genereaza();
    check("doza nescrisă: întrebare, apoi „doză necompletată” pe fișă", /Premedicație fără doză: Atropină\./.test(intrebari()) && /Atropină\s+doză necompletată/.test((await fise())[0]), intrebari());
    check("pe fișă: 20 mg, apoi fiolele", /Dexametazonă\s+20 mg\s+2\.5 fiole de 8 mg/.test((await fise())[0]), (await fise())[0]);
  },
  async "B-10 fără premedicație în ziua 1"() {
    await start("carboplatin-paclitaxel-met");
    raspuns = false;
    await genereaza();
    check("B-10: „Anulează” oprește fișa", (await ls("onco_sheets_v1")).length === 0);
    check("B-10", /Nu e aleasă nicio premedicație/.test(intrebari()), intrebari());
    raspuns = true;
    await genereaza();
    const [f] = await fise();
    check("B-10: pe fișă scrie că nu s-a ales", /Premedicație: NEALEASĂ/.test(f), f);
    check("paclitaxel: filtrul și linia, sub medicament", (f.match(/filtru ≤ 0\.22 µm, linie fără PVC/g) || []).length === 1 && /Paclitaxel[\s\S]{0,80}filtru ≤ 0\.22/.test(f), f);
  },
  async "B-11 plafonul de 125 mL/min"() {
    await start("carboplatin-paclitaxel-met", { age: "30", weight: "95", creatinine: "0.8" });
    const rand = (await doze()).find((x) => /Carboplat/.test(x)) || "";
    await genereaza();
    const [f] = await fise();
    check("carboplatina la clearance 181: 900 mg", dozaPeFisa(f, "AUC 6") === "900 mg", dozaPeFisa(f, "AUC 6"));
    check("B-11 pe ecran", /AUC 6 × \(125 \+ 25\); clearance 181, plafonat la 125 mL\/min/.test(rand), rand.slice(0, 300));
    check("B-11 pe fișă", /AUC 6 × \(125 \+ 25\); clearance 181, plafonat la 125 mL\/min/.test(f) && /181 mL\/min/.test(f), f);
  },
  async "B-12 numerele de pe ecran și de pe fișă"() {
    await start("gu-101");
    const rand = (await doze()).join("\n");
    await genereaza();
    const [f] = await fise();
    check("B-12 mii fără punct", !/\d\.000/.test(f) && /30\s000\sUI/.test(f), f);
    check("B-12 fără zero la final", !/\d\.\d*0 (mg|m²)/.test(rand + f) && /740 mg|185 mg|\d mg/.test(rand), (/[\d.]+0 mg/.exec(rand) || [])[0]);
  },
  async "B-13 fișa care nu se poate salva"() {
    await start("tc-adj");
    await pg.evaluate(() => {
      const scrie = localStorage.setItem.bind(localStorage);
      Object.defineProperty(localStorage, "setItem", { configurable: true, value: (k, v) => {
        if (!window.__salveaza && /onco_sheets/.test(k)) throw new Error("eroare de test");
        return scrie(k, v);
      } });
    });
    await genereaza();
    const text = await pg.evaluate(() => document.body.innerText);
    check("eroarea de test chiar oprește salvarea", (await ls("onco_sheets_v1")).length === 0);
check("B-13: fără mesajul de succes", !/generată cu succes/.test(text), text.slice(-300));
    check("B-13", /Fișa NU a fost salvată/.test(text), text.slice(0, 300));
    await pas("fisa");
    const mesaj = pg.getByTestId("sheet-not-saved");
    check("B-13: mesajul rămâne la „Revizuire & Print”", /Fișa NU a fost salvată\. Dozele cumulative vor fi incomplete/.test(await mesaj.innerText()));
    await mesaj.getByRole("button").click();
    await wait(400);
    check("B-13: a doua încercare nereușită păstrează mesajul", await mesaj.isVisible());
    await pg.evaluate(() => void (window.__salveaza = true));
    await mesaj.getByRole("button").click();
    await wait(400);
    check("B-13: „Salvează din nou” salvează fișa și scoate mesajul", (await ls("onco_sheets_v1")).length === 1 && !(await mesaj.count()), JSON.stringify(await ls("onco_sheets_v1")));
  },
  async "B-15 ora generării"() {
    await start("tc-adj");
    await genereaza();
    const ora = (f) => (/Generat ([^·]+)/.exec(f) || [])[1];
    const a = ora((await fise())[0]);
    await wait(2500);
    await pas("detalii");
    const b = ora((await fise())[0]);
check("B-15", !!a && a === b, [a, b]);
  },
  async "P-06, P-08 confirmările și numărul fișei"() {
    await start("tc-adj", { creatinine: "" });
    await genereaza();
    const [f] = await fise();
    const nr = async () => (/Fișa nr\. (\d{6}), generată/.exec(await pg.getByTestId("sheet-stamp").innerText()) || [])[1];
    const n1 = await nr();
    const ora = (/Generat ([^·]+) ·/.exec(f) || [])[1];
    const [s1] = await ls("onco_sheets_v1");
    check("P-06: confirmările sunt în fișa salvată", s1.confirmations?.length === 2 && /^Creatinina nu este completată/.test(s1.confirmations[0]) && !/Generezi/.test(s1.confirmations.join()), JSON.stringify(s1.confirmations));
    check("P-08: același număr în aplicație și în fișa salvată", !!n1 && s1.no === n1, [n1, s1.no]);
    const pagini = await paginiPdf(pg);
    const lipit = (t) => t.replace(/\s+/g, "");
    check("P-08: numărul pe fiecare pagină tipărită", pagini.length > 0 && pagini.every((p) => lipit(p).includes(`Fișanr.${n1}`)), pagini.map((p) => p.slice(-200)));
    check("P-06: confirmările nu se tipăresc", !pagini.some((p) => /Confirmat|nu este completată/.test(p)) && !/Confirmat|nu este completată/.test(f), pagini);
    await pg.emulateMedia({ media: "print" });
    check("P-06: nici la tipărirea cu Ctrl+P", !(await pg.getByTestId("sheet-stamp").isVisible()));
    await pg.emulateMedia({ media: null });
    // altă generare și altă dată: alt număr
    await pas("doze");
    await genereaza();
    await pas("fisa");
    const n2 = await nr();
    const dupa = await ls("onco_sheets_v1");
    check("P-08: o nouă generare are alt număr", !!n2 && n2 !== n1 && dupa.length === 1 && dupa[0].no === n2, [n1, n2, dupa.map((x) => x.no)]);
    // lista pacientului
    await pas("pacient");
    const lista = pg.getByTestId("saved-sheets");
    await lista.locator("summary").click();
    const t = await lista.innerText();
    check("P-06: confirmările se văd la „Date pacient”", t.includes(`Nr. ${n2}`) && /Creatinina nu este completată/.test(t), t);
    await pas("fisa");
    const ora2 = (/Generat ([^·]+) ·/.exec((await fise())[0]) || [])[1];
    const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
    const zip = await JSZip.loadAsync(fs.readFileSync(await dl.path()));
    const text = async (re) => (await Promise.all(zip.file(re).map((x) => x.async("string")))).join("").replace(/<[^>]+>/g, "");
    check("P-08: numărul în subsolul din Word", (await text(/footer\d+\.xml$/)).replace(/\s/g, "").includes(`Fișanr.${n2}`));
    const corp = await text(/word\/document\.xml$/);
    check("B-15: aceeași oră în Word", !!ora && !!ora2 && corp.includes(`Generat ${ora2.trim()}`), [ora, ora2]);
    check("P-06: confirmările nu apar în Word", !/Confirmat|nu este completată/.test(corp));
    await wait(1500);
  },
  async "B-16, B-17 câmpurile obligatorii"() {
    await start("tc-adj", { foNumber: "" });
    const ok = await genereaza();
    await pas("pacient");
    const marcat = await pg.evaluate(() => /\*/.test(document.querySelector('label[for="foNumber"]')?.innerText || ""));
    defect("B-16", !(ok && marcat && !/F\.?O\.?/.test(intrebari())), true, { generata: ok, marcat });
    await start("tc-adj", { cnp: "" });
    check("fără CNP, fișa nu se generează", !(await genereaza()));
    const text = await pg.evaluate(() => {
      const b = [...document.querySelectorAll("button")].filter((x) => /Generează fișa tratament/.test(x.innerText)).pop();
      return b.parentElement.innerText + " " + (b.title || "");
    });
    defect("B-17", /Lipsește: CNP/.test(text), /Generează fișa/.test(text), text);
    await start("tc-adj");
    check("B-17: fără explicație când fișa se poate genera", (await pg.getByTestId("generate-blocked").count()) === 0);
  },
  async "B-18 dialogul de tipărire închis"() {
    await start("tc-adj");
    await genereaza();
    await pas("fisa");
    await pg.evaluate(() => { window.print = () => { window.__tiparit = (window.__tiparit || 0) + 1; }; });
    await pg.getByRole("button", { name: /^(Print|Tip[aă]r|Imprim)/i }).last().click();
    await wait(1800);
    check("tipărirea a fost cerută o dată", (await pg.evaluate(() => window.__tiparit)) === 1);
    const intrebare = pg.getByTestId("ask-printed");
    const inceput = () => pg.evaluate(() => !!localStorage.getItem("clinical-treatment-data"));
    defect("B-18", /S-a tipărit fișa\?/.test(await intrebare.innerText()) && (await inceput()), true, "formularul nesalvat s-a șters");
    await pg.getByTestId("printed-no").click();
    await wait(1500);
    check("B-18: la „Nu”, fișa și datele rămân", (await inceput()) && (await pg.locator("#protocol-print").isVisible()) && !(await intrebare.count()));
    await pg.getByRole("button", { name: /^(Print|Tip[aă]r|Imprim)/i }).last().click();
    await wait(1500);
    await pg.getByTestId("printed-yes").click();
    await wait(1500);
    check("B-18: la „Da”, sesiunea se încheie", !(await inceput()) && (await pg.evaluate(() => window.__tiparit)) === 2);
  },
  async "B-19 diagnosticul"() {
    await start("tc-adj");
    await genereaza();
    const [f] = await fise();
    await pas("pacient");
    const camp = await pg.evaluate(() => /diagnostic/i.test([...document.querySelectorAll("label")].map((l) => l.innerText).join("\n")));
    defect("B-19", !/Diagnostic\t/.test(f) || camp, /Diagnostic\t\s*(\n|$)/.test(f), "rând gol pe fișă, fără câmp în formular");
    await pg.locator("#diagnosis").fill("Cancer mamar drept C50.9");
    await pg.locator("#diagnosis").blur();
    await wait(600);
    await pas("fisa");
    check("B-19: diagnosticul schimbat cere o fișă nouă", /s-au schimbat după generarea fișei/.test(await pg.getByTestId("sheet-stale").innerText()));
    await pas("doze");
    await genereaza();
    check("B-19: diagnosticul pe fișă", /Diagnostic\tCancer mamar drept C50\.9/.test((await fise())[0]), (await fise())[0]);
    check("B-19: și la pacientul salvat", (await ls("onco_patients_v1"))[0]?.diagnosis === "Cancer mamar drept C50.9");
  },
  async "alergiile (02.01.2027)"() {
    await start("tc-adj");
    await genereaza();
    check("alergii: necompletate, rând gol pe fișă", /Alergii\t\s*(\n|$)/.test((await fise())[0]), (await fise())[0]);
    await pas("pacient");
    await pg.locator("#allergies").fill("Penicilină, latex");
    await pg.locator("#allergies").blur();
    await wait(600);
    await pas("fisa");
    check("alergii: schimbate, cer o fișă nouă", /s-au schimbat după generarea fișei/.test(await pg.getByTestId("sheet-stale").innerText()));
    await pas("doze");
    await genereaza();
    check("alergii: pe fișă", /Alergii\tPenicilină, latex/.test((await fise())[0]), (await fise())[0]);
    check("alergii: la pacientul salvat", (await ls("onco_patients_v1"))[0]?.allergies === "Penicilină, latex");
    // același pacient scris din nou, fără alergii: aplicația le amintește și nu le pierde
    const salvati = await pg.evaluate(() => localStorage.getItem("onco_patients_v1"));
    await start("tc-adj");
    await pg.evaluate((v) => localStorage.setItem("onco_patients_v1", v), salvati);
    await pas("pacient");
    await pg.locator("#allergies").fill("x");
    await pg.locator("#allergies").fill("");
    await wait(600);
    check("alergii: cele notate la pacientul salvat se amintesc", /Penicilină, latex/.test(await pg.getByTestId("saved-allergies").innerText()));
  },
  async "P-01, P-02, P-03 valori neverosimile"() {
    for (const [cheie, pacient, cuvant] of [
      ["P-01", { weight: "170", height: "70" }, /înălțime|greutate/i],
      ["P-02", { weight: "7" }, /greutate/i],
      ["P-03", { age: "9" }, /vârst|minor|adul|18/i],
    ]) {
      await start("carboplatin-paclitaxel-met", pacient);
      const ok = await genereaza();
      defect(cheie, !ok || cuvant.test(intrebari()), ok, intrebari());
    }
  },
  async "creatinina necompletată"() {
    for (const creatinine of ["", "0"]) {
      await start("tc-adj", { creatinine });
      await genereaza();
      check(`creatinina „${creatinine}”: întreabă înainte de fișă`, /Creatinina nu este completată/.test(intrebari()), intrebari());
    }
    await start("tc-adj", {}, { premedicatie: pev([med("Dexametazonă", "8", "mg")]) });
    await genereaza();
    check("un adult obișnuit, doze întregi: nicio întrebare", app.dialogs.length === 0, intrebari());
  },
  async "P-05 ziua 1 redusă, zilele 8 și 15 întregi"() {
    await start("tcap-neoadj");
    await editeaza();
    await pg.getByLabel(/procentul de reducere/i).first().fill("30");
    await wait(200);
    await salveaza();
    check("avertisment pe ecran", /redusă cu 30%/.test(await pg.getByTestId("extra-reduction-warning-0").innerText()));
    await genereaza();
    const d = (await fise()).map((f) => dozaPeFisa(f, "80 mg/m²"));
    check("trei fișe: 103.5, 147.9 și 147.9 mg", d.join() === "103.5 mg,147.9 mg,147.9 mg", d);
    defect("P-05", /redus/i.test(intrebari()), d.length === 3, intrebari());
  },
  async "P-14 data din trecut"() {
    await start("tc-adj", { treatmentDate: "2025-01-10" });
    const ok = await genereaza();
    defect("P-14", /Data tratamentului, 10\.01\.2025, este în trecut/.test(intrebari()), ok, intrebari());
    await start("tc-adj", { treatmentDate: "2026-12-03" });
    await genereaza();
    check("P-14: întreabă și pentru ieri", /03\.12\.2026, este în trecut \(ieri\)/.test(intrebari()), intrebari());
    await start("tc-adj");
    await genereaza();
    check("P-14: pentru azi nu întreabă", !/trecut/.test(intrebari()), intrebari());
  },
  // ---- comportamente corecte la audit, care trebuie să rămână așa
  async "dublu clic, date schimbate, reîncărcare, doi pacienți"() {
    await start("tc-adj");
    await pg.getByText("Generează fișa tratament").last().dblclick();
    await wait(900);
    check("dublu clic: o singură fișă", (await ls("onco_sheets_v1")).length === 1);
    await pas("pacient");
    await pg.fill("#weight", "90");
    await wait(600);
    await pas("fisa");
    check("greutatea schimbată: fișa veche nu se mai poate tipări", (await pg.locator("#protocol-print").count()) === 0 && (await pg.getByTestId("sheet-stale").count()) === 1);

    await start("tc-adj");
    await editeaza();
    await pg.getByLabel(/procentul de reducere/i).first().fill("20");
    await wait(200);
    await salveaza();
    await genereaza();
    await pg.evaluate(() => window.__ocVault.flush());
    await pg.reload();
    await vault(pg);
    if (await pg.getByText("Reia datele").count()) await pg.getByText("Reia datele").click();
    await wait(500);
    await pas("doze");
    check("reîncărcare: reducerea de 20% se păstrează", /Doză finală \| 110\.9 mg/.test((await doze())[0]), (await doze())[0]);

    await start("tc-adj");
    await genereaza();
    await start("tc-adj", { cnp: "2850101400000", sex: "female", age: "41", weight: "50" }, { pastreaza: true });
    await genereaza();
    const s = await ls("onco_sheets_v1");
    check("același nume, CNP-uri diferite: două fișe și doi pacienți", s.length === 2 && new Set(s.map((x) => x.cnp)).size === 2 && (await ls("onco_patients_v1")).length === 2, s.map((x) => x.bsa));
  },
};

for (const [nume, f] of Object.entries(S)) {
  if (ONLY && !nume.includes(ONLY)) continue;
  try {
    await f();
  } catch (e) {
    check(`${nume}: testul s-a oprit`, false, String(e).slice(0, 400));
  }
}
check("fără erori pe pagină", app.errors.length === 0, app.errors.join(" | "));
await app.close();
process.exit(gata({ partial: !!ONLY }));
