(() => {
  // src/scheduler/logic.ts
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

  // src/scheduler/patients.ts
  var PATIENTS_KEY = "onco_patients_v1";
  function loadPatients(storage = localStorage) {
    try {
      const v = JSON.parse(storage.getItem(PATIENTS_KEY) || "[]");
      return Array.isArray(v) ? v.filter((x) => !!x && typeof x === "object" && typeof x.id === "string" && !!x.id) : [];
    } catch {
      return [];
    }
  }
  function savePatients(list, storage = localStorage, max = 2e3) {
    storage.setItem(PATIENTS_KEY, JSON.stringify(list.slice().sort((a, b) => a.savedAt - b.savedAt).slice(-max)));
  }
  function mergePatients(local, incoming) {
    const out = /* @__PURE__ */ new Map();
    local.forEach((p) => out.set(p.id, p));
    (Array.isArray(incoming) ? incoming : []).forEach((p) => {
      if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id) return;
      const cur = out.get(p.id);
      if (!cur || (Number(p.savedAt) || 0) > (Number(cur.savedAt) || 0)) out.set(p.id, p);
    });
    return [...out.values()];
  }

  // src/scheduler/sheets.ts
  var SHEETS_KEY = "onco_sheets_v1";
  function loadSheets(storage = localStorage) {
    try {
      const v = JSON.parse(storage.getItem(SHEETS_KEY) || "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  function matchSheet(sheets, a) {
    const latest = (l) => l.slice().sort((x, y2) => y2.savedAt - x.savedAt)[0] || null;
    const byAppt = latest(sheets.filter((s) => s.apptId === a.id));
    if (byAppt) return pk(byAppt.fullName).split(" ").sort().join(" ") === pk(a.cod).split(" ").sort().join(" ") || String(a.cod || "").replace(/\D/g, "") === String(byAppt.cnp || "") ? byAppt : Object.assign({}, byAppt, { mismatch: true });
    if (!a.cn) return null;
    const s = latest(sheets.filter((s) => pk(s.fullName) === pk(a.cod) && s.cycle === a.cn && (a.pid ? s.regimenId === a.pid : !!a.prot && pk(s.regimenName) === pk(a.prot))));
    return s ? Object.assign({}, s, { weak: true }) : null;
  }
  function pruneSheets(days, storage = localStorage, now = Date.now()) {
    const keep = days > 0 ? loadSheets(storage).filter((s) => now - s.savedAt < days * 864e5) : [];
    storage.setItem(SHEETS_KEY, JSON.stringify(keep));
    return keep.length;
  }
  function pharmacyRows(A2, sheets, day) {
    return A2.filter((a) => a.da === day && a.tip === "Cur\u0103" && a.st !== "anulat" && a.st !== "amanat" && !isProposed(a)).sort((a, b) => a.ti.localeCompare(b.ti)).map((appt) => ({ appt, sheet: matchSheet(sheets, appt) }));
  }
  function saveSheets(list, storage = localStorage, max = 500) {
    storage.setItem(SHEETS_KEY, JSON.stringify(list.slice().sort((a, b) => a.savedAt - b.savedAt).slice(-max)));
  }
  function mergeSheets(local, incoming) {
    const out = /* @__PURE__ */ new Map();
    local.forEach((s) => out.set(s.id, s));
    (Array.isArray(incoming) ? incoming : []).forEach((s) => {
      if (!s || typeof s !== "object" || !s.id || !Array.isArray(s.drugs) || !(Number(s.cycle) > 0)) return;
      s = Object.assign({}, s, { id: String(s.id), cycle: Math.floor(Number(s.cycle)), premeds: Array.isArray(s.premeds) ? s.premeds.map(String) : [] });
      const cur = out.get(s.id);
      if (!cur || (Number(s.savedAt) || 0) > (Number(cur.savedAt) || 0)) out.set(s.id, s);
    });
    return [...out.values()];
  }

  // src/data/drugLimits.ts
  var drugLimits = {
    // Anthracyclines
    "Doxorubicin": {
      maxPerCycle: 75,
      maxCumulative: 550,
      unit: "mg/m\xB2",
      warnings: "Monitor LVEF, cardiotoxicity risk. Lifetime cumulative dose limit."
    },
    "Epirubicin": {
      maxPerCycle: 120,
      maxCumulative: 900,
      unit: "mg/m\xB2",
      warnings: "Monitor LVEF, cardiotoxicity risk. Consider dose reduction if prior anthracyclines."
    },
    "Daunorubicin": {
      maxPerCycle: 60,
      maxCumulative: 400,
      unit: "mg/m\xB2",
      warnings: "Monitor LVEF, cardiotoxicity risk."
    },
    // Platinum compounds
    "Cisplatin": {
      maxPerCycle: 100,
      unit: "mg/m\xB2",
      warnings: "Monitor renal function, hearing, neuropathy. Pre/post-hydration required.",
      renalAdjustment: {
        crclThreshold: 60,
        adjustment: "Reduce dose by 50% if CrCl 30-60 mL/min, avoid if <30 mL/min"
      }
    },
    "Carboplatin": {
      maxPerCycle: 7,
      unit: "AUC",
      gfrCap: 125,
      warnings: "Use Calvert formula: dose = AUC \xD7 (GFR + 25). Cap GFR at 125 mL/min."
    },
    "Oxaliplatin": {
      maxPerCycle: 130,
      maxCumulative: 850,
      unit: "mg/m\xB2",
      warnings: "Monitor peripheral neuropathy. Use only Glucose 5% (D5W) for dilution."
    },
    // Taxanes
    "Paclitaxel": {
      maxPerCycle: {
        weekly: 80,
        q3w: 175,
        q14d: 80
      },
      unit: "mg/m\xB2",
      maxConcentration: 1.2,
      concentrationUnit: "mg/mL",
      warnings: "Premedication required. Monitor neuropathy, hypersensitivity reactions."
    },
    "Docetaxel": {
      maxPerCycle: 100,
      unit: "mg/m\xB2",
      warnings: "Premedication with dexamethasone required. Monitor fluid retention, neuropathy."
    },
    "nab-Paclitaxel": {
      maxPerCycle: {
        weekly: 125,
        q3w: 260
      },
      unit: "mg/m\xB2",
      warnings: "Monitor neuropathy. No premedication typically required."
    },
    "Cabazitaxel": {
      maxPerCycle: 25,
      unit: "mg/m\xB2",
      warnings: "Premedication required. Monitor neutropenia, neuropathy."
    },
    // Antimetabolites
    "5-Fluorouracil": {
      maxPerCycle: {
        bolus: 600,
        continuous: 2600
      },
      unit: "mg/m\xB2",
      warnings: "DPD testing recommended. Monitor mucositis, hand-foot syndrome."
    },
    "Capecitabine": {
      maxPerCycle: 2500,
      unit: "mg/m\xB2/day",
      warnings: "Monitor hand-foot syndrome, diarrhea. Take with food.",
      renalAdjustment: {
        crclThreshold: 50,
        adjustment: "Reduce dose by 25% if CrCl 30-50 mL/min"
      }
    },
    "Gemcitabine": {
      // Dozele uzuale (1000 și 1250 mg/m²) depind de schemă; limita este valoarea maximă acceptată.
      maxPerCycle: 1250,
      unit: "mg/m\xB2",
      warnings: "Monitor pulmonary toxicity, hemolytic uremic syndrome."
    },
    "Pemetrexed": {
      maxPerCycle: 500,
      unit: "mg/m\xB2",
      warnings: "Folic acid and B12 supplementation required. Monitor renal function.",
      renalAdjustment: {
        crclThreshold: 45,
        adjustment: "Contraindicated if CrCl <45 mL/min"
      }
    },
    "Methotrexate": {
      maxPerCycle: {
        low: 100,
        intermediate: 1e3,
        high: 8e3
      },
      unit: "mg/m\xB2",
      warnings: "Leucovorin rescue required for high doses. Monitor renal function, mucositis."
    },
    // Topoisomerase inhibitors
    "Irinotecan": {
      // 180 mg/m² (q2w) sau 350 mg/m² (q3w), în funcție de schemă; limita este valoarea maximă acceptată.
      maxPerCycle: 350,
      unit: "mg/m\xB2",
      warnings: "UGT1A1*28 testing recommended. Atropine premedication for cholinergic symptoms."
    },
    "Liposomal Irinotecan": {
      maxPerCycle: 70,
      unit: "mg/m\xB2",
      warnings: "Monitor for delayed diarrhea. Premedication with corticosteroids."
    },
    "Topotecan": {
      maxPerCycle: {
        iv: 4,
        po: 2.3
      },
      unit: "mg/m\xB2",
      warnings: "Monitor myelosuppression.",
      renalAdjustment: {
        crclThreshold: 60,
        adjustment: "Reduce dose by 25% if CrCl 40-60 mL/min"
      }
    },
    "Etoposide": {
      maxPerCycle: 500,
      unit: "mg/m\xB2",
      warnings: "Monitor for secondary leukemia with prolonged use."
    },
    // Alkylating agents
    "Cyclophosphamide": {
      maxPerCycle: {
        low: 600,
        high: 4e3
      },
      unit: "mg/m\xB2",
      warnings: "Monitor for hemorrhagic cystitis. Mesna may be required for high doses."
    },
    "Ifosfamide": {
      maxPerCycle: 5e3,
      unit: "mg/m\xB2",
      warnings: "Mesna required. Monitor renal function, CNS toxicity."
    },
    // Immunotherapy (minimal limits, mainly for reference)
    "Pembrolizumab": {
      // 200 mg (q3w) sau 400 mg (q6w), în funcție de schemă; limita este valoarea maximă acceptată.
      maxPerCycle: 400,
      unit: "mg",
      warnings: "Monitor for immune-related adverse events (irAEs)."
    },
    "Nivolumab": {
      maxPerCycle: 480,
      unit: "mg",
      warnings: "Monitor for immune-related adverse events (irAEs)."
    },
    "Atezolizumab": {
      maxPerCycle: 1200,
      unit: "mg",
      warnings: "Monitor for immune-related adverse events (irAEs)."
    },
    "Durvalumab": {
      maxPerCycle: 1500,
      unit: "mg",
      warnings: "Monitor for immune-related adverse events (irAEs)."
    },
    // Targeted therapy
    "Bevacizumab": {
      maxPerCycle: 15,
      unit: "mg/kg",
      warnings: "Monitor for bleeding, thrombosis, hypertension, proteinuria."
    },
    "Cetuximab": {
      maxPerCycle: {
        loading: 400,
        maintenance: 250
      },
      unit: "mg/m\xB2",
      warnings: "Monitor for infusion reactions, skin toxicity. KRAS testing required."
    },
    "Trastuzumab": {
      maxPerCycle: {
        loading: 8,
        maintenance: 6
      },
      unit: "mg/kg",
      warnings: "Monitor LVEF. HER2 testing required."
    },
    // Other agents
    "Bleomycin": {
      maxPerCycle: 30,
      maxCumulative: 400,
      unit: "units",
      warnings: "Monitor for pulmonary fibrosis. Lifetime cumulative dose limit."
    },
    "Mitomycin C": {
      maxPerCycle: 20,
      maxCumulative: 60,
      unit: "mg/m\xB2",
      warnings: "Monitor for hemolytic uremic syndrome, pulmonary toxicity."
    },
    "Vinblastine": {
      maxPerCycle: 6,
      unit: "mg/m\xB2",
      warnings: "Monitor for neuropathy, myelosuppression."
    },
    "Vincristine": {
      maxPerCycle: 2,
      unit: "mg",
      warnings: "Dose cap at 2 mg regardless of BSA. Monitor for neuropathy."
    },
    "Vinorelbine": {
      maxPerCycle: 30,
      unit: "mg/m\xB2",
      warnings: "Monitor for neuropathy, injection site reactions."
    }
  };

  // src/scheduler/cumulative.ts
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

  // src/scheduler/main.ts
  var KEY = "onco_programator_v1";
  var CK = "onco_programator_cap";
  function today() {
    return todayIso();
  }
  var HL = [];
  try {
    HL = JSON.parse(localStorage.getItem(KEY + "_hist") || "[]");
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
  function snapPush(label) {
    UD = pushUndo(UD, { label, snap: JSON.stringify({ A, B: BL }) });
  }
  function undoLast() {
    var it = UD[UD.length - 1];
    if (!it) return;
    UD = UD.slice(0, -1);
    var d = JSON.parse(it.snap);
    A = d.A;
    BL = d.B;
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
  var CAT = window.__CAT__ || [];
  function $(i) {
    return document.getElementById(i);
  }
  var CATL = {};
  CAT.forEach(function(r) {
    CATL[r.l] = r;
  });
  var T = { "Cur\u0103": ["var(--ac)", 120], "Consulta\u021Bie": ["var(--gn)", 30], "Imagistic\u0103": ["var(--am)", 45], "Analize": ["var(--sl)", 15] };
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
    return a.tip === "Cur\u0103" ? TC[a.trat] || TC["Alt tratament"] : TC[a.tip] || TC["Analize"];
  }
  function N() {
    return Math.max(1, +$("cap").value || 4);
  }
  function load() {
    try {
      A = normalizeAppts(JSON.parse(localStorage.getItem(KEY) || "[]")).ok;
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
      m[x.id] = Math.max(m[x.id] || 0, +x.t || 0);
    });
    return m;
  }
  function addDead(list) {
    var m = deadMap();
    (Array.isArray(list) ? list : []).forEach(function(x) {
      if (x && typeof x.id === "string" && +x.t > (m[x.id] || 0)) {
        DL.push({ id: x.id.replace(/[^\w.-]/g, ""), t: +x.t });
        m[x.id] = +x.t;
      }
    });
    saveDL();
  }
  var BASE = {};
  function baseline() {
    BASE = {};
    A.forEach(function(a) {
      BASE[a.id] = stable(a);
    });
  }
  function stamp() {
    var now = Date.now(), seen = {}, changed = false;
    A.forEach(function(a) {
      seen[a.id] = 1;
      if (BASE[a.id] === void 0 || BASE[a.id] !== stable(a)) a.upd = now;
    });
    Object.keys(BASE).forEach(function(id) {
      if (!seen[id]) {
        DL.push({ id, t: now });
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
    return '<div class="card' + (!act(a) ? " x" : "") + '" style="margin:6px 0 0"><div class="top"><b>' + a.ti + "\u2013" + endT(a) + " \xB7 " + esc(a.cod) + " \xB7 " + a.dur + ' min</b><span class="pill" style="color:' + c + '">' + esc(a.tip) + '</span></div><div class="mu">' + stx + (a.trat ? " \xB7 " + esc(a.trat) : "") + (a.prot ? " \xB7 " + esc(a.prot) : "") + (a.cn ? " \xB7 ciclul " + a.cn + (a.cyn ? " din " + a.cyn : "") : "") + (a.mo ? " \xB7 " + esc(a.mo) : "") + (a.nt ? " \xB7 " + esc(a.nt) : "") + "</div>" + sheetLine(a) + cumLine(a) + toxLine(a) + an + '<div class="bar">' + (isProposed(a) ? '<button class="p" data-a="cfm" data-i="' + a.id + '">Confirm\u0103 programarea</button>' : "") + '<button data-a="ok" data-i="' + a.id + '">Efectuat</button><button data-a="no" data-i="' + a.id + '">Anulat</button>' + (a.pid ? '<button data-a="calc" data-i="' + a.id + '">Calculator</button>' : "") + (a.tip === "Cur\u0103" && act(a) ? '<button data-a="nx" data-i="' + a.id + '">Propune urm\u0103toarea</button><button data-a="se" data-i="' + a.id + '">Toate ciclurile</button>' : "") + '<button data-a="cp" data-i="' + a.id + '">Copiaz\u0103</button><button data-a="ed" data-i="' + a.id + '">Editeaz\u0103</button><button data-a="dl" data-i="' + a.id + '">\u0218terge</button></div>' + histBox(a) + "</div>";
  }
  function sheetLine(a) {
    if (a.tip !== "Cur\u0103") return "";
    var sh = matchSheet(loadSheets(), a);
    return '<div class="mu">' + (sh ? "Fi\u0219\u0103 salvat\u0103: " + esc(sh.regimenName) + ", ciclul " + esc(sh.cycle) + (sh.weak ? ", asociat\u0103 dup\u0103 nume \u2013 verific\u0103 pacientul" : "") + (sh.mismatch ? " \u2013 <b>\u26A0 pe numele \u201E" + esc(sh.fullName) + "\u201D</b>" : "") + " (" + fmtTs(sh.savedAt) + ")" : "Fi\u0219\u0103 nesalvat\u0103 \u2013 deschide calculatorul pentru a o genera") + "</div>";
  }
  function histBox(a) {
    var L = historyFor(HL, a.id);
    if (!L.length) return "";
    return '<details class="hs"><summary>Istoric (' + L.length + ")</summary>" + L.slice().reverse().map(function(e) {
      return "<div>" + fmtTs(e.t) + " \xB7 " + esc(e.a) + "</div>";
    }).join("") + "</details>";
  }
  function render() {
    try {
      renderMore();
    } catch (e) {
    }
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
    LO = lo;
    var tot = (hi - lo) / 60 * H, cols = [];
    for (var b = 1; b <= n; b++) cols.push({ t: "Pat " + b, L: D.filter(function(a) {
      return a.tip === "Cur\u0103" && +a.loc === b;
    }) });
    cols.push({ t: "Alte", L: D.filter(function(a) {
      return a.tip !== "Cur\u0103" || !(+a.loc >= 1 && +a.loc <= n);
    }) });
    var g = '<div class="scg" style="grid-template-columns:36px repeat(' + cols.length + ',minmax(86px,1fr))"><div></div>';
    cols.forEach(function(c) {
      var occ = c.L.filter(function(a) {
        return act(a);
      }).reduce(function(t, a) {
        return t + +a.dur;
      }, 0);
      g += '<div class="ch">' + c.t + '<div class="cnt">' + (occ ? Math.round(occ / 6) / 10 + " h" : "liber") + "</div></div>";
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
        var a = x[0], top = (mins(a.ti) - lo) / 60 * H, ht = Math.max(18, +a.dur / 60 * H - 2), pen = a.st === "programat" && a.an && a.an.some(function(q) {
          return !q.d;
        });
        g += '<div class="ev' + (a.id === selId ? " sl" : "") + (!act(a) ? " cx" : "") + (isProposed(a) ? " pr" : "") + '" data-i="' + a.id + '" style="top:' + top + "px;height:" + ht + "px;left:calc(" + x[1] * w + "% + 1px);width:calc(" + w + "% - 3px);background:" + bgc(a) + '"><b>' + a.ti + "</b> " + esc(a.cod) + (pen ? " \u26A0" : "") + (isProposed(a) ? " (?)" : "") + (a.st === "efectuat" ? " \u2713" : a.st === "redus" ? " \u2713\u2193" : a.st === "amanat" ? " \u23F8" : "") + (ht >= 40 ? '<div class="s2">' + esc(a.tip === "Cur\u0103" ? a.prot || a.trat : a.tip) + (a.cn ? " \xB7 C" + a.cn + (a.cyn ? "/" + a.cyn : "") : "") + " \xB7 " + a.dur + " min</div>" : "") + "</div>";
      });
      if (sel === td && nowM >= lo && nowM < hi) g += '<div class="now" style="top:' + (nowM - lo) / 60 * H + 'px"></div>';
      g += "</div>";
    });
    $("sc").innerHTML = g + "</div>";
    if (VIEW === "w") renderWeek();
    $("vd").className = VIEW === "d" ? "on" : "";
    $("vw").className = VIEW === "w" ? "on" : "";
    $("undo").hidden = !UD.length;
    if (UD.length) $("undo").textContent = "\u21B6 Revino: " + UD[UD.length - 1].label;
    var sa = A.filter(function(a) {
      return a.id === selId && a.da === sel;
    })[0];
    $("ls").innerHTML = sa ? card(sa) : '<p class="mu">Atinge o programare pentru detalii sau o zon\u0103 liber\u0103 din calendar pentru a programa rapid.</p>';
    var al = analysisAlerts(A, today());
    $("al").hidden = !al.length;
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
  function copyForm(a, due) {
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
    var r = cumulativeFor(cumCtx(), a.cod, { forAppt: a }), h = "";
    r.rows.forEach(function(x) {
      h += '<div class="mu"><span class="pill ' + (x.over ? "rd" : x.pct && x.pct >= 80 ? "am" : "") + '">Doz\u0103 cumulat\u0103</span> ' + esc(describeRow(x)) + (x.over ? " \u2013 <b>dep\u0103\u0219e\u0219te limita</b>" : "") + "</div>";
    });
    if (r.homonym && r.rows.length) h += '<div class="mu"><b>\u26A0 Exist\u0103 fi\u0219e cu CNP diferite pentru acest nume: totalul poate amesteca pacien\u021Bi. Verific\u0103.</b></div>';
    if (r.missingSheets) h += '<div class="mu">' + r.missingSheets + " cure efectuate f\u0103r\u0103 fi\u0219\u0103 salvat\u0103 nu sunt incluse \xEEn total.</div>";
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
  function renderCum() {
    var L = lsGet(LIM_KEY, {}), P = lsGet(PRIOR_KEY, {});
    $("cuml").innerHTML = ANTHRA.map(function(x) {
      var d = effectiveLimit(x.key, {});
      return "<div><label>" + esc(x.label) + (d ? " (aplica\u021Bie: " + d + ")" : " (f\u0103r\u0103 limit\u0103 \xEEn aplica\u021Bie)") + '</label><input type="number" min="0" step="1" data-lim="' + x.key + '" value="' + esc(Object.prototype.hasOwnProperty.call(L, x.key) ? L[x.key] : "") + '"></div>';
    }).join("");
    $("cpk").innerHTML = ANTHRA.map(function(x) {
      return '<option value="' + x.key + '">' + esc(x.label) + "</option>";
    }).join("");
    var seen = {}, names = [];
    A.forEach(function(a) {
      var k = pk(a.cod);
      if (a.cod && !seen[k]) {
        seen[k] = 1;
        names.push(a.cod);
      }
    });
    $("cpl").innerHTML = names.map(function(n) {
      return '<option value="' + esc(n) + '">';
    }).join("");
    var rows = [];
    Object.keys(P).forEach(function(pn) {
      Object.keys(P[pn] || {}).forEach(function(k) {
        var lbl = ANTHRA.filter(function(x) {
          return x.key === k;
        })[0];
        rows.push('<div class="ln">' + esc(pn) + " \xB7 " + esc(lbl ? lbl.label : k) + ": " + esc(P[pn][k]) + " " + (lbl && lbl.abs ? "unit\u0103\u021Bi" : "mg/m\xB2") + ' <button data-p="' + esc(pn) + '" data-k="' + esc(k) + '">\u0218terge</button></div>');
      });
    });
    $("cpr").innerHTML = rows.join("") || '<div class="mu">Nicio doz\u0103 anterioar\u0103 introdus\u0103.</div>';
  }
  $("cuml").onchange = function(e) {
    var i = e.target;
    if (!i.dataset.lim) return;
    var L = lsGet(LIM_KEY, {});
    if (i.value === "") delete L[i.dataset.lim];
    else L[i.dataset.lim] = Math.max(0, +i.value || 0);
    try {
      localStorage.setItem(LIM_KEY, JSON.stringify(L));
    } catch (x) {
    }
    render();
  };
  $("cpa").onclick = function() {
    var n = pk($("cpn").value), v = +$("cpv").value;
    if (!n || !(v >= 0) || $("cpv").value === "") {
      alert("Completeaz\u0103 pacientul \u0219i doza anterioar\u0103 (mg/m\xB2; bleomicin\u0103: unit\u0103\u021Bi).");
      return;
    }
    var P = lsGet(PRIOR_KEY, {});
    P[n] = P[n] || {};
    if (v > 0) P[n][$("cpk").value] = v;
    else delete P[n][$("cpk").value];
    if (!Object.keys(P[n]).length) delete P[n];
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
    var b = e.target.closest("button");
    if (!b) return;
    var P = lsGet(PRIOR_KEY, {});
    if (P[b.dataset.p]) {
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
    if (this.open) renderCum();
  };
  function openForm(a, d) {
    d = d || {};
    eid = a ? a.id : null;
    cb = null;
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
    var b = e.target.closest("button");
    if (b) $("dur").value = b.dataset.m;
  };
  $("lg").innerHTML = Object.keys(TC).map(function(k) {
    return '<span><span class="dot" style="display:inline-block;background:' + TC[k] + '"></span> ' + k + "</span>";
  }).join("");
  $("pv").onclick = function() {
    if (VIEW === "w") {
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
    if (VIEW === "w") {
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
    var d = e.target.closest(".d");
    if (d) setSel(d.dataset.k);
  };
  $("al").onclick = function(e) {
    var d = e.target.closest(".ln");
    if (d) setSel(d.dataset.k);
  };
  $("sc").onclick = function(e) {
    var ev = e.target.closest(".ev");
    if (ev) {
      selId = ev.dataset.i;
      var q = A.filter(function(x) {
        return x.id === selId;
      })[0];
      if (q && q.da !== sel) setSel(q.da);
      else render();
      $("ls").scrollIntoView({ block: "nearest" });
      return;
    }
    var wh = e.target.closest(".wh");
    if (wh) {
      VIEW = "d";
      saveView();
      setSel(wh.dataset.k);
      return;
    }
    var wc = e.target.closest(".wc");
    if (wc) {
      var r2 = wc.getBoundingClientRect(), m2 = Math.min(1425, WLO + Math.floor((e.clientY - r2.top) / WH * 4) * 15);
      setSel(wc.dataset.k);
      openForm(null, { ti: p2(Math.floor(m2 / 60)) + ":" + p2(m2 % 60), tip: "Cur\u0103", loc: 0 });
      return;
    }
    var co = e.target.closest(".co");
    if (!co) return;
    var r = co.getBoundingClientRect(), mn = Math.min(1425, LO + Math.floor((e.clientY - r.top) / HH * 4) * 15), ci = +co.dataset.c;
    openForm(null, { ti: p2(Math.floor(mn / 60)) + ":" + p2(mn % 60), tip: ci < N() ? "Cur\u0103" : "Consulta\u021Bie", loc: ci < N() ? ci + 1 : 0 });
  };
  $("add").onclick = function() {
    openForm(null);
  };
  $("cx").onclick = function() {
    $("fb").open = false;
  };
  $("cap").onchange = function() {
    save();
    render();
  };
  $("sv").onclick = function() {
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
    var o = { id: eid || String(Date.now()), cod, tip, dur: durv, da: $("da").value, ti: $("ti").value, nt: $("nt").value.trim(), st: $("st").value, mo: $("mo").value.trim(), loc: 0, trat: "", prot: "", cn: 0, an: [], cln: $("cln").value.trim() };
    if (tip === "Cur\u0103" || tip === "Consulta\u021Bie") o.tox = getTox();
    var actv = o.st !== "anulat" && o.st !== "amanat";
    if (tip === "Cur\u0103") {
      o.trat = $("tr").value;
      o.prot = $("pr").value.trim();
      var cr = CATL[o.prot];
      if (cr) {
        o.pid = cr.id;
        o.cyn = /^\d+$/.test(cr.cy) && +cr.cy < 100 ? +cr.cy : 0;
      } else {
        o.cyn = 0;
      }
      o.cn = +$("cn").value || 0;
      addUP(o.prot);
      o.iv = +$("iv").value || 21;
      o.fin = $("fin").checked;
      o.an = getAn(old);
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
    $("fb").open = false;
    setSel(o.da);
  };
  $("ls").onclick = function(e) {
    var b = e.target.closest("button");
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
    var c = e.target;
    if (c.type !== "checkbox") return;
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
    var f = this.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function() {
      var V = window.__ocVault;
      V.openFile(r.result).catch(function(e) {
        if (!e || !e.wrongPassword) throw e;
        var sec = prompt("Fi\u0219ierul este criptat cu alt\u0103 parol\u0103. Introduce\u021Bi parola cu care a fost salvat sau codul de recuperare:");
        if (!sec) throw e;
        return V.openFile(r.result, { secret: sec });
      }).then(function(t) {
        if (V.isPlainFile(r.result) && !confirm("Fi\u0219ierul NU este criptat (de exemplu un export dintr-o versiune veche). \xCEl importa\u021Bi?")) return;
        var d = JSON.parse(t);
        snap(true);
        snapPush("import");
        setData(d);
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
    $("pl").innerHTML = CAT.map(function(r) {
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
    if (r) h = "<b>Din calculator:</b> " + esc(r.sc) + (r.cy ? " \xB7 cicluri: " + esc(r.cy) : "") + (r.iv ? " \xB7 interval propus: " + r.iv + " zile" : "") + '<br><button type="button" id="oc">Deschide schema \xEEn calculator</button>';
    if (h !== piLast) {
      piLast = h;
      $("pi").innerHTML = h;
    }
  }
  $("pr").onchange = function() {
    var r = CATL[this.value];
    if (r) {
      $("tr").value = r.tr;
      if (r.iv) $("iv").value = r.iv;
      if (!eid) anBox(TR[r.tr].concat(r.an.filter(function(x) {
        return TR[r.tr].indexOf(x) < 0;
      })));
    } else {
      var t = PRE[this.value];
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
  $("cu").onchange = function() {
    saveCU();
    save();
  };
  function openCalc(id, apptId, cn) {
    var qs = id ? "?regimen=" + encodeURIComponent(id) + (apptId ? "&appt=" + encodeURIComponent(apptId) : "") + (cn ? "&cycle=" + cn : "") : "";
    if (window.parent !== window) {
      try {
        window.parent.location.hash = "#/" + qs;
        return;
      } catch (e) {
      }
    }
    var u = ($("cu").value || "").trim() || "calculator.html";
    var url;
    if (/^https?:\/\//i.test(u)) url = u.replace(/\/+$/, "") + "/" + (id ? "?regimen=" + encodeURIComponent(id) : "");
    else url = u + (id ? "#/?regimen=" + encodeURIComponent(id) : "");
    var w = window.open(url, "calculator");
    if (!w) alert("Nu s-a putut deschide calculatorul. Verific\u0103 dac\u0103 fi\u0219ierul calculator.html este \xEEn acela\u0219i folder cu programatorul.");
  }
  $("pi").onclick = function(e) {
    if (e.target.closest("button")) {
      var r = CATL[$("pr").value];
      openCalc(r && r.id);
    }
  };
  $("gd").onchange = function() {
    if (this.value) setSel(this.value);
  };
  $("qd").onclick = function(e) {
    var b = e.target.closest("button");
    if (!b) return;
    var base = cb || $("da").value || sel;
    $("da").value = addD(base, +b.dataset.d);
  };
  var FH = null;
  var FT = [{ description: "JSON", accept: { "application/json": [".json"] } }];
  function fs(t, bad) {
    $("fst").textContent = t;
    $("fst").style.color = bad ? "var(--rd)" : "";
  }
  function payload() {
    return JSON.stringify({ v: 1, cap: N(), P: UP, B: BL, U: $("cu").value.trim(), H: HL, L: lsGet(LIM_KEY, {}), R: lsGet(PRIOR_KEY, {}), S: loadSheets(), Q: loadPatients(), X: DL, A }, null, 1);
  }
  function cleanBlocks(B) {
    return (Array.isArray(B) ? B : []).filter(function(r) {
      return r && typeof r === "object" && RE_DATE.test(String(r.a)) && RE_DATE.test(String(r.b));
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
  function setData(d) {
    var arr = Array.isArray(d) ? d : d && d.A;
    if (!Array.isArray(arr)) throw 1;
    var nr = normalizeAppts(arr);
    if (!nr.ok.length && arr.length) throw 1;
    A = nr.ok;
    if (nr.skipped) setTimeout(function() {
      alert("Aten\u021Bie: " + nr.skipped + " program\u0103ri din fi\u0219ier au fost ignorate (dat\u0103 sau or\u0103 invalide).");
    }, 0);
    if (d && d.cap) $("cap").value = d.cap;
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
      HL = d.H;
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
    mergeExtras(d);
    baseline();
  }
  function mergeExtras(d) {
    try {
      if (d && Array.isArray(d.S)) saveSheets(mergeSheets(loadSheets(), d.S));
    } catch (e) {
    }
    try {
      if (d && Array.isArray(d.Q)) savePatients(mergePatients(loadPatients(), d.Q));
    } catch (e) {
    }
  }
  function dbp() {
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
  function hput(h, k) {
    return dbp().then(function(d) {
      d.transaction("h", "readwrite").objectStore("h").put(h, k || "fh");
    }).catch(function() {
    });
  }
  function hget(k) {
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
  function fileWrite() {
    if (!FH || FLOCK) return Promise.resolve(void 0);
    FQ = FQ.then(function() {
      return FH.getFile().then(function(f) {
        if (FLAST && f.lastModified !== FLAST) {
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
      if (f.lastModified !== FLAST) fileLoad(true);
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
    if (d && Array.isArray(d.B)) {
      var seen = {};
      BL = BL.concat(cleanBlocks(d.B)).filter(function(x) {
        var q = JSON.stringify(x);
        if (seen[q]) return false;
        seen[q] = 1;
        return true;
      });
      saveBL();
    }
    if (d && Array.isArray(d.H)) {
      HL = mergeHistory(HL, d.H);
      saveHL();
    }
    if (d && d.R && typeof d.R === "object") {
      var P = lsGet(PRIOR_KEY, {});
      var R0 = cleanPrior(d.R);
      Object.keys(R0).forEach(function(pn) {
        P[pn] = Object.assign({}, P[pn] || {}, R0[pn]);
      });
      try {
        localStorage.setItem(PRIOR_KEY, JSON.stringify(P));
      } catch (e) {
      }
    }
    if (d && d.L && typeof d.L === "object") {
      var L = Object.assign({}, lsGet(LIM_KEY, {}), cleanLimits(d.L));
      try {
        localStorage.setItem(LIM_KEY, JSON.stringify(L));
      } catch (e) {
      }
    }
    mergeExtras(d);
    baseline();
  }
  function fileLoad(auto) {
    FLOCK = false;
    return FH.getFile().then(function(f) {
      FLAST = f.lastModified;
      return f.text();
    }).then(function(t) {
      var V = window.__ocVault;
      if (!t.trim()) return t;
      return V.openFile(t, { requireEncrypted: !!auto }).catch(function(e) {
        if (auto || !e || !e.wrongPassword) throw e;
        var sec = prompt("Fi\u0219ierul de date este criptat cu alt\u0103 parol\u0103. Introduce\u021Bi parola cu care a fost salvat sau codul de recuperare:");
        if (!sec) throw e;
        return V.openFile(t, { secret: sec });
      }).then(function(pt) {
        if (!auto && V.isPlainFile(t) && !confirm("Fi\u0219ierul de date NU este criptat. \xCEl folosi\u021Bi? La urm\u0103toarea salvare va fi rescris criptat.")) {
          var c = new Error("renuntat");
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
          setData(d);
          return fin("Conectat la " + FH.name + ": s-au folosit datele din fișier");
        }
        if (k === "b") {
          mergeExtras(d);
          return fin("Conectat la " + FH.name + ": fișierul a fost actualizat cu datele din browser");
        }
        snapPush("Înainte de combinare");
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
  if (window.showSaveFilePicker) {
    $("fnew").onclick = function() {
      showSaveFilePicker({ suggestedName: "programari-oncologie.json", types: FT }).then(function(h) {
        FH = h;
        FLOCK = false;
        FLAST = 0;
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
      });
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
    BL.push({ id: String(Date.now()), a, b, m: $("bm").value.trim() });
    saveBL();
    save();
    $("bm").value = "";
    $("blk").open = false;
    render();
  };
  $("bn").onclick = function(e) {
    var b = e.target.closest("button");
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
    $("al2").hidden = !d.length;
    $("al2").innerHTML = "<b>De programat / de verificat</b>" + d.map(function(x) {
      return '<div class="ln ' + (x.r ? "rd" : "am") + '" data-t="' + esc(x.t) + '" data-i="' + esc(x.i) + '" data-d="' + esc(x.d) + '">' + esc(x.c) + " \xB7 " + esc(x.x) + "</div>";
    }).join("");
  }
  $("al2").onclick = function(e) {
    var d = e.target.closest(".ln");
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
    var q = nz(this.value.trim());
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
      return '<div class="pt"><b>' + esc(c) + '</b><div class="mu">' + sm + "</div>" + L.slice(-15).map(function(a) {
        return '<div class="ln" data-k="' + a.da + '" data-i="' + a.id + '">' + fmtY(a.da) + " " + a.ti + " \xB7 " + esc(a.tip === "Cur\u0103" ? (a.prot || a.trat || "Cur\u0103") + (a.cn ? " C" + a.cn + (a.cyn ? "/" + a.cyn : "") : "") : a.tip) + " \xB7 " + (ST[a.st] || a.st) + "</div>";
      }).join("") + "</div>";
    }).join("");
  };
  $("qr").onclick = function(e) {
    var d = e.target.closest(".ln");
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
        return (x.tip === "Cur\u0103" ? +x.loc || 99 : 100) * 1e4 + mins(x.ti);
      }
      return k(a) - k(b2);
    });
    var s0 = /* @__PURE__ */ new Date(sel + "T00:00:00"), b = blAt(sel);
    var h = "<h2>Program " + ZILE[(s0.getDay() + 6) % 7] + ", " + fmtY(sel) + "</h2>" + (b ? "<p><b>Zi blocat\u0103" + (b.m ? ": " + esc(b.m) : "") + "</b></p>" : "");
    if (!D.length) h += "<p>Nicio programare.</p>";
    else {
      h += "<table><tr><th>Ora</th><th>Loc</th><th>Pacient</th><th>Tratament / protocol</th><th>Durat\u0103</th><th>Analize</th><th>Statut</th><th>Note</th></tr>";
      D.forEach(function(a) {
        var ms = (a.an || []).filter(function(x) {
          return !x.d;
        }).map(function(x) {
          return x.n;
        });
        h += "<tr><td>" + a.ti + "\u2013" + endT(a) + "</td><td>" + (a.tip === "Cur\u0103" ? "Pat " + (a.loc || "\u2013") : esc(a.tip)) + "</td><td>" + esc(a.cod) + "</td><td>" + (a.tip === "Cur\u0103" ? esc((a.prot || a.trat || "") + (a.cn ? " \xB7 C" + a.cn + (a.cyn ? "/" + a.cyn : "") : "")) : "") + "</td><td>" + a.dur + " min</td><td>" + (a.an && a.an.length ? ms.length ? "lips\u0103: " + esc(ms.join(", ")) : "complete" : "\u2013") + "</td><td>" + esc(ST[a.st] || a.st) + "</td><td>" + esc((a.mo ? a.mo + ". " : "") + (a.nt || "")) + "</td></tr>";
      });
      h += "</table>";
    }
    $("prt").innerHTML = h;
    window.print();
  };
  var DH = null;
  var lastSnap = 0;
  function bs(t, bad) {
    $("bst").textContent = t;
    $("bst").style.color = bad ? "var(--rd)" : "";
  }
  function snap(force) {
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
        var ks = e.target.result;
        while (ks.length > 40) st.delete(ks.shift());
      };
    }).catch(function() {
    });
  }
  function dirWrite() {
    if (!DH) return;
    var nm = "programari-" + today() + ".json";
    var body;
    window.__ocVault.sealFile(payload()).then(function(t) {
      body = t;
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
        var c = e.target.result;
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
        })).then(function(ns) {
          $("bl").innerHTML = items.map(function(it, i) {
            return '<div class="ln">' + new Date(it.k).toLocaleString("ro-RO", { dateStyle: "short", timeStyle: "short" }) + " \xB7 " + ns[i] + ' program\u0103ri <button data-k="' + esc(it.k) + '">Restaureaz\u0103</button></div>';
          }).join("") || '<div class="mu">Nicio copie \xEEnc\u0103.</div>';
        });
      };
    }).catch(function() {
    });
  }
  $("bl").onclick = function(e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (!confirm("Restaurezi aceast\u0103 copie? Starea curent\u0103 se salveaz\u0103 mai \xEEnt\xE2i ca o copie nou\u0103.")) return;
    dbp().then(function(d) {
      d.transaction("b").objectStore("b").get(+b.dataset.k).onsuccess = function(ev) {
        window.__ocVault.openLocal(ev.target.result).then(function(t) {
          var dd = JSON.parse(t);
          snap(true);
          setData(dd);
          save();
          render();
          listSnaps();
        }).catch(function() {
          alert("Copia nu a putut fi citit\u0103.");
        });
      };
    });
  };
  if (window.showDirectoryPicker) {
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
      });
    });
  } else {
    $("dnew").hidden = true;
    bs("Copiile \xEEn folder func\u021Bioneaz\u0103 \xEEn Chrome sau Edge pe calculator.");
  }
  $("blk").ontoggle = function() {
    if (this.open && !$("ba").value) $("ba").value = sel;
  };
  $("bkd").ontoggle = function() {
    if (this.open) {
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
    WLO = lo;
    var tot = (hi - lo) / 60 * WH;
    $("dt").textContent = "S\u0103pt\u0103m\xE2na " + fmt(days[0]) + " \u2013 " + fmtY(days[6]);
    var g = '<div class="wkg"><div></div>';
    days.forEach(function(k, i) {
      var cu = dayAppts(A, k).filter(function(a) {
        return a.tip === "Cur\u0103";
      }), occ = cu.reduce(function(t, a) {
        return t + +a.dur;
      }, 0), pct = Math.round(occ / (n * 660) * 100);
      g += '<div class="wh' + (k === td ? " t" : "") + (k === sel ? " s" : "") + '" data-k="' + k + '">' + ZILE[i].slice(0, 2) + " " + k.slice(8) + '<div class="cnt">' + (blAt(k) ? "blocat" : cu.length + " cure \xB7 " + pct + "%") + "</div></div>";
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
        var a = x[0], top = (mins(a.ti) - lo) / 60 * WH, ht = Math.max(16, +a.dur / 60 * WH - 2);
        g += '<div class="ev' + (a.id === selId ? " sl" : "") + (!act(a) ? " cx" : "") + (isProposed(a) ? " pr" : "") + '" data-i="' + a.id + '" style="top:' + top + "px;height:" + ht + "px;left:calc(" + x[1] * w + "% + 1px);width:calc(" + w + "% - 3px);background:" + bgc(a) + ';font-size:11px"><b>' + a.ti + "</b> " + esc(a.cod) + (a.tip === "Cur\u0103" && a.loc ? " \xB7 P" + a.loc : "") + "</div>";
      });
      if (k === td && nowM >= lo && nowM < hi) g += '<div class="now" style="top:' + (nowM - lo) / 60 * WH + 'px"></div>';
      g += "</div>";
    });
    $("sc").innerHTML = g + "</div>";
  }
  function proposeNext(a, target) {
    var t = target || nextTarget(a), sl = findSlot(A, { target: t, ti: a.ti, dur: +a.dur || 120, cod: a.cod, beds: N(), blocks: BL });
    copyForm(a, sl ? sl.da : t);
    if (sl) {
      $("ti").value = sl.ti;
      bedOpts(sl.loc);
      $("fnote").innerHTML = "<b>Propunere:</b> " + ZILE[((/* @__PURE__ */ new Date(sl.da + "T00:00:00")).getDay() + 6) % 7] + " " + fmtY(sl.da) + ", ora " + sl.ti + ", Pat " + sl.loc + (sl.da === t ? " (la intervalul schemei)" : " (scaden\u021Ba era " + fmtY(t) + "; prima zi cu loc liber, f\u0103r\u0103 weekend \u0219i zile blocate)") + ". Verific\u0103 \u0219i apas\u0103 Salveaz\u0103.";
    } else $("fnote").innerHTML = "<b>Nu s-a g\u0103sit loc</b> \xEEn 14 zile dup\u0103 " + fmtY(t) + ". Alege manual data.";
  }
  var SR = null;
  function openSeries(a) {
    var base = a.cn ? a : Object.assign({}, a, { cn: 1 });
    SR = { a: base, sel: {} };
    $("sr").hidden = false;
    $("sr").innerHTML = '<div class="sr"><b>Toate ciclurile \u2013 ' + esc(a.cod) + (a.prot || a.trat ? " (" + esc(a.prot || a.trat) + ")" : "") + '</b><div class="mu">Porne\u0219te de la ciclul ' + base.cn + " din " + fmtY(a.da) + '. Nimic nu se salveaz\u0103 p\xE2n\u0103 nu confirmi.</div><div class="row"><div><label>Num\u0103r total de cicluri</label><input id="srt" type="number" min="' + (base.cn + 1) + '" value="' + (a.cyn && a.cyn > base.cn ? a.cyn : base.cn + 5) + '"></div><div><label>Interval (zile)</label><input id="sri" type="number" min="1" value="' + (a.iv || 21) + '"></div></div><div id="srl"></div><div class="bar"><button class="p" id="srok">Programeaz\u0103 selectate</button><button id="srx">\xCEnchide</button></div></div>';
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
    return planSeries(A, Object.assign({}, SR.a, { iv }), tot, { beds: N(), blocks: BL, newId: function() {
      return String(Date.now()) + Math.random().toString(36).slice(2, 6);
    } });
  }
  function seriesList() {
    SR.plan = seriesPlan();
    $("srl").innerHTML = "<table><tr><th></th><th>Ciclul</th><th>Data</th><th>Ora</th><th>Pat</th><th></th></tr>" + SR.plan.map(function(x, i) {
      if (!x.appt) return "<tr><td></td><td>" + x.cn + '</td><td colspan="4" class="rd">Nu s-a g\u0103sit loc liber \xEEn 14 zile \u2013 programeaz\u0103 manual</td></tr>';
      var t0 = addD(i ? SR.plan[i - 1].appt.da : SR.a.da, Math.max(1, +$("sri").value || 21));
      return '<tr><td><input type="checkbox" data-i="' + i + '" checked></td><td>' + x.cn + "</td><td>" + ZILE[((/* @__PURE__ */ new Date(x.appt.da + "T00:00:00")).getDay() + 6) % 7].slice(0, 3) + " " + fmtY(x.appt.da) + "</td><td>" + x.appt.ti + "</td><td>" + x.appt.loc + '</td><td class="mu">' + (x.slot.shift ? "+" + x.slot.shift + " zile" : "") + "</td></tr>";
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
    if (e.target.id === "bkx") $("ex").click();
  };
  function listHist() {
    var L = HL.slice().reverse().slice(0, 60);
    $("hl").innerHTML = L.length ? L.map(function(e) {
      return '<div class="ln mu">' + fmtTs(e.t) + " \xB7 " + esc(e.cod) + " \xB7 " + esc(e.a) + "</div>";
    }).join("") : '<div class="mu">Nicio modificare \xEEnregistrat\u0103 \xEEnc\u0103.</div>';
  }
  $("hsd").ontoggle = function() {
    if (this.open) listHist();
  };
  $("prf").onclick = function() {
    var rows = pharmacyRows(A, loadSheets(), sel), h = "<h2>List\u0103 pentru farmacie \u2013 " + ZILE[((/* @__PURE__ */ new Date(sel + "T00:00:00")).getDay() + 6) % 7] + ", " + fmtY(sel) + "</h2>";
    if (!rows.length) h += "<p>Nicio cur\u0103 programat\u0103 \xEEn aceast\u0103 zi.</p>";
    rows.forEach(function(r) {
      var a = r.appt, sh = r.sheet;
      h += '<h3 style="margin:12px 0 4px;font-size:14px">' + a.ti + " \xB7 Pat " + (a.loc || "\u2013") + " \xB7 " + esc(a.cod) + " \xB7 " + esc(a.prot || a.trat || "") + (sh && pk(sh.regimenName) !== pk(a.prot || "") ? " \xB7 fi\u0219\u0103: " + esc(sh.regimenName) : "") + (a.cn ? " \xB7 ciclul " + a.cn + (a.cyn ? "/" + a.cyn : "") : "") + "</h3>";
      if ((a.cln || "").trim()) h += "<p><b>Not\u0103 clinic\u0103:</b> " + esc(a.cln) + "</p>";
      if (!sh) {
        h += "<p><b>\u26A0 Fi\u0219\u0103 nesalvat\u0103.</b> Genereaz\u0103 fi\u0219a \xEEn calculator pentru aceast\u0103 programare.</p>";
        return;
      }
      if (sh.mismatch) h += "<p><b>\u26A0 FI\u0218A LEGAT\u0102 DE ACEAST\u0102 PROGRAMARE ESTE PE NUMELE \u201E" + esc(sh.fullName) + "\u201D. NU PREPARA\u021AI \xEEnainte de a verifica identitatea pacientului.</b></p>";
      if (sh.weak) h += "<p><b>\u26A0 Fi\u0219\u0103 asociat\u0103 dup\u0103 nume, nu direct din programare. Verific\u0103 identitatea pacientului (CNP) \xEEnainte de preparare.</b></p>";
      if (sh.cycle !== a.cn && a.cn) h += "<p><b>\u26A0 Fi\u0219a e pentru ciclul " + esc(sh.cycle) + ", programarea este pentru ciclul " + a.cn + ".</b></p>";
      h += "<table><tr><th>Medicament</th><th>Doz\u0103</th><th>Doz\u0103 schem\u0103</th><th>Solvent</th><th>Durat\u0103</th><th>Ziua</th></tr>" + sh.drugs.map(function(d) {
        return "<tr><td>" + esc(d.name) + "</td><td>" + esc(d.dose) + " " + esc(d.unit) + "</td><td>" + esc(d.schemeDose) + "</td><td>" + esc(d.solvent) + (d.volume ? " " + esc(d.volume) + " mL" : "") + "</td><td>" + esc(d.duration) + "</td><td>" + esc(d.day) + "</td></tr>";
      }).join("") + "</table>";
      if (Array.isArray(sh.premeds) && sh.premeds.length) h += "<p>Premedica\u021Bie: " + sh.premeds.map(esc).join("; ") + "</p>";
    });
    $("prt").innerHTML = h;
    window.print();
  };
  function shUpd() {
    $("shs").textContent = loadSheets().length + " fi\u0219e";
  }
  $("shp").onclick = function() {
    if (confirm("\u0218tergi fi\u0219ele salvate mai vechi de 30 de zile?")) {
      pruneSheets(30);
      shUpd();
      render();
    }
  };
  $("sha").onclick = function() {
    if (confirm("\u0218tergi toate fi\u0219ele salvate local? Program\u0103rile nu se \u0219terg.")) {
      pruneSheets(0);
      shUpd();
      render();
    }
  };
  window.addEventListener("storage", function(e) {
    if (!e.key) return;
    try {
      if (e.key === KEY) {
        A = normalizeAppts(JSON.parse(e.newValue || "[]")).ok;
        baseline();
      } else if (e.key === KEY + "_hist") HL = JSON.parse(e.newValue || "[]");
      else if (e.key === KEY + "_b") BL = cleanBlocks(JSON.parse(e.newValue || "[]"));
      else if (e.key === KEY + "_del") DL = JSON.parse(e.newValue || "[]") || [];
      else if (e.key === KEY + "_lb") LB = +e.newValue || LB;
      else if (e.key === CK) {
        if (e.newValue) $("cap").value = e.newValue;
      } else if (e.key !== LIM_KEY && e.key !== PRIOR_KEY && e.key !== SHEETS_KEY) return;
    } catch (x) {
      return;
    }
    render();
  });
  load();
  setSel(today());
})();
