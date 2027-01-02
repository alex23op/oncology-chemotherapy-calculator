// In-page differential fuzzer: window.__oracle (oracle) vs window.__core (src/core bundle).
(function () {
  function mkRng(seed) {
    let x = seed >>> 0 || 1;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }
  function eq(a, b, path, out) {
    if (out.length > 5) return;
    if (typeof a === "number" && typeof b === "number") {
      if (a === b || (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) return;
      out.push(path + ": " + a + " != " + b); return;
    }
    if (a && b && typeof a === "object" && typeof b === "object") {
      if (Array.isArray(a) !== Array.isArray(b)) { out.push(path + ": array/object"); return; }
      const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of ks) {
        const inA = k in a, inB = k in b;
        if (inA !== inB && !(a[k] === undefined && b[k] === undefined)) { out.push(path + "." + k + ": key presence " + inA + "/" + inB + " (" + safe(a[k]) + " / " + safe(b[k]) + ")"); continue; }
        eq(a[k], b[k], path + "." + k, out);
      }
      if (Array.isArray(a) && a.length !== b.length) out.push(path + ": length " + a.length + "/" + b.length);
      return;
    }
    if (a !== b) out.push(path + ": " + safe(a) + " != " + safe(b));
  }
  // Etapa 6 (decizia utilizatorului): fiecare administrare din ciclu contează la dozele cumulative
  // („Days 2,9,16” → de 3 ori). Versiunea veche număra o dată; pentru comparație, fișa dată versiunii
  // vechi are câte un rând pentru fiecare zi (scris aici independent de implementare).
  function timesOf(day) {
    const m = String(day == null ? "" : day).match(/^\s*Days?\s+([\d\s,–-]+)\s*$/i);
    if (!m) return 1;
    let n = 0;
    for (const part of m[1].split(",")) {
      const p = part.trim(), r = p.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (r) n += Math.max(1, +r[2] - +r[1] + 1); else if (/^\d+$/.test(p)) n += 1;
    }
    return n || 1;
  }
  // Tot din etapa 6: o doză scrisă ca text („50”, doar în date stricate) se adună ca număr; versiunea
  // veche o lipea ca text („0” + „50” = „050”), deci versiunii vechi i se dă numărul.
  const num = (d) => (d && typeof d.dose === "string" && d.dose.trim() !== "" && isFinite(+d.dose) ? Object.assign({}, d, { dose: +d.dose }) : d);
  function perDay(s) {
    if (!s || typeof s !== "object" || !Array.isArray(s.drugs)) return s;
    if (!s.drugs.some((d) => (d && timesOf(d.day) > 1) || (d && typeof d.dose === "string"))) return s;
    return Object.assign({}, s, { drugs: s.drugs.flatMap((d) => Array.from({ length: d ? timesOf(d.day) : 1 }, () => num(d))) });
  }
  // M3 (etapa 6): fișele citite din stocare se curăță: fără medicamente fără nume, „drugs” mereu listă.
  const okDrug = (d) => !!d && typeof d === "object" && typeof d.name === "string";
  function cleanCtx(ctx) {
    if (!ctx || !Array.isArray(ctx.sheets)) return ctx;
    const sheets = ctx.sheets
      .filter((x) => x && typeof x === "object" && !Array.isArray(x))
      .map((x) => (!Array.isArray(x.drugs) ? Object.assign({}, x, { drugs: [] }) : x.drugs.every(okDrug) ? x : Object.assign({}, x, { drugs: x.drugs.filter(okDrug) })));
    return Object.assign({}, ctx, { sheets });
  }
  function safe(v) { try { return typeof v === "function" ? "fn" : JSON.stringify(v)?.slice(0, 300); } catch { return String(v); } }
  function run(f) { try { return { v: f() }; } catch (e) { return { err: String(e && e.message || e).slice(0, 80) }; } }
  function cmp(name, o, c, input, stats, fails) {
    stats[name] = (stats[name] || 0) + 1;
    const out = [];
    if (o.err || c.err) { if (!(o.err && c.err)) out.push("throw: oracle=" + o.err + " core=" + c.err); }
    else eq(o.v, c.v, "", out);
    if (out.length) {
      fails[name] = fails[name] || { count: 0, examples: [] };
      fails[name].count++;
      if (fails[name].examples.length < 4) fails[name].examples.push({ input: safe(input), diff: out.slice(0, 3) });
    }
  }

  window.__fuzzSched = function (seed, N) {
    const S = window.__oracleSched, C = window.__core; const O = {Rx:S.matchSheet, Ix:S.sheetAmounts, C_:S.anthraKey, L$:S.effectiveLimit, j$:S.cumulativeFor, M$:S.describeRow, Tt:S.pk, A$:null, _$:null, T$:null, F$:null};
    const R = mkRng(seed);
    const pick = (a) => a[Math.floor(R() * a.length)];
    const chance = (p) => R() < p;
    const stats = {}, fails = {}, d1 = { count: 0, examples: [] };
    const names = ["Popescu Ion", "Ion Popescu", "popescu  ion", "Popescu Ion ", "Ionescu Maria", "Ștefan Ana", "Stefan Ana", "1960515400004", ""];
    const cnps = ["1960515400004", "2851231120002", "", undefined, "1960515400005"];
    const regs = ["ac-t-neoadj", "folfox", "x", ""];
    const regNames = ["AC-T (Neoadjuvant) [Breast Cancer]", "FOLFOX", "ac-t (neoadjuvant) [breast cancer]", ""];
    const drugNames = ["Doxorubicin", "Epirubicin", "Pegylated Liposomal Doxorubicin", "Oxaliplatin", "Bleomycin", "Mitomycin C", "Cyclophosphamide", "Idarubicin", "Mitoxantrone", "doxorubicin hcl", "Daunorubicin", "Caelyx"];
    const mkSheet = (i) => ({
      id: chance(0.1) ? "s" + Math.floor(R() * 3) : "s" + i, savedAt: pick([1, 2, 3, 1000 + i, 1764000000000 + Math.floor(R() * 1e6), undefined]),
      fullName: pick(names), cnp: pick(cnps), cycle: pick([1, 2, 3, "2", 0]), regimenId: pick(regs), regimenName: pick(regNames),
      bsa: pick([1.8, 2, 0, undefined, "1.7", -1]), apptId: chance(0.6) ? "a" + Math.floor(R() * 8) : undefined,
      drugs: Array.from({ length: Math.floor(R() * 4) }, () => ({ name: pick(drugNames), dose: pick([100, 85.5, 0, -1, "50", 15, 30]), unit: pick(["mg", "mg", "units", "mg/m²", "AUC"]) })),
      premeds: [],
    });
    const mkAppt = (i) => ({
      id: "a" + i, cod: pick(names), tip: pick(["Cură", "Cură", "Consultație"]), st: pick(["efectuat", "redus", "programat", "anulat", "amanat"]),
      cn: pick([0, 1, 2, 3, "2", undefined]), pid: pick(regs.concat([undefined])), prot: pick(regNames.concat([undefined])), da: "2026-11-0" + (1 + (i % 9)), ti: "08:00", dur: 60,
    });
    for (let it = 0; it < N; it++) {
      const sheets = Array.from({ length: Math.floor(R() * 9) }, (_, i) => mkSheet(i));
      const appts = Array.from({ length: Math.floor(R() * 9) }, (_, i) => mkAppt(i));
      const prior = {}; if (chance(0.5)) prior[O.Tt(pick(names))] = { Doxorubicin: pick([0, 100, 300]), Oxaliplatin: pick([0, 200]), Bleomycin: pick([0, 50]) };
      const limits = chance(0.5) ? {} : { Doxorubicin: pick([0, 400, "abc", 550, -1]), Idarubicin: pick([100, undefined]) };
      // matchSheet
      for (const a of appts) cmp("matchSheet", run(() => O.Rx(sheets, a)), run(() => C.sheets.matchSheet(sheets, a, { legacy: true })), [a, sheets.length], stats, fails);
      // sheetAmounts
      for (const s of sheets) cmp("sheetAmounts", run(() => O.Ix(perDay(s))), run(() => C.cumulative.sheetAmounts(s)), s, stats, fails);
      for (const n of drugNames.concat(["", null, "Mitoxantron", "LIPOSOMAL doxorubicin"])) cmp("cumulativeKey", run(() => O.C_(n)), run(() => C.cumulative.cumulativeKey(n)), n, stats, fails);
      for (const k of ["Doxorubicin", "Idarubicin", "Bleomycin", "Oxaliplatin", "Mitomycin C", "Cisplatin", "constructor"]) cmp("effectiveLimit", run(() => O.L$(k, limits)), run(() => C.cumulative.effectiveLimit(k, limits)), [k, limits], stats, fails);
      // cumulative (calculator copy j$)
      const ctx = { appts, sheets, prior, limits };
      const o = {};
      if (chance(0.5)) o.cnp = pick(cnps.filter(Boolean));
      if (chance(0.3)) o.planned = { Doxorubicin: pick([0, 60, 75]), Oxaliplatin: pick([0, 85]) };
      if (chance(0.3)) { o.excludeCycle = pick([1, 2, 3]); if (chance(0.5)) o.excludeRegimen = pick(regs); }
      if (chance(0.2)) o.excludeApptId = "a" + Math.floor(R() * 8);
      const withForAppt = chance(0.4) && appts.length;
      if (withForAppt) o.forAppt = pick(appts);
      const cod = pick(names);
      const ro = run(() => O.j$(Object.assign({}, ctx, { sheets: (ctx.sheets || []).map(perDay) }), cod, o)), rc = run(() => C.cumulative.cumulativeFor(ctx, cod, { ...o, legacy: true }));
      cmp(withForAppt && !o.cnp ? "cumulativeFor(calc j$, forAppt no cnp: D3 zone)" : "cumulativeFor(calc j$)", ro, rc, { cod, o, appts, sheets, prior, limits }, stats, fails);
      // calea folosită de aplicație (fără `legacy`): identică cu versiunea veche acolo unde O2 și O4 nu
      // intră în joc (nicio fișă pe alt nume, fără CNP dat; avertismentele O4 nu se compară)
      const mism = (a) => { const m = C.sheets.matchSheet(sheets, a); return !!(m && m.mismatch); };
      if (!o.cnp && !appts.some(mism) && !(o.forAppt && mism(o.forAppt))) cmp("cumulativeFor(nou, fără O2/O4)", ro, run(() => { const r = C.cumulative.cumulativeFor(ctx, cod, o); delete r.priorByName; delete r.priorOtherCnp; delete r.priorDiffers; delete r.multiAnthra; delete r.liposomal; r.rows.forEach((x) => delete x.cautionText); return r; }), { cod, o, appts, sheets, prior, limits }, stats, fails);
      if (ro.v && rc.v) for (let i = 0; i < Math.min(ro.v.rows.length, rc.v.rows.length); i++) cmp("describeRow(M$)", run(() => {
        // bleomicina în UI, cu unitatea lângă fiecare număr (decizia din 31.12.2026); restul, exact ca înainte
        const t = O.M$(ro.v.rows[i]);
        return ro.v.rows[i].u !== "unități" ? t : t.replace(" unități", "").replace(/\d+(?:\.\d+)?(?!\d|%|\.)/g, (n) => String(Math.round(Number(n) * 1000)).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0UI");
      }), run(() => C.cumulative.describeCumulativeRow(rc.v.rows[i])), ro.v.rows[i], stats, fails);
    }
    return { stats, fails, d1 };
  };
})();
