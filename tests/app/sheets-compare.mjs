// Etapa 2c: fișa tipărită și Word-ul pentru FIECARE schemă, comparate cu versiunea actuală
// (tests/golden/sheets, generate de tests/oracle/gen-golden-sheets.mjs cu același pacient și
// aceleași alegeri: prima opțiune la fiecare doză de ales).
//
// Diferențe acceptate (decise), aplicate înainte de comparație:
//   - numele medicamentelor în română (O16) – se verifică separat că apar, apoi se readuc la
//     numele din date, ca restul textului să se compare exact;
//   - ziua și durata traduse (clinical-text.ro.json), cu „–” între cifre;
//   - limitele schimbate (limit-changes.json): nota „depășește limita” a acestor medicamente;
//   - schemele schimbate prin decizie clinică (regimen-changes.json): TOATE diferențele lor
//     (fișa, Word-ul, fișa salvată, numele fișierului) și textul fișelor zilelor 8/15 se compară
//     cu lista verificată tests/app/sheets-changed.json (refăcută cu UPDATE=1, apoi revizuită).
// Fișa salvată (onco_sheets_v1, citită de programator) trebuie să rămână identică.
//
// Folosire: node tests/app/sheets-compare.mjs [dist-single/oncologie.html] [id1,id2] (aprox. 25 min)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { openApp, stable, vault } from "../oracle/runner.mjs";
import { applyExpected, expectSolvent } from "./solvent-expect.mjs";
/** Doza din celula fișei („1234,5 mg”). */
const mg = (t) => Number((/[\d.,]+/.exec(String(t || "")) || ["0"])[0].replace(",", "."));

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv[3] ? process.argv[3].split(",") : null;
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const DRUGS = read("src/core/data/drug-display-names.ro.json");
const CLIN = read("src/core/data/clinical-text.ro.json");
const LIMIT_CHANGED = new Set(read("tests/original/limit-changes.json").map((x) => x.drug ?? x.name));
const CHANGED = new Set(read("tests/original/regimen-changes.json").map((x) => x.id));
// fără solvent la PO/IM/SC (deciziile din 14.12.2026): diferențele acestor scheme stau tot în lista verificată
const NO_SOLVENT = /^\s*(po|p\.o\.|oral|im|i\.m\.|sc|s\.c\.|sq)\s*$/i;
const REGIMENS = new Map(read("src/core/data/regimens.json").flatMap((g) => g.regimens.map((r) => [r.id, r])));
const golden = [1, 2, 3, 4].flatMap((i) => read(`tests/golden/sheets/sheets-${i}.json`));

// Regulile fișei actuale (oncologie.html: vT, bT), scrise independent de codul nou.
const oldDay = (t) => {
  const m = String(t || "").match(/^\s*Days?\s+(.+?)\s*$/i);
  if (!m) return String(t || "");
  const n = m[1].replace(/\s*-\s*/g, "–");
  return /[–,]/.test(n) ? `Zilele ${n}` : `Ziua ${n}`;
};
const oldDur = (t) =>
  String(t || "")
    .replace(/(\d)\s*-\s*(\d)/g, "$1–$2")
    .replace(/\bminutes?\b/gi, "min")
    .replace(/\bhours?\b/gi, "h")
    .replace(/\bfirst infusion\b/gi, "prima perfuzie")
    .replace(/\bthen\b/gi, "apoi");
const dash = (s) => s.replace(/(\d)\s*-\s*(\d)/g, "$1–$2");
const newDay = (t) => (Object.hasOwn(CLIN.days, t) ? dash(CLIN.days[t]) : oldDay(t));
const newDur = (t) => (Object.hasOwn(CLIN.durations, t) ? dash(CLIN.durations[t]) : oldDur(t));

const RO_TO_EN = Object.entries(DRUGS).filter(([en, ro]) => en !== ro).sort((a, b) => b[1].length - a[1].length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Numele românești readuse la numele din date (doar ca textul rămas să se compare exact). */
const backToEn = (s) => RO_TO_EN.reduce((t, [en, ro]) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(ro)}(?![\\p{L}\\p{N}])`, "gu"), en), s);

/** Textul fișei actuale cu ziua și durata traduse, pentru medicamentele schemei. */
function goldenWithTranslations(text, reg) {
  let t = text;
  for (const d of reg.drugs || []) {
    if (d.day) {
      const a = oldDay(d.day), b = newDay(d.day);
      if (a !== b) t = t.split(` · ${a}\n`).join(` · ${b}\n`).split(` · ${a}\t`).join(` · ${b}\t`);
    }
    // partea 2 (etapa 5, L7): nota medicamentului, ca celulă întreagă (urmată de „ · ”, tab sau rând nou)
    if (d.notes && Object.hasOwn(CLIN.drugNotes || {}, d.notes) && !["continuous infusion", "bolus"].includes(d.notes.trim().toLowerCase())) {
      const re = new RegExp(`(^|\t|\n)${esc(d.notes)}(?= · |\t|\n|$)`, "g");
      t = t.replace(re, (_, p) => p + CLIN.drugNotes[d.notes]);
    }
    // etapa 6 (decizia utilizatorului): unitățile pe fișă – „unități” la bleomicină, „/zi” la dozele pe zi
    if (d.unit === "units" || /\/day$/.test(String(d.unit || ""))) {
      const oldU = String(d.unit), newU = d.unit === "units" ? "unități" : oldU.replace(/\/day$/, "/zi");
      const finalU = d.unit === "units" ? "unități" : "mg/zi";
      const head = `${d.dosage} ${oldU}`;
      // fișa tipărită: „\tdoză schemă\tdoză finală mg\t” pe același rând
      t = t.replace(new RegExp(`\\t${esc(head)}\\t(\\d+(?:\\.\\d+)?) mg\\t`, "g"), (_, x) => `\t${d.dosage} ${newU}\t${x} ${finalU}\t`);
      // Word: doza schemei și doza finală pe rânduri separate
      t = t.replace(new RegExp(`(^|\\n)${esc(head)}\\n(\\d+(?:\\.\\d+)?) mg(?=\\n|$)`, "g"), (_, p, x) => `${p}${d.dosage} ${newU}\n${x} ${finalU}`);
    }
    if (d.administrationDuration) {
      const a = oldDur(d.administrationDuration), b = newDur(d.administrationDuration);
      if (a !== b) t = t.split(`\t${a}\t`).join(`\t${b}\t`).split(`\n${a}\n`).join(`\n${b}\n`);
    }
  }
  return t;
}

/** Pune în referință solventul și volumul așteptate acum, pe rândul fiecărui medicament. */
function withExpectedSolvent(g, drugs) {
  let k = 0;
  g.sheetText = g.sheetText.replace(/^(.*\t.*\t)([^\t\n]*)(\t[^\t\n]*\t☐)/gm, (all, a, _, b) => (drugs[k] ? a + expectSolvent(drugs[k++], mg(a.split("\t").at(-2))).cell + b : all));
  const p = g.docx.paragraphs;
  let j = 0; // în Word: celula solventului vine imediat după doza finală
  p.forEach((x, i) => {
    if (drugs[j] && /^(NaCl 0,9%|Glucoză 5%)( \d+ mL)?$/.test(x) && /\d (mg|unități|units)(\/\S+)?$/.test(p[i - 1] || "")) p[i] = expectSolvent(drugs[j++], mg(p[i - 1])).cell;
  });
  (g.sheetRecord?.drugs || []).forEach((x, i) => drugs[i] && applyExpected(x, drugs[i]));
}

async function docxSections(buf) {
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("word/document.xml").async("string");
  // fiecare secțiune se termină cu <w:sectPr> (în paragraf, la secțiunile din mijloc)
  return xml.split(/<w:sectPr[\s>]/).slice(0, -1).length
    ? xml
        .split(/<w:sectPr[\s>]/)
        .map((part) =>
          part
            .split(/<\/w:p>/)
            .map((p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""))
            .map((s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
            .filter((s) => s.trim() !== ""),
        )
        .filter((x) => x.length)
    : [];
}

/**
 * Fără textele noi de la B-06 (doza totală, conținutul pompei, mesna de 3 ori pe zi; 31.12.2026), ca restul fișei să se
 * compare exact cu versiunea veche. Textele noi sunt verificate, pe toate schemele, în fise-audit.mjs.
 */
function withoutB06(text, reg) {
  let t = text
    .replace(/\n(?:×\s\d+\szile = [\d.]+\smg(?:\sîn\spompă)?|doza totală)\n(\t?)/g, (_, tab) => tab || "\n")
    .replace(/(\d mg) ×\s3\spe\szi/g, "$1")
    .replace(/(2[0-4] de ore) pe zi, \d zile(, perfuzie continuă)/g, "$1$2")
    .replace(/(2[0-4] de ore pe zi), \d zile/g, "$1");
  for (const d of reg.drugs || []) {
    if (!/^\s*Days?\s+\d+\s*[-–]\s*\d+/.test(String(d.day)) || /\/day$/.test(String(d.unit)) || ["5-Fluorouracil", "Mesna"].includes(d.name)) continue;
    // topotecan, vinblastină, dactinomicină: „/zi” e nou și la doza din schemă
    t = t.replace(new RegExp(`${esc(`${d.dosage} ${d.unit}`)}/zi([\\t\\n])([\\d.]+ mg)/zi`, "g"), `${d.dosage} ${d.unit}$1$2`);
  }
  return t;
}

/**
 * Fără textele noi din 01.01.2027: „Premedicație: NEALEASĂ” (B-10; aici nu se alege niciodată premedicație) și filtrul
 * paclitaxelului. Că apar, și numai unde trebuie, se verifică la fiecare fișă, mai jos.
 */
// 01.01.2027 (P-04, P-10): administrarea i.v. din drug-handling.json
const ADMIN = read("src/core/data/drug-handling.json").drugs;
const TEXTE = [...new Set(Object.values(ADMIN).flatMap((h) => [h.text, h.strong]).filter(Boolean))].sort((a, b) => b.length - a.length);
/**
 * B-14 (01.01.2027): suprafața corporală nu se mai rotunjește în calcul, iar dozele sub 10 mg au 2 zecimale. Ca textul să
 * se compare exact cu versiunea veche, pacientul are aici înălțimea și creatinina care dau chiar 1.98 m² și 88.89 mL/min (valorile
 * rotunjite ale versiunii vechi), iar dozele mici se rotunjesc la 0.1. Valorile exacte sunt verificate, pe toate schemele, în doze-independente.
 */
const INALTIME = "177.9610653";
const withoutB14 = (t) => t.replaceAll(INALTIME, "178").replace(/(?<![\d.])(\d\.\d\d) mg(?!\/(?:m|kg))/g, (_, x) => `${Math.round(Number(x) * 10) / 10} mg`);
const withoutB10 = (t) => TEXTE.reduce((x, T) => x.split(`${T} · `).join("").split(` · ${T}`).join("").split(`\n${T}`).join(""), t.replace("Premedicație: NEALEASĂ", "Fără premedicație."));
/** Textele de administrare din foaie, numărate (fiecare o singură dată, cel mai lung întâi). */
const nrAdmin = (t) => TEXTE.reduce(([x, n], T) => { const p = x.split(T); return [p.join("#"), n + p.length - 1]; }, [t, 0])[1];

/**
 * 01.01.2027: medicamentele cu doză recomandată în RCP (recommended-max.json) nu mai au nota „fără verificare…”. În
 * referință, a k-a notă e a celui de-al k-lea medicament fără limită: se scoate numai la cele din listă, restul se cer.
 */
const RECOMMENDED = read("src/core/data/recommended-max.json").drugs;
const WITH_LIMIT = read("src/core/data/drug-limits.json");
const NOTA = "fără verificare de doză maximă în aplicație";
function withRecommended(text, drugs, rid) {
  const fara = drugs.filter((d) => !Object.hasOwn(WITH_LIMIT, d.name));
  if (!fara.some((d) => Object.hasOwn(RECOMMENDED, d.name))) return text;
  const n = text.split(NOTA).length - 1;
  check(`${rid}: o notă „fără verificare” pentru fiecare medicament fără limită`, n === fara.length, `${n} note, ${fara.length} medicamente`);
  let k = 0;
  return text.replace(new RegExp(`( · |\\n)?${NOTA}`, "g"), (m) => (Object.hasOwn(RECOMMENDED, fara[k++]?.name) ? "" : m));
}

/** Toate rândurile diferite (diff pe rânduri, LCS), ca listă „- vechi” / „+ nou”. */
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
function keyDiff(a, b, p = "", out = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (a && b && typeof a == "object" && typeof b == "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) keyDiff(a[k], b[k], `${p}.${k}`, out);
  } else out.push(`${p}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
  return out;
}
const SNAP_FILE = path.join(root, "tests/app/sheets-changed.json");
const snapshot = fs.existsSync(SNAP_FILE) ? JSON.parse(fs.readFileSync(SNAP_FILE, "utf8")) : {};
const newSnapshot = {};

function firstLineDiff(a, b) {
  const x = a.split("\n"), y = b.split("\n");
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) return `rândul ${i + 1}: acum=${JSON.stringify(x[i])} nou=${JSON.stringify(y[i])}`;
  return null;
}
// urmele generării, câmpuri noi (01.01.2027; P-06, P-08): se verifică la fiecare fișă și se scot înainte de comparație
const areUrme = (r) => /^\d{6}$/.test(r?.no || "") && Number(r.generatedAt) > 0 && (r.day > 1 ? !("confirmations" in r) : Array.isArray(r.confirmations) && r.confirmations.some((c) => /premedica/.test(c)));
const normRecord = (r) => (r ? stable(JSON.parse(JSON.stringify({ ...r, bsa: r.bsa && Math.round(r.bsa * 100) / 100, drugs: (r.drugs || []).map((d) => ({ ...d, dose: Math.round(d.dose * 10) / 10 })), id: undefined, savedAt: undefined, day: undefined, apptId: undefined, no: undefined, generatedAt: undefined, confirmations: undefined }))) : r);

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) {
    console.log(`EȘEC  ${name}  ${detail}`);
    failures++;
  }
};

const app = await openApp(FILE, { onDialog: () => true });
const pg = app.page;
await pg.setViewportSize({ width: 1300, height: 1800 });
await vault(pg);
let n = 0;
for (const g of golden) {
  const rid = g.regimen;
  if (ONLY && !ONLY.includes(rid)) continue;
  const reg = REGIMENS.get(rid);
  app.dialogs.length = 0;
  await pg.evaluate(({ reg, height }) => {
    for (const k of ["onco_programator_v1", "onco_programator_v1_hist", "onco_sheets_v1", "onco_patients_v1"]) localStorage.removeItem(k);
    const pd = {
      firstName: "Ion", lastName: "Popescu", fullName: "Popescu Ion", cnp: "1960515400004", foNumber: "F-1",
      weight: "80", height, age: "60", sex: "male", creatinine: "0.99998749", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL",
      cycleNumber: 1, treatmentDate: "2026-12-04", bsa: 1.98, creatinineClearance: 88.89, effectiveBsa: 1.98,
    };
    localStorage.setItem("clinical-treatment-data", JSON.stringify({ patientData: pd, regimenData: { selectedRegimen: reg }, isSessionComplete: false, lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString() }));
  }, { reg, height: INALTIME });
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(500);
  await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(400);
  await pg.getByText("Calcul doze").first().click();
  await pg.waitForTimeout(800);
  // prima opțiune la variante și la dozele de ales (ca la versiunea actuală)
  for (const kind of ["dose-variant-", "dose-choice-"]) {
    for (let k = 0; k < 12; k++) {
      const box = pg.getByTestId(`${kind}${k}`);
      if (await box.count()) {
        await box.getByRole("button").first().click();
        await pg.waitForTimeout(150);
      }
    }
  }
  await pg.getByText("Salvează dozele").last().click();
  await pg.waitForTimeout(300);
  const gen = pg.getByText("Generează fișa tratament").last();
  const enabled = await gen.isEnabled();
  let sheets = [], docx = null;
  if (enabled) {
    await gen.click();
    await pg.waitForTimeout(1200);
    await pg.getByText("Revizuire & Print").first().click();
    await pg.waitForTimeout(800);
    sheets = await pg.evaluate(() => [...document.querySelectorAll("#protocol-print .ms")].map((e) => ({ id: e.getAttribute("data-testid"), text: e.innerText })));
    const record = await pg.evaluate(() => JSON.parse(localStorage.getItem("onco_sheets_v1") || "[]"));
    const [dl] = await Promise.all([pg.waitForEvent("download"), pg.getByText("Exportă DOCX").click()]);
    docx = { name: dl.suggestedFilename(), sections: await docxSections(fs.readFileSync(await dl.path())), record };
    await pg.waitForTimeout(300);
  }
  n++;
  // 02.01.2027: rândul „Alergii”, gol, o dată pe fiecare fișă, pe ecran și în Word; restul se compară ca înainte
  const ALERGII = /\nAlergii\t?(?=\n)/g;
  check(`${rid}: rândul „Alergii” pe fiecare fișă`, sheets.every((s) => (s.text.match(ALERGII) || []).length === 1) && (docx?.sections || []).every((s) => s.filter((p) => p === "Alergii").length === 1));
  for (const s of sheets) s.text = s.text.replace(ALERGII, "");
  if (docx) docx.sections = docx.sections.map((s) => s.filter((p) => p !== "Alergii"));
  // release 2: medicamentele fazei din ciclul 1 (AC-T: AC) și zilele 8/15 omise implicit
  // (pembrolizumab din KEYNOTE-355) nu au fișă
  const ph = (reg.phases || []).find((p) => (p.fromCycle || 1) <= 1);
  const drugs1 = ph ? (ph.drugs?.length ? ph.drugs : ph.use?.length ? ph.use.map((i) => reg.drugs[i]) : reg.drugs) : reg.drugs || [];
  const extraDays = drugs1.flatMap((d) => [...(d.extraDays || []).filter((x) => !(d.extraDaysOff || []).includes(x)), ...((d.variants || [])[0]?.extraDays || [])]);
  const expectSheets = 1 + new Set(extraDays).size;
  const tag = CHANGED.has(rid) ? `${rid} (schemă schimbată prin decizie)` : rid;
  check(`${tag}: fișa se generează`, enabled && sheets.length === expectSheets, `activ=${enabled}, fișe=${sheets.length}, așteptat ${expectSheets}`);
  if (!enabled || !sheets.length) continue;
  const main = sheets[0].text;
  // numele în română (O16): fiecare medicament al schemei apare cu numele afișat
  for (const d of drugs1) {
    const ro = DRUGS[d.name] ?? d.name;
    // medicamentele doar din ziua 8 (EMA-CO: CO) sunt pe fișa zilei 8
    const where = d.skipDay1 ? sheets.slice(1).map((x) => x.text).join("\n") : main;
    if (!where.includes(ro)) check(`${rid}: numele românesc ${ro}`, false);
  }
  // limitele schimbate prin decizie (de ex. paclitaxel 200 mg/m²): nota „depășește limita” a
  // versiunii actuale pentru aceste medicamente nu se mai cere (se verifică în testele de doze)
  const limitNote = new RegExp(`(^|\\n)⚠ Doza finală de (${[...LIMIT_CHANGED].map(esc).join("|")}) \\([^)]*\\) depășește limita recomandată[^\\n]*`, "g");
  const dropLimit = (t) => t.replace(limitNote, "");
  // 28.12.2026: „din 999” (fără număr fix de cicluri) nu se mai afișează
  g.sheetText = dropLimit(g.sheetText).replace(/\ndin 999(?=\n)/, "");
  g.docx.paragraphs = g.docx.paragraphs.map((p) => p.replace(/ din 999$/, ""));
  check(`${rid}: fără „din 999”`, !/din 999/.test(main + docx.sections.flat().join("\n")));
  g.docx.paragraphs = g.docx.paragraphs.filter((p) => !new RegExp(limitNote.source).test("\n" + p));
  // solventul și volumul (decizia din 29.12.2026): la schemele neschimbate, celula așteptată se pune în referință
  if (!CHANGED.has(rid)) withExpectedSolvent(g, drugs1.filter((d) => !d.skipDay1));
  // 30.12.2026: coloana „Doză finală” și „AUC 6” în loc de „AUC6 AUC”
  const labels = (t) => t.replace(/DOZĂ CALCULATĂ/g, "DOZĂ FINALĂ").replace(/Doză calculată/g, "Doză finală").replace(/\bAUC([\d.,–-]+) AUC\b/g, "AUC $1");
  g.sheetText = labels(g.sheetText);
  g.docx.paragraphs = g.docx.paragraphs.map(labels);
  if (!CHANGED.has(rid)) {
    g.sheetText = withRecommended(g.sheetText, drugs1, rid);
    g.docx.paragraphs = withRecommended(g.docx.paragraphs.join("\n"), drugs1, rid).split("\n");
  }
  const want = goldenWithTranslations(g.sheetText, reg);
  // Word avea numai data generării; acum are și ora (B-15)
  const noi = (s) => withoutB14(withoutB10(withoutB06(backToEn(s), reg)));
  const noiWord = (x) => noi(x.join("\n")).replace(/(Generat [\d.]+), [\d:]+ ·/, "$1 ·");
  check(`${rid}: urmele generării în fișele salvate`, docx.record.length === sheets.length && docx.record.every(areUrme) && new Set(docx.record.map((r) => r.no)).size === 1, JSON.stringify(docx.record.map((r) => [r.day, r.no, r.generatedAt, r.confirmations])));
  const got = noi(main);
  const d1 = firstLineDiff(want, got);
  const dDocx = firstLineDiff(goldenWithTranslations(g.docx.paragraphs.join("\n"), reg), noiWord(docx.sections[0]));
  const newRec = normRecord(docx.record.find((r) => !r.day || r.day === 1));
  if (CHANGED.has(rid) || sheets.length > 1 || (g.sheetRecord?.drugs || []).some((d) => NO_SOLVENT.test(String(d.route || "")) && d.solvent)) {
    // schemele schimbate și fișele zilelor 8/15: tot ce diferă, comparat cu lista verificată
    const snap = {
      sheet: lineDiff(want, got),
      word: lineDiff(goldenWithTranslations(g.docx.paragraphs.join("\n"), reg), noiWord(docx.sections[0])),
      record: keyDiff(normRecord(g.sheetRecord), newRec),
      fileName: g.docx.suggestedFilename === docx.name ? [] : [docx.name],
      extraSheets: sheets.slice(1).map((x) => withoutB14(x.text).replace(/Generat [\d.]+, [\d:]+/, "Generat …")),
      extraWord: docx.sections.slice(1).map((x) => withoutB14(x.join("\n")).replace(/Generat [\d.]+, [\d:]+/, "Generat …")),
      extraRecords: docx.record.filter((r) => r.day > 1).map((r) => normRecord({ ...r, day: undefined })),
    };
    newSnapshot[rid] = snap;
    if (!process.env.UPDATE) {
      const d = keyDiff(snapshot[rid] ?? null, JSON.parse(JSON.stringify(snap)));
      check(`${rid}: diferențele decise (sheets-changed.json)`, d.length === 0, d.slice(0, 3).join(" | "));
    }
  } else {
    const dRec = JSON.stringify(normRecord(g.sheetRecord)) === JSON.stringify(newRec) ? null : `fișa salvată diferă: ${keyDiff(normRecord(g.sheetRecord), newRec).slice(0, 3).join(" | ")}`;
    const dName = g.docx.suggestedFilename === docx.name ? null : `numele fișierului: ${docx.name}`;
    for (const x of [d1 && `fișa: ${d1}`, dDocx && `Word: ${dDocx}`, dRec, dName].filter(Boolean)) check(rid, false, x);
  }
  const pezi = docx.record.slice().sort((a, b) => (a.day || 1) - (b.day || 1));
  for (const [i, unde, t] of [...sheets.map((x, i) => [i, x.id, x.text]), ...docx.sections.map((x, i) => [i, `Word ${i + 1}`, x.join("\n")])]) {
    const n = (pezi[i]?.drugs || []).filter((d) => /^IV/.test(d.route) && Object.hasOwn(ADMIN, d.name)).length;
    check(`${rid}, ${unde}: premedicația nealeasă și administrarea i.v.`, t.split("Premedicație: NEALEASĂ").length === 2 && nrAdmin(t) === n, `${nrAdmin(t)} texte, ${n} medicamente`);
  }
  // fișele zilelor 8/15: pagini separate, aceleași în Word
  check(`${rid}: Word are câte o secțiune pe fișă`, docx.sections.length === sheets.length, `${docx.sections.length} secțiuni, ${sheets.length} fișe`);
  for (const s of sheets.slice(1)) {
    const day = s.id.replace("sheet-day-", "");
    check(`${rid}: fișa zilei ${day}`, s.text.includes(`· Ziua ${day}`) && s.text.includes("Data tratamentului"), s.text.slice(0, 200));
  }
  process.stdout.write(".");
}
if (app.errors.length) check("fără erori pe pagină", false, app.errors.join(" | "));
await app.close();
console.log(`\n${n} scheme comparate`);
if (process.env.UPDATE) {
  fs.writeFileSync(SNAP_FILE, JSON.stringify(ONLY ? { ...snapshot, ...newSnapshot } : newSnapshot, null, 1) + "\n");
  console.log(`scris ${SNAP_FILE}: ${Object.keys(newSnapshot).length} scheme – revizuiește diferențele`);
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
