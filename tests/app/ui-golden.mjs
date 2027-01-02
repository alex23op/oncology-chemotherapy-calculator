// Scenariile U01–U11 (tests/golden/ui) rulate pe fișierul construit, pentru pașii 1–5:
// aceleași date de pornire, același drum prin interfață (PEV, „Salvează dozele”, „Generează
// fișa”), apoi se compară cu versiunea actuală: dozele salvate, butonul de generare,
// ferestrele de confirmare, mesajele (sonner) și ce s-a scris în stocare (fișa, pacientul,
// programarea propusă, istoricul, formularul). Fișa tipărită și Word-ul vin în etapa 2c.
//
// Diferențe acceptate (decise), aplicate înainte de comparație – vezi `accepted()`.
// Folosire: node tests/app/ui-golden.mjs [dist-single/oncologie.html] [U01,U05]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, vault, stable } from "../oracle/runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const FILE = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv[3] ? process.argv[3].split(",") : null;
const DRUGS = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/drug-display-names.ro.json"), "utf8"));
const CLIN = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/clinical-text.ro.json"), "utf8"));

const NAMES_RE = new RegExp(`(?<![\\p{L}\\p{N}_-])(${Object.keys(DRUGS).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}_])`, "gu");
const namesInText = (t) => t.replace(NAMES_RE, (m) => DRUGS[m] ?? m);
/** Notele de pe fișă din versiunea actuală, cu numele românești (decizia din 05.12.2026). */
function namesInNotes(x) {
  const walk = (v, key) => {
    if (typeof v === "string") return key === "adjustmentNotes" ? namesInText(v) : v;
    if (Array.isArray(v)) return v.map((e) => walk(e, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, e]) => [k, walk(e, k)]));
    return v;
  };
  return walk(x, "");
}
// Regulile renale decise (05.12.2026) schimbă notele renale: se scot de pe ambele părți și se
// verifică separat, explicit, mai jos (RENAL_EXPECT). Restul notelor rămâne comparat exact.
const RENAL_NOTE = /^(Atenție: (la clearance-ul creatininei|medicamentul este contraindicat|medicamentul nu este recomandat|creatinina serică)|Aplicația nu are regulă renală|Clearance-ul creatininei este necunoscut)/;
const withoutRenal = (list) => {
  const rest = list.filter((x) => !RENAL_NOTE.test(x));
  return rest.length ? rest : undefined;
};
const RENAL_EXPECT = {
  // U03, 17 mL/min: cisplatină contraindicată; etopozid 15–50 → reducere 25% (era „nu are regulă renală”)
  U03: {
    0: [/^Atenție: medicamentul este contraindicat la clearance-ul creatininei de 17 mL\/min/],
    1: [/^Atenție: la clearance-ul creatininei de 17 mL\/min datele din aplicație indică o reducere de 25%/],
  },
  // U06, 37,6 mL/min: oxaliplatină 30–60 → nimic; capecitabină 1000 mg/m² la 30–50 → doar verificare
  U06: { 0: [], 1: [/^Atenție: la clearance-ul creatininei de 37.6 mL\/min, Capecitabine: la doza de start de 1000 mg\/m² nu se reduce doza/] },
  // U10, 49,3 mL/min: cisplatină contraindicată sub 60 (era reducere 50%); etopozid → reducere 25%
  U10: {
    0: [/^Atenție: medicamentul este contraindicat la clearance-ul creatininei de 49.3 mL\/min/],
    1: [/^Atenție: la clearance-ul creatininei de 49.3 mL\/min datele din aplicație indică o reducere de 25%/],
  },
};
// Schemele redenumite prin decizie (regimen-changes.json, de ex. „TCPH (Adjuvant HER2+)” →
// „TCPH (Neoadjuvant HER2+)”, 07.12.2026): în protocolul programării apare numele nou.
const CUR_NAMES = new Map(JSON.parse(fs.readFileSync(path.join(root, "src/core/data/regimens.json"), "utf8")).flatMap((g) => g.regimens.map((r) => [r.id, r.name])));
const RENAMES = JSON.parse(fs.readFileSync(path.join(root, "tests/original/regimen-changes.json"), "utf8"))
  .filter((c) => c.from && CUR_NAMES.get(c.id) && c.from.name !== CUR_NAMES.get(c.id))
  .map((c) => [c.from.name + " [", CUR_NAMES.get(c.id) + " ["]);
/** Diferențele decise, aplicate pe ambele părți. */
function accepted(x, renal = false) {
  const walk = (v, key) => {
    if (renal && key === "adjustments" && Array.isArray(v)) return withoutRenal(v);
    if (renal && key === "adjustmentNotes" && typeof v === "string") {
      const parts = withoutRenal(v.replace(/^⚠ /, "").split(" • "));
      return parts ? "⚠ " + parts.join(" • ") : undefined;
    }
    if (typeof v === "string") {
      // id-ul fișei: sufix aleator (vezi run-compat.mjs)
      if (/^\d{13}-[a-z0-9]{5}$/.test(v)) return v.slice(0, 14) + "*";
      // id-ul programării propuse: „c” + ceas + 4 caractere aleatoare
      if (/^c[a-z0-9]{8}[a-z0-9]{4}$/.test(v) && key === "id") return v.slice(0, 9) + "*";
      // numele schemelor redenumite prin decizie (30.12.2026: fără stadiu)
      if (key === "regimenName" || key === "lastRegimenName") return RENAMES.find(([a]) => a === v + " [")?.[1].slice(0, -2) ?? v;
      if (key === "prot") return RENAMES.reduce((t, [a, b]) => (t.startsWith(a) ? b + t.slice(a.length) : t), v);
      return v;
    }
    if (Array.isArray(v)) return v.map((e) => walk(e, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, e]) => [k, walk(e, k)]));
    return v;
  };
  return walk(x, "");
}
/** Mesajele: numele medicamentelor în română (O16). */
const roToast = (s) => Object.entries(DRUGS).reduce((t, [en, ro]) => t.replace(new RegExp(`\\b${en}\\b`, "g"), ro), s);
void CLIN;

const PEV_U01 = ["Ondansetron 8 mg (1 fiolă de 8 mg)", "Dexametazonă 8 mg (1 fiolă de 8 mg)"];
// doza scrisă, legată de numărul de fiole (B-09, 01.01.2027): câmpurile noi ale medicamentelor din PEV
const PEV_DOSE = { dose: 8, unitType: "fiole", unitCount: 1 };
// fără premedicație, aplicația întreabă la orice schemă (B-10, 01.01.2027); la U11 doar celelalte întrebări sunt refuzate
const NO_PREMED = "Nu e aleasă nicio premedicație. Pe fișă va scrie „Premedicație: NEALEASĂ”. Generezi totuși fișa?";
import { applyExpected } from "./solvent-expect.mjs";
const REG_DRUGS = new Map(JSON.parse(fs.readFileSync(new URL("../../src/core/data/regimens.json", import.meta.url), "utf8")).flatMap((x) => x.regimens).map((r) => [r.id, r.drugs]));
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok   " : "EȘEC "} ${name}${ok ? "" : "  " + detail}`);
  if (!ok) failures++;
};
/**
 * B-14 (01.01.2027): suprafața corporală intră nerotunjită în calcul. Ca dozele să se compare cu versiunea veche, pacientul
 * primește înălțimea care dă exact suprafața ei, rotunjită la 2 zecimale. Formula e scrisă separat (Du Bois 1916).
 */
function inaltimeExacta(pd) {
  const kg = Number(pd.weight) * (pd.weightUnit === "lbs" ? 0.453592 : 1), cm = Number(pd.height) * (pd.heightUnit === "inches" ? 2.54 : 1);
  if (!(kg > 0) || !(cm > 0)) return pd.height;
  const sc = 0.007184 * kg ** 0.425 * cm ** 0.725;
  return String(Math.round(Number(pd.height) * ((Math.round(sc * 100) / 100 + 1e-9) / sc) ** (1 / 0.725) * 1e8) / 1e8);
}
function firstDiff(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  // B-14 (01.01.2027): clearance-ul nu se mai rotunjește în calcul, iar dozele sub 10 mg au 2 zecimale
  if (typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 0.05001) return null;
  if (a && b && typeof a == "object" && typeof b == "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = firstDiff(a[k], b[k], `${p}.${k}`);
      if (d) return d;
    }
    if (Array.isArray(a) === Array.isArray(b)) return null; // toate câmpurile se potrivesc
  }
  return `${p}: acum=${JSON.stringify(a)?.slice(0, 160)} nou=${JSON.stringify(b)?.slice(0, 160)}`;
}

// O1 (decis 04.12.2026): la U05/U11 (pacient obez, AC-T), paclitaxel depășește limita doar din
// rotunjire („175.0 mg/m² depășește limita de 175”). Alarma nu mai apare: fără fereastra de
// confirmare și fără nota de pe fișă. U11 (confirmare refuzată) devine astfel identic cu U05:
// fișa se generează.
const O1_NOTE = "⚠ Doza finală de Paclitaxel (175.0 mg/m²) depășește limita recomandată de 175 mg/m²";
const goldenFor = (g) => {
  if (!["U05", "U11"].includes(g.case.id)) return g;
  const base = g.case.id === "U11" ? JSON.parse(fs.readFileSync(path.join(root, "tests/golden/ui/U05.json"), "utf8")) : g;
  const out = JSON.parse(JSON.stringify(base));
  out.case = g.case;
  out.dialogs = [];
  const strip = (list) => (list || []).forEach((d) => {
    if (typeof d.adjustmentNotes === "string") {
      const rest = d.adjustmentNotes.split("\n").filter((l) => l !== O1_NOTE);
      d.adjustmentNotes = rest.length ? rest.join("\n") : undefined;
    }
  });
  strip(out.storage.form?.doseData?.calculations);
  strip(out.storage.form?.doseData?.treatmentData?.calculatedDrugs);
  // Release 2 (09.12.2026): AC-T pe faze. Ciclul 1 e faza AC: paclitaxelul nu mai e în doze și pe
  // fișă; dozele se țin pe fază (cheia „ac-t-neoadj#ac”); fișa poartă faza.
  const noPac = (list) => (Array.isArray(list) ? list.filter((d) => (d?.drug?.name ?? d?.name) !== "Paclitaxel") : list);
  out.savedDoses = noPac(out.savedDoses);
  for (const s of out.storage.sheets || []) s.drugs = noPac(s.drugs);
  const f = out.storage.form || {};
  if (f.doseWork) {
    f.doseWork.key = String(f.doseWork.key).replace(/\|ac-t-neoadj\|/, "|ac-t-neoadj#ac|");
    f.doseWork.saved = noPac(f.doseWork.saved);
  }
  if (f.doseData) {
    f.doseData.calculations = noPac(f.doseData.calculations);
    const td = f.doseData.treatmentData;
    if (td) {
      td.calculatedDrugs = noPac(td.calculatedDrugs);
      td.regimen = PHASED_ACT;
    }
  }
  return out;
};
// schema din fișă: cu fazele și faza 1 (din datele curente)
const PHASED_ACT = (() => {
  const r = JSON.parse(fs.readFileSync(path.join(root, "src/core/data/regimens.json"), "utf8"))
    .flatMap((g) => g.regimens)
    .find((x) => x.id === "ac-t-neoadj");
  return { ...r, drugs: r.phases[0].use.map((i) => r.drugs[i]), phase: { id: "ac", label: r.phases[0].label, index: 1, count: 2, fromCycle: 1, toCycle: 4 } };
})();

// Aplicația ia schema mereu din datele ei, nu din formularul salvat (26.12.2026). Referința e făcută
// cu schemele de atunci: fiecare caz rulează pe o copie a aplicației în care schema lui e cea veche.
const HTML = fs.readFileSync(FILE, "utf8");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "ui-golden-"));
process.on("exit", () => fs.rmSync(TMP, { recursive: true, force: true }));
function appWith(reg, id) {
  const start = HTML.indexOf(`{id:${JSON.stringify(reg.id)},name:`);
  if (start < 0) throw new Error(`schema ${reg.id} nu e în aplicație`);
  let depth = 0, quote = "", i = start;
  for (; i < HTML.length; i++) {
    const ch = HTML[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "{" || ch === "[") depth++;
    else if ((ch === "}" || ch === "]") && --depth === 0) break;
  }
  if (/[{,]phases:\[/.test(HTML.slice(start, i))) return FILE; // schemele pe faze: datele curente, ca până acum
  const out = path.join(TMP, `${id}.html`);
  fs.writeFileSync(out, HTML.slice(0, start) + JSON.stringify(reg).replace(/</g, "\\u003c") + HTML.slice(i + 1));
  return out;
}

const files = fs.readdirSync(path.join(root, "tests/golden/ui")).filter((f) => /^U\d+\.json$/.test(f)).sort();
for (const f of files) {
  const g = goldenFor(JSON.parse(fs.readFileSync(path.join(root, "tests/golden/ui", f), "utf8")));
  // doar fișa (doseData) poartă notele traduse; dozele salvate (doseWork) rămân ca acum
  if (g.storage?.form?.doseData) g.storage.form.doseData = namesInNotes(g.storage.form.doseData);
  const c = g.case;
  if (ONLY && !ONLY.includes(c.id)) continue;
  const reg = g.storage.form?.regimenData?.selectedRegimen ?? g.seed.reg;
  const app = await openApp(appWith(reg, c.id), { onDialog: (d) => (c.declineConfirm && d.type() === "confirm" && d.message() !== NO_PREMED ? false : true) });
  const pg = app.page;
  await pg.setViewportSize({ width: 1300, height: 1800 });
  await vault(pg);
  await pg.evaluate(
    ({ pd, reg, choices, rid, cycle }) => {
      const st = { patientData: pd, regimenData: { selectedRegimen: reg }, isSessionComplete: false, lastUpdated: new Date(Date.now() - 3 * 3600e3).toISOString() };
      if (Object.keys(choices).length) {
        const who = String(pd.cnp || "").replace(/\D/g, "") || pd.fullName;
        st.doseWork = { key: `${who}|${rid}|${cycle}`, inputsKey: "seed", choices, saved: null };
      }
      localStorage.setItem("clinical-treatment-data", JSON.stringify(st));
    },
    { pd: { ...g.seed.pd, height: inaltimeExacta(g.seed.pd) }, reg, choices: g.seed.choices || {}, rid: c.regimen, cycle: c.cycle || 1 },
  );
  await pg.evaluate(() => window.__ocVault.flush());
  await pg.reload();
  await vault(pg);
  await pg.waitForTimeout(800);
  await pg.getByText("Reia datele").click();
  await pg.waitForTimeout(600);
  if (c.pev) {
    await pg.getByText("Îngrijiri suportive").first().click();
    await pg.waitForTimeout(800);
    await pg.getByText("Adaugă PEV nou").first().click();
    await pg.waitForTimeout(400);
    await pg.getByText("Fără solvent").first().click();
    await pg.getByRole("option", { name: c.pev.solvent }).click();
    await pg.getByText("Selectează medicamente pentru acest PEV...").click();
    for (const m of c.pev.meds) {
      await pg.getByPlaceholder("Caută medicament...").fill(m);
      await pg.waitForTimeout(200);
      await pg.getByText(m, { exact: true }).last().click();
    }
    await pg.keyboard.press("Escape");
    await pg.getByTestId("save-support").click();
    await pg.waitForTimeout(500);
  }
  await pg.getByText("Calcul doze").first().click();
  await pg.waitForTimeout(1200);
  const readToasts = () => pg.evaluate(() => [...document.querySelectorAll("[data-sonner-toast]")].map((t) => t.innerText.trim()));
  const older = await readToasts();
  await pg.getByText("Salvează dozele").last().click();
  await pg.waitForTimeout(600);
  const afterSave = await pg.evaluate(() => JSON.parse(localStorage.getItem("clinical-treatment-data")));
  const saved = (afterSave.doseWork && afterSave.doseWork.saved) || [];
  const genBtn = pg.getByText("Generează fișa tratament").last();
  const generateEnabled = await genBtn.isEnabled();
  // Sonner păstrează mesajele doar cât sunt vizibile (4 secunde); se citesc după salvare și după generare, ca un
  // calculator încărcat să nu le piardă pe cele dintâi.
  const early = (await readToasts()).filter((t) => !older.includes(t));
  if (generateEnabled) {
    await genBtn.click();
    await pg.waitForTimeout(2000);
  }
  const late = await readToasts();
  const toasts = late.concat(early.filter((t) => !late.includes(t)));
  const store = await pg.evaluate(() => {
    const j = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch {
        return localStorage.getItem(k);
      }
    };
    return { sheets: j("onco_sheets_v1"), patients: j("onco_patients_v1"), appts: j("onco_programator_v1"), hist: j("onco_programator_v1_hist"), form: j("clinical-treatment-data") };
  });
  // notele renale se scot doar la cazurile cu note schimbate prin decizie (RENAL_EXPECT)
  const H = inaltimeExacta(g.seed.pd);
  const exact = (k, v) => {
    if (k === "height" && String(v) === H) return typeof v === "number" ? Number(g.seed.pd.height) : g.seed.pd.height;
    if (/^(bsa|effectiveBsa|calculatedBsa)$/.test(k) && typeof v === "number") return Math.round(v * 1e5) / 1e5;
    // cheia datelor: suprafața la 1e-6 (era 1e-3), clearance-ul nerotunjit
    if (k === "inputsKey" && /^\d{7}\|/.test(v)) return v.replace(/^\d+/, (x) => String(Math.round(x / 1000))).replace(/[\d.]+$/, (x) => String(Math.round(x * 100) / 100));
    return v;
  };
  const N = (x) => JSON.parse(JSON.stringify(stable(accepted(x ?? null, c.id in RENAL_EXPECT))), exact);
  check(`${c.id}: dozele salvate`, !firstDiff(N(g.savedDoses), N(saved)), firstDiff(N(g.savedDoses), N(saved)));
  check(`${c.id}: butonul „Generează fișa” (${g.generateEnabled ? "activ" : "inactiv"})`, g.generateEnabled === generateEnabled);
  // Contraindicația renală cere confirmare (decizia medicului, 27.12.2026): fereastră nouă, exact aceasta
  const RENAL_CONFIRM = { U03: "17", U10: "49.3" }[c.id];
  const wantDialogs = g.dialogs.map((d) => roToast(d.message)).concat(RENAL_CONFIRM ? [`Cisplatină este contraindicat la clearance-ul creatininei de ${RENAL_CONFIRM} mL/min, conform datelor din aplicație. Generezi totuși fișa?`] : [], !c.pev && g.storage.sheets?.length ? [NO_PREMED] : []);
  check(`${c.id}: ferestrele de confirmare`, JSON.stringify(wantDialogs) === JSON.stringify(app.dialogs.map((d) => d.message)), JSON.stringify(app.dialogs));
  check(`${c.id}: mesajele`, JSON.stringify(g.toasts.map(roToast).sort()) === JSON.stringify([...toasts].sort()), JSON.stringify({ acum: g.toasts, nou: toasts }));
  // M7 (etapa 4): programările au acum versiunea „v” (1 la o programare nouă); se verifică și se scoate
  const vOk = (store.appts || []).every((a) => !a || a.v === 1);
  check(`${c.id}: versiunea programărilor (M7)`, vOk, JSON.stringify((store.appts || []).map((a) => a && a.v)));
  if (vOk && Array.isArray(store.appts)) store.appts = store.appts.map((a) => (a ? (({ v, ...r }) => (void v, r))(a) : a));
  // programarea ține și CNP-ul pacientului (30.12.2026, omonimi); se verifică și se scoate
  const cnp = store.sheets?.[0]?.cnp;
  check(`${c.id}: CNP-ul programărilor`, (store.appts || []).every((a) => !a || a.cnp === cnp), JSON.stringify((store.appts || []).map((a) => a?.cnp)));
  if (Array.isArray(store.appts)) store.appts = store.appts.map((a) => (a ? (({ cnp: _c, ...r }) => (void _c, r))(a) : a));
  // fără solvent la administrarea orală sau i.m. (decizia din 14.12.2026; și s.c.): așa se așteaptă acum
  const NO_SOLV = /^\s*(po|p\.o\.|oral|im|i\.m\.|sc|s\.c\.|sq)\s*$/i;
  const noSolvent = (list) => (Array.isArray(list) ? list.forEach((d) => d && NO_SOLV.test(String(d.route || "")) && "solvent" in d && (d.solvent = "")) : undefined);
  for (const sh of g.storage.sheets || []) noSolvent(sh?.drugs);
  noSolvent(g.storage.form?.doseData?.calculations);
  noSolvent(g.storage.form?.doseData?.treatmentData?.calculatedDrugs);
  for (const x of g.storage.form?.doseData?.treatmentData?.extraSheets || []) noSolvent(x?.calculatedDrugs);
  // solventul și volumul de pe fișă (decizia din 29.12.2026): valorile așteptate, scrise independent
  const full = [...(g.storage.form?.doseData?.treatmentData?.calculatedDrugs || [])];
  // (aplicația rulează cu schema veche a cazului, mai puțin la schemele pe faze; vezi appWith)
  const usedReg = g.storage.form?.regimenData?.selectedRegimen ?? g.seed.reg;
  const regDrugs = appWith(usedReg, `${c.id}-s`) === FILE ? REG_DRUGS.get(usedReg.id) || [] : usedReg.drugs;
  const src = (d) => regDrugs.find((x) => x.name === d.name && (`${x.dosage} ${x.unit}` === (d.schemeDose || `${d.dosage} ${d.unit}`))) || regDrugs.find((x) => x.name === d.name) || d;
  for (const sh of g.storage.sheets || []) for (const d of sh?.drugs || []) applyExpected(d, src(d));
  for (const d of [...full, ...(g.storage.form?.doseData?.calculations || [])]) applyExpected(d, src(d));
  // sărbătorile legale (auditul 2, 23.12.2026): propunerea trece de Crăciun și de Anul Nou
  for (const a of g.storage.appts || []) if (a) a.da = { "2026-12-25": "2026-12-28", "2027-01-01": "2027-01-04" }[a.da] || a.da;
  for (const h of g.storage.hist || []) if (h?.a) h.a = h.a.replace("25.12.2026", "28.12.2026").replace("01.01.2027", "04.01.2027");
  // premedicația din PEV ajunge și pe fișa salvată (lista pentru farmacie; auditul 2, N13)
  if (c.id === "U01" && g.storage.sheets?.[0]) g.storage.sheets[0].premeds = PEV_U01;
  for (const pev of [g.storage.form?.supportiveData?.groupedPremedications, g.storage.form?.doseData?.treatmentData?.solventGroups])
    for (const m of (pev?.groups || []).flatMap((x) => x.medications || [])) Object.assign(m, PEV_DOSE);
  // pacientul salvat ține și creatinina, cu ziua ei, și plafonul de 2 m² (B-02, 31.12.2026); înainte se pierdeau
  for (const p of g.storage.patients || []) {
    const f = g.storage.form?.patientData || {};
    Object.assign(p, { creatinine: f.creatinine || "", creatinineUnit: f.creatinineUnit || "mg/dL", bsaCapEnabled: !!f.bsaCapEnabled }, f.creatinine ? { creatinineDate: "2026-12-04" } : {});
  }
  if (process.env.SHOW) console.log(c.id, JSON.stringify(store.sheets?.[0]?.premeds), JSON.stringify(g.storage.form?.supportiveData?.groupedPremedications)?.slice(0, 700));
  // urmele generării (P-06, P-08, B-15; 01.01.2027), câmpuri noi; se verifică și se scot
  const td = store.form?.doseData?.treatmentData;
  for (const x of store.sheets || []) {
    check(`${c.id}: numărul și ora din fișa salvată`, /^\d{6}$/.test(x.no) && x.generatedAt > 0 && (!td || x.generatedAt === td.generatedAt), JSON.stringify([x.no, x.generatedAt, td?.generatedAt]));
    check(`${c.id}: confirmările din fișa salvată`, (x.confirmations || []).length === (x.day > 1 ? 0 : wantDialogs.length), JSON.stringify(x.confirmations));
    for (const k of ["no", "generatedAt", "confirmations"]) delete x[k];
  }
  for (const k of ["generatedAt", "seed", "confirmations"]) if (td) delete td[k];
  for (const k of ["sheets", "patients", "appts", "hist"]) check(`${c.id}: stocarea ${k}`, !firstDiff(N(g.storage[k]), N(store[k])), firstDiff(N(g.storage[k]), N(store[k])));
  const gf = g.storage.form || {}, nf = store.form || {};
  // auditul extern C2 (13.12.2026): amprenta fișei generate, câmp nou în doseData; se verifică și se scoate
  if (nf.doseData && "treatmentBasis" in nf.doseData) {
    check(`${c.id}: amprenta fișei (C2)`, typeof nf.doseData.treatmentBasis === "string" && /"inputs"/.test(nf.doseData.treatmentBasis));
    nf.doseData = (({ treatmentBasis, ...r }) => (void treatmentBasis, r))(nf.doseData);
  }
  for (const k of ["patientData", "regimenData", "supportiveData", "doseWork", "doseData"])
    check(`${c.id}: formularul ${k}`, !firstDiff(N(gf[k]), N(nf[k])), firstDiff(N(gf[k]), N(nf[k])));
  for (const [i, want] of Object.entries(RENAL_EXPECT[c.id] || {})) {
    const got = ((saved[i] && saved[i].adjustments) || []).filter((x) => RENAL_NOTE.test(x));
    const ok = got.length === want.length && want.every((re, j) => re.test(got[j]));
    check(`${c.id}: notele renale noi (medicamentul ${i})`, ok, JSON.stringify(got));
  }
  check(`${c.id}: fără erori pe pagină`, app.errors.length === 0, app.errors.join(" | "));
  await app.close();
}
console.log(failures ? `${failures} verificări eșuate` : "toate verificările au trecut");
process.exit(failures ? 1 : 0);
