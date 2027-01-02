// Fișa de tratament pentru FIECARE schemă, fază și variantă, în aplicația exact cum e livrată (auditul din 30.12.2026):
//   1. fișa de pe ecran, PDF-ul tipărit, Word-ul și fișa salvată spun același lucru, iar dozele sunt cele de la „Calcul doze”;
//   2. textul este cel din referință (tests/golden/audit/fise.json); orice diferență trebuie să fie voită.
//   node tests/app/fise-audit.mjs [dist-single/oncologie.html] [id1,id2]     (circa 14 minute; are nevoie de pdftotext)
//   UPDATE=1 node tests/app/fise-audit.mjs                                   rescrie referința; diferențele se revăd în git
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { verificari } from "../audit/defecte.mjs";
import { paginiGresite, paginiPdf } from "../audit/pdf.mjs";
import { openApp, vault } from "../oracle/runner.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv[3] ? new Set(process.argv[3].split(",")) : null;
const GOLDEN = path.join(root, "tests/golden/audit/fise.json");
const { check, defect, gata } = verificari("fise");
const GRUPE = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/regimens.json"), "utf8"));
const NUME = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/drug-display-names.ro.json"), "utf8"));

// fiecare schemă × fază × variantă
const DE_FACUT = GRUPE.flatMap((g) => g.regimens).filter((r) => !ONLY || ONLY.has(r.id)).flatMap((r) => {
  const variante = Math.max(1, ...r.drugs.map((d) => (d.variants || []).length));
  return (r.phases?.length ? r.phases : [null]).flatMap((f) => Array.from({ length: variante }, (_, v) => ({ cheie: [r.id, f?.id || "-", v].join(" / "), r, ciclu: f?.fromCycle || 1, v })));
});
const PEV = { groups: [{ id: "group-1", solvent: "Soluție NaCl 0.9% 100ml", notes: "", medications: [
  { name: "Dexametazonă", dosage: "8", unit: "mg", route: "IV", timing: "cu 30 min înainte de chimioterapie", category: "antiemetic" },
  { name: "Ondansetron", dosage: "8", unit: "mg", route: "IV", timing: "cu 30 min înainte de chimioterapie", category: "antiemetic" },
] }], individual: [] };
const lipit = (t) => String(t).replace(/\s+/g, "");
const linii = (t) => t.split("\n").map((l) => l.trimEnd()).filter(Boolean);
const textWord = async (f) => {
  const x = await (await JSZip.loadAsync(fs.readFileSync(f))).file("word/document.xml").async("string");
  const dec = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  return lipit([...x.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => dec(m[1])).join(""));
};

async function oFisa(app, { r, ciclu, v }) {
  const pg = app.page;
  app.dialogs.length = 0;
  await pg.evaluate(({ r, ciclu, PEV }) => {
    for (const k of ["onco_sheets_v1", "onco_patients_v1"]) localStorage.removeItem(k);
    const p = { firstName: "Test", lastName: "Fictiv", fullName: "Fictiv Test", cnp: "1660515400005", foNumber: "F-1", weight: "70", height: "175", age: "60", sex: "male", creatinine: "1", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", cycleNumber: ciclu, treatmentDate: "2026-12-04" };
    localStorage.setItem("clinical-treatment-data", JSON.stringify({ patientData: p, regimenData: { selectedRegimen: r }, supportiveData: { emetogenicRiskLevel: "minimal", selectedPremedications: [], selectedAntiemetics: [], groupedPremedications: PEV }, isSessionComplete: false, lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString() }));
  }, { r, ciclu, PEV });
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(250);
  await pg.getByText("Calcul doze").first().click();
  await pg.waitForTimeout(450);
  for (let k = 0; k < 8; k++) {
    const b = pg.getByTestId(`dose-variant-${k}`);
    if (await b.count()) await b.getByRole("button").nth(v).click();
  }
  await pg.waitForTimeout(150);
  // la dozele de încărcare / întreținere: cea recomandată pentru ciclu, altfel prima
  for (let k = 0; k < 8; k++) {
    const b = pg.getByTestId(`dose-choice-${k}`);
    if (!(await b.count())) continue;
    const rec = b.getByRole("button", { name: /recomandat/ });
    await ((await rec.count()) ? rec.first() : b.getByRole("button").first()).click();
  }
  await pg.waitForTimeout(150);
  const ecran = await pg.evaluate(() => document.querySelector('[data-testid="save-doses"]').closest(".w-full").innerText);
  await pg.getByText("Generează fișa tratament").last().click();
  await pg.waitForTimeout(500);
  await pg.getByText("Revizuire & Print").first().click();
  await pg.waitForSelector("#protocol-print .ms", { timeout: 8000 });
  await pg.waitForTimeout(200);
  const fise = await pg.evaluate(() => [...document.querySelectorAll("#protocol-print .ms")].map((e) => ({
    text: e.innerText,
    celule: [...e.querySelectorAll("td")].map((c) => c.innerText).filter((t) => t.trim()),
    medicamente: [...e.querySelectorAll(".ms-time")].map((t) => [...t.parentElement.children].map((c) => c.innerText)),
  })));
  const salvate = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
  const pagini = await paginiPdf(pg);
  const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
  // după export, aplicația golește formularul cu o mică întârziere; altfel ar șterge datele schemei următoare
  // (waitForFunction nu merge: politica de conținut a paginii oprește eval)
  for (let i = 0; i < 100 && (await pg.evaluate(() => !!localStorage.getItem("clinical-treatment-data"))); i++) await pg.waitForTimeout(100);
  return { intrebari: app.dialogs.map((d) => d.message), numeWord: dl.suggestedFilename(), word: await textWord(await dl.path()), ecran, fise, salvate: salvate.sort((a, b) => a.treatmentDate.localeCompare(b.treatmentDate)), pagini };
}

/** Diferențele dintre documentele aceleiași fișe. */
function nepotriviri(x) {
  const out = [];
  const pdf = lipit(x.pagini.join(" "));
  if (x.salvate.length !== x.fise.length) out.push(`fișe: ${x.fise.length} pe ecran, ${x.salvate.length} salvate`);
  x.fise.forEach((f, i) => {
    for (const c of f.celule) {
      // în PDF, un text pe mai multe rânduri poate fi întrerupt de coloana vecină: se caută cuvintele
      for (const w of c.split(/\s+/)) if (w && !pdf.includes(w)) out.push(`PDF fără „${w}”`);
      for (const l of c.split("\n")) if (lipit(l) && !x.word.includes(lipit(l))) out.push(`Word fără „${l}”`);
    }
    const s = x.salvate[i]?.drugs || [];
    if (s.length !== f.medicamente.length) out.push(`medicamente: ${f.medicamente.length} pe fișă, ${s.length} salvate`);
    f.medicamente.forEach((m, k) => {
      const q = s[k];
      if (!q) return;
      for (const c of [m[2], m[3]]) if (!pdf.includes(lipit(c))) out.push(`${m[1]}: PDF fără „${c}”`);
      if ((/UI$/.test(m[3]) ? Number(m[3].replace(/\D/g, "")) / 1000 : parseFloat(m[3])) !== Number(q.dose)) out.push(`${m[1]}: ${m[3]} pe fișă, ${q.dose} salvat`);
      if (!m[1].startsWith(NUME[q.name] || q.name)) out.push(`${m[1]} pe fișă, ${q.name} salvat`);
      if (q.volume && !m[4].includes(String(q.volume))) out.push(`${m[1]}: ${m[4]} pe fișă, ${q.volume} mL salvat`);
      if (!x.ecran.includes(/UI$/.test(m[3]) ? m[3] : String(q.dose))) out.push(`${m[1]}: ${q.dose} nu apare la „Calcul doze”`);
    });
  });
  return out;
}

// ---- două ferestre în paralel ------------------------------------------------------------------
const rezultate = new Map();
const erori = [];
const coada = [...DE_FACUT];
await Promise.all([0, 1].map(async () => {
  const app = await openApp(FILE, { link: null });
  await app.page.setViewportSize({ width: 1300, height: 1800 });
  await vault(app.page);
  for (let j = coada.shift(); j; j = coada.shift()) {
    try {
      rezultate.set(j.cheie, await oFisa(app, j));
    } catch (e) {
      erori.push(`${j.cheie}: ${String(e).slice(0, 200)}`);
    }
    if (rezultate.size % 50 === 0) console.log(`… ${rezultate.size} din ${DE_FACUT.length}`);
  }
  erori.push(...app.errors);
  await app.close();
}));

check(`fișe generate pentru toate cele ${DE_FACUT.length} combinații`, rezultate.size === DE_FACUT.length && !erori.length, erori.slice(0, 5));
const rele = [...rezultate].flatMap(([k, x]) => nepotriviri(x).map((n) => `${k}: ${n}`));
check("ecranul, PDF-ul, Word-ul și fișa salvată spun același lucru", rele.length === 0, rele.slice(0, 10));
const pag = [...rezultate].flatMap(([k, x]) => paginiGresite(x.pagini, { nume: "Fictiv Test", cnp: "1660515400005", fo: "F-1" }, x.fise.length).map((n) => `${k}: ${n}`));
check("fiecare pagină tipărită are pacientul, CNP-ul, F.O. și numărul corect (B-04)", pag.length === 0, pag.slice(0, 10));
// P-08, B-15 (01.01.2027): numărul pe fiecare pagină, ora generării aceeași pe ecran, la tipărire și în Word
const urme = [...rezultate].filter(([, x]) => {
  const no = x.salvate[0]?.no;
  const ora = lipit((/Generat ([^·]+) ·/.exec(x.fise[0]?.text) || [])[1] || "");
  return !/^\d{6}$/.test(no || "") || !ora || x.salvate.some((s) => s.no !== no) || !x.pagini.every((p) => lipit(p).includes(`Fișanr.${no}·pagina`)) || !x.word.includes(`Generat${ora}·`) || !lipit(x.pagini.join("")).includes(`Generat${ora}·`);
}).map(([k]) => k);
check("fiecare pagină are numărul fișei, iar ora generării e aceeași peste tot (P-08, B-15)", urme.length === 0, urme.slice(0, 10));
console.log(`fișe pe mai multe pagini: ${[...rezultate].filter(([, x]) => x.pagini.length > x.fise.length).length} din ${rezultate.size}`);
// B-12 (31.12.2026): punct zecimal, fără zero la final, fără mii cu punct; „NaCl 0,9%” rămâne cu virgulă
const numere = [...rezultate].flatMap(([k, x]) => [x.ecran, ...x.fise.map((f) => f.text), ...x.intrebari].flatMap((t) =>
  (t.replace(/NaCl 0,9%/g, "").replace(/\bDays? [\d,]+|\bd\d+(,\d+)+/g, "").match(/\d+,\d+(?!,?\d* ?\()|\b\d+\.\d*0 (?:mg|m²|UI|unități|mL)|\d\.\d{3}\b(?!\d)/g) || []).map((m) => `${k}: ${m}`)));
check("numerele sunt scrise la fel peste tot (B-12)", numere.length === 0, [...new Set(numere)].slice(0, 20));
const toate = [...rezultate].flatMap(([k, x]) => x.fise.map((f) => [k, f]));
check("niciun NaN, null sau undefined pe fișe", !toate.some(([, f]) => /\bNaN\b|\bnull\b|undefined/.test(f.text)));

if (!ONLY) {
  // B-06 (31.12.2026): rândurile i.v. cu „Zilele a–b” spun dacă doza e pe zi (cu totalul corect), pe administrare sau totală
  const zile = toate.flatMap(([k, f]) => f.medicamente.filter((m) => /Zilele \d+–\d+/.test(m[1]) && !/ PO |PO ·/.test(m[1])).map((m) => [k, m]));
  const gresite = zile.map(([k, m]) => [k, m.map((c) => c.replace(/\u00a0/g, " "))]).filter(([, m]) => {
    const [, a, b] = /Zilele (\d+)–(\d+)/.exec(m[1]), n = b - a + 1;
    const pe = /^([\d.]+) mg\/zi\s+× (\d+) zile = ([\d.]+) mg( în pompă)?$/.exec(m[3].trim());
    if (/^Mesna/i.test(m[1])) return !/^[\d.]+ mg × 3 pe zi$/.test(m[3].trim());
    if (!pe) return !(/^5-Fluorouracil/.test(m[1]) && /^[\d.]+ mg\s+doza totală$/.test(m[3].trim()) && !/\/zi/.test(m[2]));
    return Number(pe[2]) !== n || Math.abs(pe[1] * n - pe[3]) > 0.01 || !/\/zi$/.test(m[2]) || !!pe[4] !== /Pompă/.test(m[4]) || (!!pe[4] && !new RegExp(`${n} zile|${24 * n} de ore`).test(m[5]));
  }).map(([k, m]) => `${k}: ${m.slice(1, 6).join(" | ")}`);
  check(`doza pe zi, pe administrare sau totală, la toate cele ${zile.length} rânduri pe mai multe zile (B-06)`, zile.length > 50 && gresite.length === 0, gresite.slice(0, 8));
  const engleza = toate.filter(([, f]) => /\b(weekly|days?|monotherapy|maintenance|with|after|cycles?|chemotherapy|radiotherapy|induction|q\d+d)\b/i.test(f.text)).map(([k]) => k);
  defect("B-20", engleza.length === 0, engleza.length > 0, engleza.slice(0, 5));
}

// ---- referința -------------------------------------------------------------------------------
const acum = Object.fromEntries([...rezultate].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, { intrebari: x.intrebari, numeWord: x.numeWord, ecran: linii(x.ecran), fise: x.fise.map((f) => linii(f.text)) }]));
if (process.env.UPDATE) {
  const vechi = ONLY && fs.existsSync(GOLDEN) ? JSON.parse(fs.readFileSync(GOLDEN, "utf8")) : {};
  fs.writeFileSync(GOLDEN, JSON.stringify({ ...vechi, ...acum }, null, 1) + "\n");
  console.log(`referința a fost rescrisă: ${Object.keys(acum).length} combinații`);
} else {
  const ref = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
  const dif = [];
  for (const [k, x] of Object.entries(acum)) {
    if (!ref[k]) { dif.push(`${k}: lipsește din referință`); continue; }
    const a = JSON.stringify(ref[k], null, 1).split("\n"), b = JSON.stringify(x, null, 1).split("\n");
    if (a.join("\n") === b.join("\n")) continue;
    const i = b.findIndex((l, n) => l !== a[n]);
    dif.push(`${k}: „${(a[i] ?? "").trim()}” → „${(b[i] ?? "").trim()}”`);
  }
  if (!ONLY) for (const k of Object.keys(ref)) if (!acum[k]) dif.push(`${k}: nu mai există`);
  check("textul fișelor este cel din referință", dif.length === 0, `${dif.length} diferite\n  ${dif.slice(0, 20).join("\n  ")}`);
}
process.exit(gata({ partial: !!ONLY }));
