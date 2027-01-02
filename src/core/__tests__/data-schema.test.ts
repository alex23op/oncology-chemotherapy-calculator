// Structure and consistency of the editable data files. These checks protect against edits that
// would silently switch a rule off (e.g. a limit typed as text, a renal band for a drug without a
// renal rule). They must pass after every change to src/core/data/*.json.
import { RENAL_RULES } from "../../../tests/original/rules";
import { describe, expect, it } from "vitest";
import { CANCER_TYPES, CUMULATIVE_DRUGS, DRUG_LIMITS, VALIDATION_LIMITS } from "../data";

const isPosNum = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;

describe("drug-limits.json", () => {
  for (const [name, l] of Object.entries(DRUG_LIMITS)) {
    it(name, () => {
      expect(typeof l.unit, "unit").toBe("string");
      const mp = l.maxPerCycle;
      if (mp !== undefined) {
        if (typeof mp === "object") {
          expect(Object.keys(mp).length, "maxPerCycle variants").toBeGreaterThan(0);
          for (const [k, v] of Object.entries(mp)) expect(isPosNum(v), `maxPerCycle.${k} must be a positive number`).toBe(true);
          // variant keys the dose check understands
          const keys = Object.keys(mp);
          if (keys.includes("continuous")) expect(keys).toContain("bolus");
        } else expect(isPosNum(mp), "maxPerCycle must be a positive number").toBe(true);
      }
      if (l.maxCumulative !== undefined) expect(isPosNum(l.maxCumulative), "maxCumulative").toBe(true);
      if (l.maxConcentration !== undefined) expect(isPosNum(l.maxConcentration), "maxConcentration").toBe(true);
      if (l.renalAdjustment) {
        expect(isPosNum(l.renalAdjustment.crclThreshold), "renalAdjustment.crclThreshold").toBe(true);
        expect(typeof l.renalAdjustment.adjustment, "renalAdjustment.adjustment").toBe("string");
      }
    });
  }
});

describe("renal-rules.json", () => {
  it("every drug with bands has renalAdjustment in drug-limits.json; bands fit under its threshold", () => {
    for (const [name, bands] of Object.entries(RENAL_RULES.bands)) {
      const ra = DRUG_LIMITS[name]?.renalAdjustment;
      expect(ra, `${name}: bands without renalAdjustment in drug-limits.json would be ignored`).toBeTruthy();
      expect(bands.length).toBeGreaterThan(0);
      for (const b of bands) {
        expect(isPosNum(b.max), `${name}: band max`).toBe(true);
        expect(b.max, `${name}: band max above the threshold would never apply`).toBeLessThanOrEqual(ra!.crclThreshold);
        if (b.min !== undefined) expect(b.min, `${name}: band min < max`).toBeLessThan(b.max);
        expect(typeof b.factor === "number" && b.factor >= 0 && b.factor <= 1, `${name}: factor between 0 and 1`).toBe(true);
      }
    }
  });
  it("every drug with renalAdjustment has bands (otherwise the rule only warns that CrCl is unknown)", () => {
    const withRule = Object.entries(DRUG_LIMITS).filter(([, l]) => l.renalAdjustment).map(([n]) => n).sort();
    expect(Object.keys(RENAL_RULES.bands).sort()).toEqual(withRule);
  });
  it("belowRuleRange equals the lowest band minimum", () => {
    for (const [name, lo] of Object.entries(RENAL_RULES.belowRuleRange)) {
      const mins = (RENAL_RULES.bands[name] || []).map((b) => b.min).filter((x): x is number => x !== undefined);
      expect(mins.length, `${name}: needs bands with a minimum`).toBeGreaterThan(0);
      expect(lo).toBe(Math.min(...mins));
    }
  });
  it("other settings", () => {
    expect(isPosNum(RENAL_RULES.noRuleWarningBelow)).toBe(true);
    expect(() => new RegExp(RENAL_RULES.noRuleExemptNamePattern, "i")).not.toThrow();
  });
});

describe("regimens.json", () => {
  it("ids unique; drugs well formed", () => {
    const ids = new Set<string>();
    for (const g of CANCER_TYPES) {
      expect(typeof g.id).toBe("string");
      for (const r of g.regimens) {
        expect(ids.has(r.id), `duplicate regimen id ${r.id}`).toBe(false);
        ids.add(r.id);
        expect(typeof r.name).toBe("string");
        expect(Array.isArray(r.drugs) && r.drugs.length > 0, `${r.id}: drugs`).toBe(true);
        for (const d of r.drugs) {
          expect(typeof d.name === "string" && d.name.trim() !== "", `${r.id}: drug name`).toBe(true);
          expect(typeof d.dosage, `${r.id}/${d.name}: dosage must be text`).toBe("string");
          expect(typeof d.unit, `${r.id}/${d.name}: unit`).toBe("string");
          if (d.availableVolumes !== undefined) for (const v of d.availableVolumes) expect(isPosNum(v), `${r.id}/${d.name}: volume`).toBe(true);
          if (r.cycleLength !== undefined) expect(isPosNum(r.cycleLength), `${r.id}: cycleLength`).toBe(true);
        }
      }
    }
  });
});

describe("cumulative-drugs.json and validation-limits.json", () => {
  it("cumulative drugs", () => {
    for (const c of CUMULATIVE_DRUGS) {
      expect(typeof c.key === "string" && typeof c.label === "string" && typeof c.match === "string").toBe(true);
      expect(c.match).toBe(c.match.toLowerCase());
    }
  });
  it("validation limits", () => {
    for (const [k, v] of Object.entries(VALIDATION_LIMITS)) {
      expect(typeof (v as { min: number }).min, k).toBe("number");
      if ("max" in v) expect((v as { max: number }).max, k).toBeGreaterThan((v as { min: number }).min);
    }
  });
});

// Regulile renale decise (05.12.2026): o greșeală de tastare n-ar trebui să oprească pe tăcute o regulă.
import { RENAL_DECISIONS } from "../renal";
describe("renal-decisions.json", () => {
  const KINDS = ["contraindicated", "notRecommended", "reduce", "dosePerM2", "check", "general"];
  it("fiecare bandă are tipul, limitele și valorile corecte; medicamentele există în scheme", () => {
    const names = new Set(CANCER_TYPES.flatMap((g) => g.regimens.flatMap((r) => r.drugs.map((d) => d.name))));
    for (const [name, bands] of Object.entries(RENAL_DECISIONS.rules)) {
      expect(names.has(name), `${name} nu apare în nicio schemă`).toBe(true);
      for (const b of bands) {
        expect(KINDS, `${name}: tip necunoscut`).toContain(b.kind);
        expect(isPosNum(b.max), `${name}: max`).toBe(true);
        if (b.min !== undefined) expect(b.min < b.max, `${name}: min < max`).toBe(true);
        if (b.kind === "reduce") expect((b.factor ?? 0) > 0 && (b.factor ?? 0) < 1, `${name}: factor`).toBe(true);
        if (b.kind === "dosePerM2") expect(isPosNum(b.value), `${name}: value`).toBe(true);
        if (b.kind === "check") expect(typeof b.text, `${name}: text`).toBe("string");
        for (const k of Object.keys(b.when || {})) expect(["protocolDoseAtLeast", "protocolDoseBelow", "unit", "route"]).toContain(k);
      }
    }
    expect(isPosNum(RENAL_DECISIONS.generalWarningBelow)).toBe(true);
    expect(() => new RegExp(RENAL_DECISIONS.generalExemptNamePattern, "i")).not.toThrow();
  });
});
