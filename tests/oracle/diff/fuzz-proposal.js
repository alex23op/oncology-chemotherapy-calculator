// Comparație pe cazuri aleatoare: propunerea și retragerea ciclului următor
// (versiunea actuală: N7, zx, S$, v_; nucleul nou: src/core/proposal.ts).
(function () {
  // M7 (etapa 4): versiunea programării („v”) e nouă; se scoate înainte de comparația cu versiunea
  // veche și se verifică separat.
  const noV = (t) => (typeof t === "string" ? t.replace(/,"v":\d+/g, "").replace(/"v":\d+,?/g, "") : t);
  function mkRng(seed) {
    let x = seed >>> 0 || 1;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }
  const mem = (init) => { const m = { ...init }; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
  window.__fuzzProposal = function (seed, n) {
    const O = window.__oracle, C = window.__core.proposal;
    const R = mkRng(seed * 7919 + 13);
    const pick = (a) => a[Math.floor(R() * a.length)];
    // Schemele al căror interval s-a schimbat prin decizia medicului (regimen-changes.json; ex. 00721a,
    // 28 → 21 de zile, 07.12.2026) propun altă dată, intenționat: nu intră în comparația exactă.
    const now = new Map(window.__core.data.CANCER_TYPES.flatMap((c) => c.regimens).map((r) => [r.id, r]));
    // și numărul de cicluri (release 2: fazele de întreținere, ex. 00716a 6 → 999 de cicluri)
    // și numele (auditul extern, 13.12.2026: 00723a „AUC5” → „AUC4”; numele intră în programare)
    const sameInterval = (r) => now.has(r.id) && now.get(r.id).schedule === r.schedule && now.get(r.id).cycleLength === r.cycleLength && now.get(r.id).cycles === r.cycles && now.get(r.id).name === r.name;
    // și eticheta protocolului (30.12.2026: dublurile ascunse nu mai adaugă stadiul și linia la numele celei rămase)
    const relabeled = new Set();
    window.__core.catalog.buildCatalog(window.__core.data.CANCER_TYPES).forEach((e) => { if (e.o) relabeled.add(e.id); });
    const regs = window.__oracle.Ln.flatMap((c) => c.regimens).filter((r, i) => i % 9 === 0 && sameInterval(r) && !relabeled.has(r.id));
    const people = ["Popescu Ion", "popescu  ion", "Ionescu Maria", "Stan Ana", "Ștefan Pop"];
    const days = ["2026-12-04", "2026-12-05", "2026-12-07", "2026-12-25", "2026-12-28", "2027-01-02", "2026-02-30", "x"];
    const stats = {}, fails = {};
    const note = (name, bad, input) => {
      stats[name] = (stats[name] || 0) + 1;
      if (bad) { fails[name] = fails[name] || { count: 0, examples: [] }; fails[name].count++; if (fails[name].examples.length < 3) fails[name].examples.push({ input: JSON.stringify(input).slice(0, 1500), diff: bad }); }
    };
    for (let i = 0; i < n; i++) {
      const reg = pick(regs);
      const appts = [];
      const k = Math.floor(R() * 14);
      for (let j = 0; j < k; j++) {
        const other = pick(regs);
        appts.push({
          id: pick(["a" + j, "a" + j, "", "dup", "x y"]),
          cod: pick(people),
          tip: pick(["Cură", "Cură", "Cură", "Consultație"]),
          dur: pick([30, 60, 120, 180, 240, "x", 0]),
          da: pick(days.slice(0, 6)),
          ti: pick(["08:00", "8:30", "10:00", "12:00", "16:30", "17:30", "bad"]),
          st: pick(["programat", "programat", "efectuat", "anulat", "amanat", "redus", "?"]),
          loc: pick([1, 2, 3, 4, 0]),
          pid: pick([reg.id, reg.id, other.id]),
          cn: pick([1, 2, 3, 4, 5]),
          pr: pick([true, undefined, undefined, "true"]),
          tox: pick([undefined, { nausea: 2, rash: 9 }, "x"]),
          an: pick([undefined, [{ n: "CEA", d: 1 }, { x: 1 }]]),
          cyn: pick([undefined, 6, "4", -1]), iv: pick([undefined, 21, 0]), rv: pick([undefined, "", 3, -2]),
        });
      }
      const init = { onco_programator_v1: JSON.stringify(appts) };
      if (R() < 0.3) init.onco_programator_cap = String(pick([1, 2, "x", 0, 6]));
      if (R() < 0.3) init.onco_programator_v1_b = JSON.stringify([{ a: pick(days.slice(0, 6)), b: pick(days.slice(0, 6)) }]);
      if (R() < 0.2) init.onco_programator_v1_hist = "{stricat";
      const t = {
        patient: R() < 0.05 ? undefined : { fullName: pick(people.concat([""])), lastName: "Pop", firstName: "Ion", cycleNumber: pick([1, 2, 3, 5, 8, "2", 0, 2.7]), treatmentDate: pick(days), nextCycleDate: pick([undefined, undefined, ...days]) },
        regimen: R() < 0.05 ? {} : { id: reg.id, name: reg.name },
      };
      const replaceId = pick([undefined, undefined, "a0", "a1", "a2", "nope"]);
      // aceleași valori pentru ora curentă și numerele aleatoare în ambele versiuni
      let tick = 1796367600000 + i;
      const now = () => tick;
      let r = i;
      const rand = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
      const keepNow = Date.now, keepRand = Math.random;
      const a = mem(init), b = mem(init);
      let ro, rc, eo, ec;
      try {
        Date.now = now; r = i; Math.random = rand;
        // o dată imposibilă (30 februarie) e acum refuzată, ca orice text care nu e dată (30.12.2026); versiunea veche o
        // muta în martie, deci primește „x” în locul ei
        const real = (d) => (d === "2026-02-30" ? "x" : d);
        const old = t.patient ? { ...t, patient: { ...t.patient, treatmentDate: real(t.patient.treatmentDate), nextCycleDate: real(t.patient.nextCycleDate) } } : t;
        ro = O.N7(old, a, { replaceId });
      } catch (e) { eo = String(e); } finally { Date.now = keepNow; Math.random = keepRand; }
      try {
        r = i;
        rc = C.proposeNextCycle(t, b, { replaceId, now, rand, legacy: true });
      } catch (e) { ec = String(e); }
      const diff = [];
      if (eo || ec) { if (!(eo && ec)) diff.push("throw " + eo + " / " + ec); }
      else {
        if (noV(JSON.stringify(ro)) !== noV(JSON.stringify(rc))) diff.push("result: " + JSON.stringify(ro).slice(0, 400) + " != " + JSON.stringify(rc).slice(0, 400));
        for (const key of new Set([...Object.keys(a.m), ...Object.keys(b.m)])) if (noV(a.m[key]) !== noV(b.m[key])) diff.push("storage " + key);
        // M7: versiunea propunerii: 1 la o propunere nouă, +1 la una actualizată
        if (rc && rc.status === "ok") {
          const before = (JSON.parse(init.onco_programator_v1 || "[]") || []).find((x) => x && x.id === rc.appt.id);
          const want = rc.update ? (+(before && before.v) || 0) + 1 : 1;
          if (rc.appt.v !== want) diff.push("M7 v " + rc.appt.v + " != " + want);
        }
      }
      note("proposeNextCycle", diff.length ? diff : null, { t, appts, init, replaceId });
      // retragerea
      const id = pick(["a0", "a1", "a3", "dup", "nope", rc && rc.appt ? rc.appt.id : "z"]);
      const a2 = mem(b.m), b2 = mem(b.m);
      let wo, wc;
      try { Date.now = now; r = i; Math.random = rand; wo = O.zx(id, a2, now); } finally { Date.now = keepNow; Math.random = keepRand; }
      r = i;
      wc = C.withdrawProposal(id, b2, now, rand);
      const d2 = [];
      if (wo !== wc) d2.push("result " + wo + " / " + wc);
      for (const key of new Set([...Object.keys(a2.m), ...Object.keys(b2.m)])) if (noV(a2.m[key]) !== noV(b2.m[key])) d2.push("storage " + key);
      note("withdrawProposal", d2.length ? d2 : null, { id, store: b.m });
    }
    return { stats, fails };
  };
})();
