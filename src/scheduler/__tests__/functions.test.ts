 
// Funcțiile programatorului (src/scheduler) față de versiunea actuală: aceleași apeluri ca în
// tests/oracle/gen-golden-scheduler.mjs, cu rezultatele din tests/golden/scheduler.
import { describe, expect, it } from "vitest";
import { diff, numereNoi, plain, readGolden, withO2, withoutO4 } from "../../core/__tests__/golden";
import * as L from "../logic";
import * as S from "../sheets";
import * as C from "../cumulative";
import * as P from "../patients";
import { DRUG_LIMITS } from "../../core/data";

const G = readGolden("scheduler/scheduler-functions.json");
const { appts, sheets, prior, limits } = G.inputs;
const R = withO2(G.results); // O2: diferența decisă, aplicată explicit (golden.ts)
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const check = (name: string, got: unknown, want: unknown) => {
  const e = diff(plain(got), want, name);
  expect(e).toEqual([]);
};

describe("programatorul: funcțiile, identice cu versiunea actuală", () => {
  it("scadențe, alerte de analize, coloane", () => {
    for (const r of R.dueList) check(`dueList ${r.today}`, L.dueList(clone(appts), r.today), r.out);
    for (const r of R.analysisAlerts) check(`analysisAlerts ${r.today}`, L.analysisAlerts(clone(appts), r.today), r.out);
    check("laneLayout", [L.laneLayout(appts.filter((a: any) => a.da === "2026-12-07"))], R.laneLayout);
  });
  it("locul liber și seria", () => {
    for (const r of R.findSlot) check(`findSlot ${JSON.stringify(r.q)}`, L.findSlot(clone(appts), { ...r.q, skipHolidays: false }), r.out);
    for (const r of R.planSeries) {
      let n = 0;
      const last = appts.find((a: any) => a.id === r.last);
      const out = L.planSeries(clone(appts), clone(last), r.total, { beds: 2, blocks: [{ id: "x", a: "2026-12-28", b: "2026-12-31", m: "" }], skipWeekends: true, skipHolidays: false, newId: () => "n" + ++n });
      check(`planSeries ${r.last}`, out, r.out);
    }
  });
  it("datele programărilor, toxicitatea, istoricul, combinarea", () => {
    // un id dublat primește un id nou, din ceas și aleator: se compară doar că e nou
    const na = L.normalizeAppts(clone(R.normalizeAppts.input));
    const want = clone(R.normalizeAppts.out);
    expect(na.ok[3].id).not.toBe("a1");
    na.ok[3].id = want.ok[3].id;
    check("normalizeAppts", na, want);
    for (const r of R.tox) {
      const t = r.input === "__undefined__" ? undefined : r.input;
      check("tox", { input: r.input, clean: L.cleanTox(t), summary: L.toxSummary(t), max: L.maxTox(t) }, r);
    }
    for (const r of R.prevWithTox) check(`prevWithTox ${r.args}`, (L.prevWithTox as any)(clone(appts), ...r.args), r.out);
    const ap2 = (id: string, upd: number, x = {}) => ({ id, cod: "M", tip: "Cură", da: "2026-12-1" + id.slice(1), ti: "08:00", dur: 60, st: "programat", upd, ...x });
    const Lc = [ap2("m1", 100), ap2("m2", 200), ap2("m3", 300)];
    const I = [ap2("m1", 150, { nt: "remote" }), ap2("m2", 100, { nt: "older" }), ap2("m4", 50), ap2("m3", 300, { nt: "same-upd" })];
    check("merge", {
      mergeIncoming: L.mergeAppts(clone(Lc), clone(I)),
      mergeLocal: L.mergeAppts(clone(Lc), clone(I), "local"),
      mergeDead: L.mergeAppts(clone(Lc), clone(I), "incoming", { m2: 200, m4: 10, m3: 400 }),
      compare: L.compareAppts(clone(Lc), clone(I)),
      sameTrue: L.sameAppts(clone(Lc), clone(Lc).reverse()),
      sameFalse: L.sameAppts(clone(Lc), clone(I)),
      history: L.mergeHistory([{ t: 3, id: "a" }, { t: 1, id: "b" }], [{ t: 2, id: "c" }, { t: 1, id: "b" }], 3),
      patients: P.mergePatients([{ id: "p1", savedAt: 5, n: "old" }, { id: "p2", savedAt: 9 }] as any, [{ id: "p1", savedAt: 6, n: "new" }, { id: "p2", savedAt: 9, n: "tie" }, { id: "" }, null, { id: "p3", savedAt: "x" }] as any),
      sheets: S.mergeSheets([{ id: "s1", savedAt: 5, cycle: 1, drugs: [] }], [{ id: "s1", savedAt: 6, cycle: "2.9", drugs: [], premeds: [1, "x"] }, { id: 7, savedAt: 1, cycle: 1, drugs: [] }, { id: "nodrugs", cycle: 1 }, { id: "c0", cycle: 0, drugs: [] }]),
    }, R.merge);
    const changes = [
      [appts[0], { ...appts[0], da: "2026-10-17", ti: "09:00", st: "redus" }],
      [appts[0], { ...appts[0], tox: { nausea: 3 } }],
      [appts[1], { ...appts[1], cln: "" }],
      [appts[0], appts[0]],
    ];
    check("describeChange", changes.map(([a, b]) => L.describeChange(a, b)), R.describeChange);
    for (const r of R.backupStatus) check(`backupStatus ${r.args}`, (L.backupStatus as any)(...r.args), r.out);
  });
  it("fișele, lista pentru farmacie, dozele cumulative", () => {
    for (const r of R.matchSheet) check(`matchSheet ${r.appt}`, S.matchSheet(clone(sheets), appts.find((a: any) => a.id === r.appt)), r.out);
    for (const r of R.pharmacyRows) check(`pharmacyRows ${r.day}`, S.pharmacyRows(clone(appts), clone(sheets), r.day), r.out);
    const ctx = () => ({ appts: clone(appts), sheets: clone(sheets), prior, limits });
    for (const r of R.cumulative) {
      const out = withoutO4(C.cumulativeFor(ctx(), r.cod, clone(r.o)));
      check(`cumulative ${r.cod}`, { out, text: out.rows.map(C.describeRow) }, { out: r.out, text: numereNoi(r.text) });
    }
    const h = R.cumulativeHelpers;
    check("anthraKey", h.anthraKey.map(([x]: any) => [x, C.anthraKey(x)]), h.anthraKey);
    check("effectiveLimit", h.effectiveLimit.map(([k]: any) => [k, C.effectiveLimit(k, {}), C.effectiveLimit(k, limits), C.effectiveLimit(k, { [k]: "abc" })]), h.effectiveLimit);
    check("sheetAmounts", sheets.map((s: any) => [s.id, C.sheetAmounts(s)]), h.sheetAmounts);
  });
  it("funcții mărunte și cataloage", () => {
    const m = R.misc;
    check("pk", m.pk.map(([x]: any) => [x, L.pk(x)]), m.pk);
    check("weekDays", m.weekDays.map(([d]: any) => [d, L.weekDays(d)]), m.weekDays);
    check("isWeekend", m.isWeekend.map(([d]: any) => [d, L.isWeekend(d)]), m.isWeekend);
    check("isFinal", [appts[0], appts[11], { fin: true }, { cn: 7, cyn: 6 }].map((a) => L.isFinal(a)), m.isFinal);
    check("TOX", { TOX: L.TOX, STATUSES: L.STATUSES, ANTHRA: C.ANTHRA }, { TOX: m.TOX, STATUSES: m.STATUSES, ANTHRA: m.ANTHRA });
    // limitele de doză ale programatorului sunt acum cele din src/core/data; pentru cumulative contează
    // doar doza maximă cumulativă, care nu s-a schimbat
    const cum = (lim: Record<string, any>) => Object.fromEntries(Object.entries(lim).filter(([, v]) => v.maxCumulative).map(([k, v]) => [k, [v.maxCumulative, v.unit]]));
    check("maxCumulative", cum(DRUG_LIMITS), cum(m.drugLimits));
    const more = R.more;
    const probe = { id: "p", da: "2026-12-07", ti: "09:00", dur: 60 };
    check("nextTarget", appts.filter((a: any) => a.st === "efectuat" || a.st === "redus").map((a: any) => [a.id, L.nextTarget(a)]), more.nextTarget);
    check("overlaps", appts.filter((a: any) => a.da === "2026-12-07").map((a: any) => [a.id, L.overlaps(probe, a)]), more.overlaps);
    check("bedFree", [1, 2, 3].map((b) => [b, L.bedFree(clone(appts), probe, b)]), more.bedFree);
    check("catalogs", { TR: L.TR, ALL: L.ALL, LUNI: L.LUNI, ZILE: L.ZILE, FIELDS: L.FIELDS, TOX_LABEL: L.TOX_LABEL }, { TR: more.catalogs.TR, ALL: more.catalogs.ALL, LUNI: more.catalogs.LUNI, ZILE: more.catalogs.ZILE, FIELDS: more.catalogs.FIELDS, TOX_LABEL: more.catalogs.TOX_LABEL });
  });
});

describe("deciziile etapei 3", () => {
  it("O3: „Toate ciclurile” nu propune date din trecut; primul ciclu cel mai devreme azi, întârzierea afișată", () => {
    const last = { id: "r1", cod: "Radu Cristian", tip: "Cură", da: "2026-10-01", ti: "08:00", dur: 180, st: "efectuat", cn: 1, iv: 21, loc: 1, an: [] };
    let n = 0;
    const plan = L.planSeries([last], last, 4, { beds: 2, blocks: [], today: "2026-12-04", newId: () => "n" + ++n });
    expect(plan.map((x: any) => x.appt.da)).toEqual(["2026-12-04", "2026-12-28", "2027-01-18"]); // 25.12 e sărbătoare (auditul 2)
    expect(plan[0].late).toEqual({ due: "2026-10-22", days: 43 });
    expect(plan[1].late).toBeUndefined();
    // azi, la 09:30: nu se propune o oră care a trecut
    const p0 = L.planSeries([last], last, 2, { beds: 2, blocks: [], today: "2026-12-04", nowMin: 570, newId: () => "k" });
    expect([p0[0].appt.da, p0[0].appt.ti]).toEqual(["2026-12-04", "09:30"]);
    // seara: ziua următoare lucrătoare
    const p1 = L.planSeries([last], last, 2, { beds: 2, blocks: [], today: "2026-12-04", nowMin: 1000, newId: () => "k" });
    expect(p1[0].appt.da).toBe("2026-12-07");
    // fără întârziere: ca acum
    const fresh = { ...last, da: "2026-12-01" };
    const p2 = L.planSeries([fresh], fresh, 2, { beds: 2, blocks: [], today: "2026-12-04", newId: () => "m" });
    expect(p2[0].appt.da).toBe("2026-12-22");
    expect(p2[0].late).toBeUndefined();
  });
});

describe("O2: fișă pe alt nume", () => {
  const sheet = (id: string, apptId: string, fullName: string) => ({ id, apptId, fullName, cnp: "", cycle: 1, regimenId: "ac", regimenName: "AC", bsa: 2, savedAt: 1, drugs: [{ name: "Doxorubicin", dose: 120, unit: "mg" }] });
  const appt = (id: string, st: string, da: string) => ({ id, cod: "Popescu Ion", tip: "Cură", st, da, ti: "08:00", dur: 60, cn: 1, pid: "ac" });
  it("dozele dintr-o fișă legată de programare, dar pe alt nume, nu se adună; apare numărul lor", () => {
    const ctx = { appts: [appt("a1", "efectuat", "2026-11-01"), appt("a2", "efectuat", "2026-11-22")], sheets: [sheet("s1", "a1", "Popescu Ion"), sheet("s2", "a2", "Alt Nume")], prior: {}, limits: {} };
    const r = C.cumulativeFor(ctx, "Popescu Ion");
    expect(r.rows[0].done).toBe(60);
    expect(r.otherName).toBe(1);
    const planned = C.cumulativeFor({ ...ctx, appts: [appt("a1", "efectuat", "2026-11-01")] }, "Popescu Ion", { forAppt: appt("a2", "programat", "2026-11-22") as any });
    expect(planned.rows[0]).toMatchObject({ done: 60, planned: 0 });
    expect(planned.otherName).toBe(1);
  });
  it("același CNP pe fișă: același pacient (numele scris altfel), dozele se adună", () => {
    const s2 = { ...sheet("s2", "a2", "Popescu Ion Vasile"), cnp: "1960515400004" };
    const ctx = { appts: [appt("a1", "efectuat", "2026-11-01"), appt("a2", "efectuat", "2026-11-22")], sheets: [sheet("s1", "a1", "Popescu Ion"), s2], prior: {}, limits: {} };
    const r = C.cumulativeFor(ctx, "Popescu Ion", { cnp: "1960515400004" });
    expect(r.rows[0].done).toBe(120);
    expect(r.otherName).toBeUndefined();
    // fără CNP dat: nu se știe, deci avertisment
    expect(C.cumulativeFor(ctx, "Popescu Ion").otherName).toBe(1);
  });
});

describe("etapa 4", () => {
  const ap = (id: string, o: Record<string, unknown> = {}) => ({ id, cod: "M", tip: "Cură", da: "2026-12-10", ti: "08:00", dur: 60, st: "programat", ...o });
  it("M7: la combinare câștigă versiunea mai mare, chiar dacă ceasul calculatorului e în urmă", () => {
    // calculatorul B are ceasul cu o oră în urmă, dar a modificat după A (versiunea 3 față de 2)
    const local = [ap("a", { v: 2, upd: 2000, nt: "A" })];
    const incoming = [ap("a", { v: 3, upd: 1000, nt: "B" })];
    expect(L.mergeAppts(local, incoming)[0].nt).toBe("B");
    expect(L.mergeAppts(incoming, local)[0].nt).toBe("B");
    // versiuni egale (modificări pornite din aceeași variantă): momentul modificării, ca până acum
    expect(L.mergeAppts([ap("a", { v: 2, upd: 2000, nt: "A" })], [ap("a", { v: 2, upd: 1000, nt: "B" })])[0].nt).toBe("A");
    // date vechi, fără versiune: ca până acum
    expect(L.mergeAppts([ap("a", { upd: 2000, nt: "A" })], [ap("a", { upd: 1000, nt: "B" })])[0].nt).toBe("A");
  });
  it("M7: ștergerea marcată cu versiunea ștearsă; modificată după ștergere, programarea rămâne", () => {
    const list = [ap("a", { v: 2, upd: 5000 }), ap("b", { v: 4, upd: 100 })];
    // ștearsă la versiunea 2 pe un calculator cu ceasul în urmă (t mic): tot ștearsă
    expect(L.mergeAppts(list, [], "incoming", { a: { t: 10, v: 2 } }).map((x: any) => x.id)).toEqual(["b"]);
    // b a fost modificată (v 4) după ștergerea versiunii 3: rămâne
    expect(L.mergeAppts(list, [], "incoming", { b: { t: 99999, v: 3 } }).map((x: any) => x.id)).toEqual(["a", "b"]);
    // marcaj vechi (doar momentul): ca până acum
    expect(L.mergeAppts(list, [], "incoming", { a: 6000 }).map((x: any) => x.id)).toEqual(["b"]);
  });
  it("M3: istoricul dintr-un fișier greșit se curăță", () => {
    expect(L.cleanHistory([null, 5, "x", [], { t: "bad" }, { t: 3, id: "a<1>", cod: 7, a: null }, { t: "4", id: "b", cod: "P", a: "creată" }])).toEqual([
      { t: 3, id: "a1", cod: "7", a: "" },
      { t: 4, id: "b", cod: "P", a: "creată" },
    ]);
    expect(L.cleanHistory("nu")).toEqual([]);
    expect(L.historyFor([null, { id: "a" }] as any, "a")).toEqual([{ id: "a" }]);
  });
});
