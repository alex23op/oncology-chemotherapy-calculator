// Praguri (sub / la / peste) și date calendaristice (auditul din 30.12.2026). Valorile așteptate sunt scrise separat.
import { describe, expect, it } from "vitest";
import { addDays, isIsoDay } from "@/core/appointments";
import { DRUG_LIMITS } from "@/core/data";
import { calculateRegimen, calvertDose, checkMaxDose } from "@/core/dose";
import { effectiveBsa } from "@/core/doseStep";
import { crclCockcroftGault, validatePatient } from "@/core/patient";

describe("praguri", () => {
  it("plafonul de 2 m²: implicit oprit; sub, la și peste", () => {
    for (const s of [1.99, 2, 2.01, 2.4]) {
      expect(effectiveBsa(s, undefined as any)).toBe(s);
      expect(effectiveBsa(s, false)).toBe(s);
      expect(effectiveBsa(s, true)).toBe(Math.min(s, 2));
    }
  });

  it("carboplatina: clearance-ul peste 125 mL/min se socotește 125", () => {
    const d: any = { name: "Carboplatin", dosage: "AUC5", unit: "AUC", route: "IV", day: "Day 1" };
    for (const [g, mg] of [[124.99, 749.95], [125, 750], [125.01, 750], [300, 750]]) expect(calvertDose(d, 5, g)).toBeCloseTo(mg, 6);
  });

  it("88,4 µmol/L = 1 mg/dL", () => {
    expect(crclCockcroftGault(60, 70, 88.4, "male", "kg", "μmol/L")).toBe(crclCockcroftGault(60, 70, 1, "male"));
  });

  it("doza maximă: avertisment numai peste limită", () => {
    let n = 0;
    for (const [nume, l] of Object.entries(DRUG_LIMITS) as [string, any][]) {
      if (typeof l.maxPerCycle !== "number") continue;
      n++;
      expect([nume, checkMaxDose(nume, l.maxPerCycle - 0.01).isExceeded, checkMaxDose(nume, l.maxPerCycle).isExceeded, checkMaxDose(nume, l.maxPerCycle + 0.01).isExceeded]).toEqual([nume, false, false, true]);
    }
    expect(n).toBeGreaterThan(20);
  });

  it("creatinina 0 sau negativă: clearance necunoscut, carboplatina nu se calculează", () => {
    const schema: any = { id: "t", name: "T", drugs: [{ name: "Carboplatin", dosage: "AUC5", unit: "AUC", route: "IV", day: "Day 1" }] };
    for (const cr of [0, -1]) {
      const crcl = crclCockcroftGault(60, 70, cr, "male");
      expect(crcl).toBe(0);
      const [q]: any[] = calculateRegimen(schema, { bsa: 1.85, weight: 70, age: 60, crcl, creatinineMgDl: cr, sex: "male" } as any, {}, 1);
      expect(q.finalDose > 0).toBe(false);
    }
  });

  it("valorile imposibile sunt blocate", () => {
    const valid = (o: object) => validatePatient({ weight: "70", height: "175", age: "60", creatinine: "1", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", ...o } as any).isValid;
    expect(valid({})).toBe(true);
    for (const o of [{ weight: "0" }, { weight: "-70" }, { weight: "abc" }, { weight: "501" }, { height: "1.75" }, { height: "49" }, { height: "251" }, { age: "121" }]) expect([o, valid(o)]).toEqual([o, false]);
  });
});

describe("date calendaristice", () => {
  it("29 februarie, anul nou, ora de vară și de iarnă", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 21)).toBe("2027-01-21");
    expect(addDays("2027-03-15", 21)).toBe("2027-04-05");
    expect(addDays("2027-10-30", 2)).toBe("2027-11-01");
    expect(isIsoDay("2027-02-29")).toBe(false);
  });
  it("1500 de zile la rând", () => {
    let zi = "2026-01-01";
    for (let i = 0; i < 1500; i++) {
      const maine = addDays(zi, 1);
      expect(maine).toBe(new Date(Date.parse(zi + "T00:00:00Z") + 864e5).toISOString().slice(0, 10));
      zi = maine;
    }
  });
});
