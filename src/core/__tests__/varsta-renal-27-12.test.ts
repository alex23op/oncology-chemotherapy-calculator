// Deciziile medicului din 27.12.2026: talazoparib la insuficiență renală și bleomicina după vârstă.
import { describe, expect, it } from "vitest";
import { cumulativeFor, type CumulativeContext } from "../cumulative";
import { CANCER_TYPES } from "../data";
import { calculateRegimen } from "../dose";

const reg = (id: string) => CANCER_TYPES.flatMap((t) => t.regimens).find((r) => r.id === id)!;
const line = (id: string, name: string, pt: { age?: number; crcl?: number }) => calculateRegimen(reg(id), { bsa: 1.9, weight: 75, age: 60, crcl: 100, ...pt }, {}, 1).find((q) => q.drug.name === name)!;

describe("talazoparib + enzalutamidă, clearance", () => {
  it("doza după RCP, doar ca avertisment", () => {
    const note = (crcl: number) => (line("nccn-gu-203", "Talazoparib", { crcl }).adjustments || []).join(" ");
    for (const c of [59.9, 50, 30]) expect(note(c)).toMatch(/0\.35 mg o dată pe zi/);
    for (const c of [29.9, 15]) expect(note(c)).toMatch(/0\.25 mg o dată pe zi/);
    expect(note(14.9)).toMatch(/nu a fost studiat/);
    expect(note(60)).toBe("");
    expect(line("nccn-gu-203", "Talazoparib", { crcl: 20 }).finalDose).toBe(0.5);
  });
});

describe("bleomicina după vârstă", () => {
  const total = (planned: number, age?: number, o = {}) =>
    cumulativeFor({ appts: [], sheets: [], limits: {}, prior: {} } as CumulativeContext, "X", { planned: { Bleomycin: planned }, today: "2026-12-27", age, ...o }).rows[0];
  it("doza totală: peste 300 la 60–69 de ani, 200 la 70–79, 100 de la 80", () => {
    expect([total(270, 59), total(270, 65), total(180, 75), total(90, 82)].map((r) => r.ageText)).toEqual([undefined, undefined, undefined, undefined]);
    expect(total(360, 60).ageText).toMatch(/la 60 ani, RCP-ul recomandă o doză totală de 200\u00a0000–300\u00a0000\u00a0UI/);
    expect(total(270, 75).ageText).toMatch(/150\u00a0000–200\u00a0000\u00a0UI/);
    expect(total(180, 80).ageText).toMatch(/doză totală de 100\u00a0000\u00a0UI/);
    expect([total(270, 75).limit, total(270, 75).over]).toEqual([400, false]);
  });
  it("vârsta din CNP, când nu e dată (programator)", () => {
    expect(total(270, undefined, { cnp: "1500515400001" }).ageText ?? "").toMatch(/la 76 ani/);
  });
  it("doza pe săptămână: 30 de unități de la 80 de ani", () => {
    const n = (age: number) => (line("gu-101", "Bleomycin", { age }).adjustments || []).join(" ");
    expect(n(82)).toMatch(/la vârsta de 82 ani, RCP-ul recomandă cel mult 15\u00a0000\u00a0UI pe săptămână/);
    expect(n(79)).toBe("");
    expect(line("gu-101", "Bleomycin", { age: 82 }).finalDose).toBe(30);
  });
});
