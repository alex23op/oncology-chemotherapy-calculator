/* eslint-disable @typescript-eslint/no-explicit-any -- golden JSON is untyped test data */
import { describe, expect, it } from "vitest";
import { CANCER_TYPES, CUMULATIVE_DRUGS, DRUG_LIMITS, LIMIT_CHANGES, VALIDATION_LIMITS, withOriginalLimits } from "../data";
import supportive from "../data/supportive-catalog.json";
import nameMap from "../data/supportive-name-map.json";
import solvents from "../data/pev-solvents.json";
import tox from "../data/toxicity-items.json";
import renal from "../data/renal-rules.json";
import {
  bsaDuBois, cnpMessage, crclCockcroftGault, fullName, patientIdentity, sanitizeCnp, sanitizeName, sanitizeText,
  validatePatient, validatePatientSafe, validateCnp, weightKg,
} from "../patient";
import { diff, plain, readGolden } from "./golden";

const ref = readGolden("engine/reference-data.json");
const pf = readGolden("engine/patient-functions.json");

describe("reference data equals the oracle", () => {
  it("regimens (194)", () => {
    expect(CANCER_TYPES.reduce((n, g) => n + g.regimens.length, 0)).toBe(194);
    expect(diff(plain(CANCER_TYPES), ref.regimens)).toEqual([]);
  });
  it("drug limits (33)", () => {
    expect(Object.keys(DRUG_LIMITS).length).toBe(33);
    // valorile versiunii actuale, plus doar schimbările decise (limit-changes.json)
    expect(withOriginalLimits(() => diff(plain(DRUG_LIMITS), ref.limits))).toEqual([]);
    expect(LIMIT_CHANGES.map((c) => `${c.drug}.${c.path.join(".")}=${c.to}`)).toEqual(["Paclitaxel.maxPerCycle.q3w=200"]);
    expect((DRUG_LIMITS.Paclitaxel.maxPerCycle as Record<string, number>).q3w).toBe(200);
  });
  it("cumulative drugs, validation limits, renal thresholds", () => {
    expect(diff(plain(CUMULATIVE_DRUGS), ref.cumulativeDrugs)).toEqual([]);
    expect(diff(plain(VALIDATION_LIMITS), ref.validationLimits)).toEqual([]);
    expect(diff(renal.belowRuleRange, ref.renalLow)).toEqual([]);
  });
  it("supportive catalog, name map, PEV solvents, toxicity items", () => {
    expect(diff(plain(supportive), ref.supportiveCatalog)).toEqual([]);
    expect(diff(nameMap, ref.supportiveNameMapRoEn)).toEqual([]);
    expect(diff(solvents, ref.pevSolventOptions)).toEqual([]);
    expect(diff(tox.map((t) => [t.key, t.label]), ref.toxicityItems)).toEqual([]);
  });
});

describe("patient functions equal the oracle", () => {
  it("BSA", () => {
    for (const c of pf.bsa) expect(bsaDuBois(...(c.args as [number, number, string, string])), JSON.stringify(c.args)).toBe(c.out);
  });
  it("CrCl", () => {
    for (const c of pf.crcl) expect(crclCockcroftGault(...(c.args as [number, number, number, string, string, string])), JSON.stringify(c.args)).toBe(c.out);
  });
  it("validation", () => {
    for (const c of pf.validation) {
      expect(diff(plain(validatePatient(c.input)), c.out), JSON.stringify(c.input)).toEqual([]);
      expect(diff(plain(validatePatientSafe(c.input)), c.valid), JSON.stringify(c.input)).toEqual([]);
    }
  });
  it("CNP", () => {
    for (const c of pf.cnp) {
      expect(sanitizeCnp(c.input)).toBe(c.sanitized);
      expect(validateCnp(c.input)).toEqual(c.out);
      const r = validateCnp(c.input);
      expect(r.isValid === false ? cnpMessage(r.reason) : null).toBe(c.message);
    }
  });
  it("names, identity, weight", () => {
    for (const c of pf.names) {
      expect(sanitizeText(c.input)).toBe(c.o9);
      expect(sanitizeName(c.input)).toBe(c.s9);
    }
    for (const c of pf.full) expect(fullName(c.first, c.last)).toBe(c.out);
    for (const c of pf.who) expect(patientIdentity(c.input)).toBe(c.out);
    for (const c of pf.nd) expect(weightKg(c.input[0], c.input[1])).toBe(c.out);
  });
  it("per-patient BSA, CrCl and validation in the engine goldens", () => {
    const patients = readGolden("inputs/patients.json") as any[];
    for (const pt of patients) {
      const g = readGolden(`engine/${pt.id}.json`);
      const bsa = bsaDuBois(pt.weight, pt.height, "kg", "cm");
      const has = (v: unknown) => v !== null && v !== undefined && v !== "";
      const crcl = has(pt.creatinine) ? crclCockcroftGault(pt.age, pt.weight, pt.creatinine, pt.sex, "kg", "mg/dL") : 0;
      expect(bsa).toBe(g.bsa);
      expect(crcl).toBe(g.crcl);
      const v = validatePatient({
        weight: String(pt.weight), height: String(pt.height), age: String(pt.age), creatinine: has(pt.creatinine) ? String(pt.creatinine) : "",
        weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", bsa, creatinineClearance: crcl,
      });
      expect(diff(plain(v), g.validation)).toEqual([]);
    }
  });
});
