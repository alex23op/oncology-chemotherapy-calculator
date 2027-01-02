// Compară arborele de elemente (etichete, clase, atribute de accesibilitate, texte) al
// ecranelor din versiunea actuală (oracol) cu cel din fișierul nou, în aceleași condiții
// (ceas fix, aceleași date introduse). Folosire:
//   node tests/oracle/dom-compare.mjs dist-single/oncologie.html [ecran...]
// Diferențele intenționate sunt listate în ACCEPTED (cu motivul); orice altă diferență e eroare.
import fs from "node:fs";
import path from "node:path";
import { openApp, vault, FIXED_NOW } from "./runner.mjs";
const FIXED = FIXED_NOW.getTime();

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const ORACLE = path.join(ROOT, "tests/oracle/.cache/harness.html");
const NEW = path.resolve(process.argv[2] || "dist-single/oncologie.html");
const ONLY = process.argv.slice(3);

// Serializează un subarbore: o linie pe element / text, cu indentare.
const SERIALIZE = (sel) => {
  const keep = ["role", "type", "for", "aria-label", "aria-current", "aria-expanded", "aria-hidden", "aria-live", "data-state", "data-testid", "placeholder", "disabled", "required", "maxlength", "step", "tabindex", "value", "data-orientation"];
  const out = [];
  const idLike = /^(radix-|:r)/;
  const walk = (n, d) => {
    if (n.nodeType === 3) {
      const t = n.textContent.replace(/\s+/g, " ").trim();
      if (t) out.push("  ".repeat(d) + '"' + t + '"');
      return;
    }
    if (n.nodeType !== 1) return;
    const tag = n.tagName.toLowerCase();
    if (tag === "svg") {
      out.push("  ".repeat(d) + "svg." + [...n.classList].sort().join("."));
      return;
    }
    const attrs = keep
      .filter((a) => n.hasAttribute(a))
      .map((a) => {
        let v = n.getAttribute(a);
        if (a === "for" && idLike.test(v)) v = "<id>";
        return `${a}=${JSON.stringify(v)}`;
      });
    if (n.id && !idLike.test(n.id)) attrs.unshift(`id=${JSON.stringify(n.id)}`);
    const cls = [...n.classList].sort().join(".");
    out.push("  ".repeat(d) + tag + (cls ? "." + cls : "") + (attrs.length ? " [" + attrs.join(" ") + "]" : ""));
    if (tag === "input" || tag === "textarea") return;
    for (const c of n.childNodes) walk(c, d + 1);
  };
  const root = document.querySelector(sel);
  if (root) walk(root, 0);
  return out;
};

const P = { lastName: "Popescu", firstName: "Ion", cnp: "1960515400004", foNumber: "FO-2026/123", weight: "80", height: "178", age: "60", creatinine: "1" };
async function fillPatient(pg) {
  for (const [k, v] of Object.entries(P)) await pg.fill("#" + k, v);
  await pg.locator("main button[role=combobox]").filter({ hasText: /^(Selectați sexul|Masculin|Feminin)$/ }).first().click();
  await pg.getByRole("option", { name: "Masculin", exact: true }).click();
  await pg.waitForTimeout(600);
}
const step = async (pg, label) => {
  await pg.locator("nav[aria-label=progress] button").filter({ hasText: label }).click();
  await pg.waitForTimeout(500);
};
async function openCancer(pg, cancerOriginal) {
  // Cardul tipului de cancer se găsește după poziție (numele diferă: original vs tradus).
  const idx = ["Breast Cancer", "Lung Cancer", "Head & Neck Cancer", "Gynaecological Cancers", "Genitourinary Cancers", "Gastrointestinal Cancers"].indexOf(cancerOriginal);
  await pg.locator("main .border.rounded-lg.p-4").nth(idx).locator("button").first().click();
  await pg.waitForTimeout(500);
}

async function chooseRegimen(pg, cancerOriginal, name) {
  await step(pg, "2.");
  await openCancer(pg, cancerOriginal);
  await pg.locator(`xpath=//h4[normalize-space(text())="${name}" or normalize-space(text())="${name.replace(/ \((Neoa|A)djuvant\)$/, "").replace(/ maintenance$/, " (întreținere)")}"]/ancestor::div[contains(@class,"p-3")][1]//button[normalize-space()="Calculează dozele"]`).first().click();
  await pg.waitForTimeout(800);
}
async function addPev(pg, solventLabel, meds) {
  await pg.getByRole("button", { name: "Adaugă PEV nou" }).first().click();
  await pg.waitForTimeout(300);
  await pg.locator("main button[role=combobox]").filter({ hasText: /^Fără solvent$/ }).last().click();
  await pg.getByRole("option", { name: solventLabel, exact: true }).click();
  await pg.waitForTimeout(200);
  for (const m of meds) {
    await pg.locator("main button[role=combobox]").filter({ hasText: "Selectează medicamente pentru acest PEV..." }).last().click();
    await pg.getByPlaceholder("Caută medicament...").fill(m);
    await pg.locator("[data-radix-popper-content-wrapper] .cursor-pointer").filter({ hasText: m }).first().click();
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(250);
  }
}

const SCREENS = {
  async step1_empty(pg) {
    return pg.evaluate(SERIALIZE, "main");
  },
  async step1_filled(pg) {
    await fillPatient(pg);
    return pg.evaluate(SERIALIZE, "main");
  },
  async step1_invalid(pg) {
    await fillPatient(pg);
    await pg.fill("#cnp", "1960515400005");
    await pg.fill("#weight", "500");
    await pg.locator("#lastName").focus();
    await pg.waitForTimeout(700);
    return pg.evaluate(SERIALIZE, "main");
  },
  async step2_list(pg) {
    await fillPatient(pg);
    await step(pg, "2.");
    return pg.evaluate(SERIALIZE, "main");
  },
  async step2_breast(pg) {
    await fillPatient(pg);
    await step(pg, "2.");
    await openCancer(pg, "Breast Cancer");
    return pg.evaluate(SERIALIZE, "main");
  },
  async step2_gi_colorectal(pg) {
    await fillPatient(pg);
    await step(pg, "2.");
    await openCancer(pg, "Gastrointestinal Cancers");
    await pg.locator("main button[role=combobox]").last().click();
    await pg.getByRole("option").nth(1).click();
    await pg.waitForTimeout(500);
    return pg.evaluate(SERIALIZE, "main");
  },
  async search_results(pg) {
    await fillPatient(pg);
    await pg.getByTestId("patient-save-current").click();
    await pg.waitForTimeout(300);
    await pg.getByTestId("patient-search-input").fill("Pop");
    await pg.waitForTimeout(400);
    return pg.evaluate(SERIALIZE, "[data-testid=patient-search]");
  },
  async step3_act(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await step(pg, "3.");
    return pg.evaluate(SERIALIZE, "main");
  },
  // cisplatină ≥50 mg/m²: nota de risc e doar sufixul pragului de doză
  async step3_cisplatin(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Lung Cancer", "Cisplatin 75 mg/m² + Etoposide 100 mg/m²");
    await step(pg, "3.");
    return pg.evaluate(SERIALIZE, "main");
  },
  async step3_two_pev(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Gastrointestinal Cancers", "mFOLFOX6");
    await step(pg, "3.");
    await addPev(pg, "Ser fiziologic 0.9% 100ml", ["Ondansetron", "Dexametazonă"]);
    await pg.clock.setFixedTime(FIXED + 1);
    await addPev(pg, "Glucoză 5% 250ml", ["Famotidină i.v."]);
    await pg.locator("main input[placeholder='1, 2, 3...'], main input[aria-label^='Număr de unități']").first().fill("2");
    await pg.locator("main select").first().selectOption("fiole");
    await pg.waitForTimeout(400);
    return pg.evaluate(SERIALIZE, "main");
  },
  async header(pg) {
    return pg.evaluate(SERIALIZE, "header");
  },
  // Pasul 4: AC-T (mai multe volume la doxorubicină), editarea, carboplatin (AUC), niraparib
  // (doză de ales din interval).
  // Pasul 5: fără „salt automat”, ca versiunea actuală să nu treacă singură la pasul 6 (O20).
  async step5_act(pg) {
    await pg.evaluate(() => localStorage.setItem("smartNavSettings", JSON.stringify({ autoCollapseEnabled: true, autoJumpEnabled: false, calendarFirst: false })));
    await pg.reload();
    await vault(pg);
    await pg.waitForTimeout(800);
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await step(pg, "5.");
    await pg.waitForTimeout(600);
    return pg.evaluate(SERIALIZE, "main");
  },
  async step4_act(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await step(pg, "4.");
    return pg.evaluate(SERIALIZE, "main");
  },
  async step4_act_edit(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "AC-T (Neoadjuvant)");
    await step(pg, "4.");
    await pg.getByRole("button", { name: "Editează" }).first().click();
    await pg.waitForTimeout(400);
    return pg.evaluate(SERIALIZE, "main");
  },
  async step4_carbo(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Breast Cancer", "Carboplatin/Paclitaxel");
    await step(pg, "4.");
    return pg.evaluate(SERIALIZE, "main");
  },
  async step4_niraparib(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Gynaecological Cancers", "Niraparib maintenance");
    await step(pg, "4.");
    return pg.evaluate(SERIALIZE, "main");
  },
  async step4_niraparib_300(pg) {
    await fillPatient(pg);
    await chooseRegimen(pg, "Gynaecological Cancers", "Niraparib maintenance");
    await step(pg, "4.");
    await pg.locator("[data-testid=dose-choice-0] button").nth(1).click();
    await pg.waitForTimeout(400);
    return pg.evaluate(SERIALIZE, "main");
  },
};

// Ecrane care au nevoie de ceas în mișcare: validarea din versiunea actuală folosește o
// întârziere măsurată cu Date.now(), care nu se declanșează niciodată cu ceasul înghețat.
const MOVING_CLOCK = new Set(["step1_invalid"]);

async function capture(file, name) {
  const app = await openApp(file, { frozen: !MOVING_CLOCK.has(name) });
  try {
    await app.page.setViewportSize({ width: 1300, height: 1800 });
    await vault(app.page);
    await app.page.waitForTimeout(800);
    const lines = await SCREENS[name](app.page);
    if (app.errors.length) lines.push("PAGE ERRORS: " + app.errors.join(" | "));
    return lines;
  } finally {
    await app.close();
  }
}

// Diferențe intenționate: [ecran sau "*", text din oracol (regex), text nou, motiv].
const ACCEPTED = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/oracle/dom-accepted.json"), "utf8"));
// Traducerile verificate (O16 și textele clinice, partea 1), aplicate doar în locurile unde
// aplicația nouă le afișează: insignele medicamentelor din cardurile schemelor, numele
// tipurilor de cancer, subcategoriile; din etapa 5 și textele din partea 2.
const DRUGS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/core/data/drug-display-names.ro.json"), "utf8"));
const CLIN = JSON.parse(fs.readFileSync(path.join(ROOT, "src/core/data/clinical-text.ro.json"), "utf8"));
// Numele medicamentelor din mesajele alarmelor și notele renale, în română (05.12.2026).
const NAMES_RE = new RegExp(`(?<![\\p{L}\\p{N}_-])(${Object.keys(DRUGS).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}_])`, "gu");
const namesInText = (t) => t.replace(NAMES_RE, (m) => DRUGS[m] ?? m);
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function translatedLine(line, ctx) {
  const m = line.match(/^(\s*)"(.*)"$/);
  if (m) {
    const [, ind, txt] = m;
    if (ctx.badge) {
      // Insigna medicamentului: bucăți de text separate – nume, doză, unitate, „(zi)”.
      if (DRUGS[txt]) return `${ind}"${DRUGS[txt]}"`;
      const d = txt.match(/^\((.*)\)$/);
      if (d) return `${ind}"(${CLIN.days[d[1]] ?? d[1]})"`;
      if (txt === "more") return `${ind}"altele"`;
    }
    // Partea 1b: eticheta categoriei și linia de tratament (insigne), biomarkerii nu apar în DOM
    // decât la trecerea mouse-ului (fereastră separată).
    if (ctx.anyBadge && CLIN.categories[txt]) return `${ind}"${CLIN.categories[txt]}"`;
    if (ctx.anyBadge && CLIN.linesOfTherapy[txt]) return `${ind}"${CLIN.linesOfTherapy[txt]}"`;
    // Pasul 3, riscul emetogen: numele medicamentului din rândul fiecărui medicament.
    if (ctx.riskDrug && DRUGS[txt]) return `${ind}"${DRUGS[txt]}"`;
    // Pasul 3, tabelul 1c (verificat 05.12.2026): nivelul și textele riscului emetogen.
    if (CLIN.riskTexts?.[txt]) return `${ind}"${CLIN.riskTexts[txt]}"`;
    // nota cu pragul de doză: partea de bază se traduce, sufixul doar după aprobare
    const only = txt.match(/^\(Dose ≥(\d+(?:\.\d+)?)(.*)\)$/);
    const tplOnly = CLIN.riskTexts?.["(Dose ≥{{threshold}}{{unit}})"];
    if (only && tplOnly) return `${ind}"${tplOnly.replace("{{threshold}}", only[1]).replace("{{unit}}", only[2])}"`;
    const dose = txt.match(/^(.*) \((Dose ≥(\d+(?:\.\d+)?)(.*))\)$/);
    if (dose && CLIN.riskTexts?.[dose[1]]) {
      const tpl = CLIN.riskTexts["(Dose ≥{{threshold}}{{unit}})"];
      const suffix = tpl ? tpl.replace("{{threshold}}", dose[3]).replace("{{unit}}", dose[4]) : `(${dose[2]})`;
      return `${ind}"${CLIN.riskTexts[dose[1]]} ${suffix}"`;
    }
    if (CLIN.riskLevels?.[txt]) return `${ind}"${CLIN.riskLevels[txt]}"`;
    // Partea 2 (etapa 5, L7, verificată 06.12.2026): descrierea schemei (pasul 2), programul
    // (pasul 5), avertismentul limitei de doză și nota medicamentului – textul întreg, exact.
    if (CLIN.regimenDescriptions?.[txt]) return `${ind}"${CLIN.regimenDescriptions[txt]}"`;
    if (CLIN.schedules?.[txt]) return `${ind}"${CLIN.schedules[txt]}"`;
    if (CLIN.limitWarnings?.[txt]) return `${ind}"${CLIN.limitWarnings[txt]}"`;
    if (CLIN.drugNotes?.[txt]) return `${ind}"${CLIN.drugNotes[txt]}"`;
    // Pasul 4: mesajele alarmelor și notele renale, cu numele românești.
    if (ctx.notice) return `${ind}"${namesInText(txt)}"`;
    // Pasul 4: numele medicamentului (titlul cardului), ziua și durata administrării.
    if (ctx.doseDrug && DRUGS[txt]) return `${ind}"${DRUGS[txt]}"`;
    const day = txt.match(/^• (.*)$/);
    if (ctx.doseCard && day && CLIN.days[day[1]]) return `${ind}"• ${CLIN.days[day[1]]}"`;
    if (ctx.doseCard && ctx.pMedium && CLIN.durations[txt]) return `${ind}"${CLIN.durations[txt]}"`;
    if (ctx.h3 && CLIN.cancerTypes[txt]) return `${ind}"${CLIN.cancerTypes[txt]}"`;
    if (ctx.trigger && CLIN.subtypes[txt]) return `${ind}"${CLIN.subtypes[txt]}"`;
    if (ctx.trigger && SUBCAT_DICT[txt]) return `${ind}"${CLIN.subtypes[SUBCAT_DICT[txt]]}"`;
  }
  if (ctx.doseCard) {
    line = line.replace(/value="([^"]*)"/, (m0, v) => (CLIN.durations[v] ? `value="${CLIN.durations[v]}"` : m0));
    // O12: „{drug}” netradus în eticheta câmpului „Doză finală”; numele în română peste tot.
    line = line.replace(/aria-label="(Introduceți [^"]* pentru )([^"]*)"/, (_, a, d) => `aria-label="${a}${d === "{drug}" ? (DRUGS[ctx.drug] ?? ctx.drug) : (DRUGS[d] ?? d)}"`);
  }
  return line
    .replace(/aria-label="Select (.*) regimen"/, 'aria-label="Selectează schema $1"')
    .replace(/aria-label="Calculate doses for (.*)"/, 'aria-label="Calculează dozele pentru $1"')
    .replace(/aria-label="Add to favorites"/, 'aria-label="Adaugă la favorite"')
    .replace(/aria-label="Remove from favorites"/, 'aria-label="Scoate de la favorite"')
    .replace(/aria-label="(.*) regimens"/, (_, c) => `aria-label="Schemele pentru ${CLIN.cancerTypes[c] ?? c}"`);
}
// Subcategoriile traduse deja de dicționar (versiunea actuală) -> cheia din date.
const RO = JSON.parse(fs.readFileSync(path.join(ROOT, "src/app/i18n/ro.json"), "utf8"));
const SUBCAT_DICT = {};
for (const [k, v] of Object.entries(RO.cancerSelector?.subcategories || {})) if (CLIN.subtypes[k]) SUBCAT_DICT[v] = k;

function applyAccepted(name, lines) {
  // Contextul fiecărei linii: în insignă (div rotunjit), în h3, în butonul de selecție.
  const out = [];
  const stack = [];
  let lastDrug = "";
  for (const line of lines) {
    const ind = line.match(/^\s*/)[0].length;
    while (stack.length && stack[stack.length - 1].ind >= ind) stack.pop();
    const ctx = {
      badge: stack.some((e) => /^div\..*rounded-full.*text-xs/.test(e.tag) && /border/.test(e.tag)),
      riskDrug: stack.length >= 2 && /^span\.font-medium$/.test(stack[stack.length - 1].tag) && /^div\.flex\.gap-2\.items-center\.mb-1$/.test(stack[stack.length - 2].tag),
      anyBadge: stack.some((e) => /^div\..*rounded-full/.test(e.tag)),
      h3: stack.some((e) => e.tag.startsWith("h3.font-semibold.text-foreground")),
      trigger: stack.some((e) => /role="combobox"/.test(e.tag)),
      notice: stack.some((e) => /data-testid="dose-(notice|check)-/.test(e.tag)),
      doseCard: stack.some((e) => /^div\.border(\.border-amber-500)?\.p-4\.rounded-lg/.test(e.tag)),
      doseDrug: stack.length && /^h4\.font-medium$/.test(stack[stack.length - 1].tag),
      pMedium: stack.length && /^p\.font-medium$/.test(stack[stack.length - 1].tag),
      drug: lastDrug,
    };
    if (ctx.doseDrug) {
      const m = line.match(/^\s*"(.*)"$/);
      if (m) lastDrug = m[1];
    }
    out.push(translatedLine(line, ctx));
    if (!/^\s*"/.test(line)) stack.push({ ind, tag: line.trim() });
  }
  let s = out.join("\n");
  for (const [screen, from, to] of ACCEPTED) if (screen === "*" || screen === name) s = s.replace(new RegExp(from, "g"), to);
  return s.split("\n");
}

// O15: alegerea volumului de solvent (nouă) nu există în versiunea actuală; se scoate din
// ecranul nou înainte de comparație (testată separat).
function withoutVolumeChoice(lines) {
  // extinsă la toate medicamentele i.v., cu tipul de solvent (29.12.2026)
  return withoutBlock(lines, /data-testid="solvent-\d+"/, '"Solvent"');
}
// Schemele schimbate prin decizia medicului (regimen-changes.json, 05.12.2026): cardurile lor din
// lista de scheme se scot de pe ambele părți; conținutul nou e verificat în
// src/core/__tests__/clinical-decisions.test.ts.
const CHANGED_IDS = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "tests/original/regimen-changes.json"), "utf8")).map((c) => c.id));
const CHANGED_NAMES = new Set(
  JSON.parse(fs.readFileSync(path.join(ROOT, "src/core/data/regimens.json"), "utf8"))
    .flatMap((g) => g.regimens)
    .filter((r) => CHANGED_IDS.has(r.id))
    .map((r) => r.name)
    // și numele vechi ale schemelor redenumite prin decizie (07.12.2026)
    .concat(JSON.parse(fs.readFileSync(path.join(ROOT, "tests/original/regimen-changes.json"), "utf8")).map((c) => c.from?.name).filter(Boolean)),
);
function withoutChangedRegimens(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/aria-label="Selectează schema (.*?)"/);
    if (m && CHANGED_NAMES.has(m[1])) {
      const ind = lines[i].match(/^\s*/)[0].length;
      while (i + 1 < lines.length && lines[i + 1].match(/^\s*/)[0].length > ind) i++;
      continue;
    }
    out.push(lines[i]);
  }
  return out;
}
// M2 (05.12.2026): la niraparib 300 mg ales din intervalul 200–300 nu mai apare mesajul
// „diferă de doza din protocol (200 mg)”; blocul se scoate din ecranul versiunii actuale.
function withoutM2(name, lines) {
  return name === "step4_niraparib_300" ? withoutBlock(lines, /data-testid="dose-check-0"/, "diferă de doza din protocol (200 mg)") : lines;
}
function withoutBlock(lines, head, text) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const ind = lines[i].match(/^\s*/)[0].length;
    const sub = [];
    for (let j = i + 1; j < lines.length && lines[j].match(/^\s*/)[0].length > ind; j++) sub.push(lines[j]);
    if (head.test(lines[i]) && sub.some((l) => l.includes(text))) {
      i += sub.length;
      continue;
    }
    out.push(lines[i]);
  }
  return out;
}

// Release 1 (07.12.2026): butoanele noi „Fișă nouă” și bifele „Nu se administrează” (verificate în
// tests/app/release1.mjs) se scot din ecranul nou; antetul cardului de doză are un spațiu în plus (gap-3).
function withoutRelease1(lines) {
  let out = withoutBlock(lines, /^\s*div\.flex\.justify-end$/, 'data-testid="new-sheet"');
  out = withoutBlock(out, /data-testid="new-sheet-review"/, '"Fișă nouă"').filter((l) => !/data-testid="new-sheet-review"/.test(l));
  out = withoutBlock(out, /^\s*label\.cursor-pointer/, '"Nu se administrează"');
  // avertismentele vârstă/sex din CNP (10.12.2026; verificate în tests/app/release2.mjs): vârsta
  // depinde de data zilei, deci nu intră în comparația exactă
  out = withoutBlock(out, /data-testid="(age|sex)-cnp(-date)?-mismatch"/, "CNP");
  // suprafața corporală folosită, la „Calcul doze” (31.12.2026; verificată în tests/app/scenarii-audit.mjs)
  out = withoutBlock(out, /data-testid="dose-bsa"/, '"Suprafață corporală folosită:"');
  return out.map((l) => l.replace(/^(\s*div\.flex)\.gap-3(\.items-center\.justify-between\.mb-3)$/, "$1$2"));
}

// Ecranele cu scheme schimbate prin decizie (de ex. step4_carbo: paclitaxel înaintea carboplatinei,
// carboplatina în 60 min, 07.12.2026): lista exactă a diferențelor, revizuită, în dom-decided.json.
// Orice altă diferență rămâne eșec. Refacere: DOM_DECIDED_WRITE=1 npm run test:dom
const DECIDED_FILE = path.join(ROOT, "tests/oracle/dom-decided.json");
const DECIDED = fs.existsSync(DECIDED_FILE) ? JSON.parse(fs.readFileSync(DECIDED_FILE, "utf8")) : {};
const decidedNew = {};
function lineDiff(x, y) {
  const L = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) (i++, j++);
    else if (j < y.length && (i === x.length || L[i][j + 1] >= L[i + 1][j])) out.push(`+${j} ${y[j++]}`);
    else out.push(`-${i} ${x[i++]}`);
  }
  return out;
}

let failed = 0;
for (const name of ONLY.length ? ONLY : Object.keys(SCREENS)) {
  const [a, b] = [
    withoutChangedRegimens(applyAccepted(name, withoutM2(name, await capture(ORACLE, name)))),
    withoutChangedRegimens(withoutRelease1(withoutVolumeChoice(await capture(NEW, name)))),
  ];
  const outDir = path.join(ROOT, ".build/dom");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name + ".oracle.txt"), a.join("\n"));
  fs.writeFileSync(path.join(outDir, name + ".new.txt"), b.join("\n"));
  const dd = a.join("\n") === b.join("\n") ? null : lineDiff(a, b);
  if (dd) decidedNew[name] = dd;
  if (!dd) console.log("identic   ", name, `(${a.length} linii)`);
  else if (JSON.stringify(DECIDED[name] || null) === JSON.stringify(dd) || process.env.DOM_DECIDED_WRITE) console.log("decis     ", name, `(${dd.length} linii diferite, dom-decided.json)`);
  else {
    failed++;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    console.log("DIFERIT   ", name, `prima diferență la linia ${i + 1}:`);
    for (let k = Math.max(0, i - 3); k < Math.min(Math.max(a.length, b.length), i + 6); k++)
      console.log(`  ${a[k] === b[k] ? " " : "≠"} acum:  ${a[k] ?? "—"}\n  ${a[k] === b[k] ? " " : "≠"} nou:   ${b[k] ?? "—"}`);
  }
}
if (process.env.DOM_DECIDED_WRITE) fs.writeFileSync(DECIDED_FILE, JSON.stringify(decidedNew, null, 1) + "\n");
process.exit(failed ? 1 : 0);
