// Fișa de tratament (pasul 6): textele fișei tipărite și ale Word-ului. Fișa întreagă se compară cu
// versiunea actuală pentru toate schemele în tests/app/sheets-compare.mjs; aici, regulile de text
// și fișele zilelor 8/15.
import { describe, expect, it } from "vitest";
import { CANCER_TYPES } from "../data";
import { calculateRegimen, choiceKey } from "../dose";
import { generateSheet } from "../doseStep";
import { dayText, docxFileName, durationText, footerLine, formatDate, sexText, sheetViews, solventText, timingText } from "../sheetView";

const REG = new Map(CANCER_TYPES.flatMap((g) => g.regimens.map((r) => [r.id, r] as const)));
const patient = { fullName: "Popescu Ion", cnp: "1960515400004", foNumber: "F-1", weight: "80", height: "178", age: "60", creatinine: "1", sex: "male", cycleNumber: 2, treatmentDate: "2026-12-07", nextCycleDate: "2026-12-28" };
const PT = { bsa: 1.98, weight: 80, age: 60, crcl: 88.89 };
const dex = { name: "Dexametazonă", dosage: "8", unit: "mg", route: "IV", category: "antiemetic", timing: "30 minutes before chemotherapy" };

describe("textele fișei", () => {
  it("data, sexul, solventul, momentul premedicației", () => {
    expect(formatDate("2026-12-07")).toBe("07.12.2026");
    expect(formatDate("")).toBe("");
    expect(formatDate("nu e dată")).toBe("nu e dată");
    expect([sexText("male"), sexText("F"), sexText("x")]).toEqual(["Masculin", "Feminin", "x"]);
    expect([solventText("NS"), solventText("Normal Saline 0.9% 250 ml"), solventText("D5W"), solventText("none"), solventText("Ringer")]).toEqual([
      "NaCl 0,9%",
      "NaCl 0,9% 250 mL",
      "Glucoză 5%",
      "fără solvent",
      "Ringer",
    ]);
    expect(timingText("30 minutes before chemotherapy")).toBe("30 min înainte de chimioterapie");
  });
  it("ziua și durata: traducerea verificată (cu „–” între cifre), altfel regula fișei actuale", () => {
    expect(dayText("Day 1")).toBe("Ziua 1");
    expect(dayText("Days 1-3")).toBe("Zilele 1–3");
    expect(dayText("Day 1 cycle 1")).toBe("Ziua 1, ciclul 1");
    expect(dayText("Days 1, 8")).toBe("Zilele 1, 8");
    expect(dayText("")).toBe("");
    expect(dayText("Day 22")).toBe("Ziua 22");
    expect(dayText("Days 22-24")).toBe("Zilele 22–24");
    expect(durationText("2 h")).toBe("2 ore");
    expect(durationText("30-60 minutes")).toContain("30–60");
    expect(durationText("necunoscut 1-2 hours")).toBe("necunoscut 1–2 h");
  });
});

describe("fișele zilelor 8/15", () => {
  it("fișa zilei 1 și fișele zilelor 8, 15: ziua în titlu, data zilei, medicamentele și premedicația zilei", () => {
    const t = REG.get("gi-colorectal-011")!;
    const i = t.drugs.findIndex((d) => d.name === "Cetuximab");
    const X = calculateRegimen(t, PT, { [choiceKey(t.id, i)]: 250 }, 2);
    const r = generateSheet({
      patient,
      computed: X,
      shown: X,
      stale: false,
      regimen: t,
      bsa: 1.98,
      weight: 80,
      crcl: 88.89,
      age: "60",
      height: "178",
      sex: "male",
      supportiveData: { selectedAntiemetics: [], extraDays: { "8": { selectedAntiemetics: [dex] } } },
      confirm: () => true,
    }) as { ok: true; sheet: Record<string, unknown> };
    const views = sheetViews(r.sheet);
    expect(views.map((v) => [v.day, v.regimenLine])).toEqual([
      [1, t.name],
      [8, `${t.name} · Ziua 8`],
      [15, `${t.name} · Ziua 15`],
    ]);
    const date = (v: (typeof views)[number]) => v.patientRows[5][0][1];
    expect(views[0].patientRows[4][0][1]).toBe("1.98 m²");
    expect(views.map(date)).toEqual(["07.12.2026", "14.12.2026", "21.12.2026"]);
    expect(views[1].drugs.map((d) => [d.name, d.sub, d.schemeDose, d.finalDose])).toEqual([["Cetuximab", "IV · Ziua 8", "250 mg/m²", "495 mg"]]);
    // 09.12.2026: fără texte implicite; o căsuță de observații comună, goală
    expect(views[1].premeds).toEqual([{ kind: "med", name: "Dexametazonă", dose: "8 mg", route: "IV", note: "", noteSpan: 1 }]);
    expect(views[0].premeds).toBeNull();
    expect(views[2].premeds).toBeNull();
    expect(views[0].drugs.map((d) => d.name)).toEqual(["Oxaliplatină", "Capecitabină", "Cetuximab"]);
    const at = { generated: "07.12.2026, 09:00:00" };
    expect(footerLine({ ...views[1], ...at })).toBe(`Generat 07.12.2026, 09:00:00 · ${t.name} · Ciclul 2 · Ziua 8 · Următorul ciclu 28.12.2026`);
    expect(footerLine({ ...views[0], ...at })).not.toContain("Ziua");
    // fișă dintr-o versiune mai veche: ora generării nu se știe, deci nu se inventează
    expect(footerLine(views[0])).toBe(`${t.name} · Ciclul 2 · Următorul ciclu 28.12.2026`);
  });
  it("numele fișierului Word, ca acum", () => {
    expect(docxFileName({ patient: { cnp: "1", cycleNumber: 3 }, regimen: { name: "AC-T (Neoadjuvant)" } }, "2026-12-04")).toBe("fisa-tratament-1-ac-t-neoadjuvant--ciclul3-2026-12-04.docx");
  });
});

describe("premedicația: o căsuță de observații pe PEV (09.12.2026)", () => {
  const dex = { name: "Dexametazonă", dosage: "8", unit: "mg", route: "IV", timing: "30 minutes before chemotherapy", userNotes: "nota veche" };
  const ond = { name: "Ondansetron", dosage: "8", unit: "mg", route: "IV", timing: "30 minutes before chemotherapy" };
  const view = (solventGroups: unknown, premedications: unknown = {}) =>
    sheetViews({ regimen: { name: "X", drugs: [] }, calculatedDrugs: [], patient: {}, solventGroups, premedications } as never)[0].premeds;
  it("căsuța PEV-ului are ce a scris medicul și se întinde pe medicamentele lui", () => {
    expect(view({ groups: [{ id: "g1", solvent: "NS 100", medications: [dex, ond], notes: " în 15 min " }], individual: [] })).toEqual([
      { kind: "group", text: expect.stringMatching(/^PEV 1 · /) },
      { kind: "med", name: "Dexametazonă", dose: "8 mg", route: "IV", note: "în 15 min", noteSpan: 2 },
      { kind: "med", name: "Ondansetron", dose: "8 mg", route: "IV", noteSpan: 0 },
    ]);
  });
  it("necompletată: căsuța e goală (fără momentul implicit și fără notele vechi pe medicament)", () => {
    const rows = view({ groups: [{ id: "g1", solvent: "no-solvent", medications: [dex], notes: "" }], individual: [] })!;
    expect(rows[1]).toEqual({ kind: "med", name: "Dexametazonă", dose: "8 mg", route: "IV", note: "", noteSpan: 1 });
    expect(JSON.stringify(rows)).not.toMatch(/înainte de chimioterapie|nota veche/);
  });
  it("premedicația din afara PEV-urilor are o căsuță comună, goală", () => {
    expect(view({ groups: [{ id: "g1", solvent: "no-solvent", medications: [dex], notes: "" }], individual: [] }, { other: [ond] })!.slice(2)).toEqual([
      { kind: "group", text: "Fără PEV" },
      { kind: "med", name: "Ondansetron", dose: "8 mg", route: "IV", note: "", noteSpan: 1 },
    ]);
    expect(view(undefined, { antiemetics: [ond] })).toEqual([{ kind: "med", name: "Ondansetron", dose: "8 mg", route: "IV", note: "", noteSpan: 1 }]);
  });
});
