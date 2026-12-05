// @ts-nocheck – cod preluat din versiunea actuală (scheduler.js), împărțit în modulele lui originale (etapa 3).
// Logica programărilor: date, locuri libere, scadențe, alerte, istoric, combinarea datelor.

var LUNI = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"];
var ZILE = ["Luni", "Mar\u021Bi", "Miercuri", "Joi", "Vineri", "S\xE2mb\u0103t\u0103", "Duminic\u0103"];
var BASE = ["Hemoleucogram\u0103", "Creatinin\u0103/uree", "ALT/AST/bilirubin\u0103", "Na/K/Ca"];
var IMUN = ["TSH", "fT3", "fT4", "Cortizol", "Glicemie"];
var ALL = BASE.concat(IMUN, ["Ecocardiografie/FEVS", "Mg/K/PO4", "INR/albumin\u0103", "CEA", "CA 125", "CA 19-9", "CA 15-3", "PSA", "AFP", "\u03B2-hCG", "LDH"]);
var TR = {
  "Chimioterapie": BASE,
  "Imunoterapie": BASE.concat(IMUN),
  "Terapie \u021Bintit\u0103": BASE,
  "Anti-HER2": BASE.concat(["Ecocardiografie/FEVS"]),
  "Hormonoterapie": BASE,
  "Alt tratament": BASE
};
var p2 = (n) => (n < 10 ? "0" : "") + n;
var iso = (Y, M, D) => Y + "-" + p2(M + 1) + "-" + p2(D);
var todayIso = (now = /* @__PURE__ */ new Date()) => iso(now.getFullYear(), now.getMonth(), now.getDate());
var daysFrom = (k, today2) => Math.round((+/* @__PURE__ */ new Date(k + "T00:00:00") - +/* @__PURE__ */ new Date(today2 + "T00:00:00")) / 864e5);
var addD = (k, n) => {
  const d = /* @__PURE__ */ new Date(k + "T00:00:00");
  d.setDate(d.getDate() + n);
  return iso(d.getFullYear(), d.getMonth(), d.getDate());
};
var fmt = (d) => {
  const a = d.split("-");
  return a[2] + "." + a[1];
};
var fmtY = (d) => {
  const a = d.split("-");
  return a[2] + "." + a[1] + "." + a[0];
};
var mins = (t) => {
  const a = t.split(":");
  return +a[0] * 60 + +a[1];
};
var endT = (a) => {
  const e = mins(a.ti) + (+a.dur || 0);
  return p2(Math.floor(e / 60) % 24) + ":" + p2(e % 60);
};
var esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
var nz = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
var pk = (c) => nz(String(c || "").trim().replace(/\s+/g, " "));
var isProposed = (a) => a.pr === true && a.st === "programat";
var act = (a) => a.st !== "anulat" && a.st !== "amanat";
var byDateTime = (a, b) => a.da + a.ti < b.da + b.ti ? -1 : a.da + a.ti > b.da + b.ti ? 1 : 0;
var overlaps = (o, a) => {
  const s = mins(o.ti), e = s + (+o.dur || 0);
  return a.id !== o.id && a.da === o.da && act(a) && mins(a.ti) < e && mins(a.ti) + +a.dur > s;
};
var bedFree = (all, o, b) => !all.some((a) => a.tip === "Cur\u0103" && +a.loc === b && overlaps(o, a));
function laneLayout(list) {
  const ends = [], rows = [];
  list.slice().sort((a, b) => mins(a.ti) - mins(b.ti)).forEach((a) => {
    const st = mins(a.ti);
    let k = 0;
    while (ends[k] > st) k++;
    ends[k] = st + +a.dur;
    rows.push([a, k]);
  });
  return { rows, lanes: ends.length };
}
var isFinal = (a) => !!a.fin || +a.cyn > 0 && +a.cn > 0 && +a.cn >= +a.cyn;
function dueList(A2, t) {
  const out = [], m2 = {};
  A2.forEach((a) => {
    const k = pk(a.cod);
    (m2[k] = m2[k] || []).push(a);
  });
  Object.keys(m2).forEach((k0) => {
    const L = m2[k0].slice().sort(byDateTime), c = L[L.length - 1].cod;
    L.filter(isProposed).forEach((a) => out.push({ t: "cf", c, i: a.id, d: a.da, x: "ciclul " + (a.cn || "?") + " propus din calculator pentru " + fmtY(a.da) + " \u2013 de confirmat", r: false }));
    const conf = L.filter((a) => a.st === "programat" && a.da < t && !a.pr);
    conf.forEach((a) => out.push({ t: "cf", c, i: a.id, d: a.da, x: "programare neconfirmat\u0103 (" + a.tip + " din " + fmtY(a.da) + ") \u2013 marcheaz\u0103 efectuat, am\xE2nat sau anulat", r: 1 }));
    const cu = L.filter((a) => a.tip === "Cur\u0103" && a.st !== "anulat");
    const hasConf = conf.some((a) => a.tip === "Cur\u0103");
    if (cu.length && !hasConf) {
      const last = cu[cu.length - 1];
      const done = cu.filter((a) => a.st === "efectuat" || a.st === "redus").pop();
      const am = cu.filter((a) => a.st === "amanat").pop();
      const fut = cu.some((a) => a.st === "programat" && a.da >= t);
      if (!fut && !isFinal(last) && !(done && isFinal(done))) {
        if (am && (!done || am.da >= done.da)) out.push({ t: "cu", c, i: am.id, d: t, x: "cur\u0103 am\xE2nat\u0103 din " + fmtY(am.da) + " \u2013 de reprogramat", r: 1 });
        else if (done) {
          const due = addD(done.da, done.iv || 21);
          if (t >= addD(due, -7)) out.push({ t: "cu", c, i: done.id, d: due, x: "urm\u0103toarea cur\u0103 de programat (scadent\u0103 " + fmtY(due) + ")", r: t > due });
        }
      }
    }
    const im = L.filter((a) => a.tip === "Imagistic\u0103" && a.st !== "anulat" && a.st !== "amanat");
    const bi = im.filter((a) => a.st === "efectuat").pop();
    if (bi && bi.rv) {
      const fi = im.some((a) => a.st === "programat" && a.da >= t), di = addD(bi.da, bi.rv * 7);
      if (!fi && t >= addD(di, -14)) out.push({ t: "im", c, i: bi.id, d: di, x: "reevaluare imagistic\u0103 de programat (scadent\u0103 " + fmtY(di) + ")", r: t > di });
    }
    if (!im.length) {
      const fd = L.filter((a) => a.tip === "Cur\u0103" && (a.st === "efectuat" || a.st === "redus")).sort(byDateTime)[0];
      if (fd) {
        const d0 = addD(fd.da, 56);
        if (t >= d0) out.push({ t: "im0", c, i: fd.id, d: d0, x: "nicio imagistic\u0103 \xEEnregistrat\u0103 (prima cur\u0103 efectuat\u0103: " + fmtY(fd.da) + ")", r: t > addD(fd.da, 84) });
      }
    }
  });
  return out.sort((a, b) => a.d < b.d ? -1 : 1);
}
var analysisAlerts = (A2, today2) => A2.filter((a) => a.st === "programat" && a.an && a.an.some((x) => !x.d) && daysFrom(a.da, today2) <= 3).sort((a, b) => a.da < b.da ? -1 : 1);
var blockAt = (blocks, k) => blocks.filter((r) => k >= r.a && k <= r.b)[0];
var isWeekend = (k) => {
  const d = (/* @__PURE__ */ new Date(k + "T00:00:00")).getDay();
  return d === 0 || d === 6;
};
function weekDays(k) {
  const d = /* @__PURE__ */ new Date(k + "T00:00:00");
  const mon = addD(k, -((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addD(mon, i));
}
function findSlot(all, q) {
  var _a, _b, _c, _d;
  const open = (_a = q.openMin) != null ? _a : 7 * 60, close = (_b = q.closeMin) != null ? _b : 18 * 60, max = (_c = q.maxShift) != null ? _c : 14;
  const pref = mins(q.ti);
  const times = [];
  for (let t = open; t + q.dur <= close; t += 30) times.push(t);
  if (!times.includes(pref) && pref + q.dur <= 1440) times.push(pref);
  times.sort((a, b) => Math.abs(a - pref) - Math.abs(b - pref) || a - b);
  const hhmm = (m2) => p2(Math.floor(m2 / 60)) + ":" + p2(m2 % 60);
  for (let shift = 0; shift <= max; shift++) {
    const da = addD(q.target, shift);
    if (((_d = q.skipWeekends) != null ? _d : true) && isWeekend(da)) continue;
    if (q.blocks && blockAt(q.blocks, da)) continue;
    for (const t of times) {
      const probe = { id: "__probe", cod: q.cod, tip: "Cur\u0103", dur: q.dur, da, ti: hhmm(t), nt: "", st: "programat", mo: "", loc: 0, trat: "", prot: "", cn: 0, an: [] };
      if (all.some((a) => pk(a.cod) === pk(q.cod) && overlaps(probe, a))) continue;
      for (let b = 1; b <= q.beds; b++) if (bedFree(all, probe, b)) return { da, ti: probe.ti, loc: b, shift };
    }
  }
  return null;
}
var nextTarget = (done) => addD(done.da, done.iv || 21);
function planSeries(all, last, total, o) {
  const work = all.slice();
  const out = [];
  let prev = last;
  for (let cn = (last.cn || 0) + 1; cn <= total; cn++) {
    const slot = findSlot(work, { target: nextTarget(prev), ti: last.ti, dur: last.dur, cod: last.cod, beds: o.beds, blocks: o.blocks, skipWeekends: o.skipWeekends });
    if (!slot) {
      out.push({ cn, appt: null, slot: null });
      break;
    }
    const appt = { ...last, id: o.newId(), da: slot.da, ti: slot.ti, loc: slot.loc, cn, st: "programat", mo: "", tox: void 0, cln: "", an: (last.an || []).map((x) => ({ n: x.n, d: false })), fin: cn === total };
    out.push({ cn, appt, slot });
    work.push(appt);
    prev = appt;
  }
  return out;
}
var addHistory = (log, e, max = 1e3) => log.concat(e).slice(-max);
var historyFor = (log, id) => log.filter((e) => e.id === id);
var FIELDS = [["cod", "pacient"], ["tip", "tip"], ["da", "data"], ["ti", "ora"], ["dur", "durata"], ["st", "status"], ["loc", "patul"], ["prot", "protocol"], ["cn", "ciclul"], ["mo", "motiv"]];
function describeChange(a, b) {
  const show = (k, v) => k === "da" ? fmt(String(v)) : String(v != null ? v : "") || "\u2013";
  const out = FIELDS.filter(([k]) => {
    var _a, _b;
    return String((_a = a[k]) != null ? _a : "") !== String((_b = b[k]) != null ? _b : "");
  }).map(([k, lbl]) => lbl + " " + show(k, a[k]) + "\u2192" + show(k, b[k]));
  if (toxSummary(a.tox) !== toxSummary(b.tox)) out.push("toxicitate " + (toxSummary(a.tox) || "\u2013") + "\u2192" + (toxSummary(b.tox) || "\u2013"));
  if ((a.cln || "") !== (b.cln || "")) out.push("not\u0103 clinic\u0103 modificat\u0103");
  return out.join("; ");
}
var pushUndo = (stack, it, max = 20) => stack.concat(it).slice(-max);
function backupStatus(lastTs, now, count, maxDays = 7) {
  if (!count) return { due: false, never: !lastTs, days: null };
  if (!lastTs) return { due: true, never: true, days: null };
  const days = Math.floor((now - lastTs) / 864e5);
  return { due: days >= maxDays, never: false, days };
}
var dayAppts = (A2, k) => A2.filter((a) => a.da === k && act(a)).sort((a, b) => mins(a.ti) - mins(b.ti));
var STATUSES = ["programat", "efectuat", "redus", "amanat", "anulat"];
var RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
var RE_TIME = /^\d{1,2}:\d{2}$/;
function normalizeAppts(raw) {
  var _a, _b, _c, _d, _e, _f;
  const list = Array.isArray(raw) ? raw : [];
  const seen = /* @__PURE__ */ new Set();
  const ok = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const a = r;
    if (typeof a.da !== "string" || !RE_DATE.test(a.da) || typeof a.ti !== "string" || !RE_TIME.test(a.ti)) continue;
    let id = String((_a = a.id) != null ? _a : "").replace(/[^\w.-]/g, "");
    if (!id || seen.has(id)) id = "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    seen.add(id);
    ok.push({
      ...a,
      id,
      cod: String((_b = a.cod) != null ? _b : ""),
      tip: ["Cur\u0103", "Consulta\u021Bie", "Imagistic\u0103", "Analize"].indexOf(String(a.tip)) > -1 ? String(a.tip) : "Consulta\u021Bie",
      dur: +a.dur > 0 ? +a.dur : 30,
      da: a.da,
      ti: a.ti.length === 4 ? "0" + a.ti : a.ti,
      nt: String((_c = a.nt) != null ? _c : ""),
      st: STATUSES.includes(String(a.st)) ? String(a.st) : "programat",
      mo: String((_d = a.mo) != null ? _d : ""),
      loc: +a.loc || 0,
      trat: Object.prototype.hasOwnProperty.call(TR, String(a.trat)) ? String(a.trat) : "",
      prot: String((_f = a.prot) != null ? _f : ""),
      cn: +a.cn || 0,
      cyn: +a.cyn > 0 ? Math.floor(+a.cyn) : 0,
      iv: +a.iv > 0 ? Math.floor(+a.iv) : void 0,
      rv: a.rv == null || a.rv === "" || !(+a.rv >= 0) ? void 0 : Math.floor(+a.rv),
      fin: !!a.fin,
      tox: cleanTox(a.tox),
      cln: typeof a.cln === "string" ? a.cln : "",
      pr: a.pr === true ? true : void 0,
      an: Array.isArray(a.an) ? a.an.filter((x) => x && typeof x.n === "string").map((x) => ({ n: x.n, d: !!x.d })) : []
    });
  }
  return { ok, skipped: list.length - ok.length };
}
var TOX = [
  ["nausea", "Grea\u021B\u0103"],
  ["vomit", "V\u0103rs\u0103turi"],
  ["diarrhea", "Diaree"],
  ["mucositis", "Mucozit\u0103"],
  ["neuropathy", "Neuropatie periferic\u0103"],
  ["neutropenia", "Neutropenie"],
  ["thrombocytopenia", "Trombocitopenie"],
  ["anemia", "Anemie"],
  ["fever", "Febr\u0103 / infec\u021Bie"],
  ["fatigue", "Astenie"],
  ["hfs", "Sindrom m\xE2n\u0103-picior"],
  ["rash", "Erup\u021Bie cutanat\u0103"],
  ["alopecia", "Alopecie"]
];
var TOX_LABEL = Object.fromEntries(TOX);
function cleanTox(t) {
  if (!t || typeof t !== "object") return void 0;
  const out = {};
  for (const [k] of TOX) {
    const g = Math.round(Number(t[k]));
    if (g >= 1 && g <= 4) out[k] = g;
  }
  return Object.keys(out).length ? out : void 0;
}
function toxSummary(t) {
  const c = cleanTox(t);
  if (!c) return "";
  return TOX.filter(([k]) => c[k]).sort((a, b) => c[b[0]] - c[a[0]]).map(([k, l]) => l + " gr. " + c[k]).join(", ");
}
var maxTox = (t) => Math.max(0, ...Object.values(cleanTox(t) || {}));
function prevWithTox(all, cod, da, ti = "00:00", skipId) {
  const key = pk(cod);
  if (!key) return null;
  const c = all.filter((a) => a.id !== skipId && pk(a.cod) === key && a.st !== "anulat" && a.da + a.ti < da + ti && (toxSummary(a.tox) || (a.cln || "").trim()));
  return c.sort(byDateTime).pop() || null;
}
var stable = (a) => JSON.stringify(Object.fromEntries(Object.entries(a).sort(([x], [y2]) => x.localeCompare(y2))));
function sameAppts(a, b) {
  if (a.length !== b.length) return false;
  const m2 = new Map(a.map((x) => [x.id, stable(x)]));
  return b.every((x) => m2.get(x.id) === stable(x));
}
function compareAppts(local, incoming) {
  const l = new Map(local.map((x) => [x.id, stable(x)])), i = new Map(incoming.map((x) => [x.id, stable(x)]));
  let onlyLocal = 0, onlyIncoming = 0, different = 0, same = 0;
  l.forEach((v, k) => {
    if (!i.has(k)) onlyLocal++;
    else if (i.get(k) === v) same++;
    else different++;
  });
  i.forEach((_, k) => {
    if (!l.has(k)) onlyIncoming++;
  });
  return { onlyLocal, onlyIncoming, different, same };
}
function mergeAppts(local, incoming, prefer = "incoming", dead = {}) {
  const out = /* @__PURE__ */ new Map();
  (prefer === "incoming" ? local : incoming).forEach((a) => out.set(a.id, a));
  (prefer === "incoming" ? incoming : local).forEach((a) => {
    const cur = out.get(a.id);
    if (!cur || (+a.upd || 0) >= (+cur.upd || 0)) out.set(a.id, a);
  });
  return [...out.values()].filter((a) => !(dead[a.id] && dead[a.id] >= (+a.upd || 0))).sort(byDateTime);
}
function mergeHistory(a, b, max = 1e3) {
  const seen = /* @__PURE__ */ new Set(), out = [];
  [...a, ...b].forEach((e) => {
    const k = JSON.stringify(e);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(e);
    }
  });
  return out.sort((x, y2) => (x.t || 0) - (y2.t || 0)).slice(-max);
}

export { LUNI, ZILE, BASE, IMUN, ALL, TR, p2, iso, todayIso, daysFrom, addD, fmt, fmtY, mins, endT, esc, nz, pk, isProposed, act, byDateTime, overlaps, bedFree, laneLayout, isFinal, dueList, analysisAlerts, blockAt, isWeekend, weekDays, findSlot, nextTarget, planSeries, addHistory, historyFor, FIELDS, describeChange, pushUndo, backupStatus, dayAppts, STATUSES, RE_DATE, RE_TIME, normalizeAppts, TOX, TOX_LABEL, cleanTox, toxSummary, maxTox, prevWithTox, stable, sameAppts, compareAppts, mergeAppts, mergeHistory };
