// @ts-nocheck – cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Dozele cumulative (antracicline, oxaliplatină, bleomicină, mitomicină).
import { pk } from "./logic";
import { loadSheets, matchSheet, drugLimits } from "./sheets";

var ANTHRA = [
  { key: "Doxorubicin", label: "Doxorubicin\u0103", match: "doxorubicin" },
  { key: "Epirubicin", label: "Epirubicin\u0103", match: "epirubicin" },
  { key: "Daunorubicin", label: "Daunorubicin\u0103", match: "daunorubicin" },
  { key: "Idarubicin", label: "Idarubicin\u0103", match: "idarubicin" },
  { key: "Mitoxantrone", label: "Mitoxantron\u0103", match: "mitoxantron" },
  { key: "Oxaliplatin", label: "Oxaliplatin\u0103", match: "oxaliplatin" },
  { key: "Bleomycin", label: "Bleomicin\u0103", match: "bleomycin", abs: true },
  { key: "Mitomycin C", label: "Mitomicin\u0103 C", match: "mitomycin" }
];
var ANTHRA_LABEL = Object.fromEntries(ANTHRA.map((a) => [a.key, a.label]));
var LIM_KEY = "onco_programator_v1_lim";
var PRIOR_KEY = "onco_programator_v1_prior";
function anthraKey(name) {
  var _a, _b;
  const n = String(name || "").toLowerCase();
  if (/lipos|pegyl|caelyx|doxil/.test(n)) return null;
  return (_b = (_a = ANTHRA.find((a) => n.includes(a.match))) == null ? void 0 : _a.key) != null ? _b : null;
}
function effectiveLimit(key, overrides = {}) {
  if (Object.prototype.hasOwnProperty.call(overrides, key)) {
    const v = Number(overrides[key]);
    return v > 0 ? v : void 0;
  }
  const d = drugLimits[key];
  return d && (d.unit === "mg/m\xB2" || d.unit === "units") && d.maxCumulative ? d.maxCumulative : void 0;
}
function sheetAmounts(s) {
  const amounts = {};
  let noBsa = false;
  for (const d of s.drugs || []) {
    const k = anthraKey(d.name);
    if (k && d.dose > 0 && ANTHRA.find((a) => a.key === k).abs) {
      amounts[k] = (amounts[k] || 0) + d.dose;
      continue;
    }
    if (!k || !(d.dose > 0) || d.unit !== "mg") continue;
    if (!(Number(s.bsa) > 0)) {
      noBsa = true;
      continue;
    }
    amounts[k] = (amounts[k] || 0) + d.dose / Number(s.bsa);
  }
  return { amounts, noBsa };
}
var r1 = (n) => Math.round(n * 10) / 10;
var isDone = (a) => a.st === "efectuat" || a.st === "redus";
function cumulativeFor(ctx, cod, o = {}) {
  const key = pk(cod);
  let T = o.cnp;
  if (!T && o.forAppt) {
    const own = matchSheet(ctx.sheets, o.forAppt);
    if (own && !own.mismatch && own.cnp) T = own.cnp;
  }
  const cnps = /* @__PURE__ */ new Set();
  const done = {};
  const used = /* @__PURE__ */ new Set();
  let missingSheets = 0, noBsa = 0;
  for (const a of ctx.appts) {
    if (a.tip !== "Cur\u0103" || !isDone(a) || a.id === o.excludeApptId) continue;
    const nm = pk(a.cod) === key;
    const s = matchSheet(ctx.sheets, a);
    if (!nm) {
      if (!(T && s && !s.weak && s.cnp === T)) continue;
    } else {
      if (!s) {
        missingSheets++;
        continue;
      }
      if (s.cnp) cnps.add(s.cnp);
      if (T && s.cnp && s.cnp !== T) continue;
    }
    if (used.has(s.id) || o.excludeCycle && s.cycle === o.excludeCycle && (!o.excludeRegimen || s.regimenId === o.excludeRegimen)) continue;
    used.add(s.id);
    const r = sheetAmounts(s);
    if (r.noBsa) noBsa++;
    for (const [k, v] of Object.entries(r.amounts)) done[k] = (done[k] || 0) + v;
  }
  let planned = o.planned || {};
  if (!o.planned && o.forAppt && !isDone(o.forAppt)) {
    const s = matchSheet(ctx.sheets, o.forAppt);
    if (s) planned = sheetAmounts(s).amounts;
  }
  const prior = ctx.prior[key] || {};
  const rows = [];
  for (const { key: k, label, abs } of ANTHRA) {
    const d = done[k] || 0, p = prior[k] || 0, pl = planned[k] || 0;
    if (!(d > 0 || p > 0 || pl > 0)) continue;
    const total = d + p + pl, limit = effectiveLimit(k, ctx.limits);
    rows.push({ key: k, label, u: abs ? "unit\u0103\u021Bi" : "mg/m\xB2", done: r1(d), prior: r1(p), planned: r1(pl), total: r1(total), limit, pct: limit ? Math.round(total / limit * 100) : void 0, over: !!limit && total > limit });
  }
  return { rows, missingSheets: rows.length ? missingSheets : 0, noBsa: rows.length ? noBsa : 0, homonym: !T && cnps.size > 1 };
}
function describeRow(r) {
  const parts = [r.done > 0 ? r.done + " efectuat" : "", r.prior > 0 ? r.prior + " anterior" : "", r.planned > 0 ? r.planned + " planificat" : ""].filter(Boolean);
  return r.label + ": " + parts.join(" + ") + (parts.length > 1 ? " = " + r.total : "") + " " + (r.u || "mg/m\xB2") + (r.limit ? " (limita " + r.limit + ", " + r.pct + "%)" : " (f\u0103r\u0103 limit\u0103 setat\u0103)");
}
function loadCtx(storage = localStorage) {
  const parse = (k, d) => {
    try {
      const v = JSON.parse(storage.getItem(k) || "");
      return v && typeof v === "object" ? v : d;
    } catch {
      return d;
    }
  };
  const appts = parse("onco_programator_v1", []);
  return { appts: Array.isArray(appts) ? appts : [], sheets: loadSheets(storage), limits: parse(LIM_KEY, {}), prior: parse(PRIOR_KEY, {}) };
}

export { ANTHRA, ANTHRA_LABEL, LIM_KEY, PRIOR_KEY, anthraKey, effectiveLimit, sheetAmounts, r1, isDone, cumulativeFor, describeRow, loadCtx };
