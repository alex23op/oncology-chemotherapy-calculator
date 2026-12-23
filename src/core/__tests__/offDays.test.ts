import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { offDays, visitDaysOf } from "../offDays";

const D = (day: string, o = {}) => ({ name: "Etoposide", day, route: "IV", ...o });
describe("zile de administrare în weekend sau de sărbătoare", () => {
  it("zilele din text", () => {
    expect(visitDaysOf(D("Days 1-3"))).toEqual([1, 2, 3]);
    expect(visitDaysOf(D("Zilele 2–3"))).toEqual([2, 3]);
    expect(visitDaysOf(D("Days 1,8,15"))).toEqual([1, 8, 15]);
    expect(visitDaysOf(D("Days 1-5, 8-12", { route: "PO" }))).toEqual([]);
    expect(visitDaysOf(D("Days 1-3", { administrationDuration: "46 h (doza totală, infuzor)" }))).toEqual([1]);
    for (const x of ["Daily", "1-28", "Every 12 weeks", "Weekly", "Day 1 cycle 1 only"]) expect(visitDaysOf(D(x)).filter((n) => n > 1)).toEqual([]);
  });
  it("vineri → sâmbătă și duminică; luni → nimic; Crăciunul", () => {
    expect(offDays([D("Days 1-3")], "2026-12-04").map((x) => [x.day, x.date, x.why])).toEqual([[2, "2026-12-05", "sâmbătă"], [3, "2026-12-06", "duminică"]]);
    expect(offDays([D("Days 1-3")], "2026-12-07")).toEqual([]);
    expect(offDays([D("Day 2")], "2026-12-24")[0].why).toContain("Crăciunul");
  });
  it("nicio schemă nu dă zile greșite", () => {
    for (const r of CANCER_TYPES.flatMap((c) => c.regimens)) for (const d of r.drugs) for (const n of visitDaysOf(d as never)) expect(n).toBeLessThanOrEqual(36);
  });
});
