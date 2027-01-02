// In-page differential fuzzer: window.__oracle (oracle) vs window.__core (src/core bundle).
// Alertele dozei finale se compară cu regulile vechi ({ legacy: true }); diferențele O1/M2 sunt
// verificate în src/core/__tests__/engine.test.ts.
// Written by the independent verifier of stage 1; run by tests/oracle/diff/run-diff.mjs.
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

  window.__fuzz = function (seed, N) {
    const O = window.__oracle, C = window.__core;
    const R = mkRng(seed);
    const pick = (a) => a[Math.floor(R() * a.length)];
    const chance = (p) => R() < p;
    const stats = {}, fails = {};
    const regimens = O.Ln.flatMap((g) => g.regimens);
    const allDrugs = regimens.flatMap((r) => r.drugs);
    const limitNames = Object.keys(O.Yf);
    const extraNames = ["Ipilimumab", "Aflibercept", " Bevacizumab ", "Ramucirumab", "Olaparib", "Leucovorin", "Idarubicin", "constructor", "toString", "__proto__", "", "carboplatin", "Doxorubicin liposomal", "Pegylated Liposomal Doxorubicin", "Mitomycin", "Bleomycin", "Ziv-aflibercept", "Trastuzumab deruxtecan", "hasOwnProperty"];
    const names = () => (chance(0.6) ? pick(limitNames) : chance(0.5) ? pick(allDrugs).name : pick(extraNames));
    const units = ["mg/m²", "g/m²", "mg/m²/day", "g/m²/day", "mg/kg", "mg", "AUC", "units", "mg/m2", "", undefined, "mg/day", "IU/m²"];
    const dosages = ["75", "AUC5", "AUC 6", "auc 4.5", "AUC", "AUCx", "75-100", "100-75", "8 loading, then 6", "8/6", "6/6", "", " 175 ", "175mg", "1e3", "0", "-5", "abc", "4,5", "2.3", "1000", "2600", "400", "250", "0.5", "Auc7", "AUC-5", "1,000"];
    const num = () => pick([0, -1, NaN, Infinity, 1e-6, 0.3, 0.5, 1, 1.5, 1.73, 2, 2.2, 3.5, 10, 25, 29.99, 30, 39.99, 40, 44.99, 45, 49.99, 50, 59.99, 60, 80, 124.9, 125, 126, 150, 300, 5000, R() * 3, R() * 200, R() * 2000]);
    const crclVal = () => pick([0, -3, NaN, undefined, null, 5, 10, 20, 29.99, 29.999, 30, 30.0001, 35, 39.99, 40, 44.99, 44.999, 45, 49.5, 49.99, 50, 55, 59.99, 59.999, 60, 60.5, 90, 124.99, 125, 125.01, 200, 300, R() * 150]);
    const schedules = () => pick([...new Set(regimens.map((r) => r.schedule))].concat(["weekly", "WEEKLY", "q3w", "Q14D", "every 14 days", "", undefined, null, "q3w weekly", "q14d", "day 1 q21d", "Continuous infusion 46h"]));
    const durations = ["46 hours", "46h", "2 h", "22h", "10 h", "continuous", "Continuous infusion", "bolus", "IV push", "days 1-5", "Day 1–4", "30 min", "120h", "", undefined];
    const days = ["Day 1", "Days 1-5", "days 1–4", "D1", "1", "1,8", "", undefined];
    const notes = ["", "continuous infusion", "bolus then 2400 mg/m²/day", "over 46h", "x 4 days", undefined];
    const randDrug = () => {
      const base = chance(0.5) ? { ...pick(allDrugs) } : { name: names(), dosage: pick(dosages), unit: pick(units) };
      if (chance(0.3)) base.name = names();
      if (chance(0.3)) base.unit = pick(units);
      if (chance(0.3)) base.dosage = pick(dosages);
      if (chance(0.3)) base.administrationDuration = pick(durations);
      if (chance(0.2)) base.day = pick(days);
      if (chance(0.2)) base.notes = pick(notes);
      if (chance(0.2)) base.route = pick(["PO", "po", "oral", "p.o.", "IV", "IV/PO", "Oral (PO)", "", undefined]);
      return base;
    };

    for (let it = 0; it < N; it++) {
      // ---- patient ----
      {
        const w = pick([num(), R() * 300, 0, -1, NaN]), h = pick([num(), R() * 250, 150, 170]);
        const wu = pick(["kg", "lbs", undefined, "LBS"]), hu = pick(["cm", "inches", undefined]);
        cmp("bsa", run(() => O.bsa(w, h, wu, hu)), run(() => C.patient.bsaDuBois(w, h, wu, hu, { legacy: true })), [w, h, wu, hu], stats, fails);
        const a = pick([num(), R() * 120, 140, 141, 18]), cr = pick([num(), R() * 3, R() * 300, 88.4]);
        const sx = pick(["male", "female", "", undefined, "other"]), cu = pick(["mg/dL", "μmol/L", "umol/L", undefined]);
        cmp("crcl", run(() => O.crcl(a, w, cr, sx, wu, cu)), run(() => C.patient.crclCockcroftGault(a, w, cr, sx, wu, cu, { legacy: true })), [a, w, cr, sx, wu, cu], stats, fails);
        cmp("weightKg", run(() => O.nd(w, wu)), run(() => C.patient.weightKg(w, wu)), [w, wu], stats, fails);
        const sv = () => pick(["", " ", "abc", "1e3", "0x10", " 75 ", "75,5", "-5", "0", "0.0", "70", "150.01", "500.01", "0.99", "9.99", "250.01", "49.99", "17.99", "75.01", "120.01", "0.09", "15.01", "8.8", "1326", "1327", String(R() * 600), undefined, null, 0, 70, NaN, "NaN", "Infinity"]);
        const pin = {};
        for (const k of ["weight", "height", "age", "creatinine"]) if (chance(0.8)) pin[k] = sv();
        if (chance(0.5)) pin.weightUnit = pick(["kg", "lbs"]);
        if (chance(0.5)) pin.heightUnit = pick(["cm", "inches"]);
        if (chance(0.5)) pin.creatinineUnit = pick(["mg/dL", "μmol/L"]);
        if (chance(0.6)) pin.bsa = pick([0, 0.49, 0.5, 3.5, 3.51, NaN, R() * 4, "1.2"]);
        if (chance(0.6)) pin.creatinineClearance = pick([0, 4.99, 5, 29.99, 30, 59.99, 60, NaN, R() * 120, "45"]);
        cmp("validatePatient", run(() => O.a9(pin)), run(() => C.patient.validatePatient(pin, { legacy: true })), pin, stats, fails);
        const pin2 = chance(0.1) ? pick([null, undefined, 0, "", "x"]) : pin;
        cmp("validatePatientSafe", run(() => O.__ocValid(pin2)), run(() => C.patient.validatePatientSafe(pin2, { legacy: true })), pin2, stats, fails);
      }
      // ---- CNP & names ----
      {
        let s = "";
        const len = pick([13, 13, 13, 12, 14, 0, 20]);
        for (let i = 0; i < len; i++) s += chance(0.95) ? String(Math.floor(R() * 10)) : pick([" ", "-", "a", "."]);
        if (chance(0.5) && len === 13) {
          // build a plausible CNP and fix checksum sometimes
          const sx = pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
          const yy = String(Math.floor(R() * 100)).padStart(2, "0"), mm = String(pick([1, 2, 2, 12, 13, 0, Math.floor(R() * 12) + 1])).padStart(2, "0");
          const dd = String(pick([1, 28, 29, 30, 31, 0, 32, Math.floor(R() * 28) + 1])).padStart(2, "0");
          const cc = String(pick([1, 46, 47, 51, 52, 53, 0, 40, 50, Math.floor(R() * 60)])).padStart(2, "0");
          const nnn = String(Math.floor(R() * 1000)).padStart(3, "0");
          const f12 = sx + yy + mm + dd + cc + nnn;
          const W = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];
          let e = W.reduce((n, w, i) => n + w * Number(f12[i]), 0) % 11; if (e === 10) e = 1;
          s = f12 + (chance(0.8) ? e : Math.floor(R() * 10));
        }
        const inp = chance(0.05) ? pick([null, undefined, ""]) : s;
        cmp("sanitizeCnp", run(() => O.JA(inp)), run(() => C.patient.sanitizeCnp(inp)), inp, stats, fails);
        const ro = run(() => O.ch(inp)), rc = run(() => C.patient.validateCnp(inp));
        // D4 (auditul extern, 13.12.2026): codurile de județ 47 și 48 (fostele sectoare 7 și 8) sunt valide
        const d4 = ro.v && ro.v.reason === "county" && ["47", "48"].includes(String(C.patient.sanitizeCnp(inp)).slice(7, 9));
        cmp(d4 ? "validateCnp (D4 zone)" : "validateCnp", ro, rc, inp, stats, fails);
        cmp(d4 ? "cnpMessage (D4 zone)" : "cnpMessage", run(() => O.px(ro.v && ro.v.reason)), run(() => C.patient.cnpMessage(rc.v && rc.v.reason)), inp, stats, fails);
        const nm = pick(["Popescu Ion", " Ion  Popescu ", "Ștefan Țepeș", "O'Brien-Smith", "Ana<script>", "onclick=alert(1)", "javascript:x", "Zoë́", "1234", "a\tb\nc", "", null, 5, "Иван", "李", "José María", "x’y", "Dr. Who"]);
        cmp("sanitizeText", run(() => O.o9(nm)), run(() => C.patient.sanitizeText(nm)), nm, stats, fails);
        cmp("sanitizeName", run(() => O.s9(nm)), run(() => C.patient.sanitizeName(nm)), nm, stats, fails);
        const f1 = pick(["Ion", " Ion ", "", "  "]), l1 = pick(["Popescu", "", " Pop "]);
        cmp("fullName", run(() => O.Wf(f1, l1)), run(() => C.patient.fullName(f1, l1)), [f1, l1], stats, fails);
        const who = chance(0.1) ? null : { cnp: pick(["", "196-05-15", s, undefined, 123]), fullName: pick(["Popescu Ion", " Ștefan  Ț ", "", undefined, 7]) };
        cmp("patientIdentity", run(() => O.__ocWho(who)), run(() => C.patient.patientIdentity(who)), who, stats, fails);
        cmp("nameKey", run(() => O.Tt(nm)), run(() => C.text.nameKey(nm)), nm, stats, fails);
      }
      // ---- limits ----
      {
        const nmx = names(), val = pick([num(), R() * 3000, 75, 75.0000001, 80, 80.01, 175, 175.01, 600, 600.01, 2600, 2600.01, 4, 2.3, 1000, 8000, 400, 250]);
        const D = chance(0.6) ? { administrationDuration: pick(durations), notes: pick(notes), unit: pick(units), day: pick(days) } : undefined;
        const sc = schedules();
        cmp("checkMaxDose", run(() => O.R$(nmx, val, sc, D)), run(() => C.dose.checkMaxDose(nmx, val, sc, D)), [nmx, val, sc, D], stats, fails);
        cmp("hasNoLimit", run(() => O.__ocNoLimit(nmx)), run(() => C.dose.hasNoLimit(nmx)), nmx, stats, fails);
      }
      // ---- per-drug dose ----
      {
        const d = randDrug();
        const bsa = pick([num(), 1.7, 1.9, 2, R() * 2.5]), wt = pick([num(), 70, R() * 150]), age = pick([55, 80, 0, NaN]);
        const crcl = crclVal(), sc = schedules();
        cmp("calculateDrugDose", run(() => O.W$(d, bsa, wt, age, crcl, sc)), run(() => C.dose.calculateDrugDose(d, { bsa, weight: wt, age, crcl }, sc, { legacy: true })), [d, bsa, wt, crcl, sc], stats, fails);
        const dose = pick([num(), 100, R() * 2000]);
        cmp("renalSuggestedDose", run(() => O.H$(dose, crcl, d)), run(() => C.original.renalSuggestedDose(dose, crcl, d)), [dose, crcl, d.name], stats, fails);
        const sug = run(() => O.H$(dose, crcl, d)).v;
        cmp("renalNotes", run(() => O.__ocRenal(d, crcl, dose, sug)), run(() => C.original.renalNotes(d, crcl, dose, sug)), [d, crcl, dose, sug], stats, fails);
        cmp("isAucDose(truthy)", run(() => !!O.$y(d)), run(() => !!C.dose.isAucDose(d)), d, stats, fails);
        const auc = pick([5, 6, 0, NaN, 7.5]);
        cmp("calvertDose", run(() => O.U$(d, auc, crcl)), run(() => C.dose.calvertDose(d, auc, crcl)), [d, auc, crcl], stats, fails);
        const ds = { dosage: chance(0.8) ? pick(dosages.concat(["75 - 100", "4,5-6", "75–100", " 8 mg/kg loading then 6", "8 / 6", "1-2-3", "loading 8 then 6", "8 LOADING, THEN 6"])) : pick([undefined, null, 75]) };
        const cy = pick([1, 2, 0, -1, 3, undefined, NaN, "2"]);
        const so = run(() => O.Y$(ds, cy)), sc2 = run(() => C.dose.choiceSpecFor(ds, cy));
        cmp("choiceSpecFor", so, sc2, [ds, cy], stats, fails);
        if (so.v) {
          const v = pick([so.v.options[0].value, so.v.options[1].value, (so.v.options[0].value + so.v.options[1].value) / 2, 0, -1, NaN, Infinity, 99999, String(so.v.options[0].value), so.v.options[0].value + 1e-12]);
          cmp("isValidChoice", run(() => O.mh(so.v, v)), run(() => C.dose.isValidChoice(so.v, v)), [so.v, v], stats, fails);
        }
      }
      // ---- regimen pipeline + final-dose checks ----
      {
        const t = chance(0.85) ? pick(regimens) : { id: "synthetic", schedule: schedules(), drugs: Array.from({ length: 1 + Math.floor(R() * 4) }, randDrug) };
        const bsa = pick([num(), 1.6, 1.8, 2, 2.2, R() * 2.6]), wt = pick([num(), 45, 70, 120, R() * 150]), age = pick([30, 70, 80]);
        const crcl = crclVal();
        const cyc = pick([1, 2, 3, 0, undefined]);
        const H = {};
        t.drugs.forEach((G, i) => {
          if (chance(0.6)) {
            const sp = O.Y$(G, 1);
            H[`${t.id}|${i}`] = sp && chance(0.8) ? pick(sp.options).value : pick([0, -1, 99999, NaN, "75", 75, 6, 8, Infinity]);
          }
        });
        const ro = run(() => O.drugs(t, bsa, wt, age, crcl, H, cyc || 1)); // oracle: I = cycleNumber || 1
        const rc = run(() => C.dose.calculateRegimen(t, { bsa, weight: wt, age, crcl }, H, cyc || 1, { legacy: true }));
        cmp("calculateRegimen", ro, rc, { id: t.id, bsa, wt, crcl, H, cyc }, stats, fails);
        if (ro.v && rc.v) {
          const cxs = [{ bsa, weight: wt, crcl, schedule: t.schedule }, { bsa: pick([0, 1.5, 2.5]), weight: pick([0, 60]), crcl: pick([0, 30, 200]), schedule: schedules() }, null];
          ro.v.forEach((Go, i) => {
            const Gc = rc.v[i];
            // random edits applied identically to both
            const ed = {};
            if (chance(0.7)) ed.finalDose = pick([Go.calculatedDose * pick([0.8, 1, 1.0001, 1.04, 1.1, 1.25, 2]), Math.round(Go.calculatedDose * 10) / 10 + pick([0.04, 0.05, 0.06, -0.05]), 0, -1, NaN, "abc", "12.5", undefined, R() * 3000]);
            if (chance(0.4)) ed.selectedVolume = pick([0, 50, 100, 250, 500, 1000, undefined, "250", NaN]);
            if (chance(0.1)) ed.volume = pick([250, 500, undefined]);
            if (chance(0.1)) ed.pendingChoice = pick([true, false]);
            if (chance(0.1)) ed.originalDosage = pick(["300", "300,5", undefined, "abc"]);
            if (chance(0.1)) ed.doseAlert = pick([undefined, { isExceeded: true, warning: "x", suggestedAction: "y" }]);
            const Eo = { ...Go, ...ed }, Ec = { ...Gc, ...ed };
            const cx = pick(cxs);
            cmp("finalDoseAlert", run(() => O.__ocFinalAlert(Eo, cx)), run(() => C.dose.finalDoseAlert(Ec, cx, { legacy: true })), [Eo.drug.name, ed, cx], stats, fails);
            cmp("finalDoseChecks", run(() => O.__ocChecks(Eo, cx)), run(() => C.dose.finalDoseChecks(Ec, cx, { legacy: true })), [Eo.drug.name, ed, cx], stats, fails);
            cmp("sheetNote", run(() => O.__ocNotes(Eo, cx)), run(() => C.dose.sheetNote(Ec, cx, { legacy: true })), [Eo.drug.name, ed, cx], stats, fails);
          });
        }
      }
      // ---- catalog ----
      {
        const sc = chance(0.5) ? schedules() : pick(["q 3 w", "q2w", "Q21D", "every 2 weeks", "every 10 days", "21-day cycle", "14 days on, 7 days off", "2 weeks on / 1 week off", "weekly continuous", "Weekly", "daily weekly", "", "q3 weeks", "biweekly", "every 3 weeks x4", "qd", "q 21 d"]);
        const cl = pick([undefined, 0, 21, 28, "14", null]);
        const r = { schedule: sc, cycleLength: cl };
        cmp("cycleIntervalDays", run(() => O.tb(r)), run(() => C.catalog.cycleIntervalDays(r)), r, stats, fails);
      }
    }
    // catalog on random regimen sets (few, heavy)
    for (let it = 0; it < Math.max(5, N / 200); it++) {
      const types = O.Ln.map((g) => ({ ...g, regimens: g.regimens.filter(() => chance(0.5)).map((r) => {
        const x = { ...r };
        if (chance(0.2)) x.subtype = pick(["Colorectal", "GTN", "HCC", undefined, "", "constructor"]);
        if (chance(0.2)) x.cycles = pick([null, undefined, 0, "4-6", 6]);
        if (chance(0.2)) x.drugs = x.drugs.map((d) => ({ ...d, drugClass: pick(["chemotherapy", "hormone", "targeted", "immunotherapy", undefined]) }));
        if (chance(0.1)) x.drugs = [];
        return x;
      }) }));
      // duplicate some names to exercise label disambiguation
      if (types[0].regimens.length) types[0].regimens.push({ ...types[0].regimens[0], id: types[0].regimens[0].id + "-dup" });
      cmp("buildCatalog", run(() => O.AT(types)), run(() => C.catalog.buildCatalog(types)), "random types", stats, fails);
    }
    return { stats, fails };
  };

  // ---- sheets / cumulative (calculator copies: Rx, A$, T$, Ix, j$, C_, L$, M$, F$, P$, _$) ----
  window.__fuzzSheets = function (seed, N) {
    const O = window.__oracle, C = window.__core;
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
      // upsert (A$) — D1 intended
      const s = mkSheet(100); s.id = "new";
      if (chance(0.5) && sheets.length) { const b = pick(sheets); s.fullName = chance(0.5) ? b.fullName : s.fullName; s.regimenId = b.regimenId; s.cycle = b.cycle; if (chance(0.5)) s.apptId = b.apptId; }
      const uo = run(() => O.A$(sheets, s).map((x) => x.id + "@" + sheets.indexOf(x))), uc = run(() => C.sheets.upsertSheet(sheets, s).map((x) => x.id + "@" + sheets.indexOf(x)));
      const tmp = [];
      if (uo.err || uc.err) tmp.push("throw"); else eq(uo.v, uc.v, "", tmp);
      stats.upsertSheet = (stats.upsertSheet || 0) + 1;
      if (tmp.length) {
        // explain by D1: every sheet kept by core but removed by oracle must be a same-name sheet with a different non-empty CNP
        const keptExtra = sheets.filter((x) => !O.A$(sheets, s).includes(x) && C.sheets.upsertSheet(sheets, s).includes(x));
        const removedExtra = sheets.filter((x) => O.A$(sheets, s).includes(x) && !C.sheets.upsertSheet(sheets, s).includes(x));
        const explained = !removedExtra.length && keptExtra.every((x) => x.cnp && s.cnp && x.cnp !== s.cnp && O.Tt(x.fullName) === O.Tt(s.fullName));
        if (explained) { d1.count++; if (d1.examples.length < 1) d1.examples.push({ s, keptExtra }); }
        else { fails.upsertSheet = fails.upsertSheet || { count: 0, examples: [] }; fails.upsertSheet.count++; if (fails.upsertSheet.examples.length < 3) fails.upsertSheet.examples.push({ input: safe({ s, sheets }), diff: tmp }); }
      }
      // cap
      // toIsoDay
      const td = pick(["2026-12-04", "2026-12-04T23:30:00Z", "2026-1-4", "04.12.2026", 1764835200000, 0, "", null, undefined, "garbage", new Date(2026, 0, 31), "2026-13-45", " 2026-12-04", "2026-12-04xyz", true]);
      cmp("toIsoDay", run(() => O._$(td)), run(() => C.text.toIsoDay(td)), String(td), stats, fails);
      // buildSheetRecord (T$) with fixed random
      const src = {
        patient: chance(0.1) ? undefined : { fullName: pick(names.concat([undefined])), cnp: pick(cnps), cycleNumber: pick([1, "3", 0, undefined, "x", 2.5]), bsa: pick([1.8, "1.9", 0, -1, undefined, "abc"]), treatmentDate: td },
        regimen: chance(0.1) ? undefined : { id: pick(regs.concat([undefined])), name: pick(regNames.concat([undefined])) },
        calculatedDrugs: chance(0.1) ? undefined : Array.from({ length: Math.floor(R() * 4) }, () => ({ name: pick(drugNames), dosage: pick(["60", "AUC5", undefined]), unit: pick(["mg/m²", "AUC", "mg/kg", "mg", "mg/m²/day", "units", undefined, "g/m²", "mg/kg/day", ""]), finalDose: pick([100, undefined, null, 0, "12", NaN]), calculatedDose: pick([90, undefined, "x"]), route: pick(["IV", undefined]), day: pick(["D1", undefined]), solvent: pick(["NS", undefined]), selectedVolume: pick([100, undefined, null, 0]), volume: pick([250, undefined]), administrationDuration: pick(["1h", undefined]) })),
        premedications: chance(0.3) ? undefined : { antiemetics: pick([[{ name: "Ondansetron", dosage: "8", unit: "mg" }], "x", [], [{ name: "A" }, { dosage: "1" }, {}]]), other: [{ name: "Y", dosage: "1", unit: "" }], gastroprotection: pick([undefined, [{ name: "Omeprazol", dosage: "20", unit: "mg" }]]) },
      };
      const now = 1764835200000 + it;
      const save = Math.random; Math.random = () => 0.123456789;
      const bo = run(() => O.T$(src, "appt-" + (it % 3), now)), bc = run(() => C.sheets.buildSheetRecord(src, "appt-" + (it % 3), now, Math.random));
      Math.random = save;
      // auditul 2 (N13): premedicația fără rânduri goale și fără dubluri
      if (bo.v && Array.isArray(bo.v.premeds)) bo.v.premeds = [...new Set(bo.v.premeds.filter(Boolean))];
      cmp("buildSheetRecord", bo, bc, src, stats, fails);
    }
    // loadCumulativeContext vs F$ and saver vs P$ with fake storage
    for (let it = 0; it < N / 4; it++) {
      const vals = [undefined, "", "null", "[]", "{}", "garbage", "5", '"str"', JSON.stringify([{ id: "a1", tip: "Cură" }]), JSON.stringify({ a: 1 }), "true"];
      const m = { onco_programator_v1: pick(vals), onco_sheets_v1: pick(vals), onco_programator_v1_lim: pick(vals), onco_programator_v1_prior: pick(vals) };
      const st = { getItem: (k) => (m[k] === undefined ? null : m[k]), setItem: () => {} };
      cmp("loadCumulativeContext", run(() => cleanCtx(O.F$(st))), run(() => C.cumulative.loadCumulativeContext(st, { legacy: true })), m, stats, fails);
    }
    return { stats, fails, d1 };
  };
})();
