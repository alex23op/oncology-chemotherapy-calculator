// Câte o căsuță „Adm.” pentru fiecare zi, pe fișa unică a tratamentelor date mai multe zile la rând, și „C1 Z1–5”
// în subsol (deciziile medicului, 02.01.2027).
import { describe, expect, it } from "vitest";
import { cycleIntervalDays } from "../catalog";
import { CANCER_TYPES, clinicalText } from "../data";
import { calculateRegimen } from "../dose";
import { adminDays } from "../doseBasis";
import { generateSheet } from "../doseStep";
import { cycleDay, pageFoot, pageIdentity, sheetViews } from "../sheetView";
import type { Regimen } from "../types";

const all = CANCER_TYPES.flatMap((t) => t.regimens);
const reg = (id: string) => all.find((r) => r.id === id) as Regimen;
const P = { firstName: "Test", lastName: "Fictiv", fullName: "Fictiv Test", cnp: "1660515400005", foNumber: "F-1", cycleNumber: 1, treatmentDate: "2027-01-04", creatinine: "1", weight: "70", height: "175", age: "60", sex: "male" };
const views = (r: Regimen, cycle = 1) => {
  const shown = calculateRegimen(r, { bsa: 1.85, weight: 70, age: 60, crcl: 90 }, {}, cycle);
  const res = generateSheet({ patient: { ...P, cycleNumber: cycle }, computed: shown, shown, stale: false, regimen: r, bsa: 1.85, weight: 70, crcl: 90, hasPremedication: true, confirm: () => true } as never) as unknown as { ok: true; sheet: Record<string, unknown> };
  return sheetViews(res.sheet);
};
const PUMP = "Pompă elastomerică";
const nb = (s: string) => s.replace(/\u00a0/g, " ");

describe("o căsuță pentru fiecare zi", () => {
  it("VIP: zilele 1–5 la toate medicamentele, și la mesna", () => {
    const [v, ...rest] = views(reg("gu-vip"));
    expect(rest).toEqual([]);
    expect(v.days).toEqual([1, 2, 3, 4, 5]);
    expect(v.drugs.map((d) => [d.name, d.days.length])).toEqual([["Etopozid", 5], ["Mesna", 5], ["Ifosfamidă", 5], ["Cisplatină", 5]]);
  });
  it("numai la medicamentele date în secție mai multe zile la rând", () => {
    const iv = { name: "Etoposide", unit: "mg/m²/day", route: "IV" };
    expect(adminDays({ ...iv, day: "Days 1-3" })).toEqual([1, 2, 3]);
    expect(adminDays({ ...iv, day: "Days 2–4" })).toEqual([2, 3, 4]);
    for (const day of ["Day 1", "Days 1, 8", "Days 1,8,15", "Daily", ""]) expect([day, adminDays({ ...iv, day })]).toEqual([day, []]);
    expect(adminDays({ name: "Capecitabine", unit: "mg/m²", route: "PO", day: "Days 1-14" })).toEqual([]);
    // 5-FU: pompa și perfuzia de 46 de ore, o căsuță; bolusul zilnic, pe zile
    const fu = { name: "5-Fluorouracil", route: "IV" };
    expect(adminDays({ ...fu, unit: "mg/m²/day", day: "Days 1-4" }, PUMP)).toEqual([]);
    expect(adminDays({ ...fu, unit: "mg/m²", day: "Days 1-3" }, PUMP)).toEqual([]);
    expect(adminDays({ ...fu, unit: "mg/m²/day", day: "Days 1-5" }, "Soluție NaCl 0.9%")).toEqual([1, 2, 3, 4, 5]);
  });
  it("exact aceste scheme au căsuțe pe zile", () => {
    const ids = all.filter((r) => !r.hidden && views(r).some((v) => v.days.length)).map((r) => r.id);
    expect(ids.sort()).toEqual(
      ["00271a", "00280a", "nccn-sclc-ext-001", "nccn-sclc-ext-002", "nccn-sclc-lim-001", "lung-sclc-lim-60-120", "nccn-sclc-2l-001", "00589a", "00314a", "nccn-gtn-002", "gyn-gtn-emaco-cns", "gu-101", "gu-102", "nccn-gu-101", "gu-vip", "gu-tip", "gi-colorectal-025"].sort(),
    );
  });
  it("cisplatină + 5-FU: cisplatina pe zile, pompa o dată", () => {
    const [v] = views(reg("00314a"));
    expect(v.drugs.map((d) => [d.name, d.days.length])).toEqual([["Cisplatină", 4], ["5-Fluorouracil", 0]]);
  });
});

describe("ciclul și ziua, pe fiecare pagină", () => {
  it("C1 Z1–2 și C1 Z8 la EMA-CO, C3 Z1 la FOLFOX", () => {
    const v = views(reg("nccn-gtn-002"));
    expect(v.map((x) => nb(cycleDay(x)))).toEqual(["C1 Z1–2", "C1 Z8"]);
    expect(v.map((x) => x.days)).toEqual([[1, 2], []]);
    expect(nb(pageIdentity(v[1]).what)).toBe("EMA-CO · C1 Z8 · 11.01.2027");
    expect(nb(pageFoot(v[1]))).toMatch(/F\.O\. F-1 · C1 Z8( ·|$)/);
    expect(nb(cycleDay(views(reg("gi-colorectal-003"), 3)[0]))).toBe("C3 Z1");
  });
});

it("dactinomicina în monoterapie: numai pulsul, la 14 zile", () => {
  const r = reg("esmo-gtn-004");
  expect([clinicalText("schedules", r.schedule), cycleIntervalDays(r)]).toEqual(["La 14 zile (puls)", 14]);
});

it("„fără verificare de doză maximă” nu apare la medicamentele cu doză maximă în schemă", () => {
  const note = (id: string) => views(reg(id)).flatMap((v) => v.drugs).map((d) => d.notes).join(" | ");
  for (const id of ["esmo-gtn-004", "nccn-gu-001", "esmo-cervical-002", "gi-colorectal-030"]) expect([id, /fără verificare/.test(note(id))]).toEqual([id, false]);
  expect(note("esmo-gtn-004")).toContain("depășește doza maximă a schemei (2 mg)");
  // la EMA-CO, dactinomicina în doză fixă nu are maxim
  expect(note("nccn-gtn-002")).toContain("fără verificare de doză maximă în aplicație");
});
