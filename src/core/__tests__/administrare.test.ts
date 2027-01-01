// Cum se administrează, sub medicament (P-04, P-10; deciziile medicului, 01.01.2027).
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import handling from "../data/drug-handling.json";
import { drugHandling, sheetViews } from "../sheetView";

const ALL = CANCER_TYPES.flatMap((c) => c.regimens).flatMap((r) => [...(r.drugs || []), ...((r as { phases?: { drugs?: typeof r.drugs }[] }).phases || []).flatMap((p) => p.drugs || [])]);
const row = (d: object) => sheetViews({ patient: {}, regimen: {}, calculatedDrugs: [d] })[0].drugs[0];

describe("administrarea pe fișă", () => {
  it("fiecare rând din listă e un medicament i.v. din scheme și are sursa", () => {
    for (const [name, h] of Object.entries(handling.drugs)) {
      expect(ALL.some((d) => d.name === name && /^IV/.test(d.route)), name).toBe(true);
      expect(h.source, name).toMatch(/RCP/);
    }
  });
  it("alcaloizii de vinca: „NUMAI INTRAVENOS”, pe toate rândurile din scheme", () => {
    const vinca = ALL.filter((d) => /^Vin/.test(d.name));
    expect(vinca.length).toBeGreaterThanOrEqual(4);
    for (const d of vinca) expect(row(d).warning).toBe("NUMAI INTRAVENOS");
    expect(row({ name: "Cisplatin", route: "IV" }).warning).toBe("");
  });
  it("etopozidul: fără filtru i.v.; cel oral nu primește nimic", () => {
    expect(row({ name: "Etoposide", route: "IV" }).notes).toMatch(/fără filtru în linie/);
    expect(drugHandling("Etoposide", "PO")).toEqual({});
  });
  it("nab-paclitaxelul și doxorubicina obișnuită nu iau textul celor cu nume asemănător", () => {
    expect(row({ name: "nab-Paclitaxel", route: "IV" }).notes).toMatch(/filtru de 15 µm/);
    expect(row({ name: "nab-Paclitaxel", route: "IV" }).notes).not.toMatch(/PVC|0\.2/);
    expect(row({ name: "Doxorubicin", route: "IV" }).notes).not.toMatch(/filtru/);
    expect(row({ name: "Pegylated Liposomal Doxorubicin", route: "IV" }).notes).toMatch(/fără filtru/);
    expect(row({ name: "Trastuzumab", route: "IV" }).notes).not.toMatch(/filtru/);
  });
  it("vinblastina din VeIP se dă bolus, în 1–5 minute", () => {
    const v = ALL.find((d) => d.name === "Vinblastine" && d.unit === "mg/kg")!;
    expect([v.dosage, v.administrationDuration]).toEqual(["0.11", "Bolus, 1-5 min"]);
  });
});
