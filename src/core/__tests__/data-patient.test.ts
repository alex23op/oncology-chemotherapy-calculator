import { LIMIT_CHANGES, LIMIT_VALUES_AT_LOAD, REGIMEN_CHANGES, originalCancerTypes, withOriginalLimits } from "../../../tests/original/rules";
import { describe, expect, it } from "vitest";
import { CANCER_TYPES, CUMULATIVE_DRUGS, DRUG_LIMITS, VALIDATION_LIMITS } from "../data";
import supportive from "../data/supportive-catalog.json";
import nameMap from "../data/supportive-name-map.json";
import solvents from "../data/pev-solvents.json";
import tox from "../data/toxicity-items.json";
import renal from "../../../tests/original/renal-rules.json";
import {
  bsaDuBois, cnpMessage, crclCockcroftGault, fullName, patientIdentity, sanitizeCnp, sanitizeName, sanitizeText,
  validatePatient, validatePatientSafe, validateCnp, weightKg,
} from "../patient";
import { diff, plain, readGolden } from "./golden";

const ref = readGolden("engine/reference-data.json");
const pf = readGolden("engine/patient-functions.json");

describe("datele de referință, identice cu versiunea actuală", () => {
  it("schemele (194)", () => {
    // forma veche: identică cu versiunea actuală; forma nouă: 194 + 1 (topotecan oral)
    expect(diff(plain(originalCancerTypes()), ref.regimens)).toEqual([]);
    // 195 + 8 scheme noi în release 2 (09.12.2026): TCAP + bevacizumab, lurbinectedină + atezolizumab,
    // CAP, KEYNOTE-B96 cu și fără bevacizumab, VIP, FOLFOXIRI cu și fără bevacizumab
    expect(CANCER_TYPES.reduce((n, g) => n + g.regimens.length, 0)).toBe(236); // DUO-E pMMR, 29.12.2026; 17 scheme ginecologic, urologic, cap și gât, 28.12.2026; digestiv: ToGA, RAINBOW, mFOLFIRINOX adjuvant, 28.12.2026; plămân: KEYNOTE-407, PACIFIC, ADRIATIC, 28.12.2026; THP și KEYNOTE-522 la sân, 28.12.2026; TCF cu cisplatină 100, 28.12.2026; nivolumab 3 mg/kg + ipilimumab, 27.12.2026; + 4 scheme noi, 26.12.2026, și FLOT + durvalumab, 27.12.2026 (decizii: foaia „Decizii”)
    // fiecare schemă schimbată are motivul și data deciziei; celelalte sunt neschimbate
    const changed = new Set(REGIMEN_CHANGES.map((c) => c.id));
    for (const c of REGIMEN_CHANGES) expect(c.reason.length > 10 && ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-13", "2026-12-26", "2026-12-27", "2026-12-30", "2027-01-02"].includes(c.date), c.id).toBe(true);
    const now = new Map(originalCancerTypes().flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));
    for (const g of ref.regimens) for (const r of g.regimens) if (!changed.has(r.id)) expect(plain(now.get(r.id)), r.id).toEqual(r);
  });
  it("limitele de doză (33), plus schimbările decise", () => {
    expect(Object.keys(DRUG_LIMITS).length).toBe(33);
    // valorile versiunii actuale, plus doar schimbările decise (limit-changes.json)
    expect(withOriginalLimits(() => diff(plain(DRUG_LIMITS), ref.limits))).toEqual([]);
    expect(LIMIT_CHANGES.map((c) => `${c.drug}.${c.path.join(".")}=${JSON.stringify(c.to)}`)).toEqual([
      "Paclitaxel.maxPerCycle.q3w=200",
      "Cyclophosphamide.maxPerCycle=800",
      "Topotecan.maxPerCycle=4",
      'Methotrexate.variantByProtocolDose=[{"unit":"mg/kg","key":"low"},{"below":100,"key":"low"},{"atMost":1000,"key":"intermediate"},{"key":"high"}]',
      "Carboplatin.maxTotalMg=1000",
      "Bevacizumab.maxTotalMg=1500",
      'Cetuximab.maxPerCycle={"weekly":400,"q2w":500}',
      'Cetuximab.variantByProtocolDose=[{"below":500,"key":"weekly"},{"key":"q2w"}]',
      "Cisplatin.perCycleTotal=true",
      "Etoposide.perCycleTotal=true",
      "Ifosfamide.maxPerCycle=12000",
      "Ifosfamide.perCycleTotal=true",
      // auditul extern (13.12.2026): limitele pe zi (M2, M4) și paclitaxelul la 14 zile (M3)
      `5-Fluorouracil.maxPerDay=${JSON.stringify(DRUG_LIMITS["5-Fluorouracil"].maxPerDay)}`,
      `Topotecan.maxPerDay=${JSON.stringify(DRUG_LIMITS.Topotecan.maxPerDay)}`,
      "Paclitaxel.maxPerCycle.q14d=200",
      `Bleomycin.ageLimits=${JSON.stringify(DRUG_LIMITS.Bleomycin.ageLimits)}`, // 27.12.2026
      `Doxorubicin.cumulativeCaution=${JSON.stringify(DRUG_LIMITS.Doxorubicin.cumulativeCaution)}`, // 01.01.2027
      "Atezolizumab.maxPerCycle=1680", // 02.01.2027
      "Methotrexate.maxPerCycle.high=12000", // 02.01.2027
    ]);
    // drug-limits.json și limit-changes.json trebuie să spună același lucru (verificat pe
    // valorile de la încărcare, înaintea oricărui apel withOriginalLimits)
    expect(LIMIT_VALUES_AT_LOAD).toEqual(LIMIT_CHANGES.map((c) => c.to));
    // după o comparație cu valorile vechi, valorile noi sunt la loc (și câmpurile noi există iar)
    withOriginalLimits(() => expect("maxTotalMg" in DRUG_LIMITS.Carboplatin).toBe(false));
    expect(DRUG_LIMITS.Carboplatin.maxTotalMg).toBe(1000);
    expect((DRUG_LIMITS.Paclitaxel.maxPerCycle as Record<string, number>).q3w).toBe(200);
  });
  it("dozele cumulative, limitele de validare, pragurile renale", () => {
    expect(diff(plain(CUMULATIVE_DRUGS), ref.cumulativeDrugs)).toEqual([]);
    expect(diff(plain(VALIDATION_LIMITS), ref.validationLimits)).toEqual([]);
    expect(diff(renal.belowRuleRange, ref.renalLow)).toEqual([]);
  });
  it("catalogul suportiv, numele, solvenții PEV, toxicitățile", () => {
    // singurul medicament adăugat: furosemidul comprimate (01.01.2027)
    const NOU = "Furosemid p.o.";
    const vechi = (plain(supportive) as { agents: { name: string }[] }[]).map((c) => ({ ...c, agents: c.agents.filter((a) => a.name !== NOU) }));
    expect(diff(vechi, ref.supportiveCatalog)).toEqual([]);
    const { [NOU]: nou, ...nume } = nameMap as Record<string, string>;
    expect(nou).toBe("Furosemide");
    expect(diff(nume, ref.supportiveNameMapRoEn)).toEqual([]);
    expect(diff(solvents, ref.pevSolventOptions)).toEqual([]);
    expect(diff(tox.map((t) => [t.key, t.label]), ref.toxicityItems)).toEqual([]);
  });
});

describe("funcțiile pacientului, identice cu versiunea actuală", () => {
  it("BSA", () => {
    // H3: valoarea netăiată e o schimbare intenționată; versiunea veche = `legacy`
    for (const c of pf.bsa) expect(bsaDuBois(...(c.args as [number, number, string, string]), { legacy: true }), JSON.stringify(c.args)).toBe(c.out);
  });
  it("CrCl", () => {
    for (const c of pf.crcl) {
      const args = c.args as [number, number, number, string, string, string];
      expect(crclCockcroftGault(...args, { legacy: true }), JSON.stringify(c.args)).toBe(c.out);
      // B-14 (01.01.2027): aceeași valoare, nerotunjită
      expect(Math.abs(crclCockcroftGault(...args) - c.out), JSON.stringify(c.args)).toBeLessThanOrEqual(0.00501);
    }
  });
  it("validarea", () => {
    for (const c of pf.validation) {
      expect(diff(plain(validatePatient(c.input, { legacy: true })), c.out), JSON.stringify(c.input)).toEqual([]);
      expect(diff(plain(validatePatientSafe(c.input, { legacy: true })), c.valid), JSON.stringify(c.input)).toEqual([]);
    }
  });
  it("CNP", () => {
    for (const c of pf.cnp) {
      expect(sanitizeCnp(c.input)).toBe(c.sanitized);
      // auditul extern (13.12.2026): codurile de județ 47 și 48 (fostele sectoare 7 și 8) sunt valide
      if (c.out.isValid === false && c.out.reason === "county" && ["47", "48"].includes(c.sanitized.slice(7, 9))) {
        expect(validateCnp(c.input).isValid === true || (validateCnp(c.input) as { reason: string }).reason === "checksum").toBe(true);
        continue;
      }
      expect(validateCnp(c.input)).toEqual(c.out);
      const r = validateCnp(c.input);
      expect(r.isValid === false ? cnpMessage(r.reason) : null).toBe(c.message);
    }
  });
  it("numele, identitatea, greutatea", () => {
    for (const c of pf.names) {
      expect(sanitizeText(c.input)).toBe(c.o9);
      expect(sanitizeName(c.input)).toBe(c.s9);
    }
    for (const c of pf.full) expect(fullName(c.first, c.last)).toBe(c.out);
    for (const c of pf.who) expect(patientIdentity(c.input)).toBe(c.out);
    for (const c of pf.nd) expect(weightKg(c.input[0], c.input[1])).toBe(c.out);
  });
  it("BSA, CrCl și validarea fiecărui pacient de test", () => {
    const patients = readGolden("inputs/patients.json") as any[];
    for (const pt of patients) {
      const g = readGolden(`engine/${pt.id}.json`);
      const bsa = bsaDuBois(pt.weight, pt.height, "kg", "cm", { legacy: true });
      const has = (v: unknown) => v !== null && v !== undefined && v !== "";
      const crcl = has(pt.creatinine) ? crclCockcroftGault(pt.age, pt.weight, pt.creatinine, pt.sex, "kg", "mg/dL", { legacy: true }) : 0;
      expect(bsa).toBe(g.bsa);
      expect(crcl).toBe(g.crcl);
      const v = validatePatient({
        weight: String(pt.weight), height: String(pt.height), age: String(pt.age), creatinine: has(pt.creatinine) ? String(pt.creatinine) : "",
        weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", bsa, creatinineClearance: crcl,
      }, { legacy: true });
      expect(diff(plain(v), g.validation)).toEqual([]);
    }
  });
});
