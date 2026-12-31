// B-05, B-11, B-12 (auditul din 30.12.2026, pasul 6): un singur fel de a scrie numerele și unitățile.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CANCER_TYPES, clinicalText } from "../data";
import { describeCumulativeRow, sheetAmounts } from "../cumulative";
import { amountNumber, amountText, doseFromInput, doseText, doseToInput, iuText, num } from "../format";
import { applyDoseEdit, doseQuestions } from "../doseStep";
import { calvertCapText, schemeDoseText, sheetViews } from "../sheetView";
import type { DrugCalculation } from "../types";

const sp = (s: string) => s.replace(/\u00a0/g, " ");
const bleo = (finalDose = 30) => ({ drug: { name: "Bleomycin", dosage: "30", unit: "units", route: "IV" }, calculatedDose: 30, finalDose, reductionPercentage: 0 }) as unknown as DrugCalculation;

describe("numerele", () => {
  it("punct zecimal, cel mult 3 zecimale, fără zerouri la final", () => {
    expect([740, 157.3, 1.234, 1.23456, "1,5", "740.0", 0].map((x) => num(x))).toEqual(["740", "157.3", "1.234", "1.235", "1.5", "740", "0"]);
    expect([num(NaN), num(undefined), num("")]).toEqual(["", "", ""]);
    expect([doseText(740, "mg/m²"), doseText(1850, "mg/m²/day"), doseText(616.7, "AUC")]).toEqual(["740 mg", "1850 mg/zi", "616.7 mg"]);
    expect([doseText("5-10", "mg"), doseText("x", "units")]).toEqual(["5-10 mg", "x unități"]); // fișă stricată: valoarea rămâne vizibilă
  });
});

describe("bleomicina în UI; 1 unitate USP = 1000 UI", () => {
  it("afișarea", () => {
    expect([30, 22.5, 0.03, 400, 0].map((x) => sp(iuText(x)))).toEqual(["30 000 UI", "22 500 UI", "30 UI", "400 000 UI", "0 UI"]);
    expect([sp(schemeDoseText("30", "units")), sp(doseText(30, "units"))]).toEqual(["30 000 UI", "30 000 UI"]);
    expect([sp(amountText(270, "unități")), sp(amountNumber(270, "unități")), amountText(150.5, "mg/m²")]).toEqual(["270 000 UI", "270 000", "150.5 mg/m²"]);
    expect(iuText(30)).not.toContain(" "); // numai spații care nu se rup
  });
  it("câmpul se scrie în UI, iar doza rămâne în unități", () => {
    for (const u of [30, 22.5, 22.55, 0.1, 17.3]) expect(Number(doseFromInput(String(doseToInput(u, "units")), "units"))).toBeCloseTo(u, 9);
    expect([doseToInput(30, "units"), doseToInput(30, "mg/m²"), doseFromInput("30000", "units"), doseFromInput("30", "mg"), doseFromInput("", "units")]).toEqual([30000, 30, "30", "30", ""]);
    const r = applyDoseEdit([bleo()], 0, "finalDose", doseFromInput("22500", "units")).lines[0];
    expect([r.finalDose, r.reductionPercentage]).toEqual([22.5, 25]);
  });
  it("„30” sau „30.000” scris din obișnuință, în loc de 30000: aplicația întreabă", () => {
    for (const t of ["30", "30.000"]) {
      const r = applyDoseEdit([bleo()], 0, "finalDose", doseFromInput(t, "units")).lines;
      expect(sp(doseQuestions(r).join())).toMatch(/doza finală, 30 UI, este cu 99\.9% mai mică decât cea calculată, 30 000 UI/);
    }
  });
  it("doza cumulativă: aceleași cantități, scrise în UI", () => {
    expect(sheetAmounts({ bsa: 1.85, drugs: [{ name: "Bleomycin", dose: 30, unit: "units", day: "Day 1" }] as never }).amounts).toEqual({ Bleomycin: 30 });
    const row = { key: "Bleomycin", label: "Bleomicină", u: "unități", done: 90, prior: 0, planned: 90, total: 180, limit: 400, pct: 45, over: false };
    expect(sp(describeCumulativeRow(row as never))).toMatch(/^Bleomicină: 90 000 UI .+ \+ 90 000 UI planificat = 180 000 UI \(limita 400 000 UI, 45%\)$/);
  });
  it("numai bleomicina e în „units”, iar doza ei din schemă e 30", () => {
    const all = CANCER_TYPES.flatMap((c) => c.regimens.flatMap((r) => r.drugs)).filter((d) => /bleomyc/i.test(d.name) || d.unit === "units");
    expect(all.length).toBeGreaterThan(0);
    for (const d of all) expect([d.name, d.unit, d.dosage]).toEqual(["Bleomycin", "units", "30"]);
  });
});

describe("plafonul de 125 mL/min se vede (B-11)", () => {
  const d = { unit: "AUC", dosage: "6" };
  it("numai când a schimbat doza", () => {
    expect([124.99, 125, 0, undefined].map((c) => calvertCapText(d, c))).toEqual(["", "", "", ""]);
    expect(calvertCapText(d, 125.3)).toBe("AUC 6 × (125 + 25); clearance 125.3, plafonat la 125 mL/min");
    expect(calvertCapText(d, 180.9)).toBe("AUC 6 × (125 + 25); clearance 181, plafonat la 125 mL/min");
    expect(calvertCapText({ unit: "mg/m²", dosage: "6" }, 180)).toBe("");
  });
  it("pe fișă, la carboplatină", () => {
    const td = (crcl: number) => ({ patient: { creatinineClearance: crcl }, regimen: {}, calculatedDrugs: [{ name: "Carboplatin", unit: "AUC", dosage: "6", finalDose: 900 }] });
    expect(sheetViews(td(181))[0].drugs[0].notes).toContain("plafonat la 125 mL/min");
    expect(sheetViews(td(80))[0].drugs[0].notes).not.toContain("plafonat");
  });
});

describe("fără virgulă zecimală și fără mii cu punct în textele afișate („NaCl 0,9%” rămâne)", () => {
  const rau = (t: string) => t.replace(/NaCl 0,9%/g, "").replace(/(zilele|ziua|days?|\bd)\s*\d+(,\d+)*/gi, "").match(/\d,\d+|\d\.\d{3}\b/g) || [];
  it("notele, descrierile și duratele schemelor", () => {
    const out = CANCER_TYPES.flatMap((c) => c.regimens).flatMap((r) => [
      clinicalText("regimenDescriptions", String(r.description ?? "")),
      ...r.drugs.flatMap((d) => [clinicalText("drugNotes", String(d.notes ?? "")), clinicalText("durations", String(d.administrationDuration ?? ""))]),
    ]);
    expect([...new Set(out.filter((t) => rau(t).length))]).toEqual([]);
  });
  it("limitele, regulile renale și mesajele de validare", () => {
    for (const f of ["drug-limits.json", "renal-decisions.json", "validation-messages.ro.json"]) {
      const texts: string[] = [];
      const walk = (x: unknown, k: string): void => {
        if (typeof x === "string") {
          if (f.startsWith("validation") || /^(text|action|warnings)$/.test(k)) texts.push(x);
        } else if (x && typeof x === "object") Object.entries(x).forEach(([a, b]) => walk(b, a));
      };
      walk(JSON.parse(fs.readFileSync(path.join(__dirname, "../data", f), "utf8")), "");
      expect(texts.length).toBeGreaterThan(0);
      expect(texts.filter((t) => rau(t).length)).toEqual([]);
    }
  });
});
