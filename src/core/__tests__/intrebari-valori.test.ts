// Întrebările la valori neverosimile (auditul din 30.12.2026: B-03, P-01, P-02, P-03, P-05). Pragurile sunt alese de
// medic la 31.12.2026: scădere de peste 50% față de doza calculată; sub 40 kg; sub 130 cm; sub 18 ani.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "@/core/data";
import { calculateRegimen } from "@/core/dose";
import { applyDoseEdit, applyExtraDoseEdit, doseQuestions, generateSheet } from "@/core/doseStep";
import { criticalPatientWarnings } from "@/core/patient";

const PT: any = { bsa: 1.85, weight: 70, age: 60, crcl: 77.78, creatinineMgDl: 1, sex: "male" };
const schema = (id: string): any => CANCER_TYPES.flatMap((g: any) => g.regimens).find((r: any) => r.id === id);
const linii = (id: string) => calculateRegimen(schema(id), PT, {}, 1);
const redus = (id: string, pct: string) => applyDoseEdit(linii(id), 0, "reductionPercentage", pct).lines;

describe("datele pacientului", () => {
  const w = (o: object) => criticalPatientWarnings({ weight: "70", height: "175", age: "60", creatinine: "1", ...o } as any);
  it("un adult obișnuit: nicio întrebare; la prag, nicio întrebare", () => {
    expect(w({})).toEqual([]);
    expect(w({ weight: "40" })).toEqual([]);
    expect(w({ height: "130" })).toEqual([]);
    expect(w({ age: "18" })).toEqual([]);
    expect(w({ weight: "160", height: "170" })).toEqual([]);
  });
  it("sub 40 kg, sub 130 cm, sub 18 ani", () => {
    expect(w({ weight: "39.9" })).toEqual(["Greutatea de 39.9 kg este sub 40 kg: verificați-o."]);
    expect(w({ height: "129" })).toEqual(["Înălțimea de 129 cm este sub 130 cm: verificați-o."]);
    expect(w({ age: "17" })).toEqual(["Vârsta de 17 ani: aplicația este făcută numai pentru adulți."]);
  });
  it("greutatea și înălțimea inversate: o singură întrebare, cu ambele valori", () => {
    expect(w({ weight: "170", height: "70" })).toEqual(["Greutatea (170 kg) este mai mare decât înălțimea (70 cm): par inversate. Verificați-le."]);
  });
  it("valorile vechi în lbs și inch se compară în kg și cm", () => {
    expect(w({ weight: "154", weightUnit: "lbs", height: "69", heightUnit: "inches" })).toEqual([]);
    expect(w({ weight: "80", weightUnit: "lbs", height: "69", heightUnit: "inches" })[0]).toMatch(/36\.29 kg este sub 40 kg/);
  });
});

describe("dozele", () => {
  it("scădere de 50%: nu întreabă; de 51%: întreabă", () => {
    for (const id of ["tc-adj", "gemcitabine-carboplatin-met", "gyn-gtn-emaco"]) {
      if (!schema(id)) continue;
      const fara = (pct: string) => doseQuestions(redus(id, pct)).filter((x) => /mai mică decât cea calculată/.test(x));
      expect([id, fara("50")]).toEqual([id, []]);
      expect([id, fara("51").length]).toEqual([id, 1]);
    }
  });
  it("doza rotunjită la 0,1 mg nu dă o întrebare falsă la 50%, la nicio schemă", () => {
    const false50: string[] = [];
    for (const r of CANCER_TYPES.flatMap((g: any) => g.regimens) as any[])
      calculateRegimen(r, PT, {}, 1).forEach((q, i, L) => {
        if (q.pendingChoice || !(q.calculatedDose > 0)) return;
        const x = doseQuestions([applyDoseEdit(L, i, "reductionPercentage", "50").lines[i]]).filter((t) => /mai mică decât/.test(t));
        if (x.length) false50.push(`${r.id} ${x[0]}`);
      });
    expect(false50).toEqual([]);
  });
  it("„1.500” în loc de 1500: întrebarea spune ambele doze", () => {
    const L = applyDoseEdit(linii("gemcitabine-carboplatin-met"), 0, "finalDose", "1.500").lines;
    expect(doseQuestions(L)[0]).toBe("Gemcitabine: doza finală, 1.5 mg, este cu 99.9% mai mică decât cea calculată, 1850 mg.");
  });
  it("ziua 1 redusă, zilele 8/15 întregi; și o doză prea mică într-o zi 8/15", () => {
    expect(doseQuestions(redus("tcap-neoadj", "30"))).toEqual([expect.stringMatching(/ziua 1 este redusă cu 30%, dar cea din ziua 8 și ziua 15 a rămas întreagă/)]);
    const L = applyExtraDoseEdit(linii("tcap-neoadj"), 0, 8, "14.8").lines;
    expect(doseQuestions(L)).toEqual([expect.stringMatching(/\(ziua 8\): doza finală, 14\.8 mg, este cu 90% mai mică/)]);
  });
  it("medicamentul care nu se administrează nu se verifică", () => {
    expect(doseQuestions([])).toEqual([]);
  });
});

describe("generarea fișei", () => {
  const DEXA = { groupedPremedications: { groups: [{ id: "g1", solvent: "no-solvent", medications: [{ name: "Dexametazonă", dosage: "8", unit: "mg", dose: 8 }], notes: "" }], individual: [] } };
  const genereaza = (patient: object, shown = linii("tc-adj"), raspuns = true, premedicatie: object = DEXA) => {
    const intrebari: string[] = [];
    const rez = generateSheet({
      patient: { fullName: "Fictiv Test", cnp: "1660515400005", weight: "70", height: "175", age: "60", sex: "male", creatinine: "1", cycleNumber: 1, treatmentDate: "2026-12-04", ...patient },
      supportiveData: { selectedAntiemetics: [], ...premedicatie },
      computed: shown, shown, stale: false, regimen: schema("tc-adj"), bsa: 1.85, weight: 70, crcl: 77.78, age: 60, height: 175, sex: "male",
      confirm: (m: string) => (intrebari.push(m), raspuns),
    } as any);
    return { intrebari, ok: rez.ok };
  };
  it("date obișnuite: nicio întrebare", () => expect(genereaza({})).toEqual({ intrebari: [], ok: true }));
  it("fără premedicație (B-10): întreabă la orice schemă; un PEV gol nu e premedicație, unul cu observații este", () => {
    const pev = (notes: string, medications: object[] = []) => ({ groupedPremedications: { groups: [{ id: "g1", solvent: "no-solvent", medications, notes }], individual: [] } });
    const NIMIC = [expect.stringMatching(/^Nu e aleasă nicio premedicație\. Pe fișă va scrie „Premedicație: NEALEASĂ”\./)];
    expect(genereaza({}, undefined, false, {})).toEqual({ intrebari: NIMIC, ok: false });
    expect(genereaza({}, undefined, true, pev(""))).toEqual({ intrebari: NIMIC, ok: true });
    expect(genereaza({}, undefined, true, pev("Dexametazonă 8 mg, 30 min"))).toEqual({ intrebari: [], ok: true });
    // medicament ales, dar fără doză
    expect(genereaza({}, undefined, true, pev("", [{ name: "Atropină", dosage: "0.25-1", unit: "mg", dose: null }]))).toEqual({ intrebari: [expect.stringMatching(/^Premedicație fără doză: Atropină\./)], ok: true });
  });
  it("creatinina goală sau 0: întreabă; „Anulează” oprește fișa", () => {
    for (const creatinine of ["", "0"]) {
      const r = genereaza({ creatinine }, undefined, false);
      expect(r.ok).toBe(false);
      expect(r.intrebari).toEqual([expect.stringMatching(/^Creatinina nu este completată.*Generezi totuși fișa\?$/)]);
    }
  });
  it("datele pacientului sunt într-o singură întrebare, dozele în alta", () => {
    const r = genereaza({ weight: "35", age: "9" }, redus("tc-adj", "60"));
    expect(r.ok).toBe(true);
    expect(r.intrebari).toHaveLength(2);
    expect(r.intrebari[0]).toMatch(/35 kg este sub 40 kg.*9 ani/);
    expect(r.intrebari[1]).toMatch(/este cu 60% mai mică/);
  });
});
