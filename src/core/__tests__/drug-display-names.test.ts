import { describe, expect, it } from "vitest";
import { CANCER_TYPES, DRUG_DISPLAY_NAMES_RO, drugDisplayName } from "../data";

const regimenDrugNames = new Set(
  CANCER_TYPES.flatMap((c) => c.regimens).flatMap((r) => r.drugs.map((d) => d.name)),
);

describe("Romanian display names (O16)", () => {
  it("every entry is a drug that appears in the regimens", () => {
    for (const k of Object.keys(DRUG_DISPLAY_NAMES_RO)) expect(regimenDrugNames.has(k), k).toBe(true);
  });
  it("matches the list approved by the physician", () => {
    expect(Object.keys(DRUG_DISPLAY_NAMES_RO).length).toBe(28); // + abirateronă, apalutamidă, doxorubicină liposomală pegilată, 28.12.2026
    expect(drugDisplayName("Etoposide")).toBe("Etopozid");
    expect(drugDisplayName("Leucovorin")).toBe("Calciu folinat (leucovorin)");
    expect(drugDisplayName("Carboplatin")).toBe("Carboplatină");
    expect(drugDisplayName("Ziv-aflibercept")).toBe("Aflibercept");
  });
  it("leaves unlisted names unchanged", () => {
    for (const n of ["nab-Paclitaxel", "Paclitaxel", "5-Fluorouracil", "Pembrolizumab", "Unknown drug"])
      expect(drugDisplayName(n)).toBe(n);
    expect(drugDisplayName("toString")).toBe("toString");
  });
  it("covers all 94 regimen drug names (28 renamed, 66 unchanged)", () => {
    expect(regimenDrugNames.size).toBe(94);
    const unchanged = [...regimenDrugNames].filter((n) => drugDisplayName(n) === n);
    expect(unchanged.length).toBe(66);
  });
});
