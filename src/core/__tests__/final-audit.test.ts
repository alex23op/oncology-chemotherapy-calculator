// Etapa 6, auditul final: datele stricate din import (M3), bleomicina pe zile (M-D), unitățile pe fișă.
import { describe, expect, it } from "vitest";
import { cleanSheet, loadSheets } from "../sheets";
import { cleanPatient, loadPatients, searchPatients } from "../patients";
import { cumulativeFor, sheetAmounts } from "../cumulative";
import { administrationsPerCycle } from "../text";
import { schemeDoseText, unitText } from "../sheetView";
import { doseText } from "../format";

const mem = (o: Record<string, string>) => ({ getItem: (k: string) => (k in o ? o[k] : null) });

describe("M3: fișe și pacienți stricați dintr-un import nu mai opresc aplicația", () => {
  it("fișa cu medicamente fără nume: medicamentele stricate se scot, restul rămâne", () => {
    const s = cleanSheet({ id: "s1", cycle: 1, fullName: "A B", bsa: 1.8, drugs: [null, 5, { name: "Doxorubicin", dose: 108, unit: "mg" }] })!;
    expect(s.drugs.map((d) => d.name)).toEqual(["Doxorubicin"]);
    expect(cleanSheet(null)).toBeNull();
    expect(cleanSheet({ id: "s2", drugs: "x" })!.drugs).toEqual([]);
    const ok = { id: "s3", drugs: [{ name: "X", dose: 1 }] };
    expect(cleanSheet(ok)).toBe(ok);
    const list = loadSheets(mem({ onco_sheets_v1: JSON.stringify([null, { id: "s1", cycle: 1, fullName: "Popescu Ion", bsa: 2, drugs: [null] }]) }) as Storage);
    expect(() => cumulativeFor({ appts: [], sheets: list, limits: {}, prior: {} }, "Popescu Ion")).not.toThrow();
  });
  it("pacientul cu CNP numeric: căutarea după cifre nu mai aruncă eroare", () => {
    const L = loadPatients(mem({ onco_patients_v1: JSON.stringify([{ id: "p1", firstName: "Ion", lastName: "Popescu", cnp: 1960515400004, savedAt: 1 }, { id: "p2", firstName: "Ana", lastName: "Pop", savedAt: 2 }]) }));
    expect(L[0].cnp).toBe("1960515400004");
    expect(() => searchPatients(L, "19605")).not.toThrow();
    expect(searchPatients(L, "19605").map((p) => p.id)).toEqual(["p1"]);
    const p = { id: "x", firstName: "A", lastName: "B", cnp: "1" } as never;
    expect(cleanPatient(p)).toBe(p);
  });
});

describe("M-D: dozele cumulative numără fiecare administrare din ciclu", () => {
  it("zilele din schemă", () => {
    expect(administrationsPerCycle("Day 1")).toBe(1);
    expect(administrationsPerCycle("Days 2,9,16")).toBe(3);
    expect(administrationsPerCycle("Days 1-3")).toBe(3);
    expect(administrationsPerCycle("Days 1, 8")).toBe(2);
    expect(administrationsPerCycle("Daily")).toBe(1);
    expect(administrationsPerCycle(undefined)).toBe(1);
  });
  it("bleomicina din BEP (30 unități în zilele 2, 9, 16): 90 de unități pe ciclu", () => {
    expect(sheetAmounts({ bsa: 2, drugs: [{ name: "Bleomycin", dose: 30, unit: "units", day: "Days 2,9,16" }] as never }).amounts.Bleomycin).toBe(90);
    // o fișă fără zi (salvată înainte): o administrare, ca până acum
    expect(sheetAmounts({ bsa: 2, drugs: [{ name: "Bleomycin", dose: 30, unit: "units" }] as never }).amounts.Bleomycin).toBe(30);
  });
});

describe("unitățile pe fișă", () => {
  it("UI la bleomicină (31.12.2026), pe zi la dozele pe zi, mg în rest", () => {
    expect([schemeDoseText("30", "units"), doseText(30, "units")]).toEqual(["30\u00a0000\u00a0UI", "30\u00a0000\u00a0UI"]);
    expect([unitText("mg/m²/day"), doseText(1850, "mg/m²/day")]).toEqual(["mg/m²/zi", "1850 mg/zi"]);
    expect([unitText("mg/m²"), doseText(740, "mg/m²")]).toEqual(["mg/m²", "740 mg"]);
    expect([unitText("AUC"), doseText(616.7, "AUC")]).toEqual(["AUC", "616.7 mg"]);
  });
});

import { priorCnpKey, setPrior } from "../cumulative";
describe("doza anterioară pe un CNP fără nume cunoscut", () => {
  it("se salvează pe CNP, fără oglindă pe numele gol", () => {
    const P = setPrior({}, "", [], "1960515400004", "Doxorubicin", 120);
    expect(P).toEqual({ [priorCnpKey("1960515400004")]: { Doxorubicin: 120 } });
    expect("" in P).toBe(false);
  });
});
