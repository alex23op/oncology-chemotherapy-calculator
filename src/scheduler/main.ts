// cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Pagina programatorului: interfața, salvarea, fișierul de date, copiile, sincronizarea.
import { cleanHistory, LUNI, ZILE, ALL, TR, p2, iso, todayIso, daysFrom, addD, fmt, fmtY, mins, endT, esc, nz, pk, isProposed, act, byDateTime, overlaps, bedFree, laneLayout, dueList, analysisAlerts, weekDays, findSlot, nextTarget, planSeries, addHistory, historyFor, describeChange, pushUndo, backupStatus, dayAppts, RE_DATE, RE_TIME, normalizeAppts, TOX, cleanTox, toxSummary, maxTox, prevWithTox, stable, sameAppts, compareAppts, mergeAppts, mergeHistory } from "./logic";
import { loadPatients, savePatients, combinePatients } from "./patients";
import { PATIENTS_DEL, SHEETS_DEL, loadMarks } from "@/core/deletions";
import { catalogPhase } from "@/core/catalog";
import { differentCnp } from "@/core/patient";
import type { Appt } from "@/core/appointments";
import { otherBoundSheets, sheetDate, unmarkedSheetIds, SHEETS_KEY, loadSheets, matchSheet, pruneSheets, pharmacyRows, pharmacyDrug, saveSheets, combineSheets } from "./sheets";
import { cleanTS, flatExtras, mergeStamped, undoChange } from "./merge";
import { holiday, isIsoDay } from "@/core/appointments";
import { sameCureDate } from "@/core/sheets";
import { normalizeDecimal } from "@/core/text";
import { amountText, doseFromInput, doseToInput, iuText, num } from "@/core/format";
import { describeUnmarked, ANTHRA, LIM_KEY, PRIOR_KEY, effectiveLimit, cumulativeFor, describeRow, loadCtx, cnpsByName, migratePrior, priorCnpKey, setPrior, validateCnp, liposomalText, multiAnthraText } from "./cumulative";

import { linkOn, boardOn } from "@/core/link";
import { CLOSE, OPEN, bedBusy, bedColor, bedInUse, columnOf, copyOf, dayRange, hhmm, monthDays, placeIssues, placeOn, snapTo } from "./board";

// Fără legătura cu calculatorul (30.12.2026): nicio propunere, nicio analiză, nicio fișă în calendar.
var LINK = linkOn();
// Calendarul pe paturi (30.12.2026): așezarea nouă; cea veche rămâne pentru testele ei.
var BOARD = boardOn();
var KEY = "onco_programator_v1";
// O8 (etapa 3): id-ul unei programări sau al unei zile blocate = ceasul + un sufix aleator, ca două
// programări create în aceeași milisecundă (pe calculatoare diferite) să nu aibă același id.
function newId() {
  return String(Date.now()) + Math.random().toString(36).slice(2, 6).padEnd(4, "0");
}
var CK = "onco_programator_cap";
function today() {
  return todayIso();
}
var HL = [];
try {
  HL = cleanHistory(JSON.parse(localStorage.getItem(KEY + "_hist") || "[]"));
} catch (e) {
}
function saveHL() {
  try {
    localStorage.setItem(KEY + "_hist", JSON.stringify(HL));
  } catch (e) {
  }
}
function logH(a, text) {
  HL = addHistory(HL, { t: Date.now(), id: a.id, cod: a.cod, a: text });
  saveHL();
}
var UD = [];
// Auditul 2 (N6, 23.12.2026): „Revino” anulează doar modificarea făcută aici, nu tot ce s-a întâmplat de
// atunci. `snap` = starea dinainte, `after` = starea de după modificare (completată la prima salvare).
var stateJson = function() {
  return JSON.stringify({ A, B: BL });
};
function snapPush(label) {
  UD = pushUndo(UD, { label, snap: stateJson(), after: null });
}
function undoLast() {
  var it = UD[UD.length - 1];
  if (!it) return;
  UD = UD.slice(0, -1);
  $("tst").hidden = true;
  var r = undoChange(JSON.parse(it.snap), JSON.parse(it.after || stateJson()), { A, B: BL });
  A = r.A;
  BL = r.B;
  saveBL();
  save();
  render();
}
var LB = 0;
try {
  LB = +(localStorage.getItem(KEY + "_lb") || 0);
} catch (e) {
}
function markBackup() {
  LB = Date.now();
  try {
    localStorage.setItem(KEY + "_lb", String(LB));
  } catch (e) {
  }
}
var VIEW = "d";
try {
  VIEW = localStorage.getItem(KEY + "_view") === "w" ? "w" : "d";
} catch (e) {
}
function fmtTs(t) {
  return new Date(t).toLocaleString("ro-RO", { dateStyle: "short", timeStyle: "short" });
}
function dd(k) {
  return daysFrom(k, today());
}
function dueList2() {
  return dueList(A, today());
}
var CAT = (window as unknown as { __CAT__?: { l: string }[] }).__CAT__ || [];
// File System Access API (Chrome, Edge): nu e încă în tipurile standard ale TypeScript.
/* eslint-disable @typescript-eslint/no-explicit-any -- obiectele File System Access nu au tipuri standard */
declare function showSaveFilePicker(o?: unknown): Promise<any>;
declare function showOpenFilePicker(o?: unknown): Promise<any[]>;
declare function showDirectoryPicker(o?: unknown): Promise<any>;
/* eslint-enable @typescript-eslint/no-explicit-any */
/** Un element al paginii programatorului: câmpurile de formular, panourile <details>, butoanele. */
type El = HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement & HTMLDetailsElement;
function $(i: string): El {
  return document.getElementById(i) as El;
}
/** Elementul pe care s-a apăsat (sau care s-a schimbat) într-un eveniment. */
const tgt = (e: Event): El => e.target as El;
var CATL = {}, CATID = {};
CAT.forEach(function(r) {
  CATL[r.l] = r;
  CATID[(r as unknown as { id: string }).id] = r;
});
// etichetele de dinainte ale schemelor redenumite (30.12.2026): „AC-T (Neoadjuvant) [Breast Cancer]”
CAT.forEach(function(r) {
  var o = (r as { o?: string }).o;
  if (o && !CATL[o]) CATL[o] = r;
});
var T = { "Cur\u0103": ["var(--ac)", 120], "Consulta\u021Bie": ["var(--gn)", 30], "Imagistic\u0103": ["var(--am)", 45], "Analize": ["var(--sl)", 15] };
if (BOARD) {
  delete T["Analize"];
  T["Re\u021Bet\u0103"] = ["var(--sl)", 15];
}
var A = [];
var eid = null;
var y;
var m;
var sel;
var selId = null;
var LO = 420;
var HH = 56;
var TC = { "Chimioterapie": "#3b78d8", "Imunoterapie": "#8a5cd6", "Terapie \u021Bintit\u0103": "#e0832e", "Anti-HER2": "#d6477f", "Hormonoterapie": "#1a9c8c", "Alt tratament": "#64748b", "Consulta\u021Bie": "#2e9e5b", "Imagistic\u0103": "#b9801a", "Analize": "#6b7a8c" };
function bgc(a) {
  if (BOARD) return bedColor(columnOf(a, N()), N());
  return a.tip === "Cur\u0103" ? TC[a.trat] || TC["Alt tratament"] : TC[a.tip] || TC["Analize"];
}
function N() {
  return Math.min(50, Math.max(1, Math.floor(+$("cap").value) || 4));
}
function load() {
  try {
    var n0 = normalizeAppts(JSON.parse(localStorage.getItem(KEY) || "[]"));
    A = n0.ok;
    if (n0.skipped) setTimeout(function() {
      alert("Aten\u021Bie: " + n0.skipped + " program\u0103ri salvate au o dat\u0103 sau o or\u0103 imposibil\u0103 \u0219i nu pot fi afi\u0219ate.");
    }, 0);
    baseline();
  } catch (e) {
    A = [];
  }
  try {
    var c = localStorage.getItem(CK);
    if (c) $("cap").value = c;
  } catch (e) {
  }
}
var DL = [];
try {
  DL = JSON.parse(localStorage.getItem(KEY + "_del") || "[]");
  if (!Array.isArray(DL)) DL = [];
} catch (e) {
  DL = [];
}
function saveDL() {
  var lim = Date.now() - 400 * 864e5;
  DL = DL.filter(function(x) {
    return x && typeof x.id === "string" && +x.t > lim;
  }).slice(-5000);
  try {
    localStorage.setItem(KEY + "_del", JSON.stringify(DL));
  } catch (e) {
  }
}
function deadMap() {
  var m = {};
  DL.forEach(function(x) {
    var c = m[x.id];
    if (!c || (+x.t || 0) > c.t) m[x.id] = { t: +x.t || 0, v: +x.v > 0 ? +x.v : void 0 };
  });
  return m;
}
function addDead(list) {
  var m = deadMap();
  (Array.isArray(list) ? list : []).forEach(function(x) {
    if (x && typeof x.id === "string" && +x.t > (m[x.id] ? m[x.id].t : 0)) {
      var o: { id: string; t: number; v?: number } = { id: x.id.replace(/[^\w.-]/g, ""), t: +x.t };
      if (+x.v > 0) o.v = Math.floor(+x.v);
      DL.push(o);
      m[x.id] = { t: +x.t, v: o.v };
    }
  });
  saveDL();
}
var BASE = {}, BASEV = {};
function baseline() {
  // M7: versiunea cunoscută nu scade niciodată în această fereastră (de exemplu după un import sau
  // o restaurare cu date mai vechi): următoarea modificare primește o versiune mai mare decât orice
  // variantă văzută deja
  var prev = BASEV;
  BASE = {};
  BASEV = {};
  BASEX = extras();
  A.forEach(function(a) {
    BASE[a.id] = stable(a);
    BASEV[a.id] = Math.max(+a.v || 0, prev[a.id] || 0);
  });
}
// M7 (etapa 4): fiecare modificare crește versiunea programării (`v`); la combinare câștigă versiunea
// mai mare, nu ceasul calculatorului. Momentul (`upd`) rămâne pentru datele vechi și la egalitate.
// Auditul 2 (N7): momentul modificării dozelor anterioare, limitelor și zilelor blocate, ca la combinare
// să rămână varianta mai nouă, iar ce s-a șters să rămână șters (înainte câștiga mereu fișierul).
var TS_KEY = KEY + "_ts", BASEX = {};
function readTS() {
  return cleanTS(lsGet(TS_KEY, {}));
}
function extras() {
  return flatExtras(lsGet(PRIOR_KEY, {}), lsGet(LIM_KEY, {}), BL);
}
function stampExtras(now) {
  var cur = extras(), T = readTS(), n = 0;
  Object.keys(Object.assign({}, BASEX, cur)).forEach(function(k) {
    if (JSON.stringify(cur[k]) !== JSON.stringify(BASEX[k])) {
      T[k] = now;
      n++;
    }
  });
  if (n) try {
    localStorage.setItem(TS_KEY, JSON.stringify(T));
  } catch (e) {
  }
}
function stamp() {
  stampExtras(Date.now());
  var now = Date.now(), seen = {}, changed = false;
  A.forEach(function(a) {
    seen[a.id] = 1;
    if (BASE[a.id] === void 0 || BASE[a.id] !== stable(a)) {
      a.upd = now;
      a.v = Math.max(+a.v || 0, BASEV[a.id] || 0) + 1;
    }
  });
  Object.keys(BASE).forEach(function(id) {
    if (!seen[id]) {
      DL.push(BASEV[id] ? { id, t: now, v: BASEV[id] } : { id, t: now });
      changed = true;
    }
  });
  var before = DL.length;
  DL = DL.filter(function(x) {
    return !seen[x.id];
  });
  if (changed || DL.length !== before) saveDL();
  baseline();
}
function save() {
  stamp();
  var u = UD[UD.length - 1];
  if (u && !u.after) u.after = stateJson();
  try {
    localStorage.setItem(KEY, JSON.stringify(A));
    localStorage.setItem(CK, $("cap").value);
  } catch (e) {
    alert("Nu s-a putut salva local. Folose\u0219te Export.");
  }
  fileWrite();
  dirWrite();
  snap();
}
/** La omonimi, cardul arată și CNP-ul (30.12.2026). */
function twinCnp(a) {
  return a.cnp && (knownCnps()[pk(a.cod)] || []).some(function(c) {
    return c !== a.cnp;
  }) ? " \xB7 CNP " + esc(a.cnp) : "";
}
function card(a) {
  var c = (T[a.tip] || T["Analize"])[0], stx = isProposed(a) ? "de confirmat (propus\u0103 din calculator)" : ST[a.st] || "programat", an = "";
  if (a.an && a.an.length) {
    var np = a.an.filter(function(x) {
      return !x.d;
    }).length, cl = np ? dd(a.da) <= 1 ? "rd" : "am" : "gn";
    an = '<div class="an"><span class="pill ' + cl + '">Analize ' + (a.an.length - np) + "/" + a.an.length + "</span> " + a.an.map(function(x, j) {
      return '<label class="ck"><input type="checkbox" data-i="' + a.id + '" data-j="' + j + '"' + (x.d ? " checked" : "") + "> " + esc(x.n) + "</label>";
    }).join("") + "</div>";
  }
  return '<div class="card' + (!act(a) ? " x" : "") + '" style="margin:6px 0 0"><div class="top"><b>' + a.ti + "\u2013" + endT(a) + " \xB7 " + esc(a.cod) + " \xB7 " + a.dur + " min" + twinCnp(a) + '</b><span class="pill" style="color:' + c + '">' + esc(a.tip) + '</span></div><div class="mu">' + stx + (a.trat ? " \xB7 " + esc(a.trat) : "") + (a.prot ? " \xB7 " + esc(a.prot) : "") + (a.cn ? " \xB7 ciclul " + a.cn + (a.cyn ? " din " + a.cyn : "") : "") + (a.zi > 1 ? " \xB7 ziua " + a.zi : "") + (a.mo ? " \xB7 " + esc(a.mo) : "") + (a.nt ? " \xB7 " + esc(a.nt) : "") + "</div>" + sheetLine(a) + cumLine(a) + toxLine(a) + an + '<div class="bar">' + (isProposed(a) ? '<button class="p" data-a="cfm" data-i="' + a.id + '">Confirm\u0103 programarea</button>' : "") + '<button data-a="ok" data-i="' + a.id + '">Efectuat</button><button data-a="no" data-i="' + a.id + '">Anulat</button>' + (a.pid && !(a.zi > 1) ? '<button data-a="calc" data-i="' + a.id + '">Calculator</button>' : "") + (a.tip === "Cur\u0103" && act(a) && !(a.zi > 1) ? '<button data-a="nx" data-i="' + a.id + '">Propune urm\u0103toarea</button><button data-a="se" data-i="' + a.id + '">Toate ciclurile</button>' : "") + (a.zi > 1 ? "" : '<button data-a="cp" data-i="' + a.id + '">Copiaz\u0103</button>') + '<button data-a="ed" data-i="' + a.id + '">Editeaz\u0103</button><button data-a="dl" data-i="' + a.id + '">\u0218terge</button></div>' + histBox(a) + "</div>";
}
// 27.12.2026: programarea are și o fișă generată la altă dată (calculatorul deschis din cura nemarcată)
function twoSheets(a) {
  var S = loadSheets(), sh = a.tip === "Cur\u0103" ? matchSheet(S, a) : null, o = otherBoundSheets(S, a, sh);
  if (!sh || sh.far || !o.length) return "";
  return "Programarea are fișe la date diferite: " + [sh].concat(o).map(function(s) {
    return fmtY(sheetDate(s));
  }).join(" și ") + ". La „Efectuat” se adună dozele din fișa din " + fmtY(sheetDate(sh)) + ". Dacă cura s-a dat la altă dată, mută întâi programarea la acea dată.";
}
function sheetLine(a) {
  var two = twoSheets(a);
  return sheetLine1(a) + (two ? '<div class="mu" data-two-sheets><b>\u26A0 ' + esc(two) + "</b></div>" : "");
}
function sheetLine1(a) {
  if (a.tip !== "Cur\u0103") return "";
  var sh = matchSheet(loadSheets(), a), of = sh && RE_DATE.test(String(sh.treatmentDate || "")) ? " din " + fmtY(sh.treatmentDate) : "";
  // Auditul 2 (N4): fișa altei cure (aceeași schemă și același ciclu, la altă dată) nu e fișa acesteia
  if (sh && sh.far) return '<div class="mu">Fi\u0219\u0103 nesalvat\u0103 \u2013 deschide calculatorul pentru a o genera (exist\u0103 doar o fi\u0219\u0103 veche' + of + ")</div>";
  return '<div class="mu">' + (sh ? "Fi\u0219\u0103 salvat\u0103: " + esc(sh.regimenName) + ", ciclul " + esc(sh.cycle) + (sh.moved ? of + " \u2013 <b>\u26A0 programarea a fost mutat\u0103; verific\u0103 dozele</b>" : "") + (sh.weak ? of + ", asociat\u0103 dup\u0103 nume \u2013 verific\u0103 pacientul" : "") + (sh.mismatch ? " \u2013 <b>\u26A0 " + (differentCnp(a.cnp, sh.cnp) ? "cu alt CNP (" + esc(sh.cnp) + ")" : "pe numele \u201E" + esc(sh.fullName) + "\u201D") + "</b>" : "") + " (" + fmtTs(sh.savedAt) + ")" : "Fi\u0219\u0103 nesalvat\u0103 \u2013 deschide calculatorul pentru a o genera") + "</div>";
}
function histBox(a) {
  var L = historyFor(HL, a.id);
  if (!L.length) return "";
  return '<details class="hs"><summary>Istoric (' + L.length + ")</summary>" + L.slice().reverse().map(function(e) {
    return "<div>" + fmtTs(e.t) + " \xB7 " + esc(e.a) + "</div>";
  }).join("") + "</details>";
}
// H5 (auditul terț, 06.12.2026): o eroare în lista „De programat / de verificat” nu mai e ascunsă
function renderMoreSafe() {
  var w = document.getElementById("rmerr");
  try {
    renderMore();
    if (w) w.remove();
  } catch (e) {
    try {
      console.error("renderMore", e);
    } catch (x) {
    }
    if (!w) {
      w = document.createElement("div");
      w.id = "rmerr";
      w.className = "bnr";
      w.setAttribute("role", "alert");
      w.textContent = "\u26A0 Lista \u201EDe programat / de verificat\u201D \u0219i starea copiilor de siguran\u021B\u0103 nu au putut fi afi\u0219ate (eroare nea\u0219teptat\u0103). Program\u0103rile sunt salvate. Re\xEEnc\u0103rca\u021Bi pagina; dac\u0103 mesajul r\u0103m\xE2ne, verifica\u021Bi manual program\u0103rile care urmeaz\u0103 \u0219i anun\u021Ba\u021Bi pe cine \xEEntre\u021Bine aplica\u021Bia.";
      document.body.insertBefore(w, document.body.firstChild);
    }
  }
}
function render() {
  renderMoreSafe();
  $("mt").textContent = LUNI[m] + " " + y;
  var h = ZILE.map(function(z) {
    return '<div class="dh">' + z.slice(0, 2) + "</div>";
  }).join("");
  var first = (new Date(y, m, 1).getDay() + 6) % 7, start = new Date(y, m, 1 - first), td = today();
  for (var i = 0; i < 42; i++) {
    var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = iso(d.getFullYear(), d.getMonth(), d.getDate());
    var L = A.filter(function(a) {
      return a.da === k && act(a);
    });
    var dots = L.slice(0, 6).map(function(a) {
      return '<span class="dot" style="background:' + bgc(a) + '"></span>';
    }).join("");
    h += '<div class="d' + (d.getMonth() !== m ? " o" : "") + (k === td ? " t" : "") + (k === sel ? " s" : "") + (isBl(k) ? " bk" : "") + '" data-k="' + k + '">' + d.getDate() + '<div class="dots">' + dots + "</div>" + (L.length ? '<div class="cnt">' + L.length + "</div>" : "") + "</div>";
  }
  $("gr").innerHTML = h;
  var s = /* @__PURE__ */ new Date(sel + "T00:00:00");
  $("dt").textContent = ZILE[(s.getDay() + 6) % 7] + ", " + s.getDate() + " " + LUNI[s.getMonth()] + " " + s.getFullYear();
  $("gd").value = sel;
  var D = A.filter(function(a) {
    return a.da === sel;
  }), n = N(), H = HH, lo = 420, hi = 1080;
  D.forEach(function(a) {
    lo = Math.min(lo, Math.floor(mins(a.ti) / 60) * 60);
    hi = Math.max(hi, Math.ceil((mins(a.ti) + +a.dur) / 60) * 60);
  });
  hi = Math.min(hi, 1440);
  if (BOARD) {
    var rg = dayRange(D);
    lo = rg[0];
    hi = rg[1];
  }
  LO = lo;
  var tot = (hi - lo) / 60 * H, cols = [];
  for (var b = 1; b <= n; b++) cols.push({ t: "Pat " + b, L: D.filter(function(a) {
    return BOARD ? columnOf(a, n) === b : a.tip === "Cur\u0103" && +a.loc === b;
  }) });
  cols.push({ t: "Alte", L: D.filter(function(a) {
    return BOARD ? !columnOf(a, n) : a.tip !== "Cur\u0103" || !(+a.loc >= 1 && +a.loc <= n);
  }) });
  var g = '<div class="scg" style="grid-template-columns:' + (BOARD ? 52 : 36) + 'px repeat(' + cols.length + ',minmax(' + (BOARD ? 150 : 86) + 'px,1fr))"><div class="cx0"></div>';
  cols.forEach(function(c, ci) {
    var occ = c.L.filter(function(a) {
      return act(a);
    }).reduce(function(t, a) {
      return t + +a.dur;
    }, 0);
    g += '<div class="ch"' + (BOARD ? ' style="border-top-color:' + bedColor(ci < n ? ci + 1 : 0, n) + '"' : "") + ">" + c.t + '<div class="cnt">' + (BOARD ? hoursText(occ) || "liber" : occ ? Math.round(occ / 6) / 10 + " h" : "liber") + "</div></div>";
  });
  g += '<div class="ax" style="height:' + tot + 'px">';
  for (var hh = lo; hh < hi; hh += 60) g += '<span style="top:' + ((hh - lo) / 60 * H + (hh === lo ? 1 : -7)) + 'px">' + p2(hh / 60) + ":00</span>";
  g += "</div>";
  var nowM = (/* @__PURE__ */ new Date()).getHours() * 60 + (/* @__PURE__ */ new Date()).getMinutes();
  cols.forEach(function(c, ci) {
    var lay = laneLayout(c.L), r = lay.rows;
    var w = 100 / (lay.lanes || 1);
    g += '<div class="co" data-c="' + ci + '" style="height:' + tot + "px;background-size:100% " + H + 'px">';
    r.forEach(function(x) {
      if (BOARD) {
        g += boardEv(x[0], (mins(x[0].ti) - lo) / 60 * H, Math.max(17, +x[0].dur / 60 * H - 2), x[1] * w, w, true);
        return;
      }
      var a = x[0], top = (mins(a.ti) - lo) / 60 * H, ht = Math.max(18, +a.dur / 60 * H - 2), pen = a.st === "programat" && a.an && a.an.some(function(q) {
        return !q.d;
      });
      g += '<div class="ev' + (a.id === selId ? " sl" : "") + (!act(a) ? " cx" : "") + (isProposed(a) ? " pr" : "") + '" data-i="' + a.id + '" style="top:' + top + "px;height:" + ht + "px;left:calc(" + x[1] * w + "% + 1px);width:calc(" + w + "% - 3px);background:" + bgc(a) + '"><b>' + a.ti + "</b> " + esc(a.cod) + (pen ? " \u26A0" : "") + (isProposed(a) ? " (?)" : "") + (a.st === "efectuat" ? " \u2713" : a.st === "redus" ? " \u2713\u2193" : a.st === "amanat" ? " \u23F8" : "") + (ht >= 40 ? '<div class="s2">' + esc(a.tip === "Cur\u0103" ? a.prot || a.trat : a.tip) + (a.cn ? " \xB7 C" + a.cn + (a.cyn ? "/" + a.cyn : "") + (a.zi > 1 ? " Z" + a.zi : "") : "") + " \xB7 " + a.dur + " min</div>" : "") + "</div>";
    });
    if (sel === td && nowM >= lo && nowM < hi) g += '<div class="now" style="top:' + (nowM - lo) / 60 * H + 'px"></div>';
    g += "</div>";
  });
  $("sc").innerHTML = g + "</div>";
  if (BOARD) renderSide(D);
  if (VIEW === "w") renderWeek();
  $("vd").className = VIEW === "d" ? "on" : "";
  $("vw").className = VIEW === "w" ? "on" : "";
  $("undo").hidden = !UD.length;
  if (UD.length) {
    $("undo").textContent = "\u21B6 Revino" + (BOARD ? "" : ": " + UD[UD.length - 1].label);
    $("undo").title = "Anuleaz\u0103: " + UD[UD.length - 1].label;
  }
  var sa = A.filter(function(a) {
    return a.id === selId && a.da === sel;
  })[0];
  $("ls").innerHTML = sa ? card(sa) : '<p class="mu">Atinge o programare pentru detalii sau o zon\u0103 liber\u0103 din calendar pentru a programa rapid.</p>';
  var al = analysisAlerts(A, today());
  $("al").hidden = !LINK || !al.length;
  $("al").innerHTML = "<b>Alerte analize</b>" + al.map(function(a) {
    return '<div class="ln ' + (dd(a.da) <= 1 ? "rd" : "am") + '" data-k="' + a.da + '">' + esc(a.cod) + " \xB7 " + fmt(a.da) + " \xB7 lipsesc: " + a.an.filter(function(x) {
      return !x.d;
    }).map(function(x) {
      return esc(x.n);
    }).join(", ") + "</div>";
  }).join("");
}
function setSel(k) {
  sel = k;
  var a = k.split("-");
  y = +a[0];
  m = +a[1] - 1;
  render();
}
function bedOpts(v) {
  var h = '<option value="0">Primul liber</option>';
  for (var i = 1; i <= Math.max(N(), v || 0); i++) h += '<option value="' + i + '">Pat ' + i + "</option>";
  $("lc").innerHTML = h;
  $("lc").value = v || 0;
}
function anBox(names) {
  $("anBox").innerHTML = ALL.map(function(n) {
    return '<label class="ck"><input type="checkbox" value="' + esc(n) + '"' + (names.indexOf(n) > -1 ? " checked" : "") + "> " + esc(n) + "</label>";
  }).join("");
}
function getAn(old) {
  var prev = old && old.an || [];
  return Array.prototype.map.call($("anBox").querySelectorAll("input:checked"), function(c) {
    var p = prev.filter(function(x) {
      return x.n === c.value;
    })[0];
    return { n: c.value, d: !!(p && p.d) };
  });
}
function toggleW() {
  $("xW").hidden = $("tip").value !== "Cur\u0103" && $("tip").value !== "Consulta\u021Bie";
  $("cW").hidden = $("tip").value !== "Cur\u0103";
  $("iW").hidden = $("tip").value !== "Imagistic\u0103";
}
var cb = null;
// programarea copiată: schema ei rămâne și dacă numele schemei s-a schimbat între timp
var cpy = null;
function copyForm(a, due?) {
  openForm(null, { tip: a.tip, ti: a.ti, loc: 0 });
  $("cod").value = a.cod;
  $("dur").value = a.dur;
  $("nt").value = a.nt || "";
  if (a.tip === "Cur\u0103") {
    $("tr").value = a.trat || "Chimioterapie";
    anBox((a.an || []).map(function(x) {
      return x.n;
    }));
    $("iv").value = a.iv || 21;
  }
  $("pr").value = a.prot || "";
  protInfo();
  $("cn").value = a.cn ? a.st === "amanat" ? a.cn : a.cn + 1 : "";
  if (a.tip === "Imagistic\u0103") $("rv").value = a.rv == null ? 12 : a.rv;
  var gap = a.tip === "Imagistic\u0103" ? (a.rv || 12) * 7 : a.iv || 21;
  $("da").value = due || addD(a.da, gap);
  cb = a.da;
  cpy = { prot: a.prot || "", pid: a.pid, cyn: a.cyn, cod: a.cod, cnp: a.cnp };
  $("ft").textContent = "Copie programare \u2013 alege data";
  toggleW();
  toxPrev();
}
$("toxg").innerHTML = TOX.map(function(t) {
  return "<div><label>" + esc(t[1]) + '</label><select data-tox="' + t[0] + '"><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></div>';
}).join("");
function setTox(t) {
  var c = cleanTox(t) || {};
  Array.prototype.forEach.call($("toxg").querySelectorAll("select"), function(x) {
    x.value = String(c[x.dataset.tox] || 0);
  });
}
function getTox() {
  var o = {};
  Array.prototype.forEach.call($("toxg").querySelectorAll("select"), function(x) {
    if (+x.value > 0) o[x.dataset.tox] = +x.value;
  });
  return cleanTox(o);
}
function prevText(p) {
  return fmtY(p.da) + (p.cn ? ", ciclul " + p.cn : "") + ": " + (toxSummary(p.tox) || "f\u0103r\u0103 toxicitate notat\u0103");
}
function toxPrev() {
  var p = prevWithTox(A, $("cod").value, $("da").value || sel, $("ti").value || "23:59", eid || void 0);
  $("toxprev").innerHTML = p ? '<div class="toxp"><b>La programarea anterioar\u0103 (' + esc(prevText(p)) + ")</b>" + ((p.cln || "").trim() ? "<br>Not\u0103: " + esc(p.cln) : "") + "</div>" : "";
}
function toxLine(a) {
  var s = toxSummary(a.tox), h = "";
  if (s) h += '<div class="mu"><span class="pill ' + (maxTox(a.tox) >= 3 ? "rd" : "am") + '">Toxicitate</span> ' + esc(s) + "</div>";
  if ((a.cln || "").trim()) h += '<div class="mu cln">Not\u0103 clinic\u0103: ' + esc(a.cln) + "</div>";
  if (a.tip === "Cur\u0103" || a.tip === "Consulta\u021Bie") {
    var p = prevWithTox(A, a.cod, a.da, a.ti, a.id);
    if (p) h += '<div class="mu">Anterior (' + esc(prevText(p)) + ")" + ((p.cln || "").trim() ? " \xB7 not\u0103: " + esc(p.cln) : "") + "</div>";
  }
  return h;
}
$("cod").oninput = toxPrev;
$("da").onchange = toxPrev;
$("ti").onchange = toxPrev;
function cumCtx() {
  return Object.assign(loadCtx(), { appts: A });
}
function cumLine(a) {
  if (a.tip !== "Cur\u0103") return "";
  var r = cumulativeFor(cumCtx(), a.cod, { forAppt: a, today: todayIso() }), h = "";
  r.rows.forEach(function(x) {
    h += '<div class="mu"><span class="pill ' + (x.over ? "rd" : x.pct && x.pct >= 80 ? "am" : "") + '">Doz\u0103 cumulat\u0103</span> ' + esc(describeRow(x)) + (x.over ? " \u2013 <b>dep\u0103\u0219e\u0219te limita</b>" : "") + (x.ageText ? " <b>\u26A0 " + esc(x.ageText) + "</b>" : "") + (x.cautionText ? " <b>\u26A0 " + esc(x.cautionText) + "</b>" : "") + "</div>";
  });
  if (r.multiAnthra) h += '<div class="mu"><b>\u26A0 ' + esc(multiAnthraText(r.multiAnthra)) + "</b></div>";
  if (r.liposomal) h += '<div class="mu"><b>\u26A0 ' + esc(liposomalText(r.liposomal)) + "</b></div>";
  if (r.priorOtherCnp) h += '<div class="mu"><b>\u26A0 Există doze anterioare pentru alt pacient cu același nume (alt CNP); nu sunt adunate aici. Verifică pacientul.</b></div>';
  if (r.priorDiffers) h += '<div class="mu"><b>\u26A0 Dozele anterioare diferă între versiuni (modificate pe un calculator cu versiunea veche); s-a folosit valoarea mai mare. Verifică în „Doze cumulative”.</b></div>';
  if (r.priorByName) h += '<div class="mu"><b>\u26A0 Dozele anterioare sunt introduse pe nume, nu pe CNP: pot fi ale unui omonim. Verifică în „Doze cumulative”.</b></div>';
  if (r.homonym && (r.rows.length || r.unmarked)) h += '<div class="mu"><b>\u26A0 Exist\u0103 fi\u0219e cu CNP diferite pentru acest nume: totalul poate amesteca pacien\u021Bi. Verific\u0103.</b></div>';
  if (r.otherName) h += '<div class="mu"><b>\u26A0 ' + (r.otherName === 1 ? "O fi\u0219\u0103 legat\u0103 de programare este" : r.otherName + " fi\u0219e legate de program\u0103ri sunt") + " pe alt nume: dozele nu sunt adunate la cumulative. Verific\u0103 pacientul.</b></div>";
  if (r.missingSheets) h += '<div class="mu"><span class="pill am">Total incomplet</span> <b>\u26A0 ' + (r.missingSheets === 1 ? "O cur\u0103 efectuat\u0103 nu are fi\u0219\u0103 salvat\u0103: dozele ei nu sunt incluse \xEEn total. Dac\u0103 a con\u021Binut" : r.missingSheets + " cure efectuate nu au fi\u0219\u0103 salvat\u0103: dozele lor nu sunt incluse \xEEn total. Dac\u0103 au con\u021Binut") + " aceste medicamente, adaug\u0103 dozele ca \u201Eanterioare\u201D (\u201EDoze cumulative\u201D).</b></div>";
  if (r.unmarked) h += '<div class="mu" data-unmarked><span class="pill am">Cure nemarcate</span> <b>\u26A0 Cure trecute nemarcate „efectuat”, neincluse în total: ' + esc(r.unmarked.map(describeUnmarked).join("; ")) + "." + (r.overWithUnmarked ? " Cu ele, " + esc(r.overWithUnmarked.map(function(x) {
    return x.label + " ajunge la " + amountText(x.total, x.u) + " și depășește limita de " + amountText(x.limit, x.u);
  }).join("; ")) + "." : "") + "</b> Dacă au fost administrate, marchează-le „efectuat”; dacă nu, „anulat”. O cură fără programare se adaugă întâi la data ei, cu aceeași schemă și același ciclu.</div>";
  if (r.noBsa) h += '<div class="mu">' + r.noBsa + " fi\u0219e vechi nu au BSA salvat \u0219i nu sunt incluse; regenereaz\u0103 fi\u0219a sau adaug\u0103 doza ca \u201Eanterioar\u0103\u201D.</div>";
  return h;
}
function lsGet(k, d) {
  try {
    var v = JSON.parse(localStorage.getItem(k) || "");
    return v && typeof v === "object" ? v : d;
  } catch (e) {
    return d;
  }
}
// O4 (etapa 3): dozele anterioare se leagă de CNP. CNP-urile cunoscute pentru un nume vin din
// pacienții și fișele salvate; la omonimi alege medicul.
function knownCnps() {
  return cnpsByName(loadPatients(), loadSheets());
}
function nameOfCnp(c) {
  var p = loadPatients().filter(function(x) {
    return String(x.cnp || "") === c;
  })[0];
  // fișele vechi de pacient pot avea „fullName”
  if (p) return (p as typeof p & { fullName?: string }).fullName || [p.lastName, p.firstName].filter(Boolean).join(" ");
  var sh = loadSheets().filter(function(x) {
    return String(x.cnp || "") === c;
  })[0];
  return sh ? sh.fullName : "";
}
function chooseCnp(label, list) {
  var t = prompt(label + "\n\n" + list.map(function(c, i) {
    return i + 1 + ") " + (nameOfCnp(c) || "?") + ", CNP " + c;
  }).join("\n") + "\n\nScrie numărul pacientului (gol = rămân pe nume):");
  var i = Math.floor(+t) - 1;
  return t && list[i] ? list[i] : null;
}
function priorLabel(k) {
  if (k.indexOf("cnp:") !== 0) return k + " (pe nume)";
  var c = k.slice(4);
  return (nameOfCnp(c) || "pacient") + ", CNP " + c;
}
var PRIOR_MIG = KEY + "_prior_cnp";
// La fiecare pornire: dozele anterioare pe nume ale unui pacient cu un singur CNP cunoscut se leagă
// de CNP (cu un mesaj); la omonimi se întreabă o singură dată pentru fiecare nume. Intrarea pe nume
// rămâne, pentru versiunea veche (regula 6).
function migratePriorOnce() {
  try {
    var P = lsGet(PRIOR_KEY, {}), asked = [];
    try {
      asked = JSON.parse(localStorage.getItem(PRIOR_MIG) || "[]");
      if (!Array.isArray(asked)) asked = [];
    } catch (e) {
      asked = [];
    }
    var newly = [];
    var r = migratePrior(P, knownCnps(), function(n, list) {
      if (asked.indexOf(n) > -1) return null;
      newly.push(n);
      return chooseCnp("Dozele anterioare introduse pentru „" + n + "” trebuie legate de un pacient: există mai mulți pacienți cu acest nume.", list);
    });
    if (r.moved.length) {
      localStorage.setItem(PRIOR_KEY, JSON.stringify(r.prior));
      alert("Dozele anterioare au fost legate de CNP-ul pacientului pentru: " + r.moved.join(", ") + ". Le poți verifica în „Doze cumulative”.");
    }
    if (newly.length) localStorage.setItem(PRIOR_MIG, JSON.stringify(asked.concat(newly)));
  } catch (e) {
  }
}
function renderCum() {
  var L = lsGet(LIM_KEY, {}), P = lsGet(PRIOR_KEY, {});
  $("cuml").innerHTML = ANTHRA.map(function(x) {
    var d = effectiveLimit(x.key, {});
    return "<div><label>" + esc(x.label) + (d ? " (aplica\u021Bie: " + (x.abs ? iuText(d) : d) + ")" : " (f\u0103r\u0103 limit\u0103 \xEEn aplica\u021Bie)") + '</label><input type="text" inputmode="decimal" data-lim="' + x.key + '" value="' + esc(Object.prototype.hasOwnProperty.call(L, x.key) ? doseToInput(L[x.key], x.abs && "units") : "") + '"></div>';
  }).join("");
  $("cpk").innerHTML = ANTHRA.map(function(x) {
    return '<option value="' + x.key + '">' + esc(x.label) + "</option>";
  }).join("");
  var seen = {}, names = [];
  // fără legătura cu calendarul, numele vin din pacienții și fișele calculatorului
  A.concat(LINK ? [] : loadPatients().map(function(p) {
    return { cod: (p as { fullName?: string }).fullName || [p.lastName, p.firstName].filter(Boolean).join(" ") };
  }), LINK ? [] : loadSheets().map(function(s) {
    return { cod: s.fullName };
  })).forEach(function(a) {
    var k = pk(a.cod);
    if (a.cod && !seen[k]) {
      seen[k] = 1;
      names.push(a.cod);
    }
  });
  $("cpl").innerHTML = names.map(function(n) {
    return '<option value="' + esc(n) + '">';
  }).join("");
  var rows = [], kc = knownCnps();
  Object.keys(P).filter(function(pn) {
    // intrarea pe nume a unui nume legat de CNP e doar oglinda pentru versiunea veche
    return pn.indexOf("cnp:") === 0 || !(kc[pn] || []).some(function(c) {
      return !!P[priorCnpKey(c)];
    });
  }).forEach(function(pn) {
    Object.keys(P[pn] || {}).forEach(function(k) {
      var lbl = ANTHRA.filter(function(x) {
        return x.key === k;
      })[0];
      rows.push('<div class="ln">' + esc(priorLabel(pn)) + " \xB7 " + esc(lbl ? lbl.label : k) + ": " + esc(amountText(P[pn][k], lbl && lbl.abs ? "unități" : "mg/m²")) + ' <button data-p="' + esc(pn) + '" data-k="' + esc(k) + '">\u0218terge</button></div>');
    });
  });
  $("cpr").innerHTML = rows.join("") || '<div class="mu">Nicio doz\u0103 anterioar\u0103 introdus\u0103.</div>';
}
// Bleomicina se scrie în UI și se ține în unități USP (format.ts; 31.12.2026)
function isAbs(k) {
  return ANTHRA.some(function(x) {
    return x.key === k && x.abs;
  });
}
/** O valoare sub 1000 UI (o unitate) e, cel mai probabil, scrisă în unități, ca înainte: se întreabă. */
function okIu(v, what) {
  return !(v > 0 && v < 1000) || confirm(what + " la bleomicină se scrie în UI: " + num(v) + " UI înseamnă doar " + num(v / 1000) + " unități (" + num(v) + " unități = " + iuText(v) + "). Păstrați " + num(v) + " UI?");
}
$("cuml").onchange = function(e) {
  var i = tgt(e);
  if (!i.dataset.lim) return;
  var L = lsGet(LIM_KEY, {});
  var lv = normalizeDecimal(i.value.replace(/\s/g, "")), abs = isAbs(i.dataset.lim);
  if (abs && !okIu(+lv, "Limita")) {
    renderCum();
    return;
  }
  i.value = lv;
  if (lv === "") delete L[i.dataset.lim];
  else L[i.dataset.lim] = +doseFromInput(lv, abs && "units");
  try {
    localStorage.setItem(LIM_KEY, JSON.stringify(L));
  } catch (x) {
  }
  save();
  render();
};
$("cpa").onclick = function() {
  var raw = $("cpn").value.trim(), n = pk(raw), vt = normalizeDecimal($("cpv").value.replace(/\s/g, "")), abs = isAbs($("cpk").value), v = +doseFromInput(vt, abs && "units");
  if (!n || !(v >= 0) || vt === "") {
    alert("Completeaz\u0103 pacientul \u0219i doza anterioar\u0103 (mg/m\xB2; bleomicin\u0103: UI).");
    return;
  }
  if (abs && !okIu(+vt, "Doza anterioară")) return;
  // O4: pe CNP (scris direct, singurul cunoscut pentru nume, sau ales la omonimi); altfel pe nume
  var kc = knownCnps(), digits = raw.replace(/\D/g, ""), cnp = null, name = n;
  if (/^\d{13}$/.test(raw.replace(/\s/g, ""))) {
    if (!validateCnp(digits).isValid) {
      alert("CNP-ul " + digits + " nu este valid. Verifică cifrele.");
      return;
    }
    cnp = digits;
    name = pk(nameOfCnp(cnp) || "");
  } else {
    var list = kc[n] || [];
    if (list.length === 1) cnp = list[0];
    else if (list.length > 1) {
      cnp = chooseCnp("Există mai mulți pacienți cu numele „" + raw + "”. Pentru care este doza anterioară?", list);
      if (!cnp) {
        alert("Doza anterioară nu a fost salvată: alege pacientul (numărul din listă).");
        return;
      }
    }
  }
  var P = lsGet(PRIOR_KEY, {});
  if (cnp) P = setPrior(P, name || "", name ? kc[name] || [] : [], cnp, $("cpk").value, v);
  else {
    P[n] = P[n] || {};
    if (v > 0) P[n][$("cpk").value] = v;
    else delete P[n][$("cpk").value];
    if (!Object.keys(P[n]).length) delete P[n];
  }
  try {
    localStorage.setItem(PRIOR_KEY, JSON.stringify(P));
  } catch (x) {
  }
  $("cpv").value = "";
  save();
  renderCum();
  render();
};
$("cpr").onclick = function(e) {
  var b = tgt(e).closest<HTMLElement>("button");
  if (!b) return;
  var P = lsGet(PRIOR_KEY, {});
  if (b.dataset.p.indexOf("cnp:") === 0) {
    var c = b.dataset.p.slice(4), nm = pk(nameOfCnp(c) || "");
    P = setPrior(P, nm, nm ? knownCnps()[nm] || [] : [], c, b.dataset.k, 0);
  } else if (P[b.dataset.p]) {
    delete P[b.dataset.p][b.dataset.k];
    if (!Object.keys(P[b.dataset.p]).length) delete P[b.dataset.p];
  }
  try {
    localStorage.setItem(PRIOR_KEY, JSON.stringify(P));
  } catch (x) {
  }
  save();
  renderCum();
  render();
};
$("cumd").ontoggle = function() {
  if ((this as El).open) renderCum();
};
function openForm(a, d?) {
  if (BOARD) {
    boardForm(a, d || {});
    return;
  }
  d = d || {};
  eid = a ? a.id : null;
  cb = null;
  cpy = null;
  $("fnote").textContent = "";
  $("ft").textContent = a ? "Editare programare" : "Programare nou\u0103";
  $("cod").value = a ? a.cod : "";
  $("tip").value = a ? a.tip : d.tip || "Cur\u0103";
  $("dur").value = a ? a.dur : T[$("tip").value][1];
  $("da").value = a ? a.da : sel;
  $("ti").value = a ? a.ti : d.ti || "08:00";
  $("nt").value = a ? a.nt : "";
  $("tr").value = a && a.trat ? a.trat : "Chimioterapie";
  $("pr").value = a && a.prot ? a.prot : "";
  $("cn").value = a && a.cn ? a.cn : "";
  $("iv").value = a && a.iv ? a.iv : 21;
  $("fin").checked = !!(a && a.fin);
  $("rv").value = a && a.rv != null ? a.rv : 12;
  $("st").value = a ? a.st || "programat" : "programat";
  $("mo").value = a && a.mo ? a.mo : "";
  bedOpts(a ? +a.loc || 0 : d.loc || 0);
  anBox(a && a.an && a.an.length ? a.an.map(function(x) {
    return x.n;
  }) : TR[$("tr").value]);
  setTox(a && a.tox);
  $("cln").value = a && a.cln ? a.cln : "";
  toggleW();
  protInfo();
  toxPrev();
  $("fb").open = true;
  $("fb").scrollIntoView();
}
$("tip").innerHTML = Object.keys(T).map(function(k) {
  return "<option>" + k + "</option>";
}).join("");
$("tr").innerHTML = Object.keys(TR).map(function(k) {
  return "<option>" + k + "</option>";
}).join("");
$("tip").onchange = function() {
  $("dur").value = T[$("tip").value][1];
  toggleW();
};
$("tr").onchange = function() {
  anBox(TR[$("tr").value]);
};
$("db").onclick = function(e) {
  var b = tgt(e).closest<HTMLElement>("button");
  if (b) $("dur").value = b.dataset.m;
};
$("lg").innerHTML = Object.keys(TC).map(function(k) {
  return '<span><span class="dot" style="display:inline-block;background:' + TC[k] + '"></span> ' + k + "</span>";
}).join("");
$("pv").onclick = function() {
  if (VIEW === "w" && !BOARD) {
    setSel(addD(sel, -7));
    return;
  }
  m--;
  if (m < 0) {
    m = 11;
    y--;
  }
  render();
};
$("nx").onclick = function() {
  if (VIEW === "w" && !BOARD) {
    setSel(addD(sel, 7));
    return;
  }
  m++;
  if (m > 11) {
    m = 0;
    y++;
  }
  render();
};
$("td").onclick = function() {
  setSel(today());
};
$("gr").onclick = function(e) {
  var d = tgt(e).closest<HTMLElement>(".d");
  if (d) setSel(d.dataset.k);
};
$("al").onclick = function(e) {
  var d = tgt(e).closest<HTMLElement>(".ln");
  if (d) setSel(d.dataset.k);
};
$("sc").onclick = function(e) {
  var ev = tgt(e).closest<HTMLElement>(".ev");
  if (ev) {
    selId = ev.dataset.i;
    var q = A.filter(function(x) {
      return x.id === selId;
    })[0];
    if (q && q.da !== sel && !(BOARD && VIEW === "w")) setSel(q.da);
    else render();
    if (BOARD) {
      if (q) openForm(q);
      return;
    }
    $("ls").scrollIntoView({ block: "nearest" });
    return;
  }
  var wh = tgt(e).closest<HTMLElement>(".wh");
  if (wh) {
    VIEW = "d";
    saveView();
    setSel(wh.dataset.k);
    return;
  }
  var wc = tgt(e).closest<HTMLElement>(".wc");
  if (wc) {
    var r2 = wc.getBoundingClientRect(), m2 = Math.min(1425, WLO + Math.floor((e.clientY - r2.top) / WH * 4) * 15);
    setSel(wc.dataset.k);
    if (BOARD) {
      openForm(null, { ti: hhmm(m2), loc: freeBed(wc.dataset.k, hhmm(m2)) });
      return;
    }
    openForm(null, { ti: p2(Math.floor(m2 / 60)) + ":" + p2(m2 % 60), tip: "Cur\u0103", loc: 0 });
    return;
  }
  var co = tgt(e).closest<HTMLElement>(".co");
  if (!co) return;
  var r = co.getBoundingClientRect(), mn = Math.min(1425, LO + Math.floor((e.clientY - r.top) / HH * 4) * 15), ci = +co.dataset.c;
  if (BOARD) {
    openForm(null, { ti: hhmm(mn), loc: ci < N() ? ci + 1 : 0, tip: ci < N() ? "Cur\u0103" : "Re\u021Bet\u0103" });
    return;
  }
  openForm(null, { ti: p2(Math.floor(mn / 60)) + ":" + p2(mn % 60), tip: ci < N() ? "Cur\u0103" : "Consulta\u021Bie", loc: ci < N() ? ci + 1 : 0 });
};
$("add").onclick = function() {
  if (BOARD) {
    openForm(null, { ti: "08:00", first: true });
    return;
  }
  openForm(null);
};
$("cx").onclick = function() {
  // Auditul 2 (N9): formularul uită programarea editată; altfel, redeschis din titlu, o suprascria
  openForm(null);
  $("fb").open = false;
};
$("cap").onchange = function() {
  save();
  render();
};
$("sv").onclick = function() {
  if (BOARD) {
    boardSave();
    return;
  }
  var cod = $("cod").value.trim(), tip = $("tip").value;
  if (!cod || !$("da").value || !$("ti").value) {
    alert("Completeaz\u0103 codul, data \u0219i ora.");
    return;
  }
  var durv = Math.round(+$("dur").value);
  if (!RE_DATE.test($("da").value) || !RE_TIME.test($("ti").value) || !(durv >= 5 && durv <= 720)) {
    alert("Verific\u0103 data, ora \u0219i durata (\xEEntre 5 \u0219i 720 de minute).");
    return;
  }
  var old = A.filter(function(a) {
    return a.id === eid;
  })[0];
  var o: Appt = { id: eid || newId(), cod, tip, dur: durv, da: $("da").value, ti: $("ti").value, nt: $("nt").value.trim(), st: $("st").value, mo: $("mo").value.trim(), loc: 0, trat: "", prot: "", cn: 0, an: [], cln: $("cln").value.trim() };
  // CNP-ul rămâne cât timp numele e același (omonimi; 30.12.2026)
  var from = old || cpy;
  if (from && from.cnp && pk(from.cod) === pk(cod)) o.cnp = from.cnp;
  if (tip === "Cur\u0103" || tip === "Consulta\u021Bie") o.tox = getTox();
  var actv = o.st !== "anulat" && o.st !== "amanat";
  if (tip === "Cur\u0103") {
    o.trat = $("tr").value;
    o.prot = $("pr").value.trim();
    var cr = CATL[o.prot];
    if (cr) {
      o.pid = cr.id;
      o.cyn = /^\d+$/.test(cr.cy) && +cr.cy < 100 ? +cr.cy : 0;
    } else if (old && old.prot === o.prot && old.pid) {
      // Auditul 2 (N19): protocol neschimbat (nume vechi sau completat de mână): rămâne legat de schemă
      o.pid = old.pid;
      o.cyn = old.cyn || 0;
    } else if (!old && cpy && cpy.pid && cpy.prot === o.prot) {
      o.pid = cpy.pid;
      o.cyn = cpy.cyn || 0;
    } else {
      o.cyn = 0;
    }
    o.cn = +$("cn").value || 0;
    addUP(o.prot);
    o.iv = +$("iv").value || 21;
    o.fin = $("fin").checked;
    o.an = getAn(old);
    // zilele 8/15 (05.12.2026): editarea unei vizite din ziua 8/15 o păstrează vizită a zilei, nu
    // un ciclu nou (și fără intervalul schemei, care ține de ziua 1)
    if (old && old.zi > 1) {
      o.zi = old.zi;
      if (old.iv === void 0) delete o.iv;
      else o.iv = old.iv;
    }
    var want = +$("lc").value, free = function(b2) {
      return bedFree(A, o, b2);
    };
    if (want) {
      if (actv && !free(want) && !confirm("Patul " + want + " este ocupat \xEEn acest interval. Salvezi oricum?")) return;
      o.loc = want;
    } else {
      for (var b = 1; b <= N(); b++) {
        if (free(b)) {
          o.loc = b;
          break;
        }
      }
      if (!o.loc && actv) {
        alert("Niciun pat liber \xEEn acest interval. Alege alt interval sau alt pat.");
        return;
      }
    }
  }
  if (tip === "Imagistic\u0103") o.rv = +$("rv").value;
  if (actv && isBl(o.da) && !confirm("Ziua este blocat\u0103" + (blAt(o.da).m ? " (" + blAt(o.da).m + ")" : "") + ". Programezi oricum?")) return;
  var hol = holiday(o.da);
  if (actv && hol && !isBl(o.da) && (!old || old.da !== o.da) && !confirm(fmtY(o.da) + " este s\u0103rb\u0103toare legal\u0103 (" + hol + "). Programezi oricum?")) return;
  var s = mins(o.ti);
  if (actv && A.some(function(a) {
    return pk(a.cod) === pk(o.cod) && overlaps(o, a);
  }) && !confirm("Acela\u0219i pacient are deja o programare suprapus\u0103. Salvezi oricum?")) return;
  snapPush((old ? "modificare " : "programare ") + o.cod);
  if (old && old.pr && o.st === "programat") o.pr = true;
  if (old) A = A.map(function(a) {
    return a.id === o.id ? o : a;
  });
  else A.push(o);
  logH(o, old ? describeChange(old, o) || "salvat f\u0103r\u0103 modific\u0103ri" : "programare creat\u0103 (" + fmtY(o.da) + " " + o.ti + (o.cn ? ", ciclul " + o.cn : "") + ")");
  save();
  setSel(o.da);
  openForm(null);
  $("fb").open = false;
};
$("ls").onclick = function(e) {
  var b = tgt(e).closest<HTMLElement>("button");
  if (!b) return;
  var id = b.dataset.i, a = A.filter(function(x) {
    return x.id === id;
  })[0];
  if (!a) return;
  if (b.dataset.a === "cfm") {
    snapPush("confirmat\u0103 " + a.cod);
    logH(a, "programare confirmat\u0103 (" + fmtY(a.da) + " " + a.ti + ", ciclul " + (a.cn || "?") + ")");
    delete a.pr;
    save();
    render();
  } else if (b.dataset.a === "ok") {
    var two = twoSheets(a);
    if (two && !confirm(two + " Marchezi „efectuat”?")) return;
    snapPush("efectuat " + a.cod);
    logH(a, "status " + a.st + "\u2192efectuat");
    a.st = "efectuat";
    save();
    render();
  } else if (b.dataset.a === "no") {
    snapPush("anulat " + a.cod);
    logH(a, "status " + a.st + "\u2192anulat");
    a.st = "anulat";
    save();
    render();
  } else if (b.dataset.a === "dl") {
    if (confirm("\u0218tergi programarea pentru " + a.cod + "?")) {
      snapPush("\u0219tears\u0103 " + a.cod);
      logH(a, "programare \u0219tears\u0103 (" + fmtY(a.da) + " " + a.ti + ")");
      A = A.filter(function(x) {
        return x.id !== id;
      });
      save();
      render();
    }
  } else if (b.dataset.a === "nx") proposeNext(a);
  else if (b.dataset.a === "se") openSeries(a);
  else if (b.dataset.a === "cp") copyForm(a);
  else if (b.dataset.a === "calc") openCalc(a.pid, a.id, a.cn);
  else openForm(a);
};
$("ls").onchange = function(e) {
  var c = tgt(e);
  if ((c.type as string) !== "checkbox") return;
  var a = A.filter(function(x) {
    return x.id === c.dataset.i;
  })[0];
  if (a && a.an[+c.dataset.j]) {
    a.an[+c.dataset.j].d = c.checked;
    save();
    render();
  }
};
$("ex").onclick = function() {
  window.__ocVault.sealFile(payload()).then(function(t) {
    markBackup();
    render();
    var a = document.createElement("a");
    a.href = "data:application/json;charset=utf-8," + encodeURIComponent(t);
    a.download = "programari-oncologie.json";
    a.click();
  }).catch(function() {
    alert("Exportul nu a putut fi criptat.");
  });
};
$("im").onclick = function() {
  if (!confirm("Importul \xEEnlocuie\u0219te toate program\u0103rile, zilele blocate, limitele \u0219i istoricul din acest browser cu cele din fi\u0219ier. Starea actual\u0103 se p\u0103streaz\u0103 ca o copie automat\u0103 (Copii de siguran\u021B\u0103). Continui?")) return;
  $("fl").value = "";
  $("fl").click();
};
$("fl").onchange = function() {
  var f = (this as El).files[0];
  if (!f) return;
  var r = new FileReader();
  r.onload = function() {
    var V = window.__ocVault;
    var text = String(r.result);
    V.openFile(text).catch(function(e) {
      if (!e || !e.wrongPassword) throw e;
      var sec = prompt("Fi\u0219ierul este criptat cu alt\u0103 parol\u0103. Introduce\u021Bi parola cu care a fost salvat sau codul de recuperare:");
      if (!sec) throw e;
      return V.openFile(text, { secret: sec });
    }).then(function(t) {
      if (V.isPlainFile(text) && !confirm("Fi\u0219ierul NU este criptat (de exemplu un export dintr-o versiune veche). \xCEl importa\u021Bi?")) return;
      var d = JSON.parse(t);
      snap(true);
      snapPush("import");
      // M3 (etapa 4): dacă importul eșuează la jumătate, datele revin la cele dinainte
      var before = backupState(), ex0 = extras();
      try {
        setData(d, true);
        // importul e o modificare de acum: la combinarea cu fișierul de date nu e dat înapoi
        BASEX = ex0;
      } catch (x) {
        restoreState(before);
        throw x;
      }
      save();
      render();
    }).catch(function(e) {
      alert(e && e.wrongPassword ? "Fi\u0219ierul este criptat cu alt\u0103 parol\u0103." : "Fi\u0219ier invalid.");
    });
  };
  r.readAsText(f);
};
var PRE = { "FOLFOX6": "Chimioterapie", "mFOLFOX6": "Chimioterapie", "FOLFIRI": "Chimioterapie", "FOLFIRINOX": "Chimioterapie", "CAPOX": "Chimioterapie", "FLOT": "Chimioterapie", "AC-T": "Chimioterapie", "TC": "Chimioterapie", "Carboplatin + Paclitaxel": "Chimioterapie", "Cisplatin + Gemcitabin\u0103": "Chimioterapie", "Gemcitabin\u0103 + nab-paclitaxel": "Chimioterapie", "R-CHOP": "Chimioterapie", "ABVD": "Chimioterapie", "Pembrolizumab": "Imunoterapie", "Nivolumab": "Imunoterapie", "Atezolizumab": "Imunoterapie", "Durvalumab": "Imunoterapie", "Trastuzumab": "Anti-HER2", "Pertuzumab + Trastuzumab": "Anti-HER2" };
var UP = [];
try {
  UP = JSON.parse(localStorage.getItem(KEY + "_p") || "[]");
} catch (e) {
}
function saveUP() {
  try {
    localStorage.setItem(KEY + "_p", JSON.stringify(UP));
  } catch (e) {
  }
}
function fillPl() {
  $("pl").innerHTML = CAT.filter(function(r) {
    return !(r as { h?: number }).h;
  }).map(function(r) {
    return r.l;
  }).concat(Object.keys(PRE), UP).map(function(k) {
    return '<option value="' + esc(k) + '">';
  }).join("");
}
function addUP(v) {
  if (v && !PRE[v] && UP.indexOf(v) < 0) {
    UP.push(v);
    saveUP();
    fillPl();
  }
}
fillPl();
var piLast = "";
function protInfo() {
  var r = CATL[$("pr").value], h = "";
  if (r) h = "<b>Din calculator:</b> " + esc(r.sc) + (r.cy && +r.cy !== 999 ? " \xB7 cicluri: " + esc(r.cy) : "") + (r.iv ? " \xB7 interval propus: " + r.iv + " zile" : "") + '<br><button type="button" id="oc">Deschide schema \xEEn calculator</button>';
  if (h !== piLast) {
    piLast = h;
    $("pi").innerHTML = h;
  }
}
$("pr").onchange = function() {
  var r = CATL[(this as El).value];
  if (r) {
    $("tr").value = r.tr;
    if (r.iv) $("iv").value = r.iv;
    if (!eid) anBox(TR[r.tr].concat(r.an.filter(function(x) {
      return TR[r.tr].indexOf(x) < 0;
    })));
  } else {
    var t = PRE[(this as El).value];
    if (t) {
      $("tr").value = t;
      if (!eid) anBox(TR[t]);
    }
  }
  protInfo();
};
var CUK = KEY + "_calc";
try {
  $("cu").value = localStorage.getItem(CUK) || "";
} catch (e) {
}
function saveCU() {
  try {
    localStorage.setItem(CUK, $("cu").value.trim());
  } catch (e) {
  }
}
function openCalc(id, apptId?, cn?) {
  var qs = id ? "?regimen=" + encodeURIComponent(id) + (apptId ? "&appt=" + encodeURIComponent(apptId) : "") + (cn ? "&cycle=" + cn : "") : "";
  // L6 (etapa 5): programatorul rulează doar în aplicație; calculatorul se deschide în ea. Adresa
  // dintr-un fișier importat („calculator.html” sau un link) nu se mai deschide.
  try {
    window.parent.location.hash = "#/" + qs;
  } catch (e) {
    alert("Nu s-a putut deschide calculatorul.");
  }
}
$("pi").onclick = function(e) {
  if (tgt(e).closest<HTMLElement>("button")) {
    var r = CATL[$("pr").value];
    openCalc(r && r.id);
  }
};
$("gd").onchange = function() {
  if ((this as El).value) setSel((this as El).value);
};
$("qd").onclick = function(e) {
  var b = tgt(e).closest<HTMLElement>("button");
  if (!b) return;
  var base = cb || $("da").value || sel;
  $("da").value = addD(base, +b.dataset.d);
};
var FH = null;
var FT = [{ description: "JSON", accept: { "application/json": [".json"] } }];
function fs(t, bad?) {
  $("fst").textContent = t;
  $("fst").style.color = bad ? "var(--rd)" : "";
}
/** Marcajele fișelor și pacienților șterși, doar când există. */
function delMarks() {
  var s = Array.from(loadMarks(SHEETS_DEL).values()), p = Array.from(loadMarks(PATIENTS_DEL).values());
  return Object.assign({}, s.length ? { XS: s } : {}, p.length ? { XQ: p } : {});
}
function payload() {
  return JSON.stringify({ v: 1, cap: N(), P: UP, B: BL, U: $("cu").value.trim(), H: HL, L: lsGet(LIM_KEY, {}), R: lsGet(PRIOR_KEY, {}), S: loadSheets(), Q: loadPatients(), X: DL, ...delMarks(), ...(Object.keys(readTS()).length ? { T: readTS() } : {}), A }, null, 1);
}
function cleanBlocks(B) {
  return (Array.isArray(B) ? B : []).filter(function(r) {
    return r && typeof r === "object" && isIsoDay(r.a) && isIsoDay(r.b);
  }).map(function(r) {
    return { id: String(r.id || Date.now()).replace(/[^\w.-]/g, "") || String(Date.now()), a: r.a, b: r.b, m: String(r.m == null ? "" : r.m) };
  });
}
function cleanLimits(L) {
  var o = {};
  if (L && typeof L === "object") ANTHRA.forEach(function(x) {
    if (Object.prototype.hasOwnProperty.call(L, x.key)) {
      var v = Number(L[x.key]);
      if (v >= 0 && isFinite(v)) o[x.key] = v;
    }
  });
  return o;
}
function cleanPrior(R) {
  var o = {};
  if (R && typeof R === "object") Object.keys(R).forEach(function(pn) {
    var p = {};
    ANTHRA.forEach(function(x) {
      var v = Number(R[pn] && R[pn][x.key]);
      if (v > 0 && isFinite(v)) p[x.key] = v;
    });
    if (Object.keys(p).length) o[String(pn)] = p;
  });
  return o;
}
// Starea programatorului (pentru importul care eșuează la jumătate: M3).
function backupState() {
  var o = {};
  [KEY, KEY + "_hist", KEY + "_b", KEY + "_del", KEY + "_p", CK, LIM_KEY, PRIOR_KEY, TS_KEY, SHEETS_DEL, PATIENTS_DEL].forEach(function(k) {
    o[k] = localStorage.getItem(k);
  });
  return { ls: o, A: A.slice(), HL: HL.slice(), BL: BL.slice(), UP: UP.slice(), DL: DL.slice(), cap: $("cap").value };
}
function restoreState(b) {
  Object.keys(b.ls).forEach(function(k) {
    try {
      if (b.ls[k] === null) localStorage.removeItem(k);
      else localStorage.setItem(k, b.ls[k]);
    } catch (e) {
    }
  });
  A = b.A;
  HL = b.HL;
  BL = b.BL;
  UP = b.UP;
  DL = b.DL;
  $("cap").value = b.cap;
  fillPl();
  baseline();
}
function setData(d, restore?) {
  var arr = Array.isArray(d) ? d : d && d.A;
  if (!Array.isArray(arr)) throw 1;
  var nr = normalizeAppts(arr);
  if (!nr.ok.length && arr.length) throw 1;
  A = nr.ok;
  if (nr.skipped) setTimeout(function() {
    alert("Aten\u021Bie: " + nr.skipped + " program\u0103ri din fi\u0219ier au fost ignorate (dat\u0103 sau or\u0103 invalide).");
  }, 0);
  // M3: numărul de paturi din fișier, doar întreg 1–50 (o valoare uriașă bloca desenarea)
  if (d && d.cap) {
    var cp = Math.floor(+d.cap);
    if (cp >= 1 && cp <= 50) $("cap").value = String(cp);
  }
  if (d && Array.isArray(d.P)) {
    UP = d.P.filter(function(x) {
      return typeof x === "string";
    });
    saveUP();
    fillPl();
  }
  if (d && Array.isArray(d.B)) {
    BL = cleanBlocks(d.B);
    saveBL();
  }
  if (d && Array.isArray(d.H)) {
    HL = cleanHistory(d.H);
    saveHL();
  }
  if (d && d.L && typeof d.L === "object" && !Array.isArray(d.L)) try {
    localStorage.setItem(LIM_KEY, JSON.stringify(cleanLimits(d.L)));
  } catch (x) {
  }
  if (d && d.R && typeof d.R === "object" && !Array.isArray(d.R)) try {
    localStorage.setItem(PRIOR_KEY, JSON.stringify(cleanPrior(d.R)));
  } catch (x) {
  }
  if (d && typeof d.U === "string" && d.U) {
    $("cu").value = d.U;
    saveCU();
  }
  if (d && Array.isArray(d.X)) addDead(d.X);
  if (d && !Array.isArray(d)) try {
    localStorage.setItem(TS_KEY, JSON.stringify(cleanTS(d.T)));
  } catch (x) {
  }
  mergeExtras(d, restore);
  baseline();
}
// `restore`: import sau copie restaurată (ce conține se pune la loc, chiar dacă fusese șters)
function mergeExtras(d, restore?) {
  try {
    if (d && Array.isArray(d.S)) saveSheets(combineSheets(d.S, d.XS, A, restore), localStorage, void 0, A);
  } catch (e) {
  }
  try {
    if (d && Array.isArray(d.Q)) savePatients(combinePatients(d.Q, d.XQ, restore));
  } catch (e) {
  }
}
function dbp(): Promise<IDBDatabase> {
  return new Promise(function(res, rej) {
    var r = indexedDB.open("onco_prog", 2);
    r.onupgradeneeded = function() {
      var d = r.result;
      if (!d.objectStoreNames.contains("h")) d.createObjectStore("h");
      if (!d.objectStoreNames.contains("b")) d.createObjectStore("b");
    };
    r.onsuccess = function() {
      res(r.result);
    };
    r.onerror = function() {
      rej();
    };
  });
}
function hput(h, k?) {
  return dbp().then(function(d) {
    d.transaction("h", "readwrite").objectStore("h").put(h, k || "fh");
  }).catch(function() {
  });
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- obiectul fișierului (File System Access)
function hget(k?): Promise<any> {
  return dbp().then(function(d) {
    return new Promise(function(res) {
      var q = d.transaction("h").objectStore("h").get(k || "fh");
      q.onsuccess = function() {
        res(q.result);
      };
      q.onerror = function() {
        res(null);
      };
    });
  }).catch(function() {
    return null;
  });
}
var FQ = Promise.resolve();
var FLOCK = false;
var FLAST = 0;
// M7 (etapa 4): conținutul fișierului la ultima citire sau scriere; înainte de scriere se compară
// conținutul (nu doar data modificării, care depinde de ceas și de sistemul de fișiere).
var FTEXT = null;
function fileWrite() {
  if (!FH || FLOCK) return Promise.resolve(void 0);
  FQ = FQ.then(function() {
    return FH.getFile().then(function(f) {
      return (FTEXT !== null ? f.text() : Promise.resolve(null)).then(function(cur) {
        return { f, changed: FTEXT !== null ? cur !== FTEXT : !!FLAST && f.lastModified !== FLAST };
      });
    }).then(function(st) {
      if (st.changed) {
        setTimeout(function() {
          fileLoad(true);
        }, 0);
        return;
      }
      var body;
      return window.__ocVault.sealFile(payload()).then(function(t) {
        body = t;
        return FH.createWritable();
      }).then(function(w) {
        return w.write(body).then(function() {
          return w.close();
        });
      }).then(function() {
        return FH.getFile();
      }).then(function(f2) {
        FLAST = f2.lastModified;
        FTEXT = body;
        markBackup();
        fs("Salvat în " + FH.name + " la " + (/* @__PURE__ */ new Date()).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }));
      });
    }).catch(function() {
      fs("Nu s-a putut salva în fișier. Apasă „Reconectează fișierul”.", 1);
      $("frec").hidden = false;
    });
  });
  return FQ;
}
function fileCheck() {
  if (!FH || FLOCK || !FLAST) return;
  FH.getFile().then(function(f) {
    if (FTEXT === null) {
      if (f.lastModified !== FLAST) fileLoad(true);
      return;
    }
    return f.text().then(function(t) {
      if (t !== FTEXT) fileLoad(true);
    });
  }).catch(function() {
  });
}
window.addEventListener("focus", fileCheck);
document.addEventListener("visibilitychange", function() {
  if (!document.hidden) fileCheck();
});
function askMerge(info, fileName) {
  return new Promise(function(res) {
    $("mgt").innerHTML = "Fi\u0219ier: <b>" + esc(fileName) + "</b><br>Doar \xEEn fi\u0219ier: <b>" + info.onlyIncoming + "</b> program\u0103ri \xB7 doar \xEEn browser: <b>" + info.onlyLocal + "</b> \xB7 modificate diferit: <b>" + info.different + "</b> \xB7 identice: " + info.same + ".<br><br><b>Combin\u0103</b> p\u0103streaz\u0103 toate program\u0103rile din ambele p\u0103r\u021Bi (la cele modificate diferit se păstrează varianta modificată cel mai recent; programările șterse rămân șterse). <b>Folose\u0219te fi\u0219ierul</b> \xEEnlocuie\u0219te program\u0103rile din browser. <b>Folose\u0219te datele din browser</b> \xEEnlocuie\u0219te con\u021Binutul fi\u0219ierului.";
    FLOCK = true;
    $("mg").hidden = false;
    function done(k) {
      FLOCK = false;
      $("mg").hidden = true;
      $("mgm").onclick = $("mgf").onclick = $("mgb").onclick = null;
      res(k);
    }
    $("mgm").onclick = function() {
      done("m");
    };
    $("mgf").onclick = function() {
      done("f");
    };
    $("mgb").onclick = function() {
      done("b");
    };
  });
}
function mergeAll(d, inc) {
  if (d && Array.isArray(d.X)) addDead(d.X);
  A = mergeAppts(A, inc, "incoming", deadMap());
  if (d && Array.isArray(d.H)) {
    HL = mergeHistory(HL, cleanHistory(d.H));
    saveHL();
  }
  if (d && !Array.isArray(d)) {
    var m = mergeStamped(extras(), readTS(), flatExtras(cleanPrior(d.R), cleanLimits(d.L), Array.isArray(d.B) ? cleanBlocks(d.B) : []), cleanTS(d.T));
    BL = m.B;
    saveBL();
    try {
      localStorage.setItem(PRIOR_KEY, JSON.stringify(m.R));
      localStorage.setItem(LIM_KEY, JSON.stringify(m.L));
      if (Object.keys(m.T).length) localStorage.setItem(TS_KEY, JSON.stringify(m.T));
    } catch (e) {
    }
    if (m.unclear.length) {
      var ut = m.unclear.map(function(x) {
        return priorLabel(x.pn) + ", " + x.drug + ": aici " + x.kept + ", \xEEn fi\u0219ier " + x.other;
      }).join("; ");
      setTimeout(function() {
        alert("Doza anterioar\u0103 difer\u0103 \xEEn fi\u0219ierul de date, scris cu o versiune mai veche (" + ut + "). S-a p\u0103strat valoarea de aici. Verifica\u021Bi-o \xEEn \u201EDoze cumulative\u201D.");
      }, 0);
    }
  }
  mergeExtras(d);
  baseline();
}
function fileLoad(auto?) {
  FLOCK = false;
  return FH.getFile().then(function(f) {
    FLAST = f.lastModified;
    return f.text();
  }).then(function(t) {
    FTEXT = t;
    var V = window.__ocVault;
    if (!t.trim()) return t;
    return V.openFile(t, { requireEncrypted: !!auto }).catch(function(e) {
      if (auto || !e || !e.wrongPassword) throw e;
      var sec = prompt("Fi\u0219ierul de date este criptat cu alt\u0103 parol\u0103. Introduce\u021Bi parola cu care a fost salvat sau codul de recuperare:");
      if (!sec) throw e;
      return V.openFile(t, { secret: sec });
    }).then(function(pt) {
      if (!auto && V.isPlainFile(t) && !confirm("Fi\u0219ierul de date NU este criptat. \xCEl folosi\u021Bi? La urm\u0103toarea salvare va fi rescris criptat.")) {
        var c: Error & { cancel?: boolean } = new Error("renuntat");
        c.cancel = true;
        throw c;
      }
      return pt;
    });
  }).then(function(t) {
    if (!t.trim()) return fileWrite();
    var d = JSON.parse(t), arr = Array.isArray(d) ? d : d && d.A;
    if (!Array.isArray(arr)) throw 1;
    var inc = normalizeAppts(arr).ok;
    function fin(msg) {
      try {
        localStorage.setItem(KEY, JSON.stringify(A));
      } catch (e) {
      }
      render();
      return fileWrite().then(function() {
        fs(msg);
      });
    }
    if (!A.length) {
      setData(d);
      return fin("Conectat la " + FH.name + " – salvare automată");
    }
    if (auto) {
      snap(true);
      mergeAll(d, inc);
      return fin("Fișierul " + FH.name + " a fost modificat în altă parte; datele au fost combinate automat la " + (/* @__PURE__ */ new Date()).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" }));
    }
    var cmp = compareAppts(A, inc);
    if (sameAppts(A, inc) || !cmp.onlyIncoming && !cmp.different) {
      mergeAll(d, inc);
      return fin("Conectat la " + FH.name + " – salvare automată");
    }
    return askMerge(cmp, FH.name).then(function(k) {
      if (k === "f") {
        // auditul din 29.12.2026: programările din browser se păstrează întâi ca o copie automată
        snap(true);
        setData(d);
        return fin("Conectat la " + FH.name + ": s-au folosit datele din fișier");
      }
      if (k === "b") {
        mergeExtras(d);
        return fin("Conectat la " + FH.name + ": fișierul a fost actualizat cu datele din browser");
      }
      // fără „Revino”: ar șterge și din fișier programările colegilor; rămâne copia de siguranță
      snap(true);
      mergeAll(d, inc);
      return fin("Conectat la " + FH.name + ": datele au fost combinate");
    });
  }).catch(function(e) {
    FLOCK = true;
    $("frec").hidden = false;
    if (e && e.plain) fs("Fișierul de date a fost înlocuit cu unul NECRIPTAT (posibil modificat din afara aplicației). Nu l-am combinat și nu l-am modificat. Verificați fișierul, apoi apăsați „Reconectează fișierul”.", 1);
    else if (e && e.cancel) fs("Conectarea la fișier a fost anulată. Fișierul nu a fost modificat.", 1);
    else fs("Fișierul nu a putut fi citit (e deteriorat, nu e fișier de date sau e criptat cu altă parolă). Nu l-am modificat. Alege alt fișier sau apasă „Reconectează fișierul”.", 1);
  });
}
if ("showSaveFilePicker" in window) {
  $("fnew").onclick = function() {
    showSaveFilePicker({ suggestedName: "programari-oncologie.json", types: FT }).then(function(h) {
      FH = h;
      FLOCK = false;
      FLAST = 0;
      FTEXT = null;
      hput(h);
      $("frec").hidden = true;
      return fileWrite();
    }).catch(function() {
    });
  };
  $("fopen").onclick = function() {
    showOpenFilePicker({ types: FT }).then(function(r) {
      FH = r[0];
      hput(FH);
      $("frec").hidden = true;
      return FH.requestPermission({ mode: "readwrite" });
    }).then(function(p) {
      if (p === "granted") return fileLoad();
    }).catch(function() {
    });
  };
  $("frec").onclick = function() {
    FH.requestPermission({ mode: "readwrite" }).then(function(p) {
      if (p === "granted") {
        $("frec").hidden = true;
        return fileLoad();
      }
    }).catch(function() {
    });
  };
  hget().then(function(h) {
    if (!h) return;
    FH = h;
    h.queryPermission({ mode: "readwrite" }).then(function(p) {
      if (p === "granted") fileLoad();
      else {
        $("frec").hidden = false;
        fs("Fi\u0219ier asociat: " + h.name + ". Apas\u0103 \u201EReconecteaz\u0103 fi\u0219ierul\u201D.");
      }
    }).catch(function() {
      // L5 (etapa 5): permisiunea nu poate fi citită (de exemplu fișierul sau folderul a fost mutat)
      $("frec").hidden = false;
    });
  }).catch(function() {
  });
} else {
  $("fnew").hidden = true;
  $("fopen").hidden = true;
  fs("Salvarea \xEEn fi\u0219ier func\u021Bioneaz\u0103 \xEEn Chrome sau Edge pe calculator. Aici folose\u0219te Export/Import.");
}
var ST = { programat: "programat", efectuat: "efectuat", redus: "efectuat \u2013 doz\u0103 redus\u0103", amanat: "am\xE2nat", anulat: "anulat" };
$("st").innerHTML = Object.keys(ST).map(function(k) {
  return '<option value="' + k + '">' + ST[k] + "</option>";
}).join("");
var BL = [];
try {
  BL = JSON.parse(localStorage.getItem(KEY + "_b") || "[]");
} catch (e) {
}
function saveBL() {
  try {
    localStorage.setItem(KEY + "_b", JSON.stringify(BL));
  } catch (e) {
  }
}
function blAt(k) {
  return BL.filter(function(r) {
    return k >= r.a && k <= r.b;
  })[0];
}
function isBl(k) {
  return !!blAt(k);
}
$("bkb").onclick = function() {
  var a = $("ba").value || sel, b = $("bb").value || a;
  if (b < a) {
    var t = a;
    a = b;
    b = t;
  }
  snapPush("zi blocat\u0103");
  BL.push({ id: newId(), a, b, m: $("bm").value.trim() });
  saveBL();
  save();
  $("bm").value = "";
  $("blk").open = false;
  render();
};
$("bn").onclick = function(e) {
  var b = tgt(e).closest<HTMLElement>("button");
  if (!b) return;
  var r = BL.filter(function(x) {
    return x.id === b.dataset.i;
  })[0];
  if (!r) return;
  if (confirm("Deblochezi intervalul " + fmtY(r.a) + (r.b !== r.a ? " \u2013 " + fmtY(r.b) : "") + "?")) {
    snapPush("deblocare");
    BL = BL.filter(function(x) {
      return x !== r;
    });
    saveBL();
    save();
    render();
  }
};
function renderMore() {
  renderBackup();
  var b = blAt(sel);
  $("bn").innerHTML = b ? '<div class="bnr">\u26D4 Zi blocat\u0103' + (b.m ? ": " + esc(b.m) : "") + " (" + fmtY(b.a) + (b.b !== b.a ? " \u2013 " + fmtY(b.b) : "") + ') <button data-i="' + esc(b.id) + '">Deblocheaz\u0103</button></div>' : "";
  if (!$("blk").open) {
    $("ba").value = sel;
    $("bb").value = "";
  }
  var d = dueList2();
  $("al2").hidden = !LINK || !d.length;
  $("al2").innerHTML = "<b>De programat / de verificat</b>" + d.map(function(x) {
    return '<div class="ln ' + (x.r ? "rd" : "am") + '" data-t="' + esc(x.t) + '" data-i="' + esc(x.i) + '" data-d="' + esc(x.d) + '">' + esc(x.c) + " \xB7 " + esc(x.x) + "</div>";
  }).join("");
}
$("al2").onclick = function(e) {
  var d = tgt(e).closest<HTMLElement>(".ln");
  if (!d) return;
  var src = A.filter(function(x) {
    return x.id === d.dataset.i;
  })[0];
  if (!src) return;
  if (d.dataset.t === "cf") {
    selId = src.id;
    setSel(src.da);
  } else if (d.dataset.t === "cu") {
    proposeNext(src, d.dataset.d);
  } else {
    var z = d.dataset.t === "im";
    openForm(null, { tip: "Imagistic\u0103" });
    $("cod").value = src.cod;
    $("rv").value = z ? src.rv : 12;
    $("da").value = z ? d.dataset.d : today();
    toggleW();
  }
};
$("q").oninput = function() {
  var q = nz((this as El).value.trim());
  if (!q) {
    $("qr").innerHTML = "";
    return;
  }
  var codes = [], seen = {};
  A.forEach(function(a) {
    var k = pk(a.cod);
    if (k.indexOf(q) > -1 && !seen[k]) {
      seen[k] = 1;
      codes.push(a.cod);
    }
  });
  if (!codes.length) {
    $("qr").innerHTML = '<p class="mu">Niciun pacient g\u0103sit.</p>';
    return;
  }
  var t = today();
  $("qr").innerHTML = codes.slice(0, 5).map(function(c) {
    var L = A.filter(function(a) {
      return pk(a.cod) === pk(c);
    }).sort(byDateTime);
    var cu = L.filter(function(a) {
      return a.tip === "Cur\u0103";
    }), im = L.filter(function(a) {
      return a.tip === "Imagistic\u0103";
    });
    var lc = cu.filter(function(a) {
      return a.st === "efectuat" || a.st === "redus";
    }).pop(), nc = cu.filter(function(a) {
      return a.st === "programat" && a.da >= t;
    })[0];
    var li = im.filter(function(a) {
      return a.st === "efectuat";
    }).pop(), ni = im.filter(function(a) {
      return a.st === "programat" && a.da >= t;
    })[0];
    var ds = li && li.rv ? addD(li.da, li.rv * 7) : "";
    var sm = "Ultima cur\u0103: " + (lc ? fmtY(lc.da) + (lc.prot ? " (" + esc(lc.prot) + (lc.cn ? " C" + lc.cn : "") + ")" : "") : "\u2013") + " \xB7 Urm\u0103toarea: " + (nc ? fmtY(nc.da) : "neprogramat\u0103") + "<br>Ultima imagistic\u0103: " + (li ? fmtY(li.da) : "\u2013") + " \xB7 Urm\u0103toarea: " + (ni ? fmtY(ni.da) : ds ? "neprogramat\u0103, scadent\u0103 " + fmtY(ds) : "\u2013");
    return '<div class="pt"><b>' + esc(c) + '</b>' + (BOARD ? "" : '<div class="mu">' + sm + "</div>") + L.slice(-15).map(function(a) {
      return '<div class="ln" data-k="' + a.da + '" data-i="' + a.id + '">' + fmtY(a.da) + " " + a.ti + " \xB7 " + esc(a.tip === "Cur\u0103" ? (a.prot || a.trat || "Cur\u0103") + (a.cn ? " C" + a.cn + (a.cyn ? "/" + a.cyn : "") : "") : a.tip) + " \xB7 " + (ST[a.st] || a.st) + "</div>";
    }).join("") + "</div>";
  }).join("");
};
$("qr").onclick = function(e) {
  var d = tgt(e).closest<HTMLElement>(".ln");
  if (!d) return;
  selId = d.dataset.i;
  setSel(d.dataset.k);
  document.getElementById("sc").scrollIntoView({ block: "nearest" });
};
$("prtb").onclick = function() {
  var D = A.filter(function(a) {
    return a.da === sel;
  }).sort(function(a, b2) {
    function k(x) {
      if (BOARD) return (columnOf(x, N()) || 99) * 1e4 + mins(x.ti);
      return (x.tip === "Cur\u0103" ? +x.loc || 99 : 100) * 1e4 + mins(x.ti);
    }
    return k(a) - k(b2);
  });
  var s0 = /* @__PURE__ */ new Date(sel + "T00:00:00"), b = blAt(sel);
  var h = "<h2>Program " + ZILE[(s0.getDay() + 6) % 7] + ", " + fmtY(sel) + "</h2>" + (b ? "<p><b>Zi blocat\u0103" + (b.m ? ": " + esc(b.m) : "") + "</b></p>" : "");
  if (!D.length) h += "<p>Nicio programare.</p>";
  else {
    h += "<table><tr><th>Ora</th><th>Loc</th><th>Pacient</th><th>Tratament / protocol</th><th>Durat\u0103</th>" + (BOARD ? "" : "<th>Analize</th>") + "<th>Statut</th><th>Note</th></tr>";
    D.forEach(function(a) {
      var ms = (a.an || []).filter(function(x) {
        return !x.d;
      }).map(function(x) {
        return x.n;
      });
      if (BOARD) {
        h += "<tr><td>" + a.ti + "\u2013" + endT(a) + "</td><td>" + bedName(columnOf(a, N())) + "</td><td>" + esc(a.cod) + "</td><td>" + esc([a.prot || (a.tip === "Cur\u0103" ? "" : a.tip), a.cn ? "ciclul " + a.cn : ""].filter(Boolean).join(", ")) + "</td><td>" + a.dur + " min</td><td>" + esc(ST[a.st] || a.st) + "</td><td>" + esc((a.mo ? a.mo + ". " : "") + (a.nt || "")) + "</td></tr>";
        return;
      }
      h += "<tr><td>" + a.ti + "\u2013" + endT(a) + "</td><td>" + (a.tip === "Cur\u0103" ? "Pat " + (a.loc || "\u2013") : esc(a.tip)) + "</td><td>" + esc(a.cod) + "</td><td>" + (a.tip === "Cur\u0103" ? esc((a.prot || a.trat || "") + (a.cn ? " \xB7 C" + a.cn + (a.cyn ? "/" + a.cyn : "") + (a.zi > 1 ? " Z" + a.zi : "") : "")) : "") + "</td><td>" + a.dur + " min</td><td>" + (a.an && a.an.length ? ms.length ? "lips\u0103: " + esc(ms.join(", ")) : "complete" : "\u2013") + "</td><td>" + esc(isProposed(a) ? "de confirmat" : ST[a.st] || a.st) + "</td><td>" + esc((a.mo ? a.mo + ". " : "") + (a.nt || "")) + "</td></tr>";
    });
    h += "</table>";
  }
  $("prt").innerHTML = h;
  window.print();
};
var DH = null;
var lastSnap = 0;
function bs(t, bad?) {
  $("bst").textContent = t;
  $("bst").style.color = bad ? "var(--rd)" : "";
}
function snap(force?) {
  if (!window.indexedDB) return;
  var n = Date.now();
  if (!force && n - lastSnap < 30 * 6e4) return;
  lastSnap = n;
  var body;
  window.__ocVault.sealLocal(payload()).then(function(t) {
    body = t;
    return dbp();
  }).then(function(d) {
    var st = d.transaction("b", "readwrite").objectStore("b");
    st.put(body, n);
    st.getAllKeys().onsuccess = function(e) {
      var ks = (e.target as IDBRequest<IDBValidKey[]>).result;
      while (ks.length > 40) st.delete(ks.shift());
    };
  }).catch(function() {
  });
}
// L11 (etapa 5): pe lângă copia zilei (rescrisă la fiecare salvare), prima copie a zilei se păstrează
// separat și nu se mai rescrie: o greșeală de peste zi nu șterge și starea de dimineață.
// Un fișier gol (scrierea întreruptă după creare) se socotește lipsă și se rescrie. O eroare aici nu
// oprește copia zilei.
function dirFirstOfDay(nm, body) {
  return DH.getFileHandle(nm, { create: false }).then(function(h) {
    return h.getFile().then(function(f) {
      return f.size > 0;
    });
  }, function(e) {
    if (!e || e.name !== "NotFoundError") return true;
    return false;
  }).then(function(has) {
    if (has) return false;
    return DH.getFileHandle(nm, { create: true }).then(function(h) {
      return h.createWritable();
    }).then(function(w) {
      return w.write(body).then(function() {
        return w.close();
      });
    }).then(function() {
      return true;
    });
  }).catch(function() {
    return false;
  });
}
function dirWrite() {
  if (!DH) return;
  var nm = "programari-" + today() + ".json";
  var body;
  window.__ocVault.sealFile(payload()).then(function(t) {
    body = t;
    return dirFirstOfDay("programari-" + today() + "-prima.json", body);
  }).then(function() {
    return DH.getFileHandle(nm, { create: true });
  }).then(function(h) {
    return h.createWritable();
  }).then(function(w) {
    return w.write(body).then(function() {
      return w.close();
    });
  }).then(function() {
    markBackup();
    bs("Copie zilnic\u0103 salvat\u0103: " + nm);
  }).catch(function() {
    bs("Nu s-a putut salva copia \xEEn folder. Apas\u0103 \u201EReconecteaz\u0103 folderul\u201D.", 1);
    $("drec").hidden = false;
  });
}
function listSnaps() {
  if (!window.indexedDB) return;
  dbp().then(function(d) {
    var st = d.transaction("b").objectStore("b"), items = [];
    st.openCursor(null, "prev").onsuccess = function(e) {
      var c = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (c) {
        items.push({ k: c.key, v: c.value });
        c.continue();
        return;
      }
      Promise.all(items.map(function(it) {
        return window.__ocVault.openLocal(it.v).then(function(t) {
          var j = JSON.parse(t);
          return (Array.isArray(j) ? j : j.A).length;
        }).catch(function() {
          return 0;
        });
      })).catch(function() {
        return [];
      }).then(function(ns) {
        $("bl").innerHTML = items.map(function(it, i) {
          return '<div class="ln">' + new Date(it.k).toLocaleString("ro-RO", { dateStyle: "short", timeStyle: "short" }) + " \xB7 " + ns[i] + ' program\u0103ri <button data-k="' + esc(it.k) + '">Restaureaz\u0103</button></div>';
        }).join("") || '<div class="mu">Nicio copie \xEEnc\u0103.</div>';
      });
    };
  }).catch(function() {
  });
}
$("bl").onclick = function(e) {
  var b = tgt(e).closest<HTMLElement>("button");
  if (!b) return;
  if (!confirm("Restaurezi aceast\u0103 copie? Starea curent\u0103 se salveaz\u0103 mai \xEEnt\xE2i ca o copie nou\u0103.")) return;
  dbp().then(function(d) {
    var rq = d.transaction("b").objectStore("b").get(+b.dataset.k);
    rq.onerror = function() {
      alert("Copia nu a putut fi citit\u0103.");
    };
    rq.onsuccess = function(ev) {
      window.__ocVault.openLocal((ev.target as IDBRequest).result).then(function(t) {
        var dd = JSON.parse(t);
        snap(true);
        setData(dd, true);
        save();
        render();
        listSnaps();
      }).catch(function() {
        alert("Copia nu a putut fi citit\u0103.");
      });
    };
  }).catch(function() {
    // L5 (etapa 5)
    alert("Copia nu a putut fi citit\u0103.");
  });
};
if ("showDirectoryPicker" in window) {
  $("dnew").onclick = function() {
    showDirectoryPicker({ mode: "readwrite" }).then(function(h) {
      DH = h;
      hput(h, "dh");
      $("drec").hidden = true;
      dirWrite();
    }).catch(function() {
    });
  };
  $("drec").onclick = function() {
    DH.requestPermission({ mode: "readwrite" }).then(function(p) {
      if (p === "granted") {
        $("drec").hidden = true;
        dirWrite();
      }
    }).catch(function() {
    });
  };
  hget("dh").then(function(h) {
    if (!h) return;
    DH = h;
    h.queryPermission({ mode: "readwrite" }).then(function(p) {
      if (p === "granted") bs("Folder pentru copii zilnice: " + h.name);
      else {
        $("drec").hidden = false;
        bs("Folder asociat: " + h.name + ". Apas\u0103 \u201EReconecteaz\u0103 folderul\u201D.");
      }
    }).catch(function() {
      // L5 (etapa 5): permisiunea nu poate fi citită (de exemplu fișierul sau folderul a fost mutat)
      $("drec").hidden = false;
    });
  }).catch(function() {
  });
} else {
  $("dnew").hidden = true;
  bs("Copiile \xEEn folder func\u021Bioneaz\u0103 \xEEn Chrome sau Edge pe calculator.");
}
$("blk").ontoggle = function() {
  if ((this as El).open && !$("ba").value) $("ba").value = sel;
};
$("bkd").ontoggle = function() {
  if ((this as El).open) {
    listSnaps();
    shUpd();
  }
};
function saveView() {
  try {
    localStorage.setItem(KEY + "_view", VIEW);
  } catch (e) {
  }
}
$("vd").onclick = function() {
  VIEW = "d";
  saveView();
  render();
};
$("vw").onclick = function() {
  VIEW = "w";
  saveView();
  render();
};
$("undo").onclick = function() {
  undoLast();
};
var WLO = 420;
var WH = 40;
function renderWeek() {
  var days = weekDays(sel), n = N(), td = today(), lo = 420, hi = 1080;
  A.forEach(function(a) {
    if (days.indexOf(a.da) > -1) {
      lo = Math.min(lo, Math.floor(mins(a.ti) / 60) * 60);
      hi = Math.max(hi, Math.ceil((mins(a.ti) + +a.dur) / 60) * 60);
    }
  });
  hi = Math.min(hi, 1440);
  if (BOARD) {
    var rg = dayRange(A.filter(function(a) {
      return days.indexOf(a.da) > -1;
    }));
    lo = rg[0];
    hi = rg[1];
  }
  WLO = lo;
  var tot = (hi - lo) / 60 * WH;
  $("dt").textContent = "S\u0103pt\u0103m\xE2na " + fmt(days[0]) + " \u2013 " + fmtY(days[6]);
  var g = '<div class="wkg"><div></div>';
  days.forEach(function(k, i) {
    var cu = dayAppts(A, k).filter(function(a) {
      return BOARD ? +a.loc > 0 : a.tip === "Cur\u0103";
    }), occ = cu.reduce(function(t, a) {
      return t + +a.dur;
    }, 0), pct = Math.round(occ / (n * 660) * 100);
    g += '<div class="wh' + (k === td ? " t" : "") + (k === sel ? " s" : "") + '" data-k="' + k + '">' + ZILE[i].slice(0, 2) + " " + k.slice(8) + '<div class="cnt">' + (blAt(k) ? "blocat" : BOARD ? cu.length ? cu.length + " \xEEn pat" : "" : cu.length + " cure \xB7 " + pct + "%") + "</div></div>";
  });
  g += '<div class="ax" style="height:' + tot + 'px">';
  for (var hh = lo; hh < hi; hh += 60) g += '<span style="top:' + ((hh - lo) / 60 * WH + (hh === lo ? 1 : -7)) + 'px">' + p2(hh / 60) + ":00</span>";
  g += "</div>";
  var nowM = (/* @__PURE__ */ new Date()).getHours() * 60 + (/* @__PURE__ */ new Date()).getMinutes();
  days.forEach(function(k) {
    var lay = laneLayout(A.filter(function(a) {
      return a.da === k;
    })), w = 100 / (lay.lanes || 1);
    g += '<div class="wc' + (isBl(k) ? " bk" : "") + '" data-k="' + k + '" style="height:' + tot + "px;background-size:100% " + WH + 'px">';
    lay.rows.forEach(function(x) {
      if (BOARD) {
        g += boardEv(x[0], (mins(x[0].ti) - lo) / 60 * WH, Math.max(16, +x[0].dur / 60 * WH - 2), x[1] * w, w, false);
        return;
      }
      var a = x[0], top = (mins(a.ti) - lo) / 60 * WH, ht = Math.max(16, +a.dur / 60 * WH - 2);
      g += '<div class="ev' + (a.id === selId ? " sl" : "") + (!act(a) ? " cx" : "") + (isProposed(a) ? " pr" : "") + '" data-i="' + a.id + '" style="top:' + top + "px;height:" + ht + "px;left:calc(" + x[1] * w + "% + 1px);width:calc(" + w + "% - 3px);background:" + bgc(a) + ';font-size:11px"><b>' + a.ti + "</b> " + esc(a.cod) + (a.tip === "Cur\u0103" && a.loc ? " \xB7 P" + a.loc : "") + "</div>";
    });
    if (k === td && nowM >= lo && nowM < hi) g += '<div class="now" style="top:' + (nowM - lo) / 60 * WH + 'px"></div>';
    g += "</div>";
  });
  $("sc").innerHTML = g + "</div>";
}
function proposeNext(a, target?) {
  var t = target || nextTarget(a), sl = findSlot(A, { target: t, ti: a.ti, dur: +a.dur || 120, cod: a.cod, beds: N(), blocks: BL });
  copyForm(a, sl ? sl.da : t);
  if (sl) {
    $("ti").value = sl.ti;
    bedOpts(sl.loc);
    $("fnote").innerHTML = "<b>Propunere:</b> " + ZILE[((/* @__PURE__ */ new Date(sl.da + "T00:00:00")).getDay() + 6) % 7] + " " + fmtY(sl.da) + ", ora " + sl.ti + ", Pat " + sl.loc + (sl.da === t ? " (la intervalul schemei)" : " (scaden\u021Ba era " + fmtY(t) + "; prima zi cu loc liber, f\u0103r\u0103 weekend, s\u0103rb\u0103tori \u0219i zile blocate)") + ". Verific\u0103 \u0219i apas\u0103 Salveaz\u0103.";
  } else $("fnote").innerHTML = "<b>Nu s-a g\u0103sit loc</b> \xEEn 14 zile dup\u0103 " + fmtY(t) + ". Alege manual data.";
}
var SR = null;
/** Schemele cu întreținere în alt ritm: textul fazelor care urmează, sau "". */
function seriesPhases(a) {
  var e = CATID[a.pid], now = catalogPhase(e, a.cn || 1);
  return e && e.ph ? e.ph.filter(function(p) {
    return p.f > now.f && p.iv !== now.iv;
  }).map(function(p) {
    return "din ciclul " + p.f + ", la " + p.iv + (p.iv < 20 ? " zile" : " de zile");
  }).join("; ") : "";
}
function openSeries(a) {
  var base = a.cn ? a : Object.assign({}, a, { cn: 1 });
  var ph0 = catalogPhase(CATID[base.pid], base.cn), phs = seriesPhases(base);
  SR = { a: base, sel: {} };
  $("sr").hidden = false;
  $("sr").innerHTML = '<div class="sr"><b>Toate ciclurile \u2013 ' + esc(a.cod) + (a.prot || a.trat ? " (" + esc(a.prot || a.trat) + ")" : "") + '</b><div class="mu">Porne\u0219te de la ciclul ' + base.cn + " din " + fmtY(a.da) + '. Nimic nu se salveaz\u0103 p\xE2n\u0103 nu confirmi.</div><div class="row"><div><label>Num\u0103r total de cicluri</label><input id="srt" type="number" min="' + (base.cn + 1) + '" value="' + (a.cyn && a.cyn > base.cn ? a.cyn : base.cn + 5) + '"></div><div><label>Interval (zile)</label><input id="sri" type="number" min="1" value="' + (ph0 ? ph0.iv : a.iv || 21) + '"></div></div>' + (phs ? '<div class="mu" data-phases>Schema \xEE\u0219i schimb\u0103 ritmul: ' + esc(phs) + ". Intervalul din c\u0103su\u021B\u0103 e pentru faza de acum.</div>" : "") + '<div id="srl"></div><div class="bar"><button class="p" id="srok">Programeaz\u0103 selectate</button><button id="srx">\xCEnchide</button></div></div>';
  $("srt").oninput = $("sri").oninput = seriesList;
  $("srx").onclick = function() {
    $("sr").hidden = true;
    SR = null;
  };
  $("srok").onclick = seriesConfirm;
  seriesList();
  $("sr").scrollIntoView({ block: "nearest" });
}
function seriesPlan() {
  var tot = Math.max(SR.a.cn + 1, Math.min(60, +$("srt").value || SR.a.cn + 1)), iv = Math.max(1, +$("sri").value || 21);
  return planSeries(A, Object.assign({}, SR.a, { iv }), tot, { ...(seriesPhases(SR.a) ? { ivFor: function(cn) {
    // faza din care pornește seria: intervalul din căsuță; celelalte faze: al lor
    var p = catalogPhase(CATID[SR.a.pid], cn);
    return p === catalogPhase(CATID[SR.a.pid], SR.a.cn) ? iv : p.iv;
  } } : {}), skipExisting: true, beds: N(), blocks: BL, today: today(), nowMin: (/* @__PURE__ */ new Date()).getHours() * 60 + (/* @__PURE__ */ new Date()).getMinutes(), newId: function() {
    return newId();
  } });
}
function seriesList() {
  SR.plan = seriesPlan();
  $("srl").innerHTML = "<table><tr><th></th><th>Ciclul</th><th>Data</th><th>Ora</th><th>Pat</th><th></th></tr>" + SR.plan.map(function(x, i) {
    if (x.exists) return "<tr><td></td><td>" + x.cn + "</td><td>" + ZILE[((/* @__PURE__ */ new Date(x.exists.da + "T00:00:00")).getDay() + 6) % 7].slice(0, 3) + " " + fmtY(x.exists.da) + "</td><td>" + x.exists.ti + "</td><td>" + (x.exists.loc || "") + '</td><td class="mu">' + (isProposed(x.exists) ? "deja propus, de confirmat" : "deja programat") + "</td></tr>";
    if (!x.appt) return "<tr><td></td><td>" + x.cn + '</td><td colspan="4" class="rd">Nu s-a g\u0103sit loc liber \xEEn 14 zile \u2013 programeaz\u0103 manual</td></tr>';
    return '<tr><td><input type="checkbox" data-i="' + i + '" checked></td><td>' + x.cn + "</td><td>" + ZILE[((/* @__PURE__ */ new Date(x.appt.da + "T00:00:00")).getDay() + 6) % 7].slice(0, 3) + " " + fmtY(x.appt.da) + "</td><td>" + x.appt.ti + "</td><td>" + x.appt.loc + '</td><td class="mu">' + (x.late ? "întârziere " + (x.late.days + x.slot.shift) + " zile (scadența " + fmtY(x.late.due) + ")" : x.slot.shift ? "+" + x.slot.shift + " zile" : "") + "</td></tr>";
  }).join("") + "</table>";
}
function seriesConfirm() {
  var chosen = [];
  Array.prototype.forEach.call($("srl").querySelectorAll("input:checked"), function(c) {
    var x = SR.plan[+c.dataset.i];
    if (x && x.appt) chosen.push(x.appt);
  });
  if (!chosen.length) {
    alert("Nu ai bifat niciun ciclu.");
    return;
  }
  snapPush("serie " + SR.a.cod + " (" + chosen.length + " cicluri)");
  chosen.forEach(function(o) {
    A.push(o);
    logH(o, "programare creat\u0103 din serie (" + fmtY(o.da) + " " + o.ti + ", ciclul " + o.cn + ")");
  });
  var first = chosen[0].da;
  $("sr").hidden = true;
  SR = null;
  save();
  setSel(first);
}
function renderBackup() {
  var b = backupStatus(LB, Date.now(), A.length);
  $("bkn").hidden = !b.due;
  if (b.due) $("bkn").innerHTML = "<b>Copie de siguran\u021B\u0103</b><div>" + (b.never ? "Datele nu au fost salvate \xEEnc\u0103 \xEEn afara browserului." : "Ultima copie \xEEn afara browserului: acum " + b.days + " zile.") + ' Export\u0103 un fi\u0219ier sau asociaz\u0103 un fi\u0219ier/folder din \u201ECopii de siguran\u021B\u0103\u201D.</div><div class="bar"><button class="p" id="bkx">Export\u0103 acum</button></div>';
}
$("bkn").onclick = function(e) {
  if (tgt(e).id === "bkx") $("ex").click();
};
function listHist() {
  var L = HL.slice().reverse().slice(0, 60);
  $("hl").innerHTML = L.length ? L.filter(Boolean).map(function(e) {
    return '<div class="ln mu">' + fmtTs(e.t) + " \xB7 " + esc(e.cod) + " \xB7 " + esc(e.a) + "</div>";
  }).join("") : '<div class="mu">Nicio modificare \xEEnregistrat\u0103 \xEEnc\u0103.</div>';
}
$("hsd").ontoggle = function() {
  if ((this as El).open) listHist();
};
$("prf").onclick = function() {
  var rows = pharmacyRows(A, loadSheets(), sel), unconf = A.filter(function(a) {
    return a.da === sel && a.tip === "Cur\u0103" && isProposed(a);
  }).length, h = "<h2>List\u0103 pentru farmacie \u2013 " + ZILE[((/* @__PURE__ */ new Date(sel + "T00:00:00")).getDay() + 6) % 7] + ", " + fmtY(sel) + "</h2>";
  if (!rows.length) h += "<p>Nicio cur\u0103 programat\u0103 \xEEn aceast\u0103 zi.</p>";
  if (unconf) h += "<p><b>\u26A0 " + (unconf === 1 ? "O cur\u0103 propus\u0103, neconfirmat\u0103, nu este" : unconf + " cure propuse, neconfirmate, nu sunt") + " pe list\u0103.</b> Confirm\u0103 program\u0103rile \xEEn programator.</p>";
  rows.forEach(function(r) {
    var a = r.appt, sh = r.sheet;
    h += '<h3 style="margin:12px 0 4px;font-size:14px">' + a.ti + " \xB7 Pat " + (a.loc || "\u2013") + " \xB7 " + esc(a.cod) + " \xB7 " + esc(a.prot || a.trat || "") + (sh && pk(sh.regimenName) !== pk(a.prot || "") ? " \xB7 fi\u0219\u0103: " + esc(sh.regimenName) : "") + (a.cn ? " \xB7 ciclul " + a.cn + (a.cyn ? "/" + a.cyn : "") : "") + "</h3>";
    if ((a.cln || "").trim()) h += "<p><b>Not\u0103 clinic\u0103:</b> " + esc(a.cln) + "</p>";
    if (!sh) {
      h += "<p><b>\u26A0 Fi\u0219\u0103 nesalvat\u0103.</b> Genereaz\u0103 fi\u0219a \xEEn calculator pentru aceast\u0103 programare.</p>";
      return;
    }
    // Auditul 2 (N4): dozele unei cure vechi nu ajung pe lista de preparat
    if (sh.far) {
      h += "<p><b>\u26A0 Fi\u0219\u0103 nesalvat\u0103 pentru aceast\u0103 cur\u0103.</b> Exist\u0103 doar o fi\u0219\u0103 veche" + (RE_DATE.test(String(sh.treatmentDate || "")) ? " (din " + fmtY(sh.treatmentDate) + ")" : "") + ", ale c\u0103rei doze nu se listeaz\u0103. Genereaz\u0103 fi\u0219a \xEEn calculator pentru aceast\u0103 programare.</p>";
      return;
    }
    var newer = loadSheets().filter(function(x) {
      return x.id !== sh.id && x.savedAt > sh.savedAt && pk(x.fullName) === pk(sh.fullName) && x.regimenId === sh.regimenId && x.cycle === sh.cycle && (+x.day || 1) === (+sh.day || 1) && sameCureDate(x.treatmentDate, sh.treatmentDate);
    })[0];
    if (newer) h += "<p><b>\u26A0 Exist\u0103 o fi\u0219\u0103 mai nou\u0103 pentru acest pacient \u0219i ciclu" + (newer.cnp !== sh.cnp ? ", cu alt CNP (" + esc(newer.cnp || "f\u0103r\u0103") + ")" : "") + ". NU PREPARA\u021AI \xEEnainte de a verifica dozele cu medicul.</b></p>";
    if (sh.moved) h += "<p><b>\u26A0 Fi\u0219a este din " + fmtY(sh.treatmentDate) + ", iar programarea din " + fmtY(a.da) + ". Confirma\u021Bi dozele cu medicul \xEEnainte de preparare.</b></p>";
    if (sh.mismatch) h += "<p><b>\u26A0 FI\u0218A LEGAT\u0102 DE ACEAST\u0102 PROGRAMARE ESTE " + (differentCnp(a.cnp, sh.cnp) ? "A ALTUI PACIENT, CU CNP " + esc(sh.cnp) : "PE NUMELE \u201E" + esc(sh.fullName) + "\u201D") + ". NU PREPARA\u021AI \xEEnainte de a verifica identitatea pacientului.</b></p>";
    if (sh.weak) h += "<p><b>\u26A0 Fi\u0219\u0103 asociat\u0103 dup\u0103 nume, nu direct din programare. Verific\u0103 identitatea pacientului (CNP) \xEEnainte de preparare." + (RE_DATE.test(String(sh.treatmentDate || "")) ? " Data fi\u0219ei: " + fmtY(sh.treatmentDate) + "." : "") + "</b></p>";
    if (sh.cycle !== a.cn && a.cn) h += "<p><b>\u26A0 Fi\u0219a e pentru ciclul " + esc(sh.cycle) + ", programarea este pentru ciclul " + a.cn + ".</b></p>";
    h += "<table><tr><th>Medicament</th><th>Doz\u0103</th><th>Doz\u0103 schem\u0103</th><th>Solvent</th><th>Durat\u0103</th><th>Ziua</th></tr>" + sh.drugs.map(function(d) {
      var x = pharmacyDrug(d);
      return "<tr><td>" + esc(x.name) + "</td><td>" + esc(x.dose) + "</td><td>" + esc(x.schemeDose) + "</td><td>" + esc(x.solvent) + "</td><td>" + esc(x.duration) + "</td><td>" + esc(x.day) + "</td></tr>";
    }).join("") + "</table>";
    if (Array.isArray(sh.premeds) && sh.premeds.length) h += "<p>Premedica\u021Bie: " + sh.premeds.map(esc).join("; ") + "</p>";
  });
  $("prt").innerHTML = h;
  window.print();
};
function shUpd() {
  $("shs").textContent = loadSheets().length + " fi\u0219e";
}
// C1 (06.12.2026): fișele curelor efectuate rămân (din ele se adună dozele cumulative)
function shPrune(days) {
  var before = loadSheets().length, kept = pruneSheets(days, localStorage, Date.now(), A);
  if (kept < before) save(); // și din fișierul de date
  shUpd();
  render();
  alert("Au fost \u0219terse " + (before - kept) + " fi\u0219e. Au r\u0103mas " + kept + " (fi\u0219ele curelor efectuate se p\u0103streaz\u0103 mereu, pentru dozele cumulative).");
}
// 27.12.2026: câte cure trecute, nemarcate „efectuat”, își pierd fișa (dozele lor nu mai apar la cumulative)
function shLost(days) {
  var S = loadSheets(), ids = unmarkedSheetIds(S, A), n = S.filter(function(s) {
    return ids.has(s.id) && !(days > 0 && Date.now() - s.savedAt < days * 864e5);
  }).length;
  return n ? "ATENȚIE: " + (n === 1 ? "o fișă este a unei cure trecute, nemarcate" : n + " fișe sunt ale unor cure trecute, nemarcate") + " „efectuat”, cu medicamente care au doză cumulativă. Dacă au fost administrate, renunță și marchează-le întâi. " : "";
}
$("shp").onclick = function() {
  if (confirm(shLost(30) + "\u0218tergi fi\u0219ele salvate mai vechi de 30 de zile? Fi\u0219ele curelor efectuate se p\u0103streaz\u0103 (pentru dozele cumulative).")) shPrune(30);
};
$("sha").onclick = function() {
  if (confirm(shLost(0) + "\u0218tergi toate fi\u0219ele salvate local, \xEEn afar\u0103 de cele ale curelor efectuate (care se p\u0103streaz\u0103 pentru dozele cumulative)? Program\u0103rile nu se \u0219terg.")) shPrune(0);
};
window.addEventListener("storage", function(e) {
  if (!e.key) return;
  try {
    if (e.key === KEY) {
      A = normalizeAppts(JSON.parse(e.newValue || "[]")).ok;
      baseline();
    } else if (e.key === KEY + "_hist") HL = cleanHistory(JSON.parse(e.newValue || "[]"));
    else if (e.key === KEY + "_b") {
      BL = cleanBlocks(JSON.parse(e.newValue || "[]"));
      BASEX = extras();
    }
    else if (e.key === KEY + "_del") DL = JSON.parse(e.newValue || "[]") || [];
    else if (e.key === KEY + "_lb") LB = +e.newValue || LB;
    else if (e.key === CK) {
      if (e.newValue) $("cap").value = e.newValue;
    } else if (e.key === LIM_KEY || e.key === PRIOR_KEY) BASEX = extras();
    else if (e.key !== SHEETS_KEY) return;
  } catch (x) {
    return;
  }
  render();
});
// --------------------------- Calendarul pe paturi (30.12.2026) ---------------------------
var DAYN = ["L", "Ma", "Mi", "J", "V", "S", "D"];
function byId(id) {
  return A.filter(function(x) {
    return x.id === id;
  })[0];
}
var isDoneAppt = function(a) {
  return a.st === "efectuat" || a.st === "redus";
};
var tstT = null;
function toast(t) {
  $("tst").textContent = t;
  $("tst").hidden = false;
  clearTimeout(tstT);
  tstT = setTimeout(function() {
    $("tst").hidden = true;
  }, 5000);
}
function bedName(loc) {
  return loc ? "Pat " + loc : "Alte";
}
/** O programare desenată în calendar; `day`: vederea pe paturi (se poate trage și redimensiona). */
function boardEv(a, top, ht, left, w, day) {
  var what = [a.prot || (a.tip === "Cură" ? "" : a.tip), a.cn ? "ciclul " + a.cn : ""].filter(Boolean).join(", ");
  var mark = isDoneAppt(a) ? "✓ " : "", when = a.ti + "–" + endT(a), note = (a.nt || "").trim();
  var tip = [when + " " + a.cod, what, bedName(columnOf(a, N())), a.st !== "programat" ? ST[a.st] : "", a.mo, note].filter(Boolean).join("\n");
  var h = '<div class="ev' + (a.id === selId ? " sl" : "") + (!act(a) ? " cx" : "") + (isProposed(a) ? " pr" : "") + (isDoneAppt(a) ? " dn" : "") + (ht < 24 ? " jos" : "") + '" tabindex="0" role="button" data-i="' + a.id + '" title="' + esc(tip) + '" style="top:' + top + "px;height:" + ht + "px;left:calc(" + left + "% + 2px);width:calc(" + w + "% - 5px);background:" + bgc(a) + '">';
  if (!day) return h + "<b>" + mark + a.ti + "</b> " + esc(a.cod) + "</div>";
  h += ht < 34 ? "<b>" + mark + a.ti + " " + esc(a.cod) + "</b>" + (what ? " · " + esc(what) : "") : "<b>" + mark + esc(a.cod) + "</b>" + (what ? '<div class="s2">' + esc(what) + "</div>" : "") + '<div class="s2">' + when + (!act(a) ? " · " + ST[a.st] : "") + "</div>" + (note && ht > 70 ? '<div class="s2">' + esc(note) + "</div>" : "");
  return h + (isDoneAppt(a) ? "" : '<span class="rz' + (ht < 40 ? " mic" : "") + '"></span>') + "</div>";
}
/** „45 min”, „3 h”, „2 h 30” */
function hoursText(mn) {
  return !mn ? "" : mn < 60 ? mn + " min" : Math.floor(mn / 60) + " h" + (mn % 60 ? " " + p2(mn % 60) : "");
}
/** Paturile din stânga, cu orele ocupate în ziua aleasă. */
function renderSide(D) {
  var n = N(), h = "";
  for (var b = 1; b <= n + 1; b++) {
    var bed = b <= n ? b : 0, mn = D.filter(function(a) {
      return act(a) && columnOf(a, n) === bed;
    }).reduce(function(t, a) {
      return t + +a.dur;
    }, 0);
    h += '<div class="bd" style="background:' + bedColor(bed, n) + '"><span>' + bedName(bed) + "</span><span>" + hoursText(mn) + (bed === n && n > 1 ? ' <button id="bdx" title="Scoate patul ' + n + '" aria-label="Scoate patul ' + n + '">×</button>' : "") + "</span></div>";
  }
  $("beds").innerHTML = h;
}
function freeBed(da, ti) {
  for (var b = 1; b <= N(); b++) if (!bedBusy(A, { id: "__p", da, ti, dur: 120 }, b)) return b;
  return 1;
}
/** Pune programarea `o` (în locul lui `old` sau nouă), după confirmarea a ce e neobișnuit. */
function applyAppt(o, old, label) {
  var q = placeIssues(A, o, old, BL);
  if (q.length && !confirm(o.cod + ", " + fmtY(o.da) + ", " + o.ti + ", " + bedName(o.loc) + "\n\n" + q.join("\n") + "\n\nContinuați?")) {
    render();
    return false;
  }
  snapPush(label + " " + o.cod);
  if (old) A = A.map(function(a) {
    return a.id === o.id ? o : a;
  });
  else A.push(o);
  logH(o, old ? describeChange(old, o) || "salvat fără modificări" : "programare creată (" + fmtY(o.da) + " " + o.ti + (o.cn ? ", ciclul " + o.cn : "") + ")");
  save();
  render();
  return true;
}
function boardBeds(v) {
  var h = "";
  for (var i = 1; i <= Math.max(N(), v || 0); i++) h += '<option value="' + i + '">Pat ' + i + "</option>";
  $("lc").innerHTML = h + '<option value="0">Alte (fără pat)</option>';
  $("lc").value = String(v || 0);
}
function boardForm(a, d) {
  eid = a ? a.id : null;
  if (d.first) {
    var p = placeOn(A, { id: "__p", cod: "", da: sel, ti: d.ti, dur: 120, loc: 1 }, sel, N());
    d = p ? { ti: p.ti, loc: p.loc } : { ti: d.ti, loc: 1 };
  }
  var tip = a ? a.tip : d.tip || "Cură", known = Object.keys(T);
  $("tip").innerHTML = known.concat(known.indexOf(tip) < 0 ? [tip] : []).map(function(k) {
    return "<option>" + k + "</option>";
  }).join("");
  $("tip").value = tip;
  $("ft").textContent = a ? "Programare" : "Programare nouă";
  $("cod").value = a ? a.cod : "";
  $("dur").value = a ? a.dur : T[tip][1];
  $("da").value = a ? a.da : sel;
  $("ti").value = a ? a.ti : d.ti || "08:00";
  $("pr").value = a ? a.prot || "" : "";
  $("cn").value = a && a.cn ? a.cn : "";
  $("nt").value = a ? a.nt || "" : "";
  $("st").value = a ? a.st || "programat" : "programat";
  $("mo").value = a ? a.mo || "" : "";
  boardBeds(a ? columnOf(a, N()) : d.loc || 0);
  $("bfh").innerHTML = a ? histBox(a) : "";
  $("fdl").hidden = !a;
  $("menu").hidden = true;
  $("fb").open = true;
  if (!a) $("cod").focus();
}
function boardSave() {
  var cod = $("cod").value.trim(), dur = Math.round(+$("dur").value), da = $("da").value, ti = $("ti").value;
  if (!cod) {
    alert("Completați numele pacientului.");
    $("cod").focus();
    return;
  }
  if (!isIsoDay(da) || !RE_TIME.test(ti) || !(dur >= 5 && dur <= 720)) {
    alert("Verificați data, ora și durata (între 5 și 720 de minute).");
    return;
  }
  var old = eid ? byId(eid) : void 0;
  if (eid && !old) {
    alert("Programarea a fost ștearsă între timp, în altă fereastră sau pe alt calculator.");
    $("fb").open = false;
    return;
  }
  var prot = $("pr").value.trim(), cr = CATL[prot];
  // ce nu e în formularul scurt (date vechi) rămâne neschimbat
  var o: Appt = Object.assign({ trat: "", an: [], cln: "" }, old || {}, { id: eid || newId(), cod, tip: $("tip").value, dur, da, ti, loc: +$("lc").value || 0, prot, cn: Math.max(0, Math.floor(+$("cn").value || 0)), nt: $("nt").value.trim(), st: $("st").value, mo: $("mo").value.trim() });
  if (!old || old.prot !== prot) {
    delete o.pid;
    o.cyn = 0;
    if (cr) o.pid = cr.id;
  }
  // un pat scos între timp: programarea rămâne la el cât nu se alege altul
  if (old && !columnOf(old, N()) && !o.loc) o.loc = +old.loc || 0;
  if (old && pk(old.cod) !== pk(cod)) delete o.cnp;
  if (old && old.pr) delete o.pr;
  if (!applyAppt(o, old, old ? "modificare" : "programare")) return;
  if (prot) addUP(prot);
  $("fb").open = false;
  selId = o.id;
  setSel(o.da);
}
function delAppt(a) {
  if (!confirm("Ștergeți programarea pentru " + a.cod + " (" + fmtY(a.da) + ", " + a.ti + ")?" + (isDoneAppt(a) ? "\n\nEste marcată „efectuat”." : ""))) return;
  snapPush("ștearsă " + a.cod);
  logH(a, "programare ștearsă (" + fmtY(a.da) + " " + a.ti + ")");
  A = A.filter(function(x) {
    return x.id !== a.id;
  });
  if (eid === a.id) $("fb").open = false;
  save();
  render();
  toast("Programarea a fost ștearsă. „Revino” o pune la loc.");
}
/** Mută sau copiază în altă zi: același pat și aceeași oră dacă sunt libere, altfel propune alt loc din acea zi. */
function toDay(a, da, copy) {
  var o = copy ? copyOf(a, newId(), da) : Object.assign({}, a, { da });
  if (!copy && da === a.da) return;
  var p = act(o) ? placeOn(A, o, da, N()) : { ti: o.ti, loc: columnOf(o, N()) };
  if (!p) {
    alert("Nu există loc liber pe " + fmtY(da) + " între " + hhmm(OPEN) + " și " + hhmm(CLOSE) + " pentru " + a.dur + " de minute. Alegeți altă zi.");
    return;
  }
  if ((p.ti !== o.ti || p.loc !== columnOf(o, N())) && !confirm(bedName(columnOf(o, N())) + " la " + o.ti + " nu este liber pe " + fmtY(da) + ".\n\nPrimul loc potrivit: " + bedName(p.loc) + ", ora " + p.ti + ". Îl folosiți?")) return;
  o.ti = p.ti;
  o.loc = p.loc;
  if (applyAppt(o, copy ? void 0 : a, copy ? "copie" : "mutare")) toast(a.cod + (copy ? ": copiată pe " : ": mutată pe ") + fmtY(da) + ", " + o.ti + ", " + bedName(o.loc) + ".");
}
function duplicate(a) {
  var o = copyOf(a, newId(), a.da), p = placeOn(A, Object.assign({}, o, { ti: hhmm(Math.min(mins(a.ti) + +a.dur, CLOSE)) }), a.da, N());
  if (!p) {
    alert("Nu mai este loc liber în această zi.");
    return;
  }
  o.ti = p.ti;
  o.loc = p.loc;
  if (applyAppt(o, void 0, "copie")) toast(a.cod + ": duplicată la " + o.ti + ", " + bedName(o.loc) + ".");
}
function setDone(a) {
  var o = Object.assign({}, a, { st: isDoneAppt(a) ? "programat" : "efectuat" });
  delete o.pr;
  applyAppt(o, a, isDoneAppt(a) ? "programat" : "efectuat");
}
// --- meniul de la clic dreapta și calendarul mic
var CM = null;
function closeMenus() {
  $("cm").hidden = true;
  $("cd2").hidden = true;
  CM = null;
}
function placeBox(el, x, y) {
  el.hidden = false;
  el.style.left = Math.max(4, Math.min(x, window.innerWidth - el.offsetWidth - 4)) + "px";
  el.style.top = Math.max(4, Math.min(y, window.innerHeight - el.offsetHeight - 4)) + "px";
}
function openMenu(a, x, y) {
  closeMenus();
  CM = { id: a.id };
  selId = a.id;
  render();
  var it = [["open", "Deschide"]];
  if (!isDoneAppt(a)) it.push(["move", "Mută în altă dată…"]);
  it.push(["copy", "Copiază în altă dată…"], ["dup", "Duplică în aceeași zi"], ["done", isDoneAppt(a) ? "Anulează marcajul „efectuat”" : "Marchează „efectuat”"], ["del", "Șterge"]);
  $("cm").innerHTML = it.map(function(i) {
    return '<button role="menuitem" data-c="' + i[0] + '"' + (i[0] === "del" ? ' class="dl"' : "") + ">" + i[1] + "</button>";
  }).join("");
  placeBox($("cm"), x, y);
  $("cm").querySelector("button").focus();
}
function drawPick() {
  var P = CM.pick, a = byId(CM.id), td = today();
  $("cd2").innerHTML = '<div class="nav"><button data-m="-1" aria-label="Luna anterioară">‹</button><b>' + LUNI[P.m] + " " + P.y + '</b><button data-m="1" aria-label="Luna următoare">›</button></div><div class="mg">' + DAYN.map(function(z) {
    return '<span class="dh">' + z + "</span>";
  }).join("") + monthDays(P.y, P.m).map(function(k) {
    return '<button data-k="' + k + '" class="' + (+k.slice(5, 7) - 1 !== P.m ? "o " : "") + (k === td ? "t " : "") + (a && k === a.da ? "s " : "") + (isBl(k) || holiday(k) ? "bk" : "") + '"' + (holiday(k) ? ' title="' + esc(holiday(k)) + '"' : "") + ">" + +k.slice(8) + "</button>";
  }).join("") + '</div><button data-k="' + td + '" class="tdb">Azi</button>';
}
function openPick(copy) {
  var a = byId(CM.id), r = $("cm").getBoundingClientRect(), d = a.da.split("-");
  CM.pick = { y: +d[0], m: +d[1] - 1, copy };
  $("cm").hidden = true;
  drawPick();
  placeBox($("cd2"), r.left, r.top);
}
// --- tragere și redimensionare
var DR = null, dragged = false;
function dragMove(e) {
  if (!DR) return;
  if (!DR.el.isConnected) {
    dragEnd(null);
    return;
  }
  if (!DR.on) {
    if (Math.abs(e.clientX - DR.x) + Math.abs(e.clientY - DR.y) < 5) return;
    if (isDoneAppt(DR.a)) {
      toast("Programarea este marcată „efectuat”. O puteți modifica din formular.");
      dragEnd(null);
      return;
    }
    DR.on = true;
    DR.el.classList.add("dg");
    DR.g = document.createElement("div");
    DR.g.className = "ev gh";
    document.body.classList.add("drg");
  }
  e.preventDefault();
  var box = $("sc").getBoundingClientRect();
  if (e.clientY > box.bottom - 24) $("sc").scrollTop += 12;
  else if (e.clientY < box.top + 60) $("sc").scrollTop -= 12;
  var cols = Array.prototype.slice.call($("sc").querySelectorAll(".co")), co = DR.co;
  if (!DR.rz) cols.forEach(function(c) {
    var r = c.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX < r.right) co = c;
  });
  var r = co.getBoundingClientRect(), end = LO + r.height / HH * 60, st = mins(DR.a.ti), dur = +DR.a.dur;
  if (DR.rz) dur = Math.max(15, Math.min(720, Math.min(end, snapTo(LO + (e.clientY - r.top) / HH * 60)) - st));
  else st = Math.max(LO, Math.min(end - dur, snapTo(LO + (e.clientY - DR.dy - r.top) / HH * 60)));
  var ci = +co.dataset.c, loc = ci < N() ? ci + 1 : 0;
  DR.to = { ti: hhmm(st), dur, loc };
  if (DR.g.parentNode !== co) co.appendChild(DR.g);
  DR.g.style.cssText = "top:" + (st - LO) / 60 * HH + "px;height:" + Math.max(17, dur / 60 * HH - 2) + "px;left:2px;right:3px;background:" + bedColor(loc, N());
  DR.g.innerHTML = "<b>" + esc(DR.a.cod) + '</b><div class="s2">' + hhmm(st) + "–" + hhmm(st + dur) + " · " + bedName(loc) + "</div>";
}
function dragEnd(e) {
  var d = DR;
  DR = null;
  window.removeEventListener("pointermove", dragMove);
  window.removeEventListener("pointerup", dragEnd);
  window.removeEventListener("pointercancel", dragCancel);
  document.body.classList.remove("drg");
  if (!d) return;
  if (d.g) d.g.remove();
  d.el.classList.remove("dg");
  if (!e || !d.on) return;
  dragged = true;
  setTimeout(function() {
    dragged = false;
  }, 0);
  // programarea poate fi schimbată între timp din altă fereastră
  var a = byId(d.a.id), t = d.to;
  if (!a || !t || a.ti === t.ti && +a.dur === t.dur && columnOf(a, N()) === t.loc) return;
  applyAppt(Object.assign({}, a, t), a, d.rz ? "durată" : "mutare");
}
function dragCancel() {
  dragEnd(null);
}
function closePanels() {
  $("fb").open = false;
  $("menu").hidden = true;
}
/** Așezarea paginii: stânga (luna, paturile, căutarea), calendarul, formularul și meniul în panouri. */
function boardInit() {
  document.body.classList.add("brd");
  if (!LINK) document.body.classList.add("nolk");
  $("cap").value = "3"; // la pornire 3 paturi; numărul salvat îl înlocuiește
  var mk = function(tag, id, html?) {
    var e = document.createElement(tag);
    e.id = id;
    if (html) e.innerHTML = html;
    return e;
  };
  var side = mk("aside", "side"), main = mk("main", "main"), menu = mk("div", "menu");
  menu.hidden = true;
  document.body.insertBefore(side, document.body.firstChild);
  document.body.insertBefore(main, side.nextSibling);
  document.body.appendChild(menu);
  var up = function(i) {
    return $(i).closest(".card") as HTMLElement;
  };
  var qc = up("q"), month = up("gr"), day = up("sc"), cfg = up("cap");
  side.append(month, mk("div", "bedbox", '<b>Paturi</b><div id="beds"></div><button id="bda">+ Adaugă pat</button>'), qc, $("bkn"), $("al2"), $("al"));
  var bar = mk("div", "tb", '<button id="td2">Azi</button><button id="dp" aria-label="Înapoi">‹</button><button id="dn" aria-label="Înainte">›</button><span id="tbd"></span><span class="sp"></span><span id="tbv"></span><button class="p" id="add2">+ Programare</button><button id="mnu" aria-label="Meniu" aria-expanded="false">☰</button>');
  main.append(bar, $("bn"), $("sr"), $("sc"));
  $("tbd").append($("dt"), $("gd"));
  $("tbv").append($("undo"), $("vd").parentElement);
  $("vd").textContent = "Paturi";
  day.hidden = true;
  $("lg").hidden = true;
  $("td").parentElement.hidden = true;
  // meniul
  var close = mk("button", "mnx", "×");
  close.setAttribute("aria-label", "Închide meniul");
  menu.append(close, $("prtb"), $("blk"), cfg);
  if (LINK) menu.insertBefore($("prf"), $("blk"));
  $("cap").previousElementSibling.setAttribute("hidden", "");
  $("cap").hidden = true;
  cfg.appendChild(mk("div", "wpb", '<button class="dg" id="wpo">Șterge toate datele</button>'));
  // formularul scurt: restul câmpurilor rămân în pagină, ascunse
  var fb = $("fb"), bf = mk("div", "bf"), field = function(i, label) {
    var d = document.createElement("div"), l = document.createElement("label");
    l.textContent = label;
    l.htmlFor = i;
    d.append(l, $(i));
    return d;
  }, row = function(...x) {
    var d = document.createElement("div");
    d.className = "row";
    d.append(...x);
    return d;
  };
  $("q").placeholder = "Caută pacient";
  $("cod").placeholder = "Nume și prenume";
  $("pr").placeholder = "ex. mFOLFOX6";
  $("ti").step = "300";
  bf.append(field("cod", "Pacient"), row(field("tip", "Tip"), field("lc", "Pat")), row(field("da", "Data"), field("ti", "Ora")), field("dur", "Durată (minute)"), $("db"), row(field("pr", "Protocol (opțional)"), field("cn", "Ciclul (opțional)")), field("nt", "Notițe (opțional)"), row(field("st", "Statut"), field("mo", "Motiv (opțional)")));
  var acts = $("sv").parentElement;
  acts.appendChild(mk("button", "fdl", "Șterge"));
  bf.append(acts, mk("div", "bfh"));
  Array.prototype.slice.call(fb.children).forEach(function(c) {
    if (c.tagName !== "SUMMARY") c.hidden = true;
  });
  fb.append($("pl"), bf);
  document.body.appendChild(fb);
  $("tip").onchange = function() {
    if (!eid) $("dur").value = T[$("tip").value][1];
    if (!eid && $("tip").value !== "Cură") $("lc").value = "0";
  };
  $("cod").oninput = $("da").onchange = $("ti").onchange = $("pr").onchange = null;
  $("fdl").onclick = function() {
    var a = byId(eid);
    if (a) delAppt(a);
  };
  $("cx").onclick = function() {
    $("fb").open = false;
  };
  bf.onkeydown = function(e) {
    if (e.key === "Enter" && tgt(e).tagName === "INPUT") {
      e.preventDefault();
      boardSave();
    }
  };
  // bara de sus
  $("td2").onclick = function() {
    setSel(today());
  };
  $("dp").onclick = function() {
    setSel(addD(sel, VIEW === "w" ? -7 : -1));
  };
  $("dn").onclick = function() {
    setSel(addD(sel, VIEW === "w" ? 7 : 1));
  };
  $("add2").onclick = function() {
    openForm(null, { ti: "08:00", first: true });
  };
  $("mnu").onclick = function() {
    var o = $("menu").hidden;
    closePanels();
    $("menu").hidden = !o;
    $("mnu").setAttribute("aria-expanded", String(o));
  };
  close.onclick = closePanels;
  // paturile
  $("bda").onclick = function() {
    if (N() >= 50) return;
    $("cap").value = String(N() + 1);
    save();
    render();
  };
  $("beds").onclick = function(e) {
    if (tgt(e).id !== "bdx") return;
    var n = N(), used = bedInUse(A, n, today());
    if (used) {
      alert("Patul " + n + " are " + (used === 1 ? "o programare" : used + " programări") + " de azi înainte. Mutați-le întâi.");
      return;
    }
    if (!confirm("Scoateți patul " + n + "? Programările lui trecute rămân, în coloana „Alte”.")) return;
    $("cap").value = String(n - 1);
    save();
    render();
  };
  // calendarul
  var sc = $("sc");
  sc.addEventListener("pointerdown", function(e) {
    var ev = tgt(e).closest<HTMLElement>(".ev");
    if (!ev || e.button !== 0 || VIEW === "w" || e.pointerType === "touch") return;
    var a = byId(ev.dataset.i);
    if (!a) return;
    DR = { a, el: ev, co: ev.closest(".co"), x: e.clientX, y: e.clientY, dy: e.clientY - ev.getBoundingClientRect().top, rz: tgt(e).classList.contains("rz"), on: false };
    window.addEventListener("pointermove", dragMove);
    window.addEventListener("pointerup", dragEnd);
    window.addEventListener("pointercancel", dragCancel);
  });
  sc.addEventListener("click", function(e) {
    if (dragged) e.stopImmediatePropagation();
  }, true);
  sc.addEventListener("contextmenu", function(e) {
    var ev = tgt(e).closest<HTMLElement>(".ev"), a = ev && byId(ev.dataset.i);
    if (!a) return;
    e.preventDefault();
    dragCancel();
    var r = ev.getBoundingClientRect();
    openMenu(a, e.clientX || r.left + 12, e.clientY || r.top + 12);
  });
  sc.addEventListener("keydown", function(e) {
    var ev = tgt(e).closest<HTMLElement>(".ev"), a = ev && byId(ev.dataset.i);
    if (a && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openForm(a);
    }
  });
  $("cm").onclick = function(e) {
    var b = tgt(e).closest<HTMLElement>("button"), a = CM && byId(CM.id);
    if (!b || !a) return closeMenus();
    var c = b.dataset.c;
    if (c === "move" || c === "copy") {
      openPick(c === "copy");
      return;
    }
    closeMenus();
    if (c === "open") openForm(a);
    else if (c === "dup") duplicate(a);
    else if (c === "done") setDone(a);
    else if (c === "del") delAppt(a);
  };
  $("cd2").onclick = function(e) {
    var b = tgt(e).closest<HTMLElement>("button");
    if (!b || !CM) return;
    if (b.dataset.m) {
      var t = new Date(CM.pick.y, CM.pick.m + +b.dataset.m, 1);
      CM.pick.y = t.getFullYear();
      CM.pick.m = t.getMonth();
      drawPick();
      return;
    }
    var a = byId(CM.id), copy = CM.pick.copy;
    closeMenus();
    if (a) toDay(a, b.dataset.k, copy);
  };
  document.addEventListener("pointerdown", function(e) {
    if (CM && !tgt(e).closest("#cm,#cd2")) closeMenus();
  }, true);
  document.addEventListener("keydown", function(e) {
    if (e.key !== "Escape") return;
    if (DR) dragCancel();
    else if (CM) closeMenus();
    else if (!$("wp").hidden) $("wp").hidden = true;
    else closePanels();
  });
  sc.addEventListener("scroll", function() {
    if (CM) closeMenus();
  });
  wipeInit();
}
// --- „Șterge toate datele”
/** Exportul de dinaintea ștergerii: respinge dacă fișierul nu a fost scris. */
function exportFirst() {
  if ("showSaveFilePicker" in window) return showSaveFilePicker({ suggestedName: "onco-cal-inainte-de-stergere-" + today() + ".json", types: FT }).then(function(h) {
    return window.__ocVault.sealFile(payload()).then(function(t) {
      return h.createWritable().then(function(w) {
        return w.write(t).then(function() {
          return w.close();
        });
      });
    });
  });
  $("ex").click();
  return new Promise<void>(function(res, rej) {
    setTimeout(function() {
      if (confirm("Exportul a fost descărcat? Verificați în folderul Descărcări, apoi apăsați OK ca să ștergeți datele.")) res();
      else rej(new Error("export"));
    }, 1500);
  });
}
function wipeInit() {
  var err = function(t) {
    $("wpe").textContent = t;
  }, empty = function() {
    return !A.length && !loadPatients().length && !loadSheets().length;
  }, busy = false;
  $("wpo").onclick = function() {
    var c = function(n, one, many) {
      return n === 1 ? one : n + (n === 0 || n % 100 > 0 && n % 100 < 20 ? " " : " de ") + many;
    };
    closePanels();
    $("wpt").innerHTML = "Se șterg din acest browser: <b>" + c(A.length, "o programare", "programări") + ", " + c(loadPatients().length, "un pacient", "pacienți") + ", " + c(loadSheets().length, "o fișă", "fișe") + "</b>, dozele cumulative, istoricul, copiile automate și parola. Nu se poate anula.<br><br>" + (empty() ? "" : "Întâi se salvează un export, protejat cu parola de acum: păstrați-o, împreună cu codul de recuperare.<br><br>") + "<b>Nu se șterg:</b> fișierul de date" + (FH ? " (" + esc(FH.name) + ")" : "") + ", exporturile și copiile din folderul ales. Dacă reconectați fișierul vechi, datele lui revin.";
    $("wpg").textContent = empty() ? "Șterge tot" : "Exportă și șterge tot";
    $("wpw").value = $("wpp").value = "";
    err("");
    $("wp").hidden = false;
    $("wpw").focus();
  };
  $("wpx").onclick = function() {
    if (!busy) $("wp").hidden = true;
  };
  $("wpw").oninput = $("wpp").oninput = function() {
    err("");
  };
  $("wpg").onclick = function() {
    if (busy) return;
    var V = window.__ocVault, p = $("wpp").value;
    if (nz($("wpw").value.trim()) !== "sterge") return err("Scrieți cuvântul ȘTERGE.");
    if (!V.isPassword(p)) return err("Parola nu este corectă.");
    busy = true;
    (empty() ? Promise.resolve() : exportFirst()).then(function() {
      return FQ;
    }, function() {
      throw { exp: 1 };
    }).then(function() {
      // fișierul de date și folderul rămân cum sunt: nu se scrie nimic gol în ele
      FH = null;
      DH = null;
      return V.wipe(p);
    }).catch(function(e) {
      busy = false;
      err(e && e.exp ? "Exportul nu a fost salvat, deci nu s-a șters nimic." : e && e.message || "Datele nu au putut fi șterse.");
    });
  };
}
if (BOARD) boardInit();
load();
migratePriorOnce();
setSel(today());
