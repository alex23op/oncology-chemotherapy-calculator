import { describe, expect, it } from "vitest";
import { loadPatients, patientRecord, previousCreatinine, removePatient, savePatients, searchPatients, upsertPatient, PATIENTS_KEY } from "../patients";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe("Pacienții salvați", () => {
  it("cheia e CNP-ul, altfel numele normalizat", () => {
    expect(patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "196-0515-400004" }, undefined, 1)!.id).toBe("1960515400004");
    expect(patientRecord({ firstName: "Ștefan", lastName: "  Ionescu " }, undefined, 1)!.id).toBe("ionescu stefan");
    expect(patientRecord({ fullName: "Popa Maria Ana" }, undefined, 1)).toMatchObject({ lastName: "Popa", firstName: "Maria Ana", id: "popa maria ana" });
    expect(patientRecord({}, undefined, 1)).toBeNull();
  });
  it("ultimul ciclu, data și unitățile implicite", () => {
    const r = patientRecord({ firstName: "A", lastName: "B", cycleNumber: "2.7", treatmentDate: "2026-12-04", weight: 80 }, { id: "x", name: "X" }, 5)!;
    expect(r).toMatchObject({ lastCycle: 2, lastTreatmentDate: "2026-12-04", weight: "80", weightUnit: "kg", heightUnit: "cm", creatinineUnit: "mg/dL", lastRegimenId: "x", savedAt: 5 });
    expect(patientRecord({ firstName: "A", cycleNumber: 0, treatmentDate: "04.12.2026" }, undefined, 1)).toMatchObject({ lastCycle: undefined, lastTreatmentDate: undefined });
  });
  it("cu CNP înlocuiește înregistrarea fără CNP cu același nume", () => {
    const fara = patientRecord({ firstName: "Ion", lastName: "Popescu" }, undefined, 1)!;
    const alt = patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "1960515400004" }, undefined, 2)!;
    const omonim = patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "1700101400007" }, undefined, 3)!;
    let l = upsertPatient([], fara);
    l = upsertPatient(l, alt);
    expect(l.map((p) => p.id)).toEqual(["1960515400004"]);
    l = upsertPatient(l, omonim);
    expect(l.map((p) => p.id)).toEqual(["1960515400004", "1700101400007"]);
    expect(removePatient(l, "1960515400004").map((p) => p.id)).toEqual(["1700101400007"]);
  });
  it("salvează cel mult 2000, cei mai noi; citește doar înregistrări valide", () => {
    const s = mem();
    const list = Array.from({ length: 2005 }, (_, i) => patientRecord({ firstName: "P", lastName: "N" + i }, undefined, 10000 - i)!);
    savePatients(list, s);
    const back = loadPatients(s);
    expect(back.length).toBe(2000);
    expect(back[0].savedAt).toBe(10000 - 1999);
    s.setItem(PATIENTS_KEY, JSON.stringify([null, 1, { id: "" }, { id: "a" }]));
    expect(loadPatients(s)).toEqual([{ id: "a" }]);
    s.setItem(PATIENTS_KEY, "{stricat");
    expect(loadPatients(s)).toEqual([]);
  });
  it("caută după nume (toate cuvintele, fără diacritice) sau după CNP", () => {
    const l = [
      patientRecord({ firstName: "Ion", lastName: "Popescu", cnp: "1960515400004" }, undefined, 1)!,
      patientRecord({ firstName: "Maria", lastName: "Ionescu", cnp: "2700101400001" }, undefined, 2)!,
      patientRecord({ firstName: "Ștefan", lastName: "Popa" }, undefined, 3)!,
    ];
    expect(searchPatients(l, "pop").map((p) => p.lastName)).toEqual(["Popa", "Popescu"]);
    expect(searchPatients(l, "ion").map((p) => p.lastName)).toEqual(["Ionescu", "Popescu"]);
    expect(searchPatients(l, "stefan popa").map((p) => p.lastName)).toEqual(["Popa"]);
    expect(searchPatients(l, "1960515").map((p) => p.lastName)).toEqual(["Popescu"]);
    expect(searchPatients(l, "   ")).toEqual([]);
    expect(searchPatients(l, "zzz")).toEqual([]);
  });
});

describe("creatinina pacientului salvat (B-02, 31.12.2026)", () => {
  const zi = (d: string) => new Date(d + "T09:00:00").getTime();
  const pacient = (o: object, d: string) => patientRecord({ firstName: "Test", lastName: "Fictiv", cnp: "1960515400004", weight: "70", height: "175", bsaCapEnabled: true, ...o }, undefined, zi(d))!;

  it("se salvează cu ziua ei și cu plafonul", () => {
    const p = pacient({ creatinine: "1,1" }, "2026-12-04");
    expect(p).toMatchObject({ creatinine: "1,1", creatinineDate: "2026-12-04", bsaCapEnabled: true });
    expect(previousCreatinine(p)).toEqual({ value: "1,1", unit: "mg/dL", date: "2026-12-04" });
  });
  it("salvat fără creatinină, pacientul păstrează ultima valoare și ziua ei", () => {
    const list = upsertPatient(upsertPatient([], pacient({ creatinine: "1.1", creatinineUnit: "mg/dL" }, "2026-12-04")), pacient({ creatinine: "", creatinineUnit: "μmol/L" }, "2026-12-25"));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ creatinine: "1.1", creatinineUnit: "mg/dL", creatinineDate: "2026-12-04" });
    expect(upsertPatient(list, pacient({ creatinine: "1.4" }, "2026-12-26"))[0]).toMatchObject({ creatinine: "1.4", creatinineDate: "2026-12-26" });
  });
  it("pacient salvat de o versiune mai veche: ziua salvării; fără valoare: nimic", () => {
    const { creatinineDate: _, ...vechi } = pacient({ creatinine: "1" }, "2026-11-20");
    expect(previousCreatinine(vechi)?.date).toBe("2026-11-20");
    expect(previousCreatinine(pacient({}, "2026-11-20"))).toBeNull();
  });
  it("creatinina altui pacient cu același nume nu se preia", () => {
    const altul = pacient({ creatinine: "2", cnp: "2850101400000" }, "2026-12-04");
    expect(upsertPatient([altul], pacient({}, "2026-12-05")).map((p) => p.creatinine)).toEqual(["2", ""]);
  });
});
