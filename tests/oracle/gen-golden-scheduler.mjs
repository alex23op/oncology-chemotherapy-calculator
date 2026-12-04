// Generates scheduler golden files (pure functions of the scheduler iframe).
//   node tests/oracle/gen-golden-scheduler.mjs
// Each entry stores its input arguments, so the new implementation can replay them.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, vault, writeJson } from "./runner.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "../..");
const HARNESS = path.join(dir, ".cache/harness.html");
const OUT = path.join(root, "tests/golden/scheduler");

const CNP_POP = "1960515400012";
const CNP_POP2 = "2851231123454";
const sheet = (o) => ({
  id: o.id, savedAt: o.savedAt ?? 1764000000000, fullName: o.fullName, cnp: o.cnp ?? "", cycle: o.cycle,
  regimenId: o.regimenId ?? "ac-t-neoadj", regimenName: o.regimenName ?? "AC-T (Neoadjuvant) [Breast Cancer]",
  bsa: o.bsa ?? 1.8, apptId: o.apptId, premeds: [], drugs: o.drugs,
});
const ac = (dox = 108, cyc = 1080) => [
  { name: "Doxorubicin", dose: dox, unit: "mg" },
  { name: "Cyclophosphamide", dose: cyc, unit: "mg" },
];
const ap = (o) => ({
  id: o.id, cod: o.cod, tip: o.tip ?? "Cură", dur: o.dur ?? 180, da: o.da, ti: o.ti ?? "08:00", nt: o.nt ?? "",
  st: o.st ?? "programat", mo: o.mo ?? "", loc: o.loc ?? 1, trat: o.trat ?? "Chimioterapie",
  prot: o.prot ?? "AC-T (Neoadjuvant) [Breast Cancer] (neoadjuvant)", cn: o.cn ?? 0, cyn: o.cyn ?? 0, iv: o.iv,
  rv: o.rv, fin: o.fin ?? false, tox: o.tox, cln: o.cln ?? "", pr: o.pr, an: o.an ?? [], pid: o.pid, upd: o.upd,
});

const appts = [
  // Popescu Ion: two cures done, next due 2026-11-27 (overdue); imaging done 2026-10-01 with re-evaluation at 8 weeks.
  ap({ id: "a1", cod: "Popescu Ion", da: "2026-10-16", st: "efectuat", cn: 1, cyn: 6, iv: 21, pid: "ac-t-neoadj", tox: { nausea: 2, neutropenia: 3 } }),
  ap({ id: "a2", cod: "Popescu Ion", da: "2026-11-06", st: "redus", cn: 2, cyn: 6, iv: 21, pid: "ac-t-neoadj", mo: "neutropenie", cln: "reducere 20%" }),
  ap({ id: "a3", cod: "Popescu Ion", tip: "Imagistică", dur: 30, da: "2026-10-01", st: "efectuat", rv: 8, loc: 0, prot: "", trat: "" }),
  // Ionescu Maria: cure on 2026-12-01 still "programat" (unconfirmed), next one with unchecked analyses on 2026-12-07.
  ap({ id: "b1", cod: "Ionescu Maria", da: "2026-12-01", cn: 1, iv: 14, loc: 2 }),
  ap({ id: "b2", cod: "Ionescu Maria", da: "2026-12-07", ti: "09:00", cn: 2, iv: 14, loc: 2, an: [{ n: "Hemogramă", d: false }, { n: "Creatinină", d: true }] }),
  // Georgescu Ana: proposal from the calculator to confirm.
  ap({ id: "c1", cod: "Georgescu Ana", da: "2026-11-19", st: "efectuat", cn: 2, iv: 21, loc: 1 }),
  ap({ id: "c2", cod: "Georgescu Ana", da: "2026-12-10", cn: 3, iv: 21, pr: true, loc: 1 }),
  // Dumitru Vasile: done, then postponed.
  ap({ id: "d1", cod: "Dumitru Vasile", da: "2026-11-09", st: "efectuat", cn: 1, iv: 21 }),
  ap({ id: "d2", cod: "Dumitru Vasile", da: "2026-11-30", st: "amanat", cn: 2, iv: 21, mo: "febră" }),
  // Stan Elena: first cure long ago, no imaging at all.
  ap({ id: "e1", cod: "Stan Elena", da: "2026-09-01", st: "efectuat", cn: 1, iv: 28 }),
  ap({ id: "e2", cod: "Stan Elena", da: "2026-09-29", st: "efectuat", cn: 2, iv: 28 }),
  // Vasilescu Radu: last cycle done (6 of 6) -> nothing due.
  ap({ id: "f1", cod: "Vasilescu Radu", da: "2026-11-02", st: "efectuat", cn: 6, cyn: 6, iv: 21 }),
  // Busy Monday 2026-12-07 (beds 1-2), for slot finding.
  ap({ id: "g1", cod: "Marin Paul", da: "2026-12-07", ti: "08:00", dur: 240, loc: 1 }),
  ap({ id: "g2", cod: "Toma Irina", da: "2026-12-07", ti: "08:00", dur: 300, loc: 2 }),
  ap({ id: "g3", cod: "Marin Paul", tip: "Consultație", dur: 30, da: "2026-12-07", ti: "13:00", loc: 0 }),
  ap({ id: "g4", cod: "Anulat Test", da: "2026-12-07", ti: "12:00", dur: 120, loc: 1, st: "anulat" }),
];

const sheets = [
  sheet({ id: "s1", fullName: "Popescu Ion", cnp: CNP_POP, cycle: 1, apptId: "a1", drugs: ac() }),
  sheet({ id: "s2", fullName: "Ion Popescu", cnp: CNP_POP, cycle: 2, apptId: "a2", drugs: ac(86.4, 864) }), // name order swapped
  sheet({ id: "s3", fullName: "Georgescu Ana", cnp: "", cycle: 2, drugs: [{ name: "Oxaliplatin", dose: 153, unit: "mg" }], regimenId: "x", regimenName: "AC-T (Neoadjuvant) [Breast Cancer] (neoadjuvant)" }),
  sheet({ id: "s4", fullName: "Popescu Ion", cnp: CNP_POP2, cycle: 1, drugs: ac(), apptId: "zz" }), // homonym, other CNP
  sheet({ id: "s5", fullName: "Dumitru Vasile", cnp: "", cycle: 1, apptId: "d1", bsa: 0, drugs: [{ name: "Epirubicin", dose: 180, unit: "mg" }, { name: "Bleomycin", dose: 30, unit: "units" }] }),
  sheet({ id: "s6", fullName: "Alt Nume", cnp: "", cycle: 3, apptId: "c2", drugs: ac() }), // mismatch for c2
  sheet({ id: "s7", fullName: "Stan Elena", cnp: "", cycle: 1, apptId: "e1", drugs: [{ name: "Liposomal doxorubicin", dose: 70, unit: "mg" }, { name: "Mitomycin C", dose: 18, unit: "mg" }] }),
];
const prior = { "popescu ion": { Doxorubicin: 120 }, "stan elena": { "Mitomycin C": 10 } };
const limits = { Doxorubicin: 400, Bleomycin: 0 };

const app = await openApp(HARNESS);
await vault(app.page);
await app.page.evaluate(() => { location.hash = "#/programari"; });
let frame;
for (let i = 0; i < 60 && !frame; i++) {
  for (const f of app.page.frames()) if (await f.evaluate(() => !!window.__oracleSched).catch(() => false)) frame = f;
  if (!frame) await app.page.waitForTimeout(250);
}
if (!frame) throw new Error("scheduler frame not found");
const err = await frame.evaluate(() => window.__oracleSchedError);
if (err) throw new Error(err);

const res = await frame.evaluate(({ appts, sheets, prior, limits, CNP_POP }) => {
  const S = window.__oracleSched;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const today = S.today();
  const out = { today };
  out.dueList = [today, "2026-11-20", "2026-12-20", "2027-01-15"].map((t) => ({ today: t, out: S.dueList(clone(appts), t) }));
  out.analysisAlerts = [today, "2026-12-01", "2026-12-08"].map((t) => ({ today: t, out: S.analysisAlerts(clone(appts), t) }));
  out.laneLayout = [S.laneLayout(appts.filter((a) => a.da === "2026-12-07"))];
  const q = (o) => ({ target: "2026-12-07", ti: "08:00", dur: 180, cod: "Nou Pacient", beds: 2, ...o });
  const slotQs = [
    q({}), q({ beds: 3 }), q({ target: "2026-12-05" }), q({ target: "2026-12-05", skipWeekends: false }),
    q({ ti: "16:30" }), q({ ti: "17:30", dur: 60 }), q({ dur: 600 }), q({ cod: "Marin Paul", beds: 3 }),
    q({ blocks: [{ id: "b", a: "2026-12-07", b: "2026-12-09", m: "concediu" }] }), q({ maxShift: 0, dur: 660 }),
    q({ openMin: 600, closeMin: 900 }), q({ ti: "07:15", dur: 30 }),
  ];
  out.findSlot = slotQs.map((x) => ({ q: x, out: S.findSlot(clone(appts), x) }));
  let n = 0;
  const newId = () => "n" + ++n;
  out.planSeries = [
    { last: "a2", total: 6 }, { last: "a2", total: 3 }, { last: "c1", total: 5 }, { last: "b2", total: 4 },
  ].map(({ last, total }) => {
    n = 0;
    const l = appts.find((a) => a.id === last);
    return { last, total, out: S.planSeries(clone(appts), clone(l), total, { beds: 2, blocks: [{ id: "x", a: "2026-12-28", b: "2026-12-31", m: "" }], skipWeekends: true, newId }) };
  });
  const raw = [
    ...clone(appts.slice(0, 3)),
    { id: "a1", cod: "Dup Id", da: "2026-12-11", ti: "9:00", dur: "45", st: "x", tip: "Altceva", loc: "2", cn: "3", cyn: "6.7", iv: "21", rv: "", tox: { nausea: 5, vomit: "2", fever: 0.6, bogus: 3 }, an: [{ n: "Hb" }, { x: 1 }, null], pr: "true", fin: 1 },
    { id: "bad<id>", cod: 7, da: "2026-12-11", ti: "10:30" },
    { id: "nodate", da: "11.12.2026", ti: "10:00" }, { id: "notime", da: "2026-12-11", ti: "ora 10" }, null, "text", 5,
  ];
  out.normalizeAppts = { input: raw, out: S.normalizeAppts(raw) };
  const toxIn = [undefined, null, {}, { nausea: 0 }, { nausea: 1, diarrhea: 4, rash: 2 }, { neuropathy: 3.4, alopecia: 2.5, x: 4 }, "grad 2"];
  out.tox = toxIn.map((t) => ({ input: t === undefined ? "__undefined__" : t, clean: S.cleanTox(t), summary: S.toxSummary(t), max: S.maxTox(t) }));
  out.prevWithTox = [["Popescu Ion", "2026-12-04"], ["popescu  ion", "2026-11-06", "08:00"], ["Popescu Ion", "2026-11-06", "09:00", "a2"], ["Nimeni", "2026-12-04"], ["", "2026-12-04"]]
    .map((a) => ({ args: a, out: S.prevWithTox(clone(appts), ...a) }));
  const L = [ap2("m1", 100), ap2("m2", 200), ap2("m3", 300)];
  function ap2(id, upd, x = {}) { return { id, cod: "M", tip: "Cură", da: "2026-12-1" + id.slice(1), ti: "08:00", dur: 60, st: "programat", upd, ...x }; }
  const I = [ap2("m1", 150, { nt: "remote" }), ap2("m2", 100, { nt: "older" }), ap2("m4", 50), ap2("m3", 300, { nt: "same-upd" })];
  out.merge = {
    mergeIncoming: S.mergeAppts(clone(L), clone(I)),
    mergeLocal: S.mergeAppts(clone(L), clone(I), "local"),
    mergeDead: S.mergeAppts(clone(L), clone(I), "incoming", { m2: 200, m4: 10, m3: 400 }),
    compare: S.compareAppts(clone(L), clone(I)),
    sameTrue: S.sameAppts(clone(L), clone(L).reverse()),
    sameFalse: S.sameAppts(clone(L), clone(I)),
    history: S.mergeHistory([{ t: 3, id: "a" }, { t: 1, id: "b" }], [{ t: 2, id: "c" }, { t: 1, id: "b" }], 3),
    patients: S.mergePatients([{ id: "p1", savedAt: 5, n: "old" }, { id: "p2", savedAt: 9 }], [{ id: "p1", savedAt: 6, n: "new" }, { id: "p2", savedAt: 9, n: "tie" }, { id: "" }, null, { id: "p3", savedAt: "x" }]),
    sheets: S.mergeSheets([{ id: "s1", savedAt: 5, cycle: 1, drugs: [] }], [{ id: "s1", savedAt: 6, cycle: "2.9", drugs: [], premeds: [1, "x"] }, { id: 7, savedAt: 1, cycle: 1, drugs: [] }, { id: "nodrugs", cycle: 1 }, { id: "c0", cycle: 0, drugs: [] }]),
  };
  out.matchSheet = appts.map((a) => ({ appt: a.id, out: S.matchSheet(clone(sheets), a) }));
  out.pharmacyRows = ["2026-12-07", "2026-12-10", "2026-11-06"].map((d) => ({ day: d, out: S.pharmacyRows(clone(appts), clone(sheets), d) }));
  const ctx = { appts: clone(appts), sheets: clone(sheets), prior, limits };
  const cq = [
    ["Popescu Ion", {}], ["Popescu Ion", { cnp: CNP_POP }], ["Ion Popescu", { cnp: CNP_POP }], ["Popescu Ion", { forAppt: appts[1] }],
    ["Popescu Ion", { planned: { Doxorubicin: 60 }, excludeCycle: 2, excludeRegimen: "ac-t-neoadj" }], ["Dumitru Vasile", {}],
    ["Stan Elena", {}], ["Georgescu Ana", { forAppt: appts[6] }], ["Nimeni", {}], ["Popescu Ion", { excludeApptId: "a1" }],
  ];
  out.cumulative = cq.map(([cod, o]) => {
    const r = S.cumulativeFor(clone(ctx), cod, clone(o));
    return { cod, o, out: r, text: r.rows.map(S.describeRow) };
  });
  out.cumulativeHelpers = {
    anthraKey: ["Doxorubicin", "doxorubicin hcl", "Liposomal doxorubicin", "Pegylated Doxorubicin", "Epirubicin", "Idarubicin", "MITOXANTRONE", "Bleomycin", "Mitomycin C", "Cisplatin", "", null].map((x) => [x, S.anthraKey(x)]),
    effectiveLimit: ["Doxorubicin", "Epirubicin", "Bleomycin", "Oxaliplatin", "Mitomycin C", "Idarubicin"].map((k) => [k, S.effectiveLimit(k, {}), S.effectiveLimit(k, limits), S.effectiveLimit(k, { [k]: "abc" })]),
    sheetAmounts: sheets.map((s) => [s.id, S.sheetAmounts(s)]),
  };
  out.describeChange = [
    [appts[0], { ...appts[0], da: "2026-10-17", ti: "09:00", st: "redus" }],
    [appts[0], { ...appts[0], tox: { nausea: 3 } }],
    [appts[1], { ...appts[1], cln: "" }],
    [appts[0], appts[0]],
  ].map(([a, b]) => S.describeChange(a, b));
  const day = 864e5, now = Date.parse("2026-12-04T09:00:00+02:00");
  out.backupStatus = [[0, now, 0], [0, now, 5], [now - 3 * day, now, 5], [now - 7 * day, now, 5], [now - 8.5 * day, now, 5], [now - 2 * day, now, 5, 1]].map((a) => ({ args: a, out: S.backupStatus(...a) }));
  out.clean = {
    blocks: S.cleanBlocks([{ id: "b<1>", a: "2026-12-24", b: "2026-12-26", m: "Crăciun" }, { a: "2026-12-31", b: "2027-01-02" }, { a: "x", b: "2026-01-01" }, null, 3]).map((b) => ({ ...b, id: /^\d+$/.test(b.id) ? "<timestamp>" : b.id })),
    limits: [S.cleanLimits({ Doxorubicin: "450", Bleomycin: 0, Epirubicin: -1, Oxaliplatin: "x", Foo: 3 }), S.cleanLimits(null), S.cleanLimits([1])],
    prior: [S.cleanPrior({ "popescu ion": { Doxorubicin: "120", Foo: 3, Bleomycin: 0 }, gol: {}, x: null }), S.cleanPrior("x")],
  };
  out.misc = {
    pk: ["  Ștefan   Țăranu ", "POPESCU Ion", "", null].map((x) => [x, S.pk(x)]),
    weekDays: ["2026-12-04", "2026-12-07", "2026-12-06"].map((d) => [d, S.weekDays(d)]),
    isWeekend: ["2026-12-04", "2026-12-05", "2026-12-06"].map((d) => [d, S.isWeekend(d)]),
    isFinal: [appts[0], appts[11], { fin: true }, { cn: 7, cyn: 6 }].map((a) => S.isFinal(a)),
    TOX: S.TOX, STATUSES: S.STATUSES, ANTHRA: S.ANTHRA, drugLimits: S.drugLimits,
  };
  return out;
}, { appts, sheets, prior, limits, CNP_POP });

// Scheduler helpers not covered above + catalogs.
res.more = await frame.evaluate(({ appts, sheets }) => {
  const S = window.__oracleSched;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const mem = (init) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), dump: () => Object.fromEntries(m) }; };
  const now = Date.parse("2026-12-04T09:00:00+02:00"), day = 864e5;
  const aged = sheets.map((x, i) => ({ ...x, savedAt: now - [1, 10, 29.9, 30, 31, 60, 400][i] * day }));
  const prune = [30, 0, 1, 365].map((days) => { const st = mem({ onco_sheets_v1: JSON.stringify(aged) }); const n = S.pruneSheets(days, st, now); return { days, kept: n, ids: JSON.parse(st.dump().onco_sheets_v1).map((x) => x.id) }; });
  const probe = { id: "p", da: "2026-12-07", ti: "09:00", dur: 60 };
  return {
    pruneSheets: prune,
    nextTarget: appts.filter((a) => a.st === "efectuat" || a.st === "redus").map((a) => [a.id, S.nextTarget(a)]),
    overlaps: appts.filter((a) => a.da === "2026-12-07").map((a) => [a.id, S.overlaps(probe, a)]),
    bedFree: [1, 2, 3].map((b) => [b, S.bedFree(clone(appts), probe, b)]),
    catalogs: { TR: S.TR, ALL: S.ALL, IMUN: S.IMUN, PRE: S.PRE, LUNI: S.LUNI, ZILE: S.ZILE, FIELDS: S.FIELDS, TOX_LABEL: S.TOX_LABEL },
  };
}, { appts, sheets });

// Calculator-side copies (main window): cumulative doses (H4 fix, by CNP), sheet record builder,
// sheet dedupe/upsert, sheet<->appointment matching. Stage 1 must merge these with the scheduler's.
res.calculator = await app.page.evaluate(({ appts, sheets, prior, limits, CNP_POP }) => {
  const O = window.__oracle;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const ctx = { appts: clone(appts), sheets: clone(sheets), prior, limits };
  const cq = [
    ["Popescu Ion", {}], ["Popescu Ion", { cnp: CNP_POP }], ["Ion Popescu", { cnp: CNP_POP }], ["Popescu Ion", { cnp: "2851231123454" }],
    ["Popescu Ion", { planned: { Doxorubicin: 60 }, excludeCycle: 2, excludeRegimen: "ac-t-neoadj", cnp: CNP_POP }],
    ["Popescu Ion", { forAppt: appts[1] }], ["Dumitru Vasile", {}], ["Stan Elena", {}], ["Georgescu Ana", { forAppt: appts[6] }],
    ["Nimeni", {}], ["Popescu Ion", { excludeApptId: "a1" }],
  ];
  const cumulative = cq.map(([cod, o]) => { const r = O.j$(clone(ctx), cod, clone(o)); return { cod, o, out: r, text: r.rows.map(O.M$) }; });
  const matchEq = appts.map((a) => ({ appt: a.id, out: O.Rx(clone(sheets), a) }));
  const helpers = {
    C_: ["Doxorubicin", "Liposomal doxorubicin", "Epirubicin", "Bleomycin", "Mitomycin C", "Cisplatin", ""].map((x) => [x, O.C_(x)]),
    L$: ["Doxorubicin", "Bleomycin", "Oxaliplatin", "Idarubicin"].map((k) => [k, O.L$(k, {}), O.L$(k, limits), O.L$(k, { [k]: 0 })]),
    Ix: sheets.map((x) => [x.id, O.Ix(x)]),
  };
  const sheetData = {
    patient: { fullName: "Popescu Ion", cnp: CNP_POP, cycleNumber: 3, bsa: 1.98, treatmentDate: "2026-12-04" },
    regimen: { id: "ac-t-neoadj", name: "AC-T (Neoadjuvant)" },
    calculatedDrugs: [
      { name: "Doxorubicin", dosage: "60", unit: "mg/m²", route: "IV", day: "Day 1", finalDose: 118.8, calculatedDose: 118.8, solvent: "NS", selectedVolume: 100, administrationDuration: "5-10 minutes" },
      { name: "Carboplatin", dosage: "AUC6", unit: "AUC", route: "IV", day: "Day 1", calculatedDose: 683.3, finalDose: undefined, volume: 250 },
      { name: "Trastuzumab", dosage: "6", unit: "mg/kg", route: "IV", day: "1", finalDose: 480 },
      { name: "X", dosage: "5", unit: "mg/m²/day", finalDose: 0 },
    ],
    premedications: { antiemetics: [{ name: "Ondansetron", dosage: "8", unit: "mg" }], infusionReactionProphylaxis: [{ name: "Difenhidramină" }], gastroprotection: "x", other: [{ name: "Y", dosage: "1" }] },
  };
  const now = Date.parse("2026-12-04T09:00:00+02:00");
  const rec = O.T$(clone(sheetData), "appt-1", now);
  rec.id = rec.id.replace(/-[a-z0-9]+$/, "-<random>");
  const base = clone(sheets);
  const up = (list, x) => O.A$(list, x).map((y) => y.id);
  const dedupe = {
    sameAppt: up(base, { ...base[0], id: "new1", savedAt: 2 }),
    sameNameRegimenCycle: up(base, { ...base[2], id: "new2", apptId: undefined }),
    otherCycle: up(base, { ...base[2], id: "new3", cycle: 9 }),
    sameApptOtherName: up(base, { ...base[0], id: "new4", fullName: "Alt Pacient" }),
    cap: O.A$(Array.from({ length: 505 }, (_, i) => ({ id: "s" + i, fullName: "P" + i, regimenId: "r", cycle: 1 })), { id: "last", fullName: "Z", regimenId: "r", cycle: 1 }).length,
  };
  const dates = ["2026-12-04", "2026-12-04T10:00:00Z", "", null, "04.12.2026", 1764835200000].map((x) => [x, O._$(x)]);
  const tox = [{ nausea: 2.4, x: 3 }, null, { alopecia: 5 }].map((t) => [t, O.D$(t)]);
  return { cumulative, matchSheet: matchEq, helpers, sheetRecord: rec, dedupe, treatmentDate: dates, cleanTox: tox };
}, { appts, sheets, prior, limits, CNP_POP });

writeJson(path.join(OUT, "scheduler-functions.json"), { inputs: { appts, sheets, prior, limits }, results: res });
if (app.errors.length) throw new Error("page errors:\n" + app.errors.join("\n"));
await app.close();
console.log("done; today =", res.today);
