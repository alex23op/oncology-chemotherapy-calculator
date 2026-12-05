/* eslint-disable @typescript-eslint/no-explicit-any -- datele de referință sunt JSON netipizat */
// Funcțiile programatorului (src/scheduler) față de versiunea actuală: aceleași apeluri ca în
// tests/oracle/gen-golden-scheduler.mjs, cu rezultatele din tests/golden/scheduler.
import { describe, expect, it } from "vitest";
import { diff, plain, readGolden } from "../../core/__tests__/golden";
import * as L from "../logic";
import * as S from "../sheets";
import * as C from "../cumulative";
import * as P from "../patients";
import { DRUG_LIMITS } from "../../core/data";

const G = readGolden("scheduler/scheduler-functions.json");
const { appts, sheets, prior, limits } = G.inputs;
const R = G.results;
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
    for (const r of R.findSlot) check(`findSlot ${JSON.stringify(r.q)}`, L.findSlot(clone(appts), r.q), r.out);
    for (const r of R.planSeries) {
      let n = 0;
      const last = appts.find((a: any) => a.id === r.last);
      const out = L.planSeries(clone(appts), clone(last), r.total, { beds: 2, blocks: [{ id: "x", a: "2026-12-28", b: "2026-12-31", m: "" }], skipWeekends: true, newId: () => "n" + ++n });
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
      const out = C.cumulativeFor(ctx(), r.cod, clone(r.o));
      check(`cumulative ${r.cod}`, { out, text: out.rows.map(C.describeRow) }, { out: r.out, text: r.text });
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
